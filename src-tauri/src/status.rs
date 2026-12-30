// Состояние сервера Minecraft: онлайн, игроки, пинг и значок — тем же запросом, что и список серверов в самой игре (1.7+).
// Ничего о пользователе не отправляется: только адрес сервера, как того требует протокол
use std::io::{Error, ErrorKind, Result as IoResult};
use std::net::IpAddr;
use std::time::{Duration, Instant};

use serde_json::{json, Value};
use tokio::io::{AsyncRead, AsyncReadExt, AsyncWrite, AsyncWriteExt};
use tokio::net::TcpStream;
use tokio::time::timeout;

use crate::bridge::{ok, BridgeError, BridgeResult};

const TOTAL: Duration = Duration::from_secs(7);
const CONNECT: Duration = Duration::from_secs(4);
const PONG: Duration = Duration::from_secs(2);
const MAX_ANSWER: usize = 512 * 1024;
const MAX_ICON: usize = 64 * 1024;
const DEFAULT_PORT: u16 = 25565;

pub async fn check(address: &str) -> BridgeResult {
    let Some((host, port)) = parse(address) else {
        return Err(BridgeError::code("Invalid server address", "EINVAL"));
    };
    let answer = timeout(TOTAL, query(host, port)).await.ok().flatten();
    ok(answer.unwrap_or_else(|| json!({"online": false})))
}

// «host», «host:port», «[v6]:port»; доменные имена интерфейс уже перевёл в ASCII
fn parse(address: &str) -> Option<(String, Option<u16>)> {
    let address = address.trim();
    if address.is_empty() || address.len() > 320 {
        return None;
    }
    let (host, port) = match address.strip_prefix('[') {
        Some(rest) => {
            let (host, tail) = rest.split_once(']')?;
            host.parse::<std::net::Ipv6Addr>().ok()?;
            (host, if tail.is_empty() { None } else { Some(tail.strip_prefix(':')?) })
        }
        None => match address.split_once(':') {
            Some((host, port)) => (host, Some(port)),
            None => (address, None),
        },
    };
    let named = host.contains(':') || (!host.is_empty() && host.len() <= 253 && host.bytes().all(|c| c.is_ascii_alphanumeric() || matches!(c, b'.' | b'-' | b'_')));
    if !named {
        return None;
    }
    let port = match port {
        Some(text) => Some(text.parse::<u16>().ok().filter(|port| *port > 0)?),
        None => None,
    };
    Some((host.to_string(), port))
}

async fn query(host: String, port: Option<u16>) -> Option<Value> {
    // Адрес без порта может вести на другой сервер записью _minecraft._tcp (так делает и сама игра)
    let (target, target_port) = match port {
        Some(port) => (host.clone(), port),
        None if host.parse::<IpAddr>().is_ok() => (host.clone(), DEFAULT_PORT),
        None => {
            let name = host.clone();
            tokio::task::spawn_blocking(move || lookup_srv(&name)).await.ok().flatten().unwrap_or_else(|| (host.clone(), DEFAULT_PORT))
        }
    };
    let mut stream = timeout(CONNECT, TcpStream::connect((target.as_str(), target_port))).await.ok()?.ok()?;
    let _ = stream.set_nodelay(true);
    // Порт открыт, но ответ не разобрать (очень старый сервер, прокси) — сервер включён, без подробностей
    Some(status(&mut stream, &host, target_port).await.unwrap_or_else(|_| json!({"online": true})))
}

async fn status<S: AsyncRead + AsyncWrite + Unpin>(stream: &mut S, host: &str, port: u16) -> IoResult<Value> {
    let mut hello = vec![0x00];
    write_varint(&mut hello, -1);
    write_varint(&mut hello, host.len() as i32);
    hello.extend_from_slice(host.as_bytes());
    hello.extend_from_slice(&port.to_be_bytes());
    hello.push(0x01);
    let mut request = Vec::with_capacity(hello.len() + 4);
    write_varint(&mut request, hello.len() as i32);
    request.extend_from_slice(&hello);
    request.extend_from_slice(&[0x01, 0x00]);
    let asked = Instant::now();
    stream.write_all(&request).await?;
    stream.flush().await?;

    let packet = read_packet(stream).await?;
    let first_answer = asked.elapsed();
    let mut data = packet.as_slice();
    if take_varint(&mut data)? != 0 {
        return Err(bad("unexpected packet"));
    }
    let length = take_varint(&mut data)? as usize;
    let text = data.get(..length).ok_or_else(|| bad("short answer"))?;
    let info: Value = serde_json::from_slice(text).map_err(|_| bad("not JSON"))?;

    // Пинг — отдельным пакетом; сервер, закрывший соединение раньше, меряем по первому ответу
    let ping = timeout(PONG, pong(stream)).await.ok().and_then(|result| result.ok()).unwrap_or(first_answer);
    Ok(describe(&info, ping.as_millis() as u64))
}

