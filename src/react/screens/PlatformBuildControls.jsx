import {balconyFootprint} from '../calculations/terrace-balconies.js';
import {NumberField} from '../components/ui.jsx';
import {platformDeckEnabled} from '../calculations/platform-deck-frame.js';
import {useProject} from '../state/ProjectContext.jsx';
export default function PlatformBuildControls({platformId}){
 const {project,commit}=useProject(),p=project.plan.platforms.find(p=>p.id===platformId);
 if(!p)return null;
 const set=(key,value)=>commit(next=>{const p=next.plan.platforms.find(p=>p.id===platformId);if(p)p[key]=value;return next;});
 const canBuild=project.meta.floors>=2 && p.kind==='terrace';
 const area=canBuild && balconyFootprint(project,p);
 return <fieldset className="platform-build-controls"><legend>Состав площадки</legend>{[['deckEnabled','Настил террасы'],['joistsEnabled','Нижняя рама и лаги']].map(([key,label])=><label key={key}><input type="checkbox" checked={key==='deckEnabled'?platformDeckEnabled(p,project.settings.terrace):p[key]!==false} disabled={key==='deckEnabled'&&project.settings.terrace?.deckBoard==='none'} onChange={e=>{const checked=e.currentTarget.checked;set(key,checked);}}/>{label}</label>)}{project.settings.terrace?.deckBoard==='none'?<small>Для всех площадок выбрано «Нет настила». Чтобы включить его, выберите доску в параметрах «Террасы и крыльцо».</small>:null}<small>Отключение исключает материал и монтаж из расчёта. Опорные столбы и кровля остаются.</small>
   {canBuild && <>
     <label><input type="checkbox" checked={!!p.balconyEnabled} disabled={!area && !p.balconyEnabled}
       onChange={e=>set('balconyEnabled',e.currentTarget.checked)}/>Балкон над террасой</label>
     {!area && <small>Нужна прямоугольная площадка у стены второго этажа. Проверьте примыкание и контур.</small>}
     {p.balconyEnabled && area && <>
       <strong>{Math.round(area.w*1000)} × {Math.round(area.h*1000)} мм · 2 этаж</strong>
       <NumberField label="Высота ограждения балкона" value={p.balconyRailHeightMm??p.railingSettings?.heightMm??950}
         suffix="мм" min={600} max={2000} step={50} onChange={v=>set('balconyRailHeightMm',v)}/>
       <small>{p.include===false || !project.services.terrace ? 'Балкон исключён вместе с террасой.' :
         'В смете учтены рама, лаги, наружные стойки и ограждение. Настил по настройке доски террасы.'}
         {' '}Опирание, крепление к дому и высоту ограждения нужно проверить в рабочем проекте.</small>
     </>}
   </>}
 </fieldset>;
}
