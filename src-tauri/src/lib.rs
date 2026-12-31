// RxLauncher на Tauri: Rust-ядро (файлы, сеть, запуск игры, защита данных) + интерфейс на HTML/CSS/JS.
// Интерфейс обращается к ядру через протокол rxsync:// (см. bridge.rs), ядро сообщает о событиях через Tauri events «rx:*»
mod archive;
mod bridge;
mod copies;
mod curseforge;
mod discord;
mod fsops;
mod game;
mod gamefiles;
mod gate;
mod hooks;
mod horizon;
mod http;
mod ipc;
mod lines;
mod loaders;
mod logs;
mod loopback;
mod media;
mod mirrors;
mod modscan;
mod notify;
mod paths;
mod scope;
mod secure;
mod state;
mod status;
mod system;
mod tunnel;
mod updater;
mod vault;
mod window;

#[cfg(test)]
mod tests;

use tauri::{Emitter, Manager, WindowEvent};

pub fn run() {
    logs::init();
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, args, _cwd| {
            // Второй запуск: если передан rxlauncher:// — передаём в окно, затем показываем лаунчер
            if let Some(link) = system::extract_deep_link(args) {
                app.state::<state::AppState>().set_deep_link(link.clone());
                let _ = app.emit("rx:deep-link", link);
            }
            window::show_launcher(app);
        }))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .register_asynchronous_uri_scheme_protocol("rxsync", |ctx, request, responder| {
            bridge::handle(ctx.app_handle().clone(), request, responder);
        })
        .setup(|app| {
            app.manage(state::AppState::new(app.handle())?);
            {
                let state = app.state::<state::AppState>();
                scope::init(app.handle(), &state.user_data, &state.web_root);
                if let Some(link) = system::extract_deep_link(std::env::args()) {
                    state.set_deep_link(link);
                }
            }
            // История команд, оставшаяся в папках игры (например, после сбоя), — в хранилище
            let user_data = app.state::<state::AppState>().user_data.clone();
            std::thread::spawn(move || {
                let hidden = vault::protect_everywhere(&user_data, &[]);
                if hidden > 0 {
                    logs::write("info", &format!("CommandHistory: swept {hidden} folder(s) at startup"));
                }
                system::keep_custom_uninstaller();
                // Раньше ссылки: в ней ещё записана копия, которую запускали до этой
                copies::startup();
                system::register_protocol();
            });
            logs::write("info", &format!("RxLauncher {} started (Tauri {})", app.package_info().version, tauri::VERSION));
            updater::start(app.handle());
            app.manage(media::Reader::new(app.handle()));
            Ok(())
        })
        .on_page_load(|webview, payload| {
            // Окно показывает сам интерфейс (rx-window-show), когда готов первый кадр: так нет пустого тёмного окна.
            // Если интерфейс не дошёл до этого (ошибка при запуске) — показываем сами через пару секунд
            if payload.event() == tauri::webview::PageLoadEvent::Finished {
                let app = webview.app_handle().clone();
                std::thread::spawn(move || {
                    std::thread::sleep(std::time::Duration::from_millis(2500));
                    if !app.state::<state::AppState>().game_active() {
                        window::reveal(&app);
                    }
                });
            }
        })
        .on_webview_event(|webview, event| {
            // Перетащенные в лаунчер файлы и папки пользователь выбрал сам — интерфейс может с ними работать
            if let tauri::WebviewEvent::DragDrop(tauri::DragDropEvent::Enter { paths, .. } | tauri::DragDropEvent::Drop { paths, .. }) = event {
                for path in paths {
                    scope::grant(webview.app_handle(), path);
                }
            }
        })
        .on_window_event(|window, event| {
            // У окна с одной страницей Tauri шлёт перетаскивание событием окна, а не страницы — без этого
            // перетащенный мод с рабочего стола получал отказ доступа и считался «не JAR»
            if let WindowEvent::DragDrop(tauri::DragDropEvent::Enter { paths, .. } | tauri::DragDropEvent::Drop { paths, .. }) = event {
                for path in paths {
                    scope::grant(window.app_handle(), path);
                }
            }
            if let WindowEvent::CloseRequested { api, .. } = event {
                // Пока идёт игра, крестик (и Alt+F4) прячет лаунчер в трей, а не закрывает
                let state = window.state::<state::AppState>();
                api.prevent_close();
                if state.game_active() && !state.force_close() {
                    // Операции с треем могут вызвать вложенное оконное событие.
                    // Сначала возвращаем управление из обработчика CloseRequested.
                    let app = window.app_handle().clone();
                    tauri::async_runtime::spawn(async move {
                        let handle = app.clone();
                        let _ = app.run_on_main_thread(move || window::hide_launcher(&handle));
                    });
                } else if !state.force_close() {
                    state.set_force_close(true);
                    window.app_handle().exit(0);
                }
            }
        })
        .build(tauri::generate_context!())
        .expect("error while building RxLauncher")
        .run(|app, event| {
            if matches!(event, tauri::RunEvent::Exit) {
                tunnel::stop_all();
                if let Some(reader) = app.try_state::<media::Reader>() { reader.stop(); }
            }
        });
}
