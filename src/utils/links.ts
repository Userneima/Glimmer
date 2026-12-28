import { invoke } from '@tauri-apps/api/core';
import { isTauriRuntime } from './desktopStore';
import { getErrorMessage, showToast } from './toast';

/** 把他填的地址补成能打开的链接；不是网页也不是邮箱时返回 null。 */
export const normalizeLink = (input: string): string | null => {
  const text = input.trim();
  if (!text || /\s/.test(text)) return null;
  if (/^mailto:[^@]+@[^@]+$/i.test(text)) return text;
  if (/^[^@/:]+@[^@/:]+\.[^@/:]+$/.test(text)) return `mailto:${text}`;
  // 「localhost:3000」这种冒号后面是端口，不算别的协议。
  const isWeb = /^https?:\/\//i.test(text);
  if (!isWeb && /^[a-z][a-z0-9+.-]*:(?!\d)/i.test(text)) return null;
  const href = isWeb ? text : `https://${text.replace(/^\/\//, '')}`;
  try {
    const { hostname } = new URL(href);
    return hostname.includes('.') || hostname === 'localhost' ? href : null;
  } catch {
    return null;
  }
};

export const openLink = (href: string) => {
  const target = normalizeLink(href);
  if (!target) {
    showToast('这个链接打不开，它不是网页或邮箱地址。', 'error');
    return;
  }
  const url = new URL(target).href;
  if (isTauriRuntime()) {
    invoke('open_external_link', { url }).catch((err) => showToast(`没能打开链接：${getErrorMessage(err)}`, 'error'));
    return;
  }
  window.open(url, '_blank', 'noopener');
};
