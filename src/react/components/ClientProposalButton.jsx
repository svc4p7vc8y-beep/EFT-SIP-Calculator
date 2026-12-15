import { useId, useRef, useState } from 'react';
import { Box, Download, X } from 'lucide-react';
import { useCurrentPriceAction } from '../cloud/useCurrentPriceAction.js';
import { useTeam } from '../cloud/TeamContext.jsx';
import { formatMoney } from '../utils/format.js';
import '../styles/client-proposal.css';

export default function ClientProposalButton({project,calculation,total,missingPrices}) {
  const dialog=useRef(null);
  const title=useId();
  const [prices,setPrices]=useState(true);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const team=useTeam();
  const localPrices=Boolean(project.localPriceCatalog || team.offline ||
    (team.required && team.priceCatalog.status!=='ready'));
  const prepare=useCurrentPriceAction(async () => {
    try {
      const {downloadClientProposal}=await import('../export/showcase/download.js');
      downloadClientProposal(project,calculation,{prices,localPrices});
      dialog.current?.close();
    } catch (cause) {
      setError(cause.message || 'Не удалось создать HTML. Проверьте проект.');
    }
  });
  const download=async () => {
    if (busy) return;
    setError('');
    setBusy(true);
    try { await prepare(); } finally { setBusy(false); }
  };
  return <>
    <button type="button" className="button secondary no-print proposal-trigger" onClick={()=>{
      setError('');
      setPrices(!missingPrices);
      dialog.current.showModal();
    }}><Box/>3D для клиента</button>
    <dialog className="proposal-dialog no-print" ref={dialog} aria-labelledby={title} onKeyDown={e=>e.stopPropagation()}
      onCancel={event=>{event.stopPropagation();if(busy)event.preventDefault();}}>
      <div className="proposal-heading">
        <h2 id={title}>Проект дома для клиента</h2>
        <button type="button" className="icon-button" disabled={busy} aria-label="Закрыть" onClick={()=>dialog.current.close()}><X/></button>
      </div>
      <p>Один HTML-файл с вращаемой моделью, планом и составом заказа. Открывается в браузере без интернета.</p>
      <label className="proposal-choice">
        <input type="checkbox" checked={prices} disabled={busy||missingPrices} onChange={event=>setPrices(event.target.checked)}/>
        Показать стоимость {prices && <strong>{formatMoney(total)}</strong>}
      </label>
      {missingPrices ? <p>Для части позиций нет цены. Можно скачать проект без сумм.</p> :
        prices && localPrices ? <p>В файле будет отметка о расчёте по локальным ценам.</p> : null}
      <p>В файл войдут номер проекта, названия помещений и позиции клиентской сметы. Перед отправкой проверьте эти данные и вид модели. Цвета и отделка показаны условно.</p>
      {error && <p role="alert">{error}</p>}
      <button type="button" className="button primary" onClick={download} disabled={busy}><Download/>{busy?'Подготовка модели…':'Скачать HTML'}</button>
    </dialog>
  </>;
}
