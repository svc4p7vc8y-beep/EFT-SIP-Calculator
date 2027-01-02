// One six-metre pool per compatible catalogue product. Geometry, node approvals
// and commercial minimums are independent of where the offcuts are consumed.
import {packMembers} from './timber-stock.js';
import {longMemberPlans} from './frame-stock-review.js';

const boardIds={
  '45×95':'MAT-008','45×145':'MAT-006','45×195':'MAT-007',
  '25×50':'MAT-021','25×100':'MAT-025','25×150':'MAT-026',
  '50×50':'MAT-022','50×100':'MAT-027','50×150':'MAT-023','50×200':'MAT-024',
  '100×100':'MAT-017','100×150':'MAT-018','150×150':'MAT-019',
};
const profile=value=>String(value||'').split(/[×хx*]/i).map(Number).sort((a,b)=>a-b).join('×');
export const boardCatalogId=value=>boardIds[profile(value)];
const stock=6000;
const missing=v=>v==null||v==='';
const unitKey=u=>String(u).replace(/[.\s]/g,'').replace('³','3');
const add=(map,k,v)=>{if(!map.has(k))map.set(k,[]);map.get(k).push(v);};

function product(m){
  if(m.catalog)return m.catalog;
  if(m.stockCatalog!==undefined)return m.stockCatalog===boardCatalogId(m.profile)||m.stockCatalog==='MAT-020'&&m.profile==='150×100'?m.stockCatalog:null;
  if(m.lathPreview||m.referenceOnly||m.profile!==m.estimateProfile&&m.estimateProfile&&!m.seam)return;
  if(m.seam){
    // The common pack is purchased as a product, never as loose boards.
    const type={'Клеёный пакет':{95:'MAT-186',145:'MAT-187',195:'MAT-188'},'Термобрус':{95:'MAT-015',145:'MAT-013',195:'MAT-014'}}[m.material];
    if(!type||!/^\d+×(?:90|95)$/.test(m.profile))return;
    return type[Number(m.profile.split('×')[0])];
  }
  if(m.material==='Пакет клеёных досок 3×50×150 мм (145×150 мм)')return 'MAT-250';
  if(/огражден|перил|поручен|балясин/i.test(m.material)||/railing/.test(m.id))return;
  if(m.profile==='150×100')return 'MAT-020';
  if(/кле[её]|термобрус|комплект пакета|настил|контробрешётка/i.test(m.material))return;
  if(!m.surfaceId&&!m.bindingId&&!m.supportId&&!/^(КР-|КП-|platform:|addition:)/.test(m.id))return;
  return boardCatalogId(m.profile);
}

// Best fit descending, plus a bounded complementary-pattern search. In a
// short-first pass the smaller pieces are reserved before the large lengths
// consume their only partners. Both passes use the original part records.
export function nestSixMetre(parts,kerf=0,trim=0){
  const cap=stock-trim;
  const sorted=[...parts].sort((a,b)=>b.length-a.length||a.id.localeCompare(b.id));
  const bins=[];
  for(const part of sorted){
    let dest;
    for(const b of bins)if(b.free>=part.length+kerf&&(!dest||dest.free>b.free))dest=b;
    if(!dest){dest={free:cap,parts:[]};bins.push(dest);}
    dest.free-=part.length+kerf;dest.parts.push(part);
  }
  let best=bins.map(b=>b.parts);
  const lower=Math.ceil(parts.reduce((n,p)=>n+p.length+kerf,0)/cap);
  if(!parts.length||best.length<=lower||parts.length>1800)return best;
  for(const ascending of [true,false]){
    const byLength=new Map();
    for(const part of sorted)add(byLength,part.length,part);
    const sizes=[...byLength.keys()];
    if(ascending)sizes.reverse();
    const choices=[],counts=sizes.map(l=>byLength.get(l).length);
    let left=parts.length,visits=0;
    while(left&&choices.length<best.length&&visits<22000){
      const first=counts.findIndex(x=>x>0);
      const line=[byLength.get(sizes[first]).pop()];
      counts[first]--;left--;
      let space=cap-sizes[first]-kerf;
      while(left&&space>kerf&&visits<22000){
        let found=[],score=0;
        const path=[];
        function fill(start,room,total){
          if(total>score){found=path.slice();score=total;}
          if(path.length>=6)return;
          for(let j=start;j<sizes.length;j++){
            if(++visits>22000)return;
            if(!counts[j]||sizes[j]+kerf>room)continue;
            counts[j]--;path.push(j);
            fill(j,room-sizes[j]-kerf,total+sizes[j]);
            counts[j]++;path.pop();
          }
        }
        fill(first,space,0);
        if(!found.length)break;
        for(const j of found){
          line.push(byLength.get(sizes[j]).pop());
          counts[j]--;left--;space-=sizes[j]+kerf;
        }
      }
      choices.push(line);
    }
    if(!left&&choices.length<best.length)best=choices;
    if(best.length<=lower)break;
  }
  return best;
}

