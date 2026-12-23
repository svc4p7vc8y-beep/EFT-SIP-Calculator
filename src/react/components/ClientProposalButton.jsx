import { useId, useRef, useState } from 'react';
import { Box, Download, Link2, X } from 'lucide-react';
import { useCurrentPriceAction } from '../cloud/useCurrentPriceAction.js';
import { useTeam } from '../cloud/TeamContext.jsx';
import { formatMoney } from '../utils/format.js';
import { eftApi } from '../../shared/team-api.js';
import ProposalLinks from './ProposalLinks.jsx';
import '../styles/client-proposal.css';

export default function ClientProposalButton({project,calculation,total,missingPrices}) {
  const dialog=useRef(null);
  const title=useId();
  const [prices,setPrices]=useState(true);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const team=useTeam();
  const online=Boolean(team.user&&team.csrf&&!team.offline&&team.user.role!=='viewer');
  const [days,setDays]=useState(30);
  const [created,setCreated]=useState(null);
  const [page,setPage]=useState('new');
  const [opened,setOpened]=useState(false);
  const manage=online&&page==='links';
  const localPrices=Boolean(project.localPriceCatalog || team.offline ||
    (team.required && team.priceCatalog.status!=='ready'));
  const prepare=useCurrentPriceAction(async (publish) => {
    try {
      if (publish) {
        if(!online)throw new Error('Для создания ссылки войдите в общую базу.');
        const {clientProposal}=await import('../export/showcase/proposal.js');
        const snapshot=clientProposal(project,calculation,{prices,localPrices});
        const result=await eftApi('proposal.create',{method:'POST',csrf:team.csrf,body:{snapshot,days}});
        setCreated(result.link);
        setPage('links');
        return;
      }
      const {downloadClientProposal}=await import('../export/showcase/download.js');
      downloadClientProposal(project,calculation,{prices,localPrices});
      dialog.current?.close();
    } catch (cause) {
      setError(cause.message || 'Не удалось подготовить презентацию. Проверьте проект.');
    }
  });
  async function updateModel(link) {
    setBusy(true);
    try {
      const {clientModelUpdate}=await import('../export/showcase/proposal.js');
      const body=clientModelUpdate(project,calculation,link);
      const result=await eftApi('proposal.updateModel',{method:'POST',csrf:team.csrf,body});
      return result.link;
    } finally { setBusy(false); }
  }
  const prepareFile=async (publish) => {
    if (busy) return;
    setError('');
    setBusy(true);
    try { await prepare(publish); } finally { setBusy(false); }
  };
  return <>
    <button type="button" className="button secondary no-print proposal-trigger" onClick={()=>{
      setError('');
      setPrices(!missingPrices);
      setPage('new');setCreated(null);setOpened(true);
      dialog.current.showModal();
    }}><Box/>3D для клиента</button>
    <dialog className="proposal-dialog no-print" ref={dialog} aria-labelledby={title} onClose={()=>{setOpened(false);setCreated(null);}} onKeyDown={e=>e.stopPropagation()}
      onCancel={event=>{event.stopPropagation();if(busy)event.preventDefault();}}>
      <div className="proposal-heading">
        <h2 id={title}>Проект дома для клиента</h2>
        <button type="button" className="icon-button" disabled={busy} aria-label="Закрыть" onClick={()=>dialog.current.close()}><X/></button>
      </div>
      {online&&<div className="proposal-switch">
        <button type="button" disabled={busy} aria-pressed={!manage} onClick={()=>{setPage('new');setError('');}}>Создать</button>
        <button type="button" disabled={busy} aria-pressed={manage&&!created} onClick={()=>{setCreated(null);setPage('links');setError('');}}>Мои ссылки</button>
      </div>}
      {manage ? opened&&<ProposalLinks key={created?.id||'list'} csrf={team.csrf} created={created} updating={busy} onUpdate={updateModel}
        number={String(project.meta.projectNum??'').trim().slice(0,100)} reset={()=>setCreated(null)}/> : <>
      <p>{online?'Отправьте в MAX ссылку на 3D-дом, план и состав заказа. Вход клиенту не нужен.':'Скачайте автономный HTML. Для создания ссылок нужен вход сотрудника с правом изменения на calc.eftsip.ru.'}</p>
      <label className="proposal-choice">
        <input type="checkbox" checked={prices} disabled={busy||missingPrices} onChange={event=>setPrices(event.target.checked)}/>
        Показать стоимость {prices && <strong>{formatMoney(total)}</strong>}
      </label>
      {missingPrices ? <p>Для части позиций нет цены. Презентация будет без сумм.</p> :
        prices && localPrices ? <p>Использованы локальные цены. Клиент увидит предварительную стоимость на дату расчёта.</p> : null}
      {online&&<label className="share-expiry">Срок действия
        <select value={days} disabled={busy} onChange={e=>setDays(Number(e.target.value))}>
          <option value={7}>7 дней</option><option value={30}>30 дней</option>
          <option value={90}>90 дней</option><option value={0}>Бессрочно</option>
        </select>
      </label>}
      <p>Проверьте номер проекта, названия комнат и позиции сметы. Отделка показана условно.
      {online&&' По ссылке открывается копия на момент создания. Чтобы заменить только 3D-модель, откройте «Мои ссылки».'}</p>
      {error && <p role="alert">{error}</p>}
      {online&&<button type="button" className="button primary" onClick={()=>prepareFile(true)} disabled={busy}><Link2/>{busy?'Подготовка…':'Создать ссылку для MAX'}</button>}
      <button type="button" className={'button proposal-download '+(online?'secondary':'primary')} onClick={()=>prepareFile(false)} disabled={busy}><Download/>Скачать HTML</button>
      </>}
    </dialog>
  </>;
}