async fn pong<S: AsyncRead + AsyncWrite + Unpin>(stream: &mut S) -> IoResult<Duration> {
    let sent = Instant::now();
    stream.write_all(&[0x09, 0x01, 0, 0, 0, 0, 0, 0, 0, 1]).await?;
    stream.flush().await?;
    let answer = read_packet(stream).await?;
    if answer.first() != Some(&0x01) {
        return Err(bad("unexpected packet"));
    }
    Ok(sent.elapsed())
}

fn describe(info: &Value, ping: u64) -> Value {
    let count = |key: &str| info.pointer(key).and_then(Value::as_i64).filter(|value| (0..=10_000_000).contains(value));
    let mut motd = String::new();
    plain_text(info.get("description").unwrap_or(&Value::Null), 0, &mut motd);
    let icon = info.get("favicon").and_then(Value::as_str).unwrap_or("").replace(['\n', '\r'], "");
    let icon = Some(icon).filter(|icon| icon.len() <= MAX_ICON && icon.strip_prefix("data:image/png;base64,")
        .is_some_and(|data| !data.is_empty() && data.bytes().all(|c| c.is_ascii_alphanumeric() || matches!(c, b'+' | b'/' | b'='))));
    json!({
        "online": true, "ping": ping.max(1), "players": count("/players/online"), "max": count("/players/max"),
        "version": info.pointer("/version/name").and_then(Value::as_str).map(|name| strip_codes(name).chars().take(60).collect::<String>()),
        "motd": strip_codes(&motd).split_whitespace().collect::<Vec<_>>().join(" ").chars().take(160).collect::<String>(),
        "icon": icon,
    })
}

// Описание сервера — строка или вложенные «компоненты» с text и extra
fn plain_text(value: &Value, depth: u8, out: &mut String) {
    if depth > 12 || out.len() > 2048 {
        return;
    }
    match value {
        Value::String(text) => out.push_str(text),
        Value::Array(items) => items.iter().for_each(|item| plain_text(item, depth + 1, out)),
        Value::Object(item) => {
            for key in ["text", "extra"] {
                if let Some(part) = item.get(key) {
                    plain_text(part, depth + 1, out);
                }
            }
        }
        _ => {}
    }
}

fn strip_codes(text: &str) -> String {
    let mut chars = text.chars();
    let mut out = String::with_capacity(text.len());
    while let Some(c) = chars.next() {
        if c == '§' {
            chars.next();
        } else if !c.is_control() || c == '\n' {
            out.push(c);
        }
    }
    out
}

fn bad(text: &'static str) -> Error {
    Error::new(ErrorKind::InvalidData, text)
}

fn write_varint(out: &mut Vec<u8>, value: i32) {
    let mut rest = value as u32;
    while rest >= 0x80 {
        out.push((rest as u8 & 0x7f) | 0x80);
        rest >>= 7;
    }
    out.push(rest as u8);
}

fn take_varint(data: &mut &[u8]) -> IoResult<i32> {
    let mut value = 0u32;
    for index in 0..5 {
        let (&byte, rest) = data.split_first().ok_or_else(|| bad("short number"))?;
        *data = rest;
        value |= u32::from(byte & 0x7f) << (7 * index);
        if byte & 0x80 == 0 {
            return Ok(value as i32);
        }
    }
    Err(bad("long number"))
}

async fn read_packet<S: AsyncRead + Unpin>(stream: &mut S) -> IoResult<Vec<u8>> {
    let mut length = 0u32;
    for index in 0..5 {
        let byte = stream.read_u8().await?;
        length |= u32::from(byte & 0x7f) << (7 * index);
        if byte & 0x80 == 0 {
            break;
        }
        if index == 4 {
            return Err(bad("long number"));
        }
    }
    let length = length as usize;
    if length == 0 || length > MAX_ANSWER {
        return Err(bad("packet size"));
    }
    let mut packet = vec![0u8; length];
    stream.read_exact(&mut packet).await?;
    Ok(packet)
}

#[cfg(windows)]
fn lookup_srv(host: &str) -> Option<(String, u16)> {
    use windows_sys::Win32::NetworkManagement::Dns::{DnsFree, DnsQuery_W, DNS_RECORDW};
    const SRV: u16 = 33;
    const FREE_LIST: i32 = 1;
    let name: Vec<u16> = format!("_minecraft._tcp.{host}").encode_utf16().chain(Some(0)).collect();
    let mut records: *mut DNS_RECORDW = std::ptr::null_mut();
    let status = unsafe { DnsQuery_W(name.as_ptr(), SRV, 0, std::ptr::null_mut(), (&mut records as *mut *mut DNS_RECORDW).cast(), std::ptr::null_mut()) };
    if status != 0 || records.is_null() {
        return None;
    }
    let mut best: Option<(u16, String, u16)> = None;
    let mut current = records;
    while !current.is_null() {
        let record = unsafe { &*current };
        if record.wType == SRV {
            let srv = unsafe { &record.Data.SRV };
            if !srv.pNameTarget.is_null() && srv.wPort != 0 && best.as_ref().is_none_or(|found| srv.wPriority < found.0) {
                let mut target = Vec::new();
                for offset in 0..256 {
                    match unsafe { *srv.pNameTarget.add(offset) } {
                        0 => break,
                        unit => target.push(unit),
                    }
                }
                let target = String::from_utf16_lossy(&target).trim_end_matches('.').to_string();
                if !target.is_empty() {
                    best = Some((srv.wPriority, target, srv.wPort));
                }
            }
        }
        current = record.pNext;
    }
    unsafe { DnsFree(records.cast::<core::ffi::c_void>(), FREE_LIST) };
    best.map(|(_, target, port)| (target, port))
}

