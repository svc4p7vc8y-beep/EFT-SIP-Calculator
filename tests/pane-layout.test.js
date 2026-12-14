import test from 'node:test';
import assert from 'node:assert/strict';
import { tabletPaneWidths, togglePane, desktopLayout, resizePanes, paneOrder, dividerWidth, toolRailWidth } from '../src/react/planner/pane-layout.js';

test('tablet panels fit portrait and landscape without locking the model to a percentage', () => {
  for (const width of [700, 768, 1024, 1366]) {
    const {model, inspector} = tabletPaneWidths(width, 340, 360, true, true);
    assert.ok(model + inspector + 58 + 16 + 140 <= width);
    assert.ok(model >= 120 && inspector >= 150);
  }
  assert.deepEqual(tabletPaneWidths(1024, 500, 250, true, true), {model:500, inspector:250});
  assert.deepEqual(tabletPaneWidths(768, 500, 360, true, false), {model:500, inspector:0});
});

test('desktop opens 3D between the plan and settings and swaps the third pane', () => {
  const withModel = togglePane(['plan','parameters'], 'model');
  assert.deepEqual(withModel, ['plan','model','parameters']);
  const withEstimate = togglePane(withModel,'estimate');
  assert.deepEqual(withEstimate, ['plan','model','estimate']);
  assert.deepEqual(togglePane(withEstimate,'parameters'),withModel);
  assert.deepEqual(togglePane(withEstimate,'plan'),['model','estimate']);
  assert.deepEqual(togglePane(['estimate'],'estimate'),['estimate']);
});

test('each desktop layout fits on screen, both separators resize only adjacent panes', () => {
  for (let mask=1;mask<15;mask++) {
    const visible = paneOrder.filter((_,i)=>mask & (1<<i));
    for (const id of paneOrder) {
      const next = togglePane(visible,id);
      assert.ok(next.length>=1 && next.length<=3);
      if (!visible.includes(id)) assert.ok(next.includes(id));
    }
    for (const width of [620,701,768,1024,1366,1920]) {
      const layout = desktopLayout(width,visible);
      const total = layout.sizes.reduce((a,b)=>a+b,0)+(visible.includes('plan')?toolRailWidth:0)+dividerWidth*(visible.length-1);
      assert.ok(Math.abs(total-width)<.01);
      for (let i=0;i<visible.length-1;i++) {
        for (const delta of [-3000,20,3000]) {
          const moved = resizePanes(layout,i,delta);
          const restored = desktopLayout(width,visible,moved);
          moved.forEach((v,j)=>{
            assert.ok(v>=layout.limits[j]-.01);
            assert.ok(Math.abs(v-restored.sizes[j])<.01);
            if(j!==i && j!==i+1) assert.equal(v,layout.sizes[j]);
          });
        }
      }
    }
  }
});
