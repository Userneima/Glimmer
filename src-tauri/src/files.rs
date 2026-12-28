//! 桌面版的导出保存。桌面窗口不处理网页里的「下载」，前端用浏览器那套方式存文件
//! 会静悄悄地什么都不发生，所以由这里直接写进「下载」文件夹，写完在访达里选中它。

use base64::Engine;
use std::path::{Path, PathBuf};
use std::process::Command;

fn downloads_dir() -> Result<PathBuf, String> {
    let home = std::env::var_os("HOME").ok_or_else(|| "找不到用户目录".to_string())?;
    Ok(PathBuf::from(home).join("Downloads"))
}

fn safe_file_name(name: &str) -> String {
    let cleaned: String = name
        .chars()
        .map(|c| if matches!(c, '/' | '\\' | ':' | '\0') || c.is_control() { '_' } else { c })
        .collect();
    let trimmed = cleaned.trim().trim_start_matches('.').to_string();
    if trimmed.is_empty() { "glimmer-export".to_string() } else { trimmed }
}

// 同名文件已经在了就加 (1)、(2)，不覆盖他之前导出的。
fn unique_path(dir: &Path, name: &str) -> PathBuf {
    let candidate = dir.join(name);
    if !candidate.exists() {
        return candidate;
    }
    let (stem, ext) = match name.rfind('.') {
        Some(i) if i > 0 => (&name[..i], &name[i..]),
        _ => (name, ""),
    };
    (1..)
        .map(|n| dir.join(format!("{stem} ({n}){ext}")))
        .find(|path| !path.exists())
        .expect("unbounded search always finds a free name")
}

#[tauri::command]
pub fn save_to_downloads(
    file_name: String,
    base64: String,
    subfolder: Option<String>,
    reveal: Option<bool>,
) -> Result<String, String> {
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(base64.as_bytes())
        .map_err(|err| format!("导出内容解码失败：{err}"))?;
    // 一次导出很多个文件时放进「下载」里的一个子文件夹，不散在根目录。
    let mut dir = downloads_dir()?;
    if let Some(sub) = subfolder.filter(|s| !s.trim().is_empty()) {
        dir = dir.join(safe_file_name(&sub));
    }
    std::fs::create_dir_all(&dir).map_err(|err| err.to_string())?;
    let path = unique_path(&dir, &safe_file_name(&file_name));
    std::fs::write(&path, bytes).map_err(|err| format!("写入文件失败：{err}"))?;
    // 在访达里选中刚存的文件，他一眼就知道存在哪了。批量导出时只在最后一个文件上做，
    // 不然每个文件都弹一次访达。打不开访达不算失败。
    if reveal.unwrap_or(true) {
        let _ = Command::new("open").arg("-R").arg(&path).spawn();
    }
    Ok(path.to_string_lossy().to_string())
}

/// 拒绝过一次日历授权后，系统不会再弹框，只能去系统设置里手动打开。这里直接跳到那一页。
#[tauri::command]
pub fn open_calendar_privacy_settings() -> Result<(), String> {
    Command::new("open")
        .arg("x-apple.systempreferences:com.apple.preference.security?Privacy_Calendars")
        .spawn()
        .map(|_| ())
        .map_err(|err| err.to_string())
}

// 正文可能来自粘贴或导入，只放行网页和邮件地址：file:、自定义协议会直接打开本机文件或别的 App。
fn is_external_link(url: &str) -> bool {
    let lower = url.to_ascii_lowercase();
    ["http://", "https://", "mailto:"]
        .iter()
        .any(|scheme| lower.len() > scheme.len() && lower.starts_with(scheme))
        && !url.chars().any(|c| c.is_control() || c.is_whitespace())
}

/// 用默认浏览器打开正文里的链接。桌面窗口不处理 window.open，点了不会有反应。
#[tauri::command]
pub fn open_external_link(url: String) -> Result<(), String> {
    if !is_external_link(&url) {
        return Err("只能打开网页和邮件地址".into());
    }
    Command::new("open")
        .arg(&url)
        .spawn()
        .map(|_| ())
        .map_err(|err| err.to_string())
}

#[cfg(test)]
mod tests {
    use super::is_external_link;

    #[test]
    fn only_web_and_mail_links_open() {
        assert!(is_external_link("https://example.com/a?b=c#d"));
        assert!(is_external_link("HTTP://example.com"));
        assert!(is_external_link("mailto:someone@example.com"));
        assert!(!is_external_link("https://"));
        assert!(!is_external_link("file:///etc/hosts"));
        assert!(!is_external_link("javascript:alert(1)"));
        assert!(!is_external_link("-a Calculator"));
        assert!(!is_external_link("https://example.com/ -a Calculator"));
    }
}
