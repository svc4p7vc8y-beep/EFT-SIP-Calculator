// Keep the drawing usable while fitting both adjustable tablet side panels.
export function tabletPaneWidths(shellWidth, modelWidth, inspectorWidth, split, inspectorVisible) {
  const available = Math.max(0, shellWidth - 58 - 140 - (split ? 8 : 0) - (inspectorVisible ? 8 : 0));
  const model = split ? Math.max(120, Math.min(modelWidth, available - (inspectorVisible ? 150 : 0))) : 0;
  const inspector = inspectorVisible ? Math.max(150, Math.min(inspectorWidth, available - model)) : 0;
  return { model, inspector };
}

export const paneOrder = ['plan', 'model', 'estimate', 'parameters'];
export const toolRailWidth = 54;
export const dividerWidth = 8;

export function togglePane(visible, id) {
  if (visible.includes(id)) return visible.length === 1 ? visible : visible.filter(v => v !== id);
  // Keep the plan and model together when switching between estimate and settings.
  const replace = visible.length < 3 ? null : id === 'estimate' ? 'parameters' : 'estimate';
  return paneOrder.filter(v => v === id || (visible.includes(v) && v !== replace));
}

export function desktopLayout(width, visible, saved, inspectorWidth = 360) {
  const available = Math.max(0, width - (visible.includes('plan') ? toolRailWidth : 0)
    - dividerWidth * (visible.length - 1));
  const minimum = visible.map(id => ({plan:260,model:240,estimate:290,parameters:270})[id]);
  const sum = values => values.reduce((a,b) => a+b, 0);
  const minTotal = sum(minimum);
  const scale = Math.min(1, available / (minTotal + 90));
  const limits = minimum.map(value => Math.floor(value * scale));
  const sizes = visible.map(() => available / visible.length);
  if (visible.length > 1 && visible.includes('parameters')) {
    const right = Math.min(inspectorWidth, Math.max(available / visible.length, available * .35));
    sizes.fill((available - right) / (visible.length - 1));
    sizes[sizes.length - 1] = right;
  }
  if (saved?.length === visible.length && saved.every(x=>Number.isFinite(x) && x>0)) {
    sizes.forEach((_,i) => { sizes[i] = available * saved[i] / sum(saved); });
  }
  // Redistribute only the part above the minima when the viewport shrinks.
  const slack = sizes.map((size,i) => Math.max(0,size - limits[i]));
  const factor = (available - sum(limits)) / (sum(slack) || 1);
  return {sizes: limits.map((min,i) => min + factor * slack[i]), limits};
}

export function resizePanes({sizes,limits}, index, delta) {
  const next = [...sizes];
  const shift = Math.min(sizes[index+1]-limits[index+1], Math.max(limits[index]-sizes[index],delta));
  next[index] += shift;
  next[index+1] -= shift;
  return next;
}
