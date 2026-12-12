import {views,interior} from '../src/site/project-views.js';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { createServer } from 'vite';
import {createDrawing} from '../src/site/studio/drawing.js';
import {library,startPlan} from '../src/site/studio/library.js';
import {initialise} from '../src/site/studio/edit.js';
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
  const finishes=[['graphite','Графит','eft-lotos-house.webp'],['wood','Медовое дерево','eft-lotos-wood-house.webp'],['sage','Шалфей','eft-lotos-sage-house.webp']];
  return `<fieldset class="finish-preview" id="siding-preview"><legend>Примерить цвет фасада</legend>
    <div class="finish-options">${finishes.map(([key,label],i)=>`<label><input type="radio" name="finish" value="${key}" ${i===0?'checked':''}>${label}</label>`).join('')}</div>
    <img src="/site-assets/${finishes[0][2]}" alt="Лотос · Графит">
    <script>const finishes=${JSON.stringify(finishes)};document.querySelectorAll('.finish-options input').forEach((input,i)=>input.onchange=()=>{const img=document.querySelector('.finish-preview img');img.src='/site-assets/'+finishes[i][2];img.alt='Лотос · '+finishes[i][1]})</script>
    <small>Цвет показан ориентировочно. Образец согласуем отдельно.</small></fieldset>`;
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
function projectPlan(project) {
  const template=library.find(t=>t.project?.id===project.id);
  return catalogPlan(initialise(startPlan(template)),false).toString();
}

function renderProjectPage(project) {
  const title = `${project.name} — проект ${project.tag || 'постройки'} из СИП-панелей | ЭФТ`;
  const summary = project.description || project.mood || `Проект ${project.name} от ЭФТ.`;
  const description = summary.length > 155 ? `${summary.slice(0, 152).trimEnd()}…` : summary;
  const imageUrl = `${siteOrigin}/site-assets/${encodeURIComponent(project.image)}`;
  const facts = (project.meta || []).map((item) => `<span>${escapeHtml(item)}</span>`).join('');
  const rooms = (project.rooms || []).map((room) => `<li>${escapeHtml(room)}</li>`).join('');
  const highlights = (project.highlights || []).map((item) => `<li>${escapeHtml(item)}</li>`).join('');
  const priceRows = [
    ['Домокомплект', project.kitPrice],
    ['Домокомплект со сборкой', project.assembledPrice],
  ].filter(([, price]) => Number.isFinite(price) && price > 0);
  const priceSection = priceRows.length ? `<section><h2>Стоимость</h2><div class="prices">${priceRows.map(([label, price]) => `<div class="price-row"><span>${label}</span><strong>от ${money.format(price)} ₽</strong></div>`).join('')}</div><p class="note">Смета от ${escapeHtml(project.quoteDate)}. Итоговая стоимость уточняется после согласования проекта и комплектации.</p></section>` : `<section><h2>Стоимость</h2><p>Рассчитаем после уточнения комплектации и участка.</p></section>`;
  const planSection = project.planImage || project.scheme ? `<section class="gallery"><h2>Планировка</h2>
  <div class="gallery-switch">${views.map((v,i)=>`<button type="button" aria-pressed="${i===2}">${v}</button>`).join('')}</div>
  <div class="gallery-frame"><img hidden loading="lazy" src="/site-assets/${encodeURIComponent(project.image)}" alt="${views[0]}"><img hidden loading="lazy" src="/site-assets/${encodeURIComponent(interior(project))}" alt="${views[1]}"><div class="eft-drawing">${project.scheme?`<img src="/site-assets/${project.scheme}" alt="Зонирование">`:projectPlan(project)}</div></div>
  <script>document.querySelectorAll('.gallery-switch button').forEach((b,i,buttons)=>b.onclick=()=>{buttons.forEach((button,j)=>button.setAttribute('aria-pressed',String(i===j)));document.querySelectorAll('.gallery-frame>*').forEach((frame,j)=>frame.hidden=i!==j)})</script>
  <p class="note">${escapeHtml(project.planNote || "Эскиз с примерной расстановкой мебели.")} <a href="/site-assets/${encodeURIComponent(interior(project))}" target="_blank" rel="noreferrer">Открыть 3D-вид ↗</a></p>
  ${project.scheme?"":`<a class="button primary" href="/?plan=${encodeURIComponent(project.id)}#house-estimate">Рассчитать стоимость</a>`}</section>` : '';
  return withMetrica(`<!doctype html><html lang="ru"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#244b3b"><title>${escapeHtml(title)}</title><meta name="description" content="${escapeHtml(description)}"><link rel="canonical" href="${projectUrl(project)}"><meta property="og:type" content="website"><meta property="og:locale" content="ru_RU"><meta property="og:site_name" content="ЭФТ"><meta property="og:title" content="${escapeHtml(title)}"><meta property="og:description" content="${escapeHtml(description)}"><meta property="og:url" content="${projectUrl(project)}"><meta property="og:image" content="${imageUrl}"><link rel="icon" href="/icons/eft-logo.png"><link rel="stylesheet" href="/project-page.css?v=graphite-continuous"></head><body><header><a href="/" aria-label="ЭФТ — на главную"><img src="/site-assets/eft-logo-dark.png" alt="ЭФТ"></a><a class="header-contact" href="tel:+74957459911">+7 (495) 745-99-11</a></header><main><nav class="breadcrumbs" aria-label="Навигация"><a href="/">Главная</a><span>›</span><a href="/#${escapeHtml(project.categoryId)}">${escapeHtml(project.category)}</a><span>›</span><span aria-current="page">${escapeHtml(project.name)}</span></nav><article><div class="project-hero"><div><span class="eyebrow">${escapeHtml(project.category)}</span><h1>${escapeHtml(project.name)}</h1><p>${escapeHtml(summary)}</p><div class="facts">${facts}</div><div class="actions"><a class="button primary" href="/?project=${encodeURIComponent(project.id)}#contact">Обсудить проект</a><a class="button secondary" href="/EFT_client_questionnaire.html">Заполнить анкету</a></div></div><div style="view-transition-name:photo-${escapeHtml(project.id)}">${project.id === 'lotos' ? lotosFinishPreview() : `<img src="/site-assets/${encodeURIComponent(project.image)}" alt="Проект ${escapeHtml(project.name)} — фасад">`}</div></div><div class="content-grid"><div>${planSection}${rooms ? `<section><h2>Помещения</h2><ul>${rooms}</ul></section>` : ''}</div><div>${priceSection}${highlights ? `<section><h2>Особенности проекта</h2><ul>${highlights}</ul></section>` : ''}${project.included ? `<section><h2>Базовая комплектация</h2><p>${escapeHtml(project.included)}</p></section>` : ''}</div></div></article></main><footer>ЭФТ · Московская и Калужская области · <a href="/">Все проекты</a></footer></body></html>`);
}
const server = await createServer({
  configFile: resolve(root, 'vite.public.config.js'),
  server: { middlewareMode: true },
  appType: 'custom',
  logLevel: 'error',
});

