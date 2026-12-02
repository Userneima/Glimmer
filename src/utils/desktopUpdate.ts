import type { Update } from '@tauri-apps/plugin-updater';
import { isTauriRuntime } from './desktopStore';

export type UpdateOffer = {
  update: Update;
  version: string;
  notes: string;
};

export type UpdateCheckResult =
  | { status: 'available'; offer: UpdateOffer }
  | { status: 'none' }
  | { status: 'unsupported' }
  | { status: 'error'; message: string };

// 自动检查和设置里手动检查走同一条判断，发现新版本后交给右下角的提示卡片去安装。
// 卡片随主界面常驻，手动检查时一定在，所以直接把结果转给它，不留副本。
const listeners = new Set<(offer: UpdateOffer) => void>();

export const offerDesktopUpdate = (offer: UpdateOffer) => {
  listeners.forEach((listener) => listener(offer));
};

export const subscribeDesktopUpdate = (listener: (offer: UpdateOffer) => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const checkForDesktopUpdate = async (): Promise<UpdateCheckResult> => {
  if (!isTauriRuntime()) return { status: 'unsupported' };

  try {
    const { check } = await import('@tauri-apps/plugin-updater');
    const update = await check();
    if (!update) return { status: 'none' };

    return {
      status: 'available',
      offer: { update, version: update.version, notes: update.body ?? '' },
    };
  } catch (err) {
    return { status: 'error', message: err instanceof Error ? err.message : String(err) };
  }
};

export const getDesktopAppVersion = async (): Promise<string | null> => {
  if (!isTauriRuntime()) return null;

  try {
    const { getVersion } = await import('@tauri-apps/api/app');
    return await getVersion();
  } catch (err) {
    console.warn('Failed to read desktop app version', err);
    return null;
  }
};
