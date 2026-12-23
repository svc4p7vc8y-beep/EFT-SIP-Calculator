import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { houses, contacts, projectCategories } from '../data.js';
import ChannelLinks from '../ChannelLinks.jsx';
import { articles } from './articles.js';
import { selections } from './selections.js';
import { advice } from './projects.js';
import archive from './archive.json';

const readingList = [...selections, ...articles];
const origin = 'https://eftsip.ru';
const byId = Object.fromEntries(houses.map(h => [h.id,h]));
const projectPath = h => '/projects/' + h.id + '.html';
const photo = h => '/site-assets/' + h.image;
const prices = ['oniks','ladoga','lotos','briz'];
const price = n => 'от ' + n.toLocaleString('ru-RU') + ' ₽';
const regions = [
  {
    file: 'sip-moskovskaya-oblast', name: 'Московская область', label: 'Офис в Наро-Фоминске',
    title: 'Дома из СИП-панелей в Московской области', image:'ladoga-render.webp',
    intro: 'Обсудите участок и планировку в офисе ЭФТ в Наро-Фоминске. На встрече можно сравнить проекты с одинаковым числом спален и выбрать, что включить в расчёт.',
    heading: 'Как подготовиться к встрече в Наро-Фоминске',
    text: 'Возьмите схему участка с дорогой, воротами, существующими постройками и размерами свободного места. Если участок в СНТ, укажите, есть ли шлагбаум, ограничения на въезд и узкие повороты. По этим данным обсудим подъезд и разгрузку.',
    example: 'Для узкого участка сравните «Оникс» с корпусом шириной 7 м и «Ладогу» с фасадом 10 м. У обоих домов две спальни. Если нужна третья комната для гостей или работы, посмотрите «Лотос». На схеме оставьте место для крыльца и террасы.',
    related: ['oniks','ladoga','lotos'],
  },
  {
    file: 'sip-kaluzhskaya-oblast', name:'Калужская область', label: 'Производство в Ермолино',
    title: 'Дома из СИП-панелей в Калужской области', image:'briz-render.webp',
    intro: 'ЭФТ производит домокомплекты в Ермолино. Можно выбрать готовую планировку или передать свой эскиз для обсуждения состава комплекта, доставки и сборки на участке.',
    heading: 'Что передать на производство в Ермолино',
    text: 'Если проект уже есть, подготовьте планы этажей с наружными размерами, расположением окон и дверей, видом кровли. Если есть только набросок, укажите желаемое число комнат и ориентир по площади. Для расчёта доставки понадобится населённый пункт и описание последнего участка пути от дороги до места разгрузки.',
    example: 'При заказе комплекта для своей бригады уточните перечень панелей, пиломатериала и крепежа. Например, у «Бриза» окна и двери вынесены за рамки стартовой сметы. В «Лотосе» уже учтены семь окон и входная дверь. Сверьте эти позиции до сравнения цен.',
    related: ['cabin-studio','lotos','briz'],
  },
];
const officeLink = (i) => '/' + regions[i].file + '.html';
const area = h => h.meta.find(t => /м²/.test(t) && !/терраса|крыльцо/i.test(t))?.replace(' по контуру','') || h.meta[0];
function Cards({ids}) {
  return <div className="tiles">{ids.map(id=>{
    const h=byId[id];
    return <a className="tile" href={projectPath(h)} key={id}>
      <img src={photo(h)} alt="" loading="lazy" />
      <div><small>{area(h)} · {h.tag}</small><h3>{h.name} ↗</h3><p>{advice[id][0]}</p></div>
    </a>;
  })}</div>;
}

function Studio({id}) {
  const match=prices.includes(id);
  return <aside className="try-house">
    <div><small>Конструктор ЭФТ · 3D</small><h2>{match ? byId[id].name + ' в 3D' : 'Соберите свой дом'}</h2>
      <p>Выберите один из четырёх домов, примерьте отделку фасада и кровли, сравните стоимость комплекта со сборкой и без неё.</p></div>
    <a className="button primary" href={'/my-house.html'+(match ? '?project='+id : '')}>{match?'Посмотреть в 3D':'Открыть конструктор'} ↗</a>
  </aside>;
}

