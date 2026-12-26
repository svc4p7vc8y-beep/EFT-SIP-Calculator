import {projectArea} from '../../shared/project-area.js';
import {projectSession} from './project-session.js';
import { canSyncSession, offlineSession, readCachedRules, cacheRules, readOfflineOwner, rememberOfflineOwner, forgetOfflineOwner } from './offline-session.js';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { eftApi, cloudCalculatorEnabled } from "../../shared/team-api.js";
import {
  listKnowledgeArticles,
  replaceKnowledgeArticles,
} from "../storage/knowledge-library.js";
import { readPlanLibrary, writePlanLibrary } from "../storage/plan-library.js";
import { mergeLibraryEntries, reconcileInitialLibrary } from "./library-sync.js";
import { normalizeNodeTypeRules } from "./node-type-rules.js";
import { getSavedProjectVersion, restoreSavedProjectVersion } from "./project-versions.js";
import { describeProjectSaveConflict } from "./save-conflict.js";
import { useSharedPriceCatalog } from './useSharedPriceCatalog.js';

const TeamContext = createContext(null);
const isProductionCalculator = () => cloudCalculatorEnabled(location, import.meta.env);

export function TeamProvider({ children }) {
  const [session, setSession] = useState({
    ready: false,
    user: null,
    csrf: "",
    error: "",
  });
  const sessionRef=useRef(session);sessionRef.current=session;
  const recoveryPending=useRef(null);
  const sessionGeneration=useRef(0);
  const enterOffline=useCallback((reason='')=>{
    if(!sessionRef.current.offline)sessionGeneration.current++;
    const next=offlineSession(sessionRef.current,typeof reason==='string'?reason:'');sessionRef.current=next;setSession(next);
    setSyncState({status:'local',message:'Локальная работа · сервер не подключён'});
  },[]);
  const reportConnectionIssue=useCallback(error=>{
    if(sessionRef.current.user||sessionRef.current.offline)enterOffline(error?.message||'Связь с сервером потеряна.');
    else setSession(previous=>({...previous,error:error?.message||'Сервер недоступен.'}));
  },[enterOffline]);
  const reconnect=useCallback(()=>{
    if(recoveryPending.current)return recoveryPending.current;
    const generation=sessionGeneration.current;
    const attempt=eftApi('session').then(result=>{
      if(generation!==sessionGeneration.current)return false;
      if(!result.user){if(sessionRef.current.offline)setSession(previous=>({...previous,error:'Сеанс сервера завершён. Для синхронизации войдите снова; локальная работа доступна.'}));return false;}
      // A different account must be selected explicitly, never silently switched by a background probe.
      if(sessionRef.current.offline&&sessionRef.current.localOwnerId!=='local'&&String(result.user.id)!==sessionRef.current.localOwnerId)return false;
      rememberOfflineOwner(result.user);const next={ready:true,user:result.user,csrf:result.csrf||'',error:'',offline:false};sessionRef.current=next;setSession(next);return true;
    }).catch(error=>{if(sessionRef.current.offline)setSession(previous=>({...previous,error:error.message}));return false;}).finally(()=>{if(recoveryPending.current===attempt)recoveryPending.current=null;});
    recoveryPending.current=attempt;return attempt;
  },[]);
  useEffect(()=>{
    const failed=event=>reportConnectionIssue(event.detail);
    window.addEventListener('eft:connection-error',failed);
    return()=>window.removeEventListener('eft:connection-error',failed);
  },[reportConnectionIssue]);
  useEffect(()=>{
    if(!session.offline)return;
    const retry=()=>reconnect();const timer=window.setInterval(retry,45000);
    window.addEventListener('online',retry);window.addEventListener('focus',retry);
    return()=>{window.clearInterval(timer);window.removeEventListener('online',retry);window.removeEventListener('focus',retry);};
  },[session.offline,reconnect]);
  const [projects, setProjects] = useState([]);
  const priceStore = useSharedPriceCatalog(session.user, session.csrf, session.offline ? session.localOwnerId : null);
  const [intakes, setIntakes] = useState([]);
  const [unreadIntakes, setUnreadIntakes] = useState(0);
  const intakeRevision = useRef("");
  const [unreadMail, setUnreadMail] = useState(0);
  const [mailStatus, setMailStatus] = useState(null);
  const [refreshError, setRefreshError] = useState("");
  const [lastRefreshAt, setLastRefreshAt] = useState(null);
  const [mailError, setMailError] = useState("");
  const [users, setUsers] = useState([]);
  const [nodeTypeRules, setNodeTypeRules] = useState({});
  const nodeRulesRevision = useRef(0);
  const nodeRulesQueue = useRef(Promise.resolve());
  const [current, setCurrent] = useState(null);
  const currentRef = useRef(null);
  const projectSessions = useRef(new Map());
  const saveQueue = useRef(Promise.resolve());
  const [syncState, setSyncState] = useState({
    status: "local",
    message: "Локальное сохранение",
  });
  const [projectSaveConflict, setProjectSaveConflict] = useState(null);
  const syncingLibraries = useRef(false);
  const libraryRevisions = useRef({
    "plan-library": 0,
    "knowledge-library": 0,
  });
  const libraryBases = useRef({
    "plan-library": [],
    "knowledge-library": [],
  });
  const libraryEdits = useRef({
    "plan-library": 0,
    "knowledge-library": 0,
  });
  const libraryDirty = useRef({
    "plan-library": false,
    "knowledge-library": false,
  });
  const libraryQueues = useRef({
    "plan-library": Promise.resolve(),
    "knowledge-library": Promise.resolve(),
  });

  const readLocalLibrary = useCallback(async (key) =>
    key === "plan-library" ? readPlanLibrary() : listKnowledgeArticles(), []);

  const writeLocalLibrary = useCallback(async (key, payload) => {
    if (key === "plan-library")
      return writePlanLibrary(payload || [], localStorage, { notify: false });
    return replaceKnowledgeArticles(payload || []);
  }, []);

  const saveSharedLibrary = useCallback((key) => {
    const edit = ++libraryEdits.current[key];
    libraryDirty.current[key] = true;
    const run = async () => {
      if(!canSyncSession(session,sessionRef.current))return;
      let payload = await readLocalLibrary(key);
      let revision = libraryRevisions.current[key] || 0;
      try {
        const result = await eftApi("shared", {
          method: "PUT",
          csrf: session.csrf,
          body: { key, revision, payload },
        });
        libraryRevisions.current[key] = Number(result.revision) || revision + 1;
        libraryBases.current[key] = structuredClone(payload);
      } catch (error) {
        if (error.code !== "revision_conflict") throw error;
        const remote = await eftApi("shared", { query: { key } });
        if(!canSyncSession(session,sessionRef.current))return;
        const submitted = payload;
        payload = mergeLibraryEntries(submitted, remote.payload || [], libraryBases.current[key]);
        if (libraryEdits.current[key] !== edit)
          payload = mergeLibraryEntries(await readLocalLibrary(key), payload, submitted);
        payload = await writeLocalLibrary(key, payload);
        revision = Number(remote.revision) || 0;
        const result = await eftApi("shared", {
          method: "PUT",
          csrf: session.csrf,
          body: { key, revision, payload },
        });
        libraryRevisions.current[key] = Number(result.revision) || revision + 1;
        libraryBases.current[key] = structuredClone(payload);
      }
      if (libraryEdits.current[key] === edit) {
        libraryDirty.current[key] = false;
        setSyncState({ status: "saved", message: "Общие библиотеки синхронизированы" });
      }
    };
    setSyncState({ status: "saving", message: "Сохраняем общую библиотеку…" });
    const queued = libraryQueues.current[key].catch(() => {}).then(run);
    libraryQueues.current[key] = queued;
    return queued.catch((error) => {
      setSyncState({ status: "error", message: `Библиотеки: ${error.message}` });
      throw error;
    });
  }, [readLocalLibrary, session.user?.id, session.csrf, writeLocalLibrary]);

  const refresh = useCallback(async (includeIntakes = true) => {
    if (!session.user) return;
    const requests = [eftApi("projects"), includeIntakes ? eftApi("intakes") : Promise.resolve(null)];
    if (session.user.role === "admin") requests.push(eftApi("users"));
    let projectResult, intakeResult, userResult;
    try {
      [projectResult, intakeResult, userResult] = await Promise.all(requests);
    } catch (error) {
      setRefreshError(error.message);
      if (error.code === 'authentication_required') enterOffline('Сеанс сервера завершён. Продолжайте локально или войдите для синхронизации.');
      throw error;
    }
    if(sessionRef.current.user?.id!==session.user.id)return;
    setProjects(projectResult.projects || []);
    if (intakeResult) {
      intakeRevision.current = intakeResult.revision || "";
      setIntakes(intakeResult.intakes || []);
      setUnreadIntakes(Number(intakeResult.unread || 0));
    }
    setUsers(userResult?.users || []);
    setRefreshError("");
    setLastRefreshAt(new Date().toISOString());
  }, [session.user]);

  const syncLibraries = useCallback(async () => {
    if (!session.user || syncingLibraries.current) return;
    syncingLibraries.current = true;
    try {
      const [remotePlans, remoteKnowledge] = await Promise.all([
        eftApi("shared", { query: { key: "plan-library" } }),
        eftApi("shared", { query: { key: "knowledge-library" } }),
      ]);
      if(sessionRef.current.user?.id!==session.user.id)return;
      for (const [key, remote] of [
        ["plan-library", remotePlans],
        ["knowledge-library", remoteKnowledge],
      ]) {
        const remoteRevision = Number(remote.revision) || 0;
        const localRevision = libraryRevisions.current[key] || 0;
        if (remoteRevision === 0) {
          const local = await readLocalLibrary(key);
          if (local.length) await saveSharedLibrary(key);
          continue;
        }
        if (remoteRevision !== localRevision) {
          if (libraryDirty.current[key]) {
            await saveSharedLibrary(key);
          } else if (localRevision === 0) {
            // A new browser session can already contain folders and plans that
            // have never reached the server. Reconcile before replacing cache.
            const local = await readLocalLibrary(key);
            const initial = reconcileInitialLibrary(local, remote.payload || []);
            libraryBases.current[key] = structuredClone(remote.payload || []);
            libraryRevisions.current[key] = remoteRevision;
            await writeLocalLibrary(key, initial.entries);
            if (initial.needsUpload) await saveSharedLibrary(key);
          } else {
            libraryBases.current[key] = structuredClone(await writeLocalLibrary(key, remote.payload || []));
            libraryRevisions.current[key] = remoteRevision;
          }
        }
      }
      setSyncState({ status: 'saved', message: 'Общие библиотеки синхронизированы' });
    } catch (error) {
      setSyncState({ status: 'error', message: `Библиотеки: ${error.message}` });
      throw error;
    } finally {
      syncingLibraries.current = false;
    }
  }, [session.user, readLocalLibrary, saveSharedLibrary, writeLocalLibrary]);

  const refreshNodeTypeRules = useCallback(async () => {
    if (!session.user) return;
    const remote = await eftApi("shared", { query: { key: "node-type-rules" } });
    if(sessionRef.current.user?.id!==session.user.id)return;
    const revision = Number(remote.revision) || 0;
    if (revision > nodeRulesRevision.current) {
      nodeRulesRevision.current = revision;
      const rules=normalizeNodeTypeRules(remote.payload);setNodeTypeRules(rules);cacheRules(session.user.id,rules);
    }
  }, [session.user]);

  const saveNodeTypeRule = useCallback((type, rule) => {
    if (!session.user || session.user.role === 'viewer') return Promise.reject(new Error('Для общей правки нужен доступ сотрудника.'));
    const run = async () => {
      for (let attempt = 0; attempt < 3; attempt++) {
        const remote = await eftApi("shared", { query: { key: "node-type-rules" } });
        const base = normalizeNodeTypeRules(remote.payload);
        const payload = { ...base };
        if (rule) payload[type] = { ...rule, updatedAt: new Date().toISOString() };
        else delete payload[type];
        const normalized = normalizeNodeTypeRules(payload);
        if (rule && (!normalized[type] || !normalized[type].note)) throw new Error('Укажите тип, размер крепежа и основание общей нормы.');
        try {
          const saved = await eftApi("shared", { method: "PUT", csrf: session.csrf, body: { key: "node-type-rules", revision: Number(remote.revision) || 0, payload: normalized } });
          nodeRulesRevision.current = Number(saved.revision) || 0;
          setNodeTypeRules(normalized);cacheRules(session.user.id,normalized);
          return normalized[type] || null;
        } catch (error) {
          if (error.code !== 'revision_conflict' || attempt === 2) throw error;
        }
      }
    };
    const pending = nodeRulesQueue.current.catch(() => {}).then(run);
    nodeRulesQueue.current = pending;
    return pending;
  }, [session.user, session.csrf]);

  const refreshMailStatus = useCallback(async () => {
    if (!session.user) return;
    const result = await eftApi("mail-status");
    setMailStatus(result.mail || null);
    setUnreadMail(Number(result.mail?.unread || 0));
    setMailError("");
  }, [session.user]);

  useEffect(() => {
    if (session.user) return;
    if(!session.offline){nodeRulesRevision.current = 0;setNodeTypeRules({});}
    setProjects([]);setIntakes([]);setUsers([]);setUnreadIntakes(0);setUnreadMail(0);setMailStatus(null);
  }, [session.user,session.offline]);
  useEffect(()=>{
    if(!session.offline)return;let active=true;const owner=session.localOwnerId;
    readCachedRules(owner).then(saved=>{if(active&&saved?.payload)setNodeTypeRules(normalizeNodeTypeRules(saved.payload));});
    return()=>{active=false;};
  },[session.offline,session.localOwnerId]);

  useEffect(() => {
    if (!isProductionCalculator()) {
      setSession({ ready: true, user: null, csrf: "", error: "" });
      return undefined;
    }
    let alive=true;const generation=sessionGeneration.current;
    eftApi('session').then(result=>{
      if(!alive||generation!==sessionGeneration.current)return;
      if(result.user){rememberOfflineOwner(result.user);const next={ready:true,user:result.user,csrf:result.csrf||'',error:'',offline:false};sessionRef.current=next;setSession(next);}
      else if(readOfflineOwner())enterOffline('Сеанс сервера завершён. Можно продолжать локально.');
      else setSession({ready:true,user:null,csrf:'',error:''});
    }).catch(error=>{if(!alive||generation!==sessionGeneration.current)return;if(readOfflineOwner())enterOffline(error.message);else setSession({ready:true,user:null,csrf:'',error:error.message});});
    return ()=>{alive=false;};
  }, []);

  useEffect(() => {
    if (!session.user) return;
    refresh().catch((error) =>
      setSyncState({ status: "error", message: error.message }),
    );
    syncLibraries().catch((error) =>
      setSyncState({
        status: "error",
        message: `Библиотеки: ${error.message}`,
      }),
    );
    refreshNodeTypeRules().catch((error) => setSyncState({ status: 'error', message: `Общие правила узлов: ${error.message}` }));
    refreshMailStatus().catch((error) => setMailError(error.message));
  }, [session.user, refresh, syncLibraries, refreshMailStatus, refreshNodeTypeRules]);

  useEffect(() => {
    if (!session.user) return undefined;
    let active = true;
    let pending = false;
    const poll = async () => {
      if (pending || document.hidden) return;
      pending = true;
      try {
        const result = await eftApi("intake-revision");
        if (!active) return;
        if (result.revision !== intakeRevision.current) await refresh();
        else await refresh(false);
      } catch (error) {
        if (active && error.status === 404) await refresh().catch((failure) => setRefreshError(failure.message));
        else if (active) setRefreshError(error.message);
      } finally { pending = false; }
    };
    const timer = window.setInterval(() => {
      if (document.hidden || pending) return;
      poll();
      syncLibraries().catch((error) =>
        setSyncState({ status: "error", message: `Библиотеки: ${error.message}` }),
      );
      refreshNodeTypeRules().catch((error) => setSyncState({ status: 'error', message: `Общие правила узлов: ${error.message}` }));
    }, 45000);
    return () => { active = false; window.clearInterval(timer); };
  }, [session.user, refresh, syncLibraries, refreshNodeTypeRules]);

  useEffect(() => {
    if (!session.user) return undefined;
    const timer = window.setInterval(() => !document.hidden && refreshMailStatus().catch((error) => setMailError(error.message)), 60000);
    return () => window.clearInterval(timer);
  }, [session.user, refreshMailStatus]);

  useEffect(() => {
    if (!session.user) return undefined;
    const uploadPlans = () => saveSharedLibrary("plan-library").catch(() => {});
    const uploadKnowledge = () => saveSharedLibrary("knowledge-library").catch(() => {});
    window.addEventListener("eft:plan-library-changed", uploadPlans);
    window.addEventListener("eft:knowledge-library-changed", uploadKnowledge);
    return () => {
      window.removeEventListener("eft:plan-library-changed", uploadPlans);
      window.removeEventListener(
        "eft:knowledge-library-changed",
        uploadKnowledge,
      );
    };
  }, [session.user, saveSharedLibrary]);

  const login = useCallback(async (username, password) => {
    const generation=++sessionGeneration.current;
    let result;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        result = await eftApi("login", { method: "POST", body: { username, password } });
        break;
      } catch (error) {
        if (error.code !== 'database_unavailable' || attempt === 2) throw error;
        await new Promise(resolve => window.setTimeout(resolve, (attempt + 1) * 1000));
      }
    }
    if(generation!==sessionGeneration.current)throw new Error('Вход прерван. Повторите попытку.');
    rememberOfflineOwner(result.user);
    const nextSession={ready:true,user:result.user,csrf:result.csrf||'',error:'',offline:false};sessionRef.current=nextSession;setSession(nextSession);
  }, []);
  const logout = useCallback(async () => {
    ++sessionGeneration.current;forgetOfflineOwner();
    try{await eftApi('logout',{method:'POST',csrf:session.csrf,body:{}});}catch{}
    ++sessionGeneration.current;
    const next={ready:true,user:null,csrf:'',error:''};sessionRef.current=next;setSession(next);
    currentRef.current = null;
    projectSessions.current.clear();
    setCurrent(null);
    setProjectSaveConflict(null);
    nodeRulesRevision.current = 0;
    setNodeTypeRules({});
  }, [session.csrf]);
  const createProject = useCallback(
    async (payload) => {
      setSyncState({ status: "saving", message: "Создаём общий проект…" });
      const result = await eftApi("projects", {
        method: "POST",
        csrf: session.csrf,
        body: { payload },
      });
      currentRef.current = {
        id: result.project.id,
        revision: result.project.revision,
        name: result.project.name,
      };
      projectSessions.current.set(result.project.id, currentRef.current);
      setCurrent(currentRef.current);
      setProjectSaveConflict(null);
      setSyncState({ status: "saved", message: "Общий проект создан" });
      try { await refresh(); }
      catch (error) {
        setRefreshError(error.message);
        setProjects((items) => [{
          ...result.project,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          updated_by: session.user?.displayName || '',
          summary: {
            number: result.project.payload?.meta?.projectNum || '',
            customer: result.project.payload?.meta?.customer || '',
            buildingType: result.project.payload?.meta?.buildingType || '',
            address: result.project.payload?.meta?.address || '',
            floors: result.project.payload?.meta?.floors || '',
            area: projectArea(result.project.payload) || '',
          },
        }, ...items.filter((item) => item.id !== result.project.id)]);
      }
      return result.project;
    },
    [session.csrf, session.user?.displayName, refresh],
  );
  const openProject = useCallback(async (id) => {
    const result = await eftApi("project", { query: { id } });
    currentRef.current = {
      id: result.project.id,
      revision: Number(result.project.revision),
      name: result.project.name,
    };
    projectSessions.current.set(result.project.id, currentRef.current);
    setCurrent(currentRef.current);
    setProjectSaveConflict(null);
    setSyncState({
      status: "saved",
      message: `Открыт общий проект · ревизия ${result.project.revision}`,
    });
    return result.project;
  }, []);
  const activateProjectSession = useCallback((id, revision = 0, name = '',tabId='') => {
    if (!id) {
      currentRef.current = null;
      setCurrent(null);
      setProjectSaveConflict(null);
      setSyncState({ status: 'local', message: 'Локальный проект' });
      return;
    }
    const target=projectSession(projectSessions.current,id,revision,name,tabId);
    currentRef.current = target;
    setCurrent({ ...target });
    setProjectSaveConflict(null);
    setSyncState({ status: 'saved', message: `Общий проект · ревизия ${target.revision}` });
  }, []);
  const listProjectVersions = useCallback(async (id) => {
    const result = await eftApi("versions", { query: { id } });
    return result.versions || [];
  }, []);
  const resolveProjectConflict=useCallback(async(id,revision,payload)=>{
    await saveQueue.current.catch(()=>{});
    // Explicit compare-and-swap only: a newer colleague revision must still reject this write.
    await eftApi('project',{method:'PUT',csrf:session.csrf,body:{id,revision,payload,checkpoint:true}});
    const remote=(await eftApi('project',{query:{id}})).project;
    await refresh();return remote;
  },[session.csrf,refresh]);
  const getProjectVersion = useCallback(async (projectId, versionId) => {
    return getSavedProjectVersion(eftApi, projectId, versionId);
  }, []);
  const restoreProjectVersion = useCallback(async (projectId, versionId) => {
    await saveQueue.current.catch(() => {});
    await restoreSavedProjectVersion(eftApi, projectId, versionId, session.csrf);
    const restored = await openProject(projectId);
    await refresh();
    return restored;
  }, [openProject, refresh, session.csrf]);
  const saveProject = useCallback(
    async (payload, checkpoint = false,expectedTabId) => {
      if (!currentRef.current || !canSyncSession(session,sessionRef.current)) return null;
      const target = currentRef.current;
      if(expectedTabId!==undefined&&target.tabId!==expectedTabId)throw new Error('Вкладка проекта изменилась. Сохраните изменения из исходной вкладки.');
      const run = async () => {
        if(!canSyncSession(session,sessionRef.current))return null;
        if (currentRef.current === target) setSyncState({
          status: "saving",
          message: checkpoint ? "Создаём версию…" : "Сохраняем в общую базу…",
        });
        try {
          const result = await eftApi("project", {
            method: "PUT",
            csrf: session.csrf,
            body: {
              id: target.id,
              revision: target.revision,
              payload,
              checkpoint,
            },
          });
          if(!canSyncSession(session,sessionRef.current))return result;
          Object.assign(target, { revision: result.revision, name: result.name });
          if (currentRef.current === target) {
            setCurrent({ ...target });
            setProjectSaveConflict(null);
            setSyncState({
              status: "saved",
              message: `Общая база · ревизия ${result.revision}`,
            });
          }
          return result;
        } catch (error) {
          if (currentRef.current === target && error.code === "revision_conflict")
            setProjectSaveConflict(describeProjectSaveConflict(target, error));
          if (currentRef.current === target) setSyncState({
            status: "error",
            message:
              error.code === "revision_conflict"
                ? describeProjectSaveConflict(target, error)
                : error.message,
            code: error.code,
          });
          throw error;
        }
      };
      saveQueue.current = saveQueue.current.catch(() => {}).then(run);
      return saveQueue.current;
    },
    [session.csrf,session.user?.id],
  );
  const createUser = useCallback(
    async (data) => {
      await eftApi("users", { method: "POST", csrf: session.csrf, body: data });
      await refresh();
    },
    [session.csrf, refresh],
  );
  const updateUser = useCallback(async (data) => {
    const result = await eftApi('user-update', { method: 'POST', csrf: session.csrf, body: data });
    if (result.loggedOut) {
      setSession({ ready: true, user: null, csrf: '', error: '' });
      currentRef.current = null;
      projectSessions.current.clear();
      setCurrent(null);
    } else await refresh();
    return result;
  }, [session.csrf, refresh]);
  const reserveProjectNumber = useCallback(async () => {
    const result = await eftApi("project-number", {
      method: "POST",
      csrf: session.csrf,
      body: {},
    });
    return result.number;
  }, [session.csrf]);
  const deleteProject = useCallback(async (id, password) => {
    await eftApi("project-delete", {
      method: "POST",
      csrf: session.csrf,
      body: { id, password },
    });
    if (currentRef.current?.id === id) {
      currentRef.current = null;
      setCurrent(null);
    }
    projectSessions.current.delete(id);
    await refresh();
  }, [session.csrf, refresh]);
  const deleteIntake = useCallback(async (id, password) => {
    await eftApi("intake-delete", {
      method: "POST",
      csrf: session.csrf,
      body: { id, password },
    });
    await refresh();
  }, [session.csrf, refresh]);
  const markIntakeRead = useCallback(async (id) => {
    const result = await eftApi("intake-read", {
      method: "POST",
      csrf: session.csrf,
      body: { id },
    });
    setIntakes((items) => items.map((item) => item.id === id ? { ...item, is_read: true } : item));
    if (result.newlyRead) {
      if (intakes.some((item) => item.id === id && item.status === "new" && item.recent))
        setUnreadIntakes((count) => Math.max(0, count - 1));
    }
  }, [session.csrf, intakes]);
  const detachProject = useCallback(() => {
    currentRef.current = null;
    setCurrent(null);
    setProjectSaveConflict(null);
    setSyncState({
      status: "local",
      message: "Новый локальный проект — добавьте его в общие проекты",
    });
  }, []);
  const createFromIntake = useCallback(
    async (payload, intakeId) => {
      const created = await createProject(payload);
      try {
        await eftApi("intake-status", {
          method: "POST",
          csrf: session.csrf,
          body: { id: intakeId, status: "imported", projectId: created.id },
        });
        await refresh();
        return created;
      } catch (error) {
        return { ...created, intakeLinkWarning: error.message };
      }
    },
    [createProject, session.csrf, refresh],
  );

  const value = useMemo(
    () => ({
      ...session,
      ...priceStore,
      required: isProductionCalculator(),
      workspaceOwner:String(session.user?.id||session.localOwnerId||'local'),
      projects,
      intakes,
      unreadIntakes,
      unreadMail,
      mailStatus,
      refreshError,
      lastRefreshAt,
      mailError,
      users,
      nodeTypeRules,
      saveNodeTypeRule,
      current,
      syncState,
      syncLibraries,
      projectSaveConflict,
      login,
      enterOffline,
      reconnect,
      reportConnectionIssue,
      logout,
      refresh,
      createProject,
      openProject,
      activateProjectSession,
      listProjectVersions,
      resolveProjectConflict,
      getProjectVersion,
      restoreProjectVersion,
      saveProject,
      createUser,
      updateUser,
      reserveProjectNumber,
      deleteProject,
      deleteIntake,
      markIntakeRead,
      refreshMailStatus,
      createFromIntake,
      detachProject,
    }),
    [
      session,
      priceStore,
      projects,
      intakes,
      unreadIntakes,
      unreadMail,
      mailStatus,
      refreshError,
      lastRefreshAt,
      mailError,
      users,
      nodeTypeRules,
      saveNodeTypeRule,
      current,
      syncState,
      syncLibraries,
      projectSaveConflict,
      login,
      enterOffline,
      reconnect,
      reportConnectionIssue,
      logout,
      refresh,
      createProject,
      openProject,
      activateProjectSession,
      listProjectVersions,
      resolveProjectConflict,
      getProjectVersion,
      restoreProjectVersion,
      saveProject,
      createUser,
      updateUser,
      reserveProjectNumber,
      deleteProject,
      deleteIntake,
      markIntakeRead,
      refreshMailStatus,
      createFromIntake,
      detachProject,
    ],
  );
  return <TeamContext.Provider value={value}>{children}</TeamContext.Provider>;
}

export function useTeam() {
  const value = useContext(TeamContext);
  if (!value)
    throw new Error("useTeam должен использоваться внутри TeamProvider");
  return value;
}
