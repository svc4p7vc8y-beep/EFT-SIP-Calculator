import { GATE_MATERIALS, gateSizes, gateSamples, gateCatalogId, hasGateDrive, gateTitle, driveTitle, kitId, rsdUrl, kitUrl } from '../data/garage-gates.js';

function bracket(values, n) {
  const high = values.findIndex(v=>v>=n);
  if (high<0) return [values.length-1,values.length-1,0];
  if (!high || values[high]===n) return [high,high,0];
  return [high-1,high,(n-values[high-1])/(values[high]-values[high-1])];
}

const mix = (a,b,k) => a+(b-a)*k;
function interpolate(table, width, height, auto) {
  const [i,j,x]=bracket(table.widths,width);
  const [a,b,y]=bracket(table.heights,height);
  const value=(r,c)=>table===gateSamples.sectional ? table.prices[r][c] : table.prices[r][c][+auto];
  const row=r=>mix(value(r,i),value(r,j),x);
  const w=mix(table.widths[i],table.widths[j],x), h=mix(table.heights[a],table.heights[b],y);
  const outside=width<table.widths[0] || width>table.widths.at(-1) || height<table.heights[0] || height>table.heights.at(-1);
  // Outside the observed range only give a provisional area-based figure.
  return {url:table.cities?rsdUrl(table.widths[j],table.heights[b],table.cities[b][j]):table.url,amount:mix(row(a),row(b),y)*(outside?width*height/(w*h):1),outside,
    method:outside?'За пределами таблицы, по площади ближайшего размера':i===j&&a===b?'По таблице':'Между соседними размерами'};
}

export function gatePriceKey(o) {
  return [gateCatalogId(o),o.garageDrive,Math.round(o.width*1000),Math.round(o.height*1000)].join(':');
}

function samplePrice(roller,auto,width,height) {
  const table=roller ? gateSamples.roller : gateSamples.sectional;
  if (!roller && width===2500 && height===2200)
    return {amount:105923,method:'По каталогу',source:table.source,url:rsdUrl(width,height,'angarsk'),outside:false};
  if (!roller || !auto || width<=3400)
    return {...interpolate(table,width,height,auto),source:table.source};
  const wide=gateSamples.wide;
  if (width>=4000) return {...interpolate(wide,width,height,true),source:wide.source};
  const narrow=interpolate(table,3400,height,true);
  const large=interpolate(wide,4000,height,true);
  return {amount:mix(narrow.amount,large.amount,(width-3400)/600),outside:narrow.outside||large.outside,
    method:'Между образцами двух поставщиков',source:table.source+' и '+wide.source,url:wide.url};
}

// Compare supplier dimensions in mm, not area alone. Break equal distances
// by closest area, then prefer the larger sample. Do not mix drive types.
export function nearestGateSize(roller,auto,width,height) {
  const tables=roller ? auto?[gateSamples.roller,gateSamples.wide]:[gateSamples.roller] : [gateSamples.sectional];
  const sizes=tables.flatMap(table=>table.widths.flatMap(w=>table.heights.map(h=>[w,h])));
  if (!roller) sizes.push([2500,2200]);
  const distance=([w,h])=>(w-width)**2+(h-height)**2;
  const area=([w,h])=>w*h;
  const delta=s=>Math.abs(area(s)-width*height);
  return sizes.sort((a,b)=>distance(a)-distance(b)||delta(a)-delta(b)||area(b)-area(a))[0];
}

export function gateQuote(project,o) {
  if (!hasGateDrive(o)) return null;
  const width=Math.round(o.width*1000),height=Math.round(o.height*1000);
  if (!(width>0 && height>0)) return null;
  const roller=o.garageDoorType==='roller-shutter',auto=o.garageDrive==='electric';
  // Keep the published preset quotes (including interpolated roller presets).
  const preset=gateSizes.some(([w,h])=>w===width && h===height);
  const [w,h]=preset ? [width,height] : nearestGateSize(roller,auto,width,height);
  const sample=samplePrice(roller,auto,w,h);
  const catalogId=gateCatalogId(o);
  const lookup=id=>project.priceMat.find(r=>r.id===id) || GATE_MATERIALS.find(r=>r.id===id);
  const base=GATE_MATERIALS.find(r=>r.id===catalogId), item=lookup(catalogId);
  const reference=Math.round(Math.round(sample.amount)*Number(item.price)/base.price);
  const area=width*height/1e6;
  const panel=Math.round(reference*width*height/(w*h));
  const kit=!roller&&auto ? lookup(kitId) : null;
  const motor=Number(kit?.price)||0;
  const custom=Number(o.garagePrices?.[gatePriceKey(o)]);
  const manual=Number.isFinite(custom) && custom>0;
  const outside=sample.outside || (roller ? width<2200||height<2000||width>(auto?5000:3400)||height>(auto&&width>=4000?3000:2600)
    : width<2500||width>4000||height<2200||height>2750);
  const checkMotor=!!kit && (area>13 || height>2600);
  const warning=checkMotor?'Для этого проёма нужно уточнить модель привода и длину рейки у поставщика.':
    outside?'Размер вне таблицы. Уточните возможность изготовления, привод и цену у поставщика.':'';
  const name=(roller?gateTitle(o):gateTitle(o)+' DoorHan RSD02')+' · '+driveTitle(o.garageDrive)+' · '+width+'×'+height+' мм';
  return {...sample,catalogId,catalogName:item.name,name,manual,price:manual?custom:panel+motor,
    reference,w,h,panel,kit,motor,area,warning,outside:!!warning,scaled:w!==width||h!==height};
}

// One manual quote replaces the entire product, including any drive.
// Roller prices already include the selected mechanism.
export function gateEstimateLines(project,o,index) {
  const q=gateQuote(project,o);
  if (!q) return null;
  const source=[q.source,q.method,`Образец ${q.w}×${q.h} мм · ${q.reference} ₽`,
    q.scaled?'Ближайший размер поставщика, пересчёт по площади':'',q.warning,q.url].filter(Boolean).join(' · ');
  const line={section:'openings',qty:1,unit:'компл',kind:'material',priceEstimated:!q.manual};
  const price=q.manual?q.price:q.panel;
  const lines=[{...line,id:'openings:opening-'+index,catalogId:q.catalogId,catalogName:q.catalogName,
    name:q.name+(q.manual?' (комплект)':(q.kit?' · привод отдельной строкой':'')+(q.outside?' (уточнить у поставщика)':' (ориентировочно)')),
    price,pricePending:!(price>0),source:q.manual?'Цена за комплект в проекте':source}];
  if(q.kit && !q.manual) lines.push({...line,id:'openings:gate-drive-'+index,catalogId:kitId,
    name:q.kit.name+' · '+Math.round(o.width*1000)+'×'+Math.round(o.height*1000)+' мм (ориентировочно)',
    catalogName:q.kit.name,price:q.motor,pricePending:!(q.motor>0),source:kitUrl});
  return lines;
}
