import {useRef,useState} from 'react';
import {eftApi} from '../../shared/team-api.js';
import {saveProjectFile} from '../storage/save-project-file.js';
import {validateImportedProject} from '../state/project-import.js';

export default function ProjectConflictActions({project,tab,team,onResolved}){
 const input=useRef(null),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const compare=async()=>{
  setBusy(true);setMessage('');
  try{
   const remote=(await eftApi('project',{query:{id:tab.serverId}})).project;
   const versions=await team.listProjectVersions(tab.serverId);
   const baseVersion=versions.find(v=>Number(v.revision)===Number(tab.serverRevision));
   const base=baseVersion?await team.getProjectVersion(tab.serverId,baseVersion.id):null;
   const packet={format:'eft-revision-comparison',savedAt:new Date().toISOString(),projectId:tab.serverId,localRevision:tab.serverRevision,local:project,remote,base};
   await saveProjectFile(new File([JSON.stringify(packet,null,2)],`Ревизии_${project.meta.projectNum}_${Date.now()}.json`,{type:'application/json'}),{downloadOnly:true});
   setMessage(`Сохранены локальная ревизия ${tab.serverRevision}, серверная ${remote.revision}${base?' и исходная версия':' (исходная версия отсутствует)'}. Сервер не изменён.`);
  }catch(error){setMessage(error.message);}finally{setBusy(false);}
 };
 const apply=async event=>{
  const file=event.target.files?.[0];event.target.value='';if(!file)return;
  setBusy(true);setMessage('');
  try{
   const packet=JSON.parse(await file.text());
   if(packet.format!=='eft-project-merge'||packet.projectId!==tab.serverId||!Number.isInteger(packet.remoteRevision))throw new Error('Нужен файл объединения именно этого проекта с номером проверенной серверной ревизии.');
   validateImportedProject(packet.payload);
   const result=await team.resolveProjectConflict(tab.serverId,packet.remoteRevision,packet.payload);
   await onResolved(result);
  }catch(error){setMessage(`Объединение не записано: ${error.message}`);}finally{setBusy(false);}
 };
 return <div className="project-conflict-actions"><button className="button secondary" disabled={busy} onClick={compare}>Скачать обе ревизии для сравнения</button><button className="button secondary" disabled={busy} onClick={()=>input.current.click()}>Загрузить объединённый файл</button><input ref={input} hidden type="file" accept=".json" onChange={apply}/>{message?<p role="status">{message}</p>:null}</div>;
}
