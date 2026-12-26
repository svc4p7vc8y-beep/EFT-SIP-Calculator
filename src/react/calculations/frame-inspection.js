import {plateAxisText} from './wall-plate-stock.js';
import {boardStation,longMemberPlans,projection} from './frame-stock-review.js';

const xy=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const round=Math.round;
const section=m=>String(m.profile||'').split(/[×xх]/).map(Number);
const breadth=m=>section(m)[m.flat?1:0]||0;
const height=m=>section(m)[m.flat?0:1]||0;
const mix=(a,b,f)=>a.map((v,k)=>v+(b[k]-v)*f);
const key=m=>m.mark||m.id;
const coords=p=>'X '+round(p[0])+' · Y '+round(p[1])+' мм';
const status=(...rows)=>rows.some(r=>r.level==='gap')?'gap':rows.some(r=>r.level==='review')?'review':'axis';

// The checks describe contact in the model only. An axis match never certifies
// the joint, capacity of the floor, soil, spans or the adequacy of the footing.
function baseCheck(point,assembly,scene){
  const base=scene.foundation||[];
  const line=assembly.binding.map(b=>({b,...projection(point,b.a,b.b)}))
    .filter(({b,offset})=>offset<=breadth(b)*b.layers/2+.5)
    .sort((a,b)=>a.offset-b.offset)[0]?.b;
  const pile=base.reduce((best,p)=>!best||xy(p.axis,point)<xy(best.axis,point)?p:best,null);
  const delta=pile?xy(point,pile.axis):Infinity;
  const ids=line?[line.id]:[];
  const note=coords(point);
  if(!['screw','reinforcedConcrete'].includes(assembly.foundationType))
    return {level:'review',ids,point,text:note+' · Проверьте узел основания. Сопоставление осей доступно для свай.'};
  if(!line)return {level:'gap',ids,point,text:note+' · Под осью нет обвязки. Проверьте отдельное основание или привязку стойки.'};
  if(delta<=1){
    const raised=Math.abs(point[2])>1;
    return {level:raised?'review':'axis',ids:[...ids,pile.id],point,text:note+' → '+line.id+' → '+pile.id+
      (raised?' · Низ стойки на отметке '+round(point[2])+' мм. Проверьте нижний ярус.':' · Оси совпадают. Проверьте передачу нагрузки через пол.')};
  }
  const along=base.map(p=>({p,...projection(p.axis,line.a,line.b)})).filter(s=>s.offset<=1).sort((a,b)=>a.d-b.d);
  const d=projection(point,line.a,line.b).d;
  const prev=along.filter(s=>s.d<d).at(-1),next=along.find(s=>s.d>d);
  const supports=prev&&next?[prev,next]:[];
  return {level:supports.length?'review':'gap',point,ids:[...ids,...supports.map(s=>s.p.id)],
    text:note+' → '+line.id+' · '+(supports.length?
      'До свай вдоль пакета '+round(d-prev.d)+' и '+round(next.d-d)+' мм. Проверьте пролёт под стойкой или совместите её со сваей.':
      'Пара свай под пролётом не найдена. Проверьте продолжение обвязки и основание.')};
}

function wallAt(p,report){
  const surfaces=report.surfaces||[];
  const floor=report.assembly.floors[0];
  const wall=surfaces.find(s=>s.exterior&&s.planStart&&s.planEnd&&s.floor===1&&projection(p,s.planStart,s.planEnd).offset<=Number(s.thickness)+1);
  const inner=floor?.bearing?.find(l=>projection(p,l.a,l.b).offset<=breadth(l)/2+1);
  const opening=floor?.openings?.find(o=>{
    const v=o.orientation==='v';
    return Math.abs(v?p[0]-o.x:p[1]-o.y)<=(Number(wall?.thickness)||100)&&Math.abs(v?p[1]-o.y:p[0]-o.x)<=o.width/2;
  });
  return opening?opening.name+' в проекции. Проверьте перемычку и боковые стойки.':
    wall||inner?'Есть проекция на стену. Проверьте опирание по высоте и передачу нагрузки до основания.':'';
}

