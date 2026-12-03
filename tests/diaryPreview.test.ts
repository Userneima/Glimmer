// 运行：node --test tests/*.test.ts
// 按需求写：列表摘要只取正文（跳过小标题），段落之间用空格分开，空模板返回空字符串交给界面显示「还没写」。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getDiaryBodyText, getDiaryPreviewText } from '../src/utils/diaryPreview.ts';

const taskItem = (text: string, checked: boolean) =>
  `<li data-type="taskItem" data-checked="${checked}"><label><input type="checkbox"${checked ? ' checked' : ''}><span></span></label><div><p>${text}</p></div></li>`;

test('新日记模板只有小标题和空勾选框：返回空字符串', () => {
  const template = [
    '<h2>流水账</h2><p></p><p></p><h2>今日计划</h2>',
    '<ul data-type="taskList">',
    taskItem('', false),
    taskItem('', false),
    '</ul>',
  ].join('');
  assert.equal(getDiaryPreviewText(template), '');
});

test('小标题不进摘要，段落按空格分开', () => {
  const html = '<h2>流水账</h2><p>上午整理房间。</p><p>下午读了会儿书。</p><h2>今日计划</h2><ul data-type="taskList">' +
    taskItem('出门走一走', false) +
    '</ul>';
  assert.equal(getDiaryPreviewText(html), '上午整理房间。 下午读了会儿书。 出门走一走');
});

test('h1 到 h6 都跳过', () => {
  const html = '<h1>日记</h1><h3>小标题</h3><h6>更小的标题</h6><p>正文</p>';
  assert.equal(getDiaryPreviewText(html), '正文');
});

test('勾掉的计划和没勾的都进摘要', () => {
  const html = '<ul data-type="taskList">' +
    taskItem('已经做完的事', true) +
    taskItem('还没做的事', false) +
    '</ul>';
  assert.equal(getDiaryPreviewText(html), '已经做完的事 还没做的事');
});

test('嵌套段落只算一次', () => {
  assert.equal(getDiaryPreviewText('<blockquote><p>引用的一句话</p></blockquote>'), '引用的一句话');
});

test('HTML 实体解码，换行当空格', () => {
  assert.equal(getDiaryPreviewText('<p>Fish &amp; chips</p><p>a<br>b</p>'), 'Fish & chips a b');
});

test('超出一百字截断并加省略号', () => {
  const long = '字'.repeat(120);
  const preview = getDiaryPreviewText(`<p>${long}</p>`);
  assert.equal(preview.length, 103);
  assert.ok(preview.endsWith('...'));
});

test('quoted attribute containing > does not leak into preview', () => {
  assert.equal(getDiaryPreviewText('<p><img alt="a > b">正文</p>'), '正文');
});

test('comments are skipped and common named entities decode', () => {
  assert.equal(getDiaryPreviewText('<!-- c > d --><p>一&mdash;二&hellip;</p>'), '一—二…');
});

test('cache by diary id returns fresh text after content changes', () => {
  assert.equal(getDiaryPreviewText('<p>旧</p>', 'd1'), '旧');
  assert.equal(getDiaryPreviewText('<p>新</p>', 'd1'), '新');
});

test('getDiaryBodyText 返回不截断的正文，跳过小标题', () => {
  const body = '字'.repeat(120);
  assert.equal(getDiaryBodyText(`<h2>流水账</h2><p>${body}</p>`), body);
});

test('getDiaryBodyText 空模板返回空字符串', () => {
  assert.equal(getDiaryBodyText('<h2>流水账</h2><p></p><p></p><h2>今日计划</h2>'), '');
});
