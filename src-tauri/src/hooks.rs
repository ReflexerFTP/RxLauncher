// Команды сборки перед запуском и после выхода из игры. Текст команд хранит только ядро (instance-hooks.json),
// а новую команду сохраняет лишь после подтверждения в системном окне: интерфейс сам не может ни задать, ни выполнить чужую команду
use std::collections::BTreeMap;
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::time::Duration;

use serde_json::{json, Map, Value};
use tauri::{AppHandle, Manager};
use tauri_plugin_dialog::{DialogExt, MessageDialogButtons, MessageDialogKind};
use tokio::io::AsyncReadExt;

use crate::bridge::{blocking, ok, BridgeError, BridgeResult};
use crate::state::AppState;

const MAX_COMMAND: usize = 2000;
const MAX_OUTPUT: usize = 32 * 1024;
const TIMEOUT: Duration = Duration::from_secs(600);

fn file(user_data: &Path) -> PathBuf {
    user_data.join("instance-hooks.json")
}

fn valid_id(id: &str) -> bool {
    !id.is_empty() && id.len() <= 128 && id.chars().all(|c| c.is_ascii_alphanumeric() || "._+-".contains(c)) && !id.starts_with('.')
}

fn read_all(user_data: &Path) -> Map<String, Value> {
    std::fs::read(file(user_data)).ok()
        .and_then(|data| serde_json::from_slice::<Value>(&data).ok())
        .and_then(|value| value.as_object().cloned())
        .unwrap_or_default()
}

fn command_of(all: &Map<String, Value>, id: &str, kind: &str) -> String {
    all.get(id).and_then(|entry| entry.get(kind)).and_then(Value::as_str).unwrap_or("").to_string()
}

fn arg<'a>(args: &'a Value, name: &str) -> &'a str {
    args.get(name).and_then(Value::as_str).unwrap_or("")
}

pub fn get(app: &AppHandle, args: &Value) -> BridgeResult {
    let id = arg(args, "id");
    if !valid_id(id) {
        return Err(BridgeError::new("Invalid instance id"));
    }
    let all = read_all(&app.state::<AppState>().user_data);
    ok(json!({"pre": command_of(&all, id, "pre"), "post": command_of(&all, id, "post")}))
}

fn clean(command: &str) -> Result<String, BridgeError> {
    let text = command.trim().to_string();
    if text.len() > MAX_COMMAND || text.contains('\0') || text.contains('\n') || text.contains('\r') {
        return Err(BridgeError::new("Invalid command"));
    }
    Ok(text)
}

// Сохранить команды сборки. Изменённая непустая команда требует подтверждения пользователя в системном окне
pub async fn set(app: &AppHandle, args: Value) -> BridgeResult {
    let id = arg(&args, "id").to_string();
    if !valid_id(&id) {
        return Err(BridgeError::new("Invalid instance id"));
    }
    let pre = clean(arg(&args, "pre"))?;
    let post = clean(arg(&args, "post"))?;
    let title = arg(&args, "title").chars().take(80).collect::<String>();
    let prompt = arg(&args, "prompt").chars().take(400).collect::<String>();
    let app = app.clone();
    blocking(move || {
        let user_data = app.state::<AppState>().user_data.clone();
        let mut all = read_all(&user_data);
        let changed: Vec<(&str, &String)> = [("pre", &pre), ("post", &post)].into_iter()
            .filter(|(kind, value)| !value.is_empty() && command_of(&all, &id, kind) != **value)
            .collect();
        if !changed.is_empty() {
            let listing = changed.iter().map(|(kind, value)| format!("{}:\n{}", if *kind == "pre" { "▶" } else { "■" }, value)).collect::<Vec<_>>().join("\n\n");
            let confirmed = app.dialog()
                .message(format!("{prompt}\n\n{listing}"))
                .title(if title.is_empty() { "RxLauncher".to_string() } else { title })
                .kind(MessageDialogKind::Warning)
                .buttons(MessageDialogButtons::OkCancel)
                .blocking_show();
            if !confirmed {
                return ok(json!({"saved": false}));
            }
        }
        if pre.is_empty() && post.is_empty() {
            all.remove(&id);
        } else {
            all.insert(id.clone(), json!({"pre": pre, "post": post}));
        }
        let data = serde_json::to_vec_pretty(&Value::Object(all)).map_err(|e| BridgeError::new(e.to_string()))?;
        let target = file(&user_data);
        let temp = target.with_extension("json.tmp");
        std::fs::write(&temp, data).and_then(|_| std::fs::rename(&temp, &target)).map_err(|e| BridgeError::new(e.to_string()))?;
        crate::logs::write("info", &format!("Hooks: saved for {id}"));
        ok(json!({"saved": true}))
    })
    .await
}

