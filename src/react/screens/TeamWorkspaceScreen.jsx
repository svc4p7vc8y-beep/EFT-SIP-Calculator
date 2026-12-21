import {projectArea} from '../../shared/project-area.js';
import {formatSavedAt} from '../utils/saved-at.js';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  ChevronDown,
  FileClock,
  FilePlus2,
  BarChart3,
  Inbox,
  LogOut,
  Pencil,
  RefreshCw,
  Search,
  FolderOpen,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import { useTeam } from "../cloud/TeamContext.jsx";
import { clientBriefSummary } from "../storage/client-brief.js";
import { eftApi, resolveEftApiUrl } from "../../shared/team-api.js";
import { PasswordInput } from "../components/ui.jsx";
import ProjectSchemePreview from "../components/ProjectSchemePreview.jsx";

const roleNames = {
  admin: "Администратор",
  manager: "Менеджер",
  estimator: "Сметчик",
  viewer: "Просмотр",
};

function VisibleProjectScheme({ projectId, diagram, request }) {
  const holder = useRef(null);
  useEffect(() => {
    if (diagram) return undefined;
    const node = holder.current;
    if (!node) return undefined;
    if (!('IntersectionObserver' in window)) { request(projectId); return undefined; }
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) { request(projectId); observer.disconnect(); }
    }, { rootMargin: '160px' });
    observer.observe(node);
    return () => observer.disconnect();
  }, [projectId, diagram, request]);
  return <span className="team-project-row-diagram" ref={holder}>{diagram?.plan ? <ProjectSchemePreview plan={diagram.plan} compact label="Схема первого этажа" /> : <span className="team-project-diagram-loading" aria-label={diagram?.error ? 'Схема недоступна' : 'Загружается схема проекта'}><FolderOpen /></span>}</span>;
}

function ProjectHistory({ historyProject, onClose, onRestoreVersion, setNotice }) {
  const team = useTeam();
  const [historyError, setHistoryError] = useState('');
  const [versions, setVersions] = useState([]);
  const [versionPreview, setVersionPreview] = useState(null);
  const [historyBusy, setHistoryBusy] = useState(true);

  useEffect(() => {
    let active = true;
    team.listProjectVersions(historyProject.id)
      .then(items => { if (active) setVersions(items); })
      .catch(error => { if (active) setHistoryError(`История версий: ${error.message}`); })
      .finally(() => { if (active) setHistoryBusy(false); });
    return () => { active = false; };
  }, [historyProject.id, team.listProjectVersions]);

  const previewVersion = async (item) => {
    setHistoryBusy(true);
    setHistoryError("");
    try { setVersionPreview({ ...await team.getProjectVersion(historyProject.id, item.id), id: item.id }); }
    catch (error) { setHistoryError(`Версия проекта: ${error.message}`); }
    finally { setHistoryBusy(false); }
  };
  const restoreVersion = async () => {
    if (!versionPreview || !window.confirm(`Восстановить ревизию ${versionPreview.revision} проекта «${historyProject.name}»? Текущее состояние будет сохранено отдельной контрольной версией.`)) return;
    setHistoryBusy(true);
    try {
      const restored = await onRestoreVersion(historyProject.id, versionPreview.id);
      setNotice(`Версия восстановлена как ревизия ${restored.revision}`);
      onClose();
    } catch (error) { setNotice(`Не удалось восстановить версию: ${error.message}`); }
    finally { setHistoryBusy(false); }
  };
  return (
    <section className="panel-card" aria-label="История версий проекта">
      <div className="team-panel-head"><div><h2>История: {historyProject.name}</h2><p>Контрольные версии сервера. Восстановление создаёт новую ревизию и сохраняет текущее состояние.</p></div><button className="button secondary" onClick={onClose}>Закрыть</button></div>
      {historyError ? <p role="alert">{historyError}</p> : null}
      {historyBusy ? <p>Загружаю историю…</p> : null}
      <div className="team-list">{versions.map((item) => <article key={item.id}><div><strong>Ревизия {item.revision}</strong><span>{new Date(item.created_at).toLocaleString("ru-RU")} · {item.saved_by} · {item.reason}</span></div><button className="button secondary" disabled={historyBusy} onClick={() => previewVersion(item)}>Посмотреть</button></article>)}</div>
      {!historyBusy && !historyError && !versions.length ? <p>Контрольных версий пока нет.</p> : null}
      {versionPreview ? <div className="notice"><strong>Ревизия {versionPreview.revision}</strong><p>Проект № {versionPreview.payload.meta?.projectNum || "—"} · {versionPreview.payload.meta?.customer || "Заказчик не указан"} · {versionPreview.payload.meta?.address || "Адрес не указан"}</p>{team.user?.role !== "viewer" ? <button className="button" disabled={historyBusy} onClick={restoreVersion}>Восстановить как новую ревизию</button> : null}</div> : null}
    </section>
  );
}

