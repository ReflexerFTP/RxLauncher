// Сведения о системе для модулей os и process интерфейса, завершение дерева процессов игры
use serde_json::{json, Value};
use tauri::{AppHandle, Manager};

use crate::bridge::{ok, BridgeResult};

fn registry_string(path: &str, name: &str) -> Option<String> {
    let key = winreg::RegKey::predef(winreg::enums::HKEY_LOCAL_MACHINE).open_subkey(path).ok()?;
    key.get_value::<String, _>(name).ok()
}

fn registry_u32(path: &str, name: &str) -> Option<u32> {
    let key = winreg::RegKey::predef(winreg::enums::HKEY_LOCAL_MACHINE).open_subkey(path).ok()?;
    key.get_value::<u32, _>(name).ok()
}

#[cfg(windows)]
fn memory() -> (u64, u64) {
    use windows_sys::Win32::System::SystemInformation::{GlobalMemoryStatusEx, MEMORYSTATUSEX};
    let mut status: MEMORYSTATUSEX = unsafe { std::mem::zeroed() };
    status.dwLength = std::mem::size_of::<MEMORYSTATUSEX>() as u32;
    if unsafe { GlobalMemoryStatusEx(&mut status) } == 0 {
        return (0, 0);
    }
    (status.ullTotalPhys, status.ullAvailPhys)
}

#[cfg(not(windows))]
fn memory() -> (u64, u64) {
    (0, 0)
}

pub fn free_memory() -> u64 {
    memory().1
}

pub fn uptime() -> f64 {
    #[cfg(windows)]
    {
        (unsafe { windows_sys::Win32::System::SystemInformation::GetTickCount64() }) as f64 / 1000.0
    }
    #[cfg(not(windows))]
    {
        0.0
    }
}

const NT: &str = r"SOFTWARE\Microsoft\Windows NT\CurrentVersion";
const CPU: &str = r"HARDWARE\DESCRIPTION\System\CentralProcessor\0";

pub fn info(app: &AppHandle) -> Value {
    let env = |name: &str| std::env::var(name).unwrap_or_default();
    let build: u32 = registry_string(NT, "CurrentBuildNumber").and_then(|b| b.parse().ok()).unwrap_or(0);
    let major = registry_u32(NT, "CurrentMajorVersionNumber").unwrap_or(10);
    let minor = registry_u32(NT, "CurrentMinorVersionNumber").unwrap_or(0);
    // ProductName на Windows 11 всё ещё «Windows 10 …» — как Node, поправляем по номеру сборки
    let mut product = registry_string(NT, "ProductName").unwrap_or_else(|| "Windows".into());
    if build >= 22000 {
        product = product.replace("Windows 10", "Windows 11");
    }
    let arch = match std::env::consts::ARCH {
        "x86_64" => "x64",
        "aarch64" => "arm64",
        "x86" => "ia32",
        other => other,
    };
    // Веб-интерфейсу нужны только эти пути для импорта из других лаунчеров.
    let environment: serde_json::Map<String, Value> = ["APPDATA", "LOCALAPPDATA"]
        .into_iter()
        .filter_map(|name| std::env::var(name).ok().map(|value| (name.to_owned(), Value::String(value))))
        .collect();
    let resources = app.path().resource_dir().map(|p| dunce::simplified(&p).to_path_buf()).unwrap_or_default();
    json!({
        "arch": arch,
        "release": format!("{major}.{minor}.{build}"),
        "version": product,
        "hostname": env("COMPUTERNAME"),
        "homedir": env("USERPROFILE"),
        "tmpdir": std::env::temp_dir().to_string_lossy().trim_end_matches('\\'),
        "totalmem": memory().0,
        "cpus": std::thread::available_parallelism().map(|n| n.get()).unwrap_or(1),
        "cpuModel": registry_string(CPU, "ProcessorNameString").map(|s| s.trim().to_string()).unwrap_or_default(),
        "cpuSpeed": registry_u32(CPU, "~MHz").unwrap_or(0),
        "username": env("USERNAME"),
        "env": environment,
        "pid": std::process::id(),
        "execPath": std::env::current_exe().map(|p| p.to_string_lossy().to_string()).unwrap_or_default(),
        "resourcesPath": resources,
        "cwd": std::env::current_dir().map(|p| p.to_string_lossy().to_string()).unwrap_or_default(),
        "versions": {
            "rxlauncher": app.package_info().version.to_string(),
            "tauri": tauri::VERSION,
            "webview": tauri::webview_version().unwrap_or_default(),
            "chrome": tauri::webview_version().unwrap_or_default(),
            "node": "",
            "electron": ""
        }
    })
}

