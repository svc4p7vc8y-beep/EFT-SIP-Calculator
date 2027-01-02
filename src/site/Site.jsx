import { albumPlans } from './studio/album.js';
import {views,interior} from './project-views.js';
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  Check,
  Menu,
  MessageCircle,
  Phone,
  X,
} from "lucide-react";
import { asset, contacts, houses, projectCategories } from "./data.js";
import Panels from "./Panels.jsx";
import WalkHero from "./walk/WalkHero.jsx";
import Escrow from "./Escrow.jsx";
import Locations from "./Locations.jsx";
import ChannelLinks from "./ChannelLinks.jsx";
import { AnimatedLogo, ScrollProgress, useSiteMotion, insideTour } from "./Motion.jsx";
import { recordPublicVisit, submitPublicIntake } from "../shared/team-api.js";
import { formatRussianPhone, isValidRussianPhone } from "../shared/phone.js";
import { trackLeadSubmission } from "./analytics.js";

import "./studio/launcher.css";
import "./guide/home.css";

const AlbumSheet = lazy(() => import("./studio/AlbumDrawing.jsx"));
const CatalogPlan = lazy(() => import("./studio/CatalogPlan.jsx"));
const Studio = lazy(() => import("./studio/Studio.jsx"));
const ProjectDialog = lazy(() => import("./ProjectDialog.jsx"));
const nav = [
  ["projects", "Проекты"],
  ["garages", "Постройки"],
  ["panels", "СИП и товары"],
  ["technology", "Технология"],
  ["contact", "Контакты"],
];
const projectPriceFormat = new Intl.NumberFormat('ru-RU');

function projectCountLabel(count) {
  const lastTwo = count % 100;
  const last = count % 10;
  const noun = lastTwo >= 11 && lastTwo <= 14
    ? "проектов"
    : last === 1
      ? "проект"
      : last >= 2 && last <= 4
        ? "проекта"
        : "проектов";
  return `${count} ${noun} в подборке`;
}

const albumCategory = {
  id: 'new-plans', number: '3D', eyebrow: 'Новая коллекция', title: 'Планировки домов',
  accent: 'От студии до двух этажей.',
  description: `${albumPlans.length} эскизов с мебелью от 37 до 184 м². Откройте дом, чтобы посмотреть каждый этаж и указать свои размеры для расчёта.`,
  projects: albumPlans.map(p => ({...p, name: '№ ' + p.number + ' · ' + p.title, mood: p.heading,
    image: p.front, interior: p.inside, meta: ['≈ ' + p.area + ' м²', p.levelsLabel, p.bedrooms], description: p.desc})),
};
const collections = [projectCategories[0], albumCategory, ...projectCategories.slice(1)];

