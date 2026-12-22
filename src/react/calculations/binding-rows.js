export const BINDING_STOCK_MM=6000;

export function bindingPlanRows(m) {
 if(m.fabricationRows)return m.fabricationRows;
 const width=Number(String(m.profile).split(/[×xх]/)[0])||50,n=Number.isInteger(m.layers)&&m.layers>0?m.layers:1;
 const dx=m.b[0]-m.a[0],dy=m.b[1]-m.a[1],L=Math.hypot(dx,dy)||1;
 return Array.from({length:n},(_,i)=>{const offset=(i-(n-1)/2)*width;return {...m,row:i,a:[m.a[0]-dy/L*offset,m.a[1]+dx/L*offset],b:[m.b[0]-dy/L*offset,m.b[1]+dx/L*offset]};});
}

// Opt-in orthogonal layout: horizontal packages run through convex corners;
// vertical packages butt against their inner faces. Dimensions remain axes.
export function fitRectangularBindingRows(lines,index,contour){
 const m=lines[index],rows=bindingPlanRows(m);if(m.auto===false||contour.length<4)return rows;
 if(contour.some((a,i)=>{const b=contour[(i+1)%contour.length];return Math.abs(a[0]-b[0])>1&&Math.abs(a[1]-b[1])>1;}))return rows;
 const width=Number(m.profile.split(/[×xх]/)[0])*(m.layers||1),dx=m.b[0]-m.a[0],dy=m.b[1]-m.a[1],L=Math.hypot(dx,dy),ux=dx/L,uy=dy/L,horizontal=Math.abs(dy)<1,vertical=Math.abs(dx)<1;
 if(!horizontal&&!vertical||L<=width)return rows;
 const shift=(p,start)=>{
  const inside=start?1:-1;
  if(horizontal){const corner=contour.some(q=>Math.hypot(q[0]-p[0],q[1]-p[1])<1);if(corner)return -inside*width/2;const end=lines.some((other,j)=>j!==index&&Math.abs(other.a[0]-other.b[0])<1&&Math.abs(p[0]-other.a[0])<1&&p[1]>=Math.min(other.a[1],other.b[1])-1&&p[1]<=Math.max(other.a[1],other.b[1])+1);return end?inside*width/2:0;}
  const crossing=lines.some((other,j)=>j!==index&&Math.abs(other.a[1]-other.b[1])<1&&Math.abs(p[1]-other.a[1])<1&&p[0]>=Math.min(other.a[0],other.b[0])-1&&p[0]<=Math.max(other.a[0],other.b[0])+1);
  return crossing?inside*width/2:0;
 };
 const sa=shift(m.a,true),sb=shift(m.b,false);
 return rows.map(row=>({...row,a:[row.a[0]+ux*sa,row.a[1]+uy*sa],b:[row.b[0]+ux*sb,row.b[1]+uy*sb]}));
}

// Axis segments in the editor often end at every pile. Those are grid
// nodes, not saw cuts. Preserve the plan, manual lines and diagonal spans.
const axisOf=m=>m.a[1]===m.b[1]?0:m.a[0]===m.b[0]?1:-1;
const at=(axis,fixed,value)=>axis===0?[value,fixed]:[fixed,value];
const halfWidth=m=>Number(m.profile.split(/[×xх]/)[0])*m.layers/2;
const tolerance=1; // millimetre rounding of editor coordinates only

export function bindingRuns(lines,{fitAxes=false}={}){
  const groups=new Map(),fixed=[],runs=[];
  for(const [index,m] of lines.entries()){
    const axis=axisOf(m);
    if(axis<0){fixed.push({index,m});continue;}
    const pos=m.a[1-axis],lo=Math.min(m.a[axis],m.b[axis]),hi=Math.max(m.a[axis],m.b[axis]);
    const manual=m.auto===false||(!m.auto&&!fitAxes&&m.group!=='platform');
    const run={index,m,axis,pos,lo,hi,manual};
    if(manual){runs.push(run);continue;}
    const key=[axis,pos,m.group,m.profile,m.layers].join('/');
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(run);
  }
  for(const spans of groups.values()){
    let last;
    for(const run of spans.sort((a,b)=>a.lo-b.lo)){
      if(last&&run.lo<=last.hi+tolerance){
        last.hi=Math.max(last.hi,run.hi);
        if(run.index<last.index){last.m=run.m;last.index=run.index;}
      }else{
        runs.push(run);last=run;
      }
    }
  }

  // At a T the stem ends at the face of the continuing beam. At an X
  // or L the horizontal package owns the junction square. No double cuts.
  const inside=(x,r)=>x>r.lo+tolerance&&x<r.hi-tolerance;
  const on=(x,r)=>x>=r.lo-tolerance&&x<=r.hi+tolerance;
  for(const run of runs){
    const {index,m,axis,pos,lo,hi}=run;
    if(run.manual){fixed.push({index,m});continue;}
    const cuts=new Map([[lo,0],[hi,0]]);
    for(const cross of runs){
      if(axis===cross.axis||!on(pos,cross)||!on(cross.pos,run))continue;
      if(m.group!=='platform'&&cross.m.group==='platform')continue;
      const through=inside(cross.pos,run),otherThrough=inside(pos,cross);
      const receives=!cross.manual&&!(m.group==='platform'&&cross.m.group!=='platform')&&
        (through!==otherThrough?through:axis===0);
      if(receives&&through)continue;
      const station=through?cross.pos:Math.abs(cross.pos-lo)<=tolerance?lo:hi;
      const shift=halfWidth(cross.m)*(receives?-1:1);
      cuts.set(station,shift);
    }
    const stations=[...cuts.keys()].sort((a,b)=>a-b);
    for(let i=1;i<stations.length;i++){
      const left=stations[i-1],right=stations[i];
      const start=left+cuts.get(left),end=right-cuts.get(right);
      if(end<=start){
        fixed.push({index,m:{...m,id:i===1?m.id:m.id+'.'+i,a:at(axis,pos,left),b:at(axis,pos,right),length:right-left,shortNode:true}});
        continue;
      }
      const reversed=m.a[axis]>m.b[axis];
      const point=value=>at(axis,pos,value);
      const line={...m,id:i===1?m.id:m.id+'.'+i,a:point(reversed?right:left),b:point(reversed?left:right),length:right-left};
      line.fabricationRows=bindingPlanRows(line).map(row=>({...row,
        a:at(axis,row.a[1-axis],reversed?end:start),b:at(axis,row.b[1-axis],reversed?start:end),length:end-start}));
      fixed.push({index,m:line});
    }
  }
  return fixed.sort((a,b)=>a.index-b.index).map(entry=>entry.m);
}
