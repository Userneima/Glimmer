// 运行：node --test tests/*.test.ts
// 按需求写：横栏每天第一次展开，同一天之后收起，隔天再展开，手动收起过就一直收起；手机上默认收起。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shouldExpandFocusStrip } from '../src/utils/focusStripVisibility.ts';

test('当天第一次（还没显示过）：展开', () => {
  assert.equal(
    shouldExpandFocusStrip({ today: '2026-12-03', lastShownDate: null, manuallyCollapsed: false, isNarrow: false }),
    true,
  );
});

test('当天第二篇日记（今天已经显示过）：收起', () => {
  assert.equal(
    shouldExpandFocusStrip({ today: '2026-12-03', lastShownDate: '2026-12-03', manuallyCollapsed: false, isNarrow: false }),
    false,
  );
});

test('隔天再打开：重新展开', () => {
  assert.equal(
    shouldExpandFocusStrip({ today: '2026-12-04', lastShownDate: '2026-12-03', manuallyCollapsed: false, isNarrow: false }),
    true,
  );
});

test('他手动收起过：保持收起，即使当天第一次', () => {
  assert.equal(
    shouldExpandFocusStrip({ today: '2026-12-04', lastShownDate: null, manuallyCollapsed: true, isNarrow: false }),
    false,
  );
});

test('手机上当天第一次打开也不自动展开', () => {
  assert.equal(
    shouldExpandFocusStrip({ today: '2026-12-03', lastShownDate: null, manuallyCollapsed: false, isNarrow: true }),
    false,
  );
});
