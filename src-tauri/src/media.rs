// Windows GSMTC сообщает о смене трека, паузе и перемотке (Spotify, SoundCloud, YouTube Music, Яндекс Музыка). Один поток владеет
// WinRT-подключением и подписками. Даже если служба зависнет внутри COM-вызова,
// интерфейс получит ответ по таймауту, а новые запросы не создадут новые потоки.
use serde_json::{json, Value};
use tauri::AppHandle;

#[cfg(windows)]
mod win {
    use super::*;
    use std::sync::atomic::{AtomicBool, Ordering};
    use std::sync::mpsc::{self, SyncSender};
    use std::time::Duration;
    use tauri::{Emitter, Manager as _};
    use tokio::sync::oneshot;
    use windows::core::{Error, Result, RuntimeType, HRESULT};
    use windows::Foundation::{AsyncOperationCompletedHandler, AsyncStatus, EventRegistrationToken, IAsyncOperation, TypedEventHandler};
    use windows::Media::Control::{
        GlobalSystemMediaTransportControlsSession as Session, GlobalSystemMediaTransportControlsSessionManager as Manager,
        GlobalSystemMediaTransportControlsSessionPlaybackStatus as Status,
    };
    use windows::Win32::System::WinRT::{RoInitialize, RoUninitialize, RO_INIT_MULTITHREADED};

    const READ_TIMEOUT: Duration = Duration::from_secs(3);

    pub struct Reader(std::sync::Mutex<Option<SyncSender<oneshot::Sender<Value>>>>);

    impl Reader {
        pub fn new(app: &AppHandle) -> Self {
            let (tx, rx) = mpsc::sync_channel::<oneshot::Sender<Value>>(1);
            let app = app.clone();
            std::thread::spawn(move || {
                if let Err(error) = unsafe { RoInitialize(RO_INIT_MULTITHREADED) } {
                    crate::logs::write("warn", &format!("MediaIsland: {error}"));
                    return;
                }
                let mut connection = None;
                for reply in rx {
                    if reply.is_closed() { continue; }
                    let result = (|| {
                        if connection.is_none() { connection = Some(Connection::open(&app)?); }
                        connection.as_mut().unwrap().read(&app)
                    })();
                    let data = result.unwrap_or_else(|_: Error| {
                        connection = None;
                        json!({"unavailable": true})
                    });
                    let _ = reply.send(data);
                }
                drop(connection);
                unsafe { RoUninitialize() };
            });
            Self(std::sync::Mutex::new(Some(tx)))
        }

        pub fn stop(&self) {
            if let Ok(mut sender) = self.0.lock() { sender.take(); }
        }

        pub async fn now_playing(&self) -> Value {
            let (tx, rx) = oneshot::channel();
            let sent = self.0.lock().ok().is_some_and(|sender| {
                sender.as_ref().is_some_and(|sender| sender.try_send(tx).is_ok())
            });
            if sent {
                if let Ok(Ok(data)) = tokio::time::timeout(READ_TIMEOUT, rx).await {
                    return data;
                }
            }
            json!({"unavailable": true})
        }
    }

