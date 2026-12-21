import {
 createWindowFromDesign,createWindowFromReference,WINDOW_DESIGN_LIBRARY,WINDOW_REFERENCE_ITEMS,
 WINDOW_OPENINGS,windowQuote,windowGeometry,glazingKind,windowPrice,validateWindow,
} from './window-products.js';
import {fitWindowChoice} from './window-choice.js';
import {explicitWindowInstallation,referenceWindowInstallation} from '../calculations/window-installation.js';

export const glazingGroups=[
 ['window','Окна'],['door','Стеклянные двери'],['block','Окно + дверь'],
 ['panorama','Панорамы'],['shape','Фигурные']
];
export function libraryGroup(product){
 const kind=glazingKind(product);
 if(kind!=='window')return kind;
 if(product.shape!=='rectangle')return 'shape';
 return product.presetId?.startsWith('design-panorama')?'panorama':'window';
}
export const sizeOf=p=>Math.round(p.widthMm||p.baseWidthMm)+' × '+Math.round(Math.max(...windowGeometry(p).vertices.map(v=>v[1]),0))+' мм';
export function leafCaption(p){
 const labels=p.sections.map(s=>WINDOW_OPENINGS.find(o=>o.id===s.openingMode)?.label||'Не задано');
 return labels.join(' / ');
}
export const libraryItems=[
 ...WINDOW_DESIGN_LIBRARY.map(design=>({id:design.id,title:design.label,design,base:createWindowFromDesign(design)})),
 ...WINDOW_REFERENCE_ITEMS.map(item=>{
   const base=createWindowFromReference(item),quote=windowQuote(item);
   return {id:quote.quoteId+'-'+item.number,title:leafCaption(base),item,base,ref:'№ '+quote.quoteId+' · '+item.number};
 })
].map(card=>({...card,group:libraryGroup(card.base)}));

// The compact and wide fixed sketches differ only in size. After fitting to a
// plan opening, keep a single option. Never merge individual supplier quotes.
export const fittedLibraryItems=libraryItems.filter(card=>card.id!=='fixed-wide')
 .map(card=>card.id==='fixed-small'?{...card,title:'Глухое окно'}:card);

export function libraryProduct(project,card,current){
 const product=card.item?createWindowFromReference(card.item):createWindowFromDesign(card.design);
 if(!current)return product;
 // Change construction only. Preserve the plan link, project extras, gaps and custom pricing.
 const customMark=current.mark&&![libraryItems,fittedLibraryItems].some(items=>
   items.some(i=>i.design&&i.base.presetId===current.presetId&&i.title===current.mark));
 const keepPrice=['manual','parametric'].includes(current.price?.mode);
 const next={...current,...product,id:current.id,openingId:current.openingId,quantity:current.quantity,
   mark:customMark?current.mark:card.design?card.title:product.mark,
   installationGaps:current.installationGaps,roughOpening:current.roughOpening,options:current.options,
   price:keepPrice?current.price:product.price,geometryPriceReview:keepPrice};
 return fitWindowChoice(project,next);
}

export function libraryCost(project,p){
 const price=windowPrice(p,project.windowTariffs,project.priceMat),area=windowGeometry(p).areaM2;
 const installation=explicitWindowInstallation(p);
 const standard=referenceWindowInstallation(project,{key:'preview',areaM2:area,quantity:p.quantity});
 const labor=installation?Number(installation.priceRub)*(Number(installation.quantity)||1):
    (standard?.qty||0)*(standard?.price||0);
 return {price,area,labor,manual:!!installation,total:price.unitRub==null?null:price.unitRub*p.quantity+labor};
}
export function libraryProblem(product,opening,current){
 if(!opening)return '';
 if(opening.facadeId&&current?.shape!==product.shape)return 'Сохраняется форма пролёта. Выберите подходящий эскиз.';
 if(glazingKind(product)!=='window'&&Number(opening.sillHeight)>.05)
   return 'Дверь должна начинаться у пола. Сначала опустите проём.';
 return validateWindow(product)[0]||'';
}
