import {cuttingRevision} from './production-controls.js';
import {packMembers} from './timber-stock.js';

// Millimetres in the rafter plane. No splice, fastener pattern or strength
// is inferred. One designer-approved specification applies to one exact set.
const size=m=>String(m?.profile||'').split(/[×xх]/).map(Number);
const vector=(a,b)=>b.map((v,i)=>v-a[i]);
const validPoint=p=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite);
const move=(p,u,t)=>p.map((x,i)=>x+u[i]*t);
export const tailBoards={'MAT-025':'25×100','MAT-026':'25×150','MAT-027':'50×100','MAT-023':'50×150','MAT-024':'50×200'};
export const tailFastener=m=>/саморез|гвозд|болт|шпильк|шуруп/i.test(m.name)&&m.price>0&&/^(шт\.?|кг)$/i.test(m.unit);

export function tailCandidate(r,m,plate,settings){
  if(!m||m.excluded||r.excluded||m.cutLength<=6000||Number(settings.stockLengthMm)!==6000)return null;
  const skip=reason=>({id:r.id,reason});
  if(!validPoint(r.worldA)||!validPoint(r.worldB)||!validPoint(r.bearingPoint)||!validPoint(plate?.worldA)||!validPoint(plate?.worldB)||
     plate.excluded||r.bearingStatus==='unresolved'||r.worldA[2]>=r.worldB[2])return skip('Не подтверждено положение опоры или верхнего конца стропила.');
  if(m.profile!==r.profile||m.length!==r.length||m.nodeRef||settings.memberOverrides?.[m.key]?.stockBreaksMm)return skip('Сохранена ручная правка стропила.');
  const v=vector(r.worldA,r.worldB),L=Math.hypot(...v),span=Math.hypot(v[0],v[1]);
  if(!(span>0&&Math.abs(L-r.length)<=1))return skip('Проверьте длину и координаты ската.');
  const u=v.map(x=>x/L),[w,h]=size(m),[depth,width]=size(plate);
  const point=r.bearingPoint,d=vector(plate.worldA,plate.worldB),b=vector(plate.worldA,point);
  const station=(d[0]*b[0]+d[1]*b[1])/(d[0]**2+d[1]**2);
  const t=((point[0]-r.worldA[0])*v[0]+(point[1]-r.worldA[1])*v[1])/(span*span);
  const at=move(r.worldA,u,t*L);
  if(!(station>=-1e-6&&station<=1.000001&&t>0&&t<1&&w>0&&h>0&&width>0&&depth>0)||
      Math.hypot(at[0]-point[0],at[1]-point[1])>1||
      Math.hypot(...b.map((x,i)=>x-station*d[i]-(i===2?depth/2:0)))>1||
      Math.abs(at[2]-point[2])>h/2*L/span+1)return skip('Проверьте примыкание к мауэрлату по XYZ.');
  const across=Math.abs(d[0]*v[1]-d[1]*v[0])/Math.hypot(d[0],d[1])/L;
  const minEnd=Math.ceil(width/2/across),eave=L*t,core=L-eave;
  const allowance=Number(settings.endAllowanceMm)||0;
  const bevel=m.endCutOutline?.length?Math.max(0,...m.endCutOutline.map(p=>p[0]-L/2)):0;
  const minimum=Math.ceil(core+minEnd+bevel)+2*allowance;
  if(minimum>6000||minEnd>=eave)return skip('Стропило с полной площадкой опоры и припусками требует '+minimum+' мм. Одной кобылкой свес не решить.');
  return {id:r.id,core,eave,bevel,minEnd,minimum,allowance,L,u,w,h,at,profile:m.profile,
    basis:[r.id,r.worldA,r.worldB,r.profile,r.bearingPoint,r.bearingMauerlatId,plate.worldA,plate.worldB,plate.profile,m.cutLength,m.endCutOutline]};
}

