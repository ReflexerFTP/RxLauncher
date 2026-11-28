// Источники загрузки файлов игры и загрузчиков: серверы Mojang/Fabric/Forge, зеркало RxLauncher и BMCLAPI.
// «auto» раз в 20 минут проверяет все источники параллельно и ставит первым самый быстрый рабочий;
// остальные остаются запасными. Явный выбор в настройках ставит источник первым, но не отключает остальные.
// Файлы всё равно сверяются по SHA-1/размеру, поэтому зеркалу доверять не нужно.
use std::sync::Mutex;
use std::time::{Duration, Instant};

use serde_json::{json, Value};

pub const RX: &str = "https://rxlauncher.xyz/mirror";
pub const BMCLAPI: &str = "https://bmclapi2.bangbang93.com";
pub const IDS: [&str; 3] = ["official", "rx", "bmclapi"];
const PROBE_URL: &str = "https://piston-meta.mojang.com/mc/game/version_manifest_v2.json";
const PROBE_TTL: Duration = Duration::from_secs(20 * 60);
const PROBE_RETRY: Duration = Duration::from_secs(2 * 60);
const PROBE_TIMEOUT: Duration = Duration::from_secs(5);

struct Probe {
    at: Instant,
    results: Vec<(&'static str, Option<u64>)>,
}

static SOURCE: Mutex<String> = Mutex::new(String::new());
static PROBE: Mutex<Option<Probe>> = Mutex::new(None);
static PROBING: tokio::sync::Mutex<()> = tokio::sync::Mutex::const_new(());

// Настройка «Источник загрузки» (auto | official | rx | bmclapi; старое «mirror» = BMCLAPI)
pub fn normalize(source: &str) -> &'static str {
    match source {
        "official" => "official",
        "rx" => "rx",
        "bmclapi" | "mirror" => "bmclapi",
        _ => "auto",
    }
}

pub fn set_source(source: &str) {
    if let Ok(mut current) = SOURCE.lock() {
        *current = normalize(source).to_string();
    }
}

fn current_source() -> &'static str {
    SOURCE.lock().map(|s| normalize(&s)).unwrap_or("auto")
}

// Адрес того же файла на зеркале (None — у зеркала такого нет)
pub fn rewrite(mirror: &str, url: &str) -> Option<String> {
    let parsed = reqwest::Url::parse(url).ok()?;
    if parsed.scheme() != "https" {
        return None;
    }
    let host = parsed.host_str()?;
    let path = parsed.path();
    let query = parsed.query().map(|q| format!("?{q}")).unwrap_or_default();
    match mirror {
        "official" => Some(url.to_string()),
        "rx" => {
            let prefix = match host {
                "resources.download.minecraft.net" => "/assets",
                "libraries.minecraft.net" => "/libraries",
                "piston-meta.mojang.com" => "/piston-meta",
                "piston-data.mojang.com" => "/piston-data",
                "launchermeta.mojang.com" => "/launchermeta",
                "launcher.mojang.com" => "/launcher",
                "meta.fabricmc.net" => "/fabric-meta",
                "maven.fabricmc.net" => "/fabric-maven",
                "meta.quiltmc.org" => "/quilt-meta",
                "maven.quiltmc.org" => "/quilt-maven",
                "maven.minecraftforge.net" => "/forge-maven",
                "files.minecraftforge.net" => "/forge-files",
                "maven.neoforged.net" => "/neoforge-maven",
                _ => return None,
            };
            Some(format!("{RX}{prefix}{path}{query}"))
        }
        "bmclapi" => {
            let mapped = match host {
                "resources.download.minecraft.net" => format!("/assets{path}"),
                "libraries.minecraft.net" => format!("/maven{path}"),
                "piston-meta.mojang.com" | "piston-data.mojang.com" | "launchermeta.mojang.com" | "launcher.mojang.com" => path.to_string(),
                "meta.fabricmc.net" => format!("/fabric-meta{path}"),
                "maven.fabricmc.net" | "maven.minecraftforge.net" => format!("/maven{path}"),
                "maven.neoforged.net" => format!("/maven{}", path.strip_prefix("/releases").unwrap_or(path)),
                _ => return None,
            };
            Some(format!("{BMCLAPI}{mapped}{query}"))
        }
        _ => None,
    }
}

