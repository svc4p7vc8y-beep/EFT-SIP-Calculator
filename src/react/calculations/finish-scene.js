import {facadeCladdingShape} from './facade-area.js';
import {openingPolygon} from '../../calculations/opening-shape.js';
import {insetWindowRing} from './window-frame-geometry.js';
import {exteriorDetails} from './exterior-details.js';
import {gableDisplayDepth,roofCoverCenterOffset} from './roof-display-clearance.js';
import {EXTERIOR_TYPES} from './exterior-model.js';
import {battenDepth,liningDepth} from './partition-layers.js';
import {roomPoints} from '../planner/geometry.js';
import {interiorDoorPanels} from './interior-doors.js';
import clipping from 'polygon-clipping';

export const FINISH_LAYERS={partitionFill:'Перегородки · заполнение',partitionRails:'Перегородки · обрешётка',partitionFilm:'Перегородки · плёнки',facadeFinish:'Отделка · фасад',facadeInsulation:'Утеплитель · фасад',windBarrier:'Плёнка · ветрозащита фасада',interiorFinish:'Отделка · внутренние стены',floorFinish:'Отделка · пол',ceilingFinish:'Отделка · потолок',vaporBarrier:'Плёнка · пароизоляция',roofMembrane:'Плёнка · гидроветрозащита кровли',roofCover:'Покрытие скатов',soffit:'Подшивка свесов',plinthFinish:'Отделка · цоколь'};
export const MATERIAL_LABELS={osb:'ОСБ-3 · обшивка каркасного фронтона 12 мм',st15:'ST-15 · широкая панель, узкие рёбра',c21:'Профлист С-21',siding:'Виниловый сайдинг',wood:'Строганая доска / имитация бруса',brick:'Фасадные панели под кирпич',bitumen:'Битумная фасадная плитка',shingle:'Гибкая черепица',metalTile:'Металлочерепица',wind:'Ветрозащитная мембрана',vapor:'Пароизоляция',mineral:'Минеральная вата',tile:'Керамогранит / плитка',laminate:'Ламинат',drywall:'Листовая облицовка',paint:'Окрашенная поверхность',waterproof:'Рулонная гидроизоляция',csp:'ЦСП',sectional:'Секционные тёплые ворота',roller:'Роллетные ворота'};
export const roofTexture=cover=>({'profile-st15':'st15','metal-tile':'metalTile',soft:'shingle',slate:'slate'}[cover]||'c21');
export function activeMaterialRows(report){return (report.visualEstimate?.lines||[]).filter(l=>l.kind!=='labor'&&Number(l.qty)>0&&l.include!==false&&l.excluded!==true);}
export function visualScope(item,report){
 const rows=activeMaterialRows(report),ids=new Set(item.estimateIds||[]),matches=rows.filter(l=>ids.has(l.id));
 return {status:matches.length?'included':item.visualOnly?'reference':'unlinked',rows:matches};
}
const rectangle=(a,b,c,d)=>[[[a,b],[c,b],[c,d],[a,d]]];
const move=(p,d)=>({...p,origin:p.origin.map((v,i)=>v+p.normal[i]*d)});
const intersect=(a,b)=>a?.length&&b?.length?clipping.intersection(a,b):[];
// Presentation only. Surfaces and holes come from the production model; no stock or prices are generated.
export function finishScene(report,project,placements,{beams=[],links=[],includeGableSamples=false}={}){
 const result=[],rows=activeMaterialRows(report),find=predicate=>rows.filter(predicate).map(l=>l.id),ext=report.visualEstimate?.exterior;
 const add=(id,layer,shape,placement,thickness,materialKey,estimateIds,note='')=>{
  if(!estimateIds.length)return;
  for(const [i,part] of shape.entries())if(part[0]?.length>=3)result.push({id:`finish:${id}:${i}`,layer,shape:part,placement,thickness,materialKey,estimateIds,visualName:MATERIAL_LABELS[materialKey],visualNote:note,visualFinish:true,referenceOnly:true});
 };
 const samples=[];
 const sheathing=find(l=>l.id==='roof:roof-osb');
 const gableWalls=new Map(links.filter(l=>l.wall?.exterior).map(l=>[l.gable.id,l.wall]));
 for(const s of report.surfaces){
  const p=placements.get(s.id);if(!p||s.retained)continue;
  const parent=gableWalls.get(s.id),gable=p.layer==='gables'&&(parent||s.gableAnchor?.exterior);
  const outer=gable?gableDisplayDepth(s,p,beams):Number(s.thickness)/2;
  const panorama=s.managedFacade||s.openings?.some(o=>o.facadeId);
  const skin=facadeCladdingShape(s);
  if(includeGableSamples&&panorama&&s.exterior&&p.layer==='walls'){
   for(const [i,shape] of skin.entries())samples.push({id:'sample:'+s.id+':'+i,layer:'walls',
     shape,placement:move(p,outer+2),thickness:2,sampleOnly:true,referenceOnly:true});
  }
  if(gable){
   // The cold frame's OSB is a roof item, independent of decorative cladding.
   // Use the same cut polygons as the gable, including all glazing voids.
   if(s.frameOnly){
    add('sheathing:'+s.id,'gables',s.geometry,move(p,outer-6),12,'osb',sheathing,
      'Обшивка каркасного фронтона · ОСБ-3 12 мм');
   }
   if(includeGableSamples){
    for(const [i,shape] of skin.entries())if(shape[0]?.length>=3){
     samples.push({id:'sample:'+s.id+':'+i,layer:'gables',shape,placement:move(p,outer+2),
       thickness:2,sampleOnly:true,referenceOnly:true});
    }
   }
  }
  if(ext && (s.exterior&&p.layer==='walls'||gable)){
   // Inherit only the parent wall's base material. Finite painted regions
   // do not extend above the wall. Keep the actual gable cuts and glazing.
   if(gable && (!project.services.externalFinish || ext.gableFinish==='none'))continue;
   if(gable&&ext.gableFinish==='roof'){
    const face=move(p,outer+6);
    add(s.id+':roof-end','roofCover',s.geometry,face,8,roofTexture(project.settings.roof.covering),
      find(l=>l.id==='roof:cover'),'Облицовка фронтона в составе кровли');
    continue;
   }
   const inherited=gable && ext.layout && ext.settings.wallFinishes?.[parent?.id]?.material;
   if(gable&&ext.layout&&(!inherited||inherited==='none'))continue;
   const note=gable?'Облицовка фронтона по контуру раскроя, за вычетом проёмов.':'';
   const assigned=ext.layout?.walls.find(w=>w.id===s.id),assignedPieces=assigned?.pieces.filter(piece=>piece.material!=='none')||[];
   const alongOffset=assigned?assigned.planStart.reduce((sum,v,i)=>sum+(v-s.planStart[i])*p.u[i],0):0,facadePlacement=assigned?{...p,origin:p.origin.map((v,i)=>v+p.u[i]*alongOffset)}:p;
   const surface=ext.layout&&!gable?(assignedPieces.length?clipping.union(...assignedPieces.map(piece=>piece.geometry)):[]):skin,half=Number(s.thickness)/2,insulation=ext.settings.insulationEnabled?50:0,vent=ext.settings.counterEnabled?25:0;
   const claddingDepth=Math.max(outer,half+insulation+vent)+6;
   add(`${s.id}:insulation`,'facadeInsulation',surface,move(facadePlacement,half+25),50,'mineral',find(l=>l.id==='external:insulation'));
   add(`${s.id}:wind`,'windBarrier',surface,move(facadePlacement,half+insulation+2),1,'wind',find(l=>l.id==='external:wind'));
   if(inherited){
    const key={'metal-st15':'st15',metal:'c21'}[inherited]||inherited;
    add(`${s.id}:${inherited}`,'facadeFinish',surface,move(p,claddingDepth),12,key,find(l=>l.id===`external:${inherited}`),note);
   }else if(ext.layout){
    for(const piece of assignedPieces){const key={'metal-st15':'st15',metal:'c21'}[piece.material]||piece.material;
     add(`${s.id}:zone:${piece.id}`,'facadeFinish',piece.geometry,move(facadePlacement,half+insulation+vent+6),12,key,find(l=>l.id===`external:${piece.material}`),`${assigned.name} · ${piece.name} · ${piece.areaM2.toFixed(3)} м²`);}
   }else{
    const entries=EXTERIOR_TYPES.filter(t=>Number(ext.areas?.[t.value])>0),total=entries.reduce((sum,t)=>sum+ext.areas[t.value],0);
    const xs=surface.flatMap(poly=>poly[0].map(pt=>pt[0])),lo=Math.min(...xs),hi=Math.max(...xs);let cursor=lo;
    for(const type of entries){const end=cursor+(hi-lo)*ext.areas[type.value]/total,shape=intersect(surface,rectangle(cursor,-1e6,end,1e6)),key={'metal-st15':'st15',metal:'c21'}[type.value]||type.value;
     add(`${s.id}:${type.value}`,'facadeFinish',shape,move(facadePlacement,claddingDepth),12,key,find(l=>l.id===`external:${type.value}`),note||(entries.length>1?'Распределение по долям условное: зоны материалов в проекте не заданы.':''));cursor=end;}
   }
  }
 }
 const rooms=report.visualEstimate?.internal?.rooms||[],plans=[project.plan,...(project.upperFloors||[])];
 const custom=new Map();
 for(const panel of report.visualEstimate?.internal?.layers?.panels||[]){
   const s=report.surfaces.find(s=>s.id===panel.id),p=placements.get(panel.id);
   if(!s||!p)continue;
   for(const core of panel.core)add(panel.id+core.suffix,'partitionFill',core.shape,move(p,core.offset),core.mm,'mineral',find(l=>l.id==='sip:'+panel.key+'-'+core.suffix));
   for(const f of panel.faces){
     const sign=f.sign*Math.sign(-p.u[1]*p.normal[0]+p.u[0]*p.normal[1]);
     custom.set(panel.id+'/'+sign,true);
     const links=suffix=>find(l=>l.id==='internal:'+f.prefix+'-'+suffix);
     const depth=panel.depth/2,t=battenDepth(f),cross=f.direction==='cross'&&f.batten!=='metal';
     add(f.prefix+'film','partitionFilm',s.geometry,move(p,sign*(depth+.5)),1,f.film==='wind'?'wind':'vapor',links('film'),f.group);
     add(f.prefix+'extra','partitionFill',s.geometry,move(p,sign*(depth+t/2)),t,'mineral',links('extra'),f.group);
     const ids=find(l=>l.id==='internal:wall-stock-'+(f.batten==='25x50'?'MAT-213':'MAT-102'));
     f.rails.forEach((r,i)=>add(f.prefix+'rail'+i,'partitionRails',intersect(s.geometry,r.shape),move(p,sign*(depth+t/2+(cross&&!r.vertical?t:0))),t,'wood',ids,f.group));
     const lining=liningDepth(f);
     if(lining){
       const mat={paint:'paint',tile:'tile',timber:'wood'}[f.finish]||'drywall';
       add(f.prefix+'lining','interiorFinish',s.geometry,move(p,sign*(depth+t*(cross?2:1)+lining/2)),lining,mat,find(l=>l.id.startsWith('internal:'+panel.floor+'-'+f.prefix+'-')),f.group);
     }
   }
 }
 for(const room of rooms){
  const setting=room.settings,plan=plans[room.floor-1],source=plan?.rooms?.find(r=>r.id===room.id);
  if(!source||setting.enabled===false||setting.sauna?.enabled)continue;
  const ring=roomPoints(source).map(pt=>[pt.x*1000,pt.y*1000]);if(ring.some(pt=>!pt.every(Number.isFinite)))continue;
  const prefix=`internal:${room.floor}-${room.id}-`,links=suffix=>find(l=>l.id===prefix+suffix);
  for(const s of report.surfaces.filter(s=>s.floor===room.floor)){
   const p=placements.get(s.id);if(!p)continue;
   if(['floor','interfloor','ceiling'].includes(p.layer)){
    const ceiling=p.layer==='ceiling',shape=intersect(s.geometry,[ring]),half=Number(s.thickness)/2,sign=ceiling?-1:1;
    if(ceiling)add(`${s.id}:${room.id}:vapor`,'vaporBarrier',shape,move(p,sign*(half+3)),1,'vapor',links('ceiling-vapor'));
    const key=ceiling?(setting.ceilingFinish==='timber'?'wood':'paint'):setting.floorFinish;
    const suffix=ceiling?(setting.ceilingFinish==='timber'?'ceiling-timber':'stretch'):key;
    add(`${s.id}:${room.id}:finish`,ceiling?'ceilingFinish':'floorFinish',shape,move(p,sign*(half+8)),8,key,links(suffix));
   }else if(['walls','partitions'].includes(p.layer)){
    // Project the room edge to this wall. Clip against the existing net wall including openings.
    for(let j=0;j<ring.length;j++){
     const a=ring[j],b=ring[(j+1)%ring.length],dx=b[0]-a[0],dy=b[1]-a[1],length=Math.hypot(dx,dy);
     if(!length||Math.abs((dx*p.u[1]-dy*p.u[0])/length)>.01)continue;
     const dist=pt=>(pt[0]-p.origin[0])*p.normal[0]+(pt[1]-p.origin[1])*p.normal[1];
     if(Math.max(Math.abs(dist(a)),Math.abs(dist(b)))>Number(s.thickness)+180)continue;
     const x=pt=>(pt[0]-p.origin[0])*p.u[0]+(pt[1]-p.origin[1])*p.u[1],xs=[x(a),x(b)],shape=intersect(s.geometry,rectangle(Math.min(...xs),-1e5,Math.max(...xs),1e5));
     const centroid=ring.reduce((acc,pt)=>[acc[0]+pt[0]/ring.length,acc[1]+pt[1]/ring.length],[0,0]),sign=dist(centroid)>=0?1:-1,half=Number(s.thickness)/2;
     if(custom.has(s.id+'/'+sign))continue;
     add(`${s.id}:${room.id}:${j}:vapor`,'vaporBarrier',shape,move(p,sign*(half+3)),1,'vapor',links('wall-vapor'));
     const timber=setting.wallsFinish==='timber',key=timber?'wood':setting.wallFinal==='tile'?'tile':setting.wallFinal==='paint'?'paint':'drywall';
     const suffix=timber?'wall-timber':setting.wallFinal==='tile'?'wall-tile':'drywall';
     add(`${s.id}:${room.id}:${j}:wall`,'interiorFinish',shape,move(p,sign*(half+10)),12,key,links(suffix));
    }
   }
  }
 }
 const roof=project.settings.roof||{},mainFaces=(report.assembly.roofCoverModel||report.assembly.roofModel)?.faces||[];
 const platforms=project.services.terrace!==false&&report.settings.showPlatforms!==false?report.assembly.platforms||[]:[];
 const platformFaces=platforms.flatMap(platform=>(platform.faces||[]).map(face=>({...face,estimatePrefix:`roof:platform-${String(platform.id).replace(/[^a-zа-я0-9-]/gi,'-')}-`})));
 const faces=[...mainFaces.filter(f=>f.group==='main'),...platformFaces];
 const depth=(items,index)=>Number(String(items?.[0]?.profile||'').split(/[×xх]/)[index])||0;
 // Use one vertical datum for sloping soffits and the gable profiles below
 // them. Offsetting each face along its normal would open the valley joints.
 const main=mainFaces.filter(f=>f.group==='main');
 const undersideDrop=Math.max(0,...main.map(face=>{
  const half=face.warm?Number(face.thickness||0)/2:depth(report.assembly.rafters,1)/2;
  return (half+8)/Math.max(.01,Math.abs(face.normal[2]));
 }));
 if(report.assembly.roofShape!=='flat')for(const face of faces){
  if(face.group!=='main'&&!project.services.terrace)continue;
  const main=!face.estimatePrefix,groupRows=rows.filter(l=>l.section==='roof'&&(main?!/terrace|platform/.test(l.id):l.id.startsWith(face.estimatePrefix))),coverRows=groupRows.filter(l=>/cover$/.test(l.id));
  const frameTop=face.warm?Number(face.thickness)/2:depth(report.assembly.rafters,1)/2;
  const p={origin:face.origin,u:face.u,v:face.v,normal:face.normal},top=frameTop+depth(report.assembly.counterLaths,1)+depth(report.assembly.laths,0);
  add(`${face.id}:membrane`,'roofMembrane',[[face.polygon]],move(p,frameTop+2),1,'wind',groupRows.filter(l=>/membrane$/.test(l.id)).map(l=>l.id));
  add(`${face.id}:cover`,'roofCover',[[face.polygon]],move(p,roofCoverCenterOffset(face,beams,top,4)),4,roofTexture(roof.covering),coverRows.map(l=>l.id));
  add(`${face.id}:vapor`,'vaporBarrier',[[face.polygon]],move(p,-frameTop-2),1,'vapor',groupRows.filter(l=>/open-rafter-vapor$/.test(l.id)).map(l=>l.id));
 }
 if(ext){
  const settings=ext.settings,layout=ext.auto?.soffitLayout;
  const ids=find(l=>/^external:soffit(?:-wood)?$/.test(l.id));
  if(layout && main.length && ids.length){
   const key={wood:'wood',metal:'c21','metal-st15':'st15'}[settings.soffitType]||'siding';
   const offset=undersideDrop;
   const z=Math.min(...main.flatMap(f=>f.polygon.map(([x,y])=>f.origin[2]+f.u[2]*x+f.v[2]*y)))-offset;
   add('level:soffit','soffit',layout.level,{origin:[0,0,z],u:[1,0,0],v:[0,1,0],normal:[0,0,1]},12,key,ids,
    'Горизонтальная подшивка карнизов'+(settings.soffitTerraces!==false&&layout.terraces?' и террас под общей крышей.':'.'));
   for(const [i,rake] of layout.rakes.entries()){
    const f=main.find(face=>face.id===rake.faceId);
    if(!f)continue;
    const {origin:[x,y,height],u,v,normal}=f;
    add(f.id+':'+i+':soffit','soffit',rake.shape,{origin:[x,y,height-offset],u,v,normal},12,key,ids,layout.sloped?'Подшивка общей кровли по стропилам.':'Торцевая подшивка по уклону ската.');
   }
  }
  for(const wall of report.surfaces.filter(s=>s.exterior&&!s.retained&&s.floor===1&&s.planStart)){
   const p=placements.get(wall.id);if(!p||p.layer!=='walls')continue;
   const height=Math.max(0,Number(settings.plinthHeight)||0)*1000;
   add(`${wall.id}:plinth`,'plinthFinish',[rectangle(0,-height,wall.width,-10)],move(p,Number(wall.thickness)/2+25),12,settings.plinthMaterial==='brick'?'brick':settings.plinthMaterial==='metal-st15'?'st15':'c21',find(l=>l.id==='external:plinth-cover'));
  }
 }
 const details=exteriorDetails(report,result,rows,gableWalls,placements,undersideDrop);
 const all=result.concat(details,windowCasings(report,result,ext,rows));
 if(ext?.settings.sidingTone==='dark')for(const item of all)if(item.materialKey==='siding'&&['facadeFinish','facadeTrim'].includes(item.layer))item.visualColor='#454e56';
 return all.concat(interiorDoorPanels(report,project,placements,rows),samples);
}

