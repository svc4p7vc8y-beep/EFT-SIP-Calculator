import {isEstimateLayerIncluded} from './estimate-layer-scope.js';

export const deliveryDefaults = {
  allIn:false, totalPrice:null, cabinMode:'auto', cabinPrice:null, cabinTripPrice:null,
  wasteEnabled:false, wasteCount:1, wastePrice:null,
};

export const deliveryItems = {
  total:{id:'MAT-DELIVERY-TOTAL',label:'Общая доставка',key:'totalPrice'},
  cabin:{id:'MAT-DELIVERY-CABIN',label:'Аренда бытовки',key:'cabinPrice'},
  cabinTrip:{id:'MAT-DELIVERY-CABIN-TRIP',label:'Доставка и забор бытовки',key:'cabinTripPrice'},
  waste:{id:'MAT-DELIVERY-WASTE',label:'Вывоз мусора',key:'wastePrice'},
};

export function normalizeDelivery(value={}) {
  const d={...deliveryDefaults,...value};
  for(const {key} of Object.values(deliveryItems)){
    const v=d[key];
    d[key]=v==null||v===''||!Number.isFinite(Number(v))?null:Math.max(0,Number(v));
  }
  d.cabinMode=['on','off'].includes(d.cabinMode)?d.cabinMode:'auto';
  d.wasteCount=Number.isFinite(Number(d.wasteCount))?Math.max(1,Math.ceil(Number(d.wasteCount))):1;
  return d;
}

// Only actual assembly work counts. Cutting, delivery and isolated partition
// fitting must never qualify a materials-only kit for automatic cabin rental.
export function includesKitAssembly(sections,options={}) {
  if(options.includeLabor===false)return false;
  const sip=sections.find(s=>s.key==='sip');
  return !!sip?.lines.some(l=>l.kind==='labor' && l.qty>0 &&
    /^sip:(install-(floor|secondFloor|walls|wallsSecondFloor|ceiling)|cold-assembly)$/.test(l.id) &&
    isEstimateLayerIncluded(sip,l,options));
}

export function deliveryPrice(project,item) {
  return project.settings.delivery[item.key] ??
    (Number(project.priceMat.find(row=>row.id===item.id)?.price)||0);
}
