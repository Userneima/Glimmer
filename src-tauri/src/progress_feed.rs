// 「长期在做」每行右边的「几件没收尾」：从本机进展服务读 JSON。
// 前端是网页，直接请求本机服务会被那边按来源拒掉，也会碰上跨域；所以由这里去读，前端只拿正文。
// 读哪个地址写死在这里，前端不传地址：这个命令能被前端调用，不能变成访问本机任意端口、路径的口子。
// 不加 HTTP 库：只发一个 GET、读到对方关连接为止，标准库就够。
use std::io::{Read, Write};
use std::net::{SocketAddr, TcpStream};
use std::process::Command;
use std::time::Duration;

const FEED_PORT: u16 = 8765;
const FEED_PATH: &str = "/api/focus";
// 「在图上看」只打开这个服务自己的页面。
const LINK_PREFIX: &str = "http://127.0.0.1:8765/";
// 服务那边算一次约两秒，留足余量；连不上要快点放弃，免得切回窗口时一直挂着。
const CONNECT_TIMEOUT: Duration = Duration::from_secs(2);
const READ_TIMEOUT: Duration = Duration::from_secs(10);
const MAX_BODY: usize = 2 * 1024 * 1024;

fn http_get(port: u16, path: &str) -> Result<String, String> {
    let addr = SocketAddr::from(([127, 0, 0, 1], port));
    let mut stream = TcpStream::connect_timeout(&addr, CONNECT_TIMEOUT).map_err(|e| e.to_string())?;
    stream.set_read_timeout(Some(READ_TIMEOUT)).map_err(|e| e.to_string())?;
    stream.set_write_timeout(Some(CONNECT_TIMEOUT)).map_err(|e| e.to_string())?;
    // 不带 Origin：对方只接受本机页面和脚本，这里就是本机脚本。
    let request = format!(
        "GET {path} HTTP/1.0\r\nHost: 127.0.0.1:{port}\r\nAccept: application/json\r\nConnection: close\r\n\r\n"
    );
    stream.write_all(request.as_bytes()).map_err(|e| e.to_string())?;
    let mut raw = Vec::new();
    stream
        .take(MAX_BODY as u64 + 64 * 1024)
        .read_to_end(&mut raw)
        .map_err(|e| e.to_string())?;
    let split = raw
        .windows(4)
        .position(|w| w == b"\r\n\r\n")
        .ok_or("回应不完整")?;
    let head = String::from_utf8_lossy(&raw[..split]);
    let status = head.split_whitespace().nth(1).unwrap_or("");
    if status != "200" {
        return Err(format!("服务回了 {status}"));
    }
    let body = &raw[split + 4..];
    if body.len() > MAX_BODY {
        return Err("回应太大".into());
    }
    String::from_utf8(body.to_vec()).map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn read_progress_feed() -> Result<String, String> {
    // 网络读写会阻塞，放到后台线程，别卡住界面。
    tauri::async_runtime::spawn_blocking(|| http_get(FEED_PORT, FEED_PATH))
        .await
        .map_err(|e| e.to_string())?
}

// 只认两种：服务首页，和打开某件事面板的 `#base=…&t=…` / `#t=…`。不认打开对话的 `#s=…`：
// 对话面板会取时间线，可能调模型。全为可见 ASCII（服务给的链接都转义过）。
fn is_progress_link(url: &str) -> bool {
    if !url.bytes().all(|b| b.is_ascii_graphic()) {
        return false;
    }
    if url == LINK_PREFIX {
        return true;
    }
    let Some(fragment) = url.strip_prefix(LINK_PREFIX).and_then(|rest| rest.strip_prefix('#')) else {
        return false;
    };
    let parts: Vec<&str> = fragment.split('&').collect();
    let value_ok = |part: &str, key: &str| part.strip_prefix(key).is_some_and(|v| !v.is_empty() && !v.contains('#'));
    match parts.as_slice() {
        [t] => value_ok(t, "t="),
        [base, t] => value_ok(base, "base=") && value_ok(t, "t="),
        _ => false,
    }
}

// 「在图上看」：用默认浏览器打开进展服务给的链接。
#[tauri::command]
pub fn open_progress_link(url: String) -> Result<(), String> {
    if !is_progress_link(&url) {
        return Err("只打开进展服务的页面".into());
    }
    Command::new("open")
        .arg(&url)
        .spawn()
        .map(|_| ())
        .map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::{http_get, is_progress_link, FEED_PATH};

    #[test]
    fn only_the_services_own_pages_open() {
        assert!(is_progress_link("http://127.0.0.1:8765/"));
        assert!(is_progress_link("http://127.0.0.1:8765/#base=Developer%2Fapp&t=Developer%2Fapp%23x"));
        assert!(is_progress_link("http://127.0.0.1:8765/#t=Developer%2Fother"));
        assert!(!is_progress_link("http://127.0.0.1:8765/#s=abc"));
        assert!(!is_progress_link("http://127.0.0.1:8765/#base=x&s=abc"));
        assert!(!is_progress_link("http://127.0.0.1:8765/#t=a&s=abc"));
        assert!(!is_progress_link("http://127.0.0.1:8765/#t="));
        assert!(!is_progress_link("http://127.0.0.1:8765/api/focus"));
        assert!(!is_progress_link("http://127.0.0.1:8766/"));
        assert!(!is_progress_link("http://127.0.0.1:87650/"));
        assert!(!is_progress_link("http://localhost:8765/"));
        assert!(!is_progress_link("https://127.0.0.1:8765/"));
        assert!(!is_progress_link("http://127.0.0.1:8765@evil.com/"));
        assert!(!is_progress_link("http://127.0.0.1:8765/ x"));
        assert!(!is_progress_link("http://127.0.0.1:8765/\r\nX: y"));
        assert!(!is_progress_link("file:///etc/passwd"));
    }

    // 对着真在跑的服务读一次（可换端口测副本）：PROGRESS_FEED_TEST_PORT=8766 cargo test -- --ignored
    #[test]
    #[ignore]
    fn reads_a_running_local_service() {
        let port = std::env::var("PROGRESS_FEED_TEST_PORT").ok().and_then(|p| p.parse().ok()).unwrap_or(super::FEED_PORT);
        let body = http_get(port, FEED_PATH).unwrap();
        let value: serde_json::Value = serde_json::from_str(&body).unwrap();
        assert!(value["groups"].is_array());
    }
}
