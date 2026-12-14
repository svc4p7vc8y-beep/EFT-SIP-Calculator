import { chromium, expect } from '@playwright/test';

const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.EFT_BROWSER_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
});
const errors = [];
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(process.env.EFT_QA_URL || 'http://127.0.0.1:5187/react.html');
  await page.getByText('Параметры дома', { exact: true }).waitFor();
  const browserPanel = page.locator('.parameter-browser');
  await expect(browserPanel.getByRole('searchbox')).toHaveCount(0);
  await page.getByRole('button', { name: 'Доски / несущие', exact: true }).click();
  await expect(browserPanel.locator('.parameter-navigation button')).toHaveCount(12);
  await expect(page.locator('#parameter-partitions')).toBeVisible();
  await expect(page.getByRole('group', { name: 'Доски и несущие стены' })).toBeVisible();
  await expect(page.locator('.planner-canvas > .bearing-selection-controls')).toHaveCount(0);
  await expect(page.getByText('Расчётные нормы, связи и наценки', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Раздел параметров', { exact: true })).toHaveCount(0);

  const roof = page.locator('#parameter-roof');
  await browserPanel.getByRole('button', { name: 'Все разделы', exact: true }).click();
  await expect(browserPanel.locator('.parameter-tile')).toHaveCount(12);
  await browserPanel.getByText('Дом и помещения', { exact: true }).click();
  const wall = browserPanel.getByRole('radiogroup', { name: 'Наружная стена' });
  const initial = await wall.locator('input:checked').inputValue();
  await wall.locator('input:checked').press('ArrowRight');
  await expect(wall.locator('input:checked')).not.toHaveValue(initial);
  await page.locator('.canvas-undo-redo button').first().click();
  await expect(wall.locator('input:checked')).toHaveValue(initial);
  await page.locator('.canvas-undo-redo button').nth(1).click();
  await expect(wall.locator('input:checked')).not.toHaveValue(initial);
  await page.locator('.canvas-undo-redo button').first().click();
  await browserPanel.locator('.parameter-navigation').getByRole('button',{name:'Кровля'}).click();
  await roof.getByText('Стропила и обрешётка',{exact:true}).click();
  await expect(roof.locator('[data-parameter="Шаг стропил"]')).toBeVisible();
  await roof.getByText('Прогоны и опорные фермы', { exact: true }).click();
  await expect(roof.getByText('Добавить прогон / ферму на план', { exact: true })).toBeVisible();
  const production = page.locator('#parameter-production');
  await browserPanel.getByRole('button', { name: 'Все разделы', exact: true }).click();
  await browserPanel.getByText('Производство и раскрой', { exact: true }).click();
  await production.locator('summary').filter({ hasText: 'План и раскладка' }).click();
  await expect(production.locator('.plan-layout-controls')).toBeVisible();
  await page.screenshot({ path: 'tmp/plan-inspector-1600.png', fullPage: false });

  for (const viewport of [{ width: 1024, height: 900 }, { width: 430, height: 850 }]) {
    await page.setViewportSize(viewport);
    await page.waitForTimeout(150);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (overflow > 2) throw new Error(`Horizontal overflow ${overflow}px at ${viewport.width}px`);
    await page.screenshot({ path: `tmp/plan-inspector-${viewport.width}.png`, fullPage: false });
  }
  if (errors.length) throw new Error(`Browser console errors:\n${errors.join('\n')}`);
  console.log('Plan inspector UI verified at 1600, 1024 and 430 px.');
} finally {
  await browser.close();
}
