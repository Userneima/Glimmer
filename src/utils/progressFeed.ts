import { shortName } from './longTermFocus.ts';

// 「长期在做」每行右边的「几件没收尾」。数据来自本机一个进展服务（桌面版由 Rust 那层去读），
// 按长期任务分好组：每件长期任务有几件事还没收尾、几件卡住了、最近动过的几件。
// Glimmer 只读、只缓存，不写回那个服务，也不进日记正文、导出和云同步。
export type ProgressThing = {
  title: string;
  status: 'doing' | 'stuck';
  headline: string;
  next: string;
  lastAt: string;
  prompt: string;
  link: string;
};

export type ProgressGroup = {
  name: string;
  open: number;
  stuck: number;
  things: ProgressThing[];
};

export type ProgressFeed = {
  updatedAt: string;
  groups: ProgressGroup[];
};

export type ProgressSnapshot = {
  feed: ProgressFeed;
  fetchedAt: number;
};

// 进展服务的首页，「还有 N 件，在图上看」打开它。读哪个地址固定在桌面版 Rust 那层，前端不传地址。
export const PROGRESS_HOME = 'http://127.0.0.1:8765/';
const CACHE_KEY = 'glimmer-progress-feed-cache';
// 读失败或超过 10 分钟没读到新的，件数变淡；超过一天的旧数据不再显示，免得拿过期的件数当现状。
export const PROGRESS_STALE_AFTER_MS = 10 * 60 * 1000;
export const PROGRESS_DROP_AFTER_MS = 24 * 60 * 60 * 1000;

const isRecord = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const isCount = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 0;
const isText = (value: unknown): value is string => typeof value === 'string';

// 「在图上看」只认打开某件事面板的链接；旧版缓存里打开对话的 `#s=` 链接不给按钮（对话面板可能调模型）。
// 桌面版 Rust 那层（is_progress_link）按同样的规则再挡一次。
const THING_LINK = /^http:\/\/127\.0\.0\.1:8765\/#(?:base=[^&#\s]+&)?t=[^&#\s]+$/;
export const isThingLink = (link: string) => THING_LINK.test(link);

const parseThing = (raw: unknown): ProgressThing | null => {
  if (!isRecord(raw) || !isText(raw.title) || !raw.title.trim()) return null;
  if (raw.status !== 'doing' && raw.status !== 'stuck') return null;
  if (![raw.headline, raw.next, raw.lastAt, raw.prompt, raw.link].every(isText)) return null;
  return {
    title: raw.title,
    status: raw.status,
    headline: raw.headline as string,
    next: raw.next as string,
    lastAt: raw.lastAt as string,
    prompt: raw.prompt as string,
    link: isThingLink(raw.link as string) ? (raw.link as string) : '',
  };
};

// 外来数据，逐个字段核对。任何一处形状不对就整份不收：收成「0 件」会盖掉上一份好的缓存，
// 让人以为事情都收尾了；整份不收时界面继续显示上一份，并标成旧的。
export const parseProgressFeed = (raw: unknown): ProgressFeed | null => {
  if (!isRecord(raw) || !isText(raw.updatedAt) || !Array.isArray(raw.groups)) return null;
  const groups: ProgressGroup[] = [];
  for (const group of raw.groups) {
    if (!isRecord(group) || !isText(group.name) || !group.name.trim()) return null;
    if (!isCount(group.open) || !isCount(group.stuck) || !Array.isArray(group.things)) return null;
    const things = group.things.map(parseThing);
    if (things.some((thing) => thing === null)) return null;
    const valid = things as ProgressThing[];
    groups.push({ name: group.name.trim(), open: Math.max(group.open, valid.length), stuck: group.stuck, things: valid });
  }
  return { updatedAt: raw.updatedAt, groups };
};

// 横条里一件长期任务的全名常带括号（「论文（主线：…）」），进展那边按短名分组。
// 全名对上优先；只有这个短名在横条里独一份时才按短名对，免得「课题（乙）」「课题（丙）」都挂上「课题」那组。
export const findProgressGroup = (feed: ProgressFeed | null, itemName: string, shortIsUnique: boolean): ProgressGroup | null => {
  if (!feed) return null;
  const full = itemName.trim();
  const exact = feed.groups.find((group) => group.name === full);
  if (exact || !shortIsUnique) return exact ?? null;
  const short = shortName(full);
  return feed.groups.find((group) => group.name === short) ?? null;
};

// 现在该不该显示、要不要变淡：每次渲染都按当前时间算，日记一直开着也会按时变淡、隐藏。
export const progressView = (snapshot: ProgressSnapshot | null, failedAt: number, now: number) => {
  if (!snapshot || now - snapshot.fetchedAt > PROGRESS_DROP_AFTER_MS) return { visible: false, stale: false };
  return { visible: true, stale: failedAt > snapshot.fetchedAt || now - snapshot.fetchedAt > PROGRESS_STALE_AFTER_MS };
};

export type ProgressState = { snapshot: ProgressSnapshot | null; failedAt: number };

// 整个窗口共用一份：切日记时横条会重新挂载，不能每挂一次就去读一次，同时只发一个请求。
export const createProgressStore = (
  read: () => Promise<unknown>,
  options: { now?: () => number; minGapMs?: number; initial?: ProgressSnapshot | null; save?: (snapshot: ProgressSnapshot) => void } = {},
) => {
  const now = options.now ?? Date.now;
  const minGapMs = options.minGapMs ?? 60 * 1000;
  let state: ProgressState = { snapshot: options.initial ?? null, failedAt: 0 };
  let inflight: Promise<void> | null = null;
  let lastAttempt = -Infinity;
  const listeners = new Set<() => void>();
  const set = (next: ProgressState) => {
    state = next;
    listeners.forEach((listener) => listener());
  };
  const refresh = (force = false): Promise<void> => {
    if (inflight) return inflight;
    if (!force && now() - lastAttempt < minGapMs) return Promise.resolve();
    lastAttempt = now();
    inflight = read()
      .then((raw) => {
        const feed = parseProgressFeed(raw);
        if (!feed) throw new Error('progress feed has an unexpected shape');
        const snapshot = { feed, fetchedAt: now() };
        options.save?.(snapshot);
        set({ snapshot, failedAt: 0 });
      })
      .catch((err) => {
        console.warn('Failed to read progress feed', err);
        set({ ...state, failedAt: now() });
      })
      .finally(() => {
        inflight = null;
      });
    return inflight;
  };
  return {
    get: () => state,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    refresh,
  };
};

export const readCachedProgress = (now = Date.now()): ProgressSnapshot | null => {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const stored = JSON.parse(raw) as { feed?: unknown; fetchedAt?: unknown };
    const feed = parseProgressFeed(stored.feed);
    const fetchedAt = stored.fetchedAt;
    if (!feed || !isCount(fetchedAt) || !fetchedAt || now - fetchedAt > PROGRESS_DROP_AFTER_MS) return null;
    return { feed, fetchedAt };
  } catch {
    return null;
  }
};

export const writeCachedProgress = (snapshot: ProgressSnapshot) => {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(snapshot));
  } catch {
    // 存不下只是下次打开要等第一次读完才有件数
  }
};