// Окно удаления из «RxLauncher Setup» (resources\RxUninstall.exe): автообновление запускает NSIS Tauri,
// а тот возвращает в «Приложения» свой деинсталлятор — указываем снова на окно RxLauncher
pub fn keep_custom_uninstaller() {
    let Some(dir) = std::env::current_exe().ok().and_then(|exe| exe.parent().map(|p| p.to_path_buf())) else { return };
    let custom = dir.join("resources").join("RxUninstall.exe");
    if !custom.is_file() {
        return;
    }
    let Ok(key) = winreg::RegKey::predef(winreg::enums::HKEY_CURRENT_USER).open_subkey_with_flags(
        r"Software\Microsoft\Windows\CurrentVersion\Uninstall\RxLauncher",
        winreg::enums::KEY_READ | winreg::enums::KEY_WRITE,
    ) else { return };
    // Только запись этой копии лаунчера
    let location = key.get_value::<String, _>("InstallLocation").unwrap_or_default();
    if !location.trim_matches('"').eq_ignore_ascii_case(&dir.to_string_lossy()) {
        return;
    }
    let wanted = format!("\"{}\"", custom.display());
    if key.get_value::<String, _>("UninstallString").ok().as_deref() != Some(wanted.as_str()) {
        let _ = key.set_value("UninstallString", &wanted);
        let _ = key.set_value("QuietUninstallString", &format!("\"{}\" /S", dir.join("uninstall.exe").display()));
        crate::logs::write("info", "Uninstall entry points to RxUninstall again");
    }
}

// Завершить процесс со всеми дочерними (Minecraft запускает Java, та — свои процессы)
pub fn kill_tree(pid: u32) -> BridgeResult {
    if pid == 0 || pid == std::process::id() {
        return Err("Invalid process id".into());
    }
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        let status = std::process::Command::new("taskkill")
            .args(["/PID", &pid.to_string(), "/T", "/F"])
            .creation_flags(CREATE_NO_WINDOW)
            .status()
            .map_err(|e| crate::bridge::BridgeError::new(e.to_string()))?;
        if !status.success() {
            crate::logs::write("warn", &format!("taskkill {pid} exited with {status}"));
        }
    }
    ok(Value::Null)
}

// Автопривязка дискретной GPU (NVIDIA/AMD High Performance) в реестре Windows для javaw.exe / java.exe (без прав админа)
pub fn ensure_discrete_gpu(java: &std::path::Path) -> bool {
    let Some(name) = java.file_name().and_then(|n| n.to_str()) else { return false };
    if !name.eq_ignore_ascii_case("java.exe") && !name.eq_ignore_ascii_case("javaw.exe") {
        return false;
    }
    if !java.is_file() {
        return false;
    }
    #[cfg(windows)]
    {
        let canonical = dunce::canonicalize(java).unwrap_or_else(|_| java.to_path_buf());
        let path_str = canonical.to_string_lossy().to_string();
        let Ok((key, _)) = winreg::RegKey::predef(winreg::enums::HKEY_CURRENT_USER)
            .create_subkey(r"Software\Microsoft\DirectX\UserGpuPreferences") else { return false };
        let wanted = "GpuPreference=2;";
        if key.get_value::<String, _>(&path_str).ok().as_deref() == Some(wanted) {
            return true;
        }
        if key.set_value(&path_str, &wanted).is_ok() {
            crate::logs::write("info", &format!("GPU: High Performance assigned for {path_str}"));
            return true;
        }
        false
    }
    #[cfg(not(windows))]
    {
        false
    }
}

// Регистрация протокола rxlauncher:// в HKCU\Software\Classes\rxlauncher (без прав админа)
pub fn register_protocol() {
    #[cfg(windows)]
    {
        let Ok(exe) = std::env::current_exe() else { return };
        let exe_str = dunce::simplified(&exe).to_string_lossy().to_string();
        let hkcu = winreg::RegKey::predef(winreg::enums::HKEY_CURRENT_USER);
        let Ok((root, _)) = hkcu.create_subkey(r"Software\Classes\rxlauncher") else { return };
        let _ = root.set_value("", &"URL:RxLauncher Protocol");
        let _ = root.set_value("URL Protocol", &"");
        if let Ok((icon, _)) = hkcu.create_subkey(r"Software\Classes\rxlauncher\DefaultIcon") {
            let _ = icon.set_value("", &format!("\"{exe_str}\",0"));
        }
        if let Ok((cmd, _)) = hkcu.create_subkey(r"Software\Classes\rxlauncher\shell\open\command") {
            let wanted = format!("\"{exe_str}\" \"%1\"");
            if cmd.get_value::<String, _>("").ok().as_deref() != Some(wanted.as_str()) {
                let _ = cmd.set_value("", &wanted);
                crate::logs::write("info", "Protocol rxlauncher:// registered");
            }
        }
    }
}

fn valid_nick(nick: &str) -> bool {
    (3..=16).contains(&nick.len()) && nick.chars().all(|c| c.is_ascii_alphanumeric() || c == '_')
}

