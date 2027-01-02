// Проверки ядра (cargo test): то, что раньше проверяли тесты JS-реализации на Electron
use std::collections::HashMap;
use std::io::Write;
use std::net::IpAddr;

use serde_json::json;

fn jar(entries: &[(&str, &[u8])]) -> Vec<u8> {
    let mut buffer = std::io::Cursor::new(Vec::new());
    {
        let mut writer = zip::ZipWriter::new(&mut buffer);
        for (name, data) in entries {
            writer.start_file(*name, zip::write::SimpleFileOptions::default()).unwrap();
            writer.write_all(data).unwrap();
        }
        writer.finish().unwrap();
    }
    buffer.into_inner()
}

fn scan(entries: &[(&str, &[u8])]) -> serde_json::Value {
    let dir = std::env::temp_dir().join(format!("rx-test-{:016x}", rand::random::<u64>()));
    std::fs::create_dir_all(&dir).unwrap();
    let file = dir.join("mod.jar");
    std::fs::write(&file, jar(entries)).unwrap();
    let result = crate::modscan::scan_file(&file);
    let _ = std::fs::remove_dir_all(&dir);
    result
}

fn ids(result: &serde_json::Value) -> Vec<String> {
    result["findings"].as_array().unwrap().iter().map(|f| f["id"].as_str().unwrap().to_string()).collect()
}

#[test]
fn game_output_survives_non_utf8_lines() {
    let output: &[u8] = b"first\r\n\xcf\xf0\xe8\xe2\xe5\xf2\n\xd0\x9f\xd1\x80\n\nlast";
    let lines = tauri::async_runtime::block_on(async {
        let mut reader = crate::lines::Lines::new(output);
        let mut lines = Vec::new();
        while let Some(line) = reader.next().await {
            lines.push(line);
        }
        lines
    });
    assert_eq!(lines.len(), 5);
    assert_eq!(lines[0], "first");
    assert!(!lines[1].is_empty());
    assert_eq!(lines[2], "\u{41f}\u{440}");
    assert_eq!(lines[3], "");
    assert_eq!(lines[4], "last");
}

#[test]
fn archive_replaces_only_complete_files() {
    let dir = tempfile::tempdir().unwrap();
    let target = dir.path().join("saved.txt");
    std::fs::write(&target, b"previous").unwrap();
    assert!(crate::archive::write_entry(&b"short"[..], &target, 8).is_err());
    assert_eq!(std::fs::read(&target).unwrap(), b"previous");
    crate::archive::write_entry(&b"complete"[..], &target, 8).unwrap();
    assert_eq!(std::fs::read(&target).unwrap(), b"complete");
    assert_eq!(dir.path().read_dir().unwrap().count(), 1);
}

#[test]
fn concurrent_scans_of_full_pack_agree() {
    let data = tempfile::tempdir().unwrap();
    let mods = data.path().join("mods");
    std::fs::create_dir(&mods).unwrap();
    for i in 0..320 {
        let name = format!("example-{i:03}.jar");
        std::fs::write(mods.join(name), jar(&[("version.txt", i.to_string().as_bytes())])).unwrap();
    }
    let scan = || crate::modscan::scan_dir(data.path(), mods.to_str().unwrap(), true).unwrap().0;
    let first = scan();
    assert_eq!(first["scanned"], 320);
    assert!(first["files"].as_array().unwrap().iter().all(|f| f["verdict"] == "clean"));
    std::thread::scope(|s| {
        let a = s.spawn(scan);
        let b = s.spawn(scan);
        for report in [a.join().unwrap(), b.join().unwrap()] {
            assert_eq!(report["cached"], 320);
            assert_eq!(report["timedOut"], false);
        }
    });
    assert_eq!(scan()["cached"], 320);
}

#[test]
fn resolved_scope_includes_new_children() {
    let dir = tempfile::tempdir().unwrap();
    let parent = dunce::canonicalize(dir.path()).unwrap();
    let resolved = crate::scope::resolved_path(&dir.path().join("mods/new.jar")).unwrap();
    assert_eq!(resolved, parent.join("mods/new.jar"));
    assert!(crate::scope::is_same_or_child(&resolved, &parent));
    assert!(!crate::scope::is_same_or_child(&parent, &resolved));
}

#[test]
fn mod_scan_reuses_only_identical_content() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("sample.jar");
    let scan = || crate::modscan::scan_dir(dir.path(), dir.path().to_str().unwrap(), true).unwrap().0;
    std::fs::write(&path, jar(&[("version.txt", b"1")])).unwrap();
    let first = scan();
    assert_eq!(first["scanned"], 1);
    assert_eq!(scan()["cached"], 1);
    std::fs::write(&path, jar(&[("version.txt", b"2")])).unwrap();
    let next = scan();
    assert_eq!(next["scanned"], 1);
    assert_ne!(next["files"][0]["sha1"], first["files"][0]["sha1"]);
    std::fs::write(&path, jar(&[("pending.jar", b"unfinished")])).unwrap();
    assert_eq!(scan()["files"][0]["verdict"], "unknown");
}

