import { mauerlatProfile, ceilingTopElevation, roofBaseElevation } from './roof-wall-plate.js';
import { exteriorCeilingOpening } from './ceiling-openings.js';
import { houseContourPoints, roomPoints } from '../planner/geometry.js';
import { platformRoofFrame } from '../planner/platform-roof-frame.js';
import { mergeRoofIntervals, roofCrossingIntervals } from './roof-glued-ridge.js';
import { isAxisAlignedRectangleContour } from './roof-contour.js';

export const LAYERED_FRAME_SOURCE = 'layered-frame';
const PACKAGE_HEIGHT_MM = 145;
const CHORD_HEIGHT_MM = 50;

// Each run is a sequence of uninterrupted bays on one support line.
// Prefer fewer joints, then fewer blanks, then avoid short tails.
// Only a station with a post can be a joint.
export function chordPieces(start,end,posts,capacity,kerf=0){
  if(end-start<=capacity+1e-6)return [[start,end]];
  const xs=[start,...new Set(posts.filter(x=>x>start+.01&&x<end-.01).sort((a,b)=>a-b)),end];
  const best=[{count:0,long:0,shortest:Infinity}];
  for(let i=1;i<xs.length;i++){
    for(let j=i-1;j>=0;j--){
      const length=Math.ceil(xs[i]-xs[j]-1e-6);
      if(length>capacity)break;
      const prev=best[j];
      if(!prev)continue;
      const count=prev.count+1,long=prev.long+Number(2*length+kerf>capacity);
      const shortest=Math.min(prev.shortest,length),b=best[i];
      if(!b||count<b.count||count===b.count&&(long<b.long||long===b.long&&shortest>b.shortest))
        best[i]={count,long,shortest,from:j};
    }
  }
  // Keep the entire length visible and blocked if there is no valid cut.
  if(!best[xs.length-1])return [[start,end]];
  const pieces=[];
  for(let i=xs.length-1;i>0;i=best[i].from)pieces.push([xs[best[i].from],xs[i]]);
  pieces.reverse();
  // The cut-off from one end can cover the other end. Explore only
  // minimum-joint paths and bound the search on very long roof runs.
  if(pieces.length<3||pieces.length>24)return pieces;
  let choice=pieces,blanks=pieces.length,shortest=0,visits=0;
  const path=[];
  function visit(i){
    if(++visits>4096)return;
    if(!i){
      const lengths=path.map(([a,b])=>Math.ceil(b-a-1e-6)).sort((a,b)=>b-a);
      const free=[];
      for(const size of lengths){
        const k=free.findIndex(x=>x>=size+kerf);
        if(k<0)free.push(capacity-size);
        else free[k]-=size+kerf;
      }
      if(free.length<blanks||free.length===blanks&&lengths.at(-1)>shortest){
        choice=path.slice().reverse();blanks=free.length;shortest=lengths.at(-1);
      }
      return;
    }
    for(let j=i-1;j>=0&&xs[i]-xs[j]<=capacity+1e-6&&visits<4096;j--){
      if(best[j]?.count!==best[i].count-1)continue;
      path.push([xs[j],xs[i]]);
      visit(j);
      path.pop();
    }
  }
  visit(xs.length-1);
  return choice;
}

function joinFrameBays(items,axis,capacity,settings,issues){
  const along=axis==='x'?0:1;
  const switches=Object.keys(settings.memberOverrides||{});
  const lines=new Map(),posts=new Map();
  for(const item of items){
    if(item.role==='post'){
      if(!posts.has(item.group))posts.set(item.group,[]);
      posts.get(item.group).push(item.a[along]);
    }else{
      const key='КР-НФ'+item.group+'-'+item.role+'-';
      if(!lines.has(key))lines.set(key,[]);
      lines.get(key).push(item);
    }
  }
  const replacements=new Map();
  for(const [key,line] of lines){
    if(switches.some(k=>k.startsWith('detail:'+key)&&!k.startsWith('detail:'+key+'Р')||
      k.startsWith('detail:КР-НФ'+line[0].group+'-post-'))){
      issues.push(line[0].name+' · сохранена разбивка по стойкам из-за ручных изменений.');
      continue;
    }
    let number=0;
    for(let i=0;i<line.length;){
      const first=line[i],run=[];
      do{run.push(line[i++]);}
      while(i<line.length&&line[i].a.every((v,k)=>Math.abs(v-run.at(-1).b[k])<.001));
      const start=first.a[along],end=run.at(-1).b[along];
      const pieces=chordPieces(start,end,posts.get(first.group)||[],capacity,settings.kerfMm+2*settings.endAllowanceMm);
      if(pieces.some(([a,b])=>b-a>capacity+1e-6))
        issues.push(first.name+' · нет оси стойки для стыка в пределах заготовки. Нужен рабочий узел.');
      for(const bay of run)replacements.set(bay,[]);
      replacements.set(first,pieces.map(([lo,hi])=>{
        const a=[...first.a],b=[...first.b];a[along]=lo;b[along]=hi;
        const label=first.role==='purlin'?'Прогон':'Лежень';
        number++;
        return {...first,a,b,id:key+'Р'+number,name:label+' '+first.group+' · участок '+number,
          length:Math.ceil(hi-lo-1e-6)};
      }));
    }
  }
  return items.flatMap(item=>replacements.get(item)||[item]);
}

