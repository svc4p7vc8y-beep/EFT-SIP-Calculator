import {sourceIdentity} from '../state/production-identities.js';

const mm=n=>Math.round(n*1000);
const near=(a,b)=>Math.abs(a-b)<.51;
const onAxis=(p,x,y)=>near(p[0],x)&&near(p[1],y);
const at=(point,x,y)=>onAxis([mm(point.x),mm(point.y)],x,y);
const widths={post:150,beam:200};
const material='Доска усиления прохода Б';
const warning='Предварительно. Проверить нагрузки, опирание через пол и обвязку, сваи и соединения до изготовления.';
const enabled=p=>p.services?.roof&&p.services.foundation&&Number(p.meta?.floors??(1+(p.upperFloors?.length||0)))===1&&['screw','reinforcedConcrete'].includes(p.settings.piles?.pileType);

// A proposal is never a rule for a project number. Only accept an actual T
// junction on a continuous horizontal binding run, outside the wall thickness.
export function portalCandidates(project,assembly){
  if(!assembly||!enabled(project))return [];
  const ridges=(assembly.roofTimbers||[]).filter(t=>!t.excluded&&t.roofMemberKind==='ridge'&&t.worldA&&t.worldB&&
    t.profile==='50×150'&&near(t.worldA[2],t.worldB[2]));
  const horizontal=ridges.filter(t=>near(t.worldA[1],t.worldB[1]));
  const result=[];
  for(const branch of ridges.filter(t=>near(t.worldA[0],t.worldB[0]))){
    const end=branch.worldA[1]>branch.worldB[1]?'worldA':'worldB';
    const [x,y]=branch[end].map(Math.round);
    const main=horizontal.filter(t=>near(t.worldA[1],y)&&
      x>=Math.min(t.worldA[0],t.worldB[0])-.5&&x<=Math.max(t.worldA[0],t.worldB[0])+.5);
    const xs=main.flatMap(t=>[t.worldA[0],t.worldB[0]]);
    if(!(Math.min(...xs)<x-75&&Math.max(...xs)>x+75))continue;
    const run=assembly.binding.find(t=>t.group==='house'&&near(t.a[1],y)&&near(t.b[1],y)&&
      Math.min(t.a[0],t.b[0])<x&&Math.max(t.a[0],t.b[0])>x);
    if(!run)continue;
    const minX=Math.min(run.a[0],run.b[0]),maxX=Math.max(run.a[0],run.b[0]);
    for(const g of project.plan.wallGaps||[]){
      if(!g.id||g.outer||g.orientation!=='h'||!(g.width>0))continue;
      const start=mm(g.x-g.width/2),finish=mm(g.x+g.width/2),offset=mm(g.y)-y;
      if(x<start||x>finish||offset<150||offset>300)continue;
      const left=Math.max(...assembly.housePileAxes.filter(p=>near(p[1],y)&&p[0]>=minX&&p[0]+75<=start).map(p=>p[0]));
      const foot=mm(project.plan.wallHeight)+50;
      const top=Math.min(...main.map(t=>t.worldA[2]))-75,arm=branch[end][2]-75;
      if(!Number.isFinite(left)||![arm,top,foot].every(Number.isFinite)||Math.min(arm,top)<=foot+widths.beam)continue;
      result.push({gapId:g.id,x,y,left,maxX,start,finish,offset,foot,top,arm,branchId:branch.id,end});
    }
  }
  return result;
}

export function checkPortal(candidate,right,assembly){
  if(!candidate)return 'Проверьте положение проёма, конька, левой сваи и обвязки.';
  const {left,finish,y,maxX}=candidate;
  if(!Number.isInteger(right)||right-75<finish||right>maxX||right-left+150>6000)
    return 'Правая стойка должна быть за проёмом на обвязке. Заготовка балки до 6 м.';
  if(assembly.piles.some(p=>!onAxis(p,right,y)&&Math.hypot(p[0]-right,p[1]-y)<150))
    return 'Новая опора пересекается с существующей сваей.';
  if(assembly.supports.some(m=>m.type==='post'&&!m.portal&&m.a?.[2]<candidate.foot&&
    [left,right].some(x=>Math.hypot(m.a[0]-x,m.a[1]-y)<150)))return 'На месте стойки уже есть опора.';
  return '';
}

