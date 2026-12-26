import {priceSync} from '../cloud/price-catalog.js';
import {useProject} from '../state/ProjectContext.jsx';
import {useTeam} from '../cloud/TeamContext.jsx';

const money=x=>Number(x).toLocaleString('ru-RU')+' ₽';
export function PriceSync({calculation}){
 const {priceCatalog,offline,user}=useTeam();
 const {project}=useProject();
 const {online,revision,local,overrides,changes,confirmed}=priceSync(priceCatalog,project);
 const label=online?'Синхронизировано · версия '+revision:
   !user&&!offline?'Локальный прайс · сравнение с сервером недоступно':
   (priceCatalog.status==='loading'&&!offline?'Загрузка общего прайса':'Нет связи с общим прайсом · цены сохранены на устройстве')+(revision?' · копия №'+revision:'');
 return <section className="panel" style={{overflowWrap:'anywhere',padding:12}}>
  <strong role="status">{label}</strong>
  {online&&!changes?<p>{confirmed?'Нет снимка для сравнения с версией №'+confirmed:'Первого подтверждения прайса ещё нет.'}</p>:null}
  {online&&changes?.length===0&&confirmed!==revision?<p>Цены и коды совпадают с подтверждённой версией №{confirmed}.</p>:null}
  {project.localPriceCatalog?<p>Для расчёта выбран прайс проекта «{project.localPriceCatalog.name}». Его правки остаются в этом проекте.</p>:null}
  {local.length>0&&<details><summary>Отличия проекта от {online?'общего прайса':'последней копии'} · {local.length}</summary>
   {local.map(({row,original,key,type})=><p key={key+row.id}>{row.id} · {row.name} — {type==='missing'?'отсутствует в проекте':(original?money(original.price)+' → ':'добавлено в проекте · ')+money(row.price)}</p>)}</details>}
  {overrides.length>0&&<details><summary>Ручные цены строк сметы · {overrides.length}</summary>{overrides.map(o=><p key={o.id}>{o.name||calculation?.lines?.find(l=>l.id===o.id)?.name||o.id} · {money(o.price)}</p>)}</details>}
 </section>;
}
