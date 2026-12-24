import {calculateAssemblyPlan} from '../calculations/production-assembly.js';
import {normalizeProductionCutting} from '../state/production-cutting.js';
import {roofPlanLines} from './roof-lines.js';
import {junctions} from './partition-workspace.js';

const xy=([x,y])=>({x:x/1000,y:y/1000});
const axis=({id,a,b})=>({name:id,x1:a[0]/1000,y1:a[1]/1000,x2:b[0]/1000,y2:b[1]/1000});
const nonzero=w=>Math.hypot(w.x2-w.x1,w.y2-w.y1)>.001;

// Use the assembly's physical axes, not a second approximation from the house bounds.
export function partitionOverlays(project,calculation){
  const assembly=calculateAssemblyPlan(project,calculation,normalizeProductionCutting(project.settings.productionCutting));
  const {roofTimbers,rafters,supports,roofModel}=assembly;
  const roof=project.services.roof,foundation=project.services.foundation;
  const purlins=roof?[
    ...roofTimbers.filter(t=>/прогон/i.test(t.name)).map(axis),
    ...supports.filter(t=>!t.facadeId&&!t.autoWindowHeader&&(t.type==='purlin'||t.type==='beam'&&t.editorLayer!=='frame'))
      .map(t=>axis({id:t.displayMark||t.name,a:[t.x1,t.y1],b:[t.x2,t.y2]})),
    ...roofPlanLines(project,calculation).map(({name,a,b})=>({name,x1:a.x,y1:a.y,x2:b.x,y2:b.y}))
  ].filter(nonzero):[];
  return {
    roof:roof?(roofModel?.faces||[]).map(f=>f.vertices.map(xy)):[],
    rafters:roof?[...rafters,...roofTimbers.filter(t=>/стропил/i.test(t.name))].map(axis).filter(nonzero):[],
    posts:supports.filter(m=>m.type==='post').map(m=>({x:m.x1/1000,y:m.y1/1000})),
    purlins,nodes:junctions(purlins),
    base:foundation?assembly.binding.map(axis).filter(nonzero):[],
    piles:foundation?assembly.piles.map(xy):[]
  };
}
