import {activeMaterialRows} from './finish-scene.js';
import {productionScene} from './production-scene.js';

export function resolvePlan3DSelection(report,project,id){
 if(!id)return null;
 const panel=report.parts.find(p=>p.id===id),member=report.members.find(m=>m.id===id||m.displayMark===id),surface=report.surfaces.find(s=>s.id===(panel?.surfaceId||member?.surfaceId||id));
 const platform=(report.assembly.platforms||[]).find(p=>id.startsWith(`platform:${p.id}:`)||id.startsWith(`railing:${p.id}:`));
 const support=report.assembly.supports.find(s=>s.id===id||s.mark===id);
 const binding=report.assembly.binding.find(m=>id===m.id||id.startsWith(m.id+':'));
 const item=member||panel||support||binding;
 // Some visual objects (deck, glass, foundation) are adapters of saved data.
 const scene=productionScene(report,project,{includeFinishes:id.startsWith('finish:'),pileView:'working'}),visual=[...scene.beams,...scene.panels,...scene.foundation].find(m=>m.id===id);
 const profile=item?.profile||visual?.profile||'',dims=profile.split(/[×xх]/).map(Number);
 const a=item?.worldA||item?.a||visual?.a||visual?.axis,b=item?.worldB||item?.b||visual?.b;
 const coords=visual?.shape?.flat()||[],shapeWidth=coords.length?Math.max(...coords.map(p=>p[0]))-Math.min(...coords.map(p=>p[0])):0,shapeHeight=coords.length?Math.max(...coords.map(p=>p[1]))-Math.min(...coords.map(p=>p[1])):0;
 if(visual?.layer==='windows'&&id.startsWith('window:')){
  const opening=[project.plan,...(project.upperFloors||[])].flatMap(plan=>plan.openings||[])
   .filter(o=>o.type==='window'&&(id==='window:'+o.id||id.startsWith('window:'+o.id+':')))
   .sort((a,b)=>b.id.length-a.id.length)[0];
  if(opening)return {id,name:'Окно',opening,width:Math.round(opening.width*1000),height:Math.round(opening.height*1000)};
 }
 if(visual?.layer==='parapet'){
  return {id,name:'СИП-парапет',length:shapeWidth,height:shapeHeight,thickness:visual.thickness,
   material:visual.family==='csp-pps'?'ЦСП':'ОСБ',floor:project.meta.floors};
 }
 if(visual?.portal){
  return {id,name:visual.visualName,mark:visual.displayMark,description:visual.visualNote,material:'Доска · усиление прохода Б',
   length:visual.length,width:dims[0],height:dims[1],profile,a,b,member,floor:1,surfaceName:visual.visualName};
 }
 if(visual?.visualFinish){
  const rows=activeMaterialRows(report).filter(l=>visual.estimateIds?.includes(l.id));
  const length=visual.length||0;
  return {id,name:visual.visualName||rows[0]?.name||'Отделка',length,
    description:visual.visualNote,material:rows.map(l=>l.name).join(', '),
    purchase:rows.map(l=>l.qty.toLocaleString('ru-RU')+' '+l.unit).join(', '),
    width:length?0:visual.openingWidth||shapeWidth,height:length?0:visual.openingHeight||shapeHeight};
 }
 const length=item?.length||(visual?.layer==='foundation'?visual.length||visual.thickness:0)||(a&&b?Math.hypot(...a.map((n,k)=>b[k]-n)):0);
 const width=panel?.width||surface?.width||shapeWidth||(dims[0]||0)*(binding?.layers||1),height=panel?.height||surface?.height||shapeHeight||dims[1]||0,thickness=panel?.thickness||surface?.thickness||visual?.thickness||0;
 const name=platform&&(id.endsWith(':deck')||id.includes(':frame:')||id.includes(':post:'))?id.endsWith(':deck')?(platform.kind==='balcony'?'Настил балкона':'Настил террасы'):item?.name||item?.material||visual?.name||'Каркас террасы':item?.name||item?.material||surface?.name||visual?.name||({binding:'Обвязка',foundation:'Опора фундамента',windows:'Окно'}[visual?.layer])||'Элемент 3D';
 return {id,name,mark:item?.displayMark||item?.mark||'',profile,length,width,height,thickness,a,b,material:panel?.family||item?.material||'',surfaceName:surface?.name||platform?.name||item?.surface||'',member,platformId:platform?.parentPlatformId||platform?.id,floor:platform?.kind==='balcony'?2:surface?.floor||1,bundleLayers:binding?.layers||0,referenceOnly:visual?.referenceOnly||item?.referenceOnly||false};
}