function ProjectCard({ project, onOpen, index = 0 }) {
  const [view, setView] = useState(0);
  const hasQuote = Number.isFinite(project.kitPrice) && Number.isFinite(project.assembledPrice);
  const hasPrice = typeof project.price === 'number' && Number.isFinite(project.price) && project.price > 0;
  const priceLabel = hasQuote
    ? `Домокомплект от ${projectPriceFormat.format(project.kitPrice)} ₽, со сборкой от ${projectPriceFormat.format(project.assembledPrice)} ₽`
    : hasPrice ? `${projectPriceFormat.format(project.price)} ₽` : 'Узнать цену';
  return (
    <div className="house-card-shell">
    {(project.album || project.planImage || project.scheme) && <div className="card-views" role="group" aria-label={`Вид проекта ${project.name}`}>
      {views.map((label, i) => <button key={label} aria-pressed={view === i}
        onClick={() => setView(i)}>{label}</button>)}
    </div>}
    <button
      className="house-card motion-card"
      style={{ "--reveal-index": index }}
      aria-label={`Открыть проект ${project.name}. ${priceLabel}`}
      onPointerEnter={() => import("./ProjectDialog.jsx")}
      onFocus={() => import("./ProjectDialog.jsx")}
      onClick={() => onOpen({...project, initialView:view})}
    >
      <div style={{ viewTransitionName: `photo-${project.id}` }} className={view === 2 ? "house-image plan-preview" : view === 1 ? "house-image interior-preview" : "house-image"}>
        {view === 2 ? project.album ? <Suspense fallback={null}><AlbumSheet plan={project} floor={0} show={{names:true, furniture:true, terrace:true}} /></Suspense> : project.usePlanImage ? <img src={asset(project.planImage)} alt={"План · "+project.name}/> : project.scheme ? <img src={asset(project.scheme)} alt={"Зонирование · "+project.name}/> : <Suspense fallback={null}><CatalogPlan house={project} compact /></Suspense> :
          <img loading="lazy" src={asset(view === 1 ? interior(project) : project.image)} alt={`${views[view]} · ${project.name}`} />}
        <span className="view-label">
          {project.scheme?"Пример зонирования":"Фасад и планировка"}
          <ArrowUpRight size={18} />
        </span>
        <span className="house-open">
          <ArrowUpRight />
        </span>
      </div>
      <div className="house-caption">
        <div>
          <h3>{project.name}</h3>
          <span>{view === 1 && project.renderNote ? 'Исходный вариант планировки' : project.mood}</span>
        </div>
        <span className="house-tag">{project.tag}</span>
      </div>
      <div className="house-meta">
        {project.meta.map((item) => (
          <span key={item}>{item}</span>
        ))}
      </div>
      {project.description ? <p className="house-summary">{project.description}</p> : null}
      {project.included ? <p className="house-included"><strong>Что входит:</strong> {project.included}</p> : project.highlights?.length ? <span className="house-feature">{project.highlights[0]}</span> : null}
      {hasQuote ? (
        <div className="house-card-bottom house-card-bottom-quoted">
          <div className="house-price-lines">
            <div><span>Домокомплект</span><strong>от {projectPriceFormat.format(project.kitPrice)} ₽</strong></div>
            <div><span>Домокомплект со сборкой</span><strong>от {projectPriceFormat.format(project.assembledPrice)} ₽</strong></div>
          </div>
          <small>Смета от {project.quoteDate}. Итог уточняется по проекту.</small>
          <span className="house-card-action">Подробнее <ArrowUpRight size={16} /></span>
        </div>
      ) : (
        <div className="house-card-bottom">
          <span className="house-price-caption">Стоимость проекта</span>
          <strong className={hasPrice ? 'house-price' : 'house-price house-price-inquiry'}>{priceLabel}</strong>
          <span className="house-card-action">Подробнее <ArrowUpRight size={16} /></span>
        </div>
      )}
    </button>
    {project.album ? <a className="house-page-link" href={`?plan=${project.id}#house-estimate`}>План и размеры <ArrowUpRight size={16}/></a> : <a className="house-page-link" href={`/projects/${encodeURIComponent(project.id)}.html`}>
      Страница проекта <ArrowUpRight size={16} aria-hidden="true" />
    </a>}
    </div>
  );
}

function PriceComparison({ projects }) {
  const [ids, setIds] = useState(() => projects.slice(0, 2).map(project => project.id));
  const rows = [
    ['Размеры и площадь', p => p.areaLabel || p.meta.join(' · ')],
    ['Особенности', p => p.tag],
    ['Домокомплект', p => p.kitPrice],
    ['Со сборкой', p => p.assembledPrice],
  ];
  return <details className="price-comparison">
    <summary>Сравнить дома</summary>
    <table><thead><tr>{ids.map((id, index) => <th key={index}>
      <select aria-label={`Дом ${index + 1} для сравнения`} value={id}
        onChange={event => setIds(ids.map((value, i) => i === index ? event.target.value : value))}>
        {projects.map(p => <option key={p.id} value={p.id} disabled={ids[1 - index] === p.id}>{p.name}</option>)}
      </select></th>)}</tr></thead>
      <tbody>{rows.map(([label, read]) => <tr key={label}>{ids.map(id => {
        const value = read(projects.find(p => p.id === id));
        return <td key={id}><small>{label}</small>{typeof value === 'number' ? `от ${projectPriceFormat.format(value)} ₽` : value || 'По запросу'}</td>;
      })}</tr>)}</tbody></table>
  </details>;
}

