export const TITLE_FIELDS=[['organization','Организация'],['documentTitle','Название документа'],['objectName','Название объекта'],['projectNumber','Номер проекта'],['customer','Заказчик'],['address','Адрес объекта'],['author','Разработал'],['date','Дата'],['status','Статус'],['note','Примечание']];
export function normalizeAlbumTitle(value={}){
 return Object.fromEntries([...TITLE_FIELDS.filter(([key])=>typeof value?.[key]==='string').map(([key])=>[key,value[key].slice(0,2000)]),['include3D',value?.include3D!==false]]);
}
export function albumTitle(project){
 const meta=project?.meta||{};
 return {organization:'ЭФТ · Энергоэффективные технологии',documentTitle:'Монтажный альбом',objectName:meta.projectName||meta.buildingType||'Домокомплект SIP',projectNumber:meta.projectNum||'',customer:meta.customer||'',address:meta.address||'',author:meta.author||'',date:new Date().toLocaleDateString('sv-SE'),status:'Предварительный комплект',note:'',...normalizeAlbumTitle(project?.documentation?.titlePage)};
}