export function installPortal(project,assembly,choice,right){
  const cutting=project.settings.productionCutting;
  if(cutting.openingPortal)throw Error('Усиление уже установлено.');
  const c=portalCandidates(project,assembly).find(t=>t.gapId===choice.gapId&&t.x===choice.x&&t.y===choice.y);
  const error=checkPortal(c,right,assembly);
  if(error)throw Error(error);
  const {x,y,left,gapId,start,finish,offset}=c;
  const config={x,y,left,right,gapId,start,finish,offset};
  if(!assembly.housePileAxes.some(p=>onAxis(p,right,y))){
    if(assembly.piles.some(p=>onAxis(p,right,y)))throw Error('Проверьте принадлежность правой сваи площадке.');
    config.pileId='portal-b-'+gapId;
    if(project.plan.piles.some(p=>p.id===config.pileId||at(p,right,y)))throw Error('Свая уже есть на плане. Обновите раскрой.');
    project.plan.piles.push({id:config.pileId,x:right/1000,y:y/1000,foundationSource:'house',name:'Усиление прохода Б'});
  }
  cutting.openingPortal=config;
  return project;
}
export function removePortal(project){
  const cutting=project.settings.productionCutting,c=cutting.openingPortal;
  if(!c)return project;
  const linked=project.plan.platforms?.some(t=>t.cornerLinks?.some(l=>l?.kind==='pile'&&at(l,c.right,c.y)));
  if(!linked&&c.pileId==='portal-b-'+c.gapId)
    project.plan.piles=project.plan.piles.filter(p=>!(p.id===c.pileId&&at(p,c.right,c.y)));
  delete cutting.openingPortal;
  return project;
}

export function addPortalToAssembly(assembly,project,settings){
  const saved=settings.openingPortal;
  if(!saved)return;
  const fail=reason=>{
    assembly.portalError='Усиление прохода Б не рассчитано. '+reason;
    assembly.issues.push(assembly.portalError);
  };
  const c=portalCandidates(project,assembly).find(t=>['gapId','x','y','start','finish','left','offset'].every(k=>t[k]===saved[k]));
  const {right}=saved;
  const error=checkPortal(c,right,assembly);
  if(error)return fail(error);
  if(!assembly.housePileAxes.some(p=>onAxis(p,right,c.y)))return fail('Нет правой сваи на оси стойки.');
  const {x,y,left,foot,top,arm}=c;
  const allowance=2*(Number(settings.endAllowanceMm)||0);
  if(right-left+150+allowance>6000||foot+allowance>6000||Math.max(top,arm)-foot-200+allowance>6000)
    return fail('С учётом припусков деталь длиннее 6 м.');
  // The transverse ridge ends at the near face of the continuous ridge.
  // Its lower edge can differ in height. Each post ply meets its own face.
  const branch=assembly.roofTimbers.find(t=>t.id===c.branchId);
  branch[c.end]=[x,y-25,branch[c.end][2]];
  branch[c.end==='worldA'?'a':'b']=[x,y-25];
  branch.length=Math.ceil(Math.hypot(...branch.worldA.map((v,i)=>v-branch.worldB[i])));
  const add=(code,type,name,i,a,b)=>{
    const id='УБ-'+code+'-'+(i+1),profile='50×'+widths[type];
    const length=Math.ceil(Math.hypot(...b.map((n,k)=>n-a[k])));
    const identity=sourceIdentity('roof-support',saved.gapId+':portal:'+id);
    const title='Усиление прохода Б · '+name;
    assembly.supports.push({...identity,id,mark:id,type,name:title,profile,portal:true,a,b,length,
      x1:a[0],y1:a[1],z1:a[2],x2:b[0],y2:b[1],z2:b[2],visualName:title,visualNote:warning,
      estimateIds:['roof:portal-b-'+type],loadPath:{complete:false,text:warning}});
    assembly.members.push({...identity,id,portal:true,supportId:id,material,profile,length,stockLengthMm:6000,
      cutLength:length+allowance,source:title,surface:title,panels:[],processing:warning});
  };
  for(let i=0;i<3;i++){
    const axis=y+50*(i-1);
    add('Л','post','Левая стойка',i,[left,axis,0],[left,axis,foot]);
    add('П','post','Правая стойка',i,[right,axis,0],[right,axis,foot]);
    add('Б','beam','Балка',i,[left-75,axis,foot+100],[right+75,axis,foot+100]);
    add('К','post','Подконьковая стойка',i,[x,axis,foot+200],[x,axis,i===0?arm:top]);
  }
  assembly.issues.push('Усиление прохода Б. '+warning);
}
