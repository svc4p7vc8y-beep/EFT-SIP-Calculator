import { useEffect, useState } from 'react';
import { Box, Copy, ExternalLink, RefreshCw, Share2, QrCode } from 'lucide-react';
import { eftApi } from '../../shared/team-api.js';

export function proposalUrl(token){
  return new URL('proposal.html#'+token,location.href).href;
}

const date=ts=>new Date(ts*1000).toLocaleString('ru-RU',{dateStyle:'short',timeStyle:'short'});

function LinkCard({link, onRevoke, onUpdate, busy, current}){
  const url=proposalUrl(link.token);
  const [status,setStatus]=useState('');
  const [qr,setQr]=useState('');
  const [confirm,setConfirm]=useState('');
  const [saving,setSaving]=useState(false);
  const [message,setMessage]=useState('');
  const [failed,setFailed]=useState(false);
  async function update(){
    if(busy||saving)return;
    setSaving(true);setMessage('');setFailed(false);
    try{
      await onUpdate(link);
      setMessage('3D-модель обновлена. Ссылка прежняя. Если страница уже открыта, клиенту достаточно обновить её.');
      setConfirm('');
    }catch(error){
      setFailed(true);
      setMessage(error.message||'Не удалось обновить модель. Проверьте ссылку.');
    }finally{setSaving(false);}
  }
  async function copy(){
    try {
      await navigator.clipboard.writeText(url);
      setStatus('Ссылка скопирована. Вставьте её в чат MAX.');
    } catch {setStatus('Выделите и скопируйте адрес из поля выше.')}
  }
  async function showQr(){
    if(qr){setQr('');return;}
    try{
      const {default:qrGenerator}=await import('qrcode-generator');
      const code=qrGenerator(0,'M');
      code.addData(url);
      code.make();
      setQr(code.createDataURL(12,48));
    }catch{setStatus('Не удалось подготовить QR-код. Скопируйте ссылку.')}
  }
  async function share(){
    try { await navigator.share({title:'ЭФТ · Проект дома',url}); }
    catch(e){if(e.name!=='AbortError')await copy()}
  }
  return <article className="share-card">
    <strong>№ {link.number||'—'} · {link.prices?'Со стоимостью':'Без стоимости'}</strong>
    <small>Создана {date(link.created)} · Открытий {link.views}</small>
    <small>{link.expires?'До '+date(link.expires):'Без ограничения срока'}</small>
    <input aria-label="Ссылка для клиента" value={url} readOnly onFocus={event=>event.target.select()} />
    <div className="share-actions">
      <button type="button" className="button primary" onClick={copy}><Copy/>Копировать ссылку</button>
      {navigator.share&&<button type="button" onClick={share}><Share2/>Поделиться</button>}
      <button type="button" onClick={showQr} aria-expanded={!!qr}><QrCode/>QR-код</button>
      <a href={url} target="_blank" rel="noreferrer"><ExternalLink/>Открыть</a>
    </div>
    {status&&<small role="status">{status}</small>}
    {qr&&<div className="share-qr"><img width="180" height="180" src={qr} alt="QR-код презентации"/>
      <a href={qr} download="EFT-QR.gif">Скачать QR-код для печати</a></div>}
    {current && confirm!=='revoke' && (confirm==='model' ? <div className="model-confirm">
      <strong>Заменить 3D-модель {link.number?'проекта № '+link.number:'проекта без номера'}?</strong>
      <small>Все получатели увидят модель из открытого проекта. План, состав заказа, цены и срок действия останутся прежними.</small>
      <div className="share-actions">
        <button type="button" className="button primary" disabled={busy||saving} onClick={update}>
          {saving?'Обновляем модель…':'Подтвердить замену'}
        </button>
        <button type="button" disabled={busy||saving} onClick={()=>{setConfirm('');setMessage('');}}>Отмена</button>
      </div>
    </div> : <button type="button" className="update-model" disabled={busy||!link.revision}
      onClick={()=>{setConfirm('model');setMessage('');}}><Box/>Обновить 3D-модель</button>)}
    {!current&&<small>Для обновления модели откройте проект {link.number?'№ '+link.number:'без номера'}.</small>}
    {message&&<small role={failed?'alert':'status'}>{message}</small>}
    {confirm==='revoke'?<div className="share-actions">
      <span>Ссылка перестанет открываться у всех получателей.</span>
      <button type="button" disabled={busy} onClick={()=>onRevoke(link.id)}>Отключить</button>
      <button type="button" onClick={()=>setConfirm('')}>Отмена</button>
    </div>:!confirm&&<button className="revoke-link" type="button" disabled={busy} onClick={()=>{setConfirm('revoke');setMessage('');}}>Отключить ссылку</button>}
  </article>;
}

export default function ProposalLinks({csrf,created,number,reset,updating,onUpdate}){
  const [links,setLinks]=useState(created?[created]:[]);
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [all,setAll]=useState(false);
  async function refresh(signal){
    setBusy(true);setError('');
    try{
      const result=await eftApi('proposal.list',{signal});
      if(signal?.aborted)return;
      setLinks(result.links);
      if(created&&!result.links.some(link=>link.id===created.id))reset();
    }catch(e){if(!signal?.aborted)setError(e.message)}
    finally{if(!signal?.aborted)setBusy(false)}
  }
  useEffect(()=>{
    const controller=new AbortController();
    refresh(controller.signal);
    return ()=>controller.abort();
  },[csrf]);
  async function update(link){
    const next=await onUpdate(link);
    setLinks(items=>items.map(item=>item.id===link.id?next:item));
  }
  async function revoke(id){
    setBusy(true);setError('');
    try{
      await eftApi('proposal.revoke',{method:'POST',csrf,body:{id}});
      setLinks(items=>items.filter(item=>item.id!==id));
      if(id===created?.id)reset();
    }catch(e){setError(e.message)}
    finally{setBusy(false)}
  }
  const active=created?links.filter(link=>link.id===created.id):links.filter(l=>all||l.number===number);
  return <section className="proposal-links">
    <div className="proposal-heading">
      <strong>{created?'Ссылка готова':'Мои активные ссылки'}</strong>
      <button type="button" aria-label="Обновить список ссылок и счётчики" disabled={busy||updating} onClick={()=>refresh()}><RefreshCw size={17}/></button>
    </div>
    {!created&&<label><input type="checkbox" checked={all} disabled={busy||updating} onChange={event=>setAll(event.target.checked)}/> Все мои проекты</label>}
    {error&&<p role="alert">{error}</p>}
    {active.map(link=><LinkCard key={link.id} link={link} current={link.number===number} onUpdate={update} onRevoke={revoke} busy={busy||updating}/>)}
    {!active.length&&!error&&<p>{busy?'Загрузка…':'Активных ссылок нет.'}</p>}
    <small>Каждое открытие страницы учитывается, включая ваши проверки. Отключение закрывает последующий доступ. Уже загруженные копии останутся у получателей.</small>
  </section>;
}
