import {boundsOf,houseContourPoints} from './geometry.js';
import {foundationAxisContour,bindingPackageWidthMm,clipAxisCandidate} from '../calculations/foundation-reference.js';
import {pileRowPoints,calculateFoundation,connectedBinding,generateAutoPileRows,bindingLinesFromBlockPoints} from '../calculations/foundation-model.js';

const mm = value => Math.round(value*1000);
const segmentKey = row => [[mm(row.x1),mm(row.y1)],[mm(row.x2),mm(row.y2)]].map(p=>p.join(',')).sort().join(':');
const clamp = (n,min,max) => Math.min(max,Math.max(min,n));
const intervals = n => clamp(Math.round(n)||1,1,60);
export function fieldGrid(plan,settings,wallThickness) {
  const reference=settings.layoutReference;
  const ring=reference==='outer'?houseContourPoints(plan):foundationAxisContour(plan,
    reference==='wallAxes'?wallThickness:bindingPackageWidthMm(settings));
  const box=boundsOf(ring);
  if (!(box.w>0 && box.h>0) || plan.house.contourDefined===false) throw Error('Сначала задайте контур дома.');
  const byCount=settings.autoLayoutMode==='uniform'&&settings.fieldGridMode==='intervals';
  const columns=byCount?intervals(settings.fieldColumns):Math.ceil(mm(box.w)/Math.max(500,mm(settings.spacing||2.5)));
  const rows=byCount?intervals(settings.fieldRows):Math.ceil(mm(box.h)/Math.max(500,mm(settings.autoRowSpacing||2.5)));
  if(columns>60||rows>60||columns*rows>1200)throw Error('Слишком много осей. Увеличьте шаг или разделите поле на участки.');
  if(settings.autoLayoutMode==='uniform' && (box.w/columns<.1||box.h/rows<.1))throw Error('Уменьшите число интервалов. Соседние оси ближе 100 мм.');
  return {columns,rows,x:mm(box.x)/1000,y:mm(box.y)/1000,width:mm(box.w)/1000,height:mm(box.h)/1000};
}

export function rebuildField(plan,settings,wallThickness) {
  const grid=fieldGrid(plan,settings,wallThickness);
  const old=new Map(plan.pileRows.filter(r=>r.auto).map(r=>[segmentKey(r),r]));
  const rows=plan.pileRows.filter(r=>!r.auto);
  const seen=new Set(rows.map(segmentKey));
  const candidates=generateAutoPileRows(plan,settings.spacing,{
    mode:settings.autoLayoutMode,reference:settings.layoutReference,
    bindingWidthMm:bindingPackageWidthMm(settings),wallThicknessMm:wallThickness,
    rowSpacing:settings.autoRowSpacing,includeInteriorWalls:settings.autoIncludeInteriorWalls,grid
  });
  for(const row of candidates){
    const key=segmentKey(row);
    if(seen.has(key))continue;
    const saved=old.get(key);
    if(saved?.pileOffsets && saved.count===row.count && saved.x1===row.x1 && saved.y1===row.y1)row.pileOffsets=saved.pileOffsets;
    rows.push(row);
    seen.add(key);
  }
  plan.pileRows=rows;
  if(settings.autoSyncBinding)plan.bindingLines=connectedBinding(plan,rows);
  if(settings.autoLayoutMode==='uniform')plan.foundationGrid={...grid,enabled:!!settings.showFieldGrid,automatic:true};
  else if(plan.foundationGrid?.automatic)delete plan.foundationGrid;
  return grid;
}

export function fieldDraft(project) {
  const s=project.settings.piles;
  return {
    autoLayoutMode:s.autoLayoutMode||'uniform', layoutReference:s.fieldLayout===1?s.layoutReference:'floorEdges',
    spacing:s.spacing||2.5,autoRowSpacing:s.autoRowSpacing||s.spacing||2.5,
    autoIncludeInteriorWalls:s.autoIncludeInteriorWalls!==false,includePlatforms:s.includePlatforms!==false,
    autoSyncBinding:s.autoSyncBinding!==false,fieldGridMode:s.fieldGridMode||'spacing',
    fieldColumns:s.fieldColumns,fieldRows:s.fieldRows,showFieldGrid:!!s.showFieldGrid,
    alignSharedPlatforms:s.alignSharedPlatforms!==false,
  };
}

