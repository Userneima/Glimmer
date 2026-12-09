// 「长期在做」每行右边的「几件没收尾」：从本机一个进展服务读 JSON（只认 127.0.0.1 / localhost 的 http 地址）。
// 前端是网页，直接请求本机服务会被那边按来源拒掉，也会碰上跨域；所以由这里去读，前端只拿正文。
// 不加 HTTP 库：只发一个 GET、读到对方关连接为止，标准库就够。
use std::io::{Read, Write};
use std::net::{TcpStream, ToSocketAddrs};
use std::process::Command;
use std::time::Duration;

// 服务那边算一次约两秒，留足余量；连不上要快点放弃，免得切回窗口时一直挂着。
const CONNECT_TIMEOUT: Duration = Duration::from_secs(2);
const READ_TIMEOUT: Duration = Duration::from_secs(10);
const MAX_BODY: usize = 2 * 1024 * 1024;

struct LocalUrl {
    host: String,
    port: u16,
    path: String,
}

// 只放行本机 http 地址。这个命令能被前端传任意字符串调用，不能变成随便访问网络的口子。
fn parse_local_url(url: &str) -> Result<LocalUrl, String> {
    let rest = url.strip_prefix("http://").ok_or("只支持本机 http 地址")?;
    let (authority, path) = match rest.find(['/', '#', '?']) {
        Some(i) if rest.as_bytes()[i] == b'/' => (&rest[..i], &rest[i..]),
        Some(i) => (&rest[..i], "/"),
        None => (rest, "/"),
    };
    let (host, port) = match authority.rsplit_once(':') {
        Some((h, p)) => (h, p.parse::<u16>().map_err(|_| "端口不对")?),
        None => (authority, 80),
    };
    if host != "127.0.0.1" && host != "localhost" {
        return Err("只支持本机地址".into());
    }
    let path = path.split('#').next().unwrap_or("/").to_string();
    Ok(LocalUrl { host: host.to_string(), port, path })
}

fn http_get(url: &LocalUrl) -> Result<String, String> {
    let addr = (url.host.as_str(), url.port)
        .to_socket_addrs()
        .map_err(|e| e.to_string())?
        .next()
        .ok_or("地址解析不了")?;
    let mut stream = TcpStream::connect_timeout(&addr, CONNECT_TIMEOUT).map_err(|e| e.to_string())?;
    stream.set_read_timeout(Some(READ_TIMEOUT)).map_err(|e| e.to_string())?;
    stream.set_write_timeout(Some(CONNECT_TIMEOUT)).map_err(|e| e.to_string())?;
    // 不带 Origin：对方只接受本机页面和脚本，这里就是本机脚本。
    let request = format!(
        "GET {} HTTP/1.0\r\nHost: {}:{}\r\nAccept: application/json\r\nConnection: close\r\n\r\n",
        url.path, url.host, url.port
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
pub async fn read_progress_feed(url: String) -> Result<String, String> {
    let parsed = parse_local_url(&url)?;
    // 网络读写会阻塞，放到后台线程，别卡住界面。
    tauri::async_runtime::spawn_blocking(move || http_get(&parsed))
        .await
        .map_err(|e| e.to_string())?
}

// 「在图上看」：用默认浏览器打开进展服务给的链接，同样只认本机地址。
#[tauri::command]
pub fn open_progress_link(url: String) -> Result<(), String> {
    parse_local_url(&url)?;
    Command::new("open")
        .arg(&url)
        .spawn()
        .map(|_| ())
        .map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::{http_get, parse_local_url};

    #[test]
    fn only_local_http_addresses_pass() {
        let ok = parse_local_url("http://127.0.0.1:8765/api/focus").unwrap();
        assert_eq!((ok.host.as_str(), ok.port, ok.path.as_str()), ("127.0.0.1", 8765, "/api/focus"));
        assert_eq!(parse_local_url("http://localhost:8765/#s=abc").unwrap().path, "/");
        assert!(parse_local_url("https://127.0.0.1:8765/").is_err());
        assert!(parse_local_url("http://example.com/").is_err());
        assert!(parse_local_url("http://127.0.0.1.evil.com/").is_err());
        assert!(parse_local_url("http://127.0.0.1@evil.com/").is_err());
        assert!(parse_local_url("file:///etc/passwd").is_err());
    }

    // 对着真在跑的服务读一次：PROGRESS_FEED_TEST_URL=http://127.0.0.1:8765/api/focus cargo test -- --ignored
    #[test]
    #[ignore]
    fn reads_a_running_local_service() {
        let url = std::env::var("PROGRESS_FEED_TEST_URL").expect("set PROGRESS_FEED_TEST_URL");
        let body = http_get(&parse_local_url(&url).unwrap()).unwrap();
        let value: serde_json::Value = serde_json::from_str(&body).unwrap();
        assert!(value["groups"].is_array());
    }
}
