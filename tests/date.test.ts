// 运行：node --test tests/*.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { diaryDay, splitDiaryTitle, weekdayLabel } from '../src/utils/date.ts';

test('标题开头的日期拆出来，只留后面的名字', () => {
  const split = (title?: string) => {
    const { day, name } = splitDiaryTitle(title);
    return [day && `${day.getMonth() + 1}/${day.getDate()} ${weekdayLabel(day)}`, name];
  };
  assert.deepEqual(split('20261227-返程'), ['12/27 周日', '返程']);
  assert.deepEqual(split('20261228'), ['12/28 周一', '']);
  assert.deepEqual(split(' 20280229 闰日 '), ['2/29 周二', '闰日']);
  assert.deepEqual(split('20261226：研讨会-下午'), ['12/26 周六', '研讨会-下午']);
});

test('标题没有日期或日期不存在时原样返回', () => {
  for (const title of ['读书笔记', '20260231-写错了', '2026-12-27']) {
    assert.deepEqual(splitDiaryTitle(title), { day: null, name: title });
  }
  assert.deepEqual(splitDiaryTitle(undefined), { day: null, name: '' });
});

test('标题日期不存在时，日记归到创建那天', () => {
  const createdAt = new Date(2026, 11, 28, 23, 30).getTime();
  assert.equal(diaryDay({ title: '20260231', createdAt }).getDate(), 28);
  assert.equal(diaryDay({ title: '20261227-返程', createdAt }).getDate(), 27);
});
