import { cacheCatalog, readCachedCatalog } from './offline-session.js';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { eftApi } from '../../shared/team-api.js';

const EMPTY = { status: 'loading', payload: null, revision: 0, canEdit: false, error: '', saving: false };
export function useSharedPriceCatalog(user, csrf, offlineOwner = null) {
  const [priceCatalog, setPriceCatalog] = useState(EMPTY);
  const priceSnapshot=useRef(null);
  priceSnapshot.current=priceCatalog;
  const currentUser = useRef(user?.id);
  currentUser.current = user?.id;
  const latestRevision = useRef(0);
  const pendingRead = useRef(null);
  const writing = useRef(false);
  const accessEpoch = useRef(0);
  const catalogOwner=useRef(null);
  const accept = useCallback((result, acceptAccess = true) => {
    if (!Array.isArray(result.payload?.priceMat) || !Array.isArray(result.payload?.priceLab) || !(result.revision > 0)) throw new Error('Сервер вернул некорректный прайс');
    if (result.revision < latestRevision.current) {
      if (result.revision < (priceSnapshot.current?.revision||0) && priceSnapshot.current?.status==='cached') {
        throw new Error('Сервер вернул более раннюю версию. Сохранена последняя копия прайса.');
      }
      return;
    }
    latestRevision.current = result.revision;
    const previous=priceSnapshot.current;
    if(previous?.confirmation?.revision===result.revision && result.confirmation?.revision!==result.revision) {
      result={...result,confirmation:previous.confirmation,confirmedPayload:previous.payload};
    }
    cacheCatalog(currentUser.current,result);
    setPriceCatalog(previous => ({ ...previous, ...result,
      // A GET started before confirmation can finish later at the same catalog revision.
      confirmation: previous.confirmation?.revision === result.revision ? previous.confirmation : result.confirmation,
      canEdit: acceptAccess ? result.canEdit : previous.canEdit, payload: previous.revision === result.revision ? previous.payload || result.payload : result.payload, status: 'ready', error: '', checkedAt: new Date().toISOString() }));
  }, []);
  const refreshPriceCatalog = useCallback(() => {
    if (!user) return Promise.resolve(null);
    if (pendingRead.current?.userId === user.id) return pendingRead.current.promise;
    const request = { userId: user.id, accessEpoch: accessEpoch.current };
    request.promise = eftApi('price-catalog').then(result => {
      if (currentUser.current !== user.id) throw new Error('Сеанс прайса изменился');
      accept(result, request.accessEpoch === accessEpoch.current); return result;
    }).catch(error => {
      if (currentUser.current === user.id) setPriceCatalog(previous => ({ ...previous, status: 'error', canEdit:false, error: error.message }));
      throw error;
    }).finally(() => { if (pendingRead.current === request) pendingRead.current = null; });
    pendingRead.current = request;
    return request.promise;
  }, [user?.id, accept]);
  useEffect(() => {
    pendingRead.current = null;
    const owner=String(user?.id||offlineOwner||'');
    const sameOwner=owner&&catalogOwner.current===owner;catalogOwner.current=owner;
    if(!sameOwner)latestRevision.current=0;
    setPriceCatalog(previous=>sameOwner?{...previous,canEdit:false,status:previous.payload?'cached':'loading'}:EMPTY);
    let alive=true;
    readCachedCatalog(user?.id||offlineOwner).then(cached=>{
      if(!alive||!cached||cached.revision<=latestRevision.current)return;
      latestRevision.current=cached.revision;
      setPriceCatalog(previous=>({...previous,payload:cached.payload,revision:cached.revision,
        confirmation:cached.confirmation,confirmedPayload:cached.confirmedPayload,
        status:'cached',canEdit:false,cachedAt:cached.savedAt}));
    }).catch(()=>{});
    if (!user) return ()=>{alive=false;};
    const refresh = () => refreshPriceCatalog().catch(() => {});
    refresh();
    const timer = window.setInterval(() => { if (!document.hidden) refresh(); }, 15000);
    window.addEventListener('focus', refresh);
    window.addEventListener('online', refresh);
    return () => { alive=false; window.clearInterval(timer); window.removeEventListener('focus', refresh); window.removeEventListener('online', refresh); };
  }, [user?.id, offlineOwner, refreshPriceCatalog]);
  const setPriceAccess = useCallback(async (lock, password = '') => {
    ++accessEpoch.current;
    const result = await eftApi('price-access', { method: 'POST', csrf, body: { lock, password } });
    if (currentUser.current !== user?.id) throw new Error('Сеанс прайса изменился');
    ++accessEpoch.current;
    setPriceCatalog(previous => ({ ...previous, canEdit: result.canEdit }));
    return result.canEdit;
  }, [csrf, user?.id]);
  const writeCatalog = useCallback(async body => {
    if (writing.current) throw new Error('Дождитесь сохранения предыдущего изменения.');
    writing.current = true;
    setPriceCatalog(previous => ({ ...previous, saving: true }));
    try {
      const result = await eftApi('price-catalog', { method: 'PUT', csrf, body });
      if (currentUser.current !== user?.id) throw new Error('Сеанс прайса изменился');
      accept(result); return result;
    } catch (error) {
      if (currentUser.current === user?.id && (error.code === 'price_conflict' || error.code === 'price_editor_locked')) {
        pendingRead.current = null;
        await refreshPriceCatalog().catch(() => {});
      }
      throw error;
    } finally {
      writing.current = false;
      if (currentUser.current === user?.id) setPriceCatalog(previous => ({ ...previous, saving: false }));
    }
  }, [csrf, user?.id, accept, refreshPriceCatalog]);
  const savePriceCatalog = useCallback(changes => writeCatalog({revision: latestRevision.current, changes}), [writeCatalog]);
  const confirmPriceCatalog = useCallback(async revision => {
    const result = await writeCatalog({confirmRevision: revision});
    if (result.confirmation?.revision !== revision || latestRevision.current !== revision) {
      throw new Error('Подтверждение этой версии не получено. Обновите прайс и проверьте его ещё раз.');
    }
    return result;
  }, [writeCatalog]);
  const loadPriceHistory = useCallback((query = {}) => eftApi('price-history', { query }), []);
  return useMemo(() => ({ priceCatalog, refreshPriceCatalog, savePriceCatalog, confirmPriceCatalog, setPriceAccess, loadPriceHistory }), [priceCatalog, refreshPriceCatalog, savePriceCatalog, confirmPriceCatalog, setPriceAccess, loadPriceHistory]);
}
