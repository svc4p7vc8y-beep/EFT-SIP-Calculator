// World coordinates in metres; annotations never change construction geometry.
export const validPoint=p=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite);
export const dimensionLength=points=>points.length===2&&points.every(validPoint)?Math.round(Math.hypot(...points[0].map((v,i)=>v-points[1][i]))*1000):0;
export const validDimensions=items=>(Array.isArray(items)?items:[]).filter(d=>typeof d?.id==='string'&&validPoint(d.a)&&validPoint(d.b)&&dimensionLength([d.a,d.b])>0);
