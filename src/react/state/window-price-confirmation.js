import {windowPrice,validateWindow} from './window-products.js';

// Price confirmation is not a geometry edit. Keep the facade template in sync
// without fitting or rescaling the product a second time.
export function confirmWindowPrice(project,id,at=new Date().toISOString()){
 const item=project.windowProducts?.find(p=>p.id===id);
 if(!item)throw new Error('Окно не найдено. Выберите его повторно.');
 const errors=validateWindow(item);if(errors.length)throw new Error(errors.join(' '));
 const price=windowPrice({...item,geometryPriceReview:false},project.windowTariffs,project.priceMat);
 if(price.unitRub==null)throw new Error(price.label||'Укажите сумму и источник цены.');
 item.geometryPriceReview=false;
 item.price={...item.price,confirmedAt:at,history:[...(item.price?.history||[]),{at,action:'confirm-geometry',amountRub:price.unitRub}]};
 for(const plan of [project.plan,...(project.upperFloors||[])]){
  const opening=plan.openings?.find(o=>o.id===item.openingId),facade=plan.facades?.find(f=>f.id===opening?.facadeId);
  if(facade&&opening.facadeWindowKey){facade.windowOverrides={...facade.windowOverrides,[opening.facadeWindowKey]:{...facade.windowOverrides?.[opening.facadeWindowKey],productTemplate:structuredClone(item)}};}
 }
 return project;
}
