import { buildLandingCatalog } from './my-house.mjs';
import {views,interior} from '../src/site/project-views.js';
import { publicProjects } from '../src/site/project-feed.js';
import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { createServer } from 'vite';
import {createDrawing} from '../src/site/studio/drawing.js';
import { estimatePlans } from '../src/site/studio/estimate-plans.js';
import { METRIKA_ID } from '../src/site/analytics.js';

const root = resolve(import.meta.dirname, '..');
const output = resolve(root, 'dist-public');
const siteOrigin = 'https://eftsip.ru';
const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[character]);
const projectUrl = (project) => `${siteOrigin}/projects/${encodeURIComponent(project.id)}.html`;
const money = new Intl.NumberFormat('ru-RU');
const metricaSnippet = `<script>window.ym=window.ym||function(){(ym.a=ym.a||[]).push(arguments)};ym.l=Date.now();ym(${METRIKA_ID},'init',{ssr:true,clickmap:true,trackLinks:true,accurateTrackBounce:true,referrer:document.referrer,url:location.href});</script><script async src="https://mc.yandex.ru/metrika/tag.js?id=${METRIKA_ID}"></script><noscript><div><img src="https://mc.yandex.ru/watch/${METRIKA_ID}" style="position:absolute;left:-9999px" alt=""></div></noscript>`;
const withMetrica = (html) => html.replace('</head>', `${metricaSnippet}</head>`);

function lotosFinishPreview() {
  // Coordinates follow the siding in the supplied facade rendering.
  const siding = 'M48 159L54 98 71 140 84 141 83 249 48 238Z M89 143L336 151 361 168 359 237 89 247Z M365 168L443 168 442 237 365 238Z M452 166L462 165 462 157 497 155 496 231 453 232Z';
  const openings = 'M138 157H190V220H138Z M256 159H306V218H256Z M370 168H410V239H370Z';
  return `<fieldset class="finish-preview" id="siding-preview"><legend>Примерить цвет фасада</legend>
    <div class="finish-options">${[['wood','Медовое дерево'],['graphite','Графит'],['sage','Шалфей']].map(([key,label],i) => `<label><input type="radio" name="finish" value="${key}" ${i === 0 ? 'checked' : ''}><span>${label}</span></label>`).join('')}</div>
    <svg viewBox="0 0 540 360" role="img" aria-label="Лотос в выбранном цвете отделки">
      <defs><mask id="siding"><path d="${siding}" fill="white"/><path d="${openings}" fill="black"/></mask></defs>
      <image href="/site-assets/lotos-render.webp" width="540" height="360"/>
      <rect class="finish-tint" width="540" height="360" mask="url(#siding)"/>
    </svg><small>Визуализация оттенка. Образец отделки согласуем отдельно.</small></fieldset>`;
}

// Same drawing instructions as the editor, serialized for static project pages.
function svgNode(tag, attrs, text) {
  const children = text === undefined ? [] : [escapeHtml(text)];
  return {
    append(...nodes) {children.push(...nodes);},
    prepend(...nodes) {children.unshift(...nodes);},
    setAttribute(key, value) {attrs[key]=value;},
    toString() {
      const properties=Object.entries(attrs).map(([k,v])=>k+'="'+escapeHtml(v)+'"').join(' ');
      return '<'+tag+' '+properties+'>'+children.join('')+'</'+tag+'>';
    }
  };
}
const {catalogPlan}=createDrawing(svgNode);
const plans = estimatePlans();
const byId = new Map(plans.map(p => [p.id, p]));
const assetPath = file => '/site-assets/' + file.split('/').map(encodeURIComponent).join('/');
function projectPlan(project) {
  if (project.albumSheets) return project.albumSheets;
  if (project.usePlanImage) return `<img src="/site-assets/${encodeURIComponent(project.planImage)}" alt="План ${escapeHtml(project.name)}">`;
  return catalogPlan(byId.get(project.id),false).toString();
}

