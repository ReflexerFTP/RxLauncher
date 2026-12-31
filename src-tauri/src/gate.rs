// Окно игры открывается, когда игра загрузилась. Прячет и показывает его агент внутри игры (WindowGate.java):
// пока файл-задвижка на месте и свежий, окно скрыто. Здесь по строкам лога решаем, что загрузка закончилась, и убираем файл.
// Интерфейсу уходит событие ready — и для версий, где прятать окно нечем
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use serde_json::{json, Value};

const TICK: Duration = Duration::from_millis(250);
// Агент считает файл брошенным через 20 секунд
const TOUCH: Duration = Duration::from_secs(2);
// После запуска звука игра ещё дорисовывает экран загрузки и проявляет меню
const SETTLE: Duration = Duration::from_secs(3);
const QUIET: Duration = Duration::from_secs(1);
const SETTLE_LIMIT: Duration = Duration::from_secs(15);
// Знакомой строки нет (моды её скрыли, ошибка загрузчика в окне игры): давно тихо — показываем как есть
const SILENCE: Duration = Duration::from_secs(45);
const LIMIT: Duration = Duration::from_secs(15 * 60);
// Агент показывает окно, когда кадры пойдут ровно, но не дольше 8 секунд
const SHOW_LIMIT: Duration = Duration::from_secs(12);

const LOADED: [&str; 3] = ["Sound engine started", "Error starting SoundSystem", "Failed to start the sound engine"];

pub struct Progress {
    started: Instant,
    last: Instant,
    marked: Option<Instant>,
    finished: bool,
    hidden: bool,
    shown: bool,
    closed: bool,
}

impl Progress {
    pub fn new(now: Instant) -> Self {
        Progress { started: now, last: now, marked: None, finished: false, hidden: false, shown: false, closed: false }
    }

    pub fn line(&mut self, text: &str, now: Instant) {
        if self.shown || text.contains("[RxStats:") {
            return;
        }
        if text.contains("[RxWindow]") {
            self.hidden |= text.contains("[RxWindow] hidden");
            self.shown |= text.contains("[RxWindow] shown");
            return;
        }
        self.last = now;
        if self.marked.is_none() && LOADED.iter().any(|mark| text.contains(mark)) {
            self.marked = Some(now);
        }
        // Эту строку пишет ModernFix, когда меню уже открыто
        self.finished |= text.contains("Game took ") && text.contains(" seconds to start");
    }

    pub fn close(&mut self) {
        self.closed = true;
    }

    pub fn loaded(&self, now: Instant) -> bool {
        let quiet = now.duration_since(self.last);
        self.finished
            || self.marked.is_some_and(|mark| {
                let since = now.duration_since(mark);
                since >= SETTLE && quiet >= QUIET || since >= SETTLE_LIMIT
            })
            || quiet >= SILENCE
            || now.duration_since(self.started) >= LIMIT
    }
}

// Файл-задвижка: имя задаёт интерфейс, оно же ушло агенту. Чужое имя не принимаем — файл потом удаляется
pub fn prepare(config: &Value) -> Option<PathBuf> {
    let path = PathBuf::from(config.get("windowGate").and_then(Value::as_str)?);
    let name = path.file_name()?.to_str()?;
    let token = name.strip_prefix("rxwindow-")?.strip_suffix(".lock")?;
    if !path.is_absolute() || token.is_empty() || !token.chars().all(|c| c.is_ascii_alphanumeric()) {
        return None;
    }
    std::fs::create_dir_all(path.parent()?).ok()?;
    std::fs::write(&path, b"1").ok()?;
    Some(path)
}

// Обновить время файла. Удалённый файл не создаём заново: «Показать сейчас» в лаунчере просто удаляет его
fn touch(path: &Path) -> bool {
    std::fs::OpenOptions::new().write(true).open(path).and_then(|mut file| file.write_all(b"1")).is_ok()
}

// Окно игры сможет выйти на передний план: иначе Windows только мигнёт им на панели задач
#[cfg(windows)]
fn allow_foreground(pid: u32) {
    unsafe { windows_sys::Win32::UI::WindowsAndMessaging::AllowSetForegroundWindow(pid) };
}

#[cfg(not(windows))]
fn allow_foreground(_pid: u32) {}

pub fn watch(progress: Arc<Mutex<Progress>>, gate: Option<PathBuf>, pid: u32, sink: crate::game::Sink) {
    tauri::async_runtime::spawn(async move {
        let mut touched = Instant::now();
        let mut released: Option<Instant> = None;
        loop {
            tokio::time::sleep(TICK).await;
            let now = Instant::now();
            let (loaded, hidden, shown, closed, seconds) = match progress.lock() {
                Ok(state) => (state.loaded(now), state.hidden, state.shown, state.closed, now.duration_since(state.started).as_secs_f32()),
                Err(_) => (true, false, false, false, 0.0),
            };
            if closed {
                break;
            }
            if released.is_none() {
                let mut open = loaded || shown;
                if let Some(path) = gate.as_deref().filter(|_| !open) {
                    if now.duration_since(touched) >= TOUCH {
                        touched = now;
                        touch(path);
                    }
                    open = !path.exists();
                }
                if !open {
                    continue;
                }
                allow_foreground(pid);
                if let Some(path) = &gate {
                    let _ = std::fs::remove_file(path);
                }
                released = Some(now);
            }
            if !hidden || shown || released.is_some_and(|at| now.duration_since(at) >= SHOW_LIMIT) {
                crate::logs::write("info", &format!("Game: loaded in {seconds:.1} s [pid={pid}] [window hidden={hidden}]"));
                sink("ready", json!({"seconds": seconds, "hidden": hidden}));
                break;
            }
        }
        if let Some(path) = &gate {
            let _ = std::fs::remove_file(path);
        }
    });
}