function Comparison({id}) {
  const [heading, text, tip, next, why] = advice[id];
  const h=byId[next];
  return <div className="project-notes">
    <div><small>На что обратить внимание</small><h2>{heading}</h2><p>{text}</p><p>{tip}</p></div>
    <a className="next-plan" href={projectPath(h)}>
      <img src={photo(h)} loading="lazy" alt="" />
      <div><small>Сравнить проекты ↗</small><p>{why}</p></div>
    </a>
  </div>;
}

function Foot({ showChannels = true }) {
  return <footer className="guide-links">
    <a href="/">ЭФТ</a><a href="/catalog.html">Все проекты</a><a href="/articles.html">Статьи</a>
    {regions.map((r,i)=><a key={r.file} href={officeLink(i)}>{r.name}</a>)}
    <a href="/contacts.html">Контакты</a><a href="/my-house.html">Соберите свой дом ↗</a>
    {showChannels && <ChannelLinks compact />}
  </footer>;
}
export function extras(id) {
  return renderToStaticMarkup(<>{advice[id] && <Comparison id={id}/>}<Studio id={id}/></>);
}
export const foot=renderToStaticMarkup(<Foot/>);
export function projectMeta(h) {
  if (!advice[h.id]) return {title:h.name+' — планировка дома из СИП-панелей, '+area(h)+' | ЭФТ'};
  const size=area(h);
  const title=h.categoryId==='projects' ? 'СИП-дом «'+h.name+'» — '+size+', '+h.tag :
    h.name + (/м²/.test(size)?' — '+size:'')+' — проект и планировка';
  return {title:title+' | ЭФТ',description:h.name+' · '+size+'. '+advice[h.id][0]+'. '+(h.kitPrice?'Домокомплект '+price(h.kitPrice)+'.':'План, фасады и особенности проекта.')};
}
function Json({value}) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{__html:JSON.stringify({'@context':'https://schema.org',...value}).replaceAll('<','\\u003c')}}/>;
}
const organization={'@type':'Organization',name:'ЭФТ',url:origin+'/',telephone:contacts.phones,email:contacts.email,logo:origin+'/site-assets/eft-logo-dark.png'};
export const company=renderToStaticMarkup(<Json value={organization}/>);
export function projectSchema(h,description){
  return renderToStaticMarkup(<Json value={{
    '@type':'WebPage',name:h.name,description,url:origin+projectPath(h),image:origin+photo(h),publisher:organization,
    breadcrumb:{'@type':'BreadcrumbList',itemListElement:[
      ['Главная','/'],['Проекты','/catalog.html'],[h.name,projectPath(h)]
    ].map(([name,path],i)=>({'@type':'ListItem',position:i+1,name,item:origin+path}))}
  }}/>);
}
function Rates({ids = prices, offers = byId}) {
  return <div className="rates">
    <div><span>Проект</span><span>Комплект</span><span>Со сборкой</span></div>
    {ids.map(id=>{const h=offers[id];return <a key={id} href={projectPath(h)+'#price'}>
      <strong>{h.name} ↗ <span>{area(h)}</span></strong>
      <span>{price(h.kitPrice)}</span><span>{price(h.assembledPrice)}</span>
    </a>;})}
    <p>Стартовая цена со сборкой уже включает домокомплект. Нажмите на проект, чтобы проверить состав сметы. Доставку и изменения проекта уточняем по заявке.</p>
  </div>;
}
function Address({i}) {
  const l = contacts.locations[i];
  return <div className="place">
    <small>{l.title}</small><h2>{l.address}</h2>
    <p>Перед поездкой согласуйте время встречи по телефону.</p>
    <div className="actions"><a className="button primary" href={l.route}>Яндекс Карты ↗</a>
      <a className="button secondary" href={'tel:'+contacts.phones[0].replace(/[^+\d]/g,'')}>{contacts.phones[0]}</a></div>
  </div>;
}
function Region({r,i}) {
  return <>
    <div className="editorial">
      <div><h2>{r.heading}</h2><p>{r.text}</p><p>{r.example}</p>
        <a href={i === 0 ? '/sip-doma-naro-fominsk.html' : '/dostavka-domokomplekta-ermolino.html'}>
          {i === 0 ? 'Примерить дом к участку в Наро-Фоминске' : 'Подготовиться к доставке из Ермолино'} ↗
        </a></div><Address i={i}/>
    </div>
    <h2>С чего начать выбор</h2><Cards ids={r.related}/>
    <div className="editorial">
      <div><h2>Стоимость дома со сборкой и без неё</h2><p>Выберите проект в таблице, чтобы проверить состав предложения. В цене со сборкой материалы уже учтены.</p>
      <a href="/cena-domokomplekta.html">Как читать смету ↗</a></div><Rates/>
    </div>
    <a className="button secondary" href="/EFT_client_questionnaire.html">Заполнить анкету по участку ↗</a>
  </>;
}
function Story({a, offers}) {
  const next = readingList.find(item => item.file === a.next);
  return <>
    <div className="reading">
      <nav aria-label="В статье"><small>В статье</small>{a.sections.map(([id,title])=><a href={'#'+id} key={id}>{title}</a>)}{next && <a href="#prices">Сравнить цены</a>}</nav>
      <article>{a.sections.map(([id,title,...paragraphs])=><section key={id} id={id}>
        <h2>{title}</h2>{paragraphs.map(p=><p key={p}>{p}</p>)}{id==='kit' && <Rates/>}
      </section>)}
        {next && <section id="prices">
          <h2>Сколько стоят проекты из подборки</h2>
          <Rates ids={a.related} offers={offers}/>
          <p>Площадь указана по наружному контуру. Для эскизных проектов в предварительную цену не включены терраса, крыльцо, доставка, мебель и отделка.</p>
          <a className="button primary" href="/EFT_client_questionnaire.html">Запросить расчёт ↗</a>
        </section>}
        <a className="button secondary" href="/articles.html">Все статьи ↗</a></article>
    </div>
    <h2>Проекты из статьи</h2><Cards ids={a.related}/>
    {next && <p>Читайте также · <a href={'/'+next.file+'.html'}>{next.title} ↗</a></p>}
  </>;
}
function Library() {
  return <div className="tiles library">{readingList.map(a=>
    <a className="tile" href={'/'+a.file+'.html'} key={a.file}>
      <img src={'/site-assets/'+a.image} alt="" loading="lazy"/>
      <div><small>{a.label}</small><h2>{a.title} ↗</h2><p>{a.intro}</p></div>
    </a>)}</div>;
}

