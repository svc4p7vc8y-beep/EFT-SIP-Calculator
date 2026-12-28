// Starting values for costing. A saved project keeps its actual pitch until
// another covering is selected. Changing the material and pitch is one edit.
export const LATH_PITCH_MM = Object.freeze({
  profile: 300, 'profile-st15': 200, 'metal-tile': 350, soft: 300, slate: 750,
});

export function automaticLathStep(covering) {
  return (LATH_PITCH_MM[covering] || 350) / 1000;
}

export function roofLathStep(roof) {
  const stale = roof.lathStepCovering && roof.lathStepCovering !== roof.covering;
  const value = !stale && Number(roof.lathStep);
  return Math.min(1.2, Math.max(.1, value || automaticLathStep(roof.covering)));
}

export function updateRoofLathing(roof, key, value) {
  if (key === 'covering' && roof.covering !== value) {
    roof.covering = value;
    roof.lathStep = automaticLathStep(value);
    roof.lathStepCovering = value;
  } else if (key === 'lathStep') {
    roof.lathStepCovering = roof.covering;
    roof.lathStep = value;
  }
}

// Board centres measured along a slope. Three touching 100 mm boards protect
// each edge; intermediate rows never exceed the selected maximum pitch.
export function roofLathRows(lengthMm, stepMm, boardWidthMm = 100, covering = '', descending = false) {
  const length = Number(lengthMm), step = Number(stepMm);
  if (!(length > 0) || !(step > 0) || !(boardWidthMm > 0)) return [];
  const first = boardWidthMm / 2, last = length - first;
  if (last <= first) return [length / 2];
  if (covering === 'slate') {
    // ГОСТ Р 71947-2025 §6.5. The eave can be at either end of the local V axis.
    const rows = [first];
    while (rows.at(-1) + first < 700 && rows.at(-1) + boardWidthMm <= last)
      rows.push(rows.at(-1) + boardWidthMm);
    // Keep a dense strip at the ridge as well, without overlapping the rows.
    const ridge = [last - 2*boardWidthMm, last - boardWidthMm, last];
    for (let y = first + step; y <= ridge[0] - boardWidthMm; y += step)
      if (y >= rows.at(-1) + boardWidthMm) rows.push(y);
    for (const y of ridge) {
      if (y - rows.at(-1) < boardWidthMm) continue;
      if (y - rows.at(-1) > step && y - rows.at(-1) >= 2 * boardWidthMm)
        rows.push((y + rows.at(-1)) / 2);
      rows.push(y);
    }
    return descending ? rows.reverse().map(y => length - y) : rows;
  }
  const edge = [...new Set([
    first, first + boardWidthMm, first + 2 * boardWidthMm,
    last - 2 * boardWidthMm, last - boardWidthMm, last,
  ].filter(x => x >= first && x <= last))].sort((a, b) => a - b);
  const rows = [edge[0]];
  for (let i = 1; i < edge.length; i++) {
    const gap = edge[i] - edge[i - 1], intervals = Math.max(1, Math.ceil(gap / step));
    for (let j = 1; j <= intervals; j++) rows.push(edge[i - 1] + gap * j / intervals);
  }
  return rows;
}
