import test from 'node:test';
import assert from 'node:assert/strict';
import {createDefaultProject,migrateProject} from '../src/react/state/project-model.js';
import {calculateProject} from '../src/react/calculations/estimate-engine.js';
import {calculateProductionCutting} from '../src/react/calculations/production-cutting.js';
import {shapeAreaM2} from '../src/react/calculations/partition-layers.js';
import {fullDepthLayers} from '../src/react/calculations/insulation-cutting.js';
import {rebuildWallRooms} from '../src/react/planner/wall-layout.js';
import {productionScene} from '../src/react/calculations/production-scene.js';

function fixture(){
  const p=createDefaultProject();
  const wall={id:'w',x1:.174,x2:5.826,y1:2,y2:2,partitionType:'frame',frameProfile:'45x145'};
  Object.assign(p.plan,{house:{w:6,h:4,contourDefined:true},wallHeight:2.5,wallThickness:.174,partitionThickness:.145,
    rooms:[],walls:[wall],wallGaps:[],platforms:[],layoutMode:'walls',openings:[
      {id:'d',type:'door',orientation:'h',outer:false,x:2,y:2,width:.8,height:2.1,sill:0,wallRef:'wall:w'}]});
  let i=0;
  rebuildWallRooms(p.plan,()=>String(++i));
  p.services.internalFinish=true;
  p.services.partitions=true;
  return p;
}

test('Frame depth controls installed material and nominal board thickness',()=>{
  for(const [depth,installed,stock] of [[95,[95],[100]],[100,[100],[100]],[145,[100,45],[100,50]],
    [150,[100,50],[100,50]],[195,[100,95],[100,100]],[200,[100,100],[100,100]]]){
    const layers=fullDepthLayers(depth);
    assert.deepEqual(layers.map(v=>v.mm),installed);
    assert.deepEqual(layers.map(v=>v.stockMm),stock);
  }
});

test('A door and frame are empty, full cavities are in 3D, nested stock and labour are charged once',()=>{
  const p=fixture(),c=calculateProject(p),r=calculateProductionCutting(p,c);
  const {panels,insulation}=r.visualEstimate.internal.layers;
  assert.equal(panels.length,1);
  const [panel]=panels;
  assert.equal(panel.depth,145);
  assert.deepEqual(panel.core.map(l=>[l.mm,l.offset]),[[100,-22.5],[45,50]]);
  const area=shapeAreaM2(panel.core[0].shape);
  assert.ok(area>0&&area<5.652*2.5-.8*2.1);
  assert.equal(c.lines.filter(l=>l.source==='partition-layer'&&l.catalogId==='LAB-127').length,2);
  assert.equal(insulation.length,2);
  for(const b of insulation){
    assert.equal(b.width,600);assert.equal(b.height,1000);
    assert.equal(b.ordered,Math.max(b.sheets.length,Math.ceil(area*1.1/.6)));
    const volume=c.lines.filter(l=>l.section==='sip'&&l.catalogId===b.catalogId).reduce((s,l)=>s+l.qty,0);
    assert.ok(Math.abs(volume-b.ordered*.6*b.stockMm/1000)<1e-6);
    const pieces=b.sheets.flatMap(s=>s.cuts.map(t=>t.poly));
    assert.ok(Math.abs(area-shapeAreaM2(pieces))<1e-7);
    for(const sheet of b.sheets){
      const used=[];
      for(const q of sheet.cuts){
        const x2=q.x+(q.turn?q.h:q.w),y2=q.y+(q.turn?q.w:q.h);
        assert.ok(x2<=b.width&&y2<=b.height&&q.x>=0&&q.y>=0);
        assert.ok(used.every(o=>q.x>=o.x2||q.y>=o.y2||x2<=o.x||y2<=o.y));
        used.push({...q,x2,y2});
      }
    }
  }
  const view=productionScene(r,p,{includeFinishes:true});
  assert.ok(view.panels.filter(s=>s.layer==='partitionFill').length>=2);
  assert.deepEqual(calculateProject(migrateProject(JSON.parse(JSON.stringify(p)))).totals,c.totals);
});

test('Switching finishes, board profiles, stock dimensions and manual layers is reversible',()=>{
  const p=fixture(),w=p.plan.walls[0];
  w.fill=[{id:'MAT-100',mm:50}];
  const layers=()=>calculateProject(p).internal.layers;
  assert.equal(layers().panels[0].core.length,2);
  w.frameProfile='45x95';
  p.settings.internal.insulationBoardLength=1200;
  const a=layers();
  assert.deepEqual(a.panels[0].core.map(l=>l.mm),[95]);
  assert.equal(a.insulation[0].height,1200);
  w.fillMode='manual';
  assert.deepEqual(layers().panels[0].core.map(l=>l.mm),[50]);
  assert.equal(layers().insulation.length,0);
  w.fillMode='auto';
  p.services.internalFinish=false;
  assert.deepEqual(layers().panels[0].core.map(l=>l.mm),[50]);
  delete w.fill;
  assert.equal(layers().panels.length,0);
  p.services.internalFinish=true;
  w.partitionType='sip';w.sipThickness=174;
  assert.equal(layers().insulation.length,0);
  w.partitionType='frame';p.services.partitions=false;
  assert.equal(layers().panels.length,0);
});
