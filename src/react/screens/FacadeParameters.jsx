import {houseFrameMaterial} from '../calculations/facade-frame-material.js';
import {useEffect,useRef,useState} from 'react';
import './facade-review.css';
export function FacadeIssueList({issues,onSelect}){
 return <div className="facade-review" aria-label="Ошибки фасада">
   {issues.map((v,i)=><button type="button" key={i} onClick={()=>onSelect(v)}>
    <strong>{i+1}</strong><span>{v.text}</span><span aria-hidden="true">›</span>
   </button>)}
 </div>;
}
const frameFields=['boardWidth','boardDepth','plies','catalog','qty'];
const fieldNames={'Толщина доски, мм':'boardWidth','Ширина доски, мм':'boardDepth','Досок в пакете, шт':'plies','Низ окон, мм':'sill','Отступ от кровли, мм':'inset','Монтажный зазор, мм':'gap','Ось перемычки, мм':'bar','Отметка дополнительной перемычки, мм':'extraBar'};

import {moveFacadeTransom,appendFacadeTransom,removeFacadePost,fullHeightFacade} from '../calculations/facade-design.js';
const field=(label,value,change,step=1)=><label>{label}<input data-facade={fieldNames[label]||(label.startsWith('Количество позиции')?'qty':undefined)} type="number" step={step} value={value??''} onChange={e=>change(e.target.value===''?'':Number(e.target.value))}/></label>;
export default function FacadeParameters({config,patch,envelope,layout,project,focusRequest,review=false}){
 const [tab,setTab]=useState('geometry'),width=envelope.wall.width;
 const frameMaterial=houseFrameMaterial(project);
 const supportCandidates=project.settings.productionCutting.roofSupports.filter(s=>s.facadeId!==config.id&&!s.referenceOnly&&s.type!=='foundation');
 const panel=useRef(),handled=useRef(),[localFocus,focus]=useState(null);
 const request=focusRequest||localFocus;
 useEffect(()=>{
   if(!request||handled.current===request)return;
   const {target,index=0}=request;
   const nextTab=frameFields.includes(target)?'frame':target==='link'?'supports':'geometry';
   if(tab!==nextTab){setTab(nextTab);return;}
   const id=requestAnimationFrame(()=>{
     handled.current=request;
     const controls=panel.current?.querySelectorAll('[data-facade="'+target+'"]');
     const el=controls?.[index]||controls?.[0]||panel.current?.querySelector('input');
     el?.scrollIntoView({block:'center'});el?.focus({preventScroll:true});if(el?.type==='number')el.select();
   });
   return ()=>cancelAnimationFrame(id);
 },[request,tab]);
 return <div className="facade-parameters" ref={panel}>
        {review&&layout.issues?.length>0&&<><b>Нужно исправить · {layout.issues.length}</b><FacadeIssueList issues={layout.issues} onSelect={v=>focus({...v})}/></>}
        <div className="facade-tabs"><button aria-pressed={tab==='geometry'} onClick={()=>setTab('geometry')}>Геометрия</button><button aria-pressed={tab==='frame'} onClick={()=>setTab('frame')}>Каркас</button><button aria-pressed={tab==='supports'} onClick={()=>setTab('supports')}>Опоры</button></div>
        {tab==='geometry'?<>
          <label>Название<input value={config.name} onChange={e=>patch({name:e.target.value})}/></label>
          <button aria-pressed={!!config.fullHeight} title="Сохранить стойки, убрать промежуточные горизонтальные перемычки и заполнить высоту до верхней балки. Изменения сначала показаны на развертке." onClick={()=>patch(fullHeightFacade(config))}>Остекление на всю высоту</button>
          <button aria-pressed={!config.fullHeight} title="Добавить основную перемычку и верхний ряд по скатам. Сохранённые ручные размеры окон остаются проектными." onClick={()=>patch({fullHeight:false,lower:true,upper:true})}>Два ряда с перемычкой</button>
          <div className="facade-fields">{field('Низ окон, мм',config.sillMm,v=>patch({sillMm:v}))}{!config.fullHeight&&field('Ось перемычки, мм',config.transomMm,v=>patch(v===''?{transomMm:''}:moveFacadeTransom(config,'main',v)))}{field('Отступ от кровли, мм',config.headInsetMm,v=>patch({headInsetMm:v}))}{field('Монтажный зазор, мм',config.clearanceMm,v=>patch({clearanceMm:v}))}</div>
          {!config.fullHeight&&layout.members.some(m=>m.key.startsWith('cap-')&&Math.abs(m.a[1]-m.b[1])<.001)&&<button aria-pressed={!!config.extendEdgePosts} onClick={()=>patch({extendEdgePosts:!config.extendEdgePosts})}>Довести крайние стойки до верха прямой балки</button>}
          <button disabled={!Number(config.boardDepthMm)} onClick={()=>patch({headInsetMm:Number(config.boardDepthMm)/2})}>Отступ до оси верхней балки · половина высоты ({Number(config.boardDepthMm)/2} мм)</button>
          <label className="facade-check"><input type="checkbox" data-facade="rows" checked={config.lower} onChange={e=>patch({lower:e.target.checked})}/>Нижний ряд</label><label className="facade-check"><input type="checkbox" checked={config.upper} onChange={e=>patch({upper:e.target.checked})}/>Верхний ряд по скатам</label>
          <button onClick={()=>patch({...moveFacadeTransom(config,'main',Math.round(envelope.mauerlatMm)),headInsetMm:Math.min(Number(config.headInsetMm)||100,100)})}>Перемычка на мауэрлат · {Math.round(envelope.mauerlatMm)} мм</button><button disabled={config.transoms?.length>=24} onClick={()=>patch(appendFacadeTransom(config,Math.max(Number(config.sillMm)+350,Number(config.transomMm)-500)))}>＋ Горизонтальная перемычка</button>{(config.transoms||[]).map(t=><div key={t.id}>{field('Отметка дополнительной перемычки, мм',t.zMm,z=>patch(z===''?{transoms:config.transoms.map(item=>item===t?{...item,zMm:''}:item)}:moveFacadeTransom(config,`transom:${t.id}`,z)),5)}<button onClick={()=>patch({transoms:config.transoms.filter(v=>v.id!==t.id)})}>Убрать перемычку</button></div>)}
          <button onClick={()=>{const peak=envelope.shape.flat(2).reduce((a,b)=>a[1]>b[1]?a:b)[0],overrides={...config.windowOverrides};for(const w of layout.windows.filter(w=>w.key.startsWith('upper-'))){overrides[w.key]={...overrides[w.key],shape:'triangle',apexPosition:w.x+w.width/2<peak?1:0};}patch({windowOverrides:overrides});}}>Треугольные окна симметрично коньку</button>
          <h3 data-facade="posts" tabIndex={-1}>Оси стоек от начала стены</h3><div className="facade-posts">{config.posts.map((x,i)=><div key={i}><label>С{i+1}<input data-facade="axis" aria-label={`Ось стойки ${i+1}`} type="number" value={Math.round(x)} onChange={e=>patch({posts:config.posts.map((v,j)=>i===j?Number(e.target.value):v)})}/></label><button title={`Удалить стойку ${i+1}`} disabled={config.posts.length<=2} onClick={()=>patch(removeFacadePost(config,i))}>×</button></div>)}</div><button disabled={config.posts.length>=12||config.posts.length<2} onClick={()=>{
            const sorted=config.posts.map((x,j)=>({x,ref:config.postRefs?.[j]||'post-'+j})).sort((a,b)=>a.x-b.x);
            let i=1;
            for(let j=2;j<sorted.length;j++)if(sorted[j].x-sorted[j-1].x>sorted[i].x-sorted[i-1].x)i=j;
            sorted.splice(i,0,{x:(sorted[i-1].x+sorted[i].x)/2,ref:'post-'+crypto.randomUUID()});
            patch({posts:sorted.map(v=>v.x),postRefs:sorted.map(v=>v.ref)});
          }}>＋ Стойка в самый широкий пролёт</button>
          <button data-facade="contour" onClick={()=>patch({sourceKey:envelope.key,anchor:[envelope.wall.planStart,envelope.wall.planEnd],widthMm:width})}>Обновить контур стены и кровли</button>
        </>:null}
        {tab==='frame'?<>
          <h3>Пакет досок по проекту</h3><div className="facade-fields">{field('Толщина доски, мм',config.boardWidthMm,v=>patch({boardWidthMm:v}))}{field('Ширина доски, мм',config.boardDepthMm,v=>patch({boardDepthMm:v}))}{field('Досок в пакете, шт',config.plies,v=>patch({plies:v}))}</div>
          {!config.catalogId?<p className="facade-note">Материал дома: {frameMaterial.name}. Сечение и число досок остаются проектными; в смету попадает фактический объём, пересчитанный в единицы этой позиции прайса.</p>:null}<label>Цена прайса относится к<select disabled={!config.catalogId} value={!config.catalogId?'house':config.packagePricing||'board'} onChange={e=>patch({packagePricing:e.target.value})}>{!config.catalogId?<option value="house">Материалу каркаса дома · по объёму</option>:null}<option value="board">Отдельной доске пакета</option><option value="package">Готовому пакету / клеёному брусу</option></select></label>
          <label>Материал пакета<select value={config.catalogId} onChange={e=>patch({catalogId:e.target.value})}><option value="">Как основной каркас дома</option>{project.priceMat.filter(r=>['м³','м3','м.п.','м'].includes(r.unit)).map(r=><option key={r.id} value={r.id}>{r.name} · {r.price} ₽/{r.unit}</option>)}</select></label>
          <label>Рабочий узел, соединения<textarea value={config.nodeRef} onChange={e=>patch({nodeRef:e.target.value})} placeholder="Ссылка на чертёж, соединение пакета, крепёж"/></label><label>Основание / путь до фундамента<input value={config.foundationRef} onChange={e=>patch({foundationRef:e.target.value})} placeholder="Балка, ростверк и узел по проекту"/></label>
          <h3>Крепёж и монтаж по проекту</h3>
          {(config.extras||[]).map((extra,i)=>{const edit=change=>patch({extras:config.extras.map((v,j)=>i===j?{...v,...change}:v)});return <div className="facade-link" key={extra.id}>
            <select aria-label={`Вид позиции фасада ${i+1}`} value={extra.kind} onChange={e=>edit({kind:e.target.value,catalogId:''})}><option value="material">Материал / крепёж</option><option value="labor">Работа</option></select>
            <select data-facade="catalog" aria-label={`Позиция фасада ${i+1}`} value={extra.catalogId} onChange={e=>edit({catalogId:e.target.value})}><option value="">Выберите из прайса</option>{(extra.kind==='labor'?project.priceLab:project.priceMat).map(r=><option key={r.id} value={r.id}>{r.name} · {r.price} ₽/{r.unit}</option>)}</select>
            {field(`Количество позиции ${i+1}`,extra.qty,v=>edit({qty:v}),.01)}<button onClick={()=>patch({extras:config.extras.filter((_,j)=>i!==j)})}>Убрать позицию</button>
          </div>;})}<button onClick={()=>patch({extras:[...(config.extras||[]),{id:crypto.randomUUID(),kind:'material',catalogId:'',qty:''}]})}>＋ Крепёж / работа</button>
          <p className="facade-note">Число досок задаётся проектировщиком. Сборный пакет не приравнивается к заводскому клеёному брусу. Крепёж добавляется в смету по рабочему узлу через проектные позиции.</p>
        </>:null}
        {tab==='supports'?<>
          <h3>Связать опору крыши с фасадом</h3><p className="facade-note">Привязка проверяет геометрию и путь нагрузки. Для перемещения конца включите «Совместить».</p>
          {(config.links||[]).map((link,i)=><div className="facade-link" key={i}><select aria-label={`Опора крыши ${i+1}`} value={link.supportId} onChange={e=>patch({links:config.links.map((v,j)=>i===j?{...v,supportId:e.target.value}:v)})}><option value="">Выберите прогон / балку</option>{supportCandidates.map(s=><option key={s.id} value={s.id}>{s.name||s.id}</option>)}</select><select aria-label={`Конец опоры ${i+1}`} value={link.end} onChange={e=>patch({links:config.links.map((v,j)=>i===j?{...v,end:e.target.value}:v)})}><option value="start">Начало</option><option value="end">Конец</option></select><select data-facade="link" aria-label={`Опорный элемент фасада ${i+1}`} value={link.memberKey} onChange={e=>patch({links:config.links.map((v,j)=>i===j?{...v,memberKey:e.target.value}:v)})}>{layout.members.map(m=><option key={m.key} value={m.key}>{m.name}</option>)}</select><label className="facade-check"><input type="checkbox" checked={!!link.snap} onChange={e=>patch({links:config.links.map((v,j)=>i===j?{...v,snap:e.target.checked}:v)})}/>Совместить конец с верхом элемента</label><button onClick={()=>patch({links:config.links.filter((_,j)=>i!==j)})}>Удалить связь</button></div>)}<button onClick={()=>patch({links:[...(config.links||[]),{supportId:'',end:'end',memberKey:'post-1',snap:false}]})}>＋ Связь с опорой крыши</button>
        </>:null}
</div>;
}