#[test]
fn local_addresses_are_blocked() {
    for ip in ["127.0.0.1", "10.1.2.3", "192.168.0.1", "172.16.5.4", "169.254.1.1", "100.64.0.1", "0.0.0.0", "::1", "fe80::1", "fc00::1", "::ffff:127.0.0.1"] {
        assert!(crate::http::is_local_ip(ip.parse::<IpAddr>().unwrap()), "{ip} must be local");
    }
    for ip in ["8.8.8.8", "1.1.1.1", "2606:4700:4700::1111"] {
        assert!(!crate::http::is_local_ip(ip.parse::<IpAddr>().unwrap()), "{ip} must be public");
    }
}

#[test]
fn guarded_urls() {
    let ok = |u: &str| crate::http::guarded_url_ok_for_test(u);
    assert!(ok("https://cdn.modrinth.com/data/x.jar"));
    for bad in ["http://cdn.modrinth.com/x.jar", "https://localhost/x", "https://a.localhost/x", "https://printer.local/x", "https://127.0.0.1/x",
        "https://user:pass@cdn.modrinth.com/x", "https://[::1]/x", "https://10.0.0.5/x"] {
        assert!(!ok(bad), "{bad} must be rejected");
    }
}

#[test]
fn game_window_opens_after_loading() {
    use std::time::{Duration, Instant};
    let start = Instant::now();
    let at = |ms: u64| start + Duration::from_millis(ms);
    let mut game = crate::gate::Progress::new(start);
    game.line("[12:00:01] [Render thread/INFO]: Reloading ResourceManager: vanilla", at(10_000));
    assert!(!game.loaded(at(30_000)), "a slow pack may be silent for a while");
    game.line("[12:00:30] [Render thread/INFO]: Sound engine started", at(31_000));
    assert!(!game.loaded(at(33_900)), "the menu is not drawn yet");
    game.line("[12:00:33] [Render thread/INFO]: Created: 1024x512x4 minecraft:textures/atlas/blocks.png-atlas", at(33_900));
    assert!(!game.loaded(at(34_500)), "still working");
    assert!(game.loaded(at(34_900)));
    // Лог не умолкает — ждём не дольше 15 секунд; ModernFix сам пишет, что меню открыто
    let mut noisy = crate::gate::Progress::new(start);
    noisy.line("Sound engine started", at(1_000));
    noisy.line("spam", at(15_500));
    assert!(!noisy.loaded(at(15_900)) && noisy.loaded(at(16_000)));
    let mut fix = crate::gate::Progress::new(start);
    fix.line("[main/WARN]: Game took 30.303 seconds to start", at(1_000));
    assert!(fix.loaded(at(1_000)));
    // Знакомых строк нет; строки агента молчание не прерывают
    let mut silent = crate::gate::Progress::new(start);
    silent.line("[RxStats:abc] READY", at(20_000));
    silent.line("[RxWindow] hidden", at(20_000));
    assert!(!silent.loaded(at(44_000)) && silent.loaded(at(45_000)));
}

#[test]
fn window_gate_accepts_only_its_own_file() {
    let dir = std::env::temp_dir().join(format!("rx-gate-{}", std::process::id()));
    let config = |name: &str| json!({"windowGate": dir.join(name).to_string_lossy()});
    let path = crate::gate::prepare(&config("rxwindow-0a1b2c3d.lock")).unwrap();
    assert!(path.is_file());
    for name in ["options.txt", "rxwindow-.lock", "rxwindow-a b.lock", "rxwindow-1.txt"] {
        assert!(crate::gate::prepare(&config(name)).is_none(), "{name}");
        assert!(!dir.join(name).exists());
    }
    assert!(crate::gate::prepare(&json!({"windowGate": "rxwindow-1.lock"})).is_none(), "relative path");
    assert!(crate::gate::prepare(&json!({})).is_none());
    std::fs::remove_dir_all(&dir).unwrap();
}

#[test]
fn curseforge_key_goes_only_to_its_file_server() {
    let cdn = |u: &str| crate::curseforge::is_cdn(&reqwest::Url::parse(u).unwrap());
    assert!(cdn("https://edge.forgecdn.net/files/3040/523/jei.jar"));
    assert!(cdn("https://EDGE.forgecdn.net/files/3040/523/jei.jar"));
    assert!(cdn("https://mediafilez.forgecdn.net/files/3040/523/jei.jar"));
    for bad in ["http://edge.forgecdn.net/a.jar", "https://edge.forgecdn.net:8443/a.jar", "https://edge.forgecdn.net.example.com/a.jar", "https://edgeforgecdn.net/a.jar",
        "https://edge.forgecdn.net@example.com/a.jar", "https://example.com/edge.forgecdn.net/a.jar", "https://cdn.modrinth.com/a.jar"] {
        assert!(!cdn(bad), "{bad} must not get the key");
    }
}