#[cfg(not(windows))]
fn lookup_srv(_host: &str) -> Option<(String, u16)> {
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    fn packet(body: &[u8]) -> Vec<u8> {
        let mut out = Vec::new();
        write_varint(&mut out, body.len() as i32);
        out.extend_from_slice(body);
        out
    }

    #[test]
    fn addresses() {
        assert_eq!(parse("mc.example.com"), Some(("mc.example.com".into(), None)));
        assert_eq!(parse(" 10.0.0.1:25566 "), Some(("10.0.0.1".into(), Some(25566))));
        assert_eq!(parse("[2001:db8::1]:25565"), Some(("2001:db8::1".into(), Some(25565))));
        assert_eq!(parse("[2001:db8::1]"), Some(("2001:db8::1".into(), None)));
        for wrong in ["", "host:0", "host:70000", "host:", "http://host/", "a b", "[host]:1", "[::1]x", ":25565"] {
            assert_eq!(parse(wrong), None, "{wrong}");
        }
    }

    #[test]
    fn numbers_survive_the_round_trip() {
        for value in [0, 1, 127, 128, 25565, 2_097_151, i32::MAX, -1] {
            let mut bytes = Vec::new();
            write_varint(&mut bytes, value);
            let mut rest = bytes.as_slice();
            assert_eq!(take_varint(&mut rest).unwrap(), value);
            assert!(rest.is_empty());
        }
        assert!(take_varint(&mut [0xff, 0xff, 0xff, 0xff, 0xff].as_slice()).is_err());
        assert!(take_varint(&mut [].as_slice()).is_err());
    }

    #[test]
    fn answer_is_cleaned() {
        let info = json!({"version": {"name": "§aPaper 1.21.4"}, "players": {"online": 12, "max": 100},
            "description": {"text": "§6Мой", "extra": [" сервер", {"text": "\n§lлучший"}]}, "favicon": "data:image/png;base64,iVBO\nRw0="});
        let result = describe(&info, 0);
        assert_eq!(result["players"], 12);
        assert_eq!(result["max"], 100);
        assert_eq!(result["ping"], 1);
        assert_eq!(result["version"], "Paper 1.21.4");
        assert_eq!(result["motd"], "Мой сервер лучший");
        assert_eq!(result["icon"], "data:image/png;base64,iVBORw0=");
        let odd = describe(&json!({"players": {"online": -5}, "favicon": "javascript:alert(1)"}), 40);
        assert!(odd["players"].is_null() && odd["icon"].is_null() && odd["version"].is_null());
        assert_eq!(odd["online"], true);
    }

    #[tokio::test]
    async fn talks_like_the_game() {
        let (mut client, mut server) = tokio::io::duplex(4096);
        let game = tokio::spawn(async move {
            let hello = read_packet(&mut server).await.unwrap();
            let mut data = hello.as_slice();
            assert_eq!(take_varint(&mut data).unwrap(), 0);
            assert_eq!(take_varint(&mut data).unwrap(), -1);
            let length = take_varint(&mut data).unwrap() as usize;
            assert_eq!(&data[..length], b"mc.example.com");
            assert_eq!(&data[length..], [0x63, 0xdd, 0x01]);
            assert_eq!(read_packet(&mut server).await.unwrap(), [0x00]);
            let text = br#"{"players":{"online":3,"max":20},"description":"Hi"}"#;
            let mut body = vec![0x00];
            write_varint(&mut body, text.len() as i32);
            body.extend_from_slice(text);
            server.write_all(&packet(&body)).await.unwrap();
            let ping = read_packet(&mut server).await.unwrap();
            assert_eq!(ping[0], 0x01);
            server.write_all(&packet(&ping)).await.unwrap();
        });
        let result = status(&mut client, "mc.example.com", 25565).await.unwrap();
        game.await.unwrap();
        assert_eq!((result["online"].clone(), result["players"].clone(), result["motd"].clone()), (json!(true), json!(3), json!("Hi")));
    }

    #[tokio::test]
    async fn garbage_is_an_error() {
        let (mut client, mut server) = tokio::io::duplex(4096);
        server.write_all(b"HTTP/1.1 400 Bad Request\r\n\r\n").await.unwrap();
        drop(server);
        assert!(status(&mut client, "x", 80).await.is_err());
    }
}
