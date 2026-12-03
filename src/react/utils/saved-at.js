// All copy timestamps use Moscow time, independently of the device timezone.
export function formatSavedAt(value) {
  if(value==null||value==='')return 'Дата копии не указана';
  const date=new Date(value);
  if(!Number.isFinite(date.getTime()))return 'Дата копии не указана';
  return new Intl.DateTimeFormat('ru-RU',{timeZone:'Europe/Moscow',dateStyle:'short',timeStyle:'medium'}).format(date)+' МСК';
}
export function copyFileStamp(value=new Date()) {
  const date=new Date(value);
  if(!Number.isFinite(date.getTime()))throw new Error('Некорректная дата копии.');
  return new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Moscow',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).format(date).replace(' ','_').replaceAll(':','-');
}
