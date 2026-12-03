// 运行：node --test tests/*.test.ts
// 按需求写：字数只数正文，跳过小标题；空模板是 0 字；中英文混排的计法不变。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getDiaryWordCount } from '../src/utils/text.ts';

test('空内容和空模板都是 0 字', () => {
  assert.equal(getDiaryWordCount(''), 0);
  assert.equal(
    getDiaryWordCount('<h2>流水账</h2><p></p><p></p><h2>今日计划</h2><ul data-type="taskList"><li data-type="taskItem" data-checked="false"><label><input type="checkbox"><span></span></label><div><p></p></div></li></ul>'),
    0,
  );
});

test('小标题不算字数', () => {
  assert.equal(getDiaryWordCount('<h2>流水账</h2><p>今天很好。</p>'), 4);
});

test('h1 到 h6 都不算', () => {
  assert.equal(getDiaryWordCount('<h1>日记</h1><h3>小标题</h3><h6>更小的标题</h6><p>正文</p>'), 2);
});

test('中文按字、英文按词', () => {
  assert.equal(getDiaryWordCount('<p>读了 two books 和 three pages。</p>'), 3 + 4);
});
