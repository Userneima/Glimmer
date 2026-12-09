import { invoke } from '@tauri-apps/api/core';
import { isTauriRuntime } from './desktopStore';
import { createProgressStore, readCachedProgress, writeCachedProgress } from './progressFeed';

// 读本机进展服务、打开它给的链接，都交给桌面版的 Rust 命令；读哪个地址也定在那边，前端不传。
// 网页版够不到这台电脑上的服务，直接不读。
export const progressStore = createProgressStore(
  async () => JSON.parse(await invoke<string>('read_progress_feed')),
  { initial: readCachedProgress(), save: writeCachedProgress },
);

// 进展服务每 10 分钟整理一轮，开着时 5 分钟读一次就够；切回窗口时也读，但一分钟内不重复读。
const PROGRESS_POLL_MS = 5 * 60 * 1000;
let users = 0;
let timer: number | undefined;
const onFocus = () => void progressStore.refresh();

export const startProgressPolling = () => {
  if (!isTauriRuntime()) return () => {};
  users += 1;
  if (users === 1) {
    window.addEventListener('focus', onFocus);
    timer = window.setInterval(() => void progressStore.refresh(true), PROGRESS_POLL_MS);
  }
  void progressStore.refresh();
  return () => {
    users -= 1;
    if (users === 0) {
      window.removeEventListener('focus', onFocus);
      window.clearInterval(timer);
    }
  };
};

export const openProgressLink = async (url: string) => {
  if (!isTauriRuntime() || !url) return;
  await invoke('open_progress_link', { url });
};
