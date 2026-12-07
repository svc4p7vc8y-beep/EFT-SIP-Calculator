export const DEFAULT_WINDOW_INSTALLATION_RUB_M2=3000;
export function windowInstallationRate(project){const value=project.settings?.windowInstallationRateRubM2;return value!==''&&value!=null&&Number.isFinite(Number(value))&&Number(value)>=0?Number(value):DEFAULT_WINDOW_INSTALLATION_RUB_M2;}
export function explicitWindowInstallation(product){return (product.extraLines||[]).find(line=>line.enabled&&line.priceRub!=null&&line.priceRub!==''&&Number.isFinite(Number(line.priceRub))&&Number(line.priceRub)>=0&&line.name&&line.source?.trim()&&(line.id==='installation'||line.catalogId==='LAB-140'||line.kind==='labor'&&/монтаж.*окн|установк.*окн/i.test(line.name)));}
export function referenceWindowInstallation(project,{key,areaM2,quantity=1,mark=''}){
 const area=Number(areaM2)*Number(quantity);if(!(area>0))return null;
 return {id:`openings:${key}`,section:'openings',catalogId:'LAB-140',catalogName:'Монтаж окна по фактической площади (справочно)',name:`Монтаж окна${mark?` · ${mark}`:''} по площади (справочно)`,kind:'labor',unit:'м²',qty:Math.round(area*1e6)/1e6,price:windowInstallationRate(project),priceEstimated:true,exactQuantity:true,source:'Справочный тариф пользователя от 07.12.2026: 3000 ₽/м² по умолчанию; тариф проекта редактируется. Итог уточняется по замеру и монтажному шву.',estimateGroup:'Монтаж окон · ориентировочно'};
}