function renderProjectPage(project, guide) {
  const {title, description: customDescription} = guide.projectMeta(project);
  const summary = project.description || project.mood || `Проект ${project.name} от ЭФТ.`;
  const description = customDescription || (summary.length > 155 ? `${summary.slice(0, 152).trimEnd()}…` : summary);
  const imageUrl = siteOrigin + assetPath(project.image);
  const facts = (project.meta || []).map((item) => `<span>${escapeHtml(item)}</span>`).join('');
  const rooms = (project.rooms || []).map((room) => `<li>${escapeHtml(room)}</li>`).join('');
  const highlights = (project.highlights || []).map((item) => `<li>${escapeHtml(item)}</li>`).join('');
  const priceRows = [
    ['Домокомплект', project.kitPrice],
    ['Домокомплект со сборкой', project.assembledPrice],
  ].filter(([, price]) => Number.isFinite(price) && price > 0);
  const costNote = project.estimated
    ? 'Предварительный расчёт по эскизу. Терраса, крыльцо, мебель, доставка и отделка не включены.'
    : (project.quoteDate ? 'Смета от ' + project.quoteDate + '. ' : '') + 'Итоговая стоимость уточняется после согласования проекта и комплектации.';
  const priceSection = priceRows.length ? `<section id="price"><span class="price-project">${escapeHtml(project.name)}</span><h2>${project.estimated ? 'Предварительная стоимость' : 'Стоимость'}</h2><div class="prices">${priceRows.map(([label, price]) => `<div class="price-row"><span>${label}</span><strong>от ${money.format(price)} ₽</strong></div>`).join('')}</div><p class="note">${escapeHtml(costNote)}</p></section>` : `<section id="price"><span class="price-project">${escapeHtml(project.name)}</span><h2>Цена по запросу</h2><p>Рассчитаем после уточнения комплектации и участка.</p></section>`;
  const calculatorLink = '/?plan=' + encodeURIComponent(project.id) + '#house-estimate';
  const discussLink = project.fromStudio ? calculatorLink : '/?project=' + encodeURIComponent(project.id) + '#contact';
  const planSection = project.planImage || project.scheme ? `<section class="gallery"><h2>Планировка</h2>
  <div class="gallery-switch">${views.map((v,i)=>`<button type="button" aria-pressed="${i===2}">${v}</button>`).join('')}</div>
  <div class="gallery-frame"><img hidden loading="lazy" src="${assetPath(project.image)}" alt="${views[0]}"><figure hidden class="original-interior"><img loading="lazy" src="${assetPath(interior(project))}" alt="${views[1]}">${project.upperPlan ? `<figcaption>${project.loft ? "Антресоль" : "Второй этаж"}</figcaption><img loading="lazy" src="${assetPath(project.upperPlan)}" alt="Верхний уровень">` : ""}${project.renderNote ? `<figcaption class="note">${escapeHtml(project.renderNote)}</figcaption>` : ''}</figure><div class="eft-drawing">${project.scheme?`<img src="/site-assets/${project.scheme}" alt="Зонирование">`:projectPlan(project)}</div></div>
  <script>document.querySelectorAll('.gallery-switch button').forEach((b,i,buttons)=>b.onclick=()=>{buttons.forEach((button,j)=>button.setAttribute('aria-pressed',String(i===j)));document.querySelectorAll('.gallery-frame>*').forEach((frame,j)=>frame.hidden=i!==j)})</script>
  <p class="note">${escapeHtml(project.planNote || "Эскиз с примерной расстановкой мебели.")} <a href="${assetPath(interior(project))}" target="_blank" rel="noreferrer">Открыть рендер планировки ↗</a></p>
  ${project.scheme?"":`<a class="button primary" href="${calculatorLink}">${project.albumSheets ? "Запросить расчёт" : "Рассчитать стоимость"}</a>`}</section>` : '';
  return withMetrica(`<!doctype html><html lang="ru"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#244b3b"><title>${escapeHtml(title)}</title><meta name="description" content="${escapeHtml(description)}"><link rel="canonical" href="${projectUrl(project)}"><meta property="og:type" content="website"><meta property="og:locale" content="ru_RU"><meta property="og:site_name" content="ЭФТ"><meta property="og:title" content="${escapeHtml(title)}"><meta property="og:description" content="${escapeHtml(description)}"><meta property="og:url" content="${projectUrl(project)}"><meta property="og:image" content="${imageUrl}"><link rel="icon" href="/icons/eft-logo.png"><link rel="stylesheet" href="/project-page.css?v=channels1">${guide.projectSchema(project,description)}</head><body><header><a href="/" aria-label="ЭФТ — на главную"><img src="/site-assets/eft-logo-dark.png" alt="ЭФТ"></a><a class="header-contact" href="tel:+74957459911">+7 (495) 745-99-11</a></header><main><nav class="breadcrumbs" aria-label="Навигация"><a href="/">Главная</a><span>›</span><a href="${project.fromStudio ? '/#house-estimate' : '/catalog.html#'+escapeHtml(project.categoryId)}">${escapeHtml(project.category)}</a><span>›</span><span aria-current="page">${escapeHtml(project.name)}</span></nav><article><div class="project-hero"><div><span class="eyebrow">${escapeHtml(project.category)}</span><h1>${escapeHtml(project.name)}</h1><p>${escapeHtml(summary)}</p><div class="facts">${facts}</div><div class="actions"><a class="button primary" href="${discussLink}">Обсудить проект</a><a class="button secondary" href="/EFT_client_questionnaire.html">Заполнить анкету</a></div></div><div style="view-transition-name:photo-${escapeHtml(project.id)}">${project.id === 'lotos' ? lotosFinishPreview() : `<img src="${assetPath(project.image)}" alt="Проект ${escapeHtml(project.name)} — фасад">`}</div></div><div class="content-grid"><div>${planSection}${rooms ? `<section><h2>Помещения</h2><ul>${rooms}</ul></section>` : ''}</div><div>${priceSection}${highlights ? `<section><h2>Особенности проекта</h2><ul>${highlights}</ul></section>` : ''}${project.included ? `<section><h2>Базовая комплектация</h2><p>${escapeHtml(project.included)}</p></section>` : ''}</div></div>${guide.extras(project.id)}</article></main>${guide.foot}</body></html>`);
}
const server = await createServer({
  configFile: resolve(root, 'vite.public.config.js'),
  server: { middlewareMode: true },
  appType: 'custom',
  logLevel: 'error',
});

