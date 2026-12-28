// A single homogeneous group. Count bars without allocating thousands of
// temporary stock cards per estimate. Ties in length cannot change free space.
function measure(lengths,stock,kerf){
  const used=[];
  for(const length of lengths.sort((a,b)=>b-a)){
    if(length>stock)return null;
    let best=-1;
    for(let i=0;i<used.length;i++)if(used[i]+kerf+length<=stock&&(best<0||used[i]>used[best]))best=i;
    if(best<0)used.push(length);
    else used[best]+=length+kerf;
  }
  return {bars:used.length,rest:used.reduce((n,x)=>n+stock-x,0)};
}

// Enumerate paths through bearing axes only. Keep all single-joint options,
// and consider extra cuts when they can consume a remnant. Bounded search
// for long continuous walls so an import cannot freeze the plan editor.
function alternatives(plan){
  const {item,capacity,route}=plan;
  const points=[0,...(item.plateAxes||item.frameAxes).map(s=>s.d),item.length];
  const min=[0];
  for(let i=1;i<points.length;i++){
    min[i]=Infinity;
    for(let j=i-1;j>=0&&points[i]-points[j]<=capacity;j--)min[i]=Math.min(min[i],1+min[j]);
  }
  const options=[route],seen=new Set([route.stops.join(',')]);
  function walk(i,n,ends){
    if(options.length>=128||min[i]>n||n>i||n>101)return;
    if(!i){
      const stops=ends.slice(0,-1),key=stops.join(',');
      if(!seen.has(key)){
        options.push({stops,lengths:ends.map((v,k)=>v-(ends[k-1]||0))});
        seen.add(key);
      }
      return;
    }
    for(let j=i-1;j>=0&&points[i]-points[j]<=capacity;j--)walk(j,n-1,[points[i],...ends]);
  }
  const count=route.lengths.length;
  for(let n=count;n<=count+(item.role==='brace'?0:2);n++)walk(points.length-1,n,[]);
  return options.map(o=>({...o,axes:o.stops.map(d=>(item.plateAxes||item.frameAxes).find(s=>s.d===d))}));
}

// Use the very same packing order, profile matching and kerf as production.
// Jointly plan parallel runs; two separately balanced halves can waste a bar.
export function choosePlateLayouts(report,plans){
  const groups=new Map(),{settings={}}=report;
  const kerf=Number(settings.kerfMm)||0,allowance=Number(settings.endAllowanceMm)||0;
  for(const plan of plans){
    if(!(plan.item.plateAxes||plan.item.frameAxes)||!plan.route)continue;
    plan.options=alternatives(plan);
    const key=[plan.item.material,plan.item.profile,plan.stock].join('/');
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(plan);
  }
  for(const group of groups.values()){
    const {item,stock}=group[0],ids=new Set(group.map(p=>p.item.id));
    const fixed=(report.fabricationMembers||report.members).filter(m=>!m.excluded&&
      m.material===item.material&&m.profile===item.profile&&(m.stockLengthMm||settings.stockLengthMm)===stock&&
      !ids.has(m.id)&&!ids.has(m.assemblyMemberId)&&m.cutLength<=stock);
    let winner,visits=0;
    const fixedLengths=fixed.map(p=>p.cutLength);
    const price=options=>{
      const lengths=fixedLengths.slice();
      let score=0;
      for(const o of options)for(const l of o.lengths){
        const length=l+2*allowance;
        lengths.push(length);score+=length**2;
      }
      const layout=measure(lengths,stock,kerf);
      return layout?{options,...layout,count:lengths.length-fixedLengths.length,score}:null;
    };
    const better=(a,b)=>a&&(!b||a.bars<b.bars||a.bars===b.bars&&(a.count<b.count||a.count===b.count&&a.score<b.score));
    function visit(options){
      if(visits>=4096)return;
      if(options.length===group.length){
        visits++;
        const trial=price(options);
        if(better(trial,winner))winner=trial;
        return;
      }
      for(const o of group[options.length].options){
        visit([...options,o]);
        if(visits>=4096)break;
      }
    }
    visit([]);
    // For large sets also vary early runs against the current best suffix.
    if(visits>=4096&&winner)for(const [i,p] of group.entries())for(const option of p.options){
      const trial=price(winner.options.map((o,j)=>j===i?option:o));
      if(better(trial,winner))winner=trial;
    }
    if(!winner)continue;
    group.forEach((plan,i)=>{
      plan.route=winner.options[i];
      plan.options=[plan.route,...plan.options.filter(o=>o!==plan.route&&o.lengths.length<=plan.route.lengths.length)];
      plan.layout={stock,bars:winner.bars,rest:winner.rest,kerf,allowance,preliminary:settings.kerfMm===''||settings.endAllowanceMm===''};
    });
  }
  return plans;
}