function supportChecks(report,scene){
  const a=report.assembly;
  const beams=[],posts=[],rows=[],sleepers=[];
  const add=m=>{
    if(!m.a||!m.b||m.excluded||m.staleRoofSketch)return;
    if(m.type==='post')posts.push(m);
    else if(m.type==='sleeper')sleepers.push(m);
    else if(['beam','purlin'].includes(m.type))beams.push(m);
  };
  a.supports.forEach(add);
  for(const r of a.roofTimbers||[])if(r.roofMemberKind==='ridge')add({...r,type:'purlin',a:r.worldA,b:r.worldB});
  for(const t of a.platforms||[]){
    (t.posts||[]).forEach((m,i)=>add({...m,type:'post',name:t.name+' · стойка '+(i+1)}));
    (t.ties||[]).forEach((m,i)=>add({...m,type:'beam',name:t.name+' · балка '+(i+1)}));
  }
  const members=new Map([...posts,...beams,...sleepers].map(m=>[m.id,m]));
  const connections=new Map();
  function contacts(beam){
    const length=xy(beam.a,beam.b);
    return posts.flatMap(post=>{
      const {d,offset}=projection(post.b,beam.a,beam.b);
      // Vertical boards of the B portal are 150 across X, 50 across Y.
      // At the T joint the branch ends flush against (not on) the middle ply.
      const vertical=Math.abs(beam.b[1]-beam.a[1])>Math.abs(beam.b[0]-beam.a[0]);
      const along=post.portal&&vertical?breadth(post):height(post);
      const across=post.portal&&vertical?height(post):breadth(post);
      const contact=d>-along/2+.01&&d<length+along/2-.01&&offset<(breadth(beam)+across)/2-.01;
      if(!contact&&post.upperSupport!==beam.id)return [];
      const t=Math.max(0,Math.min(1,d/(length||1)));
      const center=mix(beam.a,beam.b,t);
      const dz=center[2]-height(beam)/2-post.b[2];
      const byAxis=Math.abs(center[2]-post.b[2])<1;
      const side=post.a[2]<center[2]&&post.b[2]>center[2]&&
        (beam.startSupport===post.id||beam.endSupport===post.id||beam.platformId&&beam.platformId===post.platformId);
      if(!side&&!byAxis&&post.upperSupport!==beam.id&&Math.abs(dz)>Math.max(height(beam)*2,150))return [];
      const invalid=!contact||Math.abs(dz)>1&&!byAxis&&!side;
      const link={post,d,invalid,byAxis,dz,side};
      if(!invalid&&!side){
        if(!connections.has(post.id))connections.set(post.id,[]);
        connections.get(post.id).push(beam);
      }
      return [link];
    }).sort((l,r)=>l.d-r.d);
  }
  const links=new Map(beams.map(b=>[b.id,contacts(b)]));
  const lower=new Map();
  for(const post of posts){
    const bearing=[...beams,...sleepers].find(b=>post.a[2]>1&&projection(post.a,b.a,b.b).offset<breadth(b)/2+.5&&
      Math.abs(post.a[2]-b.a[2]-height(b)/2)<1&&Math.abs(b.a[2]-b.b[2])<1);
    if(bearing)lower.set(post.id,bearing);
  }
  function follow(post,seen=new Set(),budget={steps:120}){
    if(--budget.steps<0)return [];
    const beam=lower.get(post.id);
    if(!beam||beam.type==='sleeper'){
      const axis=post.portal?posts.find(m=>m.portal&&m.id===post.id.replace(/-\d+$/,'-2')):post;
      const base=baseCheck(axis?.a||post.a,a,scene);
      if(post.a[2]>1){
        if(beam)base.ids.push(key(beam));
        base.text=(beam?'Через лежень '+key(beam)+'. ':'Нижняя опора по высоте не прослежена. ')+
          (wallAt(post.a,report)||'Сверьте опору на перекрытии. ')+' Проекция на основание · '+base.text;
        if(!beam)base.level='gap';
      }
      return [base];
    }
    if(seen.has(post.id)||seen.size>=12)return [{level:'gap',ids:[key(post)],point:post.a,text:'Цикл опор. Проверьте связи стоек.'}];
    const down=(links.get(beam.id)||[]).filter(l=>!l.invalid&&l.post.b[2]<=post.a[2]);
    if(!down.length)return [{level:'gap',ids:[key(beam)],point:post.a,text:'Под балкой не найдены стойки. Проверьте опирание концов.'}];
    const branch=new Set([...seen,post.id]);
    const traced=down.flatMap(l=>follow(l.post,branch,budget).map(row=>({...row,ids:[key(beam),key(l.post),...row.ids]})));
    if(budget.steps<0&&!seen.size)traced.push({level:'review',ids:[],point:post.a,text:'Сложная цепочка. Откройте нижние стойки по отдельности.'});
    return traced;
  }
  for(const post of posts){
    if(post.portal&&!post.id.endsWith('-2'))continue;
    const bases=follow(post),upper=connections.get(post.id)||[];
    const ids=[key(post),...upper.map(key),...bases.flatMap(s=>s.ids)];
    const details=bases.map(s=>s.text);
    if(!upper.length)details.unshift('Верх стойки без совпадения с балкой или прогоном. Проверьте отметку верха и привязку.');
    if(post.connectionValid===false)details.unshift('Заданная связь не совпала. Проверьте координаты и высоты.');
    if(post.loadPath&&!post.portal)details.push('Связи проекта · '+post.loadPath.text.slice(0,260));
    if(post.portal)ids.push(...a.supports.filter(m=>m.portal).map(key));
    rows.push({group:'posts',id:'post:'+post.id,title:post.name||key(post),ids,
      points:[post.b,...bases.map(b=>b.point)],details,level:!upper.length||post.connectionValid===false?'gap':
        post.loadPath?.complete===false||post.referenceOnly?status({level:'review'},...bases):status(...bases)});
  }
  for(const beam of beams){
    if(beam.portal&&!beam.id.endsWith('-2'))continue;
    const id=key(beam),ids=[id],details=[],points=[],checks=[];
    const isRidge=beam.roofMemberKind==='ridge';
    const list=links.get(beam.id)||[];
    if(beam.referenceOnly)details.push('Справочная геометрия. Подтвердите рабочий элемент и его сечение.');
    if(beam.portal)ids.push(...a.supports.filter(m=>m.portal).map(key));
    for(const l of list){
      ids.push(key(l.post));
      if(l.invalid){
        details.push((l.post.name||key(l.post))+' · '+(Math.abs(l.dz)>1?(l.dz>0?'зазор ':'верх выше нижней грани на ')+round(Math.abs(l.dz))+' мм':'смещение в плане')+'. Проверьте координаты и высоту.');
        points.push(l.post.b);checks.push({level:'gap'});continue;
      }
      if(l.side){checks.push({level:'review'});details.push('Боковое примыкание к стойке. Сверьте крепление по рабочему узлу.');}
      else if(l.byAxis){checks.push({level:'review'});details.push('Стойка до оси балки. Сверьте врезку и отметку низа.');}
      points.push(l.post.b);
      for(const row of follow(l.post)){
        ids.push(...row.ids);
        if(!details.includes(row.text))details.push(row.text);
        checks.push(row);
      }
    }
    const ends=[beam.a,beam.b];
    for(const [index,point] of ends.entries()){
      const match=list.find(l=>!l.invalid&&xy(point,l.post.b)<=Math.max(1,height(l.post)/2)+1);
      if(match)continue;
      const nearest=list.filter(l=>!l.invalid).reduce((d,l)=>Math.min(d,xy(point,l.post.b)),Infinity);
      const ref=members.get(index?beam.endSupport:beam.startSupport);
      if(ref)ids.push(key(ref));
      const wall=wallAt(point,report);
      const review=ref||wall||Number.isFinite(nearest)||beam.loadPath?.complete;
      const extra=Number.isFinite(nearest)?'До стойки с совпадением по высоте '+round(nearest)+' мм. Сверьте вынос. ':'';
      points.push(point);checks.push({level:review?'review':'gap'});
      details.push((index?'Конец':'Начало')+' · '+coords(point)+' · '+extra+(wall||'Проверьте опору, вынос и узел примыкания.'));
    }
    if(beam.connectionValid===false){
      checks.push({level:'gap'});
      details.push('Связь проекта не подтверждена. Сверьте отметки опирания и укажите рабочий узел.');
    }
    if(beam.referenceOnly||beam.loadPath?.complete===false)checks.push({level:'review'});
    if(beam.loadPath&&!beam.portal)details.push('Связи проекта · '+beam.loadPath.text.slice(0,260));
    if(isRidge&&ids.some(id=>id.startsWith('УБ-')))ids.push(...a.supports.filter(m=>m.portal).map(key));
    const title=(isRidge?id+' · ':'')+(beam.name||id);
    rows.push({group:'roof',id:'beam:'+beam.id,title,ids,points,details,level:status(...checks),isRidge});
  }
  return rows.sort((u,v)=>Number(!!v.isRidge)-Number(!!u.isRidge));
}