// The saved estimate uses the filtered original opening index. Keep this link read-only.
export function openingVisualLinks(project){
 const count=Math.max(1,Math.min(2,Number(project.meta?.floors)||1)),all=[project.plan,...(project.upperFloors||[]).slice(0,count-1)].flatMap(p=>p.openings||[]),included=all.filter(o=>o.includeInEstimate!==false);
 return all.map(opening=>{
  const product=(project.windowProducts||[]).find(p=>p.openingId===opening.id),index=included.indexOf(opening);
  const drive=opening.doorType==='garage' && opening.garageDoorType!=='roller-shutter' && opening.garageDrive==='electric';
  return {opening,estimateIds:opening.includeInEstimate===false?[]:product?[`openings:window-product-${product.id}`]:index>=0?[`openings:opening-${index}`,...(drive?[`openings:gate-drive-${index}`]:[])]:[]};
 });
}

// Intersect the visual casing with the actual cladding, including wall-specific regions.
function windowCasings(report,finishes,ext,rows){
 if(!ext?.settings.trimsEnabled||!ext.trim?.openingTrimLength)return [];
 const ids=rows.filter(l=>l.id.endsWith('-openingTrimLength')).map(l=>l.id);
 if(!ids.length)return [];
 const result=[],walls=new Map(report.surfaces.map(s=>[s.id,s]));
 for(const panel of finishes){
   if(panel.layer!=='facadeFinish')continue;
   const s=walls.get(panel.id.split(':')[1]);
   if(!s?.planStart&&!s?.openings?.some(o=>o.facadeId))continue;
   const p=panel.placement;
   const dx=!s.planStart?0:p.u.reduce((n,v,i)=>n+v*(p.origin[i]-(s.planStart[i]??0)),0);
   const tone=ext.settings.openingTone;
   const visualColor=tone==='dark'?'#343c40':tone==='light'?'#ffffff':({wood:'#996f43',st15:'#3b464b',c21:'#3b464b',bitumen:'#594740'}[panel.materialKey]||'#f3f1ec');
   for(const o of s.openings||[]){
     if(o.gap||!['window','door'].includes(o.type)||!(o.width>0&&o.height>0))continue;
     const inner=openingPolygon({...o,width:o.width/1000,height:o.height/1000},1000,o.x-dx,o.sill);
     const outer=insetWindowRing(inner[0],-65);
     if(!outer.length)continue;
     const band=clipping.intersection(clipping.difference([outer],inner),[panel.shape]);
     band.forEach((shape,i)=>result.push({id:panel.id+':casing:'+o.id+':'+i,layer:'facadeTrim',shape,
       placement:move(p,panel.thickness/2+3),thickness:4,visualColor,estimateIds:ids,visualName:'Обрамление проёма',visualNote:'Цвет и ширина профиля показаны условно.'}));
   }
 }
 return result;
}