function ProjectDetails({ selectedProject, diagram, onOpenProject, onEditProject, onRestoreVersion, setDeleteTarget, setNotice }) {
  const team = useTeam();
  const [showHistory, setShowHistory] = useState(false);
  const panel = useRef(null);
  useLayoutEffect(() => {
    const entry = panel.current.parentElement;
    const rect = entry.getBoundingClientRect();
    const top = document.querySelector('.project-tabbar')?.getBoundingClientRect().bottom || 0;
    const bottom = window.innerHeight - (document.querySelector('.mobile-bottom-nav')?.offsetHeight || 0);
    const align = () => entry.scrollIntoView({ block: 'start', inline: 'nearest' });
    if (rect.top < top) {
      align();
    } else if (rect.bottom > bottom) {
      // Keep the row under the mouse for the second click of a double-click.
      if (!window.matchMedia('(pointer: fine)').matches) {
        align();
        return;
      }
      const timer = window.setTimeout(() => {
        if (Math.abs(entry.getBoundingClientRect().top - rect.top) < 1) align();
      }, 350);
      return () => window.clearTimeout(timer);
    }
  }, []);
  return (
    <section className="team-project-detail" id={`team-project-detail-${selectedProject.id}`} aria-label="Данные выбранного проекта" ref={panel}>
      <span className="team-project-detail-kicker">ВЫБРАННЫЙ ПРОЕКТ</span>
      <h3>{selectedProject.name}</h3>
      <p>{selectedProject.summary?.address || 'Адрес пока не указан'}</p>
      <div className="team-project-info">
        <div className="team-project-diagram-grid">
          <div><small>1 ЭТАЖ</small><ProjectSchemePreview plan={diagram?.plan} label={`Схема первого этажа проекта ${selectedProject.name}`} /></div>
          {diagram?.upperPlan ? <div><small>2 ЭТАЖ</small><ProjectSchemePreview plan={diagram.upperPlan} label={`Схема второго этажа проекта ${selectedProject.name}`} /></div> : null}
        </div>
        <dl>
          <div><dt>Номер</dt><dd>{selectedProject.summary?.number || '—'}</dd></div>
          <div><dt>Заказчик</dt><dd>{diagram?.meta?.customer || selectedProject.summary?.customer || '—'}</dd></div>
          <div><dt>Телефон</dt><dd>{diagram?.meta?.phone || '—'}</dd></div>
          <div><dt>Почта</dt><dd>{diagram?.meta?.email || '—'}</dd></div>
          <div><dt>Здание</dt><dd>{selectedProject.summary?.buildingType || '—'}</dd></div>
          <div><dt>Этажей</dt><dd>{selectedProject.summary?.floors || '—'}</dd></div>
          <div><dt>Площадь</dt><dd>{(projectArea(diagram)||Number(selectedProject.summary?.area)) ? `${projectArea(diagram)||Number(selectedProject.summary?.area)} м²` : '—'}</dd></div>
          <div><dt>Ревизия</dt><dd>{selectedProject.revision}</dd></div>
          <div><dt>Изменил</dt><dd>{selectedProject.updated_by || '—'}</dd></div>
        </dl>
      </div>
      <small>Изменён {formatSavedAt(selectedProject.updated_at)}</small>
      <div className="team-project-detail-actions">
        <button className="button" onClick={() => onOpenProject(selectedProject.id)}>Открыть во вкладке</button>
        <button className="button secondary" aria-expanded={showHistory} onClick={() => setShowHistory(open => !open)}><FileClock /> История версий</button>
        {team.user?.role === 'admin' ? <button className="button secondary" onClick={() => onEditProject(selectedProject.id)}><Pencil /> Карточка проекта</button> : null}
        {team.user?.role === 'admin' ? <button className="button secondary danger" onClick={() => setDeleteTarget({ kind: 'project', item: selectedProject })}><Trash2 /> В архив</button> : null}
      </div>
      {showHistory && <ProjectHistory historyProject={selectedProject} onClose={() => setShowHistory(false)} onRestoreVersion={onRestoreVersion} setNotice={setNotice} />}
    </section>
  );
}

