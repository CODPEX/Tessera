//! Tessera mobile shell.
//!
//! UI lives in React and the authenticated DSH bridge lives in the companion
//! plugin. This layer supplies the pieces a WebView cannot: a streaming HTTP
//! transport that is not subject to browser CORS/mixed-content rules, plus
//! native clipboard and browser hand-off. HTTP is used on a trusted LAN and
//! HTTPS for public entries such as Cloudflare Tunnel, Oray or an FRP gateway.

use std::collections::HashMap;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use reqwest::{Client, Method, Url};
use serde::Serialize;
use serde_json::{Value, json};
use tauri::ipc::Channel;
use tauri::{Manager, State};
use tokio::sync::oneshot;

const REQUEST_TIMEOUT: Duration = Duration::from_secs(32);
const CONNECT_TIMEOUT: Duration = Duration::from_secs(8);
const UNREACHABLE_MESSAGE: &str =
    "无法连接到这台电脑。请确认电脑端 DSH 与网络（或公网隧道）正在运行，并检查系统时间是否准确。";

/// An error shape shared with `toTesseraError` in the web layer.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct BridgeFailure {
    code: &'static str,
    message: String,
    status: Option<u16>,
    retry_after: Option<u64>,
}

impl BridgeFailure {
    fn new(code: &'static str, message: impl Into<String>) -> Self {
        Self {
            code,
            message: message.into(),
            status: None,
            retry_after: None,
        }
    }
}

#[derive(Debug, Clone, Serialize)]
struct FollowEvent {
    event: String,
    data: Value,
}

#[derive(Clone, Default)]
struct FollowRegistry(Arc<Mutex<HashMap<String, oneshot::Sender<()>>>>);

struct BridgeState {
    client: Client,
    follows: FollowRegistry,
}

impl BridgeState {
    fn new() -> Self {
        // reqwest is built with `rustls-no-provider` so the ring provider is
        // linked explicitly (and works on Android without OpenSSL). It must
        // be installed before the first Client is constructed; otherwise
        // reqwest panics on startup when it builds its HTTPS connector.
        static TLS_PROVIDER_INIT: std::sync::Once = std::sync::Once::new();
        TLS_PROVIDER_INIT.call_once(|| {
            rustls::crypto::ring::default_provider()
                .install_default()
                .expect("failed to install the Tessera TLS crypto provider");
        });
        let client = Client::builder()
            .connect_timeout(CONNECT_TIMEOUT)
            .user_agent(concat!("Tessera/", env!("CARGO_PKG_VERSION")))
            .build()
            .expect("failed to build the Tessera HTTP client");
        Self {
            client,
            follows: FollowRegistry::default(),
        }
    }
}

