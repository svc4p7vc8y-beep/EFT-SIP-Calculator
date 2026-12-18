import test from 'node:test';
import assert from 'node:assert/strict';
import {createDefaultProject} from '../src/react/state/project-model.js';
import {createPlanTransfer,projectFromPlanFile} from '../src/react/storage/plan-transfer.js';
import {calculateProject} from '../src/react/calculations/estimate-engine.js';
import {calculateProductionCutting} from '../src/react/calculations/production-cutting.js';
import {productionScene} from '../src/react/calculations/production-scene.js';
import {clientProposal} from '../src/react/export/showcase/proposal.js';
import {panelMaterialKey} from '../src/react/screens/surface-key.js';
import {resolvePlan3DSelection} from '../src/react/calculations/plan-3d-selection.js';
import {buildEstimateParameters} from '../src/react/calculations/estimate-parameters.js';

function example(){
 const p=createDefaultProject();
 p.meta.floors=2;
 p.services.terrace=true;
 Object.assign(p.settings.roof,{shape:'flat',flatParapetMode:'open',flatParapetHeightMm:900});
 Object.assign(p.plan,{house:{w:6.1,h:12.8,points:[[0,0],[4.6,0],[4.6,1.7],[6.1,1.7],[6.1,11.1],[4.6,11.1],[4.6,12.8],[0,12.8]].map(([x,y])=>({x,y}))},
  rooms:[],wallHeight:2.5,partitions:[],openings:[],walls:[],platforms:[],bindingLines:[],piles:[],pileRows:[]});
 p.upperFloors=[structuredClone(p.plan)];
 p.plan.platforms=[{id:'a',kind:'terrace',x:4.525,y:.075,w:1.575,h:1.625,steps:0,roof:{mode:'shared'}},
  {id:'b',kind:'terrace',x:4.525,y:11.025,w:1.5,h:1.7,steps:0,roof:{mode:'none'}}];
 return p;
}
const upper=c=>c.lines.filter(l=>l.id.startsWith('terrace:balcony-'));
test('two recessed balconies share one takeoff across plan, estimate, cutting and scene',()=>{
 const p=example(),base=calculateProject(p);
 assert.equal(upper(base).length,0);
 for(const t of p.plan.platforms)t.balconyEnabled=true;
 const copy=projectFromPlanFile(createDefaultProject(),JSON.parse(JSON.stringify(createPlanTransfer(p))));
 const c=calculateProject(copy),bs=c.terrace.balconies;
 assert.equal(c.terrace.area,base.terrace.area);
 assert.equal(c.terrace.balconyArea,4.75);
 const snapshot=clientProposal(copy,c,{prices:false});
 assert.equal(snapshot.balconyArea,4.75);
 assert.equal(snapshot.floors[1].platforms.length,2);
 assert.deepEqual(bs.map(b=>[b.w,b.h,b.open]),[[1.5,1.625,[true,true,false,false]],[1.425,1.625,[false,true,true,false]]]);
 assert.deepEqual(upper(c).filter(l=>l.id.endsWith('-work')&&!l.id.includes('railing')).map(l=>l.qty),[4.75,4.75]);
 assert.equal(upper(c).find(l=>l.id.includes('post-anchor')).qty,2);
 assert.ok(upper(c).every(l=>l.price>0 && l.catalogId));
 assert.ok(upper(c).some(l=>l.id.includes('railing-work') && l.qty>5));
 assert.equal(buildEstimateParameters(copy,c).filter(g=>g.title.startsWith('Балкон')).length,2);
 const r=calculateProductionCutting(copy,c),s=productionScene(r,copy);
 const decks=s.platforms.filter(t=>t.kind==='balcony');
 assert.equal(decks.length,2);
 for(const d of decks){
  assert.equal(d.deckZ,s.bases[1]);
  assert.equal(d.posts.length,1);
  assert.equal(d.posts[0].b[2],d.deckZ-d.thickness-150);
  assert.equal(d.railing.runs.length,2);
  assert.equal(d.railing.members.filter(m=>m.kind==='post').length,3);
  assert.equal(d.steps.length,0);
  for(const m of [...d.frameMembers,...d.posts,...d.railing.members]){
   assert.equal(r.members.filter(q=>q.id===m.id).length,1);
   assert.equal(s.beams.filter(q=>q.id===m.id).length,1);
  }
  const id='platform:'+d.id+':deck';
  assert.ok(s.panels.some(panel=>panel.id===id));
  assert.equal(resolvePlan3DSelection(r,copy,id).floor,2);
 }
 const parapets=s.panels.filter(i=>i.layer==='parapet');
 assert.ok(parapets.length>0);
 assert.equal(resolvePlan3DSelection(r,copy,parapets[0].id).material,'ОСБ');
 assert.ok(parapets.every(i=>panelMaterialKey(i)==='osb'));
 assert.equal(panelMaterialKey({...parapets[0],family:'csp-pps'}),'csp');
});
test('balcony switches are local, survive floor changes and never create a new pile field',()=>{
 const p=example(),base=calculateProject(p);
 p.plan.platforms[1].balconyEnabled=true;
 p.plan.platforms[1].balconyRailHeightMm=1150;
 const c=calculateProject(p);
 assert.equal(c.terrace.balconies.length,1);
 assert.equal(c.terrace.balconies[0].railingSettings.heightMm,1150);
 assert.deepEqual(c.foundation.points,base.foundation.points);
 assert.deepEqual(c.lines.filter(l=>!l.id.includes('balcony-')),base.lines);
 p.plan.platforms[1].postAnchorMode='none';
 p.plan.platforms[1].postBaseZMm=-100;
 const manual=calculateProject(p);
 assert.equal(manual.terrace.balconies[0].posts[0].a[2],-100);
 assert.ok(!upper(manual).some(l=>l.id.includes('post-anchor')));
 p.meta.floors=1;
 assert.equal(upper(calculateProject(p)).length,0);
 p.meta.floors=2;
 p.services.terrace=false;
 assert.equal(upper(calculateProject(p)).length,0);
 p.services.terrace=true;
 p.plan.platforms[1].include=false;
 assert.equal(upper(calculateProject(p)).length,0);
});
