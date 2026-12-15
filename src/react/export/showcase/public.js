import { resolveEftApiUrl } from '../../../shared/team-api.js';

const $=s=>document.querySelector(s);
function unavailable(retry=false) {
  $('main').hidden=false;
  $('h1').textContent=retry?'Не удалось открыть проект':'Ссылка недоступна';
  $('p').textContent=retry?'Проверьте соединение с интернетом и попробуйте ещё раз.':'Возможно, срок действия истёк или доступ закрыт. Попросите менеджера прислать новую ссылку.';
  $('button').hidden=!retry;
  $('button').onclick=()=>location.reload();
}
async function showContact(){
  try{
    let data;
    if(['localhost','127.0.0.1'].includes(location.hostname)){
      data={enabled:true,url:import.meta.env.VITE_EFT_DEMO_MAX_URL};
    }else{
      const response=await fetch('https://crm.eftsip.ru/api/api.php?action=connectors.max.public',{credentials:'omit',referrerPolicy:'no-referrer'});
      if(!response.ok)return;
      data=await response.json();
    }
    if(data.enabled&&/^https:\/\/max\.ru\/[A-Za-z0-9_.%-]+\?start=eftsip-website$/.test(data.url)){
      $('footer a').href=data.url;
      $('footer').hidden=false;
    }
  } catch { /* The proposal remains available if the contact service is down. */ }
}
async function open(){
  const token=location.hash.slice(1);
  if(!/^[a-f0-9-]{36}\.[a-f0-9]{40}$/.test(token))return unavailable();
  if(document.prerendering)await new Promise(done=>document.addEventListener('prerenderingchange',done,{once:true}));
  try{
    const endpoint=new URL(resolveEftApiUrl(),location.origin);
    endpoint.searchParams.set('action','proposal.open');
    const response=await fetch(endpoint,{method:'POST',credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',
      headers:{'Content-Type':'application/json'},body:JSON.stringify({token})});
    if(response.status===404)return unavailable();
    if(!response.ok)return unavailable(true);
    const {snapshot}=await response.json();
    if(!snapshot?.model?.meshes)return unavailable(true);
    const {renderProposal}=await import('./render.js');
    $('iframe').srcdoc=renderProposal(snapshot);
    $('iframe').hidden=false;
    $('main').hidden=true;
    showContact();
  }catch{unavailable(true)}
}
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
window.addEventListener('hashchange',()=>location.reload());
open();
