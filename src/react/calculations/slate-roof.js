import { roofCoverLayout } from './roof-cover-layout.js';
import { roofLineIntervals } from './roof-fabrication.js';
import { roofLathRows, roofLathStep } from './roof-lathing.js';

// Eight waves 40/150. Seven pitches across, two 750 mm support spans per row.
export const SLATE_SHEET = Object.freeze({
  slate: true, usefulWidth: 1050, grossWidth: 1130, stockLength: 1750, overlap: 250,
});

export function slateLayout(faces, roof) {
  // Run the grid uphill even when local V points from ridge to eaves.
  const oriented = faces.map(f => f.v?.[2] < 0
    ? { ...f, polygon: f.polygon.map(([x,y]) => [x,-y]) } : f);
  const layout = roofCoverLayout({ roofCoverModel: { faces: oriented } }, SLATE_SHEET);
  const pitch = Math.round(roofLathStep(roof) * 1000);
  if (pitch > 750) layout.issues.push('Шифер · шаг обрешётки превышает 750 мм.');
  if (1500 % pitch) layout.issues.push('Шифер · шаг не совпадает со стыками рядов через 1500 мм. Проверьте опоры под нахлёстами.');
  const low = faces.filter(f => f.angle < 12);
  if (low.length) layout.issues.push('Шифер · уклон меньше 12° на скатах ' + low.map(f => f.name).join(', ') + '. Проверьте покрытие.');
  const groups = {};
  for (const face of oriented) {
    const group = face.group?.startsWith('terrace:') ? face.group : 'main';
    const takeoff = groups[group] ??= {area:0, lathLength:0};
    takeoff.area += face.area;
    const polygon = face.polygon.map(([x,y]) => [y,x]);
    const ys = polygon.map(p => p[0]), min = Math.min(...ys);
    for (const offset of roofLathRows(Math.max(...ys) - min, pitch, 100, 'slate')) {
      for (const [a,b] of roofLineIntervals(polygon, min + offset)) takeoff.lathLength += (b-a)/1000;
    }
  }
  for (const slope of layout.slopes) if (!slope.group?.startsWith('terrace:')) slope.group = 'main';
  const totals = slateStock(layout.slopes, 0, roof.slateWindClips);
  // Round by separate order line (house and each independent terrace).
  for (const [group, takeoff] of Object.entries(groups)) {
    const count = slateStock(layout.slopes.filter(s => s.group === group), roof.wastePercent, false);
    takeoff.purchased = count.purchased;
    totals.reserve += count.reserve;
  }
  totals.purchased += totals.reserve;
  return { ...layout, groups, totals, slate: true };
}

// ГОСТ Р 71947-2025, 6.6.5–6.6.8. Count an upper corner only once.
// Use the actual occupied cells at hips and valleys, not a bounding rectangle.
export function slateStock(slopes, wastePercent, windClips) {
  let installed = 0, nails = 0, clips = 0;
  for (const { sheets } of slopes) {
    const cells = new Set(sheets.map(s => s.column + '/' + s.row));
    for (const { column: c, row: r } of sheets) {
      const has = (x, y) => cells.has(x + '/' + y);
      installed++;
      nails += !has(c, r + 1) || !has(c + 1, r) ? 4 : 2;
      if (windClips && !has(c, r - 1)) clips += 2;
    }
  }
  const reserve = Math.ceil(installed * Math.max(0, Number(wastePercent) || 0) / 100);
  return { installed, reserve, purchased: installed + reserve, nails, clips,
    nailPacks: Math.ceil(nails / 50), washerPacks: Math.ceil(nails / 10) };
}
