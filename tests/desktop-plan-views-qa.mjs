import {chromium, expect} from '@playwright/test';

const browser = await chromium.launch({channel:'chrome', args:['--enable-unsafe-swiftshader']});
const errors = [];
try {
  const page = await browser.newPage({viewport:{width:1024,height:850}, hasTouch:true});
  page.setDefaultTimeout(30000);
  page.on('pageerror',error=>errors.push(error.message));
  page.on('console',message=>{if(['warning','error'].includes(message.type()))errors.push(message.text());});
  await page.goto(process.env.EFT_QA_URL || 'http://127.0.0.1:5268/react.html');
  await expect(page).toHaveTitle(/ЭФТ/);
  const control = name=>page.locator('.desktop-view-picker').getByRole('button',{name,exact:true});
  const model = page.locator('.plan-3d-pane');
  const plan = page.locator('.planner-canvas');
  const inspector = page.locator('.planner-inspector');
  const estimate = page.locator('.desktop-plan-estimate');
  const dividers = page.locator('.desktop-divider');
  const width = async locator=>Math.round((await locator.boundingBox()).width);
  await expect(inspector).toBeVisible();
  await expect(model).toHaveCount(0);
  await control('3D').tap();
  await expect(model.locator('.production-3d-canvas')).toBeVisible();
  await expect(dividers).toHaveCount(2);
  const session = await page.context().newCDPSession(page);
  const rect = await dividers.first().boundingBox();
  const before = await width(plan);
  const saved = await width(inspector);
  for(const delta of [0,5,15,20]){
    await session.send('Input.dispatchTouchEvent',{type:delta?'touchMove':'touchStart',
      touchPoints:[{x:rect.x+4+delta,y:rect.y+rect.height/2}]});
  }
  await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await expect.poll(()=>width(plan)).toBe(before+20);
  expect(await width(inspector)).toBe(saved);
  await dividers.last().press('ArrowRight');
  await expect.poll(()=>width(inspector)).toBe(saved-20);
  await model.getByText('Развёртки',{exact:true}).click();
  await expect(model.locator('.plan-3d-drawing-nav')).toBeVisible();
  await model.getByText('3D',{exact:true}).click();
  await control('Смета').tap();
  await expect(estimate.locator('table').first()).toBeVisible();
  await expect(inspector).toBeHidden();
  await control('Параметры').tap();
  await expect.poll(()=>width(inspector)).toBe(saved-20);
  await control('План').tap();
  await expect(plan).toBeHidden();
  await expect(page.locator('.planner-tools')).toBeHidden();
  await control('Параметры').tap();
  await expect(control('3D')).toBeDisabled();
  await expect(dividers).toHaveCount(0);
  await control('План').tap();
  await control('Смета').tap();
  await page.locator('.plan-status-fullscreen').click();
  await expect(page.locator('.planner-shell')).not.toHaveClass(/is-fullscreen/);
  await expect(estimate).toBeVisible();
  await expect(plan).toBeVisible();
  await expect(model).toBeVisible();
  await page.setViewportSize({width:768,height:960});
  await expect.poll(async()=>page.locator('.planner-shell').evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThan(2);
  await expect(page.locator('vite-error-overlay')).toHaveCount(0);
  expect(errors).toEqual([]);
  console.log('Desktop views and tablet gestures verified.');
} finally {
  await browser.close();
}