static NEXT_FOLLOW_ID: AtomicU64 = AtomicU64::new(1);

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .invoke_handler(tauri::generate_handler![
            set_system_bar,
            bridge_request,
            start_follow,
            stop_follow
        ])
        .setup(|app| {
            app.manage(BridgeState::new());
            if cfg!(debug_assertions) {
                app.handle().plugin(
                    tauri_plugin_log::Builder::default()
                        .level(log::LevelFilter::Info)
                        .build(),
                )?;
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while building Tessera");
}

/// Reserved for a native status-bar tint hook. The web layer already updates
/// `meta[name=theme-color]`; unknown invocations are harmless on desktop.
#[tauri::command]
fn set_system_bar(theme: String) -> Result<(), String> {
    if theme != "light" && theme != "dark" {
        return Err("theme must be 'light' or 'dark'".into());
    }
    Ok(())
}

fn validate_url(raw: &str) -> Result<Url, BridgeFailure> {
    let url = Url::parse(raw)
        .map_err(|_| BridgeFailure::new("INVALID_URL", "桥接地址格式不正确，请检查后重试。"))?;
    match url.scheme() {
        "http" | "https" => {}
        _ => {
            return Err(BridgeFailure::new(
                "INVALID_URL",
                "桥接地址需要以 http:// 或 https:// 开头。",
            ));
        }
    }
    if url.host_str().is_none() {
        return Err(BridgeFailure::new(
            "INVALID_URL",
            "桥接地址缺少电脑的 IP 或主机名。",
        ));
    }
    Ok(url)
}

fn transport_failure(error: &reqwest::Error) -> BridgeFailure {
    if error.is_timeout() {
        BridgeFailure::new("NETWORK_ERROR", "电脑响应得有点慢，请稍后再试。")
    } else {
        BridgeFailure::new("BRIDGE_UNREACHABLE", UNREACHABLE_MESSAGE)
    }
}

fn parse_failure(status: u16, body: &str) -> BridgeFailure {
    let record: Value = serde_json::from_str(body).unwrap_or(Value::Null);
    let code = record
        .get("error")
        .or_else(|| record.get("code"))
        .and_then(Value::as_str)
        .unwrap_or("HTTP_ERROR");
    // The error codes form a small fixed vocabulary, so leaking one of the
    // server's known static strings here does not keep a large allocation alive.
    let code: &'static str = match code {
        "UNAUTHORIZED" => "UNAUTHORIZED",
        "NOT_FOUND" => "NOT_FOUND",
        "INVALID_CODE" => "INVALID_CODE",
        "TOO_MANY_ATTEMPTS" => "TOO_MANY_ATTEMPTS",
        "CODE_ALREADY_USED" => "CODE_ALREADY_USED",
        "CODE_EXPIRED" => "CODE_EXPIRED",
        "EMPTY_PROMPT" => "EMPTY_PROMPT",
        "PROMPT_TOO_LONG" => "PROMPT_TOO_LONG",
        "INVALID_TITLE" => "INVALID_TITLE",
        "BAD_REQUEST" => "BAD_REQUEST",
        "FORBIDDEN" => "FORBIDDEN",
        "RATE_LIMITED" => "RATE_LIMITED",
        "INTERNAL_ERROR" => "INTERNAL_ERROR",
        _ => "HTTP_ERROR",
    };
    let message = record
        .get("message")
        .and_then(Value::as_str)
        .filter(|message| !message.is_empty())
        .map(str::to_owned)
        .unwrap_or_else(|| format!("电脑返回了 {status}"));
    BridgeFailure {
        code,
        message,
        status: Some(status),
        retry_after: record.get("retryAfter").and_then(Value::as_u64),
    }
}

/// Proxies one authenticated JSON request to the DSH bridge. The WebView never
/// receives the bearer token as part of a URL and is not blocked by CORS.
#[tauri::command]
async fn bridge_request(
    method: String,
    url: String,
    token: Option<String>,
    body: Option<Value>,
    state: State<'_, BridgeState>,
) -> Result<Value, BridgeFailure> {
    let parsed = validate_url(&url)?;
    let verb = Method::from_bytes(method.as_bytes())
        .map_err(|_| BridgeFailure::new("INVALID_METHOD", "不支持的请求方式。"))?;
    let mut request = state
        .client
        .request(verb, parsed)
        .timeout(REQUEST_TIMEOUT)
        .header(reqwest::header::ACCEPT, "application/json");
    if let Some(token) = token.filter(|token| !token.is_empty()) {
        request = request.bearer_auth(token);
    }
    if let Some(body) = body.filter(|body| !body.is_null()) {
        request = request.json(&body);
    }
    let response = request
        .send()
        .await
        .map_err(|error| transport_failure(&error))?;
    let status = response.status();
    let retry_header = response
        .headers()
        .get(reqwest::header::RETRY_AFTER)
        .and_then(|value| value.to_str().ok())
        .and_then(|value| value.parse::<u64>().ok());
    let text = response
        .text()
        .await
        .map_err(|error| transport_failure(&error))?;
    if !status.is_success() {
        let mut failure = parse_failure(status.as_u16(), &text);
        if failure.retry_after.is_none() {
            failure.retry_after = retry_header;
        }
        return Err(failure);
    }
    if text.trim().is_empty() {
        return Ok(Value::Null);
    }
    Ok(serde_json::from_str(&text).unwrap_or(Value::Null))
}

fn emit_failed(channel: &Channel<FollowEvent>, code: &str, message: impl Into<String>) -> bool {
    channel
        .send(FollowEvent {
            event: "failed".into(),
            data: json!({ "code": code, "message": message.into() }),
        })
        .is_ok()
}

fn follow_url(base: &str, session_id: &str, activate: bool) -> Result<Url, BridgeFailure> {
    // Build from the collection path without a trailing slash. `push` adds a
    // segment after an existing empty segment, which led to `/sessions//id`.
    let mut url = validate_url(&format!("{}/api/sessions", base.trim_end_matches('/')))?;
    url.path_segments_mut()
        .map_err(|_| BridgeFailure::new("INVALID_URL", "桥接地址不支持会话路径。"))?
        .push(&session_id)
        .push("follow");
    url.query_pairs_mut()
        .append_pair("activate", if activate { "1" } else { "0" });
    Ok(url)
}

/// Opens the live session stream. Runs natively so a locked screen / background
/// tab throttling does not silently stall SSE, and so the token stays out of URLs.
#[tauri::command]
fn start_follow(
    base: String,
    token: String,
    session_id: String,
    activate: bool,
    on_event: Channel<FollowEvent>,
    state: State<'_, BridgeState>,
) -> Result<String, BridgeFailure> {
    let url = follow_url(&base, &session_id, activate)?;
    let id = format!("native-{}", NEXT_FOLLOW_ID.fetch_add(1, Ordering::Relaxed));
    let (cancel, cancelled) = oneshot::channel();
    if let Ok(mut streams) = state.follows.0.lock() {
        streams.insert(id.clone(), cancel);
    } else {
        return Err(BridgeFailure::new(
            "INTERNAL_ERROR",
            "无法建立实时连接，请重试。",
        ));
    }
    let client = state.client.clone();
    let registry = state.follows.clone();
    let task_id = id.clone();
    tauri::async_runtime::spawn(async move {
        stream_follow(client, url, token, on_event, cancelled).await;
        if let Ok(mut streams) = registry.0.lock() {
            streams.remove(&task_id);
        }
    });
    Ok(id)
}

async fn stream_follow(
    client: Client,
    url: Url,
    token: String,
    channel: Channel<FollowEvent>,
    mut cancelled: oneshot::Receiver<()>,
) {
    let request = client
        .get(url)
        .header(reqwest::header::ACCEPT, "text/event-stream")
        .header(reqwest::header::CACHE_CONTROL, "no-cache")
        .bearer_auth(token)
        .send();
    let response = tokio::select! {
        _ = &mut cancelled => return,
        result = request => match result {
            Ok(response) => response,
            Err(error) => {
                let failure = transport_failure(&error);
                emit_failed(&channel, failure.code, failure.message);
                return;
            }
        }
    };
    let status = response.status();
    if !status.is_success() {
        let body = response.text().await.unwrap_or_default();
        let failure = parse_failure(status.as_u16(), &body);
        emit_failed(&channel, failure.code, failure.message);
        return;
    }
    let mut response = response;
    let mut buffer: Vec<u8> = Vec::new();
    loop {
        let next = tokio::select! {
            _ = &mut cancelled => return,
            chunk = response.chunk() => chunk,
        };
        match next {
            Ok(Some(chunk)) => {
                buffer.extend_from_slice(&chunk);
                buffer = normalize_crlf(std::mem::take(&mut buffer));
                while let Some(index) = buffer.windows(2).position(|pair| pair == b"\n\n") {
                    let block: Vec<u8> = buffer.drain(..index + 2).collect();
                    if !dispatch_sse_block(&block[..index], &channel) {
                        return;
                    }
                }
            }
            Ok(None) => {
                if !buffer.iter().all(u8::is_ascii_whitespace)
                    && !dispatch_sse_block(&buffer, &channel)
                {
                    return;
                }
                let _ = channel.send(FollowEvent {
                    event: "ended".into(),
                    data: json!({}),
                });
                return;
            }
            Err(_) => {
                emit_failed(
                    &channel,
                    "NETWORK_ERROR",
                    "网络连接中断了，正在尝试重新连接。",
                );
                return;
            }
        }
    }
}

#[tauri::command]
fn stop_follow(stream_id: String, state: State<'_, BridgeState>) -> bool {
    let Ok(mut streams) = state.follows.0.lock() else {
        return false;
    };
    let Some(cancel) = streams.remove(&stream_id) else {
        return false;
    };
    cancel.send(()).is_ok()
}

/// Converts CRLF / CR line endings to LF while keeping a trailing lone CR for
/// the next network chunk (a CRLF pair may be split across chunks).
fn normalize_crlf(input: Vec<u8>) -> Vec<u8> {
    let mut output = Vec::with_capacity(input.len());
    let mut index = 0;
    while index < input.len() {
        if input[index] == b'\r' {
            match input.get(index + 1) {
                Some(b'\n') => {
                    output.push(b'\n');
                    index += 2;
                    continue;
                }
                Some(_) => {
                    output.push(b'\n');
                }
                None => output.push(b'\r'),
            }
        } else {
            output.push(input[index]);
        }
        index += 1;
    }
    output
}

fn parse_sse_block(block: &str) -> Option<FollowEvent> {
    let mut event = "message".to_owned();
    let mut data_lines: Vec<&str> = Vec::new();
    for line in block.lines() {
        if line.starts_with(':') {
            continue;
        }
        if let Some(rest) = line.strip_prefix("event:") {
            event = rest.trim().to_owned();
        } else if let Some(rest) = line.strip_prefix("data:") {
            data_lines.push(rest.strip_prefix(' ').unwrap_or(rest));
        }
    }
    if data_lines.is_empty() {
        return None;
    }
    let data: Value = serde_json::from_str(&data_lines.join("\n")).ok()?;
    if !data.is_object() {
        return None;
    }
    Some(FollowEvent { event, data })
}

fn dispatch_sse_block(block: &[u8], channel: &Channel<FollowEvent>) -> bool {
    if block.iter().all(u8::is_ascii_whitespace) {
        return true;
    }
    let text = String::from_utf8_lossy(block);
    match parse_sse_block(&text) {
        Some(event) => channel.send(event).is_ok(),
        None => true,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn builds_client_for_https_requests_after_installing_crypto_provider() {
        // Regression: constructing BridgeState without a rustls provider
        // used to abort the Android app during Tauri setup.
        let state = BridgeState::new();
        let request = state
            .client
            .get("https://desk.example.com/tessera/api/health")
            .build()
            .expect("HTTPS request");
        assert_eq!(request.url().scheme(), "https");
        assert_eq!(request.url().host_str(), Some("desk.example.com"));
    }

    #[test]
    fn builds_single_slash_follow_urls_for_lan_and_nested_base_paths() {
        let url = follow_url("http://192.168.1.60:8787/tessera", "session-a", true).expect("LAN follow URL");
        assert_eq!(
            url.as_str(),
            "http://192.168.1.60:8787/tessera/api/sessions/session-a/follow?activate=1"
        );
        let url = follow_url("https://desk.example.com/prefix/tessera/", "session-b", false).expect("HTTPS follow URL");
        assert_eq!(
            url.as_str(),
            "https://desk.example.com/prefix/tessera/api/sessions/session-b/follow?activate=0"
        );
    }

    #[test]
    fn parses_named_sse_events_and_multiline_data() {
        let event = parse_sse_block(
            ": keep-alive\nevent: stream.delta\ndata: {\"delta\":\"你\"}\ndata: \ndata: ",
        )
        .expect("event");
        assert_eq!(event.event, "stream.delta");
        assert_eq!(event.data["delta"], "你");

        let event =
            parse_sse_block("event: message\ndata: {\"text\":\"你好\"}\ndata: {\"ignored\":true}");
        assert!(
            event.is_none(),
            "a second JSON value must not form one event"
        );
    }

    #[test]
    fn ignores_comments_and_malformed_frames() {
        assert!(parse_sse_block(": heartbeat").is_none());
        assert!(parse_sse_block("data: not-json").is_none());
        assert!(parse_sse_block("data: [1,2]").is_none());
    }

    #[test]
    fn keeps_crlf_across_chunk_boundaries() {
        let first = normalize_crlf(b"event: x\r\ndata: {\"a\":1}\r\n\r".to_vec());
        let second = normalize_crlf([first.as_slice(), b"\n"].concat());
        assert_eq!(second, b"event: x\ndata: {\"a\":1}\n\n");
        assert_eq!(normalize_crlf(b"a\rb".to_vec()), b"a\nb");
    }

    #[test]
    fn accepts_lan_and_encrypted_public_bridge_urls() {
        let lan = validate_url("http://192.168.1.60:8787/tessera").expect("LAN URL");
        assert_eq!(lan.scheme(), "http");
        let public = validate_url("https://desk.example.com/tessera").expect("public HTTPS URL");
        assert_eq!(public.scheme(), "https");
        assert_eq!(public.host_str(), Some("desk.example.com"));
    }

    #[test]
    fn rejects_unsupported_schemes_and_missing_hosts() {
        assert_eq!(
            validate_url("ftp://desk.example.com").expect_err("unsupported scheme").code,
            "INVALID_URL"
        );
        assert_eq!(
            validate_url("not a url").expect_err("malformed URL").code,
            "INVALID_URL"
        );
    }
}
