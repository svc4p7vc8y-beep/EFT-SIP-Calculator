// Intersect equally spaced parallel lines y + pitch*x = k with BOTH edges.
// Clip at the rake boards instead of bunching the last few ribs at the ridge.
const pitch = 103/210;
const round = v => +v.toFixed(2);
export function roofRun(t) {
  const k = 450+782*pitch + t*(419-450+(1092-782)*pitch);
  const x = (k-450-782*.1)/(pitch-.1);
  const ridge = (k-395-920*79/382)/(pitch-79/382);
  const rake = (k-450-782*55/138)/(pitch-55/138);
  const end = ridge<920 ? rake : Math.min(1302,ridge);
  return [round(x),round(k-pitch*x),round(end),round(k-pitch*end)];
}
// A repeat advances one full bay along the normal of a seam. Keeping the
// gradient in image units aligns the finished metal with the drawn roof.
export function seamPeriod(count) {
  const step = (310 * pitch - 31) / (count * (1 + pitch * pitch));
  return { x1: 782, y1: 450, x2: 782 + pitch * step, y2: 450 + step };
}
// The open frame photo has longer overhangs than the finished house.
// Project the two ends of each timber to the same station on the two
// supporting lines. Even the first and last timbers reach the ridge.
const planes = {
  frame: [[740, 463], [1063, 433], [878, 393], [1303, 318]],
  drawing: [[782, 450], [1092, 419], [920, 395], [1302, 316]],
};
export function rafterRun(index, bays, plane = "frame") {
  const [e0, e1, r0, r1] = planes[plane];
  const t = index / (bays + .32 * (bays - index));
  const project = (a, b) => a.map((v, i) => round(v + (b[i] - v) * t));
  return [...project(e0, e1), ...project(r0, r1)];
}
