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
