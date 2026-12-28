import test from 'node:test';
import assert from 'node:assert/strict';
import {createDefaultProject,migrateProject} from '../src/react/state/project-model.js';
import {buildInternalRooms} from '../src/react/calculations/internal-model.js';
import {calculateProject} from '../src/react/calculations/estimate-engine.js';

const sum=(rooms,key)=>rooms.reduce((total,room)=>total+room[key],0);
const metrics={floorPlans:[{metrics:{floorArea:73.5,exteriorWallNetArea:85,partitionNetArea:45}}]};
function fixture(){
  const p=createDefaultProject();
  p.meta.floors=1;
  p.plan.rooms=[{id:'a',name:'Холл',points:[{x:0,y:0},{x:6,y:0},{x:6,y:6.5},{x:0,y:6.5}]},
    {id:'b',name:'Спальня',points:[{x:6.1,y:0},{x:10.1,y:0},{x:10.1,y:6.5},{x:6.1,y:6.5}]}];
  p.settings.internal.roomFinishes={'1:unassigned':{timberPaintCoats:2},'1:b':{ceilingArea:21}};
  return p;
}

test('Room-only finish omits wall footprints, redistributes all wall finishes and preserves manual quantities',()=>{
  const p=fixture();
  const settings=p.settings.internal;
  delete settings.measuredRoomsOnly;
  const old=buildInternalRooms(p,metrics,settings);
  assert.equal(sum(old,'area'),73.5);
  settings.measuredRoomsOnly=true;
  const rooms=buildInternalRooms(p,metrics,settings);
  assert.equal(rooms.length,2);
  assert.equal(sum(rooms,'area'),65);
  assert.equal(sum(rooms,'ceilingArea'),65);
  assert.equal(sum(rooms,'wallArea'),175);
  assert.equal(rooms[1].settings.ceilingArea,21);
  settings.measuredRoomsOnly=false;
  assert.deepEqual(buildInternalRooms(p,metrics,settings),old);
  p.plan.rooms=[];
  assert.equal(sum(buildInternalRooms(p,metrics,{...settings,measuredRoomsOnly:true}),'area'),73.5);
});

test('Saved room-only finish never changes SIP decks, wall geometry or other sections',()=>{
  const p=createDefaultProject();
  p.services.internalFinish=true;
  Object.assign(p.settings.internal,{assemblyVersion:1,mode:'rooms'});
  const base=migrateProject(p);
  const before=calculateProject(base);
  const q=structuredClone(base);
  q.settings.internal.measuredRoomsOnly=true;
  const reopened=migrateProject(JSON.parse(JSON.stringify(q)));
  const after=calculateProject(reopened);
  assert.equal(reopened.settings.internal.measuredRoomsOnly,true);
  assert.ok(before.internal.rooms.some(r=>r.id==='unassigned'));
  assert.ok(after.internal.rooms.length>0&&after.internal.rooms.every(r=>r.id!=='unassigned'));
  assert.deepEqual(reopened.plan,base.plan);
  const rest=c=>c.lines.filter(l=>l.section!=='internal').map(l=>[l.id,l.qty,l.price]);
  assert.deepEqual(rest(after),rest(before));
});
