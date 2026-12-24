import {chromium,expect} from '@playwright/test';

// Exercise actual touch hit-testing through all visible/invisible drawing layers.
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
const errors=[];
try {
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,colorScheme:'light'});
  page.on('pageerror',e=>errors.push(e.message));
  page.on('dialog',d=>d.accept());
  await page.goto(process.env.EFT_QA_URL || 'http://127.0.0.1:5268/react.html');
  const walls=page.locator('line[data-open-partition]');
  // Horizontal and vertical SVG lines have a zero-height or zero-width bounding box.
  await walls.first().waitFor({state:'attached'});
  await page.locator('.planner-tools').first().waitFor();
  await page.evaluate(()=>document.fonts.ready.then(()=>undefined));
  const tap=await walls.evaluateAll(lines=>{
    const longest=lines.sort((l,r)=>r.getTotalLength()-l.getTotalLength())[0];
    const p=longest.getPointAtLength(longest.getTotalLength()*.38).matrixTransform(longest.getScreenCTM());
    return [p.x,p.y];
  });
  await page.touchscreen.tap(...tap);
  const desk=page.locator('.planner-canvas[data-partitions]');
  const control=name=>desk.getByRole('button',{name,exact:true});
  await expect(desk.locator('[data-selected=true]')).toHaveCount(1,{timeout:15000});
  const count=await desk.locator('[data-section]').count();
  const client=await page.context().newCDPSession(page);
  async function stroke(points,straight=false){
    const xy=await desk.locator('svg.plan-svg .house-fill').first().evaluate((el,points)=>{
      const [a,b]=[el.points.getItem(0),el.points.getItem(1)];
      const size=(b.x-a.x)/8.66; // default plan
      return points.map(([x,y])=>{
        const pt=new DOMPoint(a.x+x*size,a.y+y*size).matrixTransform(el.getScreenCTM());
        return {x:pt.x,y:pt.y};
      });
    },points);
    for(const [i,p] of xy.entries()){
      await client.send('Input.dispatchTouchEvent',{type:i?'touchMove':'touchStart',touchPoints:[p]});
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>resolve())));
    }
    if(straight){
      await expect(desk.locator('.pd-measures[data-live] .pd-gap')).toHaveCount(2);
      const path=desk.locator('[data-pd-straight]');
      await expect(path).toHaveCount(1);
      const points=(await path.getAttribute('d')).slice(1).split(' ');
      expect(points.length).toBe(2);
      expect(points[0].split(',')[0]).toBe(points[1].split(',')[0]);
    }
    await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await expect(desk.locator('[role=alert]')).toHaveCount(0);
  }
  const pen=page.locator('.planner-tools button[data-tool=partitionSketch]');
  await pen.tap();
  await expect(pen).toHaveAttribute('aria-pressed','true');
  await stroke([[1.35,.17],[1.75,1.4],[2.3,1.98],[1.78,2.52],[2,2.9],[1.37,4.2]],true);
  await expect.poll(()=>desk.locator('[data-section]').count()).toBeGreaterThan(count);
  const added=await desk.locator('[data-section]').count();
  const gaps=desk.locator('.pd-gap');
  const sizes=()=>gaps.evaluateAll(nodes=>nodes.map(n=>Number(n.dataset.mm)));
  await expect(gaps).toHaveCount(2);
  const [a,b]=await sizes();
  await gaps.first().tap();
  const input=desk.locator('.pd-gap-field input');
  await input.fill('99999');
  await control('Установить расстояние').tap();
  await expect(desk.locator('.pd-gap-field [role=alert]')).toBeVisible();
  await input.fill(String(a-200));
  await control('Установить расстояние').tap();
  await expect.poll(sizes).toEqual([a-200,b+200]);
  await gaps.last().tap();
  await input.fill(String(b));
  await input.press('Enter');
  await expect.poll(sizes).toEqual([a,b]);
  await page.keyboard.press('Control+z');
  await expect.poll(sizes).toEqual([a-200,b+200]);
  await page.keyboard.press('Control+z');
  await expect.poll(sizes).toEqual([a,b]);
  await control('Выбор участка').tap();
  const line=desk.locator('[data-section]').last().locator('path').first();
  const at=await line.evaluate(path=>{
    const p=path.getPointAtLength(path.getTotalLength()*.45).matrixTransform(path.getScreenCTM());
    return [p.x,p.y];
  });
  await page.touchscreen.tap(...at);
  await control('Удалить перегородку').tap();
  await expect(desk.locator('[data-section]')).toHaveCount(count);
  for(const [key,n] of [['Control+z',added],['Delete',count],['Meta+z',added],['Control+y',count],
    ['Control+z',added],['Control+Shift+z',count],['Control+z',added],['Control+z',count]]){
    await page.keyboard.press(key);
    await expect(desk.locator('[data-section]')).toHaveCount(n);
  }
  await pen.tap();
  await control('Рисовать с поворотами').tap();
  await stroke([[1.35,.17],[1.38,.72],[1.35,1.4],[1.36,1.98],[1.38,2.52],[2,2.5],[3.1,2.54],[4.88,2.54]]);
  await expect.poll(()=>desk.locator('[data-section]').count()).toBeGreaterThan(count);
  await control('Выбор участка').tap();
  await stroke([[1.37,1.5],[1.87,1.5]]);
  await control('Несущая').tap();
  await expect(control('Несущая')).toHaveAttribute('aria-pressed','true');
  await control('Применить').tap();
  await control('Отменить').tap();
  await expect(desk.locator('[data-section]')).toHaveCount(count);
  await control('Повторить').tap();
  await expect.poll(()=>desk.locator('[data-section]').count()).toBeGreaterThan(count);
  expect(errors).toEqual([]);
} finally {
  await browser.close();
}