#[test]
fn archive_paths() {
    for bad in ["../x", "a/../../x", "C:/x", "/etc/x", "\\\\server\\x", "con.txt", "a/nul", "a/b.", "a/b ", "x\u{1}y"] {
        assert!(crate::archive::safe_relative(bad).is_none(), "{bad:?} must be unsafe");
    }
    assert!(crate::archive::safe_relative("mods/sodium.jar").is_some());
    assert!(crate::archive::safe_relative("overrides\\config\\a.toml").is_some());
}

#[test]
fn os_rules() {
    let features: HashMap<String, bool> = HashMap::new();
    let allow_windows = json!([{"action": "allow", "os": {"name": "windows"}}]);
    let allow_osx = json!([{"action": "allow", "os": {"name": "osx"}}]);
    let disallow_osx = json!([{"action": "allow"}, {"action": "disallow", "os": {"name": "osx"}}]);
    let demo = json!([{"action": "allow", "features": {"is_demo_user": true}}]);
    assert!(crate::game::rules_allow(Some(&allow_windows), &features));
    assert!(!crate::game::rules_allow(Some(&allow_osx), &features));
    assert!(crate::game::rules_allow(Some(&disallow_osx), &features));
    assert!(!crate::game::rules_allow(Some(&demo), &features));
    assert!(crate::game::rules_allow(None, &features));
}

#[test]
fn maven_paths() {
    assert_eq!(crate::gamefiles::maven_path("net.fabricmc:fabric-loader:0.16.9").unwrap(), "net/fabricmc/fabric-loader/0.16.9/fabric-loader-0.16.9.jar");
    assert_eq!(crate::gamefiles::maven_path("org.lwjgl:lwjgl:3.3.3:natives-windows").unwrap(), "org/lwjgl/lwjgl/3.3.3/lwjgl-3.3.3-natives-windows.jar");
    assert_eq!(crate::gamefiles::maven_path("a.b:c:1@zip").unwrap(), "a/b/c/1/c-1.zip");
    assert!(crate::gamefiles::maven_path("a:..:1").is_none());
    assert!(crate::gamefiles::maven_path("only:two").is_none());
}

#[test]
fn stealer_scan() {
    let clean = scan(&[("fabric.mod.json", b"{\"id\":\"demo\"}"), ("demo/Mod.class", b"\x01PrismLauncher detected\x01https://modrinth.com/mod/demo")]);
    assert_eq!(clean["verdict"], "clean", "{clean}");
    let webhook = scan(&[("a/Send.class", b"\x01https://discord.com/api/webhooks/1/2")]);
    assert_eq!(webhook["verdict"], "danger");
    assert!(ids(&webhook).contains(&"discordWebhook".to_string()));
    use base64::Engine;
    let encoded = base64::engine::general_purpose::STANDARD.encode("xhttps://api.telegram.org/bot1:A/sendDocument");
    let telegram = scan(&[("a/T.class", encoded.as_bytes())]);
    assert!(ids(&telegram).contains(&"telegramBotApi".to_string()), "{telegram}");
    // Адрес собран из массива байтов в байткоде (dup, bipush i, bipush c, bastore)
    let mut bytecode = vec![0xca, 0xfe, 0xba, 0xbe];
    for (index, byte) in b"https://discord.com/api/webhooks/1".iter().enumerate() {
        bytecode.extend_from_slice(&[0x59, 0x10, index as u8, 0x10, *byte, 0x54]);
    }
    let bytes = scan(&[("a/L.class", &bytecode)]);
    assert!(ids(&bytes).contains(&"discordWebhook".to_string()), "{bytes}");
    let stealer = scan(&[("s/G.class", b"\x01Local State\x01encrypted_key\x01Login Data\x01https://api.ipify.org")]);
    assert_eq!(stealer["findings"][0]["id"], "stealer");
    let jda = scan(&[("net/dv8tion/jda/api/JDA.class", b"getSessionId\x01getAccessToken")]);
    assert_eq!(jda["verdict"], "warning", "{jda}");
    let nested_inner = jar(&[("evil/S.class", b"\x01https://discord.com/api/webhooks/9/9")]);
    let nested = scan(&[("fabric.mod.json", b"{}"), ("META-INF/jars/inner.jar", &nested_inner)]);
    assert!(ids(&nested).contains(&"discordWebhook".to_string()), "{nested}");
    let script = scan(&[("run.bat", b"@echo off")]);
    assert!(ids(&script).contains(&"scriptFile".to_string()));
}

