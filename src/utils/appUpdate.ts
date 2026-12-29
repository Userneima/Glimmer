// 网页版换新版。每次打开都先问服务器要最新的页面（vite.config.ts 里的 NetworkFirst），
// 这里管的是一直开着的页面：离线副本（service worker）换成新版后，挑一个不打扰的时候自动刷新一次。
// 「不打扰」= 页面在前台，这次打开或切回来以后还没碰过（没点、没打字、没滑），且已过了 SETTLE_MS。
// 碰过就等下一次切回来再换，不在他写字、翻看的时候刷新。等 SETTLE_MS 是给切回来时
// 恢复执行的云同步（停笔 800ms 后上传）留出时间，刷新不会打断一次正在进行的上传。
// 桌面版不走这里，它由安装包更新。

export const SETTLE_MS = 5000;

export type UpdateMoment = {
  visible: boolean;
  now: number;
  // 这次打开或最近一次切回前台的时间。
  sessionStartedAt: number;
  // 最近一次点、打字、滑动的时间；从没有过时为 -Infinity。
  lastInputAt: number;
};

export function canApplyUpdate(moment: UpdateMoment): boolean {
  return moment.visible
    && moment.lastInputAt < moment.sessionStartedAt
    && moment.now - moment.sessionStartedAt >= SETTLE_MS;
}

const INPUT_EVENTS = ['pointerdown', 'touchstart', 'keydown', 'beforeinput', 'compositionstart', 'paste', 'drop', 'wheel'] as const;

export async function startAppUpdates(): Promise<void> {
  if (!('serviceWorker' in navigator) || import.meta.env.DEV) return;
  const { Workbox } = await import('workbox-window');
  const base = import.meta.env.BASE_URL;
  const wb = new Workbox(`${base}sw.js`, { scope: base });

  let sessionStartedAt = Date.now();
  let lastInputAt = -Infinity;
  // waiting：新版下好了，等这页点头才接管；taken：别的标签页已让新版接管，这页还是旧的。
  let pending: 'none' | 'waiting' | 'taken' = 'none';
  let applying = false;
  let settleTimer: number | undefined;

  const tryApply = () => {
    if (pending === 'none' || applying) return;
    const moment = { visible: document.visibilityState === 'visible', now: Date.now(), sessionStartedAt, lastInputAt };
    if (!canApplyUpdate(moment)) {
      const wait = sessionStartedAt + SETTLE_MS - moment.now;
      if (moment.visible && moment.lastInputAt < sessionStartedAt && wait > 0) {
        window.clearTimeout(settleTimer);
        settleTimer = window.setTimeout(tryApply, wait);
      }
      return;
    }
    applying = true;
    if (pending === 'taken') window.location.reload();
    else wb.messageSkipWaiting();
  };

  wb.addEventListener('waiting', () => {
    pending = 'waiting';
    tryApply();
  });
  wb.addEventListener('controlling', (event) => {
    if (!event.isUpdate) return;
    if (applying) window.location.reload();
    else {
      pending = 'taken';
      tryApply();
    }
  });

  for (const type of INPUT_EVENTS) {
    window.addEventListener(type, () => { lastInputAt = Date.now(); }, { capture: true, passive: true });
  }
  const startSession = () => {
    sessionStartedAt = Date.now();
    void wb.update().catch(() => undefined);
    tryApply();
  };
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') startSession();
  });
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) startSession();
  });

  await wb.register().catch(() => undefined);
}
