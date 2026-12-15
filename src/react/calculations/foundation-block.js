const standard = { widthMm: 200, heightMm: 200, lengthMm: 400 };

export function blockDimensions(saved) {
  return Object.fromEntries(Object.entries(standard).map(([key, fallback]) => {
    const value = Number(saved?.[key]);
    return [key, Number.isFinite(value) && value > 0 ? value : fallback];
  }));
}

export function blockRows(value) {
  const rows = Math.round(Number(value));
  return Number.isFinite(rows) ? Math.max(1, Math.min(100, rows)) : 1;
}

export function foundationBlock(piles = {}, supports = 0) {
  const rows = blockRows(piles.blocksPerSupport);
  const { widthMm, heightMm, lengthMm } = blockDimensions(piles.blockDimensions);
  const installed = piles.blockInstallation !== false;
  return {
    installed,
    rows,
    quantity: supports * rows,
    stackHeightMm: heightMm * rows,
    layout: `Опор — ${supports}, по ${rows} шт. в высоту · ${heightMm * rows} мм`,
    catalogId: installed ? 'MAT-FOUNDATION-BLOCK' : 'MAT-FOUNDATION-BLOCK-ONLY',
    key: installed ? 'concrete-blocks' : 'concrete-blocks-only',
    size: `${widthMm}×${heightMm}×${lengthMm} мм`,
    installation: installed ? 'с монтажом' : 'без монтажа',
  };
}
