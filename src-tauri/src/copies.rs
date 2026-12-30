// Портативные копии RxLauncher на этом компьютере. Установщик портативную копию не видит и ставит рядом пустую,
// а ярлыки ведут уже в неё — кажется, что все сборки и аккаунты пропали. Поэтому портативная копия записывает,
// где она лежит (%APPDATA%\rxclient\copies.json), а установленная и сам установщик предлагают открыть именно её
use std::path::{Path, PathBuf};

use serde_json::{json, Value};
use tauri::{AppHandle, Manager};

use crate::bridge::{ok, BridgeError, BridgeResult};

const LIMIT: usize = 5;

fn list_file() -> PathBuf {
    crate::paths::appdata().join("rxclient").join("copies.json")
}

fn same(a: &Path, b: &Path) -> bool {
    a.to_string_lossy().to_lowercase() == b.to_string_lossy().to_lowercase()
}

fn current() -> Option<PathBuf> {
    std::env::current_exe().ok().map(|exe| dunce::simplified(&exe).to_path_buf())
}

pub fn parse(text: &str) -> Vec<PathBuf> {
    serde_json::from_str::<Value>(text).ok()
        .and_then(|data| data.get("copies").and_then(Value::as_array).cloned())
        .unwrap_or_default().iter()
        .filter_map(Value::as_str)
        .map(PathBuf::from)
        .collect()
}

// «"D:\Apps\RxLauncher\RxLauncher.exe" "%1"» → путь к лаунчеру
pub fn exe_from_command(command: &str) -> Option<PathBuf> {
    let (exe, _) = command.trim().strip_prefix('"')?.split_once('"')?;
    (!exe.is_empty()).then(|| PathBuf::from(exe))
}

// Копия, которой уже пользовались: сам лаунчер, отметка портативной версии и настройки на месте
pub fn usable(exe: &Path) -> bool {
    let is_exe = exe.extension().map(|ext| ext.eq_ignore_ascii_case("exe")).unwrap_or(false);
    let Some(dir) = exe.parent() else { return false };
    is_exe && exe.is_absolute() && exe.is_file()
        && crate::paths::detect_portable_in(dir).is_some()
        && dir.join("data").join("config.json").is_file()
}

pub fn tidy(found: Vec<PathBuf>, own: Option<&Path>, valid: impl Fn(&Path) -> bool) -> Vec<PathBuf> {
    let mut result: Vec<PathBuf> = Vec::new();
    for exe in found {
        if own.map(|own| same(own, &exe)).unwrap_or(false) || result.iter().any(|item| same(item, &exe)) || !valid(&exe) {
            continue;
        }
        result.push(exe);
        if result.len() == LIMIT { break; }
    }
    result
}

// Флешку и сетевой диск не запоминаем: на чужом компьютере после них не должно оставаться следов
#[cfg(windows)]
fn on_fixed_drive(path: &Path) -> bool {
    use std::os::windows::ffi::OsStrExt;
    use std::path::{Component, Prefix};
    let Some(Component::Prefix(prefix)) = path.components().next() else { return false };
    let Prefix::Disk(letter) = prefix.kind() else { return false };
    let root: Vec<u16> = std::ffi::OsString::from(format!("{}:\\", letter as char)).encode_wide().chain([0]).collect();
    const DRIVE_FIXED: u32 = 3;
    unsafe { windows_sys::Win32::Storage::FileSystem::GetDriveTypeW(root.as_ptr()) == DRIVE_FIXED }
}

#[cfg(not(windows))]
fn on_fixed_drive(_path: &Path) -> bool {
    true
}

fn trusted(exe: &Path) -> bool {
    on_fixed_drive(exe) && usable(exe)
}

// Версии до 5.4 списка не вели, но ссылки rxlauncher:// всегда открывает копия, которую запускали последней
fn protocol_exe() -> Option<PathBuf> {
    let key = winreg::RegKey::predef(winreg::enums::HKEY_CURRENT_USER)
        .open_subkey(r"Software\Classes\rxlauncher\shell\open\command").ok()?;
    exe_from_command(&key.get_value::<String, _>("").ok()?)
}

fn read_list() -> Vec<PathBuf> {
    std::fs::read_to_string(list_file()).map(|text| parse(&text)).unwrap_or_default()
}

// При запуске, до register_protocol: иначе запись о прежней копии уже переписана на эту
pub fn startup() {
    let own = current();
    let known = read_list();
    let mut found = Vec::new();
    if crate::paths::is_portable() { found.extend(own.clone()); }
    found.extend(protocol_exe());
    found.extend(known.iter().cloned());
    let list = tidy(found, None, trusted);
    if list.is_empty() || list == known { return; }
    let file = list_file();
    let text = json!({"copies": list}).to_string();
    let written = file.parent().map(std::fs::create_dir_all).transpose().and_then(|_| std::fs::write(&file, text));
    if let Err(error) = written {
        crate::logs::write("warn", &format!("Copies: could not save the list: {error}"));
    }
}

// Другие портативные копии. Сначала ссылка, потом список: startup() пишет список раньше, чем меняется ссылка
pub fn others() -> Vec<PathBuf> {
    if crate::paths::is_portable() { return Vec::new(); }
    let protocol = protocol_exe();
    let mut found = read_list();
    found.extend(protocol);
    tidy(found, current().as_deref(), trusted)
}