function ProjectCollection({ category, expanded, onOpen, onToggle }) {
  const visibleCount = category.id === 'projects' || category === albumCategory ? 3 : 2;
  const firstProjects = category.projects.slice(0, visibleCount);
  const moreProjects = category.projects.slice(visibleCount);
  const extraId = `${category.id}-more`;
  return (
    <section
      className={
        expanded
          ? "section projects-section project-collection is-expanded"
          : "section projects-section project-collection"
      }
      id={category.id}
      data-reveal
    >
      <div className="section-heading collection-heading">
        <div>
          <span className="section-number">
            {category.number} / {category.eyebrow}
          </span>
          <h2>
            {category.title}.<br />
            <span className="muted">{category.accent}</span>
          </h2>
        </div>
        <p>{category.description}</p>
      </div>
      {category.id === 'projects' && <PriceComparison projects={category.projects} />}
      <div className="catalog-toolbar">
        <span className="collection-count">
          {projectCountLabel(category.projects.length)}
        </span>
      </div>
      <div className="houses-grid">
        {firstProjects.map((project, index) => (
          <ProjectCard
            key={project.id}
            project={project}
            index={index}
            onOpen={(item) => onOpen({ ...item, category: category.title })}
          />
        ))}
      </div>
      <div
        className="expanded-projects"
        id={extraId}
        aria-hidden={!expanded}
        inert={!expanded}
      >
        <div className="houses-grid extra-houses-grid">
          {(expanded || category !== albumCategory) && moreProjects.map((project, index) => (
            <ProjectCard
              key={project.id}
              project={project}
              index={index + visibleCount}
              onOpen={(item) => onOpen({ ...item, category: category.title })}
            />
          ))}
        </div>
      </div>
      <button
        className="collection-open collection-open-bottom"
        aria-expanded={expanded}
        aria-controls={extraId}
        onClick={() => onToggle(category.id)}
      >
        <span>{expanded ? "Свернуть раздел" : "Показать весь раздел"}</span>
        {!expanded ? <small>{projectCountLabel(category.projects.length).replace(' в подборке', '')}</small> : null}
        <ArrowDown className={expanded ? "turn-up" : undefined} size={21} aria-hidden="true" />
      </button>
      <p className="catalog-note">
        Демонстрационные эскизы: размеры, состав и стоимость уточняются после
        обсуждения задачи.
      </p>
    </section>
  );
}