export function layeredFrameFractions(spanMm, roof = {}) {
  const count = roof.layeredFrameMode === 'manual'
    ? Math.min(3, Math.max(1, Math.round(Number(roof.layeredFrameCount) || 1)))
    : spanMm <= 6000 ? 1 : spanMm <= 10000 ? 2 : 3;
  const fallback = Array.from({ length: count }, (_, i) => (i + 1) / (count + 1));
  if (roof.layeredFrameMode !== 'manual') return fallback;
  const saved = roof.layeredFramePositions;
  if (!Array.isArray(saved) || saved.length !== count) return fallback;
  const fractions = saved.map(value => Number(value) / 100);
  return fractions.every((value, i) => Number.isFinite(value) && value >= .05 && value <= .95 && (i === 0 || value - fractions[i - 1] >= .05)) ? fractions : fallback;
}

export function layeredFrameEnabled(project, roof) {
  const settings = project.settings.roof;
  const saved = project.settings.productionCutting?.roofSupports || [];
  const contour = houseContourPoints(project.upperFloors?.at(-1) || project.plan);
  const baseContour = houseContourPoints(project.plan);
  const sameFootprint = contour.length === baseContour.length && contour.every((point, i) =>
    point.x === baseContour[i].x && point.y === baseContour[i].y);
  const rectangular = isAxisAlignedRectangleContour(contour);
  return project.services.roof && settings.type === 'cold' && settings.layeredFrameEnabled !== false
    && rectangular && sameFootprint && roof.mainRoofShape === 'gable' && roof.rafterStructure?.system === 'layered'
    && roof.coldSlopeArea > 0 && roof.mauerlatLength > 0
    && !project.settings.productionCutting?.roofDesign?.enabled
    && !saved.some(item => item.type === 'purlin' && !item.referenceOnly);
}

// Use the wall outline as the limit of ordinary frames. A shared deck
// extends the roof plane, but does not extend the ceiling bearing the sleepers.
function houseBounds(plan) {
  const contour = houseContourPoints(plan);
  const xs = contour.map(p => p.x * 1000), ys = contour.map(p => p.y * 1000);
  const x = Math.min(...xs), y = Math.min(...ys);
  return {x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y};
}

function openingContours(plan, boundary) {
  const contour = houseContourPoints(plan).map(p => [p.x,p.y]);
  return (plan.rooms || []).filter(room => room.include !== false && !room.extension
    && ['open-rafter','open','second-light'].includes(room.ceilingMode)
    && (room.openCeilingArea == null || Number(room.openCeilingArea) > 0)).map(room => {
      const points = roomPoints(room);
      if (boundary === 'room' || points.length < 3) return points;
      return exteriorCeilingOpening(points.map(p => [p.x,p.y]), contour, Number(plan.wallThickness) || 0)
        .map(([x,y]) => ({x,y}));
    });
}

export function fitSharedPurlinPosts(platform, posts, layout) {
  for (const beam of layout.bridgeItems || []) {
    if (!beam.sharedEnd || beam.platformId !== platform.id) continue;
    const end = beam.sharedEnd === 'start' ? beam.a : beam.b;
    const post = posts.find(p => Math.hypot(p.a[0]-end[0],p.a[1]-end[1]) < 5);
    const bottom = end[2] - beam.heightMm / 2;
    if (!post || bottom <= post.a[2]) {
      layout.issues.push(`Прогон ${beam.group} над террасой не совпадает с наружной стойкой. Проверьте опирание.`);
      continue;
    }
    const manual = platform.roofSupportOverrides?.[post.id]?.topZMm
      ?? platform.roofPosts?.find(p => p.id === post.id)?.topZMm;
    if (manual == null) post.b[2] = bottom;
    if (Math.abs(post.b[2] - bottom) > 1) {
      layout.issues.push(`Прогон ${beam.group} над террасой не совпадает с заданной высотой стойки. Проверьте отметку верха.`);
    } else {
      beam.platformPostId = post.id;
    }
  }
}