async fn probe_all() -> Vec<(&'static str, Option<u64>)> {
    let checks = IDS.iter().map(|id| async move {
        let url = rewrite(id, PROBE_URL).unwrap_or_else(|| PROBE_URL.to_string());
        (*id, crate::http::probe(&url, PROBE_TIMEOUT).await)
    });
    futures_util::future::join_all(checks).await
}

fn fresh(probe: &Probe) -> bool {
    let ttl = if probe.results.iter().any(|(_, ms)| ms.is_some()) { PROBE_TTL } else { PROBE_RETRY };
    probe.at.elapsed() < ttl
}

// Результаты проверки (кэш на 20 минут; если всё было недоступно — перепроверка через 2 минуты)
pub async fn results(force: bool) -> Vec<(&'static str, Option<u64>)> {
    if !force {
        if let Ok(probe) = PROBE.lock() {
            if let Some(probe) = probe.as_ref().filter(|p| fresh(p)) {
                return probe.results.clone();
            }
        }
    }
    let _guard = PROBING.lock().await;
    if !force {
        if let Ok(probe) = PROBE.lock() {
            if let Some(probe) = probe.as_ref().filter(|p| fresh(p)) {
                return probe.results.clone();
            }
        }
    }
    let results = probe_all().await;
    let summary: Vec<String> = results.iter().map(|(id, ms)| format!("{id}={}", ms.map(|m| format!("{m}ms")).unwrap_or_else(|| "down".into()))).collect();
    crate::logs::write("info", &format!("Mirrors: {}", summary.join(", ")));
    if let Ok(mut probe) = PROBE.lock() {
        *probe = Some(Probe {at: Instant::now(), results: results.clone()});
    }
    results
}

// Порядок источников: выбранный в настройках первым, остальные — по скорости; недоступные в конце
pub async fn order(source: Option<&str>) -> Vec<&'static str> {
    let source = source.map(normalize).unwrap_or_else(current_source);
    let mut ranked = results(false).await;
    ranked.sort_by_key(|(id, ms)| (ms.is_none(), ms.unwrap_or(u64::MAX), IDS.iter().position(|x| x == id)));
    let mut ids: Vec<&'static str> = ranked.into_iter().map(|(id, _)| id).collect();
    if source != "auto" {
        ids.retain(|id| *id != source);
        ids.insert(0, source);
    }
    ids
}

// Все адреса файла в порядке попыток
pub async fn urls(url: &str, source: Option<&str>) -> Vec<String> {
    let mut list: Vec<String> = Vec::new();
    for id in order(source).await {
        if let Some(candidate) = rewrite(id, url) {
            if !list.contains(&candidate) {
                list.push(candidate);
            }
        }
    }
    if list.is_empty() {
        list.push(url.to_string());
    }
    list
}

// GET с перебором источников: 404 у одного — пробуем следующий
pub async fn get_bytes(url: &str, idle: Duration, max: u64) -> Result<Vec<u8>, crate::bridge::BridgeError> {
    let mut last = None;
    for candidate in urls(url, None).await {
        match crate::http::get_bytes(&candidate, idle, max).await {
            Ok(body) => return Ok(body),
            Err(error) => last = Some(error),
        }
    }
    Err(last.unwrap_or_else(|| crate::bridge::BridgeError::new(format!("Download failed: {url}"))))
}

// Для настроек: какие источники сейчас работают и какой выбран
pub async fn status(force: bool) -> Value {
    let results = results(force).await;
    let order = order(None).await;
    json!({
        "source": current_source(),
        "active": order.first().copied().unwrap_or("official"),
        "order": order,
        "mirrors": results.iter().map(|(id, ms)| json!({"id": id, "ok": ms.is_some(), "ms": ms})).collect::<Vec<_>>(),
    })
}