    fn wait<T: RuntimeType + 'static>(operation: IAsyncOperation<T>) -> Result<T> {
        if operation.Status()? == AsyncStatus::Started {
            let (tx, rx) = mpsc::sync_channel(1);
            operation.SetCompleted(&AsyncOperationCompletedHandler::new(move |_, _| {
                let _ = tx.try_send(());
                Ok(())
            }))?;
            if rx.recv_timeout(READ_TIMEOUT).is_err() {
                let _ = operation.Cancel();
                return Err(Error::new(HRESULT(0x800705B4u32 as i32), "Windows media request timed out"));
            }
        }
        operation.GetResults()
    }

    fn notify(app: &AppHandle) {
        static PENDING: AtomicBool = AtomicBool::new(false);
        if PENDING.swap(true, Ordering::AcqRel) { return; }
        let app = app.clone();
        tauri::async_runtime::spawn(async move {
            tokio::time::sleep(Duration::from_millis(80)).await;
            PENDING.store(false, Ordering::Release);
            if app.try_state::<crate::state::AppState>().is_some_and(|s| !s.force_close()) {
                let _ = app.emit("rx:media-changed", ());
            }
        });
    }

    struct Subscription {
        session: Session,
        media: Option<EventRegistrationToken>,
        playback: Option<EventRegistrationToken>,
        timeline: Option<EventRegistrationToken>,
    }

    impl Subscription {
        fn new(session: Session, app: &AppHandle) -> Self {
            let (a, b, c) = (app.clone(), app.clone(), app.clone());
            let media = session.MediaPropertiesChanged(&TypedEventHandler::new(move |_, _| { notify(&a); Ok(()) })).ok();
            let playback = session.PlaybackInfoChanged(&TypedEventHandler::new(move |_, _| { notify(&b); Ok(()) })).ok();
            let timeline = session.TimelinePropertiesChanged(&TypedEventHandler::new(move |_, _| { notify(&c); Ok(()) })).ok();
            Self {session, media, playback, timeline}
        }
    }

    impl Drop for Subscription {
        fn drop(&mut self) {
            if let Some(t) = self.media { let _ = self.session.RemoveMediaPropertiesChanged(t); }
            if let Some(t) = self.playback { let _ = self.session.RemovePlaybackInfoChanged(t); }
            if let Some(t) = self.timeline { let _ = self.session.RemoveTimelinePropertiesChanged(t); }
        }
    }

    struct Connection {
        manager: Manager,
        changed: Option<EventRegistrationToken>,
        watched: Option<Subscription>,
    }

    impl Drop for Connection {
        fn drop(&mut self) {
            if let Some(t) = self.changed { let _ = self.manager.RemoveSessionsChanged(t); }
        }
    }

    impl Connection {
        fn open(app: &AppHandle) -> Result<Self> {
            let manager = wait(Manager::RequestAsync()?)?;
            let app = app.clone();
            let changed = manager.SessionsChanged(&TypedEventHandler::new(move |_, _| { notify(&app); Ok(()) })).ok();
            Ok(Self {manager, changed, watched: None})
        }

        fn read(&mut self, app: &AppHandle) -> Result<Value> {
            let sessions = self.manager.GetSessions()?;
            let mut candidates = Vec::new();
            let mut titles: Option<Vec<String>> = None;
            for index in 0..sessions.Size()? {
                let Ok(session) = sessions.GetAt(index) else { continue };
                let id = session.SourceAppUserModelId().map(|id| id.to_string()).unwrap_or_default();
                let source = match super::app_source(&id) {
                    super::Kind::App(source) => source,
                    // Вкладка браузера: сервис узнаём по заголовку окна с этим треком
                    super::Kind::Browser => {
                        let track = session.TryGetMediaPropertiesAsync().ok().and_then(|op| wait(op).ok()).and_then(|p| p.Title().ok()).map(|t| t.to_string()).unwrap_or_default();
                        let titles = titles.get_or_insert_with(super::window_titles);
                        match super::browser_source(&track, titles) { Some(source) => source, None => continue }
                    }
                    super::Kind::Other => continue,
                };
                let playing = session.GetPlaybackInfo().and_then(|info| info.PlaybackStatus()).is_ok_and(|status| status == Status::Playing);
                candidates.push((session, playing, source));
            }
            // Приоритет: Spotify, затем SoundCloud, затем YouTube Music и Яндекс Музыка; при равенстве — то, что играет
            candidates.sort_by_key(|(_, playing, source)| (std::cmp::Reverse(super::priority(source)), !playing));
            let mut error = None;
            for (session, playing, source) in candidates {
                match snapshot(&session, playing, source) {
                    Ok(Some(data)) => {
                        if !self.watched.as_ref().is_some_and(|w| w.session == session) {
                            self.watched = Some(Subscription::new(session, app));
                        }
                        return Ok(data);
                    }
                    Ok(None) => {}
                    Err(e) => error = Some(e),
                }
            }
            self.watched = None;
            if let Some(e) = error { return Err(e); }
            Ok(json!({"found": false}))
        }
    }

    fn snapshot(session: &Session, playing: bool, source: &str) -> Result<Option<Value>> {
        let properties = wait(session.TryGetMediaPropertiesAsync()?)?;
        let title = properties.Title()?.to_string();
        if title.trim().is_empty() { return Ok(None); }
        let timeline = session.GetTimelineProperties().ok();
        let position = timeline.as_ref().and_then(|t| t.Position().ok()).map(|t| t.Duration / 10_000);
        let duration = timeline.as_ref().and_then(|t| t.EndTime().ok()).map(|t| t.Duration / 10_000);
        let updated = timeline.as_ref().and_then(|t| t.LastUpdatedTime().ok()).map(|t| t.UniversalTime / 10_000 - 11_644_473_600_000);
        Ok(Some(json!({
            "found": true, "playing": playing, "source": source, "title": title.chars().take(200).collect::<String>(),
            "artist": properties.Artist().unwrap_or_default().to_string().chars().take(200).collect::<String>(),
            "album": properties.AlbumTitle().unwrap_or_default().to_string().chars().take(200).collect::<String>(),
            "positionMs": position, "durationMs": duration, "updatedAt": updated,
        })))
    }
}

