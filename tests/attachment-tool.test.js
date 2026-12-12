import {test} from 'node:test';
import assert from 'node:assert/strict';
import {planLayerTools, planToolPhase} from '../src/react/planner/layer-tools.js';

test('the plan offers one attachment tool and restores its phase from the project', () => {
  const tools = planLayerTools('plan');
  const attach = 'attachedContour';
  assert.ok(tools.includes(attach));
  assert.ok(!tools.includes('extension') && !tools.includes('existingContour'));
  const blank = {house:{contourDefined:false},rooms:[]};
  const host = {...blank,existingBuilding:{points:[{x:0,y:0},{x:5,y:0},{x:5,y:4},{x:0,y:4}]}};
  assert.equal(planToolPhase(attach,blank),'existingContour');
  assert.equal(planToolPhase(attach,host),attach);
  assert.equal(planToolPhase(attach,{...blank,house:{contourDefined:true}}),attach);
  assert.equal(planToolPhase(attach,{...blank,rooms:[{id:'existing'}]}),attach);
  assert.equal(planToolPhase('houseContour',blank),'houseContour');
});
