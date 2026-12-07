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