function routesForBudget(report){
  const plans=new Map();
  for(const p of report.bindingReview.packages){
    if(p.blocked||p.pendingManual)continue;
    for(const row of p.options)plans.set(row.id,{...row,basis:'Оси свай',shared:p.shared||[]});
  }
  // No inferred mid-span supports, provisional splices of braces or saw
  // instructions for a pending node. Only use the same axes as the editor.
  if(report.unplacedMembers.some(m=>m.plateAxes?.length||m.frameAxes?.length||m.surfaceId?.includes('-ПГ'))){
    for(const {item,route,basis} of longMemberPlans(report)){
      const supported=route?.axes?.length&&route.axes.every(Boolean)||basis==='Стойки перегородки'&&route?.stops.length;
      if(supported&&item.role!=='brace'){
        plans.set(item.id,{stops:route.stops,lengths:route.lengths,basis});
      }
    }
  }
  return plans;
}

function groupParts(pieces,settings){
  const items=new Map(),other=[];
  for(const m of pieces){
    if(m.excluded)continue;
    const id=product(m);
    if(!id||Number(m.stockLengthMm||settings.stockLengthMm)!==stock||!(m.cutLength>0))other.push(m);
    else add(items,id,m);
  }
  return {items,other};
}

function makeBars(cuts,kerf,trim,id,betweenOnly=false){
  const last=betweenOnly?kerf:0;
  return nestSixMetre(cuts,kerf,trim-last).map(row=>{
    let used=trim/2;
    const parts=row.map(p=>{
      const start=used;
      used+=p.length+kerf;
      return {...p,start};
    });
    return {catalogId:id,used:used+trim/2-last,parts};
  });
}

// Approved cutting cards. A held piece remains in unplaced, exactly once.
export function shopTimberStock(pieces,settings){
  const kerf=Number(settings.kerfMm)||0;
  const {items,other}=groupParts(pieces,settings);
  const result=packMembers(other,settings.stockLengthMm,kerf);
  for(const [id,list] of items){
    const cuts=[];
    for(const m of list){
      if(m.cutLength>stock)result.unplaced.push(m.id);
      else cuts.push({id:m.id,displayMark:m.displayMark,length:m.cutLength,material:m.material});
    }
    // Existing shop convention: one kerf between adjacent pieces. The
    // individual cut lengths already include the explicit end allowances.
    for(const bar of makeBars(cuts,kerf,0,id,true)){
      const first=bar.parts[0];
      result.bars.push({...bar,id:'Х-'+(result.bars.length+1),stockLengthMm:stock,
        profile:list[0].profile,material:bar.parts.every(p=>p.material===first.material)?first.material:(id==='MAT-018'||id==='MAT-017'||id==='MAT-019'||id==='MAT-020'?'Брус · ':'Доска · ')+id});
    }
  }
  return result;
}

export function timberStockAllowances(settings){
  const kerf=missing(settings.kerfMm)?3:Number(settings.kerfMm);
  // Until equipment settings are supplied, use the approved estimate
  // allowance per blank. Explicit allowances are already in cutLength.
  const trim=missing(settings.endAllowanceMm)?10:0;
  const allowance=Number(settings.endAllowanceMm)||0;
  const preliminary=missing(settings.kerfMm)||missing(settings.endAllowanceMm);
  // With a configured saw the final factory end needs no extra cut.
  const betweenOnly=!missing(settings.kerfMm);
  const endKerf=betweenOnly?0:kerf;
  return {kerf,trim,allowance,preliminary,betweenOnly,endKerf,capacity:stock-2*allowance-trim-endKerf};
}

