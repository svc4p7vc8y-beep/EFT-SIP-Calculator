// Keep the drawing usable while fitting both adjustable tablet side panels.
export function tabletPaneWidths(shellWidth, modelWidth, inspectorWidth, split, inspectorVisible) {
  const available = Math.max(0, shellWidth - 58 - 140 - (split ? 8 : 0) - (inspectorVisible ? 8 : 0));
  const model = split ? Math.max(120, Math.min(modelWidth, available - (inspectorVisible ? 150 : 0))) : 0;
  const inspector = inspectorVisible ? Math.max(150, Math.min(inspectorWidth, available - model)) : 0;
  return { model, inspector };
}
