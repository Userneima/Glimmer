import { invoke } from '@tauri-apps/api/core';
import { isTauriRuntime } from './desktopStore';
import { PROGRESS_FEED_URL, parseProgressFeed, writeCachedProgress, type ProgressSnapshot } from './progressFeed';

// 读本机进展服务、打开它给的链接，都交给桌面版的 Rust 命令；网页版够不到这台电脑上的服务，直接不读。
export const fetchProgressFeed = async (): Promise<ProgressSnapshot | null> => {
  if (!isTauriRuntime()) return null;
  const body = await invoke<string>('read_progress_feed', { url: PROGRESS_FEED_URL });
  const feed = parseProgressFeed(JSON.parse(body));
  if (!feed) throw new Error('progress feed has an unexpected shape');
  const snapshot = { feed, fetchedAt: Date.now() };
  writeCachedProgress(snapshot);
  return snapshot;
};

export const openProgressLink = async (url: string) => {
  if (!isTauriRuntime() || !url) return;
  await invoke('open_progress_link', { url });
};
