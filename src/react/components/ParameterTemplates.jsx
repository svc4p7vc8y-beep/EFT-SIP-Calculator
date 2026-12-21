import {useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {ArrowRight, Building2, CircleCheck, Copy, Download, Fence, House, Layers, PanelTop, PanelsTopLeft, Plug, Save, Trash2, Truck, Upload, X} from 'lucide-react';
import {useTeam} from '../cloud/TeamContext.jsx';
import {useProject} from '../state/ProjectContext.jsx';
import {readLibrary,removeTemplate,saveTemplate} from '../storage/parameter-library.js';
import {applyParameterTemplate,captureTemplate,fieldText,parseTemplate,templateDiff,templateFields,templateGroups,templateValue} from '../state/parameter-templates.js';
import {calculateProject} from '../calculations/estimate-engine.js';
import {formatMoney} from '../utils/format.js';
import '../styles/parameter-templates.css';

const icons={foundation:Building2,roof:House,terrace:Fence,engineering:Plug,delivery:Truck,openings:PanelsTopLeft,wall:PanelTop};
const count=(values,fields)=>fields.filter(f=>Object.hasOwn(values,f.path)).length;
function editValue(field,value,update){
  const label=field.label;
  if(field.kind==='number')return <span className="pt-number"><input type="number" aria-label={label}
    min={field.min} max={field.max} step={field.integer?1:'any'} value={value}
    onChange={e=>update(e.target.value===''?'':Number(e.target.value))}/>{field.unit}</span>;
  const options=field.kind==='flag'?[[true,'Да'],[false,'Нет']]:Object.entries(field.options);
  if(options.length>3)return <select aria-label={label} value={value} onChange={e=>update(e.target.value)}>
    {options.map(([id,text])=><option key={id} value={id}>{text}</option>)}</select>;
  return <div className="pt-choices" role="group" aria-label={label}>{options.map(([id,text])=>
    <button key={String(id)} type="button" aria-pressed={value===id} onClick={()=>update(id)}>{text}</button>)}</div>;
}

export default function ParameterTemplates({project,calculation,onClose,onLegacy}){
  const {tabs,activeTabId,getTabProject,commit,checkpoint}=useProject();
  const {workspaceOwner:owner}=useTeam();
  const [library,setLibrary]=useState(()=>{try{return readLibrary(owner)}catch{return []}});
  const capture=()=>captureTemplate(project);
  const [draft,setDraft]=useState(()=>library[0]||capture());
  const [source,setSource]=useState(library[0]?.id||'current');
  const [active,setActive]=useState('floor');
  const [dirty,setDirty]=useState(false);
  const [review,setReview]=useState(null);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const file=useRef(null);
  const excluded=useRef({});
  const group=templateGroups.find(g=>g.id===active);
  const selected=Object.keys(draft.values).length;
  const legacy=project.settings.residentialStandards?.profiles||[];
  const others=tabs.filter(t=>t.id!==activeTabId);
  const clean=()=>!dirty||window.confirm('Закрыть черновик шаблона без сохранения?');
  const close=()=>{if(clean())onClose()};
  function load(item,key,modified=false){
    excluded.current={};
    setDraft(item);setSource(key);setDirty(modified);setError('');setNotice('');setReview(null);
    setActive(templateGroups.find(g=>count(item.values,g.fields))?.id||'floor');
  }
  function change(patch){setDraft({...draft,...patch});setDirty(true);setError('');setNotice('')}
  function select(key){
    if(!clean())return;
    if(key==='current')return load(capture(),key);
    if(key.startsWith('tab:')){
      const other=getTabProject(key.slice(4));
      return load(captureTemplate(other,other.meta.projectName||'Проект '+other.meta.projectNum),key);
    }
    if(key.startsWith('legacy:')){
      const old=legacy[Number(key.slice(7))];
      return load(captureTemplate({services:old.services,settings:{...old.construction,...old.settings}},old.name),key);
    }
    load(library.find(t=>t.id===key),key);
  }
  function toggle(fields,on){
    const values={...draft.values}, current=capture().values;
    for(const f of fields){
      if(!on){
        if(Object.hasOwn(values,f.path))excluded.current[f.path]=values[f.path];
        delete values[f.path];
      }else if(!Object.hasOwn(values,f.path))values[f.path]=excluded.current[f.path]??current[f.path]??(f.kind==='flag'?false:f.kind==='number'?f.min:Object.keys(f.options)[0]);
    }
    change({values});
  }
  function save(){
    try{
      const item=saveTemplate(owner,draft);
      setLibrary(readLibrary(owner));load(item,item.id);setActive(active);setNotice('Сохранено в этом браузере');
    }catch(e){setError(e.name==='Error'?e.message:'Не удалось сохранить в браузере. Скачайте шаблон файлом.')}
  }
  function remove(){
    if(!window.confirm('Удалить «'+draft.name+'» из библиотеки? Применённые настройки проектов сохранятся.'))return;
    try{removeTemplate(owner,draft.id);setLibrary(readLibrary(owner));load(capture(),'current')}
    catch{setError('Не удалось удалить шаблон.')}
  }
  function download(){
    try{
      const data=parseTemplate(draft);
      const a=document.createElement('a');
      a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
      a.download=data.name.replace(/[^\p{L}\p{N} _.-]/gu,'_')+'.eft-template.json';
      a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
    }catch(e){setError(e.message)}
  }
  async function upload(e){
    const input=e.target.files[0];e.target.value='';
    if(!input||!clean())return;
    try{
      if(input.size>100000)throw Error('Файл слишком большой для шаблона параметров.');
      const item=parseTemplate(JSON.parse(await input.text()));
      load(item,'draft',true);setNotice('Шаблон загружен. Сохраните его для повторного использования.');
    }catch(e){setError(e instanceof SyntaxError?'Не удалось прочитать файл шаблона.':e.message)}
  }
  function preview(){
    try{
      const groups=templateDiff(project,draft);
      const next=applyParameterTemplate(structuredClone(project),draft,calculation.lines);
      const total=groups.length?calculateProject(next).totals.total:calculation.totals.total;
      if(!Number.isFinite(total))throw Error('Проверьте значения шаблона.');
      setError('');setNotice('');setReview({groups,total,project});
    }catch(e){setError('Не удалось проверить шаблон. '+e.message)}
  }
  function apply(){
    if(review.project!==project){preview();setNotice('Проект изменился. Проверьте обновлённый расчёт.');return}
    checkpoint();
    commit(next=>applyParameterTemplate(next,draft,calculation.lines));
    onClose();
  }
  return createPortal(<div className="modal-backdrop pt-backdrop" onKeyDown={e=>{
    e.stopPropagation();
    if(e.key==='Escape'){if(review)setReview(null);else close()}
    if(e.key==='Tab'){
      const controls=[...e.currentTarget.querySelectorAll('button:enabled,input:enabled:not([hidden]),select:enabled')];
      const first=controls[0],last=controls.at(-1);
      if(e.shiftKey&&e.target===first){e.preventDefault();last.focus()}
      if(!e.shiftKey&&e.target===last){e.preventDefault();first.focus()}
    }
  }}>
    <section className="pt-dialog" role="dialog" aria-modal="true" aria-labelledby="pt-title">
      <header><div><h2 id="pt-title">{review?'Что изменится в проекте':'Шаблоны параметров'}</h2>
      <p>{review?draft.name+' → '+(project.meta.projectName||'Текущий проект'):'Переносите выбранные настройки между проектами. Для другого устройства скачайте шаблон.'}</p></div>
      <button type="button" className="icon-button" aria-label="Закрыть шаблоны" onClick={close}><X/></button></header>
      {!review?<><div className="pt-toolbar">
        <label>Источник<select autoFocus value={source} onChange={e=>select(e.target.value)}>
          {source==='draft'&&<option value="draft">Черновик</option>}
          <option value="current">Из текущего проекта</option>
          {library.length>0&&<optgroup label="Мои шаблоны">{library.map(t=><option key={t.id} value={t.id}>{t.name} · {new Date(t.updated).toLocaleString('ru-RU',{dateStyle:'short',timeStyle:'short'})}</option>)}</optgroup>}
          {others.length>0&&<optgroup label="Из открытого проекта">{others.map(t=><option key={t.id} value={'tab:'+t.id}>{t.meta.projectName||t.serverName||'Проект'} · № {t.meta.projectNum}</option>)}</optgroup>}
          {legacy.length>0&&<optgroup label="Стандарты этого проекта">{legacy.map((t,i)=><option key={i} value={'legacy:'+i}>{t.name}</option>)}</optgroup>}
        </select></label>
        <label>Название<input value={draft.name} maxLength={80} onChange={e=>change({name:e.target.value})}/></label>
        <div className="pt-actions">
          <button title="Обновить значения из текущего проекта" aria-label="Обновить из проекта" onClick={()=>{
            const current=capture().values;
            if(window.confirm('Заменить отмеченные значения параметрами текущего проекта?'))
              change({values:Object.fromEntries(Object.keys(draft.values).map(k=>[k,current[k]??draft.values[k]]))});
          }}><House/></button>
          <button title="Создать копию" aria-label="Создать копию" onClick={()=>load({...draft,id:null,name:draft.name.slice(0,70)+' — копия'},'draft',true)}><Copy/></button>
          <button title="Загрузить шаблон" aria-label="Загрузить шаблон" onClick={()=>file.current.click()}><Upload/></button>
          <input type="file" accept=".json" hidden ref={file} onChange={upload}/>
          <button title="Скачать шаблон" aria-label="Скачать шаблон" onClick={download}><Download/></button>
          {draft.id&&<button title="Удалить шаблон" aria-label="Удалить шаблон" onClick={remove}><Trash2/></button>}
        </div>
      </div>
      <div className="pt-body">
        <div className="pt-groups"><div className="pt-select"><button onClick={()=>toggle(templateFields,true)}>Все</button><button onClick={()=>toggle(templateFields,false)}>Снять все</button></div>
        {templateGroups.map(g=>{const Icon=icons[g.id]||Layers;
          return <button key={g.id} aria-pressed={active===g.id} onClick={()=>setActive(g.id)}><Icon/>{g.title}<small>{count(draft.values,g.fields)}/{g.fields.length}</small></button>})}</div>
        <div className="pt-fields" key={active}>
          <label className="pt-all"><input type="checkbox" checked={count(draft.values,group.fields)===group.fields.length} onChange={e=>toggle(group.fields,e.target.checked)}/>{group.title} целиком</label>
          <p>Галочка переносит значение. Без галочки параметр останется как в проекте.</p>
          {source.startsWith('legacy:')&&<p className="pt-warning">Из старого стандарта доступны только совместимые поля. Проверьте значения перед сохранением.</p>}
          {group.fields.map(f=>{const included=Object.hasOwn(draft.values,f.path),value=draft.values[f.path],original=templateValue(project,f.path);
          return <div className="pt-field" key={f.path}>
            <label><input type="checkbox" checked={included} onChange={e=>toggle([f],e.target.checked)}/>
              <span>{f.label}<small>Сейчас · {fieldText(f,original)}</small></span></label>
            {included?editValue(f,value,v=>change({values:{...draft.values,[f.path]:v}})):<small>Оставить как есть</small>}
          </div>})}
          <p>Контур, габариты, этажи, проёмы, трассы, индивидуальные настройки стен, цены и ручные строки сметы сохраняются.</p>
        </div>
      </div></>:<div className="pt-review" tabIndex={0} ref={el=>el?.focus()}>
        <div className="pt-cost"><span>Расчёт до изменений<strong>{formatMoney(calculation.totals.total)}</strong></span><ArrowRight/><span>После применения<strong>{formatMoney(review.total)}</strong></span></div>
        {review.groups.length===0?<p>Все выбранные параметры уже совпадают.</p>:<>
        <p>Изменение суммы · <strong>{review.total>calculation.totals.total?'+':''}{formatMoney(review.total-calculation.totals.total)}</strong>. Показаны только отличия. Отменить можно одной командой.</p>
        {(dirty||!draft.id)&&<p>Это разовое применение. Для повторного использования вернитесь назад и сохраните шаблон.</p>}
        {review.groups.some(g=>['wall','partitions'].includes(g.id)&&g.fields.some(f=>['sip.wallThickness','sip.partitionType','sip.partitionThickness','sip.partitionFrameSection'].includes(f.path)))&&<p className="pt-warning">Изменится конструкция стен или перегородок. Проверьте внутренние площади и примыкания после пересчёта.</p>}
        {review.groups.map(g=><section key={g.id}><h3>{g.title}</h3>{g.fields.map(f=><div key={f.path}><span>{f.label}</span><del>{fieldText(f,f.before)}</del><strong>{fieldText(f,f.after)}</strong></div>)}</section>)}</>}
      </div>}
      {(error||notice)&&<p className="pt-notice" role={error?'alert':'status'}>{error||notice}</p>}
      <footer>{review?<><button className="button secondary" onClick={()=>setReview(null)}>Назад</button>
        <button className="button primary" disabled={!review.groups.length} onClick={apply}><CircleCheck/>Применить изменения</button></>:<>
        <button className="pt-old" onClick={()=>{if(clean())onLegacy()}}>Прежние стандарты</button>
        <button className="button secondary" onClick={save}><Save/>{draft.id?'Обновить шаблон':'Сохранить шаблон'}</button>
        <button className="button primary" disabled={!selected} onClick={preview}>Проверить · {selected}<ArrowRight/></button></>}</footer>
    </section>
  </div>,document.fullscreenElement||document.body);
}
