import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canApplyUpdate, SETTLE_MS } from '../src/utils/appUpdate.ts';

const opened = 1_000_000;

test('refreshes once the page has sat untouched in front for a moment', () => {
  assert.equal(canApplyUpdate({ visible: true, now: opened + SETTLE_MS, sessionStartedAt: opened, lastInputAt: -Infinity }), true);
});

test('waits a moment after opening or switching back, so a resumed upload can finish', () => {
  assert.equal(canApplyUpdate({ visible: true, now: opened + SETTLE_MS - 1, sessionStartedAt: opened, lastInputAt: -Infinity }), false);
});

test('never refreshes after a tap or keystroke in this visit', () => {
  assert.equal(canApplyUpdate({ visible: true, now: opened + 60_000, sessionStartedAt: opened, lastInputAt: opened + 10 }), false);
});

test('typing in an earlier visit does not block the next one', () => {
  assert.equal(canApplyUpdate({ visible: true, now: opened + SETTLE_MS, sessionStartedAt: opened, lastInputAt: opened - 1 }), true);
});

test('does not refresh while the page is in the background', () => {
  assert.equal(canApplyUpdate({ visible: false, now: opened + 60_000, sessionStartedAt: opened, lastInputAt: -Infinity }), false);
});
