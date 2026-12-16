// RxTunnel клиент (v1): лёгкий TCP-мультиплексор к rxtunnel-relay на rxlauncher.xyz:25500.
// Позволяет открыть локальный мир Minecraft (Open to LAN) друзьям без Hamachi/Radmin и модов.
// Формат фрейма: [u8 type][u32 BE conn_id][u32 BE length][payload]
use std::collections::HashMap;
use std::sync::{Arc, Mutex};
use std::time::Duration;

use serde_json::{json, Value};
use tauri::{AppHandle, Emitter};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpStream;
use tokio::sync::{mpsc, watch};

use crate::bridge::{ok, BridgeError, BridgeResult};

const FRAME_HELLO: u8 = 1;
const FRAME_READY: u8 = 2;
const FRAME_OPEN: u8 = 3;
const FRAME_DATA: u8 = 4;
const FRAME_CLOSE: u8 = 5;
const FRAME_STATS: u8 = 6;
const FRAME_PING: u8 = 7;
const FRAME_PONG: u8 = 8;
const FRAME_ERROR: u8 = 9;
const MAX_FRAME: usize = 65536;

#[derive(Clone, Default)]
struct TunnelInfo {
    state: String,
    address: String,
    port: u16,
    local_port: u16,
    players: u32,
    max_players: u32,
    ttl_sec: u32,
}

impl TunnelInfo {
    fn to_json(&self) -> Value {
        if self.state != "open" {
            return json!({"state": "closed"});
        }
        json!({
            "state": "open",
            "address": self.address,
            "port": self.port,
            "localPort": self.local_port,
            "players": self.players,
            "maxPlayers": self.max_players,
            "ttlSec": self.ttl_sec
        })
    }
}

struct ActiveTunnel {
    id: u64,
    info: TunnelInfo,
    shutdown: watch::Sender<bool>,
}

static TUNNEL: Mutex<Option<ActiveTunnel>> = Mutex::new(None);
static NEXT_ID: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(1);

pub fn encode_frame(kind: u8, conn_id: u32, payload: &[u8]) -> Vec<u8> {
    let mut out = Vec::with_capacity(9 + payload.len());
    out.push(kind);
    out.extend_from_slice(&conn_id.to_be_bytes());
    out.extend_from_slice(&(payload.len() as u32).to_be_bytes());
    out.extend_from_slice(payload);
    out
}

async fn read_frame<R: AsyncReadExt + Unpin>(reader: &mut R) -> Result<(u8, u32, Vec<u8>), String> {
    let mut header = [0u8; 9];
    reader.read_exact(&mut header).await.map_err(|e| e.to_string())?;
    let kind = header[0];
    let conn_id = u32::from_be_bytes([header[1], header[2], header[3], header[4]]);
    let len = u32::from_be_bytes([header[5], header[6], header[7], header[8]]) as usize;
    if len > MAX_FRAME {
        return Err("Tunnel frame too large".into());
    }
    let mut payload = vec![0u8; len];
    if len > 0 {
        reader.read_exact(&mut payload).await.map_err(|e| e.to_string())?;
    }
    Ok((kind, conn_id, payload))
}

fn valid_host(host: &str) -> bool {
    let h = host.trim().to_ascii_lowercase();
    h == "rxlauncher.xyz" || h.ends_with(".rxlauncher.xyz") || h == "127.0.0.1"
}

pub fn status() -> Value {
    TUNNEL.lock().ok()
        .and_then(|g| g.as_ref().map(|t| t.info.to_json()))
        .unwrap_or_else(|| json!({"state": "closed"}))
}

pub fn stop_all() -> bool {
    if let Ok(mut guard) = TUNNEL.lock() {
        if let Some(active) = guard.take() {
            let _ = active.shutdown.send(true);
            return true;
        }
    }
    false
}

pub fn close(app: &AppHandle) -> BridgeResult {
    stop_all();
    let _ = app.emit("rx:tunnel", json!({"state": "closed", "reason": "user"}));
    crate::logs::write("info", "RxTunnel: closed by user");
    ok(json!({"state": "closed"}))
}

