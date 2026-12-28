// Shared stair position, in metres along the selected platform edge.
// Old projects without an offset keep their centred stairs.
export function platformStairPlacement(platform) {
  const side = platform.stairSide || 'bottom';
  const vertical = side === 'left' || side === 'right';
  const span = Math.max(0, Number(vertical ? platform.h : platform.w) || 0);
  const width = Math.min(span, Math.max(0.05, Number(platform.stairWidth) || 1.2));
  const limit = Math.max(0, (span - width) / 2);
  const offset = Math.max(-limit, Math.min(limit, Number(platform.stairOffset) || 0));
  return {side, vertical, width, offset, limit,
    x: Number(platform.x) + Number(platform.w) / 2 + (vertical ? 0 : offset),
    y: Number(platform.y) + Number(platform.h) / 2 + (vertical ? offset : 0)};
}

export function movePlatformStairs(platform, point, supports = [], tolerance = 0.15) {
  const s = platformStairPlacement(platform), axis = s.vertical ? 'y' : 'x';
  const origin = Number(platform[axis]) + Number(s.vertical ? platform.h : platform.w) / 2;
  let center = Number(point[axis]);
  const candidates = [origin, origin - s.limit, origin + s.limit,
    ...supports.flatMap(p => [Number(p[axis]), Number(p[axis]) - s.width / 2, Number(p[axis]) + s.width / 2])].filter(Number.isFinite);
  const nearest = candidates.sort((a,b) => Math.abs(a-center)-Math.abs(b-center))[0];
  const snapped = Math.abs(nearest-center) <= tolerance;
  if (snapped) center = nearest;
  return {offset: Math.round(Math.max(-s.limit, Math.min(s.limit, center-origin))*1000)/1000, snapped};
}

const sides = ['bottom','right','top','left'];
const mm = value => Math.round(value * 1000) / 1000;
const positive = (value, fallback) => Number.isFinite(+value) && +value > 0 ? +value : fallback;

// The first flight stays in the original fields, including its old drawing and part IDs.
export function platformStairs(p) {
  if (!p || p.kind === 'balcony') return [];
  const extra = Array.isArray(p.additionalStairs) ? p.additionalStairs : [];
  const flights = [];
  for (const s of [p, ...extra]) {
    const stairId = s === p ? 'main' : s?.id;
    const steps = Math.min(200, Math.round(+s?.steps || 0));
    if (!stairId || steps <= 0 || s.stairSide === 'none') continue;
    const flight = {
      id: s === p ? p.id : p.id + ':stair:' + stairId, stairId,
      x: +p.x || 0, y: +p.y || 0, w: +p.w || 0, h: +p.h || 0,
      steps, tread: positive(s.tread,.3), riser: positive(s.riser,.18),
      stairSide: sides.includes(s.stairSide) ? s.stairSide : 'bottom',
      stairWidth: positive(s.stairWidth,1.2), stairOffset: +s.stairOffset || 0
    };
    const {width, offset} = platformStairPlacement(flight);
    const depth = steps * flight.tread;
    if (width > 0) flights.push({...flight, stairWidth:width, stairOffset:offset, depth, area:width * depth});
  }
  return flights;
}

export function stairFootprint(f) {
  const s = platformStairPlacement(f);
  return {
    id:f.id, steps:f.steps, vertical:s.vertical,
    x:s.side === 'left' ? f.x-f.depth : s.side === 'right' ? f.x+f.w : s.x-s.width/2,
    y:s.side === 'top' ? f.y-f.depth : s.side === 'bottom' ? f.y+f.h : s.y-s.width/2,
    w:s.vertical ? f.depth : s.width, h:s.vertical ? s.width : f.depth
  };
}

export function stairRail(f, edge) {
  const r = stairFootprint(f);
  const x = r.x-f.x, y = r.y-f.y;
  const dx = r.vertical ? r.w : 0, dy = r.vertical ? 0 : r.h;
  const reverse = ['top','left'].includes(f.stairSide);
  const start = [mm(x + (edge && !r.vertical ? r.w : 0)), mm(y + (edge && r.vertical ? r.h : 0))];
  const end = [mm(start[0]+dx), mm(start[1]+dy)];
  return reverse ? {a:end,b:start} : {a:start,b:end};
}

export function updatePlatformStair(p, id, changes) {
  const target = id === 'main' ? p : p.additionalStairs?.find(s=>s.id===id);
  if (!target) return;
  const old = platformStairs(p).find(f=>f.stairId===id);
  Object.assign(target, changes);
  const current = platformStairs(p).find(f=>f.stairId===id);
  if (!current && id !== 'main') p.additionalStairs = p.additionalStairs.filter(s=>s.id!==id);
  if (!p.railings?.length) return;
  p.railings = p.railings.flatMap(run=>{
    if (!run.stairAttached || (run.stairId || 'main') !== id) return [run];
    if (!current) return [];
    const edge = run.stairEdge ?? (old && stairRail(old,1).a.every((n,i)=>Math.abs(n-run.a[i])<.01) ? 1 : 0);
    return [{...run, ...stairRail(current,edge), stairId:id, stairEdge:edge}];
  });
}

export function stairIntersects(a,b) {
  return a.x < b.x+b.w-1e-6 && b.x < a.x+a.w-1e-6 && a.y < b.y+b.h-1e-6 && b.y < a.y+a.h-1e-6;
}

// Place the new flight in free space. Never shift a flight already on the drawing.
export function newPlatformStair(p, house, selected) {
  const flights = platformStairs(p);
  const template = flights.find(f=>f.stairId===selected) || flights[0] || p;
  const preferred = template.stairSide || 'bottom';
  const obstacles = flights.map(stairFootprint);
  if (house?.w && house?.h) obstacles.push({x:0,y:0,...house});
  const choices = [];
  for (const side of new Set([preferred,...sides])) {
    if (!sides.includes(side)) continue;
    const vertical = side==='left' || side==='right';
    const span = Number(vertical ? p.h : p.w);
    const width = Math.min(span,positive(template.stairWidth,1.2));
    const fields = {steps:positive(template.steps,3),tread:positive(template.tread,.3),
      riser:positive(template.riser,.18),stairSide:side,stairWidth:width,stairOffset:0};
    const [test] = platformStairs({...p,...fields,stairWidth:span,additionalStairs:[]});
    if (!test) continue;
    const edge = stairFootprint(test);
    let gaps = [[0,span]];
    for (const obstacle of obstacles.filter(o=>stairIntersects(edge,o))) {
      const start = vertical ? obstacle.y-edge.y : obstacle.x-edge.x;
      const end = start+(vertical ? obstacle.h : obstacle.w);
      gaps = gaps.flatMap(([a,b])=>[[a,Math.min(b,start)],[Math.max(a,end),b]]).filter(([a,b])=>b>a);
    }
    for (const [a,b] of gaps) {
      const available = Math.min(width,mm(b-a));
      if (available < .3) continue;
      choices.push({...fields,stairWidth:available,stairOffset:mm((a+b-span)/2)});
    }
  }
  return choices.sort((a,b)=>b.stairWidth-a.stairWidth)[0];
}
