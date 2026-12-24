import React,{useState,useEffect,useMemo,useRef} from 'react';
import {Check,Undo2,Redo2,Focus,Plus,Minus,X,Magnet,House,Columns2} from 'lucide-react';
import {planKeyboardCommand} from '../planner/interactions.js';
import {houseContourPoints} from '../planner/geometry.js';
import {calculateFoundation} from '../calculations/foundation-model.js';
import {shiftExterior,faces,faceDistance} from '../planner/exterior-wall-edit.js';
import {platformLinks,corners,attachCorner} from '../planner/platform-anchors.js';

const mm=n=>Math.round(n*1000);
const names=['↖','↗','↘','↙'];
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const nearest=(p,list)=>list.map((q,i)=>({...q,index:i,d:dist(p,q)})).sort((a,b)=>a.d-b.d)[0];
const vector=(l,p)=>l.n.x*p.x+l.n.y*p.y;
const platformName=(t,i)=>(t.kind==='porch'?'Крыльцо':'Терраса')+' '+(i+1);
function Button({name,icon:Icon,children,...rest}){
  return <button type="button" aria-label={name} {...rest}>{Icon&&<Icon/>}{children}</button>;
}
export default function ExteriorWallDesk({initialSize,project,plan,floor,api,onSave,history,fit,zoom,onZoom,onExit,onBack,children}){
  const [picked,setPicked]=useState(0),[anchors,setAnchors]=useState(false);
  const [site,setSite]=useState(0),[corner,setCorner]=useState(0);
  const [notice,setNotice]=useState(''),[drag,setDrag]=useState(0);
  const [stack,setStack]=useState([]),[future,setFuture]=useState([]);
  const pointer=useRef(null),signature=useMemo(()=>JSON.stringify(plan),[plan]);
  const current=stack.at(-1)?.plan||plan,dirty=!!stack.length;
  const stale=dirty&&signature!==stack[0].signature;
  const ring=useMemo(()=>houseContourPoints(current),[current]),lines=useMemo(()=>faces(ring),[ring]);
  const edge=lines[picked]||lines[0],alongX=Math.abs(edge.n.x)>Math.abs(edge.n.y);
  const platforms=current.platforms||[],t=platforms[site],settings=floor===1?project.settings.piles:null;
  const piles=useMemo(()=>settings&&project.services.foundation?calculateFoundation(current,settings).points:[],[current,settings,project.services.foundation]);
  const links=t?platformLinks(t,ring):[],pt=t&&corners(t)[corner],link=links[corner];
  const house=pt&&nearest(pt,ring),pile=pt&&nearest(pt,piles.filter(p=>p.source!=='platform'));
  const close=()=>!dirty||window.confirm('Выйти без применения изменений наружных стен и площадок?');
  const stop=()=>{pointer.current=null;setDrag(0)};
  const reset=()=>{stop();setStack([]);setFuture([]);setNotice('')};
  function undo(){
    if(dirty){setFuture([stack.at(-1),...future]);setStack(stack.slice(0,-1))}
    else {reset();history.undo()}
    setNotice('');
  }
  function redo(){
    if(future.length&&signature===future[0].signature){setStack([...stack,future[0]]);setFuture(future.slice(1))}
    else if(!dirty)history.redo();
    setNotice('');
  }
  useEffect(()=>{
    api.current={mayLeave:close,back:onBack};
    const key=e=>{
      if(e.target.closest?.('input,textarea,select,dialog,[contenteditable=true]'))return;
      const command=planKeyboardCommand(e);
      if(e.key==='Escape'){if(dirty)reset();else onBack()}
      else if(command==='undo')undo();
      else if(command==='redo')redo();
      else return;
      e.stopPropagation();e.preventDefault();
    };
    window.addEventListener('keydown',key,true);
    return ()=>{api.current=null;window.removeEventListener('keydown',key,true)};
  });
  const push=q=>{setStack([...stack.slice(-19),{plan:q,signature}]);setFuture([]);setNotice('')};
  const [axis,changeAxis]=useState(initialSize||''),[pinEnd,fixEnd]=useState(false);
  const field=axis==='h'?'y':'x',coords=ring.map(p=>p[field]);
  const extent=mm(Math.max(...coords)-Math.min(...coords));
  function changeExtent(e){
    e.preventDefault();
    const value=e.currentTarget.elements.total.valueAsNumber;
    if(value===extent||stale)return;
    const limit=pinEnd?Math.min(...coords):Math.max(...coords);
    const list=lines.filter(l=>Math.abs(l.a[field]-limit)<.0005&&Math.abs(l.b[field]-limit)<.0005);
    if(list.length!==1){setNotice('С этой стороны несколько граней или скос. Выберите отдельную стену.');return}
    try{
      const next=shiftExterior(current,list[0].i,(pinEnd?-1:1)*(value-extent),settings);
      const xs=houseContourPoints(next).map(p=>p[field]);
      if(mm(Math.max(...xs)-Math.min(...xs))!==value)throw Error('Другая стена выступает за новый размер. Измените её отдельно.');
      setPicked(list[0].i);push(next);
    }catch(error){setNotice(error.message)}
  }
  function shift(l,d){
    if(!d||stale)return;
    try{push(shiftExterior(current,l.i,d,settings))}catch(e){setNotice(e.message)}
  }
  function pin(value){
    if(stale||!t)return;
    const q=structuredClone(current);
    attachCorner(q.platforms[site],ring,corner,value);
    push(q);
  }
  function down(e,p,tolerance){
    if(anchors&&t){
      const hit=nearest(p,corners(t));
      if(hit.d<=tolerance){setCorner(hit.index);setNotice('');return true}
      return false;
    }
    const l=lines.reduce((best,a)=>faceDistance(a,p)<faceDistance(best,p)?a:best);
    if(faceDistance(l,p)>Math.max(tolerance,current.wallThickness||.174))return false;
    setPicked(l.i);setNotice('');
    pointer.current={l,p,id:e.pointerId,x:e.clientX,y:e.clientY};return true;
  }
  function delta(e,p){
    const m=pointer.current;
    return Math.hypot(e.clientX-m.x,e.clientY-m.y)<5?0:Math.round((vector(m.l,p)-vector(m.l,m.p))*100)*10;
  }
  function track(e,p){
    if(pointer.current?.id!==e.pointerId)return false;
    setDrag(delta(e,p));return true;
  }
  function up(e,p){
    if(pointer.current?.id!==e.pointerId)return;
    const {l}=pointer.current,d=delta(e,p);stop();shift(l,d);
  }
  function render(p,u){
    const xy=q=>{const b=p(q.x,q.y);return b.x+','+b.y};
    const segment=(l,d)=>[l.a,l.b].map(q=>xy({x:q.x+l.n.x*d/1000,y:q.y+l.n.y*d/1000})).join(' ');
    return <g fill="none" pointerEvents="none">
      {piles.map((q,i)=><circle key={i} cx={p(q.x,q.y).x} cy={p(q.x,q.y).y} r={3.5*u} stroke="#8e5112" strokeWidth={1.4*u} fill="#fff5df"/>)}
      {!anchors&&<polyline points={segment(edge,0)} stroke="#006a50" strokeWidth={6*u}/>}
      {!!drag&&<polyline points={segment(edge,drag)} stroke="#02744b" strokeWidth={5*u} strokeDasharray={8*u+' '+3*u}/>}
      {platforms.map((v,i)=>corners(v).map((q,j)=>{
        const k=platformLinks(v,ring)[j],picked=anchors&&i===site&&j===corner;
        if(!picked&&k.kind==='free'&&(!anchors||i!==site))return null;
        return <g key={v.id+'-'+j} transform={'translate('+xy(q)+') scale('+u+')'}>
          {picked&&<circle r="10" stroke="#1b3146" strokeWidth="2"/>}
          <circle r={picked?6:4} fill={k.kind==='free'?'white':k.kind==='pile'?'#af550a':'#007455'} stroke={k.kind==='free'?'#555':'white'} strokeWidth="1.5"/>
          {picked&&k.kind==='pile'&&<path d="M-3 0H3M0-3V3" stroke="white" strokeWidth="1.5"/>}
        </g>
      }))}
    </g>;
  }
  const msg=stale?'Проект изменился. Отмените предпросмотр.':notice;
  return <>
    <div className="pd-head">
      <div className="pd-actions"><div className="pd-strip">
        <Button name="Перегородки" icon={Columns2} onClick={()=>{if(close())onBack()}}>Перегородки</Button>
        <Button name="Наружные стены" icon={House} aria-pressed={!anchors} onClick={()=>{changeAxis('');setAnchors(false);setNotice('')}}>Стены</Button>
        <Button name="Габариты дома" aria-pressed={!!axis&&!anchors} onClick={()=>{setAnchors(false);changeAxis(axis&&!anchors?'':'w')}}>Габариты</Button>
        <Button name="Привязки площадок" disabled={!platforms.length} icon={Magnet} aria-pressed={anchors} onClick={()=>{setAnchors(!anchors);setNotice('')}}>Привязки</Button>
        <Button name="Вписать план" icon={Focus} onClick={fit}/>
        <Button name="Уменьшить" icon={Minus} onClick={()=>onZoom(Math.max(35,zoom-25))}/>
        <Button name="Увеличить" icon={Plus} onClick={()=>onZoom(Math.min(2000,zoom+25))}/>
        <Button name="Отменить" icon={Undo2} disabled={!dirty&&!history.canUndo} onClick={undo}/>
        <Button name="Повторить" icon={Redo2} disabled={!future.length&&(dirty||!history.canRedo)} onClick={redo}/>
      </div><Button name="Закрыть" icon={X} onClick={()=>{if(close())onExit()}}/></div>
      <div className="pd-strip">
        {anchors&&t?<><select aria-label="Площадка" value={site} onChange={e=>{setSite(+e.target.value);setNotice('')}}>
          {platforms.map((v,i)=><option value={i} key={v.id}>{platformName(v,i)}</option>)}</select>
          {names.map((name,i)=><Button key={i} name={'Угол '+name} aria-pressed={corner===i} onClick={()=>setCorner(i)}>{name} {links[i].kind==='house'?'Дом':links[i].kind==='pile'?'Свая':'Свободно'}</Button>)}</>:
        <><select aria-label="Наружная стена" value={edge.i} onChange={e=>{setPicked(+e.target.value);setNotice('')}}>
          {lines.map(l=><option key={l.i} value={l.i}>С{l.i+1} · {mm(l.len)} мм</option>)}</select>
          <b>{mm(current.house.w)} × {mm(current.house.h)} мм</b><span>Этаж {floor}</span>
          {!!drag&&<b>{drag>0?'+':''}{drag} мм</b>}</>}
      </div>
    </div>
    {children(current,{down,track,up,cancel:stop,render})}
    <div className="pd-foot">
      <div className="pd-actions">
        {anchors&&t?<div className="pd-strip">
          <Button name="Свободно" aria-pressed={link.kind==='free'} onClick={()=>pin({kind:'free'})}>Свободно</Button>
          <Button name="Привязать к дому" aria-pressed={link.kind==='house'} disabled={!house||house.d>.3} onClick={()=>pin({kind:'house',index:house.index})}>Дом · {mm(house.d)} мм</Button>
          <Button name="Привязать к свае" aria-pressed={link.kind==='pile'} disabled={!pile||pile.d>.3} onClick={()=>pin({kind:'pile',x:pile.x,y:pile.y})}>Свая{pile?' · '+mm(pile.d)+' мм':''}</Button>
        </div>:axis?<form className="pd-number" onSubmit={changeExtent}>
          <select aria-label="Габарит" value={axis} onChange={e=>changeAxis(e.target.value)}><option value="w">По горизонтали</option><option value="h">По вертикали</option></select>
          <input key={axis+extent} name="total" aria-label="Новый размер дома, мм" type="number" inputMode="numeric" min="500" max="99999" defaultValue={extent} required/> мм
          <select aria-label="Фиксированная сторона" value={Number(pinEnd)} onChange={e=>fixEnd(!!+e.target.value)}>
            <option value="0">{axis==='w'?'Закрепить левую':'Закрепить верхнюю'}</option><option value="1">{axis==='w'?'Закрепить правую':'Закрепить нижнюю'}</option>
          </select>
          <button>Показать</button>
        </form>:<form className="pd-number" onSubmit={e=>{e.preventDefault();shift(edge,(e.nativeEvent.submitter?.value==='minus'?-1:1)*e.currentTarget.elements.mm.valueAsNumber)}}>
          <label>Сдвиг <input name="mm" aria-label="Сдвиг стены" type="number" inputMode="numeric" min="1" max="99999" defaultValue="100" required/> мм</label>
          <button value="minus" aria-label="Сдвинуть назад">{alongX?'←':'↑'}</button>
          <button value="plus" aria-label="Сдвинуть вперёд">{alongX?'→':'↓'}</button>
        </form>}
        {dirty&&<div className="pd-commit">
          <Button name="Отменить предпросмотр" icon={X} onClick={reset}/>
          <Button className="pd-save" name="Применить" icon={Check} disabled={stale} onClick={()=>{onSave(current);reset()}}>Применить</Button>
        </div>}
      </div>
      <div className="pd-note" role={msg?'alert':'status'}>{msg||[dirty?'Предпросмотр. ':'',anchors?'Привязка сохраняет отступ до угла дома или сваи в пределах 300 мм. Свободный угол не тянет площадку.':
        dirty?'Перед применением проверьте смежные стены, витражи, кровлю и опоры.':'Перетащите стену или задайте сдвиг. Зелёный угол связан с домом, оранжевый — со сваей.'].join('')}</div>
    </div>
  </>;
}