function Catalog() {
  return <><div className="actions">{projectCategories.map(c=><a key={c.id} className="button secondary" href={'#'+c.id}>{c.title}</a>)}
    <a className="button secondary" href="/archive.html">Архив проектов ↗</a></div>
    {projectCategories.map(c=><section key={c.id} id={c.id}><h2>{c.title}</h2><Cards ids={c.projects.map(h=>h.id)}/></section>)}</>;
}
function Archive() {
  return <><a href="/catalog.html">Перейти в актуальный каталог ↗</a>
    <div className="tiles archive">{archive.map(h=>{
      const url=n=>origin+'/images/project/'+h.folder+'/image_0'+n+'.jpg';
      return <section className="tile" id={h.slug} key={h.slug}>
        <a href={url(1)}><img alt={'Проект «'+h.name+'»'} loading="lazy" src={url(1)}/></a>
        <div><small>{h.area} м² · {h.plans.length===2?'2 этажа':'1 этаж'}</small><h2>{h.name}</h2>
          {h.plans.map((n,i)=><a href={url(n)} key={n}>План {i+1}-го этажа ↗</a>)}
          <details><summary>Фасады</summary>{[2,3,4,5].map(n=><a href={url(n)} key={n}>Вид {n-1} ↗</a>)}</details>
          <a href="/catalog.html">Новые проекты ↗</a>
        </div>
      </section>;
    })}</div></>;
}
export function guidePages(consent, projects) {
  const offers = Object.fromEntries(projects.map(h => [h.id, h]));
  // Reuse the published agreement verbatim. Only allow its original text/list markup.
  if (/<(?!\/?(?:p|ul|li)>)/i.test(consent)) throw Error('Unexpected consent markup');
  const pages = [
    {file:'catalog',title:'Проекты домов, бань и построек из СИП-панелей',label:'Каталог ЭФТ',
      intro:'Сравните размеры домов, расположение спален и выходы на террасу. В каждой карточке можно посмотреть фасад, планировку и варианты расчёта.',body:<Catalog/>},
    {file:'articles',title:'Как спланировать строительство дома',label:'Статьи ЭФТ',
      intro:'От выбора комнат до проверки сметы. Разбираем вопросы, с которыми стоит прийти на первую встречу, на примерах домов из каталога ЭФТ.',body:<Library/>},
    ...readingList.map(a=>({...a,story:true,body:<Story a={a} offers={offers}/>})),
    ...regions.map((r,i)=>({...r,body:<Region r={r} i={i}/>})),
    {file:'contacts',title:'Контакты ЭФТ',label:'Связаться с нами',
      intro:'Офис в Наро-Фоминске и производство СИП-панелей в Ермолино. Выберите удобное место встречи или отправьте вопросы о проекте на почту.',
      body:<><div className="actions">{contacts.phones.map(t=><a key={t} className="button secondary" href={'tel:'+t.replace(/[^+\d]/g,'')}>{t}</a>)}
      <a className="button primary" href={'mailto:'+contacts.email}>{contacts.email}</a></div>
      <ChannelLinks/>
      <div className="editorial">{regions.map((r,i)=><div key={r.file}><Address i={i}/><p><a href={officeLink(i)}>{r.title} ↗</a></p></div>)}</div>
      <a href="/#contact">Оставить заявку на сайте ↗</a></>},
    {file:'archive',title:'Архив проектов ЭФТ',label:'Ранние проекты',
      intro:'Планы и фасады прежней коллекции в порядке увеличения площади. Чтобы обсудить возможность адаптации, сообщите название проекта при обращении в ЭФТ.',body:<Archive/>},
    {file:'consent',title:'Соглашение об обработке персональных данных',label:'ЭФТ',
      intro:'Соглашение об обработке персональных данных на сайте eftsip.ru.',body:<article className="legal" dangerouslySetInnerHTML={{__html:consent}}/>},
  ];
  return pages.map(p=>{
    const url=origin+'/'+p.file+'.html';
    const image=origin+'/site-assets/'+(p.image||'hero-evening-v1.webp');
    const title=p.title+' | ЭФТ';
    const legal=p.file==='consent';
    return {file:p.file,index:!legal,html:'<!doctype html>'+renderToStaticMarkup(
      <html lang="ru"><head>
        <meta charSet="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/>
        <title>{title}</title><meta name="description" content={p.intro}/><link rel="canonical" href={url}/>
        <meta property="og:url" content={url}/><meta property="og:title" content={title}/><meta property="og:image" content={image}/>
        <meta property="og:description" content={p.intro}/><meta property="og:type" content={p.story?'article':'website'}/>
        <link rel="icon" href="/icons/eft-favicon.svg"/><link rel="stylesheet" href="/project-page.css?v=channels1"/>
        <Json value={{'@type':p.story?'Article':'WebPage',name:p.title,headline:p.title,url,image,description:p.intro,publisher:organization,...(p.story?{author:organization}:{})}}/>
      </head><body>
        <header><a href="/" aria-label="На главную"><img src="/site-assets/eft-logo-dark.png" alt="ЭФТ"/></a>
          <a className="header-contact" href="tel:+74957459911">{contacts.phones[0]}</a></header>
        <main className="guide">
          <nav className="breadcrumbs"><a href="/">Главная</a> › {p.story && <><a href="/articles.html">Статьи</a> › </>}{p.label}</nav>
          <div className={'lead'+(p.image?' has-photo':'')}><div><small>{p.label}</small><h1>{p.title.replace('СИП-панелей в ', 'СИП‑панелей в ')}</h1>{!legal && <p>{p.intro}</p>}</div>
          {p.image && <img src={image.slice(origin.length)} alt=""/>}</div>
          {p.body}
          {!legal && <Studio id={p.related?.find(id => prices.includes(id))}/>}
        </main><Foot showChannels={p.file !== 'contacts'}/>
      </body></html>)};
  });
}