function Contact({ cart, selection, setSelection, estimateSummary, setEstimateSummary }) {
  const [submission, setSubmission] = useState({ status: "idle", message: "" });
  const house = houses.find(h=>h.planImage&&(selection===h.name||selection.startsWith(h.name+' · ')));
  async function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const request = {
      format: "eft-site-inquiry",
      version: 1,
      createdAt: new Date().toISOString(),
      name: values.get("name").trim(),
      phone: formatRussianPhone(values.get("phone")),
      project: selection,
      products: cart,
      comment: [estimateSummary?.summary, values.get("comment").trim()].filter(Boolean).join("\n\n"),
    };
    setSubmission({ status: "sending", message: "Отправляем заявку…" });
    try {
      const payload=house||estimateSummary
        ? (await import('./studio/inquiry.js')).layoutInquiry(request,house,estimateSummary?.plan,values.get('consent')==='on')
        : request;
      const result = await submitPublicIntake(payload);
      trackLeadSubmission();
      setSubmission(result.mailAccepted
        ? { status: "sent", message: `Заявка ${result.number} отправлена менеджеру; уведомление направлено на рабочую почту.` }
        : { status: "warning", message: `Заявка ${result.number} сохранена, но уведомление на почту не отправлено. Менеджер увидит её в калькуляторе.` });
      form.reset();
      setEstimateSummary("");
      setSelection("");
    } catch (error) {
      setSubmission({ status: "error", message: `Не удалось отправить: ${error.message}` });
    }
  }
  return (
    <section id="contact" className="contact-section" data-reveal>
      <div className="contact-image">
        <img
          data-parallax
          loading="lazy"
          src={asset("family.webp")}
          alt="Светлый дом с террасой — визуализация"
        />
        <div>
          <span className="brand-on-photo">
            <img src={asset("eft-logo.webp")} alt="ЭФТ" />
          </span>
          <p>
            Большие планы.
            <br />
            Своя история.
          </p>
        </div>
      </div>
      <div className="contact-content">
        <span className="section-number">06 / Следующий шаг</span>
        <h2>
          Начнём
          <br />с вашего дома.
        </h2>
        <p>
          Расскажите, что вы задумали.
          <br />
          Сохраните пожелания и выбранные товары в одну заявку.
        </p>
        <form onSubmit={submit} onChange={() => submission.status !== "idle" && setSubmission({ status: "idle", message: "" })}>
          <label className="field">
            Интересующий проект
            <select
              value={selection}
              onChange={(event) => {setEstimateSummary("");setSelection(event.target.value)}}
            >
              <option value="">Помогите выбрать</option>
              {selection &&
                !houses.some((house) => house.name === selection) &&
                selection !== "Только СИП-панели" && (
                  <option>{selection}</option>
                )}
              {houses.map((house) => (
                <option key={house.id}>{house.name}</option>
              ))}
              <option>Только СИП-панели</option>
            </select>
          </label>
          <div className="form-row">
            <label className="field">
              Ваше имя
              <input
                name="name"
                autoComplete="name"
                required
                maxLength="100"
                pattern=".*\S.*"
                placeholder="Как к вам обращаться"
              />
            </label>
            <label className="field">
              Телефон
              <input
                name="phone"
                type="tel"
                autoComplete="tel"
                required
                inputMode="tel"
                maxLength="18"
                pattern="\+7 \([3-9]\d{2}\) \d{3}-\d{2}-\d{2}"
                title="Введите полный российский номер: +7 (___) ___-__-__"
                placeholder="+7 (___) ___-__-__"
                onInput={(event) => {
                  event.currentTarget.value = formatRussianPhone(event.currentTarget.value);
                  event.currentTarget.setCustomValidity(
                    isValidRussianPhone(event.currentTarget.value) ? "" : "Введите полный российский номер",
                  );
                }}
              />
            </label>
          </div>
          <label className="field">
            Пожелания
            <textarea
              name="comment"
              rows="2"
              maxLength="3000"
              placeholder="Участок, планировка, комплектация…"
            />
          </label>
          {estimateSummary && <p className="sample-note">{estimateSummary.summary} <button type="button" className="text-link" onClick={() => {setEstimateSummary("");setSelection("")}}>Убрать расчёт</button></p>}
          {cart.length > 0 && (
            <p className="request-count">
              В заявке: {cart.reduce((total, item) => total + item.quantity, 0)}{" "}
              шт. · {cart.length} поз.
            </p>
          )}
          {(house||estimateSummary)&&<div className="layout-consent">
            <small>{estimateSummary?.plan?.album?'Для расчёта выбран эскиз':estimateSummary?'Прикреплён ваш вариант планировки':'Прикреплён базовый план'} · {estimateSummary?.plan.title || house?.name}</small>
            <label><input type="checkbox" name="consent" required />Согласен на обработку имени и телефона для связи по заявке и передачу планировки специалисту ЭФТ.</label>
          </div>}
          <button className="btn primary" type="submit" disabled={submission.status === "sending"}>
            {submission.status === "sending" ? "Отправляем…" : "Отправить заявку"}
            <ArrowUpRight size={18} />
          </button>
          <small className="sample-note">
            Заявка попадёт в закрытое рабочее пространство ЭФТ. Калькулятор клиенту не открывается.
          </small>
          <div role="status" className={`feedback ${submission.status}`}>
            {submission.message && <><Check size={16} />{submission.message}</>}
          </div>
        </form>
        <a className="text-link" href="./EFT_client_questionnaire.html">
          Заполнить подробную анкету
          <ArrowUpRight size={18} />
        </a>
      </div>
    </section>
  );
}