// A geometric and purchasing proposal. It does not verify walls, joints or member capacity.
export function layeredFrameLayout(project, calculation, bounds, axis, stockLengthMm = 6000) {
  const roof = calculation.roof, settings = project.settings.roof;
  if (!layeredFrameEnabled(project, roof)) return { items: [], issues: [], fractions: [] };
  const shared = new Set(roof.footprint?.included || []);
  const cross = axis === 'x' ? 'y' : 'x', alongKey = axis === 'x' ? 'x' : 'y';
  if (shared.size) bounds = houseBounds(project.plan);
  const span = axis === 'x' ? bounds.height : bounds.width;
  const length = axis === 'x' ? bounds.width : bounds.height;
  if (!(span > 0 && length > 0)) return { items: [], issues: ['Прогоны: неверный габарит здания.'], fractions: [] };
  const automatic=layeredFrameFractions(span, settings);
  const edited=project.settings.productionCutting?.roofPlanLines;
  const planLines=edited?.enabled?edited.lines:automatic.map((fraction,i)=>({id:`layered-frame-${i+1}`,offset:span*fraction/1000,start:0,end:length/1000}));
  const fractions=planLines.map(line=>Number(line.offset)*1000/span);
  const floorCount = calculation.metrics?.floorPlans?.length || 1;
  const ceiling = ceilingTopElevation(project, calculation, floorCount);
  const plate = mauerlatProfile(settings);
  const crossCoordinates = shared.size ? roof.footprint.points.map(p => p[cross] * 1000) : [];
  const roofMin = shared.size ? Math.min(...crossCoordinates) : bounds[cross];
  const roofSpan = shared.size ? Math.max(...crossCoordinates) - roofMin : span;
  const roofBase = roofBaseElevation(project, calculation, floorCount, roofSpan, 'gable');
  const rafterDepth = Number(String(roof.rafterStructure.section).split(/[×xх]/)[1]) || 150;
  const rise = Number(settings.ridgeHeight || 0) * 1000;
  const slope = rise / (roofSpan / 2);
  const cos = 1 / Math.hypot(1, slope);
  const reserve = 1.1;
  const stock = Math.max(1000, Number(stockLengthMm) || 6000);
  const allowance = Math.max(0, Number(project.settings.productionCutting?.endAllowanceMm) || 0);
  const usable = stock - 2 * allowance;
  if (usable < 1000) return { items: [], issues: ['Прогоны: заготовка слишком короткая с учётом припусков.'], fractions: [] };
  const spacing = Math.min(usable, Math.max(1000, settings.layeredFramePostSpacingMode === 'manual'
    ? Number(settings.layeredFramePostSpacingMm) || 1000 : 1000));
  const items = [], bridgeItems = [], issues = [];
  const xy = (along, across) => axis === 'x' ? [bounds.x + along, bounds.y + across] : [bounds.x + across, bounds.y + along];
  const openingsByRoom = [project.plan, ...(project.upperFloors || [])]
    .flatMap(floor => openingContours(floor, project.settings.productionCutting?.ceilingVoidBoundary));
  const terraces = (roof.terraceRoofs || []).filter(({ result }) => result.mode === 'cold' && result.shape === 'continuation'
    && (axis === 'x' ? ['left', 'right'].includes(result.side) : ['top', 'bottom'].includes(result.side)));
  const gableOverhang = Math.max(0, Number(settings.gableOverhang) || 0) * 1000;
  const bridge = (group, scope, platformId, start, end, across, purlinZ, sharedEnd) => {
    if (end - start < 1) return;
    const ordinal = bridgeItems.filter(item => item.group === group && item.scope === scope).length + 1;
    // Keep the upper bearing face aligned when a 50 mm chord becomes a 145 mm package.
    const heightMm = PACKAGE_HEIGHT_MM;
    const z = sharedEnd || scope === 'second-light' ? purlinZ + (CHORD_HEIGHT_MM - heightMm) / 2 : purlinZ;
    const a = [...xy(start, across), z], b = [...xy(end, across), z];
    bridgeItems.push({ id: `КР-НФ${group}-ПБ-${scope === 'terrace' ? `Т${platformId}` : 'С'}-purlin-${ordinal}`,
      role: 'purlin', group, scope, platformId, frameGroup: planLines[group-1].id, planLineId: planLines[group-1].id, name: `${scope === 'terrace' ? 'Терраса' : 'Второй свет'} · пакетная балка под стропилами ${group}`,
      profile: '145×150', flat: true, heightMm, sharedEnd, a, b, length: Math.ceil(end - start - 1e-7),
      structuralStatus: 'unverified', autoLayout: LAYERED_FRAME_SOURCE });
  };
  for (const [index, fraction] of fractions.entries()) {
    const line=planLines[index],group=index+1,across=span*fraction;
    const from=Math.max(0,Number(line.start)*1000),to=Math.min(length,Number(line.end)*1000);
    if(!(across>=0&&across<=span&&to-from>=300)){issues.push(`Прогон ${group}: линия вне контура или короче 300 мм.`);continue;}
    const acrossWorld = bounds[cross] + across;
    const roofFraction = (acrossWorld - roofMin) / roofSpan;
    const roofZ = roofBase + rise * (1 - Math.abs(2 * roofFraction - 1));
    const purlinZ = roofZ - rafterDepth / (2 * cos) - 75 * Math.abs(slope) - 25;
    const sleeperZ = ceiling.topZ + plate.heightMm / 2;
    const postBottom = ceiling.topZ + plate.heightMm;
    const postTop = purlinZ - 25;
    if (postTop - postBottom < 100) {
      issues.push(`Прогон ${group}: недостаточно высоты для стойки между лежнем и стропилом.`);
      continue;
    }
    if (postTop - postBottom + 2 * allowance > stock) {
      issues.push(`Прогон ${group}: стойка длиннее выбранной заготовки ${stock} мм с припусками; нужна другая заготовка или проектный стык.`);
      continue;
    }
    const bays=Math.ceil((to-from)/spacing);
    const stations=Array.from({length:bays+1},(_,i)=>from+(to-from)*i/bays);
    const candidates = (roof.terraceRoofs || []).flatMap(({platform}) => {
      if (!shared.has(platform.id)) return [];
      const crossMin = platform[cross]*1000;
      const crossMax = crossMin + (axis === 'x' ? platform.h : platform.w)*1000;
      if (acrossWorld < crossMin || acrossWorld >= crossMax) return [];
      const start = platform[alongKey]*1000 - bounds[alongKey];
      const end = start + (axis === 'x' ? platform.w : platform.h)*1000;
      if (from < 1 && start < -1 && Math.abs(end) < 1) return [{id:platform.id,start,end:0,side:'start'}];
      if (to > length-1 && end > length+1 && Math.abs(start-length) < 1) return [{id:platform.id,start:length,end,side:'end'}];
      return [];
    });
    // Overlapping platforms on one gable must not duplicate a beam or its price.
    const sharedRuns = ['start','end'].map(side => candidates.filter(run => run.side === side)
      .sort((a,b) => (b.end-b.start) - (a.end-a.start))[0]).filter(Boolean);
    const openings = mergeRoofIntervals(openingsByRoom.flatMap(points => roofCrossingIntervals(points, axis, acrossWorld / 1000))
      .map(([start, end]) => [Math.max(0, start * 1000 - (axis === 'x' ? bounds.x : bounds.y)), Math.min(length, end * 1000 - (axis === 'x' ? bounds.x : bounds.y))]));
    const add = (role, ordinal, a, b, profile, heightMm, name) => {
      const id = `КР-НФ${group}-${role}-${ordinal}`;
      items.push({ id, role, group, frameGroup: line.id, planLineId:line.id, name, profile, heightMm, flat: role !== 'post',
        a, b, length: Math.ceil(Math.hypot(...a.map((n, j) => b[j] - n))),
        structuralStatus: 'unverified', autoLayout: LAYERED_FRAME_SOURCE });
    };
    for (const [i, start] of stations.slice(0, -1).entries()) {
      const end = stations[i + 1], breaks = [start, end, ...openings.flatMap(([a, b]) => [a, b]).filter(value => value > start + 1 && value < end - 1)].sort((a, b) => a - b);
      for (let j = 0; j < breaks.length - 1; j++) {
        const a = breaks[j], b = breaks[j + 1];
        if (openings.some(([lo, hi]) => (a + b) / 2 >= lo && (a + b) / 2 <= hi)) continue;
        const suffix = breaks.length > 2 ? `.${j + 1}` : '';
        const purlinStart=a<1&&!sharedRuns.some(run=>run.side==='start')?-gableOverhang:a;
        const purlinEnd=b>length-1&&!sharedRuns.some(run=>run.side==='end')?length+gableOverhang:b;
        add('purlin', `${i + 1}${suffix}`, [...xy(purlinStart, across), purlinZ], [...xy(purlinEnd, across), purlinZ], '50×150', 50, `Прогон ${group} · участок ${i + 1}${suffix}`);
        add('sleeper', `${i + 1}${suffix}`, [...xy(a, across), sleeperZ], [...xy(b, across), sleeperZ], plate.profile, plate.heightMm, `Лежень ${group} · участок ${i + 1}${suffix}`);
      }
    }
    for (const [i, along] of stations.entries()) {
      if (openings.some(([a, b]) => along > a + 1 && along < b - 1)) continue;
      const underPackage = openings.some(([a,b]) => a < to && b > from && (Math.abs(along-a)<1 || Math.abs(along-b)<1))
        || sharedRuns.some(run => Math.abs(along - (run.side === 'start' ? 0 : length)) < 1);
      const top = postTop - (underPackage ? PACKAGE_HEIGHT_MM - CHORD_HEIGHT_MM : 0);
      add('post', i + 1, [...xy(along, across), postBottom], [...xy(along, across), top], '50×150', 150, `Стойка ${group}.${i + 1}`);
    }
    for (const [start, end] of openings) {
      bridge(group,'second-light','',Math.max(from,start),Math.min(to,end),across,purlinZ);
    }
    for (const run of sharedRuns) {
      bridge(group, 'terrace', run.id, run.start, run.end, across, purlinZ, run.side);
    }
    for (const { platform, result } of terraces) {
      if(from>0||to<length)continue;
      const frame = platformRoofFrame(platform, project.plan.house, settings.rafterStep, settings);
      if (!frame) continue;
      const crossMin = (axis === 'x' ? frame.bounds.y1 : frame.bounds.x1) * 1000;
      const crossMax = (axis === 'x' ? frame.bounds.y2 : frame.bounds.x2) * 1000;
      if (acrossWorld < crossMin + 1 || acrossWorld > crossMax - 1) continue;
      const edge = result.side === 'left' || result.side === 'top' ? -gableOverhang : length + gableOverhang;
      const outer = ((axis === 'x' ? result.side === 'left' ? frame.bounds.x1 : frame.bounds.x2
        : result.side === 'top' ? frame.bounds.y1 : frame.bounds.y2) * 1000) - (axis === 'x' ? bounds.x : bounds.y);
      const start = Math.min(edge, outer), end = Math.max(edge, outer);
      bridge(group, 'terrace', platform.id, start, end, across, purlinZ);
    }
  }
  if (items.length) issues.push('Наслонные опорные рамы: положение прогонов принято по ширине здания; несущие стены, опирание лежней, стойки, узлы и сечения не проверены расчётом.');
  if (bridgeItems.length) issues.push('Пакетные балки над террасой и вторым светом продолжают только верхние прогоны основной кровли. Лежней и стоек под ними нет; пролёты, опирание на стены/стойки, клеевое соединение и несущая способность не подтверждены расчётом.');
  const cutting=project.settings.productionCutting||{};
  const kerfMm=cutting.kerfMm===''?3:Math.max(0,Number(cutting.kerfMm)||0);
  const members=joinFrameBays(items,axis,usable,{...cutting,kerfMm,endAllowanceMm:allowance},issues);
  return {items:members,bridgeItems,issues,fractions,reserve,stockLengthMm:stock,endAllowanceMm:allowance,kerfMm};
}

