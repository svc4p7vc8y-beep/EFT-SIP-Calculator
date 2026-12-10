import {useEffect,useState} from 'react';
import {albumTitle,TITLE_FIELDS} from '../state/album-title.js';
export default function AlbumTitleForm({project,onChange}){
 const [draft,setDraft]=useState(()=>albumTitle(project));
 useEffect(()=>setDraft(albumTitle(project)),[project.documentation?.titlePage,project.meta]);
 return <details className="album-title-form"><summary>Заполнить титульный лист</summary><p>Поля сохраняются в проекте после выхода из поля. Штамп на титульном листе не печатается.</p>{TITLE_FIELDS.map(([key,label])=><label key={key}>{label}{key==='note'?<textarea value={draft[key]} onChange={e=>setDraft({...draft,[key]:e.target.value})} onBlur={()=>{if(draft[key]!==albumTitle(project)[key])onChange({[key]:draft[key]});}}/>:<input type={key==='date'?'date':'text'} value={draft[key]} onChange={e=>setDraft({...draft,[key]:e.target.value})} onBlur={()=>{if(draft[key]!==albumTitle(project)[key])onChange({[key]:draft[key]});}}/>}</label>)}<label><span><input type="checkbox" checked={draft.include3D} onChange={e=>{setDraft({...draft,include3D:e.target.checked});onChange({include3D:e.target.checked});}}/> 3D на титуле</span></label></details>;
}
