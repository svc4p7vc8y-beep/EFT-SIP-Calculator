import React,{useState} from 'react';
import {autoInsulate,fullDepthLayers} from '../calculations/insulation-cutting.js';
import {roleProfile} from '../planner/partition-boards.js';
import {PARTITION_BOARD_PROFILES} from '../data/partition-profiles.js';
import {draftDepth,movePartition,wallClearances} from '../planner/partition-editing.js';
import {sideNames,defaultFace,sideRooms,faceDepth,finishedRoom} from '../calculations/partition-layers.js';
import './partition-editor.css';

function Choices({title,value,choices,set}){
  return <div><small>{title}</small><div className="pg-choices">{choices.map(([id,label])=><button type="button" key={id} aria-pressed={value===id} onClick={()=>set(id)}>{label}</button>)}</div></div>;
}
function Num({label,value,set,min=1,max=50000}){
  return <label>{label}<input type="number" inputMode="decimal" min={min} max={max} key={value} defaultValue={value}
    onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();e.currentTarget.blur();}}}
    onBlur={e=>{const n=e.target.valueAsNumber;if(Number.isFinite(n)&&n>=min&&n<=max){if(n!==value)set(n);}else e.target.value=value;}}/></label>;
}
const presets=[
 ['Обычная',{frameProfile:'50x100'}],
 ['Под опору',{bearing:true,bearingProfile:'50x150',frameProfile:'50x150'}],
 ['С заполнением',{frameProfile:'50x100',fill:[{id:'MAT-051',mm:100}]}],
 ['Санузел',{frameProfile:'50x150',faces:{left:{...defaultFace,finish:'paint'},right:{...defaultFace,finish:'tile'}}}],
 ['SIP',{partitionType:'sip',sipThickness:124}]
];
const defaultWall={partitionType:'frame',frameProfile:'50x100',bearing:false,bearingProfile:'',sipThickness:124,fill:[],fillMode:'auto',faces:{},studStep:null};
export function PartitionEditor({plan,project,commitPlan,wall,draft,setDraft,onDraw,onConvert,calculation,floor=1}){
  const [tab,setTab]=useState('main'),[targets,setTargets]=useState([]);
  const defaults=project.settings.sip;
  const w=wall||draft;
  const sip=(w.partitionType||defaults.partitionType)==='sip';
  const profile=(w.bearing?w.bearingProfile:w.frameProfile)||defaults.partitionFrameSection||'50x100';
  const depth=sip?Number(w.sipThickness||defaults.partitionThickness):draftDepth({frameProfile:profile});
  const update=value=>wall?commitPlan(next=>Object.assign(next.walls.find(x=>x.id===wall.id),value)):setDraft({...w,...value});
  const auto=!sip&&autoInsulate(project,w);
  const fill=auto?fullDepthLayers(depth):w.fill||[],total=fill.reduce((n,l)=>n+Number(l.mm),0);
  const materials=project.priceMat.filter(m=>['м3','м³'].includes(m.unit)&&/вата|изоляц|утеплит/i.test(m.name));
  const options=sideNames.map((side,i)=>[side,(i?'Б':'А')+(wall?' · '+[...new Set(sideRooms(plan,w,side,depth).map(o=>o.room.name))].join(', '):'')]);
  const active=project.services.internalFinish&&project.settings.internal.assemblyVersion!==0&&project.settings.internal.mode!=='legacy';
  const face=w.faces?.[tab],changeFace=data=>update({faces:{...w.faces,[tab]:{...defaultFace,...face,...data}}});
  const width=depth+sideNames.reduce((n,k)=>n+faceDepth(w.faces?.[k]),0);
  const spec=Object.fromEntries(Object.keys(defaultWall).map(k=>[k,w[k]??defaultWall[k]]));
  spec.partitionType=sip?'sip':'frame';spec.frameProfile=profile;spec.bearingProfile=profile;
  spec.sipThickness=w.sipThickness||defaults.partitionThickness||124;
  const shift=mm=>{
    if(!mm)return;
    const gaps=wallClearances(plan,w);
    if((gaps[1]!=null&&mm>=gaps[1])||(gaps[0]!=null&&-mm>=gaps[0]))return window.alert('Смещение выходит за границу соседней стены.');
    if(w.bearing&&!window.confirm('Перемещается несущая перегородка. Проверьте опирание балок, прогонов и фундамента. Продолжить?'))return;
    commitPlan(next=>movePartition(next,w.id,mm));
  };
  return <div className="pg-editor">
    {onConvert&&!wall&&plan.layoutMode!=='walls'&&<div className="pg-note">Чтобы замкнутые линии создавали комнаты, включите планировку стенами.
      <button type="button" onClick={onConvert}>Перейти к построению стенами</button></div>}
    <div className="pg-section">
      <div className="pg-cut">{[faceDepth(w.faces?.left),depth,faceDepth(w.faces?.right)].map((n,i)=>n>0?<span key={i} style={{flex:n}} className={i===1?sip?'sip':fill.length?'fill':'empty':'skin'}>{n}</span>:null)}</div>
      <b>{sip?'SIP':'Каркас'} {depth} мм · со слоями {width} мм</b>
      {!active&&width>depth&&<small>Отделка выключена, показана толщина по выбранному составу.</small>}
    </div>
    <Choices title="Настройка" value={tab} choices={[[ 'main','Основа'],...options,...(wall?[['move','Размеры'],['sum','Смета']]:[])]} set={setTab}/>
    {tab==='main'&&<>
      <Choices title="Шаблоны" choices={[...presets,...(plan.partitionTemplates||[])].map(([n])=>[n,n])} set={name=>{
        const item={...defaultWall,...structuredClone([...presets,...(plan.partitionTemplates||[])].find(p=>p[0]===name)[1])};
        if(presets.some(([n])=>n===name)){
          item.frameProfile=roleProfile(defaults.partitionFrameSection,item.frameProfile==='50x150');
          if(item.bearing)item.bearingProfile=item.frameProfile;
        }
        update(item);
      }}/>
      <Choices title="Назначение" choices={[[false,'Обычная'],[true,'Несущая']]} value={!!w.bearing} set={bearing=>{if(!!w.bearing!==bearing){const section=roleProfile(profile,bearing);update(sip?{bearing}:{bearing,bearingProfile:section,frameProfile:section,partitionType:'frame'})}}}/>
      {w.bearing&&<small>Сечение, опоры и узлы требуют проверки по проекту.</small>}
      <Choices title="Конструкция" choices={[[false,'Каркас'],[true,'SIP']]} value={sip} set={v=>update({partitionType:v?'sip':'frame',frameProfile:profile,bearingProfile:profile})}/>
      {sip?<Choices title="Толщина, мм" choices={[124,174,224].map(n=>[n,n])} value={depth} set={sipThickness=>update({sipThickness})}/>:<>
        <Choices title="Доска, мм · 45 мм строганая" choices={PARTITION_BOARD_PROFILES.map(p=>[p.id,p.id.replace('x','×')])} value={profile} set={v=>update({frameProfile:v,bearingProfile:v,partitionType:'frame'})}/>
        <Choices title="Шаг стоек, мм" value={w.studStep||null} choices={[[null,'Общий'],[400,400],[600,600],[625,625]]} set={studStep=>update({studStep})}/>
        <strong>Заполнение · {total} из {depth} мм</strong>
        {autoInsulate(project)&&<Choices title="Утепление при внутренней отделке" choices={[[true,'Весь каркас'],[false,'Вручную']]} value={auto} set={enabled=>update({fillMode:enabled?'auto':'manual'})}/>}
        {auto?<p className="pg-note">По глубине каркаса · {fill.map(l=>l.mm).join(' + ')} мм. Плиты {fill.map(l=>l.stockMm).join(' + ')} мм. Размеры плит задаются во внутренней отделке. Ручные слои сохранены отдельно.</p>:<>
        <p className="pg-note">Между стойками, один раз за каждый слой. Учитывается при включённых перегородках независимо от внутренней отделки.</p>
        {total>depth&&<strong role="alert">Слои толще каркаса на {total-depth} мм</strong>}
        {fill.map((item,i)=><div className="pg-stack" key={i}>
          <select aria-label={'Изоляция '+(i+1)} value={item.id} onChange={e=>update({fill:fill.map((l,j)=>i===j?{...l,id:e.target.value}:l)})}>{materials.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select>
          <Num label="Слой, мм" value={item.mm} max={500} set={mm=>update({fill:fill.map((l,j)=>i===j?{...l,mm}:l)})}/>
          <button type="button" onClick={()=>update({fill:fill.filter((_,j)=>i!==j)})}>Убрать</button>
        </div>)}
        <Choices title="Добавить слой, мм" choices={[[0,'Без заполнения'],[50,'+ 50'],[100,'+ 100']]} set={mm=>update({fill:mm?[...fill,{mm,id:mm===100?'MAT-051':'MAT-100'}]:[]})}/>
        </>}
      </>}
      <button type="button" onClick={()=>{const name=window.prompt('Название шаблона для этого этажа')?.trim();if(name&&!presets.some(p=>p[0]===name))commitPlan(next=>{next.partitionTemplates=[...(next.partitionTemplates||[]).filter(p=>p[0]!==name),[name,structuredClone(spec)]];});}}>Сохранить шаблон</button>
    </>}
    {sideNames.includes(tab)&&<>
      {!active&&<div className="pg-note">Слои сохранены отдельно. Для включения в смету выберите внутреннюю отделку по комнатам.
      <button type="button" onClick={()=>{if(window.confirm('Включить внутреннюю отделку по комнатам для проекта? Смета будет пересчитана по всем включённым помещениям.'))commitPlan((_,p)=>{p.services.internalFinish=true;Object.assign(p.settings.internal,{mode:'rooms',assemblyVersion:1});});}}>Включить внутреннюю отделку</button></div>}
      <Choices title="Отделка стороны" value={face?.finish??'room'} choices={[['room','Как в комнате'],['none','Без обшивки'],['timber','Имитация бруса'],['drywall','ГКЛ'],['paint','ГКЛ + окраска'],['wallpaper','ГКЛ + обои'],['tile','ГКЛВ + плитка']]} set={finish=>finish==='room'?update({faces:{...w.faces,[tab]:null}}):changeFace({finish,...(['timber','none'].includes(finish)&&face?.batten==='metal'?{batten:'none'}:{})})}/>
      {face&&<>
        {!['timber','none'].includes(face.finish)&&<Choices title="Листовая обшивка 12,5 мм" choices={[[1,'Один слой'],[2,'Два слоя']]} value={face.layers} set={layers=>changeFace({layers})}/>}
        {face.finish==='tile'&&<Num label="Плитка с клеем, мм" value={face.tileDepth??12} set={tileDepth=>changeFace({tileDepth})}/>}
        <Choices title="Плёнка по проекту" choices={[['none','Нет'],['vapor','Пароизоляция В'],['wind','Ветрозащита'],['foil','Фольга']]} value={face.film} set={film=>changeFace({film})}/>
        {face.film!=='none'&&<Num label={face.film==='foil'?'Лента, м':'Лента, шт.'} min={0} value={face.tape||0} set={tape=>changeFace({tape})}/>}
        <Choices title="Обрешётка, мм" choices={[['none','Без реек'],['25x50','25×50'],['50x50','50×50'],...(!['timber','none'].includes(face.finish)?[['metal','Профиль 60×27']]:[])]} value={face.batten} set={batten=>changeFace({batten})}/>
        {['25x50','50x50'].includes(face.batten)&&<>
          <Choices title="Направление" choices={[['vertical','Вертикально'],['horizontal','Горизонтально'],['cross','Крест-накрест']]} value={face.direction} set={direction=>changeFace({direction})}/>
          <Num label="Шаг реек, мм" value={face.spacing} min={100} max={2000} set={spacing=>changeFace({spacing})}/>
          <label><input type="checkbox" checked={!!face.extra} onChange={e=>changeFace({extra:e.target.checked})}/> Изоляция в первом слое обрешётки</label>
        </>}
        <button type="button" onClick={()=>update({faces:{...w.faces,[tab==='left'?'right':'left']:structuredClone(face)}})}>Повторить на другой стороне</button>
      </>}
    </>}
    {wall&&tab==='move'&&<>
      <strong>Расстояния до соседних стен по центру</strong>
      {wallClearances(plan,w).map((mm,i)=>mm>0?<Num key={i} label={(i?'Б':'А')+' · в свету, мм'} value={mm} set={v=>shift((v-mm)*(i?-1:1))}/>:null)}
      <form onSubmit={e=>{e.preventDefault();shift(Number(e.target.elements.shift.value));e.target.reset();}}>
        <label>Сдвиг к Б (+) или к А (−), мм<input type="number" name="shift" required/></label>
        <button>Сдвинуть</button>
      </form>
      {active&&sideNames.flatMap(side=>sideRooms(plan,w,side,depth).map(({room})=><small key={side+room.id}>{room.name} · с выбранными слоями {finishedRoom(plan,room).area.toFixed(2)} м²</small>))}
    </>}
    {wall&&tab==='sum'&&<>
      <strong>Заполнение и отделка</strong>
      {auto&&<small>Здесь показан объём стены с запасом. Округление до целых плит учтено в общей смете перегородок.</small>}
      {calculation?.internal?.layers?.panels.filter(p=>p.wallId===w.id&&p.floor===floor).map(p=>{
        const lines=calculation.lines.filter(l=>l.id.includes(p.key+'-'));
        return <div key={p.key}><b>{p.id} · {p.area.toFixed(2)} м²</b>
          {lines.map(l=><div key={l.id}>{l.name} · {l.qty} {l.unit} · {Math.round(l.qty*l.price)} ₽</div>)}
          <b>{Math.round(lines.reduce((sum,l)=>sum+l.qty*l.price,0))} ₽</b>
        </div>;
      })}
      <small>Доски каркаса и рейки закупаются общей партией. Отделка по комнате отражена в её смете.</small>
      {calculation?.internal?.layers?.warnings.map(x=><strong key={x}>{x}</strong>)}
    </>}
    {wall?<details><summary>Применить к другим перегородкам</summary>
      {(plan.walls||[]).map((x,i)=>x.id===wall.id?null:<label key={x.id}><input type="checkbox" checked={targets.includes(x.id)} onChange={e=>setTargets(e.target.checked?[...targets,x.id]:targets.filter(id=>id!==x.id))}/> №{i+1} · {Math.round(Math.hypot(x.x2-x.x1,x.y2-x.y1)*1000)} мм</label>)}
      <button type="button" disabled={!targets.length} onClick={()=>{if(window.confirm('Заменить конструкцию, назначение и слои выбранных стен?')){commitPlan(next=>next.walls.forEach(x=>{if(targets.includes(x.id))Object.assign(x,structuredClone(spec));}));setTargets([]);}}}>Применить · {targets.length}</button>
    </details>:<>
      <Choices title="Привязка линии" value={w.reference||'axis'} choices={[['left','Грань А'],['axis','Ось'],['right','Грань Б']]} set={reference=>update({reference})}/>
      <label><input type="checkbox" checked={!!w.continuous} onChange={e=>update({continuous:e.target.checked})}/> Продолжать рисование</label>
      <button type="button" className="pg-go" onClick={onDraw}>Рисовать перегородку</button>
    </>}
  </div>;
}
