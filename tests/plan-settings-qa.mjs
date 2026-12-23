import {chromium,expect} from '@playwright/test';

const browser=await chromium.launch({channel:'chrome', args:['--enable-unsafe-swiftshader']});
const errors=[];
try {
  const page=await browser.newPage({viewport:{width:1440,height:900}});
  page.setDefaultTimeout(16000);
  page.on('pageerror',err=>errors.push(err.message));
  page.on('console',m=>{if(['warning','error'].includes(m.type()))errors.push(m.text());});
  await page.goto(process.env.EFT_QA_URL || 'http://127.0.0.1:5268/react.html', {timeout: 45000});
  const panel=page.locator('.parameter-browser');
  const go=title=>panel.getByText(title,{exact:true}).click();
  const back=()=>panel.locator('.parameter-back').click();
  const toggle=async (name,on)=>{
    const row=panel.locator('.toggle-row[data-parameter="'+name+'"]');
    if(await row.locator('input').isChecked()!==on)await row.click();
  };
  await expect(panel.locator('.parameter-tile')).toHaveCount(15,{timeout:30000});
  await expect(panel.locator('.parameter-tile strong').nth(0)).toHaveText('Состав расчёта');
  await expect(panel.locator('.parameter-tile strong').nth(1)).toHaveText('Проект и заказчик');
  await expect(page.locator('[data-nav-id="nodes"]')).toHaveCount(1);
  await expect(page.locator('.sidebar').getByText('Параметры',{exact:true})).toHaveCount(0);
  const summary=page.locator('.plan-right-tabs').getByRole('button',{name:'Сводка проекта'});
  await expect(panel.getByRole('searchbox')).toHaveCount(0);
  await expect(panel.locator('.parameter-navigation')).toHaveCount(0);
  await summary.click();
  const overview=panel.locator('.parameter-overview');
  await expect(overview.getByText('Габариты дома')).toBeAttached();
  await expect(overview.locator('.summary-grand-total dd')).toHaveText((await page.locator('.plan-inspector-estimate > summary').textContent()).split('Итого ')[1]);
  for (const label of ['Пол 1 этажа','Стены 1 этажа','Потолок','Покрытие','Настил']) {
    await expect(overview.locator('.summary-estimate-group dt').filter({hasText:label}).first()).toBeVisible();
  }
  await expect(overview.locator('.summary-estimate-line')).toHaveCount(0);
  await page.screenshot({path:'tmp/settings452.png'});
  for (const width of [1024, 430, 1440]) {
    await page.setViewportSize({width,height:900});
    await page.waitForTimeout(300);
    const overflow = await page.locator('.summary-estimate-group:visible').evaluateAll(groups =>
      groups.filter(g => g.scrollWidth > g.clientWidth + 2).map(g => g.querySelector('strong').innerText));
    expect(overflow).toEqual([]);
  }
  await overview.getByRole('button',{name:'Изменить параметры · Кровля'}).click();
  await expect(panel.locator('#parameter-roof')).toBeVisible();
  await summary.click();
  await page.locator('.plan-right-tabs').getByRole('button',{name:'Параметры дома'}).click();
  const names=await panel.locator('.parameter-tile strong').allTextContents();
  for(const name of names) {
    await go(name);
    await expect(panel.locator('.parameter-page-title')).toContainText(name);
    const shortcuts=panel.locator('.parameter-navigation button');
    await expect(shortcuts).toHaveCount(15);
    await expect(panel.locator('.parameter-navigation [aria-pressed=true]')).toHaveAttribute('aria-label',name);
    if(name==='Дом и помещения')await page.screenshot({path:'tmp/icons452.png'});
    await back();
  }
  await go('Состав расчёта');
  await expect(panel.locator('[data-parameter^="Межэтажное"]')).toHaveCount(0);
  await toggle('Кровля',false);
  await toggle('SIP-пол',true);
  await toggle('Фундамент',false);
  await toggle('SIP-потолок',false);
  await toggle('Доставка',false);
  await toggle('Электрика',true);
  await toggle('Водоснабжение',false);
  await back();
  const tile = name => panel.locator('.parameter-tile').filter({has:page.getByText(name,{exact:true})});
  await expect(tile('Кровля')).toHaveAttribute('data-scope-state','off');
  await expect(tile('SIP-конструкции')).toHaveAttribute('data-scope-state','partial');
  await expect(tile('Кровля')).toHaveCSS('border-top-style','dashed');
  for (const [name,color] of [['Перегородки','rgb(66, 131, 51)'],['SIP-конструкции','rgb(226, 122, 22)']]) {
    await expect(tile(name)).toHaveCSS('border-top-style','solid');
    await expect(tile(name)).toHaveCSS('border-top-color',color);
    await expect(tile(name)).toHaveCSS('box-shadow',/inset/);
  }
  await expect(panel.locator('.parameter-tile-switch')).toHaveCount(10);
  const sipSwitch = panel.getByRole('button',{name:'SIP-конструкции в смете'});
  const quick = panel.locator('.parameter-quick-scope');
  const amount = page.locator('.plan-inspector-estimate > summary');
  const before = await amount.textContent();
  await sipSwitch.click();
  await expect(quick.locator('input')).toHaveCount(3);
  const ceiling = quick.locator('[data-parameter="SIP-потолок"] input');
  await expect(ceiling).not.toBeChecked();
  await ceiling.press('Space');
  await expect(tile('SIP-конструкции')).toHaveAttribute('data-scope-state','on');
  await expect(tile('SIP-конструкции')).toHaveCSS('border-top-color','rgb(66, 131, 51)');
  await expect(amount).not.toHaveText(before);
  await ceiling.press('Space');
  await expect(amount).toHaveText(before);
  await quick.getByRole('button',{name:'Выключить все'}).click();
  await expect(tile('SIP-конструкции')).toHaveAttribute('data-scope-state','off');
  await expect(amount).not.toHaveText(before);
  await quick.getByRole('button',{name:'Вернуть 2 из 3'}).press('Space');
  await expect(quick.locator('input:checked')).toHaveCount(2);
  await quick.locator('input').first().press('Escape');
  await expect(quick).toHaveCount(0);
  await expect(tile('SIP-конструкции')).toHaveAttribute('data-scope-state','partial');
  await expect(amount).toHaveText(before);
  await summary.click();
  await expect(overview.locator('.summary-estimate-group button').filter({hasText:'Кровля'})).toHaveCount(0);
  await overview.getByText('Изменить состав расчёта').click();
  await panel.locator('.parameter-navigation').getByRole('button',{name:'Кровля'}).click();
  await expect(panel.locator('[data-parameter="Форма"]')).toHaveCount(0);
  await panel.locator('.parameter-context button').click();
  await toggle('Кровля',true);
  await back();
  await expect(tile('Кровля')).toHaveAttribute('data-scope-state','on');
  await go('Кровля');
  await expect(panel.locator('[data-parameter="Форма"]')).toBeVisible();
  await back();
  await go('Фундамент');
  await expect(panel.getByText('Добавить комплект по бетону')).toBeVisible();
  await expect(panel.getByText('Автоматическая схема свай')).toHaveCount(0);
  await back();
  await go('SIP-конструкции');
  await expect(panel.getByText('Толщина потолка')).toHaveCount(0);
  await expect(panel.getByText('Толщина пола')).toBeVisible();
  await back();
  await go('Доставка');
  await expect(panel.getByText('Расстояние',{exact:true})).toHaveCount(0);
  await panel.getByRole('button',{name:'Печать сметы и схем'}).click();
  await expect(panel.getByText('Печатные схемы',{exact:true})).toBeVisible();
  await back();
  await go('Инженерия');
  const systems=panel.locator('.service-choices button');
  await expect(systems.filter({hasText:'Электрика'}).locator('small')).toHaveAttribute('data-on','true');
  await expect(systems.filter({hasText:'Вода'}).locator('small')).toHaveAttribute('data-on','false');
  await expect(panel.locator('[data-parameter="Новые электрические трассы через комнату"]')).toBeVisible();
  await back();
  await page.locator('.plan-status-fullscreen').click();
  await page.locator('.sidebar button').filter({hasText:'Прайс-лист'}).first().click();
  await page.locator('.summary-customer').click();
  await expect(panel.locator('#parameter-project')).toBeVisible();
  await summary.click();
  const values = await overview.locator('.summary-estimate-group dd').evaluateAll(rows => rows
    .filter(row => !['Запас СИП','Добавка к длине кровли'].includes(row.previousElementSibling.textContent))
    .map(row => row.textContent.replace('К закупке ', 'В смете ')));
  const facts = await overview.locator('details dl').allTextContents();
  const total = await overview.locator('.summary-grand-total dd').textContent();
  await page.locator('.plan-inspector-estimate > summary').click();
  await page.getByRole('button',{name:'Перейти в смету',exact:true}).click();
  const sheet = page.locator('.estimate-screen .print-sheet');
  await expect(sheet.locator('.project-summary dl')).toHaveText(facts);
  const proposal = sheet.locator('.proposal-overview');
  await expect(proposal).not.toContainText(/Запас СИП|Добавка к длине кровли|К закупке/);
  for(const value of values)await expect(proposal).toContainText(value);
  await expect(sheet.locator('.estimate-totals')).toContainText(total);
  await page.emulateMedia({media:'print'});
  await expect(sheet.locator('.project-summary')).toBeVisible();
  await page.pdf({path:'tmp/estimate452.pdf',format:'A4',printBackground:true});
  expect(errors).toEqual([]);
  console.log('Settings routes, all 15 pages and scope filters passed');
} finally { console.log(errors.slice(0,4)); await browser.close(); }