export default function Site() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeNav, setActiveNav] = useState("");
  const [activeProject, setActiveProject] = useState(null);
  const [expandedCategory, setExpandedCategory] = useState(null);
  const [cart, setCart] = useState([]);
  const [selection, setSelection] = useState("");
  const [estimateSummary, setEstimateSummary] = useState("");
  const [studioRequest, setStudioRequest] = useState(null);
  const [studioLoaded, setStudioLoaded] = useState(false);
  const studioPlaceholder = <div className="estimate-placeholder" role="status">Загружаем планировки…</div>;
  useEffect(() => {
    if (!window.IntersectionObserver) {
      setStudioLoaded(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setStudioLoaded(true);
        observer.disconnect();
      }
    }, { rootMargin: "240px" });
    observer.observe(document.getElementById("house-estimate"));
    return () => observer.disconnect();
  }, []);
  function openStudio(project = null, view = 1) {
    setActiveProject(null);
    setStudioRequest({ project, view });
  }
  useEffect(()=>{
    const fromLink=()=>{if(location.hash==='#house-estimate')openStudio(new URLSearchParams(location.search).get('plan'));};
    fromLink();
    window.addEventListener('hashchange',fromLink);
    return ()=>window.removeEventListener('hashchange',fromLink);
  },[]);
  useEffect(() => {
    const projectId = new URLSearchParams(window.location.search).get('project');
    const project = houses.find((item) => item.id === projectId);
    if (project) setSelection(project.name);
  }, []);
  const [maxChatUrl, setMaxChatUrl] = useState("");
  const lastMaxClick = useRef(0);
  function reportMaxClick() {
    if (!["eftsip.ru", "www.eftsip.ru"].includes(location.hostname)) return;
    const now = Date.now();
    if (now - lastMaxClick.current < 60000) return;
    lastMaxClick.current = now;
    // Let the browser open MAX immediately, even if CRM is unavailable.
    fetch("https://crm.eftsip.ru/api/api.php?action=connectors.max.click", {
      method: "POST", credentials: "omit", keepalive: true, referrerPolicy: "origin",
    }).then(response => {
      if (!response.ok) lastMaxClick.current = 0;
    }).catch(() => { lastMaxClick.current = 0; });
  }
  useEffect(() => {
    const controller = new AbortController();
    fetch("https://crm.eftsip.ru/api/api.php?action=connectors.max.public", { signal: controller.signal, credentials: "omit" })
      .then((response) => response.ok ? response.json() : null)
      .then((result) => { if (result?.enabled && /^https:\/\/max\.ru\/[A-Za-z0-9_.%-]+\?start=eftsip-website$/.test(result.url || "")) setMaxChatUrl(result.url); })
      .catch(() => {});
    return () => controller.abort();
  }, []);
  function discuss(project,estimate="") {
    setEstimateSummary(estimate);
    setSelection(project);
    setActiveProject(null);
    requestAnimationFrame(() =>
      document
        .getElementById("contact")
        .scrollIntoView({
          behavior: window.matchMedia("(prefers-reduced-motion: reduce)")
            .matches
            ? "instant"
            : "smooth",
        }),
    );
  }
  function toggleCategory(categoryId) {
    const closing = expandedCategory === categoryId;
    setExpandedCategory(closing ? null : categoryId);
    if (closing)
      setTimeout(
        () =>
          document
            .getElementById(categoryId)
            ?.scrollIntoView({
              behavior: window.matchMedia("(prefers-reduced-motion: reduce)")
                .matches
                ? "instant"
                : "smooth",
              block: "start",
            }),
        80,
      );
  }
  function collapseExpanded() {
    if (expandedCategory) toggleCategory(expandedCategory);
  }
  useSiteMotion();
  useEffect(() => {
    recordPublicVisit().catch(() => {});
  }, []);
  useEffect(() => {
    const escape = (event) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, []);
  useEffect(() => {
    let frame = 0;
    const track = document.querySelector('.walk-track');
    let inTour = false;
    const update = () => {
      frame = 0;
      if (insideTour(track)) {
        if (!inTour) setActiveNav("");
        inTour = true;
        return;
      }
      inTour = false;
      const marker = window.innerHeight * 0.4;
      let current = "";
      nav.forEach(([id]) => {
        const section = document.getElementById(id);
        if (section && section.getBoundingClientRect().top <= marker)
          current = id;
      });
      setActiveNav((previous) => (previous === current ? previous : current));
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule, { passive: true });
    return () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);
  return (
    <>
      <a className="skip-link" href="#main">
        К содержанию
      </a>
      <ScrollProgress
        expandedCategory={expandedCategory}
        onCollapse={collapseExpanded}
      />
      <main id="main">
        <WalkHero phone={contacts.phones[0]}>
          <header onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))setMenuOpen(false)}}>
            <a href="#" className="brand" aria-label="ЭФТ — на главную"><AnimatedLogo /></a>
            <nav id="main-navigation" aria-label="Основная навигация" className={menuOpen ? "visible" : ""}>
              {nav.map(([id,label]) => <a key={id} href={`#${id}`}
                aria-current={activeNav === id ? "location" : undefined}
                onClick={()=>{setActiveNav(id);setMenuOpen(false)}}>{label}</a>)}
            </nav>
            <a className="phone" href={`tel:${contacts.phones[0].replace(/[^+\d]/g, "")}`}><Phone aria-hidden="true" />{contacts.phones[0]}</a>
            <a className="discuss" href="#contact" onClick={()=>setMenuOpen(false)}>Обсудить дом <ArrowUpRight /></a>
            <button type="button" className="river-burger" aria-label={menuOpen ? "Закрыть меню" : "Открыть меню"}
              aria-expanded={menuOpen} aria-controls="main-navigation" onClick={()=>setMenuOpen(!menuOpen)}>
              {menuOpen ? <X /> : <Menu />}
            </button>
          </header>
        </WalkHero>
        <Escrow />
        <section id="house-estimate" className="section project-collection projects-section">
          <h2>Расчёт стоимости СИП-дома</h2>
          {studioLoaded || studioRequest ? <Suspense fallback={studioPlaceholder}>
            <Studio request={studioRequest} onDiscuss={(summary,plan)=>discuss(plan.album ? 'Дом № ' + plan.number + ' · ' + plan.title : plan.title,{summary,plan})}/>
          </Suspense> : studioPlaceholder}
        </section>
        <aside className="eft-builder" aria-label="Конструктор домов">
          <a href="./my-house.html">
            <img src={asset("ladoga-render.webp")} loading="lazy" alt="" />
            <div><small>4 проекта · 2 комплектации</small><h2>Соберите свой дом в 3D</h2>
              <p>Примерьте фасад и кровлю. Сравните цены на комплект и сборку.</p></div>
            <span>Открыть конструктор <ArrowUpRight size={18}/></span>
          </a>
        </aside>
        {collections.map((category) => (
          <ProjectCollection
            key={category.id}
            category={category}
            expanded={expandedCategory === category.id}
            onOpen={item => item.album ? openStudio(item.id,item.initialView) : setActiveProject(item)}
            onToggle={toggleCategory}
          />
        ))}
        <section className="approach-strip" id="about">
          <span className="section-number">Подход ЭФТ</span>
          <p>
            Хороший проект начинается
            <br />с понимания <em>вашей задачи.</em>
          </p>
          <div>
            Сначала — привычки, пожелания и участок.
            <br />
            Затем — планировка и комплектация.
            <a className="text-link" href="./EFT_client_questionnaire.html">
              Расскажите о вашем проекте
              <ArrowUpRight size={18} />
            </a>
          </div>
        </section>
        <Panels cart={cart} setCart={setCart} />
        <section className="section technology-section" id="technology">
          <div className="section-heading">
            <div>
              <span className="section-number">05 / Технология</span>
              <h2>Понятно с первого слоя.</h2>
            </div>
            <p>
              Познакомьтесь с устройством панели
              <br />и соберите вопросы для вашего проекта.
            </p>
          </div>
          <div className="technology-content">
            <div className="layer-title">
              Три слоя.
              <br />
              <span>Одна панель.</span>
              <a href="#panels" className="text-link">
                Выбрать панели
                <ArrowRight size={18} />
              </a>
            </div>
            <div className="technology-details">
              {[
                ["01", "Наружная обшивка", "Плита ОСП — наружный слой панели."],
                [
                  "02",
                  "Сердцевина",
                  "Теплоизоляционный слой между обшивками. Материал уточняется при заказе.",
                ],
                [
                  "03",
                  "Внутренняя обшивка",
                  "Вторая плита ОСП завершает конструкцию панели.",
                ],
              ].map(([number, title, text]) => (
                <details key={number} open={number === "01"}>
                  <summary>
                    <span>{number}</span>
                    {title}
                    <span aria-hidden="true" className="details-plus">
                      +
                    </span>
                  </summary>
                  <p>{text}</p>
                </details>
              ))}
            </div>
          </div>
        </section>
        <nav className="eft-reading" aria-label="Полезное о строительстве">
          <a href="./articles.html"><small>Статьи ЭФТ</small>Как выбрать дом и проверить смету ↗</a>
          <a href="./sip-moskovskaya-oblast.html"><small>Офис в Наро-Фоминске</small>Московская область ↗</a>
          <a href="./sip-kaluzhskaya-oblast.html"><small>Производство в Ермолино</small>Калужская область ↗</a>
        </nav>
        <Contact
          cart={cart}
          selection={selection}
          setSelection={setSelection}
          estimateSummary={estimateSummary}
          setEstimateSummary={setEstimateSummary}
        />
        <Locations />
      </main>
      {maxChatUrl && <a className="max-chat-entry" href={maxChatUrl} onClick={reportMaxClick}
        onAuxClick={event => { if (event.button === 1) reportMaxClick(); }}
        target="_blank" rel="noopener noreferrer" aria-label="Написать ЭФТ в MAX"><MessageCircle size={23} aria-hidden="true"/><span><strong>Напишите в MAX</strong><small>Ответим в чате</small></span></a>}
      <footer className="site-footer">
        <div>
          <a className="wordmark" href="#" aria-label="ЭФТ — наверх">
            <img src={asset("eft-logo-dark.png")} alt="ЭФТ" />
          </a>
          <p>
            Ваш проект начинается
            <br />с хорошего плана.
          </p>
        </div>
        <nav aria-label="Навигация в подвале">
          <a href="#projects">Проекты</a>
          <a href="./catalog.html">Каталог с планировками</a>
          <a href="./my-house.html">Соберите свой дом в 3D</a>
          <a href="./articles.html">Статьи</a>
          <a href="./contacts.html">Контакты</a>
          <a href="./consent.html">Обработка данных</a>
          <a href="#panels">СИП и товары</a>
          <a href="./EFT_client_questionnaire.html">Анкета</a>
          <a href="https://calc.eftsip.ru" rel="nofollow">Вход для сотрудников</a>
        </nav>
        <div className="footer-note">
          Энергоэффективные технологии
          <small>
            Офис: Наро-Фоминск
            <br />
            Производство: Ермолино
          </small>
          <ChannelLinks compact />
        </div>
        <div className="footer-bottom">
          <span>© {new Date().getFullYear()} ЭФТ</span>
          <span>С заботой о пространстве для жизни.</span>
          <a href="#">
            Наверх
            <ArrowUpRight size={15} />
          </a>
        </div>
      </footer>
      {activeProject && (
        <Suspense
          fallback={
            <div className="dialog-loading" role="status">
              Открываем проект…
            </div>
          }
        >
          <ProjectDialog
            house={activeProject}
            onEstimate={openStudio}
            onClose={() => setActiveProject(null)}
            onDiscuss={discuss}
          />
        </Suspense>
      )}
    </>
  );
}
