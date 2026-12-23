import {
 createWindowFromDesign,createWindowFromReference,WINDOW_DESIGN_LIBRARY,WINDOW_REFERENCE_ITEMS,
 WINDOW_OPENINGS,windowQuote,windowGeometry,glazingKind,windowPrice,validateWindow,
} from './window-products.js';
import {fitWindowChoice,suggestWindowForOpening} from './window-choice.js';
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
// Reading a legacy opening must not create a priced product or an undo step.
export function windowForReplacement(project,opening){
 const linked=project.windowProducts.find(p=>p.openingId===opening.id);
 if(linked)return linked;
 const template=[project.plan,...(project.upperFloors||[])].flatMap(p=>p.facades||[])
   .find(f=>f.id===opening.facadeId)?.windowOverrides?.[opening.facadeWindowKey]?.productTemplate;
 const draft=template?fitWindowChoice(project,{...template,openingId:opening.id}):suggestWindowForOpening(project,opening.id);
 if(!draft)return null;
 return {...draft,id:crypto.randomUUID(),quantity:1,openingId:opening.id};
}

// Read actual rows after project edits. A legacy area line already describes
// one whole opening, while configured products can have a quantity > 1.
export function selectedWindowCost(calculation,openingId,preview){
 const lines=calculation.lines.filter(line=>line.openingId===openingId&&line.windowRole);
 const item=lines.find(line=>line.windowRole==='product');
 const labor=lines.find(line=>line.windowRole==='installation');
 const amount=line=>line&&(!line.pricePending||line.price>0)?line.price*line.qty:null;
 const byPiece=item?.unit==='шт';
 const quantity=item?(byPiece?item.qty:1):preview?.quantity||1;
 const subtotal=item?amount(item):preview?.subtotal??null;
 const unit=byPiece&&subtotal!=null?item.price:item?subtotal:preview?.unit??null;
 const installation=item?amount(labor):preview?.installation??null;
 return {included:!!item,unit,quantity,installation,
   total:subtotal!=null&&installation!=null?subtotal+installation:null,
   estimated:item?!!item.priceEstimated:!!preview?.estimated,reference:!!labor?.priceEstimated};
}

export function libraryProblem(product,opening,current){
 if(!opening)return '';
 if(opening.facadeId&&current?.shape!==product.shape)return 'Сохраняется форма пролёта. Выберите подходящий эскиз.';
 if(glazingKind(product)!=='window'&&Number(opening.sillHeight)>.05)
   return 'Дверь должна начинаться у пола. Сначала опустите проём.';
 return validateWindow(product)[0]||'';
}