try {
  const { default: Site } = await server.ssrLoadModule('/src/site/Site.jsx');
  const guide = await server.ssrLoadModule('/src/site/guide/Pages.jsx');
  const projects = publicProjects(plans);
  const pages = guide.guidePages(await readFile(resolve(root,'src/site/guide/consent.html'),'utf8'), projects);
  for (const page of pages) {
    await writeFile(resolve(output,page.file+'.html'),withMetrica(page.html));
  }
  const { houses } = await server.ssrLoadModule('/src/site/data.js');
  const markup = renderToString(createElement(Site));
  if (markup.includes('src="/src/')) throw new Error('Public markup references a development asset');
  const indexPath = resolve(output, 'index.html');
  const index = await readFile(indexPath, 'utf8');
  if (!index.includes('<div id="root"></div>') || !markup.includes('<h1')) {
    throw new Error('Public site prerendering did not produce the expected page');
  }
  await writeFile(indexPath, withMetrica(index.replace('</head>',guide.company+'</head>').replace('<div id="root"></div>', () => `<div id="root">${markup}</div>`)));
  const catalog = await buildLandingCatalog(plans, output);
  const { default: Landing } = await server.ssrLoadModule('/src/site/my-house/Landing.jsx');
  const landingPath = resolve(output, 'my-house.html');
  const html = await readFile(landingPath, 'utf8');
  // Vite's SSR module exposes the source path, including in React's preload link.
  const forest = (await readdir(resolve(output,'assets'))).find(file=>/^forest-summer-[\w-]+\.webp$/.test(file));
  if (!forest) throw Error('Missing built landscape for the 3D landing');
  const landing = renderToString(createElement(Landing, {catalog}))
    .replaceAll('/src/react/export/showcase/landscapes/forest-summer.webp','./assets/'+forest);
  if (landing.includes('"/src/')) throw Error('Landing references a development asset');
  const payload = JSON.stringify(catalog).replaceAll('<','\\u003c');
  await writeFile(landingPath, withMetrica(html.replace('<div id="root"></div>', () =>
    `<div id="root">${landing}</div><script type="application/json" id="landing-data">${payload}</script>`)));
  const questionnairePath = resolve(output, 'EFT_client_questionnaire.html');
  await writeFile(questionnairePath, withMetrica(await readFile(questionnairePath, 'utf8')));
  await writeFile(resolve(output, 'robots.txt'), 'User-agent: *\nAllow: /\n\nSitemap: https://eftsip.ru/sitemap.xml\n');
  await writeFile(resolve(output, 'yandex_614408f82b2407b4.html'), '<html><head><meta http-equiv="Content-Type" content="text/html; charset=UTF-8"></head><body>Verification: 614408f82b2407b4</body></html>');
  const ids = new Set();
  await mkdir(resolve(output, 'projects'), { recursive: true });
  const { AlbumSheet } = await server.ssrLoadModule('/src/site/studio/AlbumDrawing.jsx');
  for (const project of projects) {
    const hash = createHash('sha256');
    for (const file of [project.image, project.plan, project.upperPlan].filter(Boolean)) {
      hash.update(await readFile(resolve(output, 'site-assets', file)));
    }
    project.revision = hash.digest('hex').slice(0, 16);
  }
  await writeFile(resolve(output, 'projects/catalog.json'), JSON.stringify({ version: 1, projects }));
  const styles = await Promise.all(['project-page.css','studio/drawing.css','guide/pages.css','channel-links.css'].map(file=>readFile(resolve(root,'src/site',file),'utf8')));
  await writeFile(resolve(output, 'project-page.css'),styles.join('\n'));
  for (const entry of projects) {
    const plan = byId.get(entry.id);
    const house = houses.find(h => h.id === entry.id);
    const project = house ? { ...house, ...entry } : {
      ...entry, fromStudio: true, category: 'Планировки домов', categoryId: 'house-estimate',
      description: entry.desc || 'Эскиз № ' + entry.number + ' · ' + entry.tag,
      meta: [...new Set([...entry.meta,entry.tag])], planImage: entry.plan,
    };
    if (!/^[a-z0-9-]+$/.test(project.id) || ids.has(project.id)) {
      throw new Error(`Invalid or duplicate project ID: ${project.id}`);
    }
    ids.add(project.id);
    if (plan?.album) {
      const sheets = [];
      for (let floor = 0; floor < plan.levelCount; floor++) {
        const file = 'site-assets/studio/album/' + plan.number + (floor ? 'b' : '') + '.json';
        const data = JSON.parse(await readFile(resolve(output, file), 'utf8'));
        const label = floor ? (plan.loft ? 'Антресоль' : 'Второй этаж') : 'Первый этаж';
        sheets.push((plan.levelCount > 1 ? '<p>' + label + '</p>' : '') + renderToString(createElement(AlbumSheet, {
          plan, data, floor, show: { names: true, furniture: true, terrace: true },
        })));
      }
      project.albumSheets = sheets.join('');
    }
    await writeFile(resolve(output, 'projects', `${project.id}.html`), renderProjectPage(project,guide));
  }
  await writeFile(resolve(output,'projects/dom-14x11.html'), '<!doctype html><meta charset="utf-8"><link rel="canonical" href="https://eftsip.ru/projects/briz.html"><meta http-equiv="refresh" content="0;url=/projects/briz.html"><a href="/projects/briz.html">Бриз</a>');
  const urls = [siteOrigin + '/', siteOrigin + '/my-house.html', `${siteOrigin}/EFT_client_questionnaire.html`, ...houses.map(projectUrl),
    ...pages.filter(p=>p.index).map(p=>siteOrigin+'/'+p.file+'.html')];
  await writeFile(resolve(output, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((url) => `  <url><loc>${escapeHtml(url)}</loc></url>`).join('\n')}\n</urlset>\n`);
} finally {
  await server.close();
}
