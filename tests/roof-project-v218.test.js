import test from 'node:test';
import assert from 'node:assert/strict';
import {createDefaultProject,migrateProject} from '../src/react/state/project-model.js';
import {calculateProject} from '../src/react/calculations/estimate-engine.js';
import {calculateProductionCutting} from '../src/react/calculations/production-cutting.js';
import {roofFacet,roofWorld,roofLocal,roofAt,roofHeight,roofEdgeSignature} from '../src/react/calculations/roof-project.js';
import {productionScene} from '../src/react/calculations/production-scene.js';
import {createProjectRelease,releaseFiles,releaseValidation} from '../src/react/calculations/project-release.js';
const near=(a,b,eps=.001)=>assert.ok(Math.abs(a-b)<eps,`${a} != ${b}`);
const fixture=()=>{const p=createDefaultProject();p.plan.house={w:6,h:8};p.plan.rooms=[];p.plan.openings=[];p.plan.platforms=[];p.settings.roof.ridgeHeight=1.2;p.settings.productionCutting.roofDesign.enabled=true;p.settings.productionCutting.counterLathProfile='50×50';p.settings.productionCutting.rafterClearGapMm=590;return p;};
const run=p=>calculateProductionCutting(p,calculateProject(p));
for(const shape of ['gable','hip','tiered'])for(const axis of ['x','y'])test(`${shape}/${axis}: one oriented model supplies true member lengths, cover and 3D`,()=>{
 const p=fixture();Object.assign(p.settings.roof,{shape,ridgeAxis:axis});Object.assign(p.settings.productionCutting.roofSheets,{usefulWidth:1000,grossWidth:1100,stockLength:3000,overlap:150});
 const before=structuredClone(p),cost=calculateProject(p).totals.total,r=run(p),m=r.assembly.roofModel;
 assert.ok(m.faces.length>=2);assert.deepEqual(p,before);assert.equal(calculateProject(p).totals.total,cost);
 assert.ok(r.assembly.rafters.length>0);assert.ok(m.faces.every(f=>f.normal[2]>0&&f.area>=f.projectedArea));
 for(const f of m.faces)for(const v of f.vertices){near(roofHeight(f,v[0],v[1]),v[2]);const local=roofLocal(f,v),world=roofWorld(f,local);world.forEach((x,i)=>near(x,v[i]));}
 for(const x of r.assembly.rafters)assert.equal(x.length,Math.ceil(Math.hypot(...x.worldA.map((a,i)=>x.worldB[i]-a))));
 near(r.roofCover.slopes.reduce((s,f)=>s+f.netArea,0),m.area);assert.ok(r.roofCover.slopes.every(s=>s.geometry[0][0][0].length===2&&s.stockArea>=s.netArea));
 const scene=productionScene(r,p);assert.ok(scene.beams.filter(b=>b.layer==='rafters').every(b=>b.a.every(Number.isFinite)&&b.b.every(Number.isFinite)));
 assert.ok(new Set(r.members.map(m=>m.id)).size===r.members.length);assert.ok(r.members.every(m=>m.displayMark));
});
for(const direction of ['front','back','left','right'])test(`structural flat ${direction}: wall heights and plane slope agree`,()=>{
 const p=fixture();Object.assign(p.settings.roof,{shape:'flat',flatSlopeMode:'structural',flatSlopeDirection:direction,flatSlopePercent:5});const r=run(p),m=r.assembly.roofModel,f=m.faces[0];near(f.slopePercent,5);
 const axis=r.assembly.axis==='x'?1:0,B=r.assembly.bounds,origin=[B.x,B.y],span=axis===0?B.width:B.height;
 const low=roofHeight(f,...origin),end=[...origin];end[axis]+=span;const high=roofHeight(f,...end);near(Math.abs(high-low),span*.05);assert.equal(low>high,['back','right'].includes(direction));
});
test('hip includes four common diagonal edges and shortened actual rafters',()=>{const p=fixture();p.settings.roof.shape='hip';const r=run(p),m=r.assembly.roofModel;assert.equal(m.edges.filter(e=>e.kind==='hip').length,4);assert.equal(m.edges.filter(e=>e.kind==='ridge').length,1);assert.ok(new Set(r.assembly.rafters.map(x=>x.length)).size>2);assert.ok(r.issues.some(i=>i.message.includes('накосного')));});
test('gable true length uses continuous eaves and end cuts survive regeneration',()=>{const p=fixture();p.settings.productionCutting.rafterEndCuts=true;const r=run(p);for(const x of r.assembly.rafters){const member=r.members.find(m=>m.id===x.id);assert.ok(member.endCutOutline?.length===4);assert.ok(member.cutLength>=member.length);}});
test('tapered warm roof has horizontal structure, separate inclined covering and blocks unconfirmed taper',()=>{const p=fixture();Object.assign(p.settings.roof,{shape:'flat',type:'sip',flatSlopeMode:'tapered',flatSlopePercent:3});const r=run(p),s=r.surfaces.find(s=>s.roofPlacement);assert.ok(s);near(s.roofPlacement.normal[2],1);assert.ok(r.assembly.roofModel.faces[0].slopePercent>0);assert.ok(r.roofChecks.some(c=>c.code==='TAPER'&&c.status==='open'));});
test('default end pairs and new parameters survive migration without changing project prices',()=>{const p=createDefaultProject(),c=calculateProject(p),r=run(p);assert.equal(p.settings.productionCutting.roofDesign.enabled,false);assert.equal(r.assembly.rafters.length,34);const next=migrateProject(JSON.parse(JSON.stringify(p)));assert.equal(calculateProject(next).totals.total,c.totals.total);assert.equal(next.settings.productionCutting.roofDesign.enabled,false);});
test('warm facets use master placement, true area and stable technical IDs',()=>{const p=fixture();p.settings.roof.type='sip';const r=run(p);assert.equal(r.assembly.rafters.length,0);const s=r.surfaces.filter(s=>s.roofFaceId);assert.equal(s.length,2);assert.ok(s.every(s=>s.roofPlacement.id===s.id));const scene=productionScene(r,p);assert.ok(scene.panels.filter(p=>p.layer==='roof').length>0);});
test('SIP roof panel orientation changes only the selected facet layout and survives reopening',()=>{
 const p=fixture();p.settings.roof.type='sip';const baseline=run(p),facet=baseline.surfaces.find(s=>s.roofFaceId),cost=calculateProject(p).totals.total,plan=structuredClone(p.plan);
 p.settings.productionCutting.layouts[facet.layoutKey]={direction:'x'};
 const along=run(p),alongParts=along.parts.filter(part=>part.surfaceId===facet.id);
 p.settings.productionCutting.layouts[facet.layoutKey]={direction:'y'};
 const across=run(p),acrossParts=across.parts.filter(part=>part.surfaceId===facet.id);
 assert.notDeepEqual(acrossParts.map(part=>[part.width,part.height]),alongParts.map(part=>[part.width,part.height]));
 assert.deepEqual(across.surfaces.find(surface=>surface.id===facet.id).geometry,along.surfaces.find(surface=>surface.id===facet.id).geometry);
 assert.deepEqual(p.plan,plan);assert.equal(calculateProject(p).totals.total,cost+6*460); // 195×45, one additional blank on the rotated grid
 assert.equal(migrateProject(JSON.parse(JSON.stringify(p))).settings.productionCutting.layouts[facet.layoutKey].direction,'y');
});
test('invalid manual facets reject nonplanar, crossing, vertical and infinite coordinates',()=>{for(const pts of [[[0,0,0],[2000,0,0],[2000,2000,0],[0,2000,100]],[[0,0,0],[2000,2000,0],[0,2000,0],[2000,0,0]],[[0,0,0],[0,0,100],[0,100,100]],[[0,0,0],[Infinity,0,0],[0,100,100]]])assert.throws(()=>roofFacet('Р1','Скат',pts));});
test('manual facet rejects a retraced edge but keeps a forward collinear layout point',()=>{
 const retraced=[[0,0,0],[2000,0,0],[1000,0,0],[2000,2000,0],[0,2000,0]];
 assert.throws(()=>roofFacet('Р1','Скат',retraced),/самопересечение/);
 const valid=[[0,0,0],[1000,0,0],[2000,0,0],[2000,2000,0],[0,2000,0]];
 assert.equal(roofFacet('Р1','Скат',valid).projectedArea,4);
});
test('retraced manual face is excluded from production and blocks roof approval',()=>{
 const p=fixture();p.settings.productionCutting.roofDesign.manualFaces=[{id:'Р1',name:'Скат',vertices:[[0,0,0],[2000,0,0],[1000,0,0],[2000,2000,0],[0,2000,0]]}];
 const r=run(p);
 assert.equal(r.assembly.roofModel.faces.length,0);
 assert.ok(r.assembly.roofModel.issues.some(i=>i.code==='ROOF_FACE'&&i.target==='Р1'));
 assert.ok(r.issues.some(i=>i.code==='ASSEMBLY'&&i.message.includes('самопересечение границы ската')));
 assert.equal(r.approvalStatus,'draft');
});
test('manual geometry diagnoses gaps, overlaps, duplicate marks and missing face geometry',()=>{
 const p=fixture();const face={id:'Р1',name:'Малый скат',vertices:[[0,0,3000],[1000,0,3000],[1000,1000,3100],[0,1000,3100]],warm:false};p.settings.productionCutting.roofDesign.manualFaces=[face,{...face,id:'Р2'},{...face}];const r=run(p);assert.ok(r.issues.some(i=>i.message.includes('не закрывает')));assert.ok(r.issues.some(i=>i.message.includes('перекрываются')));assert.ok(r.issues.some(i=>i.message.includes('повторная марка')));
});
test('edge profiles create one exact 3D member, without duplicate legacy ridge boards',()=>{const p=fixture(),r0=run(p),edge=r0.assembly.roofModel.edges.find(e=>e.kind==='ridge');p.settings.productionCutting.roofDesign.edgeProfiles[edge.id]='50×150';const r=run(p);const x=r.assembly.roofTimbers.find(m=>m.id===`КР-${edge.id}`);assert.ok(x);assert.equal(x.length,Math.ceil(edge.length));assert.ok(!r.members.some(m=>m.id==='КР-КН1'));});
test('truss choice never silently creates ordinary rafters',()=>{const p=fixture();p.settings.roof.structureMode='manual';p.settings.roof.rafterSystem='truss';const r=run(p);assert.equal(r.assembly.rafters.length,0);assert.ok(r.issues.some(i=>i.message.includes('Фермы')));});
test('saved face nodes and site survive reopen; misplaced features are blocking',()=>{const p=fixture(),d=p.settings.productionCutting.roofDesign;d.site='Тестовый участок';d.faceOverrides={'КР-С1':{nodeRef:'УК1'}};d.features=[{id:'ВП1',type:'drain',faceId:'КР-С1',x:99999,y:99999,nodeRef:'УВ1'}];const q=migrateProject(JSON.parse(JSON.stringify(p))),r=run(q);assert.equal(q.settings.productionCutting.roofDesign.site,d.site);assert.equal(r.assembly.roofModel.faces[0].nodeRef,'УК1');assert.ok(r.roofChecks.some(c=>c.code==='FEATURE:ВП1'&&c.status==='open'));assert.ok(r.members.filter(m=>m.faceId==='КР-С1').every(m=>m.nodeRef==='УК1'));});
test('release remains blocked by missing roof passports and exports one immutable roof snapshot',async()=>{const p=fixture(),release=await createProjectRelease(p);assert.equal(releaseValidation(p,release.calculation,release.report).canRelease,false);assert.ok(release.validation.blocks.some(b=>b.code==='ROOF_CHECK:STRUCTURE'));const files=releaseFiles(release),roof=JSON.parse(files['roof.json']);assert.equal(roof.revision,release.report.revision);assert.deepEqual(roof.model,release.report.assembly.roofModel);assert.ok(files['roof.csv'].includes('Скат'));p.settings.roof.ridgeHeight=8;assert.notEqual(roof.model.faces[0].vertices[2][2],run(p).assembly.roofModel.faces[0].vertices[2][2]);});
test('roofAt includes exact boundary points for automatic support heights',()=>{const f=roofFacet('Р1','Скат',[[0,0,3000],[1000,0,3000],[1000,1000,3100],[0,1000,3100]]);assert.equal(roofAt({faces:[f]},1000,1000).length,1);});
test('opposite gable rafter rows align at the ridge rather than using mirrored remainder cells',()=>{const r=run(fixture()),a=r.assembly.rafters.filter(x=>x.faceId==='КР-С1').map(x=>x.a[0]),b=r.assembly.rafters.filter(x=>x.faceId==='КР-С2').map(x=>x.a[0]);assert.equal(a.length,b.length);a.forEach((x,i)=>near(x,b[i]));});
test('a saved roof datum moves the same true rafters and SIP planes, leaving walls unchanged and marking junction review',()=>{const p=fixture(),r0=run(p);p.settings.productionCutting.roofDesign.baseZ=r0.assembly.roofModel.roofBase+500;const r=run(p),s0=productionScene(r0,p),s=productionScene(r,p);near(s.beams.find(b=>b.layer==='rafters').a[2]-s0.beams.find(b=>b.layer==='rafters').a[2],500);assert.ok(r.issues.some(i=>i.message.includes('не изменяют автоматически наружные стены')));});
test('changed edge geometry cannot silently reuse an approved edge section',()=>{const p=fixture(),e=run(p).assembly.roofModel.edges.find(e=>e.kind==='ridge'),d=p.settings.productionCutting.roofDesign;d.edgeProfiles[e.id]='50×150';d.edgeGeometry[e.id]=roofEdgeSignature(e);p.settings.roof.ridgeHeight+=.5;const r=run(p);assert.ok(r.issues.some(i=>i.message.includes('геометрия ребра изменилась')));assert.ok(!r.members.some(m=>m.id===`КР-${e.id}`));});