export function diagnoseField(foundation) {
  const lines=[...foundation.bindingLines,...foundation.platformBindingLines].filter(l=>l.include!==false);
  const loose=[],ends=new Map();
  for(const line of lines)for(const k of [1,2]){
    const x=line['x'+k],y=line['y'+k];
    if(!foundation.points.some(p=>Math.hypot(p.x-x,p.y-y)<.015))ends.set(mm(x)+':'+mm(y),{x,y});
  }
  for(const p of foundation.points){
    if(!lines.some(l=>{
      const u=l.x2-l.x1,v=l.y2-l.y1;
      const t=clamp(((p.x-l.x1)*u+(p.y-l.y1)*v)/(u*u+v*v||1),0,1);
      return Math.hypot(l.x1+u*t-p.x,l.y1+v*t-p.y)<.015;
    }))loose.push(p);
  }
  return {loose,ends:[...ends.values()]};
}

// Calculate and commit the same snapshot. The plan, manual pricing and history
// stay untouched until the user accepts it.
export function foundationProposal(project,draft,mode='field',keepManual=true) {
  const {plan:source,settings:{piles,sip}}=project;
  if(piles.pileType==='slab')throw Error('Для плиты свайное поле не строится. Выберите тип опор в параметрах фундамента.');
  const plan={...source,house:{...source.house},showBinding:true,showPiles:true};
  const settings={...piles};
  let grid;
  if(mode==='binding'){
    if(!keepManual)plan.bindingLines=plan.bindingLines.filter(l=>l.auto);
    const byPoints=!source.pileRows.length || draft.byPoints;
    if (byPoints && piles.pileType!=='concreteBlock') {
      const points=calculateFoundation(source,{...piles,includePlatforms:false}).points;
      const ring=houseContourPoints(source);
      const runs=bindingLinesFromBlockPoints(points).filter(l=>{
        const parts=clipAxisCandidate({a:{x:l.x1,y:l.y1},b:{x:l.x2,y:l.y2}},ring);
        return Math.abs(parts.reduce((sum,t)=>sum+Math.hypot(t.b.x-t.a.x,t.b.y-t.a.y),0)-Math.hypot(l.x2-l.x1,l.y2-l.y1))<.001;
      });
      if(!runs.length)throw Error('На одной оси нужны хотя бы две опоры.');
      plan.bindingLines=connectedBinding(plan,runs.map((r,i)=>({...r,id:'centres-'+i})));
      settings.autoSyncBinding=false;
    } else {
      plan.bindingLines=connectedBinding(plan,plan.pileRows);
      settings.autoSyncBinding=true;
    }
  }else{
    const {byPoints,...field}=draft;
    Object.assign(settings,field,{fieldLayout:1,externalBindingDatum:draft.layoutReference==='floorEdges',
      buildingEnvelopeDatum:true,pileAxisAuto:false,pileAxisDatum:false});
    delete plan.house.pileAxisContour;
    delete settings.datumIssue;
    if(!keepManual){
      plan.pileRows=plan.pileRows.filter(r=>r.auto);
      if(settings.autoSyncBinding)plan.bindingLines=plan.bindingLines.filter(l=>l.auto);
    }
    grid=rebuildField(plan,settings,sip.wallThickness);
    grid.enabled=settings.autoLayoutMode==='uniform'&&!!settings.showFieldGrid;
  }
  const foundation=calculateFoundation(plan,settings);
  const checks=diagnoseField(foundation);
  return {plan,settings,grid,foundation,checks};
}