export function layeredFramePurchases(layout) {
  const groups = new Map();
  for (const item of layout.items) {
    const key = `${item.role}:${item.profile}`;
    if (!groups.has(key)) groups.set(key, { role: item.role, profile: item.profile, items: [] });
    groups.get(key).items.push(item);
  }
  return [...groups.values()].map(group => {
    const stock = layout.stockLengthMm;
    const blanks = [];
    for (const item of [...group.items].sort((a, b) => b.length - a.length)) {
      const cutLength = item.length + 2 * (layout.endAllowanceMm || 0);
      const gap=layout.kerfMm||0;
      const index=blanks.findIndex(remaining=>remaining>=cutLength+gap);
      if(index<0){
        blanks.push(Math.max(0,stock-cutLength));
        // A blocked overlength part is still included in the purchasing reserve.
        const usable=stock-2*(layout.endAllowanceMm||0);
        if(usable>0)for(let i=1;i<Math.ceil(item.length/usable);i++)blanks.push(0);
      }else blanks[index]-=cutLength+gap;
    }
    const count = Math.ceil(blanks.length * (layout.reserve || 1.1));
    const [width, height] = group.profile.split('×').map(Number);
    return { ...group, count, volume: count * stock * width * height / 1e9,
      requiredLengthMm: group.items.reduce((sum, item) => sum + item.length, 0) };
  });
}
