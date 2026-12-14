import {chromium,expect} from '@playwright/test';

const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
const errors=[];
try {
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  page.setDefaultTimeout(18000);
  page.on('pageerror',error=>errors.push(error.message));
  page.on('console',message=>{if(message.type()==='error')errors.push(message.text());});
  const layer=selector=>page.locator(selector).first();
  const button=name=>page.getByRole('button',{name,exact:true}).first();
  const session=await page.context().newCDPSession(page);
  async function drag(selector,dx,dy) {
    const rect=await layer(selector).boundingBox();
    const send=(type,k)=>session.send('Input.dispatchTouchEvent',{type,touchPoints:k===null?[]:[{
      x:rect.x+rect.width/2+dx*k,y:rect.y+rect.height/2+dy*k
    }]});
    await send('touchStart',0);
    for(const k of [.25,.5,.75,1])await send('touchMove',k);
    await send('touchEnd',null);
  }
  await page.goto(process.env.EFT_QA_URL||'http://127.0.0.1:5265/react.html');
  const rail=layer('.planner-tools');
  await rail.waitFor();
  await expect(page.locator('.plan-layer-tab .layer-visibility')).toHaveCount(0);
  const first=await rail.boundingBox(), shortcuts=await layer('.eft-plan-shortcuts').boundingBox();
  expect(Math.abs(first.y+first.height-shortcuts.y)).toBeLessThan(6);
  const roof=button('Настроить слой Крыша');
  await roof.tap();
  await expect(roof).toHaveAttribute('aria-pressed','true');
  await roof.tap();
  await expect(roof).toHaveAttribute('aria-pressed','false');
  await button('3D на плане').tap();
  await layer('.eft-mobile-model canvas').waitFor({timeout:45000});
  const model=layer('.eft-mobile-model');
  const start=await model.boundingBox();
  expect(Math.abs(start.height-844/3)).toBeLessThan(2);
  await drag('.eft-model-grip',-20,-70);
  expect((await model.boundingBox()).y).toBeLessThan(start.y-50);
  await drag('.eft-model-resize',30,55);
  expect((await model.boundingBox()).height).toBeGreaterThan(start.height+40);
  await model.getByRole('button',{name:'Слои 3D',exact:true}).tap();
  await expect(page.locator('.eft-layer-dialog details').first()).toBeVisible();
  await expect(page.locator('.eft-layer-dialog').getByText('Парапет',{exact:true})).toHaveCount(0);
  await expect(page.locator('.material-scope-toolbar')).toHaveCount(0);
  const layerBox=await page.locator('.eft-layer-dialog').boundingBox();
  expect(layerBox.height).toBeLessThan(844*.55);
  const walls=page.locator('.eft-layer-dialog').getByLabel('Стены',{exact:true});
  await walls.uncheck();
  await button('Закрыть слои').tap();
  await button('3D и параметры').tap();
  await expect(layer('.planner-inspector')).toBeVisible();
  await expect(rail).toBeHidden();
  const divider=layer('.eft-divider');
  const before=await divider.boundingBox();
  await drag('.eft-divider [role=separator]',0,-60);
  expect((await divider.boundingBox()).y).toBeLessThan(before.y-45);
  const select=async(index,view)=>{
    await divider.locator(':scope > button').nth(index).tap();
    await divider.locator('.eft-view-list').getByRole('button',{name:view,exact:true}).tap();
  };
  await select(1,'План');
  await expect(rail).toBeVisible();
  expect((await rail.boundingBox()).width).toBe(390);
  expect((await layer('.planner-canvas').boundingBox()).width).toBe(390);
  await select(0,'План');
  await expect(layer('.planner-canvas')).toHaveAttribute('data-pane','top');
  await expect(model).toHaveAttribute('data-pane','bottom');
  await select(1,'Смета');
  const head='.eft-inline-estimate thead';
  await layer(head).waitFor();
  await expect(layer(head).locator('th:visible')).toHaveCount(3);
  await button('Вернуться к плану').tap();
  for(const width of [360,390,430]){
    await page.setViewportSize({width,height:810});
    await button('Посмотреть смету поверх плана').tap();
    await expect(layer('dialog.plan-estimate-dialog thead').locator('th:visible')).toHaveCount(3);
    expect(await layer('dialog.plan-estimate-dialog .table-wrap').evaluate(e=>e.scrollWidth-e.clientWidth)).toBeLessThan(2);
    await button('Закрыть смету и вернуться к плану').tap();
  }
  await layer('.eft-plan-shortcuts button').tap();
  await page.locator('.sidebar.open button').filter({hasText:/Прайс-лист/}).first().tap();
  await expect(layer('.price-table-wrap thead').locator('th:visible')).toHaveCount(3);
  await layer('.price-table-wrap .eft-line-toggle').tap();
  await expect(layer('.price-table-wrap tbody td:nth-child(5) input')).toBeVisible();
  expect(errors).toEqual([]);
  console.log('Mobile touch controls, layer visibility, split views, price and estimate verified.');
} finally {
  await browser.close();
}
