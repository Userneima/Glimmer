// 运行：node --test tests/*.test.ts
// 「长期在做」旁的「几件没收尾」：外来数据怎么收、怎么对上长期任务、旧数据留多久。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  PROGRESS_DROP_AFTER_MS,
  PROGRESS_STALE_AFTER_MS,
  createProgressStore,
  findProgressGroup,
  isThingLink,
  parseProgressFeed,
  progressView,
  readCachedProgress,
} from '../src/utils/progressFeed.ts';

const thing = (title: string, status = 'doing') => ({ title, status, headline: 'h', next: 'n', lastAt: '', prompt: 'p', link: 'http://127.0.0.1:8765/#t=1' });
const group = (name: string, open: number, things: unknown[] = [], stuck = 0) => ({ name, open, stuck, things });
const feedOf = (...groups: unknown[]) => ({ updatedAt: '2026-12-09T10:00', groups });

test('形状对的整份收下，件数不会比列出来的事还少', () => {
  const feed = parseProgressFeed(feedOf(group('论文', 1, [thing('写大纲', 'stuck'), thing('做问卷')], 1), group('Glimmer', 0)));
  assert.deepEqual(feed?.groups.map((g) => [g.name, g.open, g.stuck, g.things.length]), [['论文', 2, 1, 2], ['Glimmer', 0, 0, 0]]);
  assert.equal(feed?.groups[0].things[0].status, 'stuck');
});

test('任何一处字段不对就整份不收，不把坏数据当成 0 件', () => {
  assert.equal(parseProgressFeed(feedOf(group('论文', 2), { name: 'Glimmer', open: '3', stuck: 0, things: null })), null);
  assert.equal(parseProgressFeed(feedOf(group('论文', 1, [thing('a'), { title: '' }]))), null);
  assert.equal(parseProgressFeed(feedOf(group('论文', -1))), null);
  assert.equal(parseProgressFeed(feedOf(group('', 1))), null);
  assert.equal(parseProgressFeed(feedOf(group('论文', 1, [{ ...thing('a'), status: 'done' }]))), null);
  assert.equal(parseProgressFeed({ groups: [] }), null);
  assert.equal(parseProgressFeed(null), null);
});

test('全名优先；短名只在横条里独一份时才用', () => {
  const feed = parseProgressFeed(feedOf(group('课题', 4), group('课题（甲）', 5)));
  assert.equal(findProgressGroup(feed, '课题（甲）', false)?.open, 5);
  assert.equal(findProgressGroup(feed, '课题（乙）', false), null);
  assert.equal(findProgressGroup(feed, '课题（主线：毕设）', true)?.open, 4);
  assert.equal(findProgressGroup(feed, '别的事', true), null);
  assert.equal(findProgressGroup(null, '课题', true), null);
});

test('读失败马上变淡，十分钟没新数据也变淡，超过一天不显示', () => {
  const snapshot = { feed: { updatedAt: '', groups: [] }, fetchedAt: 1_000 };
  assert.deepEqual(progressView(snapshot, 0, 1_000 + 60_000), { visible: true, stale: false });
  assert.deepEqual(progressView(snapshot, 1_000 + 60_000, 1_000 + 60_000), { visible: true, stale: true });
  assert.equal(progressView(snapshot, 0, 1_000 + PROGRESS_STALE_AFTER_MS + 1).stale, true);
  assert.equal(progressView(snapshot, 0, 1_000 + PROGRESS_DROP_AFTER_MS + 1).visible, false);
  assert.equal(progressView(null, 0, 1_000).visible, false);
});

test('同时只发一个请求，一分钟内不重复读；读坏了保留上一份', async () => {
  let clock = 0;
  let calls = 0;
  let answer: unknown = feedOf(group('论文', 2));
  const saved: number[] = [];
  const store = createProgressStore(async () => { calls += 1; return answer; }, { now: () => clock, save: (s) => saved.push(s.fetchedAt) });
  await Promise.all([store.refresh(), store.refresh(), store.refresh()]);
  assert.equal(calls, 1);
  assert.equal(store.get().snapshot?.feed.groups[0].open, 2);
  clock = 30_000;
  await store.refresh();
  assert.equal(calls, 1);
  clock = 70_000;
  answer = feedOf({ name: '论文', open: 'x', stuck: 0, things: null });
  await store.refresh();
  assert.equal(calls, 2);
  assert.equal(store.get().snapshot?.feed.groups[0].open, 2);
  assert.equal(store.get().failedAt, 70_000);
  assert.deepEqual(saved, [0]);
});

test('缓存超过一天就不用，读不到存储也不报错', () => {
  const store = new Map<string, string>();
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
  };
  const feed = feedOf(group('论文', 1));
  store.set('glimmer-progress-feed-cache', JSON.stringify({ feed, fetchedAt: 1_000 }));
  assert.equal(readCachedProgress(1_000 + PROGRESS_DROP_AFTER_MS - 1)?.feed.groups[0].name, '论文');
  assert.equal(readCachedProgress(1_000 + PROGRESS_DROP_AFTER_MS + 1), null);
  store.set('glimmer-progress-feed-cache', '{broken');
  assert.equal(readCachedProgress(2_000), null);
  (globalThis as { localStorage?: unknown }).localStorage = { getItem: () => { throw new Error('blocked'); } };
  assert.equal(readCachedProgress(2_000), null);
});

test('只给打开事项面板的链接留「在图上看」，旧缓存里打开对话的链接去掉', () => {
  assert.equal(isThingLink('http://127.0.0.1:8765/#base=Developer%2Fapp&t=Developer%2Fapp%23x'), true);
  assert.equal(isThingLink('http://127.0.0.1:8765/#t=a'), true);
  assert.equal(isThingLink('http://127.0.0.1:8765/#s=abc'), false);
  assert.equal(isThingLink('http://127.0.0.1:8765/#t=a&s=b'), false);
  assert.equal(isThingLink('http://127.0.0.1:8766/#t=a'), false);
  const feed = parseProgressFeed(feedOf(group('论文', 1, [{ ...thing('a'), link: 'http://127.0.0.1:8765/#s=old' }])));
  assert.equal(feed?.groups[0].things[0].link, '');
});
