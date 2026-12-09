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

export const PROGRESS_FEED_URL = 'http://127.0.0.1:8765/api/focus';
const CACHE_KEY = 'glimmer-progress-feed-cache';
// 读不到时先用上次那份，件数变灰；超过一天的旧数据不再显示，免得拿过期的件数当现状。
export const PROGRESS_STALE_AFTER_MS = 10 * 60 * 1000;
export const PROGRESS_DROP_AFTER_MS = 24 * 60 * 60 * 1000;

const str = (value: unknown) => (typeof value === 'string' ? value : '');
const num = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.floor(value) : 0);

// 外来数据，逐个字段核对；形状不对的组或事直接丢掉，不让一条坏数据弄崩横条。
export const parseProgressFeed = (raw: unknown): ProgressFeed | null => {
  if (!raw || typeof raw !== 'object') return null;
  const groups = (raw as { groups?: unknown }).groups;
  if (!Array.isArray(groups)) return null;
  const parsed: ProgressGroup[] = [];
  groups.forEach((group) => {
    if (!group || typeof group !== 'object') return;
    const g = group as Record<string, unknown>;
    const name = str(g.name).trim();
    if (!name) return;
    const things: ProgressThing[] = (Array.isArray(g.things) ? g.things : [])
      .filter((thing): thing is Record<string, unknown> => !!thing && typeof thing === 'object' && !!str((thing as Record<string, unknown>).title))
      .map((thing) => ({
        title: str(thing.title),
        status: thing.status === 'stuck' ? 'stuck' : 'doing',
        headline: str(thing.headline),
        next: str(thing.next),
        lastAt: str(thing.lastAt),
        prompt: str(thing.prompt),
        link: str(thing.link),
      }));
    parsed.push({ name, open: Math.max(num(g.open), things.length), stuck: num(g.stuck), things });
  });
  return { updatedAt: str((raw as { updatedAt?: unknown }).updatedAt), groups: parsed };
};

// 横条里一件长期任务的全名常带括号（「论文（主线：…）」），进展那边按短名分组；全名或短名对上都算。
export const findProgressGroup = (feed: ProgressFeed | null, itemName: string): ProgressGroup | null => {
  if (!feed) return null;
  const full = itemName.trim();
  const short = shortName(full);
  return feed.groups.find((group) => group.name === full) ?? feed.groups.find((group) => group.name === short) ?? null;
};

export const readCachedProgress = (now = Date.now()): ProgressSnapshot | null => {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const stored = JSON.parse(raw) as { feed?: unknown; fetchedAt?: unknown };
    const feed = parseProgressFeed(stored.feed);
    const fetchedAt = num(stored.fetchedAt);
    if (!feed || !fetchedAt || now - fetchedAt > PROGRESS_DROP_AFTER_MS) return null;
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
