import test from 'node:test';import assert from 'node:assert/strict';
import {createDefaultProject} from '../src/react/state/project-model.js';
import {calculateProject} from '../src/react/calculations/estimate-engine.js';
import {calculateProductionCutting} from '../src/react/calculations/production-cutting.js';
import {productionView} from '../src/react/calculations/production-views.js';
import {surfaceDrawingMembers} from '../src/react/calculations/drawing-dimensions.js';
import {compactMarks,trimDocumentContents,usefulAssemblyPage} from '../src/react/export/sheet-layout.js';
test('isolated construction and highlighted location retain source identities and do not change fabrication or estimate',()=>{
 const p=createDefaultProject(),estimate=calculateProject(p),r=calculateProductionCutting(p,estimate),s=r.surfaces.find(s=>s.planStart),before=JSON.stringify({p,estimate,r});assert.ok(s);
 const ids=new Set([...r.parts,...r.members].filter(m=>m.surfaceId===s.id).map(m=>m.id));
 const local=productionView(r,p,{surfaceIds:[s.id]});assert.ok(local.worldFaces.length);assert.ok(local.worldFaces.every(f=>ids.has(f.id)));
 const context=productionView(r,p,{floor:s.floor||1,highlightSurfaceIds:[s.id],context:true});assert.ok(context.worldFaces.some(f=>f.highlight));assert.ok(context.worldFaces.some(f=>f.context));assert.ok(context.worldFaces.every(f=>f.highlight===ids.has(f.id)));assert.equal(JSON.stringify({p,estimate,r}),before);
});
test('roof member drawing uses facet axes while leaving world placement and stock unchanged',()=>{
 const surface={roofPlacement:{origin:[1000,2000,3000],u:[0,1,0],v:[-.8,0,.6]}},member={id:'L-1',worldA:[1000,2500,3000],worldB:[200,2500,3600],a:[1000,2500],b:[200,2500],length:1000,profile:'25×100'},before=JSON.stringify(member);
 const [drawing]=surfaceDrawingMembers(surface,[member]);assert.deepEqual(drawing.a,[500,0]);assert.deepEqual(drawing.b,[500,1000]);assert.equal(drawing.length,1000);assert.equal(drawing.profile,member.profile);assert.equal(JSON.stringify(member),before);assert.equal(surfaceDrawingMembers({},[member])[0],member);
});
test('selected document contents count only emitted sheets and optional appendices remain available',()=>{
 const contents=Array.from({length:4},(_,i)=>({title:'Ведомость листов · '+i})),selected=[{title:'Общий вид'},{title:'Перегородка Э1-ПГ1'}];assert.equal(trimDocumentContents([...contents,...selected]).length,3);assert.equal(trimDocumentContents(selected).length,2);
 assert.equal(usefulAssemblyPage({title:'Перегородка Э1-ПГ1'}),true);assert.equal(usefulAssemblyPage({title:'Замечания перед выпуском'}),true);assert.equal(usefulAssemblyPage({title:'Каталог одинаковых панелей'}),false);assert.equal(compactMarks(['Б-3','Б-1','Б-2','Б-5','Узел А']),'Узел А, Б-1–Б-3, Б-5');
});
