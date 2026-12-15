import test from 'node:test';
import assert from 'node:assert/strict';
import {createDefaultProject} from '../src/react/state/project-model.js';
import {calculateProject} from '../src/react/calculations/estimate-engine.js';
import {calculateProductionCutting} from '../src/react/calculations/production-cutting.js';
import {facadeEnvelope,facadeLayout} from '../src/react/calculations/facade-design.js';
import {studioPreview,studioDraft,fitRange,freeRanges,postGap} from '../src/react/calculations/window-studio.js';

const project=createDefaultProject();
const report=calculateProductionCutting(project,calculateProject(project));
const env=facadeEnvelope(report,'Э1-С4');
test('narrow free runs reduce the initial number of bays and preserve openings',()=>{
 const openings=[{type:'window',x:1484,width:1200},{type:'door',x:3819,width:860},{type:'window',x:5725,width:1200}];
 const e={...env,wall:{...env.wall,width:8352,openings}};
 const before=structuredClone(openings);
 assert.deepEqual(freeRanges(e.wall,openings),[[0,1484],[2684,3819],[4679,5725],[6925,8352]]);
 for(const mode of ['panorama','facade']){
   const d=studioDraft(project,e,mode),c=d.config;
   assert.equal(c.posts.length,2);
   assert.ok(c.posts[1]-c.posts[0]>=postGap(c));
   const result=studioPreview(project,e,d);
   assert.deepEqual(result.errors,[]);
   assert.ok(result.panes.length);
   const moved=fitRange(c,[4679,5725]);
   assert.deepEqual(studioPreview(project,e,{...d,config:moved}).errors,[]);
   assert.equal(fitRange(c,[0,400]),null);
   const collision=studioPreview(project,e,{...d,config:{...c,posts:[100,2400,5000]}});
   assert.equal(collision.issues.filter(x=>x.target==='range').length,2);
 }
 assert.deepEqual(openings,before);
});
test('panorama without main transom ignores unused transom height but still enforces head clearance',()=>{
 const d=studioDraft(project,env,'panorama');
 d.config.sillMm=500;d.config.transomMm=300;
 assert.deepEqual(studioPreview(project,env,d).errors,[]);
 d.config.headInsetMm=20;
 assert.ok(facadeLayout(d.config,env).issues.some(v=>v.target==='inset'));
});
test('each invalid bay has a location and a minimum pitch, frame fields are independent',()=>{
 const c=studioDraft(project,env,'facade').config;
 c.posts=[10,111,126,3600,5500];c.boardDepthMm=300;c.sillMm=2400;
 const {issues}=facadeLayout(c,env);
 for(const target of ['inset','bar','axis'])assert.ok(issues.some(v=>v.target===target));
 assert.deepEqual(issues.filter(v=>v.from!=null).map(v=>v.index),[1,2]);
 assert.match(issues.at(-1).text,/360 мм/);
});
test('multiple product and accessory errors keep a usable preview and point to individual entries',()=>{
 const draft=studioDraft(project,env,'facade'),v=studioPreview(project,env,draft);
 const {config}=draft;
 for(const pane of v.panes.slice(0,2)){
   config.windowOverrides[pane.key]={productTemplate:{...pane.product,quantity:-2}};
 }
 config.extras=[{id:'a',kind:'labor',catalogId:'',qty:0},{id:'b',kind:'material',qty:1}];
 const result=studioPreview(project,env,draft);
 assert.equal(result.panes.length,v.panes.length);
 assert.deepEqual(result.issues.filter(v=>v.target==='catalog').map(v=>v.index),[0,1]);
 assert.equal(result.issues.filter(v=>v.target==='qty').length,1);
 assert.equal(result.issues.filter(v=>v.target==='pane').length,2);
});

test('level new facade cap closes the strip above the frame and retains explicit saved inset',()=>{
 const e=report.surfaces.filter(w=>w.exterior&&w.planStart).map(w=>facadeEnvelope(report,w.id)).find(a=>a.shape.flat(2).every(p=>p[1]<=a.wall.height+1));
 const d=studioDraft(project,e,'facade');
 assert.equal(d.config.headInsetMm,d.config.boardDepthMm/2);
 const older={...d.config,headInsetMm:100};
 const copy=structuredClone(project);
 copy.plan.facades=[older];
 assert.equal(studioDraft(copy,e,'facade').config.headInsetMm,100);
});
