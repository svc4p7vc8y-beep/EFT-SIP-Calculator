import {effectiveRoofSupports} from './window-support-headers.js';
import {beamBoardCatalog} from './beam-board-catalog.js';
import { planSupportMaterials, supportCatalog, supportBoardCount } from './plan-support-materials.js';
import { roofSupportMatchesSystem } from '../state/auto-roof-supports.js';

// Plan groups are included by geometry; other project supports keep their opt-in setting.
export function productionEstimateLines(project,system=project.settings?.roof?.structureMode==='manual'?project.settings.roof.rafterSystem:null,windowHeaders) {
 const supports=planSupportMaterials(project,effectiveRoofSupports(project.settings?.productionCutting?.roofSupports||[],windowHeaders)),seen=new Set(),lines=[];
 for(const item of supports){
  if(!roofSupportMatchesSystem(item,system)||(!item.estimateEnabled&&!item.planGroupId)||item.referenceOnly||item.type==='foundation'||seen.has(item.id))continue;
  seen.add(item.id);
  const coords=['x1','y1','z1','x2','y2','z2'].map(k=>item[k]===''?NaN:Number(item[k]));
  const section=String(item.profile).split(/[×xх]/).map(Number);
  if(!coords.every(n=>Number.isFinite(n)&&Math.abs(n)<=100000)||section.length!==2||!section.every(n=>Number.isFinite(n)&&n>0&&n<=10000))continue;
  const length=Math.hypot(coords[3]-coords[0],coords[4]-coords[1],coords[5]-coords[2])/1000;
  if(!(length>0))continue;
  if(item.type==='post'&&(coords[0]!==coords[3]||coords[1]!==coords[4]||coords[5]<=coords[2]))continue;
  const catalog = item.beamPackage?beamBoardCatalog(project,item):item.houseFrameMaterial?item.houseFrameMaterial.catalog:item.planGroupId||item.facadeId||item.frameWallId ? supportCatalog(project, item.packageProfile||item.profile, item.estimateCatalogId)
    : (project.priceMat || []).find(row => row.id === item.estimateCatalogId);
  if (!item.autoWindowHeader&&!item.planGroupId&&!item.facadeId&&!item.frameWallId && (!catalog || !['м³', 'м3', 'м.п.', 'м'].includes(catalog.unit))) continue;
  const unit = catalog?.unit || 'м³';
  const volume=length*section[0]*section[1]/1e6;
  const qty=Math.ceil((['м³','м3'].includes(unit)?volume:item.houseFrameMaterial?volume*1e6/item.houseFrameMaterial.areaMm2:length*supportBoardCount(item))*1e6)/1e6;
  const detailName=item.beamPackage?`Пакет досок для балки · ${supportBoardCount(item)}×${item.packageProfile} мм · ${Math.round(length*1000)} мм`:`${item.houseFrameMaterial?item.houseFrameMaterial.name+' · ':''}${item.name||'Проектный элемент'} · ${item.profile} · ${Math.round(length*1000)} мм`;
  const mergeName=item.houseFrameMaterial?item.houseFrameMaterial.name:catalog?`${catalog.name} · ${item.packagePricing==='package'?item.profile:item.packageProfile||item.profile} мм`:null;
  lines.push({id:`production-support-${item.id}`,section:'roof',catalogId:catalog?.id,catalogName:catalog?.name,name:detailName,...(item.beamPackage?{sectionProfile:item.profile,boardFinish:item.beamPackage.finish==='planed'?'строганая':'по проекту'}:{}),...(mergeName?{estimateMergeName:mergeName,estimateDetailName:detailName}:{}),kind:'material',unit,qty,price:Number(catalog?.price)||0,pricePending:!(Number(catalog?.price)>0),...(item.houseFrameMaterial||item.beamPackage?{materialVolumeM3:volume,materialVolumeBasisQty:qty}:{}),source:item.houseFrameMaterial?`Материал основного каркаса · ${item.houseFrameMaterial.name}. Фактический объём ${volume.toFixed(6)} м³; ${unit==='м.п.'||unit==='м'?'эквивалентная длина по объёму / сечению '+item.houseFrameMaterial.width+'×'+item.houseFrameMaterial.depth+' мм':'объём изделия'}. Без дополнительного запаса; сечения и пакет заданы проектом.`:'Проектные элементы · чистый объём без запаса'});
 }
 for(const item of project.settings?.productionCutting?.manualParts||[]){
  if(!item.estimateEnabled||seen.has(`manual-${item.id}`))continue;
  seen.add(`manual-${item.id}`);
  const section=String(item.profile||'').split(/[×xх]/).map(Number);
  const length=Number(item.length),count=Number(item.quantity);
  if(section.length!==2||!section.every(n=>Number.isFinite(n)&&n>0&&n<=10000)||!Number.isFinite(length)||length<=0||length>30000||!Number.isInteger(count)||count<1||count>1000)continue;
  const catalog=(project.priceMat||[]).find(row=>row.id===item.estimateCatalogId);
  if(!catalog||!['м³','м3','м.п.','м'].includes(catalog.unit))continue;
  const meters=length*count/1000;
  const qty=Math.ceil((['м³','м3'].includes(catalog.unit)?meters*section[0]*section[1]/1e6:meters)*1e6)/1e6;
  lines.push({id:`production-manual-${item.id}`,section:'sip',catalogId:catalog.id,name:`${item.name||'Ручная деталь'} · ${item.profile} · ${length} мм ×${count}`,kind:'material',unit:catalog.unit,qty,price:Number(catalog.price)||0,pricePending:!(Number(catalog.price)>0),source:'Раскрой · ручная деталь, чистый объём без запаса и монтажа'});
 }
 return lines;
}
