import {parseTemplate} from '../state/parameter-templates.js';

const prefix = owner=>'eft:parameters:v1:'+encodeURIComponent(owner||'local')+':';
export function readLibrary(owner,storage=localStorage){
  const key=prefix(owner),items=[];
  for(let i=0;i<storage.length;i++){
    const name=storage.key(i);
    if(!name?.startsWith(key))continue;
    try{
      const data=JSON.parse(storage.getItem(name));
      items.push({...parseTemplate(data),id:name.slice(key.length),updated:data.updated});
    }catch{ /* Ignore an unreadable entry without overwriting it. */ }
  }
  return items.sort((a,b)=>b.updated-a.updated);
}
export function saveTemplate(owner,template,storage=localStorage){
  const value=parseTemplate(template);
  const items=readLibrary(owner,storage);
  if(items.some(t=>t.id!==template.id && t.name.toLowerCase()===value.name.toLowerCase()))
    throw Error('Такое название уже есть. Выберите другое.');
  const id=template.id||globalThis.crypto.randomUUID();
  const key=prefix(owner)+id;
  if(template.id && items.find(t=>t.id===id)?.updated!==template.updated)
    throw Error('Шаблон изменён в другой вкладке. Сохраните копию или откройте заново.');
  const entry={...value,id,updated:Date.now()};
  storage.setItem(key,JSON.stringify(entry));
  return entry;
}
export function removeTemplate(owner,id,storage=localStorage){
  storage.removeItem(prefix(owner)+id);
}