function stockChecks(report,scene){
  const result=[],br=report.bindingReview||{};
  for(const entry of br.packages||[]){
    const line=report.assembly.binding.find(t=>t.id===entry.id);
    if(!line)continue;
    const z=scene.beams.find(b=>b.id===entry.id)?.a[2]||0;
    for(const d of entry.shared){
      const xy=boardStation(line,d);
      const pile=scene.foundation.find(p=>Math.hypot(p.axis[0]-xy[0],p.axis[1]-xy[1])<=1);
      result.push({group:'binding',id:entry.id+'@'+d,title:entry.id+' · '+d+' мм',ids:[entry.id,pile?.id].filter(Boolean),points:[[...xy,z]],
        splice:{width:breadth(line),depth:height(line),angle:Math.atan2(line.b[1]-line.a[1],line.b[0]-line.a[0])},
        level:!pile?'gap':entry.approved?'axis':'review',details:[coords(xy)+' · '+(pile?.id||'Свая не найдена'),
          'Стыки досок 1 и 3. Средняя непрерывна. '+(entry.approved?'Узел подтверждён в проекте.':'Сверьте узел или сравните схему вразбежку в настройках раскроя.')]});
    }
    if(entry.blocked)result.push({group:'binding',id:entry.id,title:entry.id+' · проверить стык',ids:[entry.id],points:[[...line.a,z]],level:'gap',details:entry.issues});
  }
  for(const c of br.conflicts||[]){
    const [a,b]=c.ids.map(id=>scene.beams.find(m=>m.id===id));
    const points=a&&b?[a.a.map((v,i)=>(Math.max(Math.min(v,a.b[i]),Math.min(b.a[i],b.b[i]))+Math.min(Math.max(v,a.b[i]),Math.max(b.a[i],b.b[i])))/2)]:[];
    result.push({group:'binding',id:c.ids.join('/'),title:c.ids.join(' · '),ids:c.ids,points,level:'gap',details:['Пересечение пакетов '+c.sizes.map(round).join(' × ')+' мм. Сверьте оси и примыкание. Изменение свай требует отдельного согласования.']});
  }
  for(const {id,short,part} of report.assembly?.rafterExtensions||[]){
    result.push({group:'stock',id:part.id,title:'Кобылка · '+id,level:'axis',
      ids:[id,part.id],points:[short.worldA,part.worldB],
      details:[part.processing,'Заготовки с припусками · стропило '+short.cutLength+' мм, кобылка '+part.cutLength+' мм · '+part.profile+' мм. Точки показывают границы нахлёста. Схема крепежа — по узлу.']});
  }
  for(const {item,route,reason,basis,options} of longMemberPlans(report)){
    if(item.plateAxes||item.frameAxes){
      const variants=options?.map(option=>({
        points:option.axes.map(s=>s.axis),ids:[item.id,...option.axes.map(s=>s.stud)],
        details:[option.lengths.join(' + ')+' мм · геометрический вариант',...(item.axisBasis?[item.axisBasis]:[]),...option.axes.map(plateAxisText),'До согласования рабочего узла рез не назначен.']
      }));
      result.push({group:'stock',id:item.key,title:(item.axisBasis?item.name||item.material:'Мауэрлат')+' '+item.id+' · '+item.length+' мм',
        level:route?'review':'gap',plate:true,ids:[item.id],points:[],details:[reason],options,variants,...variants?.[0]});
      continue;
    }
    const pos=scene.placements?.get(item.surfaceId);
    const at=v=>v?.length===3?v:pos&&v?pos.origin.map((o,i)=>o+v[0]*pos.u[i]+v[1]*pos.v[i]):null;
    const a=at(item.a),b=at(item.b);
    const points=a&&b?(route?.stops||[item.length/2]).map(d=>mix(a,b,d/item.length)):[];
    result.push({group:'stock',id:item.key,title:item.displayMark+' · '+item.surface+' · '+item.length+' мм',ids:[item.id],points,level:route?'review':'gap',
      details:[item.name||item.material,route?basis+' · '+route.lengths.join(' + ')+' мм. Сверьте рабочий узел в настройках раскроя.':reason]});
  }
  for(const m of report.members.filter(m=>(m.plateAxes||m.frameAxes)&&!m.excluded&&m.nodeRef)){
    const parts=(report.fabricationMembers||[]).filter(p=>p.assemblyMemberId===m.id&&p.stockJointNode);
    if(parts.length<2)continue;
    const axes=parts.slice(1).map(p=>(m.plateAxes||m.frameAxes).find(s=>s.d===p.stockStartMm)).filter(Boolean);
    result.push({group:'stock',id:m.key,plate:true,title:(m.axisBasis?m.name||m.material:'Мауэрлат')+' '+m.id+' · '+m.length+' мм',level:'axis',
      ids:[m.id,...axes.map(s=>s.stud)],points:axes.map(s=>s.axis),
      details:[parts.map(p=>p.length).join(' + ')+' мм · узел '+m.nodeRef,...axes.map(plateAxisText)]});
  }
  return result;
}

export function inspectFrame(report,scene){
  return [...supportChecks(report,scene),...stockChecks(report,scene)];
}
