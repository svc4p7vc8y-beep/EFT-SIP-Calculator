const standard = { widthMm: 200, heightMm: 200, lengthMm: 400 };

export function blockDimensions(saved) {
  return Object.fromEntries(Object.entries(standard).map(([key, fallback]) => {
    const value = Number(saved?.[key]);
    return [key, Number.isFinite(value) && value > 0 ? value : fallback];
  }));
}

export function foundationBlock(piles) {
  const { widthMm, heightMm, lengthMm } = blockDimensions(piles.blockDimensions);
  const installed = piles.blockInstallation !== false;
  return {
    installed,
    catalogId: installed ? 'MAT-FOUNDATION-BLOCK' : 'MAT-FOUNDATION-BLOCK-ONLY',
    key: installed ? 'concrete-blocks' : 'concrete-blocks-only',
    size: `${widthMm}×${heightMm}×${lengthMm} мм`,
    installation: installed ? 'с монтажом' : 'без монтажа',
  };
}