export default function TeamWorkspaceScreen({
  project,
  onOpenProject,
  onRestoreVersion,
  onEditProject,
  onCreatedProject,
  onImportIntake,
  focusTab,
}) {
  const team = useTeam();
  const [tab, setTab] = useState("projects");
  const [siteStats, setSiteStats] = useState(null);
  const [siteStatsError, setSiteStatsError] = useState("");
  const [siteStatsLoading, setSiteStatsLoading] = useState(false);
  const [statsRevision, setStatsRevision] = useState(0);
  const [notice, setNotice] = useState("");
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deletePassword, setDeletePassword] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [savingUser, setSavingUser] = useState(false);
  const [projectQuery, setProjectQuery] = useState('');
  const [projectSort, setProjectSort] = useState('recent');
  const [selectedProjectId, setSelectedProjectId] = useState(null);
  const [diagrams, setDiagrams] = useState({});
  const diagramsRef = useRef(new Map());
  const diagramRequests = useRef(new Set());
  const requestDiagram = useCallback((id) => {
    if (!team.user || !id || diagramsRef.current.has(id) || diagramRequests.current.has(id)) return;
    diagramRequests.current.add(id);
    eftApi('project', { query: { id } }).then((result) => {
      const diagram = { plan: result.project?.payload?.plan || null, upperPlan: result.project?.payload?.upperFloors?.[0] || null, meta: result.project?.payload?.meta || {}, revision:result.project?.revision };
      diagramsRef.current.set(id, diagram);
      setDiagrams((current) => ({ ...current, [id]: diagram }));
    }).catch(() => {
      const diagram = { error: true };
      diagramsRef.current.set(id, diagram);
      setDiagrams((current) => ({ ...current, [id]: diagram }));
    }).finally(() => diagramRequests.current.delete(id));
  }, [team.user?.id]);
  useEffect(()=>{const stale=team.projects.filter(item=>diagramsRef.current.has(item.id)&&diagramsRef.current.get(item.id).revision!==undefined&&diagramsRef.current.get(item.id).revision!==item.revision);if(stale.length){stale.forEach(item=>diagramsRef.current.delete(item.id));setDiagrams(current=>{const next={...current};stale.forEach(item=>delete next[item.id]);return next;});}},[team.projects]);
  const visibleProjects = useMemo(() => {
    const query = projectQuery.trim().toLocaleLowerCase('ru-RU');
    const rows = team.projects.filter((item) => !query || [item.name, item.summary?.number, item.summary?.address, item.summary?.buildingType, item.updated_by].some((value) => String(value || '').toLocaleLowerCase('ru-RU').includes(query)));
    return rows.sort((a, b) => projectSort === 'name' ? a.name.localeCompare(b.name, 'ru-RU') : new Date(b.updated_at) - new Date(a.updated_at));
  }, [team.projects, projectQuery, projectSort]);
  const selectedProject = visibleProjects.find((item) => item.id === selectedProjectId);
  useEffect(() => { if (selectedProject?.id) requestDiagram(selectedProject.id); }, [selectedProject?.id, requestDiagram]);
  useEffect(() => { if (focusTab) setTab(focusTab); }, [focusTab]);
  useEffect(() => {
    if (tab !== "stats" || !team.user) return undefined;
    let current = true;
    setSiteStatsLoading(true);
    setSiteStatsError("");
    eftApi("site-stats")
      .then((result) => { if (current) setSiteStats(result.stats); })
      .catch((error) => { if (current) setSiteStatsError(error.message); })
      .finally(() => { if (current) setSiteStatsLoading(false); });
    return () => { current = false; };
  }, [tab, team.user, statsRevision]);
  const [newUser, setNewUser] = useState({
    username: "",
    displayName: "",
    password: "",
    role: "manager",
  });
  const create = async () => {
    try {
      const result = await team.createProject(project);
      onCreatedProject?.(result);
      setNotice(`Создан общий проект «${result.name}»`);
    } catch (error) {
      setNotice(error.message);
    }
  };
  const addUser = async (event) => {
    event.preventDefault();
    try {
      await team.createUser(newUser);
      setNewUser({
        username: "",
        displayName: "",
        password: "",
        role: "manager",
      });
      setNotice("Сотрудник создан");
    } catch (error) {
      setNotice(error.message);
    }
  };
  const removeItem = async (event) => {
    event.preventDefault();
    setDeleting(true);
    try {
      if (deleteTarget.kind === 'intake') {
        await team.deleteIntake(deleteTarget.item.id, deletePassword);
        setNotice(`Анкета ${deleteTarget.item.public_number} перемещена в архив`);
      } else {
        await team.deleteProject(deleteTarget.item.id, deletePassword);
        setNotice(`Проект «${deleteTarget.item.name}» перемещён в архив`);
      }
      setDeleteTarget(null);
      setDeletePassword("");
    } catch (error) {
      setNotice(error.message);
    } finally { setDeleting(false); }
  };
  const editEmployee = async (event) => {
    event.preventDefault();
    setSavingUser(true);
    try {
      const result = await team.updateUser(editingUser);
      setEditingUser(null);
      setNotice(result.loggedOut ? 'Ваши данные изменены. Войдите повторно.' : 'Данные сотрудника сохранены. При смене пароля прежние сеансы завершатся.');
    } catch (error) { setNotice(error.message); }
    finally { setSavingUser(false); }
  };
  const attachmentUrl = (id) => `${resolveEftApiUrl()}?action=attachment&id=${encodeURIComponent(id)}`;
  return (
    <section className="screen team-workspace">
      <header className="screen-header">
        <div>
          <p className="eyebrow">Общее пространство</p>
          <h1>{team.user?.role === 'admin' ? 'Админка проектов' : 'Проекты и заявки'}</h1>
          <p>{team.user ? `${team.user.displayName} · ${roleNames[team.user.role]}` : 'Локальный режим'}</p>
        </div>
        <div className="screen-actions">
          <button className="button secondary" onClick={() => team.refresh().catch(() => {})}>
            <RefreshCw />
            Обновить
          </button>
          <button className="button secondary" onClick={team.logout}>
            <LogOut />
            Выйти
          </button>
        </div>
      </header>
      <div className={`cloud-status ${team.syncState.status}`}>
        {team.syncState.message}
      </div>
      <p className="no-print">Проекты, анкеты и общие библиотеки проверяются каждые 45 секунд. Последняя успешная проверка: {team.lastRefreshAt ? new Date(team.lastRefreshAt).toLocaleTimeString('ru-RU') : 'ожидание'}.</p>
      <p className="no-print">Номера разные: EFT-… — входящая анкета; № проекта — отдельная последовательность; КП-/З-… — номер документа внутри проекта. Архивные записи могут давать пропуски в видимом списке.</p>
      {team.refreshError ? <div className="notice" role="alert">Не удалось обновить проекты и анкеты: {team.refreshError}</div> : null}
      {team.mailError ? <div className="notice" role="alert">Не удалось обновить статус почты: {team.mailError}</div> : null}
      <div className="team-tabs">
        <button
          className={tab === "projects" ? "active" : ""}
          onClick={() => setTab("projects")}
        >
          <FileClock />
          Проекты <b>{team.projects.length}</b>
        </button>
        <button
          className={tab === "intakes" ? "active" : ""}
          onClick={() => setTab("intakes")}
        >
          <Inbox />
          Анкеты <b>{team.intakes.length}</b>
        </button>
        <button
          className={tab === "stats" ? "active" : ""}
          onClick={() => setTab("stats")}
        >
          <BarChart3 />
          Посещения сайта
        </button>
        {team.user?.role === "admin" ? (
          <button
            className={tab === "users" ? "active" : ""}
            onClick={() => setTab("users")}
          >
            <Users />
            Сотрудники <b>{team.users.length}</b>
          </button>
        ) : null}
      </div>
      {notice ? <div className="notice">{notice}</div> : null}
      {tab === "projects" ? (
        <div className="team-panel">
          <div className="team-panel-head">
            <div>
              <h2>Портфель проектов</h2>
              <p>Общие проекты, история ревизий и управление доступом в одном месте.</p>
            </div>
            <button className="button" onClick={create} disabled={!team.user} title={!team.user ? 'Войдите в общую базу, чтобы сохранить проект на сервере' : undefined}>
              <FilePlus2 />
              Сохранить текущий как общий
            </button>
          </div>
          <div className="team-metrics">
            <div><small>Проектов в базе</small><strong>{team.projects.length}</strong><span>Доступны сотрудникам</span></div>
            <div><small>Новые анкеты</small><strong>{team.unreadIntakes}</strong><span>Ожидают просмотра</span></div>
            <div><small>Сотрудников</small><strong>{team.users.length || '—'}</strong><span>{team.user?.role === 'admin' ? 'Управление во вкладке выше' : 'Доступ задаёт администратор'}</span></div>
            <div><small>Синхронизация</small><strong className="team-metric-sync">{!team.user ? 'Локально' : team.syncState.status === 'error' ? 'Ошибка' : 'В сети'}</strong><span>{team.lastRefreshAt ? new Date(team.lastRefreshAt).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }) : team.user ? 'Обновление…' : 'Без подключения к базе'}</span></div>
          </div>
          <div className="team-project-controls">
            <label className="team-project-search"><Search /><input value={projectQuery} onChange={(event) => setProjectQuery(event.target.value)} placeholder="Найти по названию, номеру, адресу или автору" aria-label="Поиск общих проектов" /></label>
            <select value={projectSort} onChange={(event) => setProjectSort(event.target.value)} aria-label="Сортировка проектов"><option value="recent">Сначала изменённые</option><option value="name">По названию</option></select>
            <button className="button secondary" onClick={() => team.refresh().catch((error) => setNotice(error.message))}><RefreshCw /> Обновить</button>
          </div>
          <div className="team-project-list" aria-label="Список проектов">
            {visibleProjects.map((item) => {
              const expanded = item.id === selectedProjectId;
              return (
                <div className="team-project-entry" key={item.id}>
                  <button type="button" className={`team-project-row${expanded ? ' selected' : ''}`}
                    aria-expanded={expanded} aria-controls={expanded ? `team-project-detail-${item.id}` : undefined}
                    onClick={() => setSelectedProjectId(expanded ? null : item.id)}
                    onDoubleClick={() => onOpenProject(item.id)}>
                    <VisibleProjectScheme projectId={item.id} diagram={diagrams[item.id]} request={requestDiagram} />
                    <span className="team-project-row-main"><strong>{item.name}</strong><small>№ {item.summary?.number || '—'} · {item.summary?.buildingType || 'Дом'} · {(projectArea(diagrams[item.id])||Number(item.summary?.area)) ? `${projectArea(diagrams[item.id])||Number(item.summary?.area)} м²` : diagrams[item.id]?'Площадь не указана':'Расчёт площади…'}</small><small className="team-project-copy-date">Сохранено {formatSavedAt(item.updated_at)}</small></span>
                    <span className="team-project-row-tail"><b>рев. {item.revision}</b></span>
                    <ChevronDown className="team-project-chevron" aria-hidden="true" />
                  </button>
                  {expanded && <ProjectDetails selectedProject={item} diagram={diagrams[item.id]}
                    onOpenProject={onOpenProject} onEditProject={onEditProject} onRestoreVersion={onRestoreVersion}
                    setDeleteTarget={setDeleteTarget} setNotice={setNotice} />}
                </div>
              );
            })}
            {!visibleProjects.length ? <p className="empty-state">{projectQuery ? 'По запросу проектов нет.' : 'Общих проектов пока нет.'}</p> : null}
          </div>
        </div>
      ) : null}
      {tab === "intakes" ? (
        <div className="team-panel">
          <div className="team-panel-head">
            <div>
              <h2>Входящие анкеты</h2>
              <p>
                Клиент видит только номер заявки. Импорт выполняет сотрудник
                после проверки.
              </p>
            </div>
          </div>
          <div className="team-list">
            {team.intakes.map((item) => {
              const summary =
                item.payload?.format === "eft-client-brief"
                  ? clientBriefSummary(item.payload)
                  : null;
              return (
                <article key={item.id} className={!item.is_read && item.status === "new" && item.recent ? "unread" : ""}>
                  <div>
                    <strong>
                      {item.public_number} · {item.customer_name}
                    </strong>
                    <span>
                      {summary
                        ? `${summary.buildingType} · ${summary.dimensions}`
                        : item.payload?.project || "Короткая заявка"}{" "}
                      · {item.phone || item.email}
                    </span>
                    <div className="team-card-meta">
                      <span>{new Date(item.created_at).toLocaleString("ru-RU")}</span>
                      {summary?.address ? <span>{summary.address}</span> : null}
                      {summary?.area ? <span>{summary.area}</span> : null}
                      {summary?.scope ? <span>{summary.scope}</span> : null}
                      {summary && item.payload?.siteLayout && <span>План клиента · {item.payload.project?.title} · {item.payload.notes}</span>}
                      {!summary && item.payload?.comment ? <span>{item.payload.comment}</span> : null}
                    </div>
                    {item.attachments?.length ? <div className="intake-attachments">
                      {item.attachments.map((file) => <a key={file.id} href={attachmentUrl(file.id)} target="_blank" rel="noreferrer">
                        {file.mime_type.startsWith("image/") ? <img src={attachmentUrl(file.id)} alt={file.original_name} /> : <span>PDF</span>}
                        <span>{file.original_name}</span>
                      </a>)}
                    </div> : null}
                  </div>
                  <em>{!item.is_read && item.status === "new" && item.recent ? "новая" : item.status === "new" ? "ожидает обработки" : item.status}</em>
                  <div className="team-row-actions">
                    {!item.is_read ? <button className="button secondary" onClick={() => team.markIntakeRead(item.id)}>Просмотрено</button> : null}
                    {summary ? <button className="button secondary" onClick={() => { team.markIntakeRead(item.id).catch(() => {}); onImportIntake(item); }}>Создать черновик</button> : null}
                    {team.user?.role === "admin" ? <button className="button secondary danger" onClick={() => setDeleteTarget({ kind: 'intake', item })} aria-label={`Удалить анкету ${item.public_number}`}><Trash2 /></button> : null}
                  </div>
                </article>
              );
            })}
            {!team.intakes.length ? (
              <p className="empty-state">Новых анкет пока нет.</p>
            ) : null}
          </div>
        </div>
      ) : null}
      {tab === "stats" ? (
        <div className="team-panel site-stats-panel">
          <div className="team-panel-head">
            <div>
              <h2>Посещения сайта</h2>
              <p>Публичный сайт и анкета · данные по московскому времени.</p>
            </div>
            <button className="button secondary" onClick={() => setStatsRevision((value) => value + 1)} disabled={siteStatsLoading}>
              <RefreshCw /> Обновить
            </button>
          </div>
          {siteStatsLoading && !siteStats ? <p role="status">Загружаем статистику…</p> : null}
          {siteStatsError ? <p className="notice" role="alert">Не удалось получить статистику: {siteStatsError}</p> : null}
          {siteStats ? <>
            <div className="site-stats-grid">
              <div><span>Всего заходов</span><strong>{siteStats.allTimeVisits.toLocaleString("ru-RU")}</strong></div>
              <div><span>Заходы сегодня</span><strong>{siteStats.today.visits.toLocaleString("ru-RU")}</strong></div>
              <div><span>Посетители сегодня*</span><strong>{siteStats.today.visitors.toLocaleString("ru-RU")}</strong></div>
              <div><span>Заходы за 7 дней</span><strong>{siteStats.last7.visits.toLocaleString("ru-RU")}</strong></div>
              <div><span>Заходы за 30 дней</span><strong>{siteStats.last30.visits.toLocaleString("ru-RU")}</strong></div>
            </div>
            <p className="site-stats-note">* Посетители — приблизительное число браузерных сеансов за день, не число конкретных людей. Повторный заход в том же сеансе учитывается через 30 минут. Статистика собирается с даты включения счётчика; прежние посещения не восстановлены.</p>
            <div className="site-stats-history">
              <h3>Последние 14 дней</h3>
              <div className="site-stats-table-wrap">
                <table>
                  <thead><tr><th>Дата</th><th>Заходы</th><th>Посетители*</th></tr></thead>
                  <tbody>{siteStats.days.slice(-14).reverse().map((day) => <tr key={day.date}><td>{new Date(`${day.date}T12:00:00`).toLocaleDateString("ru-RU")}</td><td>{day.visits}</td><td>{day.visitors}</td></tr>)}</tbody>
                </table>
              </div>
            </div>
          </> : null}
        </div>
      ) : null}
      {tab === "users" ? (
        <div className="team-panel">
          <div className="team-panel-head">
            <div>
              <h2>Сотрудники</h2>
              <p>У каждого свой логин, роль и запись действий.</p>
            </div>
          </div>
          <div className="team-list">
            {team.users.map((item) => (
              <article key={item.id}>
                <div>
                  <strong>{item.display_name}</strong>
                  <span>
                    {item.username} · {roleNames[item.role]}
                  </span>
                </div>
                <em>{item.active ? "активен" : "отключён"}</em>
                <button type="button" className="button secondary" onClick={() => { setEditingUser({ id: item.id, username: item.username, displayName: item.display_name, role: item.role, active: Boolean(Number(item.active)), newPassword: '', adminPassword: '' }); setNotice(''); }} aria-label={`Изменить сотрудника ${item.display_name}`}><Pencil /> Изменить</button>
              </article>
            ))}
          </div>
          <form className="team-user-form" onSubmit={addUser}>
            <h3>
              <UserPlus />
              Добавить сотрудника
            </h3>
            <input
              placeholder="Логин латиницей"
              value={newUser.username}
              onChange={(event) =>
                setNewUser({ ...newUser, username: event.target.value })
              }
              required
            />
            <input
              placeholder="Имя сотрудника"
              value={newUser.displayName}
              onChange={(event) =>
                setNewUser({ ...newUser, displayName: event.target.value })
              }
              required
            />
            <PasswordInput
              ariaLabel="Временный пароль сотрудника"
              minLength="12"
              placeholder="Временный пароль, от 12 символов"
              value={newUser.password}
              onChange={(event) =>
                setNewUser({ ...newUser, password: event.target.value })
              }
              required
            />
            <select
              value={newUser.role}
              onChange={(event) =>
                setNewUser({ ...newUser, role: event.target.value })
              }
            >
              <option value="manager">Менеджер</option>
              <option value="estimator">Сметчик</option>
              <option value="viewer">Просмотр</option>
              <option value="admin">Администратор</option>
            </select>
            <button className="button">Создать</button>
          </form>
        </div>
      ) : null}
      {editingUser ? <div className="modal-backdrop" role="presentation" onMouseDown={() => setEditingUser(null)}>
        <form className="modal team-user-edit-dialog" role="dialog" aria-modal="true" aria-label="Редактирование сотрудника" onSubmit={editEmployee} onMouseDown={(event) => event.stopPropagation()}>
          <header><h2>Редактирование сотрудника</h2><p>Пароль нельзя посмотреть: можно только задать новый. После смены пароля прежние сеансы сотрудника завершатся.</p></header>
          <label><span>Логин латиницей</span><input value={editingUser.username} required minLength={3} maxLength={80} autoCapitalize="none" onChange={(event) => setEditingUser({ ...editingUser, username: event.target.value })} /></label>
          <label><span>Имя сотрудника</span><input value={editingUser.displayName} required maxLength={160} onChange={(event) => setEditingUser({ ...editingUser, displayName: event.target.value })} /></label>
          <label><span>Роль</span><select value={editingUser.role} onChange={(event) => setEditingUser({ ...editingUser, role: event.target.value })}><option value="manager">Менеджер</option><option value="estimator">Сметчик</option><option value="viewer">Просмотр</option><option value="admin">Администратор</option></select></label>
          <label className="team-user-active"><input type="checkbox" checked={editingUser.active} onChange={(event) => setEditingUser({ ...editingUser, active: event.target.checked })} /> Учётная запись активна</label>
          <label><span>Новый пароль (если нужно изменить)</span><PasswordInput ariaLabel="Новый пароль сотрудника" value={editingUser.newPassword} minLength={12} autoComplete="new-password" placeholder="Не менее 12 символов" onChange={(event) => setEditingUser({ ...editingUser, newPassword: event.target.value })} /></label>
          <label><span>Текущий пароль администратора для подтверждения</span><PasswordInput ariaLabel="Пароль администратора для подтверждения" value={editingUser.adminPassword} autoComplete="current-password" required onChange={(event) => setEditingUser({ ...editingUser, adminPassword: event.target.value })} /></label>
          <footer><button type="button" className="button secondary" onClick={() => setEditingUser(null)}>Отмена</button><button className="button" disabled={savingUser}>{savingUser ? 'Сохраняем…' : 'Сохранить изменения'}</button></footer>
        </form>
      </div> : null}
      {deleteTarget ? <div className="modal-backdrop" role="presentation" onMouseDown={() => setDeleteTarget(null)}>
        <form className="modal delete-project-dialog" role="dialog" aria-modal="true" onSubmit={removeItem} onMouseDown={(event) => event.stopPropagation()}>
          <header><div><h2>{deleteTarget.kind === 'intake' ? 'Удалить анкету?' : 'Удалить проект?'}</h2><p>{deleteTarget.kind === 'intake' ? `Анкета ${deleteTarget.item.public_number} исчезнет из входящих, но останется в архиве и журнале действий.` : `«${deleteTarget.item.name}» исчезнет из общего списка, но останется в архиве и журнале действий.`}</p></div></header>
          <label><span>Пароль администратора</span><PasswordInput autoFocus autoComplete="current-password" value={deletePassword} onChange={(event) => setDeletePassword(event.target.value)} ariaLabel="Пароль администратора" required /></label>
          <footer><button type="button" className="button secondary" onClick={() => setDeleteTarget(null)}>Отмена</button><button className="button danger" disabled={deleting}>{deleting ? "Удаляем…" : deleteTarget.kind === 'intake' ? "Удалить анкету" : "Удалить проект"}</button></footer>
        </form>
      </div> : null}
    </section>
  );
}