export function reviewTails(assembly,members,settings,prices){
  const lookup=new Map(members.map(m=>[m.id,m])),plates=new Map(assembly.roofTimbers.map(p=>[p.id,p]));
  const checks=[],items=[];
  for(const r of assembly.rafters){
    const m=lookup.get(r.id),plate=plates.get(r.bearingMauerlatId),pm=lookup.get(plate?.id);
    const test=tailCandidate(r,m,pm&&(pm.excluded||pm.profile!==plate.profile||pm.length!==pm.geometricLength)?null:plate,settings);
    if(!test)continue;
    checks.push(test);
    if(!test.reason)items.push({r,m,test});
  }
  const node=settings.rafterExtensions;
  const review={checks,reference:cuttingRevision([settings.kerfMm,settings.endAllowanceMm,items.map(i=>i.test.basis)]),applied:false};
  if(!node)return review;
  const fail=reason=>({...review,error:reason});
  if(!items.length||node.reference!==review.reference)return fail('Изменились стропила, опоры или припуски. Повторно согласуйте узел.');
  if(!node.approved||!String(node.ref||'').trim())return fail('Укажите и подтвердите согласованный рабочий узел.');
  const profile=tailBoards[node.board],board=prices.find(m=>m.id===node.board);
  const fastener=prices.find(m=>m.id===node.fastener&&tailFastener(m));
  const lap=Number(node.lap),end=Number(node.end),qty=Number(node.qty),kerf=Number(settings.kerfMm);
  if(!profile||!(board?.price>0)||!/^м[3³]$/i.test(board.unit)||!fastener||!Number.isSafeInteger(qty)||qty<1||qty>1000)return fail('Проверьте доску, крепёж, количество и цены в прайсе.');
  if(!Number.isSafeInteger(lap)||lap<1||!Number.isSafeInteger(end)||end<1||!['left','right'].includes(node.side))return fail('Укажите нахлёст, выпуск стропила от оси опоры и сторону крепления.');
  if([settings.kerfMm,settings.endAllowanceMm].some(n=>n==null||n===''||!Number.isFinite(+n)||+n<0))return fail('Задайте пропил и припуск на торец в настройках раскроя.');
  const kg=fastener.unit==='кг';
  if(kg&&!(Number(node.grams)>0&&Number(node.grams)<=10000))return fail('Для цены за кг укажите массу одного крепежа в граммах.');
  const [width,depth]=size({profile}),pairs=[];
  for(const {m,r,test:q} of items){
    const {core,eave,bevel,L,allowance,u,h,w}=q;
    const trim=eave-end,main=L-trim,tail=trim+lap;
    const blank=Math.ceil(main+bevel)+2*allowance,tailBlank=Math.ceil(tail)+2*allowance;
    if(end<q.minEnd||trim<=0||lap>=main||blank>6000||tailBlank>6000||depth>h)
      return fail(r.id+' · проверьте выпуск, сечение и нахлёст. Основная заготовка '+blank+' мм, кобылка '+tailBlank+' мм.');
    const norm=Math.hypot(u[0],u[1]),side=node.side==='right'?1:-1;
    const lateral=[-u[1]/norm,u[0]/norm,0],up=[-u[0]*u[2]/norm,-u[1]*u[2]/norm,norm];
    const start=move(move(r.worldA,lateral,side*(width+w)/2),up,(h-depth)/2);
    const cutA=move(r.worldA,u,trim);
    const outline=m.endCutOutline?.map(([x,y])=>[x<0?-main/2:x-trim/2,y]);
    const descriptor='Кобылка · '+node.ref+' · нахлёст '+lap+' мм · '+fastener.name+' × '+qty+' шт.';
    const short={...m,length:Math.ceil(main),cutLength:blank,worldA:cutA,worldB:r.worldB,endCutOutline:outline,
      processing:(m.processing||'')+' '+descriptor,extensionNode:node.ref};
    const part={id:r.id+'-КБ',name:'Кобылка',material:'Кобылка',source:'Рабочий узел '+node.ref,profile,panels:[],
      surface:'Кровля',length:Math.ceil(tail),geometricLength:Math.ceil(tail),cutLength:tailBlank,worldA:start,worldB:move(start,u,tail),
      key:m.key+':tail',processing:descriptor,nodeRef:node.ref,catalogId:board.id,fastenerId:fastener.id,fastenerCount:qty};
    pairs.push({id:r.id,short,part,trim});
  }
  const stock=packMembers(pairs.map(p=>p.part),6000,kerf);
  if(stock.unplaced.length)return fail('Кобылки не помещаются в заготовки с учётом пропила и припусков.');
  return {...review,applied:true,pairs,profile,volume:width*depth*6000/1e9*stock.bars.length,boardCount:stock.bars.length,
    removed:pairs.reduce((s,p)=>s+p.trim,0),fastenerUnits:qty*pairs.length*(kg?Number(node.grams)/1000:1),
    fastenerCount:qty*pairs.length,fastener,board};
}
