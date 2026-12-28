import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computePlanProgress, getPlanProgress } from '../src/utils/planProgress.ts';

const task = (text: string, checked: boolean, inner = '') => (
  `<li data-checked="${checked}" data-type="taskItem"><label><input type="checkbox"${checked ? ' checked="checked"' : ''}><span></span></label><div><p>${text}</p>${inner}</div></li>`
);
const list = (...items: string[]) => `<ul data-type="taskList">${items.join('')}</ul>`;

test('counts top-level tasks under 今日计划 only', () => {
  const html = '<h2>流水账</h2><p>今天主要的事项就是</p>'
    + list(task('流水账里的事', false))
    + '<h2>今日计划</h2>'
    + list(
      task('日记软件修改优化', true, list(task('子项一', true), task('子项二', false))),
      task('补记日记', true),
      task('熊猫村', false),
    );
  assert.deepEqual(computePlanProgress(html), { done: 2, total: 3 });
});

test('stops at the next heading of the same level', () => {
  const html = '<h2>今日计划</h2>' + list(task('写完', true)) + '<h2>别的</h2>' + list(task('不算', false));
  assert.deepEqual(computePlanProgress(html), { done: 1, total: 1 });
});

test('a smaller heading inside the plan does not end it', () => {
  const html = '<h2>今日计划</h2><h3>上午</h3>' + list(task('一', true)) + '<h3>下午</h3>' + list(task('二', false));
  assert.deepEqual(computePlanProgress(html), { done: 1, total: 2 });
});

test('empty and placeholder tasks are not counted', () => {
  const html = '<h2>今日计划</h2>' + list(task('', false), task('下一步最小动作', false), task('&nbsp;', true));
  assert.equal(computePlanProgress(html), null);
});

test('no plan heading means no progress', () => {
  assert.equal(computePlanProgress('<h2>流水账</h2>' + list(task('事', true))), null);
  assert.equal(computePlanProgress(''), null);
});

test('heading text with spaces still matches', () => {
  const html = '<h2> 今日 计划 </h2>' + list(task('一', true));
  assert.deepEqual(computePlanProgress(html), { done: 1, total: 1 });
});

test('cache follows content changes', () => {
  const a = '<h2>今日计划</h2>' + list(task('一', false));
  const b = '<h2>今日计划</h2>' + list(task('一', true));
  assert.deepEqual(getPlanProgress(a, 'd1'), { done: 0, total: 1 });
  assert.deepEqual(getPlanProgress(b, 'd1'), { done: 1, total: 1 });
});

test('a heading pasted inside a task does not end the plan', () => {
  const html = '<h2>今日计划</h2>' + list(task('一', true, '<h2>粘进来的</h2>'), task('二', false));
  assert.deepEqual(computePlanProgress(html), { done: 1, total: 2 });
});

test('heading with a trailing colon and single-quoted attributes still count', () => {
  const html = "<h2>今日计划：</h2><ul data-type='taskList'><li data-checked='true' data-type='taskItem'><div><p>一</p></div></li></ul>";
  assert.deepEqual(computePlanProgress(html), { done: 1, total: 1 });
});

test('a > inside an attribute does not leak into task text', () => {
  const html = '<h2>今日计划</h2>' + list(task('<img alt="a > b">', false));
  assert.equal(computePlanProgress(html), null);
});