// Валидация входящей ссылки rxlauncher:// (только разрешённые маршруты pack/play/launch/join/invite)
pub fn sanitize_deep_link(raw: &str) -> Option<String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() || trimmed.len() > 8192 || trimmed.chars().any(|c| c.is_control()) {
        return None;
    }
    let rest = trimmed.strip_prefix("rxlauncher://")
        .or_else(|| trimmed.strip_prefix("RXLAUNCHER://"))?;
    let rest = rest.trim_end_matches('/');
    if let Some(code) = rest.strip_prefix("pack/") {
        if code.starts_with("RX1-") && code.len() >= 10 && code.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_') {
            return Some(format!("rxlauncher://pack/{code}"));
        }
    } else if let Some(addr) = rest.strip_prefix("play/") {
        if !addr.is_empty() && addr.len() <= 260 && addr.chars().all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | ':')) {
            return Some(format!("rxlauncher://play/{addr}"));
        }
    } else if let Some(target) = rest.strip_prefix("join/") {
        // Мир друга: живой код сборки и, если есть, ник того, кто позвал
        let (code, nick) = target.split_once('/').map(|(code, nick)| (code, Some(nick))).unwrap_or((target, None));
        let code = code.to_ascii_uppercase();
        let valid = code.strip_prefix("RXS-").is_some_and(|id| (6..=10).contains(&id.len()) && id.chars().all(|c| c.is_ascii_alphanumeric()));
        if valid && nick.is_none_or(valid_nick) {
            return Some(match nick {
                Some(nick) => format!("rxlauncher://join/{code}/{nick}"),
                None => format!("rxlauncher://join/{code}"),
            });
        }
    } else if let Some(nick) = rest.strip_prefix("invite/") {
        if valid_nick(nick) {
            return Some(format!("rxlauncher://invite/{nick}"));
        }
    } else if let Some(ver) = rest.strip_prefix("launch/") {
        if !ver.is_empty() && ver.len() <= 384 && ver.chars().all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | '_' | '+' | '%')) {
            return Some(format!("rxlauncher://launch/{ver}"));
        }
    }
    None
}

pub fn extract_deep_link<I: IntoIterator<Item = String>>(args: I) -> Option<String> {
    args.into_iter().find_map(|arg| sanitize_deep_link(&arg))
}

// Ярлык сборки на рабочий стол (.lnk -> RxLauncher.exe "rxlauncher://launch/<versionId>")
pub fn create_desktop_shortcut(name: &str, version_id: &str) -> BridgeResult {
    let clean_name: String = name.trim()
        .chars()
        .filter(|c| !matches!(c, '\\' | '/' | ':' | '*' | '?' | '"' | '<' | '>' | '|') && !c.is_control())
        .take(64)
        .collect::<String>()
        .trim_end_matches(['.', ' '])
        .to_string();
    let trimmed_ver = version_id.trim();
    if trimmed_ver.is_empty() || trimmed_ver.len() > 128 || trimmed_ver == "." || trimmed_ver == ".."
        || trimmed_ver.contains(['/', '\\', '\0']) || trimmed_ver.chars().any(|c| c.is_control()) {
        return Err(crate::bridge::BridgeError::code("Invalid version id", "badVersion"));
    }
    let encoded_ver = percent_encoding::utf8_percent_encode(trimmed_ver, percent_encoding::NON_ALPHANUMERIC).to_string();
    let link = sanitize_deep_link(&format!("rxlauncher://launch/{encoded_ver}"))
        .ok_or_else(|| crate::bridge::BridgeError::code("Invalid version id", "badVersion"))?;
    if clean_name.is_empty() {
        return Err(crate::bridge::BridgeError::code("Invalid shortcut name", "badName"));
    }
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        let exe = std::env::current_exe().map_err(|e| crate::bridge::BridgeError::new(e.to_string()))?;
        let exe_str = dunce::simplified(&exe).to_string_lossy().to_string();
        let script = r#"
$wsh = New-Object -ComObject WScript.Shell
$desk = $wsh.SpecialFolders('Desktop')
$lnk = $wsh.CreateShortcut((Join-Path $desk ($env:RX_LNK_NAME + '.lnk')))
$lnk.TargetPath = $env:RX_LNK_TARGET
$lnk.Arguments = $env:RX_LNK_ARGS
$lnk.Description = $env:RX_LNK_DESC
$lnk.IconLocation = ($env:RX_LNK_TARGET + ',0')
$lnk.Save()
Write-Output $lnk.FullName
"#;
        let out = std::process::Command::new("powershell.exe")
            .args(["-NoProfile", "-NonInteractive", "-WindowStyle", "Hidden", "-Command", script])
            .env("RX_LNK_NAME", &clean_name)
            .env("RX_LNK_TARGET", &exe_str)
            .env("RX_LNK_ARGS", &link)
            .env("RX_LNK_DESC", format!("RxLauncher — {clean_name}"))
            .creation_flags(CREATE_NO_WINDOW)
            .output()
            .map_err(|e| crate::bridge::BridgeError::new(e.to_string()))?;
        if !out.status.success() {
            return Err(crate::bridge::BridgeError::new(String::from_utf8_lossy(&out.stderr).trim().to_string()));
        }
        let created = String::from_utf8_lossy(&out.stdout).trim().to_string();
        crate::logs::write("info", &format!("Shortcut created: {created} -> {link}"));
        ok(json!({"ok": true, "path": created}))
    }
    #[cfg(not(windows))]
    {
        Err(crate::bridge::BridgeError::new("Desktop shortcuts are only supported on Windows"))
    }
}