// A row edit should move its own automatic run. An explicitly edited binding
// becomes manual, so later row edits cannot silently replace it.
export function syncRowBinding(previous,next){
  const s=next.settings.piles, plan=next.plan, old=previous.plan;
  if(!s.autoSyncBinding || s.pileType==='slab' || s.pileType==='concreteBlock')return;
  const rowsChanged=JSON.stringify(old.pileRows)!==JSON.stringify(plan.pileRows);
  if(!rowsChanged){
    if(JSON.stringify(old.bindingLines)===JSON.stringify(plan.bindingLines))return;
    const earlier=new Map(old.bindingLines.map(l=>[l.id,l]));
    for(const line of plan.bindingLines){
      const before=earlier.get(line.id);
      if(line.auto && before && (segmentKey(before)!==segmentKey(line)||before.include!==line.include))line.auto=false;
    }
    return;
  }
  if(JSON.stringify(old.bindingLines)!==JSON.stringify(plan.bindingLines))return;
  const previousRows=new Set(old.pileRows.map(row=>'binding-'+row.id));
  const retained=plan.bindingLines.filter(l=>!l.auto||!previousRows.has(l.id.split('-part-')[0]));
  const fixed=retained.filter(l=>!l.auto);
  plan.bindingLines=[...retained.filter(l=>l.auto),...connectedBinding({bindingLines:fixed},plan.pileRows)];
}

const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);

// Snap in screen space. A node or the midpoint of a span takes priority
// over the orthogonal projection onto the same beam.
export function supportSnap(foundation,point,radius){
  let anchor,projection,near=radius,normal=radius;
  for(const l of [...foundation.bindingLines,...foundation.platformBindingLines]){
    if(l.include===false)continue;
    const dx=l.x2-l.x1,dy=l.y2-l.y1;
    const project=t=>({x:l.x1+t*dx,y:l.y1+t*dy});
    for(const t of [0,.5,1]){
      const p=project(t),d=distance(p,point);
      if(d<near){near=d;anchor=p;}
    }
    const ratio=((point.x-l.x1)*dx+(point.y-l.y1)*dy)/(dx*dx+dy*dy||1);
    const p=project(clamp(ratio,0,1)),d=distance(p,point);
    if(d<normal){normal=d;projection=p;}
  }
  return anchor||projection||point;
}

// Derived supports are suppressed by coordinate. Remove hand-placed points
// by ID instead, and restore the original node if a point is put back.
export function editSingleSupport(snapshot,from,to){
  const {plan,settings}=snapshot;
  const next={...plan,piles:[...(plan.piles||[])],excludedPiles:[...(plan.excludedPiles||[])]};
  const owner=from&&next.pileRows.find(r=>pileRowPoints(r).some(p=>distance(p,from)<.002));
  const attached=owner?{detachedFromRowId:owner.id}:{};
  const manual=from&&next.piles.find(p=>distance(p,from)<.015);
  if(from){
    if(manual)next.piles=next.piles.filter(p=>p!==manual);
    if(!manual||calculateFoundation(next,settings).points.some(p=>distance(p,from)<.015)){
      next.excludedPiles.push({x:from.x,y:from.y,...attached});
    }
  }
  if(to){
    if(!Number.isFinite(to.x)||!Number.isFinite(to.y))throw Error('Укажите координаты опоры.');
    const target={x:mm(to.x)/1000,y:mm(to.y)/1000};
    if(calculateFoundation(next,settings).points.some(p=>distance(p,target)<.1)){
      throw Error('В этой точке уже есть опора или до соседней меньше 100 мм.');
    }
    next.excludedPiles=next.excludedPiles.filter(p=>distance(p,target)>.015);
    if(!calculateFoundation(next,settings).points.some(p=>distance(p,target)<.015)){
      next.piles.push({id:crypto.randomUUID(),source:'manual',foundationSource:from?.source==='platform'?'platform':'house',...attached,...manual,...(from?{bindingOrigin:manual?.bindingOrigin||{x:from.x,y:from.y}}:{}),...target});
    }
  }
  const foundation=calculateFoundation(next,settings);
  if(to&&!foundation.points.some(p=>distance(p,to)<.015))throw Error('Опора совпадает с общей опорой террасы. Выберите другую точку.');
  return {...snapshot,plan:next,foundation,checks:diagnoseField(foundation)};
}
