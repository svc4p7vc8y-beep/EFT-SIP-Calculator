import test from 'node:test';
import assert from 'node:assert/strict';
import { tabletPaneWidths } from '../src/react/planner/pane-layout.js';

test('tablet panels fit portrait and landscape without locking the model to a percentage', () => {
  for (const width of [700, 768, 1024, 1366]) {
    const {model, inspector} = tabletPaneWidths(width, 340, 360, true, true);
    assert.ok(model + inspector + 58 + 16 + 140 <= width);
    assert.ok(model >= 120 && inspector >= 150);
  }
  assert.deepEqual(tabletPaneWidths(1024, 500, 250, true, true), {model:500, inspector:250});
  assert.deepEqual(tabletPaneWidths(768, 500, 360, true, false), {model:500, inspector:0});
});
