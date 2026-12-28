// 按需求写：只搜看得见的字；空格隔开的词都要有；结果给出命中的那一句。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { highlightTerms, matchesDiary, searchSnippet, searchTerms } from '../src/utils/diarySearch.ts';

let id = 0;
const diary = (content: string, title = '20260101') => ({ id: `s${id += 1}`, title, content });
const plain = (segments: { text: string }[] | null) => segments?.map((part) => part.text).join('') ?? null;
const hits = (segments: { text: string; hit: boolean }[] | null) => segments?.filter((part) => part.hit).map((part) => part.text) ?? [];

test('加粗或上色到一半的词也找得到', () => {
  const entry = diary('<p>借了一把<strong>紫色</strong>雨<span style="color:#f00">伞</span>。</p>');
  assert.equal(matchesDiary(entry, searchTerms('紫色雨伞')), true);
  assert.deepEqual(hits(searchSnippet(entry, searchTerms('紫色雨伞'))), ['紫色雨伞']);
});

test('标签名和属性不算内容', () => {
  const entry = diary('<ul data-type="taskList"><li data-type="taskItem" data-checked="true"><label><input type="checkbox"><span></span></label><div><p>浇花</p></div></li></ul>');
  for (const word of ['data', 'span', 'label', 'checked', 'p']) {
    assert.equal(matchesDiary(entry, searchTerms(word)), false, word);
  }
});

test('相邻两段不会拼成一个词', () => {
  assert.equal(matchesDiary(diary('<p>今天下</p><p>雨了</p>'), searchTerms('下雨')), false);
});

test('空格隔开的几个词都要有，标题和正文合起来算，大小写不分', () => {
  const entry = diary('<h2>想法</h2><p>和小林聊了 Roadmap</p>', '20260101-周会');
  assert.equal(matchesDiary(entry, searchTerms('周会  roadmap')), true);
  assert.equal(matchesDiary(entry, searchTerms('想法')), true);
  assert.equal(matchesDiary(entry, searchTerms('周会 预算')), false);
});

test('标点按原样找，不当成规则', () => {
  const entry = diary('<p>花了 3.5 元 (打折) [票据]</p>');
  assert.equal(matchesDiary(entry, searchTerms('3.5')), true);
  assert.equal(matchesDiary(entry, searchTerms('3x5')), false);
  assert.equal(matchesDiary(entry, searchTerms('(打折) [票据]')), true);
  assert.equal(matchesDiary(diary('<p>305</p>'), searchTerms('3.5')), false);
});

test('转义过的字符按看到的样子找', () => {
  assert.equal(matchesDiary(diary('<p>A&amp;B &lt;草稿&gt;</p>'), searchTerms('a&b <草稿>')), true);
});

test('摘要是命中的那一句，词离开头远时前面略去，命中靠前', () => {
  const entry = diary(`<p>开头一段</p><p>${'前'.repeat(60)}蓝色信封${'后'.repeat(200)}</p>`);
  const text = plain(searchSnippet(entry, searchTerms('蓝色信封')))!;
  assert.ok(text.startsWith('…前'), text);
  assert.ok(text.indexOf('蓝色信封') <= 14, text);
  assert.ok(text.endsWith('…'), text);
});

test('几个词都在的那一段优先', () => {
  const entry = diary('<p>先说跑步</p><p>跑步之后膝盖疼</p>');
  assert.equal(plain(searchSnippet(entry, searchTerms('膝盖 跑步'))), '跑步之后膝盖疼');
});

test('只有标题命中时没有摘要', () => {
  assert.equal(searchSnippet(diary('<p>正文</p>', '周会'), searchTerms('周会')), null);
});

test('表情不会被切成半个', () => {
  const text = plain(searchSnippet(diary(`<p>${'😀'.repeat(30)}伞${'🌧'.repeat(120)}</p>`), searchTerms('伞')))!;
  assert.equal(/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/.test(text), false);
});

test('标出来的字拼回去和原文一样', () => {
  assert.equal(plain(highlightTerms('雨天带雨伞', searchTerms('雨 雨伞'))), '雨天带雨伞');
  assert.deepEqual(hits(highlightTerms('雨天带雨伞', searchTerms('雨 雨伞'))), ['雨', '雨伞']);
});