#[test]
fn command_history_passwords() {
    for line in ["/l secret", "/login p4ss", "/reg a a", "/authme:login hunter2", "/CP old new", "/2fa 123456"] {
        assert!(crate::vault::is_sensitive(line), "{line} must be hidden");
    }
    for line in ["/list", "/home", "/l", "/msg friend hi", "/logout", "/spawn"] {
        assert!(!crate::vault::is_sensitive(line), "{line} must stay");
    }
}

#[test]
fn log4j_events_become_text() {
    let mut log = crate::game::Log4jTextForTest::default();
    assert_eq!(log.push("plain line").unwrap(), "plain line\n");
    assert!(log.push(r#"<log4j:Event logger="x" timestamp="0" level="INFO" thread="Render thread">"#).is_none());
    assert!(log.push("  <log4j:Message><![CDATA[Hello ]]></log4j:Message>").is_none());
    let text = log.push("</log4j:Event>").unwrap();
    assert!(text.ends_with("[Render thread/INFO]: Hello\n"), "{text}");
}

#[cfg(windows)]
#[test]
fn safe_storage_roundtrip() {
    let dir = std::env::temp_dir().join(format!("rx-secure-{:016x}", rand::random::<u64>()));
    std::fs::create_dir_all(&dir).unwrap();
    let sealed = crate::secure::encrypt(&dir, "rx1_secret-token").unwrap();
    assert!(sealed.starts_with(b"v10"));
    assert_eq!(crate::secure::decrypt(&dir, &sealed).unwrap(), "rx1_secret-token");
    let _ = std::fs::remove_dir_all(&dir);
}

#[test]
fn scan_files_before_install() {
    let dir = std::env::temp_dir().join(format!("rx-stage-{:016x}", rand::random::<u64>()));
    std::fs::create_dir_all(&dir).unwrap();
    let bad = dir.join("bad.jar");
    std::fs::write(&bad, jar(&[("a/Send.class", b"\x01https://discord.com/api/webhooks/1/2")])).unwrap();
    let missing = dir.join("missing.jar").to_string_lossy().to_string();
    let result = crate::modscan::scan_files(&dir, &[bad.to_string_lossy().to_string(), missing]).unwrap().0;
    let files = result["files"].as_array().unwrap();
    assert_eq!(files[0]["verdict"], "danger");
    assert_eq!(files[0]["name"], "bad.jar");
    assert_eq!(files[0]["sha1"].as_str().unwrap().len(), 40);
    assert_eq!(files[1]["error"], "notFound");
    // Второй раз — из кеша по SHA-1
    let again = crate::modscan::scan_files(&dir, &[bad.to_string_lossy().to_string()]).unwrap().0;
    assert_eq!(again["files"][0]["verdict"], "danger");
    let _ = std::fs::remove_dir_all(&dir);
}

#[cfg(windows)]
#[test]
fn scope_paths_are_compared_without_tricks() {
    use crate::scope::key;
    assert_eq!(key(r"C:\Games\Minecraft").as_deref(), Some(r"c:\games\minecraft"));
    assert_eq!(key("c:/games/./Minecraft/").as_deref(), Some(r"c:\games\minecraft"));
    // «..» раскрывается до сравнения, выйти из папки через него нельзя
    assert_eq!(key(r"C:\Games\Minecraft\..\..\Users\x").as_deref(), Some(r"c:\users\x"));
    // Windows отбрасывает точки и пробелы в конце имён
    assert_eq!(key(r"C:\Games\Minecraft. \mods").as_deref(), Some(r"c:\games\minecraft\mods"));
    assert_eq!(key(r"\\?\C:\Games").as_deref(), Some(r"c:\games"));
    assert_eq!(key(r"C:\").as_deref(), Some(r"c:\"));
    assert_eq!(key(r"\\Server\Share\dir").as_deref(), Some(r"\\server\share\dir"));
    // Относительные пути, потоки NTFS и устройства не принимаются
    for bad in [r"mods\a.jar", "C:mods", r"C:\Games\file.txt:stream", r"\\.\PhysicalDrive0", ""] {
        assert_eq!(key(bad), None, "{bad} must be rejected");
    }
}

#[cfg(windows)]
#[test]
fn launcher_game_dir_is_read_from_properties() {
    use crate::scope::property_game_dir;
    let text = concat!("#comment\n", r"minecraft.gamedir.other=E\:\\no", "\n", r" minecraft.gamedir = D\:\\Games\\TL\u0020Game", "\nlocale=ru");
    assert_eq!(property_game_dir(text), Some(std::path::PathBuf::from(r"D:\Games\TL Game")));
    assert_eq!(property_game_dir(r"minecraft.gamedir=relative\\dir"), None);
    assert_eq!(property_game_dir("locale=ru"), None);
}

#[test]
fn folder_is_listed_in_one_call() {
    let dir = std::env::temp_dir().join(format!("rx-list-{:016x}", rand::random::<u64>()));
    std::fs::create_dir_all(dir.join("world").join("region")).unwrap();
    std::fs::write(dir.join("mod.jar"), b"PK\x03\x04rest").unwrap();
    std::fs::write(dir.join("world").join("level.dat"), b"12345").unwrap();
    std::fs::write(dir.join("world").join("region").join("r.0.0.mca"), b"x").unwrap();

    let flat = crate::fsops::list_dir(&dir, 1, 4, 100).unwrap();
    assert_eq!(flat.len(), 2);
    let jar = flat.iter().find(|item| item["name"] == "mod.jar").unwrap();
    assert_eq!(jar["kind"], "file");
    assert_eq!(jar["size"], 8);
    assert_eq!(jar["head"], "504b0304");
    assert!(jar["mtimeMs"].as_f64().unwrap() > 0.0);
    assert_eq!(flat.iter().find(|item| item["name"] == "world").unwrap()["kind"], "dir");

    // Два уровня: содержимое мира видно, папка регионов — нет
    let deep = crate::fsops::list_dir(&dir, 2, 0, 100).unwrap();
    let names: Vec<&str> = deep.iter().map(|item| item["name"].as_str().unwrap()).collect();
    assert!(names.contains(&r"world\level.dat"), "{names:?}");
    assert!(names.contains(&r"world\region"));
    assert!(!names.iter().any(|name| name.ends_with(".mca")));
    assert!(deep.iter().all(|item| item.get("head").is_none()));

    assert_eq!(crate::fsops::list_dir(&dir, 8, 0, 2).unwrap().len(), 2);
    assert!(crate::fsops::list_dir(&dir.join("missing"), 1, 0, 10).is_err());
    let _ = std::fs::remove_dir_all(&dir);
}

#[test]
fn version_folder_names_like_other_launchers() {
    use crate::loaders::valid_folder_name;
    for good in ["Fabric 1.21.4", "OptiFine 1.20.1 (HD U I6)", "fabric-loader-0.16.10-1.21.4", "1.21.4", "Сборка 1.20"] {
        assert!(valid_folder_name(good), "{good} must be accepted");
    }
    for bad in ["", ".", "..", "a/b", r"a\b", "C:x", "x?", "x*", "x|y", "name.", "name ", " name", "x\u{0007}"] {
        assert!(!valid_folder_name(bad), "{bad:?} must be rejected");
    }
}

fn temp_root(tag: &str) -> std::path::PathBuf {
    let root = std::env::temp_dir().join(format!("rx-{tag}-{:016x}", rand::random::<u64>()));
    std::fs::create_dir_all(root.join("versions")).unwrap();
    root
}

fn write_json(path: std::path::PathBuf, value: serde_json::Value) {
    std::fs::create_dir_all(path.parent().unwrap()).unwrap();
    std::fs::write(path, serde_json::to_vec(&value).unwrap()).unwrap();
}

#[test]
fn custom_version_with_spaces_launches_and_repairs_itself() {
    let root = temp_root("custom");
    // Как у TLauncher: «Fabric 1.21.4» поверх 1.21.4
    write_json(root.join("versions/Fabric 1.21.4/Fabric 1.21.4.json"), json!({"id": "Fabric 1.21.4", "inheritsFrom": "1.21.4", "type": "release"}));
    let config = crate::loaders::custom_config("Fabric 1.21.4", &root).unwrap();
    assert_eq!(config["version"]["custom"], "Fabric 1.21.4");
    assert_eq!(config["version"]["number"], "1.21.4");

    // Папку переименовали, файлы внутри остались со старым именем — манифест и jar восстанавливаются
    write_json(root.join("versions/Моя версия/old-name.json"), json!({"id": "old-name", "inheritsFrom": "1.20.1"}));
    std::fs::write(root.join("versions/Моя версия/old-name.jar"), b"PK\x03\x04").unwrap();
    let config = crate::loaders::custom_config("Моя версия", &root).unwrap();
    assert_eq!(config["version"]["number"], "1.20.1");
    let restored: serde_json::Value = serde_json::from_slice(&std::fs::read(root.join("versions/Моя версия/Моя версия.json")).unwrap()).unwrap();
    assert_eq!(restored["id"], "Моя версия");
    assert!(root.join("versions/Моя версия/Моя версия.jar").is_file());

    // Нет файлов — понятная ошибка с кодом, а не молчаливое «нет конфигурации»
    std::fs::create_dir_all(root.join("versions/Пустая")).unwrap();
    assert_eq!(crate::loaders::custom_config("Пустая", &root).unwrap_err().code.as_deref(), Some("version_missing"));
    assert_eq!(crate::loaders::custom_config("Нет такой", &root).unwrap_err().code.as_deref(), Some("version_missing"));
    assert_eq!(crate::loaders::custom_config("a/../b", &root).unwrap_err().code.as_deref(), Some("version_name"));
    let _ = std::fs::remove_dir_all(&root);
}

#[test]
fn pinned_and_any_installed_loader_work_without_network() {
    let root = temp_root("loader");
    let profile = |id: &str, loader: &str| json!({"id": id, "inheritsFrom": "1.21.4", "libraries": [{"name": format!("net.fabricmc:fabric-loader:{loader}")}, {"name": "org.ow2.asm:asm:9.7"}]});
    // Закреплённая версия сборки уже скачана — берётся с диска
    write_json(root.join("versions/fabric-1.21.4-0.20.1/fabric-1.21.4-0.20.1.json"), profile("fabric-1.21.4-0.20.1", "0.20.1"));
    let local = crate::loaders::local_config("fabric", "1.21.4", Some("0.20.1"), &root).unwrap();
    assert_eq!(local["version"]["custom"], "fabric-1.21.4-0.20.1");
    assert!(crate::loaders::local_config("fabric", "1.21.4", Some("0.19.0"), &root).is_none());

    // Нужной нет — запасной вариант: та же версия загрузчика под другим именем, иначе самая новая установленная
    write_json(root.join("versions/fabric-loader-0.16.10-1.21.4/fabric-loader-0.16.10-1.21.4.json"), profile("fabric-loader-0.16.10-1.21.4", "0.16.10"));
    write_json(root.join("versions/fabric-1.20.1/fabric-1.20.1.json"), json!({"id": "fabric-1.20.1", "inheritsFrom": "1.20.1", "libraries": [{"name": "net.fabricmc:fabric-loader:0.99.0"}]}));
    let same = crate::loaders::any_installed_fabric("fabric", "1.21.4", Some("0.16.10"), &root).unwrap();
    assert_eq!(same["version"]["custom"], "fabric-loader-0.16.10-1.21.4");
    let newest = crate::loaders::any_installed_fabric("fabric", "1.21.4", Some("0.19.0"), &root).unwrap();
    assert_eq!(newest["version"]["custom"], "fabric-1.21.4-0.20.1", "the newest installed loader for 1.21.4, never another game version");
    assert!(crate::loaders::any_installed_fabric("quilt", "1.21.4", None, &root).is_none());
    assert!(crate::loaders::any_installed_fabric("fabric", "1.19.2", None, &root).is_none());
    let _ = std::fs::remove_dir_all(&root);
}

// Релиз Horizon nightly 2026-11-22: настоящий SHA256SUMS и его подпись
const HORIZON_SUMS: &str = "55b17afb54469b2075951b6085d99e8410319af52eb7426c141decb8d168cf7b  horizon-linux-x86_64.tar.gz
479c3b70c2a7f2b83b86489d6686d6ce5a9dad7334ac3349eb383c6d637adfe5  horizon-windows-x64.zip
2083db3d1c0e7589521e949f0360f9d5a34bf82a5f66bfc69c6fa3f58d880a02  horizon-windows-arm64.zip
948dcbf83d45fe44970b557f253f90899d8748b27e0cdde77c745249a6b2f6a5  horizon-linux-musl-x86_64.tar.gz
654784fb2bf234d8c1889fc06fae6ce8792b6476d726ca5acc36e66023fb12c3  horizon-macos-arm64.zip
9d18bb5e42b4e563d6b3782217a10b06b05bbfa5e9d914adf26986bcd1ac6668  horizon-macos-x64.zip
bb09073e56eea47936c796680e7743d804ca64add5355c61721fd9579b4bfa1d  horizon-server-linux-x86_64.tar.gz
6df3e9ee34c4e651568be7d2cb2df193122b19b4083fcda391fe5ab7d5f0b719  horizon-source.tar.gz
b3ba960024ca0961a1b288d8437507957336bc78afc74dbff5c0eb99b468bb09  sdk.json\n";
const HORIZON_SIG: &str = "3OXJqDR8NjKNrzbDdC1zlpeD8BklokGRdjKaPeEtyti4ajLIlP14JDHrXS1xXezk/FASm54oGyNKRfzm3gf3Dw==";

#[test]
fn horizon_release_signature() {
    crate::horizon::verify_sums(HORIZON_SUMS.as_bytes(), HORIZON_SIG).expect("signed by the Horizon release key");
    // Подмена любого байта списка или подписи — отказ
    let tampered = HORIZON_SUMS.replacen("479c3b70", "479c3b71", 1);
    assert!(crate::horizon::verify_sums(tampered.as_bytes(), HORIZON_SIG).is_err());
    assert!(crate::horizon::verify_sums(HORIZON_SUMS.as_bytes(), &HORIZON_SIG.replacen('3', "4", 1)).is_err());
    assert!(crate::horizon::verify_sums(HORIZON_SUMS.as_bytes(), "not base64").is_err());
    assert_eq!(crate::horizon::sum_for(HORIZON_SUMS.as_bytes(), "horizon-windows-x64.zip").as_deref(),
        Some("479c3b70c2a7f2b83b86489d6686d6ce5a9dad7334ac3349eb383c6d637adfe5"));
    assert!(crate::horizon::sum_for(HORIZON_SUMS.as_bytes(), "windows-x64.zip").is_none());
}

#[test]
fn mirrors_rewrite_known_hosts_only() {
    use crate::mirrors::rewrite;
    let asset = "https://resources.download.minecraft.net/ab/abcdef";
    assert_eq!(rewrite("official", asset).as_deref(), Some(asset));
    assert_eq!(rewrite("rx", asset).as_deref(), Some("https://rxlauncher.xyz/mirror/assets/ab/abcdef"));
    assert_eq!(rewrite("bmclapi", asset).as_deref(), Some("https://bmclapi2.bangbang93.com/assets/ab/abcdef"));
    assert_eq!(rewrite("bmclapi", "https://maven.neoforged.net/releases/net/neoforged/neoforge/x.jar").as_deref(),
        Some("https://bmclapi2.bangbang93.com/maven/net/neoforged/neoforge/x.jar"));
    assert_eq!(rewrite("rx", "https://meta.fabricmc.net/v2/versions/loader?x=1").as_deref(), Some("https://rxlauncher.xyz/mirror/fabric-meta/v2/versions/loader?x=1"));
    assert_eq!(rewrite("rx", "https://example.com/file.jar"), None);
    assert_eq!(rewrite("rx", "http://libraries.minecraft.net/a.jar"), None);
    assert_eq!(rewrite("bmclapi", "https://meta.quiltmc.org/v3/versions/game"), None);
    assert_eq!(crate::mirrors::normalize("mirror"), "bmclapi");
    assert_eq!(crate::mirrors::normalize("weird"), "auto");
}

#[test]
fn media_sources_and_priority() {
    use crate::media::{app_source, browser_source, priority, Kind};
    assert_eq!(app_source("Spotify.exe"), Kind::App("spotify"));
    assert_eq!(app_source("SpotifyAB.SpotifyMusic_zpdnekdrzrea0!Spotify"), Kind::App("spotify"));
    assert_eq!(app_source("ru.yandex.desktop.music"), Kind::App("yandex-music"));
    assert_eq!(app_source("com.github.th-ch.youtube-music"), Kind::App("youtube-music"));
    assert_eq!(app_source("chrome.exe"), Kind::Browser);
    assert_eq!(app_source("MSEdge"), Kind::Browser);
    assert_eq!(app_source("Microsoft.ZuneMusic_8wekyb3d8bbwe!Microsoft.ZuneMusic"), Kind::Other);
    let titles = vec!["Новая вкладка - Google Chrome".to_string(), "Blinding Lights - YouTube Music - Google Chrome".to_string()];
    assert_eq!(browser_source("Blinding Lights", &titles), Some("youtube-music"));
    assert_eq!(browser_source("Other song", &titles), Some("youtube-music"));
    let two = vec!["Song A by X | SoundCloud".to_string(), "Song B - YouTube Music".to_string()];
    assert_eq!(browser_source("Song B", &two), Some("youtube-music"));
    assert_eq!(browser_source("Song C", &two), None);
    assert_eq!(browser_source("Video", &["Funny cats - YouTube - Google Chrome".to_string()]), None);
    assert!(priority("spotify") > priority("soundcloud") && priority("soundcloud") > priority("youtube-music"));
    assert_eq!(priority("youtube-music"), priority("yandex-music"));
}

#[test]
fn launch_env_drops_java_injection() {
    let config = json!({"env": {"MESA_GL_VERSION_OVERRIDE": "4.5", "JAVA_TOOL_OPTIONS": "-javaagent:x.jar", "_java_options": "-Dx", "1BAD": "x", "BAD-NAME": "x", "PATH": "C:/evil"}});
    let env = crate::game::launch_env(&config);
    assert_eq!(env, vec![("MESA_GL_VERSION_OVERRIDE".to_string(), "4.5".to_string())]);
}

#[test]
fn log_batch_joins_and_caps() {
    let mut batch = crate::game::LogBatch::default();
    assert_eq!(batch.take(), None);
    batch.push("a".into());
    batch.push("b".into());
    assert_eq!(batch.take().as_deref(), Some("a\nb"));
    assert_eq!(batch.take(), None);
    for i in 0..20_005 {
        batch.push(format!("{i}"));
    }
    let text = batch.take().unwrap();
    assert!(text.starts_with("[RxCore]: 5 log line(s) skipped\n5\n"));
    assert!(text.ends_with("\n20004"));
}

#[test]
fn lan_port_detection() {
    use crate::game::parse_lan_port;
    assert_eq!(parse_lan_port("[14:02:11] [Render thread/INFO]: [CHAT] Local game hosted on port 54321"), Some(54321));
    assert_eq!(parse_lan_port("[14:02:11] [Server thread/INFO]: Started serving on 49152"), Some(49152));
    assert_eq!(parse_lan_port("[14:02:11] [Server thread/INFO]: Started serving on 0.0.0.0:50100"), Some(50100));
    assert_eq!(parse_lan_port("[CHAT] Локальная игра открыта на порту [51234]"), Some(51234));
    assert_eq!(parse_lan_port("[CHAT] Порт локального сервера: 60123."), Some(60123));
    assert_eq!(parse_lan_port("[CHAT] Gra lokalna jest dostępna na porcie 55555"), Some(55555));
    assert_eq!(parse_lan_port("Local game hosted on port 80"), None);
    assert_eq!(parse_lan_port("Connecting to mc.hypixel.net, 25565"), None);
}

#[test]
fn deep_link_validation() {
    use crate::system::{extract_deep_link, sanitize_deep_link};
    assert_eq!(sanitize_deep_link("rxlauncher://pack/RX1-AbCdEf1234_x").as_deref(), Some("rxlauncher://pack/RX1-AbCdEf1234_x"));
    assert_eq!(sanitize_deep_link("rxlauncher://play/mc.hypixel.net:25565/").as_deref(), Some("rxlauncher://play/mc.hypixel.net:25565"));
    assert_eq!(sanitize_deep_link("rxlauncher://launch/Fabric%201.21.4").as_deref(), Some("rxlauncher://launch/Fabric%201.21.4"));
    assert_eq!(sanitize_deep_link("rxlauncher://join/RXS-AB12CD").as_deref(), Some("rxlauncher://join/RXS-AB12CD"));
    assert_eq!(sanitize_deep_link("rxlauncher://join/rxs-ab12cd/Steve_1/").as_deref(), Some("rxlauncher://join/RXS-AB12CD/Steve_1"));
    assert_eq!(sanitize_deep_link("rxlauncher://invite/Steve_1").as_deref(), Some("rxlauncher://invite/Steve_1"));
    for bad in ["rxlauncher://join/RX1-AB12CD", "rxlauncher://join/RXS-AB", "rxlauncher://join/RXS-AB12CD/a/b", "rxlauncher://join/RXS-AB12CD/../x", "rxlauncher://invite/no nick", "rxlauncher://invite/ab"] {
        assert_eq!(sanitize_deep_link(bad), None, "{bad} must be rejected");
    }
    for bad in ["https://rxlauncher.xyz", "rxlauncher://exec/calc", "rxlauncher://play/bad host", "rxlauncher://pack/notrx", "rxlauncher://launch/a\nb"] {
        assert_eq!(sanitize_deep_link(bad), None, "{bad} must be rejected");
    }
    let found = extract_deep_link(vec!["RxLauncher.exe".into(), "rxlauncher://play/rxlauncher.xyz:25510".into()]);
    assert_eq!(found.as_deref(), Some("rxlauncher://play/rxlauncher.xyz:25510"));
}

#[test]
fn neoforge_versions_match_the_game() {
    use crate::loaders::neoforge_prefix;
    assert_eq!(neoforge_prefix("1.21.1"), "21.1.");
    assert_eq!(neoforge_prefix("1.21"), "21.0.");
    assert_eq!(neoforge_prefix("26.1"), "26.1.0.");
    assert_eq!(neoforge_prefix("26.1.2"), "26.1.2.");
}

#[test]
fn tunnel_frame_encoding() {
    let frame = crate::tunnel::encode_frame(4, 0x01020304, b"ping");
    assert_eq!(frame.len(), 13);
    assert_eq!(frame[0], 4);
    assert_eq!(&frame[1..5], &[1, 2, 3, 4]);
    assert_eq!(&frame[5..9], &[0, 0, 0, 4]);
    assert_eq!(&frame[9..], b"ping");
}

#[test]
fn broken_loader_profile_is_downloaded_again() {
    let root = temp_root("profile");
    let config = json!({"version": {"number": "1.21.4", "type": "release", "custom": "fabric-1.21.4"}});
    let file = root.join("versions").join("fabric-1.21.4").join("fabric-1.21.4.json");
    let good = json!({"id": "fabric-1.21.4", "inheritsFrom": "1.21.4", "libraries": [{"name": "net.fabricmc:fabric-loader:0.16.9"}]});
    assert!(!crate::loaders::checked_recently(&config, "1.21.4", &root), "no file yet");
    write_json(file.clone(), good);
    assert!(crate::loaders::checked_recently(&config, "1.21.4", &root));
    assert!(!crate::loaders::checked_recently(&config, "1.21.5", &root), "profile of another game version");
    std::fs::write(&file, b"{\"id\": \"fabric-1.21").unwrap();
    assert!(!crate::loaders::checked_recently(&config, "1.21.4", &root), "cut in the middle");
    let _ = std::fs::remove_dir_all(&root);
}
