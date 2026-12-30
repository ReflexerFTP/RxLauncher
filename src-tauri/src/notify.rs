// Уведомления Windows: друг зашёл в игру, сборка докачалась — пока лаунчер свёрнут или спрятан в трей.
// Когда их показывать, решает интерфейс (RxNotify.js); нажатие открывает лаунчер и возвращает интерфейсу id уведомления
use serde_json::{json, Value};
use tauri::AppHandle;

use crate::bridge::{blocking, ok, BridgeResult};

pub async fn show(app: &AppHandle, payload: Value) -> BridgeResult {
    let field = |key: &str, limit: usize| clean(payload.get(key).and_then(Value::as_str).unwrap_or(""), limit);
    let (id, title, text) = (field("id", 32), field("title", 120), field("text", 240));
    if title.is_empty() || !id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-') {
        return ok(json!({"shown": false}));
    }
    let app = app.clone();
    blocking(move || {
        let shown = match platform::show(&app, &id, &title, &text) {
            Ok(()) => true,
            Err(error) => {
                crate::logs::write("warn", &format!("Notification not shown: {error}"));
                false
            }
        };
        ok(json!({"shown": shown}))
    })
    .await
}

// Ник или название сборки — чужой текст: без управляющих символов и не длиннее, чем помещается в уведомление
fn clean(text: &str, limit: usize) -> String {
    text.split(|c: char| c.is_control() || c.is_whitespace()).filter(|part| !part.is_empty()).collect::<Vec<_>>().join(" ").chars().take(limit).collect()
}

fn escape(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    for c in text.chars() {
        match c {
            '&' => out.push_str("&amp;"),
            '<' => out.push_str("&lt;"),
            '>' => out.push_str("&gt;"),
            '"' => out.push_str("&quot;"),
            '\'' => out.push_str("&apos;"),
            // Такие символы в XML запрещены: с ними уведомление не покажется совсем
            '\u{fffe}' | '\u{ffff}' => {}
            c => out.push(c),
        }
    }
    out
}

fn toast_xml(title: &str, text: &str) -> String {
    let body = if text.is_empty() { String::new() } else { format!("<text>{}</text>", escape(text)) };
    format!("<toast><visual><binding template=\"ToastGeneric\"><text>{}</text>{body}</binding></visual></toast>", escape(title))
}

#[cfg(windows)]
mod platform {
    use std::sync::Once;

    use serde_json::json;
    use tauri::{AppHandle, Emitter, Manager};
    use windows::core::{Result, HSTRING};
    use windows::Data::Xml::Dom::XmlDocument;
    use windows::Foundation::TypedEventHandler;
    use windows::UI::Notifications::{ToastNotification, ToastNotificationManager};

    // Под этим именем Windows показывает уведомления и хранит настройку «разрешить» для лаунчера
    const APP_ID: &str = "xyz.rxlauncher.launcher";
    static REGISTERED: Once = Once::new();

    pub fn show(app: &AppHandle, id: &str, title: &str, text: &str) -> Result<()> {
        REGISTERED.call_once(|| register(app));
        let document = XmlDocument::new()?;
        document.LoadXml(&HSTRING::from(super::toast_xml(title, text)))?;
        let toast = ToastNotification::CreateToastNotification(&document)?;
        let (handle, clicked) = (app.clone(), id.to_string());
        toast.Activated(&TypedEventHandler::new(move |_, _| {
            crate::window::show_launcher(&handle);
            let _ = handle.emit("rx:notification", json!({"id": clicked}));
            Ok(())
        }))?;
        ToastNotificationManager::CreateToastNotifierWithId(&HSTRING::from(APP_ID))?.Show(&toast)
    }

    // Без записи о приложении Windows молча не показывает уведомления обычных программ
    fn register(app: &AppHandle) {
        let hkcu = winreg::RegKey::predef(winreg::enums::HKEY_CURRENT_USER);
        let Ok((key, _)) = hkcu.create_subkey(format!(r"Software\Classes\AppUserModelId\{APP_ID}")) else { return };
        let _ = key.set_value("DisplayName", &"RxLauncher");
        let icon = std::path::PathBuf::from(&app.state::<crate::state::AppState>().user_data).join("notify-icon.png");
        if icon.is_file() || std::fs::write(&icon, include_bytes!("../icons/128x128.png")).is_ok() {
            let _ = key.set_value("IconUri", &icon.to_string_lossy().to_string());
        }
    }
}

#[cfg(not(windows))]
mod platform {
    use tauri::AppHandle;

    pub fn show(_app: &AppHandle, _id: &str, _title: &str, _text: &str) -> Result<(), String> {
        Err("not supported".into())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn foreign_text_stays_text() {
        assert_eq!(clean("  Steve\u{0007}\n играет\t ", 120), "Steve играет");
        assert_eq!(clean("аааа", 2), "аа");
        assert_eq!(
            toast_xml("<b>\"Моды\" & 'карты'", ""),
            "<toast><visual><binding template=\"ToastGeneric\"><text>&lt;b&gt;&quot;Моды&quot; &amp; &apos;карты&apos;</text></binding></visual></toast>"
        );
        assert!(toast_xml("a", "b").contains("<text>a</text><text>b</text>"));
    }
}
