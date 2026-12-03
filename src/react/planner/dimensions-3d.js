// World coordinates in metres; annotations never change construction geometry.
export const validPoint=p=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite);
export const dimensionLength=points=>points.length===2&&points.every(validPoint)?Math.round(Math.hypot(...points[0].map((v,i)=>v-points[1][i]))*1000):0;
export const validDimensions=items=>(Array.isArray(items)?items:[]).filter(d=>typeof d?.id==='string'&&validPoint(d.a)&&validPoint(d.b)&&dimensionLength([d.a,d.b])>0);

export function dimensionDrawing(a,b,offset=.35){
 if(!validPoint(a)||!validPoint(b))return null;const length=Math.hypot(...a.map((v,i)=>b[i]-v));if(length<1e-8)return null;
 const axis=a.map((v,i)=>(b[i]-v)/length),reference=Math.abs(axis[1])<.9?[0,1,0]:[1,0,0];
 const dot=axis.reduce((s,v,i)=>s+v*reference[i],0),perp=reference.map((v,i)=>v-dot*axis[i]);const size=Math.hypot(...perp);perp.forEach((v,i)=>perp[i]=v/size);
 const shift=(p,amount,along=0)=>p.map((v,i)=>v+perp[i]*amount+axis[i]*along);
 const distance=Number.isFinite(offset)?Math.max(.05,Math.min(5,offset)):.35;
 const start=shift(a,distance),end=shift(b,distance),head=Math.min(.15,Math.max(.015,length*.06));
 return {start,end,label:start.map((v,i)=>(v+end[i])/2),segments:[[start,end],[a,shift(a,distance+.08)],[b,shift(b,distance+.08)],
  [start,shift(start,head*.32,head)],[start,shift(start,-head*.32,head)],
  [end,shift(end,head*.32,-head)],[end,shift(end,-head*.32,-head)]]};
}
