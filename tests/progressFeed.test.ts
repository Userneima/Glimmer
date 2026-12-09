// 运行：node --test tests/*.test.ts
// 「长期在做」旁的「几件没收尾」：外来数据怎么收、怎么对上长期任务、旧数据留多久。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  PROGRESS_DROP_AFTER_MS,
  findProgressGroup,
  parseProgressFeed,
  readCachedProgress,
} from '../src/utils/progressFeed.ts';

const thing = (title: string, status = 'doing') => ({ title, status, headline: 'h', next: 'n', lastAt: '', prompt: 'p', link: 'http://127.0.0.1:8765/#s=1' });

test('只收形状对的组和事，坏的一条不影响别的', () => {
  const feed = parseProgressFeed({
    updatedAt: '2026-12-09T10:00',
    groups: [
      { name: '论文', open: 2, stuck: 1, things: [thing('写大纲', 'stuck'), { title: '' }, null, thing('做问卷')] },
      { name: '', open: 3, things: [] },
      'bad',
      { name: 'Glimmer', open: -1, stuck: 'x', things: 'nope' },
    ],
  });
  assert.ok(feed);
  assert.deepEqual(feed.groups.map((g) => [g.name, g.open, g.stuck, g.things.length]), [['论文', 2, 1, 2], ['Glimmer', 0, 0, 0]]);
  assert.equal(feed.groups[0].things[0].status, 'stuck');
  assert.equal(parseProgressFeed({ groups: 'x' }), null);
  assert.equal(parseProgressFeed(null), null);
});

test('件数不会比列出来的事还少', () => {
  const feed = parseProgressFeed({ groups: [{ name: 'T3', open: 1, things: [thing('a'), thing('b')] }] });
  assert.equal(feed?.groups[0].open, 2);
});

test('长期任务全名带括号时按短名对上，全名优先', () => {
  const feed = parseProgressFeed({ groups: [{ name: '论文', open: 1, things: [] }, { name: '论文（旧）', open: 5, things: [] }] });
  assert.equal(findProgressGroup(feed, '论文（主线：毕设）')?.open, 1);
  assert.equal(findProgressGroup(feed, '论文（旧）')?.open, 5);
  assert.equal(findProgressGroup(feed, '别的事'), null);
  assert.equal(findProgressGroup(null, '论文'), null);
});

test('缓存超过一天就不用，读不到存储也不报错', () => {
  const store = new Map<string, string>();
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
  };
  const feed = { updatedAt: '', groups: [{ name: '论文', open: 1, stuck: 0, things: [] }] };
  store.set('glimmer-progress-feed-cache', JSON.stringify({ feed, fetchedAt: 1_000 }));
  assert.equal(readCachedProgress(1_000 + PROGRESS_DROP_AFTER_MS - 1)?.feed.groups[0].name, '论文');
  assert.equal(readCachedProgress(1_000 + PROGRESS_DROP_AFTER_MS + 1), null);
  store.set('glimmer-progress-feed-cache', '{broken');
  assert.equal(readCachedProgress(2_000), null);
  (globalThis as { localStorage?: unknown }).localStorage = { getItem: () => { throw new Error('blocked'); } };
  assert.equal(readCachedProgress(2_000), null);
});