// Убрать команды удалённой сборки (без подтверждения: это только удаление)
pub fn forget(app: &AppHandle, args: &Value) -> BridgeResult {
    let id = arg(args, "id");
    if !valid_id(id) {
        return Err(BridgeError::new("Invalid instance id"));
    }
    let user_data = app.state::<AppState>().user_data.clone();
    let mut all = read_all(&user_data);
    if all.remove(id).is_some() {
        let data = serde_json::to_vec_pretty(&Value::Object(all)).map_err(|e| BridgeError::new(e.to_string()))?;
        std::fs::write(file(&user_data), data).map_err(|e| BridgeError::new(e.to_string()))?;
    }
    ok(Value::Null)
}

fn tail(bytes: &[u8]) -> String {
    let start = bytes.len().saturating_sub(MAX_OUTPUT);
    String::from_utf8_lossy(&bytes[start..]).to_string()
}

// Выполнить сохранённую команду сборки: cmd /C на Windows, sh -c на остальных. Ждём до 10 минут
pub async fn run(app: &AppHandle, args: Value) -> BridgeResult {
    let id = arg(&args, "id").to_string();
    let kind = arg(&args, "kind").to_string();
    if !valid_id(&id) || (kind != "pre" && kind != "post") {
        return Err(BridgeError::new("Invalid hook request"));
    }
    let command = command_of(&read_all(&app.state::<AppState>().user_data), &id, &kind);
    if command.is_empty() {
        return ok(json!({"ran": false}));
    }
    let cwd = arg(&args, "cwd").to_string();
    crate::scope::check(&cwd, crate::scope::Access::Read, "hooks")?;
    if !Path::new(&cwd).is_dir() {
        return Err(BridgeError::new("Hook directory does not exist"));
    }
    // Переменные для команды: только INST_* с простыми именами
    let env: BTreeMap<String, String> = args.get("env").and_then(Value::as_object).map(|map| map.iter()
        .filter(|(key, _)| key.starts_with("INST_") && key.len() <= 40 && key.chars().all(|c| c.is_ascii_uppercase() || c.is_ascii_digit() || c == '_'))
        .filter_map(|(key, value)| value.as_str().map(|v| (key.clone(), v.chars().take(4096).collect())))
        .collect()).unwrap_or_default();

    #[cfg(windows)]
    let mut process = {
        let mut process = tokio::process::Command::new("cmd");
        process.arg("/D").arg("/S").arg("/C").raw_arg(format!("\"{command}\""));
        process.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
        process
    };
    #[cfg(not(windows))]
    let mut process = {
        let mut process = tokio::process::Command::new("sh");
        process.arg("-c").arg(&command);
        process
    };
    process.current_dir(&cwd).envs(&env).stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::piped()).kill_on_drop(true);
    crate::logs::write("info", &format!("Hooks: running {kind} for {id}"));
    let mut child = process.spawn().map_err(|e| BridgeError::new(format!("Cannot start command: {e}")))?;
    let mut stdout = child.stdout.take();
    let mut stderr = child.stderr.take();
    let read = async move {
        let mut out = Vec::new();
        let mut err = Vec::new();
        let (_, _) = tokio::join!(
            async { if let Some(s) = stdout.as_mut() { let _ = s.read_to_end(&mut out).await; } },
            async { if let Some(s) = stderr.as_mut() { let _ = s.read_to_end(&mut err).await; } }
        );
        out.extend_from_slice(&err);
        out
    };
    let result = tokio::time::timeout(TIMEOUT, async {
        let output = read.await;
        let status = child.wait().await;
        (output, status)
    }).await;
    match result {
        Ok((output, status)) => {
            let code = status.ok().and_then(|s| s.code()).unwrap_or(-1);
            crate::logs::write("info", &format!("Hooks: {kind} for {id} exited with {code}"));
            ok(json!({"ran": true, "code": code, "output": tail(&output), "timedOut": false}))
        }
        Err(_) => {
            crate::logs::write("warn", &format!("Hooks: {kind} for {id} timed out"));
            ok(json!({"ran": true, "code": -1, "output": "", "timedOut": true}))
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ids_and_commands_are_checked() {
        assert!(valid_id("my_pack-2"));
        assert!(!valid_id("../evil"));
        assert!(!valid_id(".hidden"));
        assert!(clean("echo hi").is_ok());
        assert!(clean("echo a\nrm").is_err());
        assert_eq!(tail(&vec![b'a'; MAX_OUTPUT + 10]).len(), MAX_OUTPUT);
    }
}