try {
  const { default: Site } = await server.ssrLoadModule('/src/site/Site.jsx');
  const { houses } = await server.ssrLoadModule('/src/site/data.js');
  const markup = renderToString(createElement(Site));
  const indexPath = resolve(output, 'index.html');
  const index = await readFile(indexPath, 'utf8');
  if (!index.includes('<div id="root"></div>') || !markup.includes('<h1')) {
    throw new Error('Public site prerendering did not produce the expected page');
  }
  await writeFile(indexPath, withMetrica(index.replace('<div id="root"></div>', `<div id="root">${markup}</div>`)));
  const questionnairePath = resolve(output, 'EFT_client_questionnaire.html');
  await writeFile(questionnairePath, withMetrica(await readFile(questionnairePath, 'utf8')));
  await writeFile(resolve(output, 'robots.txt'), 'User-agent: *\nAllow: /\n\nSitemap: https://eftsip.ru/sitemap.xml\n');
  await writeFile(resolve(output, 'yandex_614408f82b2407b4.html'), '<html><head><meta http-equiv="Content-Type" content="text/html; charset=UTF-8"></head><body>Verification: 614408f82b2407b4</body></html>');
  const ids = new Set();
  await mkdir(resolve(output, 'projects'), { recursive: true });
  const styles = await Promise.all(['project-page.css','studio/drawing.css'].map(file=>readFile(resolve(root,'src/site',file),'utf8')));
  await writeFile(resolve(output, 'project-page.css'),styles.join('\n'));
  for (const project of houses) {
    if (!/^[a-z0-9-]+$/.test(project.id) || ids.has(project.id)) {
      throw new Error(`Invalid or duplicate project ID: ${project.id}`);
    }
    ids.add(project.id);
    await writeFile(resolve(output, 'projects', `${project.id}.html`), renderProjectPage(project));
  }
  await writeFile(resolve(output,'projects/dom-14x11.html'), '<!doctype html><meta charset="utf-8"><link rel="canonical" href="https://eftsip.ru/projects/briz.html"><meta http-equiv="refresh" content="0;url=/projects/briz.html"><a href="/projects/briz.html">Бриз</a>');
  const urls = [siteOrigin + '/', `${siteOrigin}/EFT_client_questionnaire.html`, ...houses.map(projectUrl)];
  await writeFile(resolve(output, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((url) => `  <url><loc>${escapeHtml(url)}</loc></url>`).join('\n')}\n</urlset>\n`);
} finally {
  await server.close();
}
