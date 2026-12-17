// Пути лаунчера. По умолчанию данные в %APPDATA%\rxclient (как в Electron).
// Если рядом с RxLauncher.exe лежит файл portable.txt или rxlauncher.portable — включается портативный режим:
// все настройки, логи, аккаунты и папка игры хранятся прямо рядом с лаунчером (удобно для флешки и переноса)
use std::path::{Path, PathBuf};
use std::sync::OnceLock;

use tauri::{AppHandle, Manager};

static PORTABLE_ROOT: OnceLock<Option<PathBuf>> = OnceLock::new();

pub fn detect_portable_in(dir: &Path) -> Option<PathBuf> {
    if dir.join("portable.txt").is_file() || dir.join("rxlauncher.portable").is_file() {
        Some(dunce::simplified(dir).to_path_buf())
    } else {
        None
    }
}

pub fn portable_root() -> Option<PathBuf> {
    PORTABLE_ROOT
        .get_or_init(|| {
            let exe = std::env::current_exe().ok()?;
            let dir = exe.parent()?;
            detect_portable_in(dir)
        })
        .clone()
}

pub fn is_portable() -> bool {
    portable_root().is_some()
}

pub fn portable_game_dir() -> Option<PathBuf> {
    portable_root().map(|root| root.join("minecraft"))
}

pub fn appdata() -> PathBuf {
    std::env::var_os("APPDATA")
        .map(PathBuf::from)
        .unwrap_or_else(|| std::env::temp_dir())
}

pub fn user_data_dir() -> PathBuf {
    if let Some(root) = portable_root() {
        return root.join("data");
    }
    appdata().join("rxclient")
}

pub fn logs_dir() -> PathBuf {
    user_data_dir().join("logs")
}

// Папка с файлами интерфейса на диске (языки, данные OptiFine, агент плащей), которые код читает через fs
pub fn web_root(app: &AppHandle) -> PathBuf {
    #[cfg(feature = "devui")]
    if let Some(dir) = std::env::var_os("RX_WEB_ROOT") {
        return PathBuf::from(dir);
    }
    app.path()
        .resource_dir()
        .map(|dir| dunce::simplified(&dir).join("resources").join("web"))
        .unwrap_or_else(|_| PathBuf::from("resources").join("web"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn detects_portable_marker_files() {
        let dir = std::env::temp_dir().join(format!("rx-portable-test-{}", rand::random::<u64>()));
        std::fs::create_dir_all(&dir).unwrap();
        assert!(detect_portable_in(&dir).is_none());

        std::fs::write(dir.join("portable.txt"), b"portable").unwrap();
        assert_eq!(detect_portable_in(&dir), Some(dunce::simplified(&dir).to_path_buf()));

        std::fs::remove_file(dir.join("portable.txt")).unwrap();
        assert!(detect_portable_in(&dir).is_none());

        std::fs::write(dir.join("rxlauncher.portable"), b"").unwrap();
        assert_eq!(detect_portable_in(&dir), Some(dunce::simplified(&dir).to_path_buf()));

        let _ = std::fs::remove_dir_all(&dir);
    }
}