pub async fn open(app: &AppHandle, payload: Value) -> BridgeResult {
    let host = payload.get("host").and_then(Value::as_str).unwrap_or("rxlauncher.xyz").trim().to_string();
    let control_port = payload.get("controlPort").and_then(Value::as_u64).unwrap_or(25500) as u16;
    let local_port = payload.get("localPort").and_then(Value::as_u64).unwrap_or(0) as u16;
    let ticket = payload.get("ticket").and_then(Value::as_str).unwrap_or("").trim().to_string();

    if !valid_host(&host) {
        return Err(BridgeError::code("Untrusted tunnel relay host", "badHost"));
    }
    if control_port < 1024 || local_port < 1024 {
        return Err(BridgeError::code("Invalid port", "badPort"));
    }
    if ticket.len() < 32 || ticket.len() > 2048 {
        return Err(BridgeError::code("Invalid tunnel ticket", "badTicket"));
    }

    // Сначала проверяем, что локальный LAN-мир вообще слушает порт
    match tokio::time::timeout(Duration::from_secs(2), TcpStream::connect(("127.0.0.1", local_port))).await {
        Ok(Ok(_probe)) => {}
        _ => return Err(BridgeError::code("Local Minecraft LAN port is not listening", "lanUnreachable")),
    }

    stop_all();

    let stream = tokio::time::timeout(Duration::from_secs(10), TcpStream::connect((host.as_str(), control_port)))
        .await
        .map_err(|_| BridgeError::code("Relay connection timed out", "relayTimeout"))?
        .map_err(|e| BridgeError::code(format!("Cannot connect to relay: {e}"), "relayOffline"))?;
    let _ = stream.set_nodelay(true);
    let (mut reader, mut writer) = stream.into_split();

    let hello = json!({"ticket": ticket}).to_string();
    writer.write_all(&encode_frame(FRAME_HELLO, 0, hello.as_bytes()))
        .await
        .map_err(|e| BridgeError::code(format!("Handshake write failed: {e}"), "relayOffline"))?;

    let (kind, _, ready_payload) = tokio::time::timeout(Duration::from_secs(10), read_frame(&mut reader))
        .await
        .map_err(|_| BridgeError::code("Relay handshake timed out", "relayTimeout"))?
        .map_err(|e| BridgeError::code(e, "relayError"))?;

    if kind == FRAME_ERROR {
        let code = serde_json::from_slice::<Value>(&ready_payload).ok()
            .and_then(|v| v.get("error").and_then(Value::as_str).map(str::to_string))
            .unwrap_or_else(|| "relayRejected".into());
        return Err(BridgeError::code(format!("Relay rejected: {code}"), &code));
    }
    if kind != FRAME_READY {
        return Err(BridgeError::code("Unexpected relay handshake response", "relayError"));
    }

    let ready: Value = serde_json::from_slice(&ready_payload).map_err(|e| BridgeError::new(e.to_string()))?;
    let public_port = ready.get("port").and_then(Value::as_u64).unwrap_or(0) as u16;
    let address = ready.get("address").and_then(Value::as_str).unwrap_or("").to_string();
    let max_players = ready.get("maxPlayers").and_then(Value::as_u64).unwrap_or(3) as u32;
    let ttl_sec = ready.get("ttlSec").and_then(Value::as_u64).unwrap_or(7200) as u32;
    if public_port == 0 || address.is_empty() {
        return Err(BridgeError::code("Malformed relay response", "relayError"));
    }

    let info = TunnelInfo {
        state: "open".into(),
        address: address.clone(),
        port: public_port,
        local_port,
        players: 0,
        max_players,
        ttl_sec,
    };
    let reply = info.to_json();

    let (shutdown_tx, mut shutdown_rx) = watch::channel(false);
    let id = NEXT_ID.fetch_add(1, std::sync::atomic::Ordering::SeqCst);
    if let Ok(mut guard) = TUNNEL.lock() {
        *guard = Some(ActiveTunnel { id, info, shutdown: shutdown_tx });
    }
    let _ = app.emit("rx:tunnel", reply.clone());
    crate::logs::write("info", &format!("RxTunnel: opened {address} -> 127.0.0.1:{local_port} (max={max_players})"));

    let (out_tx, mut out_rx) = mpsc::channel::<Vec<u8>>(256);
    let writer_task = tokio::spawn(async move {
        while let Some(frame) = out_rx.recv().await {
            if writer.write_all(&frame).await.is_err() {
                break;
            }
        }
        let _ = writer.shutdown().await;
    });

    let app_clone = app.clone();
    tokio::spawn(async move {
        let conns: Arc<Mutex<HashMap<u32, mpsc::Sender<Vec<u8>>>>> = Arc::new(Mutex::new(HashMap::new()));
        let mut reason = "closed".to_string();
        loop {
            tokio::select! {
                _ = shutdown_rx.changed() => {
                    reason = "stopped".into();
                    break;
                }
                frame = tokio::time::timeout(Duration::from_secs(75), read_frame(&mut reader)) => {
                    let Ok(Ok((kind, conn_id, data))) = frame else {
                        reason = "disconnected".into();
                        break;
                    };
                    match kind {
                        FRAME_OPEN => {
                            let (c_tx, mut c_rx) = mpsc::channel::<Vec<u8>>(128);
                            if let Ok(mut map) = conns.lock() {
                                map.insert(conn_id, c_tx);
                            }
                            let out_tx_c = out_tx.clone();
                            let conns_c = conns.clone();
                            tokio::spawn(async move {
                                match tokio::time::timeout(Duration::from_secs(3), TcpStream::connect(("127.0.0.1", local_port))).await {
                                    Ok(Ok(local)) => {
                                        let _ = local.set_nodelay(true);
                                        let (mut lr, mut lw) = local.into_split();
                                        let w_task = tokio::spawn(async move {
                                            while let Some(bytes) = c_rx.recv().await {
                                                if lw.write_all(&bytes).await.is_err() {
                                                    break;
                                                }
                                            }
                                            let _ = lw.shutdown().await;
                                        });
                                        let mut buf = vec![0u8; 32768];
                                        loop {
                                            match lr.read(&mut buf).await {
                                                Ok(0) | Err(_) => break,
                                                Ok(n) => {
                                                    if out_tx_c.send(encode_frame(FRAME_DATA, conn_id, &buf[..n])).await.is_err() {
                                                        break;
                                                    }
                                                }
                                            }
                                        }
                                        w_task.abort();
                                    }
                                    _ => {}
                                }
                                if let Ok(mut map) = conns_c.lock() {
                                    map.remove(&conn_id);
                                }
                                let _ = out_tx_c.send(encode_frame(FRAME_CLOSE, conn_id, &[])).await;
                            });
                        }
                        FRAME_DATA => {
                            let sender = conns.lock().ok().and_then(|map| map.get(&conn_id).cloned());
                            if let Some(tx) = sender {
                                if tx.send(data).await.is_err() {
                                    if let Ok(mut map) = conns.lock() { map.remove(&conn_id); }
                                    let _ = out_tx.send(encode_frame(FRAME_CLOSE, conn_id, &[])).await;
                                }
                            }
                        }
                        FRAME_CLOSE => {
                            if let Ok(mut map) = conns.lock() {
                                map.remove(&conn_id);
                            }
                        }
                        FRAME_STATS => {
                            if let Ok(v) = serde_json::from_slice::<Value>(&data) {
                                let players = v.get("players").and_then(Value::as_u64).unwrap_or(0) as u32;
                                let updated = TUNNEL.lock().ok().and_then(|mut g| {
                                    let active = g.as_mut().filter(|t| t.id == id)?;
                                    active.info.players = players;
                                    Some(active.info.to_json())
                                });
                                if let Some(json_state) = updated {
                                    let _ = app_clone.emit("rx:tunnel", json_state);
                                }
                            }
                        }
                        FRAME_PING => {
                            let _ = out_tx.send(encode_frame(FRAME_PONG, 0, &[])).await;
                        }
                        FRAME_ERROR => {
                            reason = serde_json::from_slice::<Value>(&data).ok()
                                .and_then(|v| v.get("error").and_then(Value::as_str).map(str::to_string))
                                .unwrap_or_else(|| "relayError".into());
                            break;
                        }
                        _ => {}
                    }
                }
            }
        }
        if let Ok(mut map) = conns.lock() {
            map.clear();
        }
        writer_task.abort();
        let was_current = TUNNEL.lock().ok().map(|mut g| {
            if g.as_ref().is_some_and(|t| t.id == id) {
                *g = None;
                true
            } else {
                false
            }
        }).unwrap_or(false);
        if was_current {
            crate::logs::write("info", &format!("RxTunnel: closed ({reason})"));
            let _ = app_clone.emit("rx:tunnel", json!({"state": "closed", "reason": reason}));
        }
    });

    ok(reply)
}