// Закрыть эту копию и открыть выбранную. Новая не должна стартовать раньше, чем закроется эта: одновременно
// работает только один лаунчер, и вторая копия просто показала бы окно первой
pub fn open(app: &AppHandle, payload: &Value) -> BridgeResult {
    let wanted = payload.get("exe").and_then(Value::as_str).unwrap_or("");
    let exe = others().into_iter().find(|copy| same(copy, Path::new(wanted)))
        .ok_or_else(|| BridgeError::code("Unknown launcher copy", "badCopy"))?;
    let state = app.state::<crate::state::AppState>();
    if state.game_active() {
        return Err(BridgeError::code("The game is running", "gameRunning"));
    }
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        let own = current().ok_or_else(|| BridgeError::new("Could not find this launcher"))?;
        let shortcuts = payload.get("shortcuts").and_then(Value::as_bool).unwrap_or(false);
        let script = r#"
$ErrorActionPreference = 'SilentlyContinue'
$dir = Split-Path -Parent $env:RX_COPY_TO
if ($env:RX_COPY_LINKS -eq '1') {
    $wsh = New-Object -ComObject WScript.Shell
    $programs = $wsh.SpecialFolders('Programs')
    foreach ($folder in @($wsh.SpecialFolders('Desktop'), $programs, (Join-Path $programs 'RxLauncher'))) {
        $file = Join-Path $folder 'RxLauncher.lnk'
        if (-not (Test-Path -LiteralPath $file)) { continue }
        $lnk = $wsh.CreateShortcut($file)
        if ($lnk.TargetPath -ine $env:RX_COPY_FROM) { continue }
        $lnk.TargetPath = $env:RX_COPY_TO
        $lnk.WorkingDirectory = $dir
        $lnk.IconLocation = ($env:RX_COPY_TO + ',0')
        $lnk.Save()
    }
}
Wait-Process -Id ([int]$env:RX_COPY_PID) -Timeout 20
Start-Process -FilePath $env:RX_COPY_TO -WorkingDirectory $dir
"#;
        std::process::Command::new("powershell.exe")
            .args(["-NoProfile", "-NonInteractive", "-WindowStyle", "Hidden", "-Command", script])
            .env("RX_COPY_TO", &exe)
            .env("RX_COPY_FROM", &own)
            .env("RX_COPY_PID", std::process::id().to_string())
            .env("RX_COPY_LINKS", if shortcuts { "1" } else { "0" })
            .creation_flags(CREATE_NO_WINDOW)
            .spawn()
            .map_err(|e| BridgeError::new(e.to_string()))?;
    }
    crate::logs::write("info", "Copies: switching to the portable copy");
    state.set_force_close(true);
    app.exit(0);
    ok(true)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_the_list_and_the_protocol_command() {
        assert_eq!(parse(r#"{"copies":["D:\\Apps\\Rx\\RxLauncher.exe",7]}"#), vec![PathBuf::from(r"D:\Apps\Rx\RxLauncher.exe")]);
        assert!(parse("broken").is_empty());
        assert!(parse(r#"{"copies":"x"}"#).is_empty());
        assert_eq!(exe_from_command(r#""D:\My Apps\RxLauncher.exe" "%1""#), Some(PathBuf::from(r"D:\My Apps\RxLauncher.exe")));
        assert_eq!(exe_from_command(r"D:\RxLauncher.exe %1"), None);
        assert_eq!(exe_from_command("\"\" x"), None);
    }

    #[test]
    fn only_a_used_portable_copy_counts() {
        let dir = std::env::temp_dir().join(format!("rx-copies-{}", rand::random::<u64>()));
        std::fs::create_dir_all(dir.join("data")).unwrap();
        let exe = dir.join("RxLauncher.exe");
        assert!(!usable(&exe), "no launcher");
        std::fs::write(&exe, b"MZ").unwrap();
        assert!(!usable(&exe), "not portable");
        std::fs::write(dir.join("portable.txt"), b"").unwrap();
        assert!(!usable(&exe), "never used");
        std::fs::write(dir.join("data").join("config.json"), b"{}").unwrap();
        assert!(usable(&exe));
        assert!(!usable(&dir.join("portable.txt")), "not an exe");
        assert!(!usable(Path::new("RxLauncher.exe")), "relative path");
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn the_list_has_no_repeats_and_no_self() {
        let list = |names: &[&str]| names.iter().map(PathBuf::from).collect::<Vec<_>>();
        let found = list(&["D:\\A\\Rx.exe", "d:\\a\\RX.exe", "C:\\Own\\Rx.exe", "E:\\Bad\\Rx.exe", "D:\\B\\Rx.exe"]);
        let result = tidy(found, Some(Path::new("c:\\own\\rx.exe")), |exe| !exe.starts_with("E:\\"));
        assert_eq!(result, list(&["D:\\A\\Rx.exe", "D:\\B\\Rx.exe"]));
        assert_eq!(tidy((0..9).map(|n| PathBuf::from(format!("D:\\{n}\\Rx.exe"))).collect(), None, |_| true).len(), LIMIT);
    }
}