export function sharedTimberBudget(report,lines){
  const {settings}=report;
  const {kerf,trim,allowance,preliminary,betweenOnly,endKerf,capacity}=timberStockAllowances(settings);
  const plans=routesForBudget(report);
  const {items}=groupParts(report.fabricationMembers,settings);
  const groups=[],warnings=[];
  for(const [catalogId,list] of items){
    const source=lines.filter(l=>l.catalogId===catalogId&&!l.custom&&!l.materialVolumeM3&&!l.id.includes('railing-material')&&l.kind==='material'&&l.source!=='common-stock');
    const base=source.find(l=>l.section==='roof')||source[0];
    if(!base){warnings.push(catalogId+' · нет исходной строки материала, проверьте состав сметы.');continue;}
    const unit=unitKey(base.unit),section=profile(list[0].profile);
    const each=unit==='м3'?section.split('×').reduce((a,b)=>a*b,6)/1e6:['м','мп','погм'].includes(unit)?6:0;
    if(!each||source.some(l=>unitKey(l.unit)!==unit)||list.some(m=>profile(m.profile)!==section)){
      warnings.push(catalogId+' · сверьте сечения и единицы измерения.');continue;
    }
    const cuts=[],pending=[],proposed=[];
    const heldCeiling=new Map();
    let reserve=0;
    for(const m of list){
      const route=plans.get(m.id);
      if(m.cutLength<=stock){
        cuts.push({id:m.id,length:m.cutLength,displayMark:m.displayMark});
      }else if(route&&route.lengths.every(l=>l<=capacity)&&
         Math.abs(route.lengths.reduce((n,l)=>n+l,0)-m.length)<.01){
        if(m.designedSplice&&m.seam&&m.surfaceId?.endsWith('-ПТ'))heldCeiling.set(m.id,Math.ceil(m.length/Math.max(1,stock-2*allowance-trim-endKerf)));
        proposed.push({id:m.id,...route});
        route.lengths.forEach((length,i)=>cuts.push({id:m.id+'/Д'+(i+1),parent:m.id,length:length+2*allowance,proposed:true}));
      }else{
        const count=Math.ceil(Math.max(m.length,m.cutLength-2*allowance)/Math.max(1,stock-2*allowance-trim-endKerf));
        pending.push({id:m.id,length:m.cutLength,count});reserve+=count;
      }
    }
    // A full-size part is a whole purchased blank. Never silently trim it
    // or put a saw cut past the far end of a 6000 mm board.
    const whole=cuts.filter(p=>p.length+trim+endKerf>stock);
    const bars=makeBars(cuts.filter(p=>p.length+trim+endKerf<=stock),kerf,trim,catalogId,betweenOnly);
    for(const p of whole)bars.push({catalogId,used:stock,parts:[{...p,start:0}]});
    if(whole.some(p=>p.length<stock&&p.length+trim>stock))warnings.push(catalogId+' · на отдельном хлысте не остаётся полного припуска, проверьте торцы.');
    // A draft beam is not an approved cut. Do not spend its prospective
    // offcuts before approval. Only hold the difference from the preview.
    let hold=0;
    if(heldCeiling.size){
      const pendingBars=[...heldCeiling.values()].reduce((n,k)=>n+k,0);
      const other=cuts.filter(p=>!heldCeiling.has(p.parent)&&p.length+trim+endKerf<=stock);
      hold=Math.max(0,pendingBars+whole.length+makeBars(other,kerf,trim,catalogId,betweenOnly).length-bars.length);
      reserve+=hold;
    }
    const count=bars.length+reserve;
    const qty=source.reduce((s,l)=>s+Number(l.qty),0);
    const deficit=Math.max(0,Number((count*each-qty).toFixed(9)));
    groups.push({catalogId,profile:section,orderProfile:profile(list[0].estimateProfile||section),section:base.section,unit:base.unit,each,qty,count,
      name:base.catalogName||base.name,price:base.price,bars,pending,proposed,reserve,hold,deficit,
      preliminary:preliminary||!!(proposed.length||pending.length)});
  }
  return {groups,warnings,kerf,trim,allowance,preliminary};
}
