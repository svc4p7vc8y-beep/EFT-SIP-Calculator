const positive=value=>{const n=Number(String(value??'').replace(',','.'));return Number.isFinite(n)&&n>0?n:0;};
// Summary area is the actual exterior first-floor footprint, not the project title.
export function projectArea(project){
 const house=project?.plan?.house;
 if(house&&house.contourDefined!==false){
  const points=house.points;
  if(Array.isArray(points)&&points.length>=3){const pairs=points.map(p=>Array.isArray(p)?p:[p.x,p.y]);if(pairs.every(p=>p.every(Number.isFinite))){const area=Math.abs(pairs.reduce((sum,p,i)=>{const next=pairs[(i+1)%pairs.length];return sum+p[0]*next[1]-next[0]*p[1];},0))/2;if(area>0)return Math.round(area*100)/100;}}
  const area=positive(house.w)*positive(house.h);if(area>0)return Math.round(area*100)/100;
 }
 return positive(project?.meta?.area);
}
