import test from 'node:test';
import assert from 'node:assert/strict';
import {base,catalog,prepare,quoteInput,resizeRoom,limits} from '../previews/house-studio/model.js';
import {calculateHouseEstimate} from '../src/site/house-estimate.js';

test('all 25 furnished preview layouts price every displayed opening with the existing engine',()=>{
  assert.equal(catalog.length,25);
  for(let i=0;i<catalog.length;i++){
    const plan=prepare(base(i));
    assert.equal(plan.connected,plan.rooms.length);
    const {values,extended,elements}=quoteInput(plan);
    assert.equal(elements.filter(e=>e.type!=='partition').length,plan.doors.length+plan.windows.length);
    const q=calculateHouseEstimate(values,extended,elements,limits);
    assert.ok(q.complete&&q.kit>0&&q.assembled>q.kit,plan.title);
  }
});

test('moving a shared wall preserves the footprint and reprices the edited plan',()=>{
  const plan=prepare(base(0));
  const selected=plan.rooms.at(-1),area=selected.w*selected.h;
  resizeRoom(plan,selected.id,'x',.1);
  prepare(plan);
  assert.ok(selected.w*selected.h>area);
  assert.ok(Math.abs(plan.rooms.reduce((sum,r)=>sum+r.w*r.h,0)-plan.area)<1e-6);
  assert.doesNotThrow(()=>quoteInput(plan));
});