// Откуда играет музыка: приложение по AppUserModelId сессии, браузер — отдельно (сервис по заголовку окна)
#[derive(Debug, PartialEq)]
pub enum Kind {
    App(&'static str),
    Browser,
    Other,
}

pub fn app_source(app_id: &str) -> Kind {
    let id = app_id.to_ascii_lowercase();
    if id.contains("spotify") { return Kind::App("spotify"); }
    if id.contains("soundcloud") { return Kind::App("soundcloud"); }
    if id.contains("youtube-music") || id.contains("youtubemusic") || id.contains("youtube music") || id.contains("th-ch") { return Kind::App("youtube-music"); }
    if id.contains("yandex") && id.contains("music") { return Kind::App("yandex-music"); }
    const BROWSERS: [&str; 9] = ["chrome", "msedge", "firefox", "opera", "brave", "vivaldi", "yandex", "browser", "arc"];
    if BROWSERS.iter().any(|browser| id.contains(browser)) { Kind::Browser } else { Kind::Other }
}

fn title_source(title: &str) -> Option<&'static str> {
    if title.contains("youtube music") { return Some("youtube-music"); }
    if title.contains("soundcloud") { return Some("soundcloud"); }
    if title.contains("яндекс музык") || title.contains("яндекс.музык") || title.contains("yandex music") || title.contains("yandex.music") { return Some("yandex-music"); }
    None
}

// Вкладка с музыкой: окно браузера, в заголовке которого есть и трек, и название сервиса.
// Если трек не нашёлся, но открыт ровно один музыкальный сервис — значит, играет он
pub fn browser_source(track: &str, titles: &[String]) -> Option<&'static str> {
    let track: String = track.trim().to_lowercase().chars().take(40).collect();
    let mut services = Vec::new();
    for title in titles {
        let title = title.to_lowercase();
        let Some(source) = title_source(&title) else { continue };
        if !track.is_empty() && title.contains(&track) { return Some(source); }
        if !services.contains(&source) { services.push(source); }
    }
    if services.len() == 1 { services.first().copied() } else { None }
}

pub fn priority(source: &str) -> u8 {
    match source {
        "spotify" => 3,
        "soundcloud" => 2,
        "youtube-music" | "yandex-music" => 1,
        _ => 0,
    }
}

#[cfg(windows)]
pub fn window_titles() -> Vec<String> {
    use windows_sys::Win32::Foundation::{HWND, LPARAM};
    use windows_sys::Win32::UI::WindowsAndMessaging::{EnumWindows, GetWindowTextW, IsWindowVisible};
    unsafe extern "system" fn collect(hwnd: HWND, lparam: LPARAM) -> i32 {
        let titles = &mut *(lparam as *mut Vec<String>);
        if IsWindowVisible(hwnd) == 0 || titles.len() >= 400 { return 1; }
        let mut buffer = [0u16; 512];
        let length = GetWindowTextW(hwnd, buffer.as_mut_ptr(), buffer.len() as i32);
        if length > 0 { titles.push(String::from_utf16_lossy(&buffer[..length as usize])); }
        1
    }
    let mut titles: Vec<String> = Vec::new();
    unsafe { EnumWindows(Some(collect), &mut titles as *mut Vec<String> as LPARAM) };
    titles
}

#[cfg(not(windows))]
pub fn window_titles() -> Vec<String> { Vec::new() }

#[cfg(windows)]
pub use win::Reader;

#[cfg(not(windows))]
pub struct Reader;
#[cfg(not(windows))]
impl Reader {
    pub fn new(_: &AppHandle) -> Self { Self }
    pub fn stop(&self) {}
    pub async fn now_playing(&self) -> Value { json!({"found": false}) }
}
