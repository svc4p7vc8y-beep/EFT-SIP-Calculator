export function packMembers(members, stockLength, kerf) {
  const bars = [], unplaced = [];
  for (const part of [...members].sort((a, b) => b.cutLength - a.cutLength || a.id.localeCompare(b.id))) {
    const limit=part.stockLengthMm||stockLength;
    if (part.cutLength > limit) { unplaced.push(part.id); continue; }
    const candidates = bars.filter(b => b.profile === part.profile && b.material === part.material && (b.stockLengthMm||stockLength)===limit && b.used + kerf + part.cutLength <= limit).sort((a, b) => b.used - a.used);
    let bar = candidates[0];
    if (!bar) { bar = { id: `Х-${bars.length + 1}`, profile: part.profile, material: part.material, ...(limit!==stockLength?{stockLengthMm:limit}:{}), used: 0, parts: [] }; bars.push(bar); }
    const start = bar.used + (bar.parts.length ? kerf : 0);
    bar.parts.push({ id: part.id, displayMark:part.displayMark, start, length: part.cutLength }); bar.used = start + part.cutLength;
  }
  return { bars, unplaced };
}
