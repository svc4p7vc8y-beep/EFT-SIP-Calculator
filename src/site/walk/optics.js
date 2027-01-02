import {project,sm,mix,X,Y,W,H,eye,wall,sill,apex,flank,rafters,ground,Z} from './stage.js';
function sheet(w,h){let c=document.createElement("canvas");c.width=w;c.height=h;return c.getContext('2d')}
export function frontSet(images,img){
 let base=sheet(W,H);
 base.fillStyle='#27180f';base.fillRect(0,0,W,H);
 base.drawImage(images.study,0,0,3344,562,X-836*.241,280,W*.241,139.72);
 base.drawImage(images.study,0,562,3344,1320,X-836*.241,419.72,W*.241,660*.241);
 base.drawImage(images.room,0,0);
 const maps=[base.canvas], faces=[];

 // Opaque planks below the movable furnishings. Re-use the central aisle's
 // grain in the occluded parts without baking the legs into the floor.
 const timber=sheet(W,H);timber.drawImage(base.canvas,0,0);
 for(let [l,r] of [[414,731],[938,1203]]){
  const stretch=sheet(r-l,102);stretch.drawImage(base.canvas,737,570,194,102,0,0,r-l,102);
  stretch.globalCompositeOperation='source-atop';
  const grad=stretch.createLinearGradient(0,0,r-l,0);
  if(l<800){grad.addColorStop(0,'#1e0904cb');grad.addColorStop(.66,'#2a0d0458');grad.addColorStop(1,'#23090300')}
  else{grad.addColorStop(0,'#1e090400');grad.addColorStop(.34,'#2a0d0445');grad.addColorStop(1,'#23090395')}
  stretch.fillStyle=grad;stretch.fillRect(0,0,r-l,102);
  stretch.globalCompositeOperation='destination-in';
  let m=stretch.createLinearGradient(0,0,0,102);
  m.addColorStop(0,'#000');m.addColorStop(.86,'#000');m.addColorStop(1,'#0000');
  stretch.fillStyle=m;stretch.fillRect(0,0,r-l,102);
  timber.drawImage(stretch.canvas,l,570);
  if(l<800){let feather=timber.createLinearGradient(l,0,r,0);feather.addColorStop(0,"#41241284");feather.addColorStop(1,"#512f1800");timber.fillStyle=feather;timber.fillRect(l,570,r-l,102)}
 }
 // Diffuse contact lighting around the island and dining chairs.
 for(let [cx,cy,rx,ry,opacity] of [[610,646,157,92,.45],[977,640,113,68,.4],[1160,653,141,39,.2],[667,661,84,20,.17]]){
  timber.save();timber.translate(cx,cy);timber.scale(rx,ry);
  let a=timber.createRadialGradient(0,0,0,0,0,1);
  a.addColorStop(0,'rgba(22,9,4,'+opacity+')');a.addColorStop(1,'rgba(27,11,5,0)');
  timber.fillStyle=a;timber.fillRect(-1,-1,2,2);timber.restore()
 }
 // Contact shadows on the same physical plane as the oak boards.
 function obscurance(x,y,rx,ry,a){
  timber.save();timber.translate(x,y);timber.scale(rx,ry);
  let p=timber.createRadialGradient(0,0,0,0,0,1);
  p.addColorStop(0,'rgba(18,6,1,'+a+')');p.addColorStop(1,'rgba(24,8,2,0)');
  timber.fillStyle=p;timber.fillRect(-1,-1,2,2);timber.restore()
 }
 for(let s of [21,8,2.7,.7]){
  timber.save();timber.filter='blur('+s+'px)';timber.fillStyle=s>4?'#130601b0':'#0d0603eb';
  timber.beginPath();timber.moveTo(962,590);timber.lineTo(1033,663);
  timber.lineTo(1199,663);timber.lineTo(1070,590);timber.fill();timber.restore()
 }
 obscurance(1005,646,128,49,.55);
 obscurance(577,636,163,70,.8);
 obscurance(610,662,96,19,.65);
 for(const [cx,d] of [[961,1.392],[975,1.56],[993,1.735]]){
   const y=eye+115*d,q=d/1.735;
   obscurance(cx,y-4,52,15,.43);
   for(let i of [-1,1])for(let j of [-1,1]){
    let u=cx+(26*i+5*j)*q,v=y+(j-1)*6*q;
    obscurance(u,v,11,3.4,.67);obscurance(u,v,5,1.25,.95)
   }
 }
 for(let [cx,fY] of [[691,619],[673,640],[652,664]]){
  let p=(fY-eye)/115/1.82;
  for(let i of [-1,1])for(let j of [-1,1]){
    let fx=cx+(24*i+6*j)*p,fy=fY+(j-1)*7*p;
    obscurance(fx,fy,8,3,.72);obscurance(fx,fy,4,1.35,.87)
  }
 }
 for(let [x,y,w] of [[454,654.5,15],[589,665,35],[607,615,16],[625,663,16]]){
  obscurance(x,y,w*1.4,4,.76);obscurance(x,y,w,1.7,.98)
 }
 maps.push(timber.canvas);
 // A separate pendant below the rafters, with the timber on the other
 // slope supplying the hidden boarding.
 let pendant=sheet(372,168);
 pendant.save();pendant.translate(-190,-148);
 pendant.beginPath();pendant.ellipse(377,232,177,78,.045,0,Math.PI*2);pendant.clip();pendant.drawImage(img.room,0,0);pendant.restore();
 maps.push(pendant.canvas);
 base.save();base.beginPath();base.ellipse(377,232,190,89,.045,0,Math.PI*2);base.clip();
 base.translate(W,0);base.scale(-1,1);base.drawImage(images.room,0,0);base.restore();
 base.drawImage(images.room,391,0,6,161,380,0,6,161);

 const bloom=sheet(178,199);
 bloom.save();bloom.translate(-390,-551);
 bloom.beginPath();
 const stems=[[403,609],[395,586],[407,591],[425,577],[428,585],[437,567],[447,575],[465,563],[472,571],[494,569],[495,560],[515,573],[547,578],[544,588],[562,605],[551,620],[553,633],[527,635],[509,653],[494,648],[476,666],[487,676],[496,692],[507,692],[524,688],[531,693],[530,729],[524,735],[505,736],[493,730],[484,740],[454,744],[439,736],[431,722],[432,696],[448,677],[453,666],[444,648],[422,651],[421,635],[405,639],[409,626],[394,618]];
 for(let [x,y] of stems)bloom.lineTo(x,y);bloom.closePath();bloom.clip();
 bloom.drawImage(img.room,0,0);bloom.restore();maps.push(bloom.canvas);
 // Stone and rug material underneath the lantern and vase.
 for(let mat of [base,timber]){
  mat.save();mat.beginPath();mat.rect(430,672,102,72);mat.clip();
  mat.drawImage(img.room,548,672,96,72,430,672,103,72);mat.restore()
 }
 base.save();base.beginPath();base.ellipse(622,381,55,27,.008,0,Math.PI*2);base.clip();
 base.drawImage(images.room,494,318,114,57,565,350,114,57);
 base.restore();
 // Unobstructed cedar soffit beneath the three new light fittings.
 // Only the part obscured by the original shades needs additional timber.
 // Sample along the run of the boarding for a seamless edge.
 const run=sheet(132,84);
 run.drawImage(images.room,857,271,132,84,0,0,132,84);
 run.globalCompositeOperation='destination-in';
 const feather=run.createRadialGradient(66,42,0,66,42,67);
 feather.addColorStop(0,'#000');feather.addColorStop(.69,'#000');feather.addColorStop(1,'#0000');
 run.fillStyle=feather;run.fillRect(0,0,132,84);
 const upper=run.createLinearGradient(0,0,0,84);
 upper.addColorStop(0,'#0000');upper.addColorStop(.22,'#000');upper.addColorStop(.8,'#000');upper.addColorStop(1,'#0000');
 run.fillStyle=upper;run.fillRect(0,0,132,84);
 base.drawImage(run.canvas,984,338);
 function face(id,plane,pts,uv=(x,y)=>[x,y]){
   let points=[];
   for(let k=0;k<pts.length;k+=2){
    let x=pts[k],y=pts[k+1];
    points.push([x,y,plane(x,y),...uv(x,y)])
   }
   for(let i=2;i<points.length;i++)faces.push([id,points[0],points[i-1],points[i]])
 }
 const back=()=>1,bl=X-wall,br=X+wall,eave=apex+.493*wall;
 const close=4.39,roofStart=eye-(eye-apex)*close,roofEdge=eye-(eye-eave)*close,nearFloor=eye+(sill-eye)*close;
 face(0,back,[bl,eave,X,apex,br,eave,br,sill,bl,sill]);
 for(const side of [-1,1]){
  const x=X+wall*side,E=X+wall*side*close;
  face(0,flank,[x,eave,E,roofEdge,E,nearFloor,x,sill]);
  const extra=E+side*142;
  face(0,flank,[E,roofEdge,extra,roofEdge-44,extra,nearFloor+60,E,nearFloor],(u,v)=>[E+E-u,v]);
 }
 // Continue each wall behind the free-standing items. The fixed rear elevation
 // is mapped at source resolution from the very first pixel of the walk.
 const study=maps.push(images.study)-1;
 const K=maps.push(img.kitchen)-1;
 const gable=(x,y)=>[(x-X)/.241*2+1672,(y-352)/.241*2];
 const l=X-836*.241,r=W-l,s=419.721;
 const gap=apex+.493*(X-l);
 face(study,back,[l,gap,X,apex,r,gap,r,s,l,s],(x,y)=>[gable(x,y)[0],(y-280)*562/(s-280)]);
 face(study,back,[l,s,r,s,r,578.781,l,578.781],gable);
 // Fill the two reveals between the cupboards and the side elevations.
 function panel(id,d,x,y,u,v,a,b,c,e){
   face(id,d,[x,y,u,y,u,v,x,v],(i,j)=>[a+(c-a)*(i-x)/(u-x),b+(e-b)*(j-y)/(v-y)])
 }
 panel(study,back,bl,eave,l,570,0,325,87,1561);
 panel(study,back,r,eave,br,570,3245,323,3344,1561);
 // A single window bay and a continuous plaster reveal behind the table.
 const meet=u=>eye-(eye-eave)*flank(u),baseY=u=>eye+115*flank(u);
 const lake=sheet(720,720);
 lake.drawImage(img.reflect,945,138,727,803,0,0,720,720);
 const shade=lake.createLinearGradient(0,0,720,0);
 shade.addColorStop(0,'#190e0aa9');shade.addColorStop(.44,'#20140945');shade.addColorStop(.88,'#39231525');shade.addColorStop(1,'#180c05bd');
 lake.fillStyle=shade;lake.fillRect(0,0,720,720);
 const glassView=maps.push(lake.canvas)-1;
 face(glassView,flank,[423,meet(423),bl,eave,bl,570,423,baseY(423)],
   (x,y)=>[6+3.66*(x-423),27+1.9*(y-326)]);
 for(let [u,v] of [[423,430],[483,489],[545,551],[585,590],[611,617]]){
   face(0,flank,[u,meet(u),v,meet(v),v,baseY(v),u,baseY(u)],(x,y)=>[x===u?470:478,404+.31*(y-370)]);
 }
 face(0,flank,[424,baseY(424)-13,bl,561,bl,570,424,baseY(424)],(x,y)=>[476+(y-baseY(x))*.6,422+(x-424)*.3]);
 face(0,flank,[424,meet(424),bl,eave,bl,eave+6,424,meet(424)+12],(x,y)=>[470+(y-meet(x))*.69,428+(x-424)*.24]);
 // Pleats and hem remain vertical all the way from the lintel to the boards.
 face(0,flank,[443,meet(443),490,meet(490),490,baseY(490)-4,443,baseY(443)-4],
   (x,y)=>[213+1.74*(x-443),329+(y-335)*.63]);
 face(K,flank,[br,eave,1154,meet(1154),1154,520,br,506],
   (x,y)=>[1227+(x-br)*1.14,312+(y-375)*1.24]);
 // The floor continues behind the island, right up to the plinth.
 face(0,flank,[br,506,1200,529,1200,622,br,566],
   (x,y)=>[1200+90*(x-br)/(1200-br),y<530?531:623]);
 face(0,flank,[br,503,1200,513,1200,530,br,512],
   (x,y)=>[1201+(x-br)*.5,y===503||y===513?513:531]);
 // The two lower units die into one continuous stone counter.
 face(0,flank,[br,566,1200,622,1200,baseY(1200),br,570],
   (x,y)=>[1201+.6*(x-br),y===566||y===622?625:680]);
 face(0,flank,[1114,503,1201,511,1201,521,1114,511],(x,y)=>[x,y]);
 // Hold the slim shadow groove behind the worktop on the wall face.
 // Continue walnut below it to the very end, including the part revealed in parallax.
 face(0,flank,[1114,510,1291,533,1291,660,1114,589],
  (x,y)=>[1201+.503*(x-1114),y<540?534:617]);
 // The floor is a single plane all the way up to the back wall.
 face(1,ground,[bl,sill,br,sill,X+wall*close,nearFloor,X-wall*close,nearFloor]);
 // The grain of the aisle is sourced from the closer kitchen shot. It is
 // locked to the floor plane, with its vanishing point on the optical axis.
 const aisle=sheet(354,344);
 aisle.drawImage(img.kitchen,623,597,354,344,0,0,354,344);
 const A=aisle.createLinearGradient(0,0,0,344),B=aisle.createLinearGradient(0,0,354,0);
 A.addColorStop(0,'#000');A.addColorStop(.58,'#000');A.addColorStop(1,'#0000');
 B.addColorStop(0,'#0000');B.addColorStop(.18,'#000');B.addColorStop(.78,'#000');B.addColorStop(1,'#0000');
 aisle.globalCompositeOperation='destination-in';
 for(let mask of [A,B]){aisle.fillStyle=mask;aisle.fillRect(0,0,354,344)}
 panel(maps.push(aisle.canvas)-1,ground,699,570,928,780,0,0,354,344);
 const shadowFloor=sheet(3344,358);
 shadowFloor.drawImage(images.study,0,1808,3344,74,0,0,3344,93);
 shadowFloor.drawImage(images.study,0,1824,3344,58,0,92,3344,266);
 const a=shadowFloor.createLinearGradient(0,0,0,358);
 a.addColorStop(0,'#000');a.addColorStop(.1,'#000');a.addColorStop(.45,'#0007');a.addColorStop(1,'#0000');
 shadowFloor.globalCompositeOperation='destination-in';shadowFloor.fillStyle=a;shadowFloor.fillRect(0,0,3344,358);
 panel(maps.push(shadowFloor.canvas)-1,ground,l,570,r,613,0,0,3344,358);
 // The threshold hides a short continuation of the boards.
 face(1,ground,[X-834,nearFloor,X+834,nearFloor,X+988,nearFloor+106,X-988,nearFloor+106],(x,y)=>[X+(x-X)*.82,938-(y-nearFloor)]);
 for(const side of [-1,1]){
  const x=X+wall*side,E=X+wall*side*close;
  // Purlins are runs in the same physical plane, including the section in front of the reference camera.
  const cut=X+side*(-roofStart/.493);
  face(0,rafters,[X,apex,x,eave,E,roofEdge,cut,0,X,0]);
  face(0,rafters,[X,0,cut,0,X,roofStart],(x,y)=>[x-side*y*2.32,-.144*y]);
  // A final bay above the camera continues the actual timber course.
  const rim=5.76,y0=eye-rim*(eye-apex),y1=eye-rim*(eye-eave);
  face(0,rafters,[X,roofStart,E,roofEdge,X+side*wall*rim,y1,X,y0],(u,v)=>{
   const R=v-.493*Math.abs(u-X);
   const x=421+Math.abs(u-X)*.169;
   return [X+x,.493*x-119+(roofStart-R)*.75]
  });
  let edge=X+side*22;
  face(0,rafters,[X,0,X+side*14,6.902,edge,roofStart+10.846,X,roofStart],(x,y)=>[X+(x-X)*.63,-y*.36]);

 }
 function rect(id,d,x,y,r,b,dx=0,dy=0){
  face(id,d,[x,y,r,y,r,b,x,b],(u,v)=>[u-dx,v-dy])
 }
 // A texture cutout lies in one surveyed plane, including any gaps through
 // which the background should remain visible.
 function cut(texture,x,y,w,h,outline,holes=[]){
  const p=sheet(w,h);
  p.translate(-x,-y);p.beginPath();
  for(const coords of [outline,...holes]){
   p.moveTo(coords[0],coords[1]);
   for(let k=2;k<coords.length;k+=2)p.lineTo(coords[k],coords[k+1]);p.closePath()
  }
  p.clip('evenodd');p.drawImage(texture,0,0);
  return maps.push(p.canvas)-1
 }
 // Walnut dining table. Each foot plane meets the floor directly.
 // Back chairs and lower apron. Upright supports are separate from the slab.
 for(let [cx,d] of [[435,1.912],[463,1.839],[490,1.71]]){
   panel(0,()=>d,cx,546,cx+4*d,eye+115*d,579,563,584,658)
 }
 const dining=cut(img.room,422,512,312,158,[424,528,452,524,460,545,460,523,484,519,490,533,489,517,509,514,516,533,543,526,649,522,693,521,692,529,664,542,663,571,647,575,647,551,631,558,630,591,621,592,621,559,605,559,605,564,573,564,541,563,449,557,448,546,435,557]);
 panel(dining,x=>1.81-(x-629)*.0011,422,512,734,670,0,0,312,158);
 face(K,x=>1.81-(x-629)*.0011,[454,547,535,522,693,521,630,548],(x,y)=>[x<570?17:171,y>540?827:739]);
 // Oak trestles with shadowed return faces
 for(let [x,d,width] of [[452,1.856,14],[605,1.56,10],[575,1.824,29]]){
  let v=eye+115*d;
  panel(0,()=>d,x,562,x+width,v,575,561,604,663);
  face(0,()=>d,[x+width,562,x+width+5,562,x+width+5,v-4,x+width,v],(u,v)=>[575+u-x-width,565+(v-555)*.84]);
 }
 // Each upholstered chair is set on its own ground line. Their high-resolution
 // backs and seat cushions keep their proportions as they leave the view.
 const chair=cut(img.kitchen,240,609,290,249,[244,832,326,769,373,757,438,760,445,733,456,683,463,657,475,646,510,627,517,616,523,620,513,662,502,713,497,748,509,756,518,772,515,793,491,813,466,833,441,833,441,853,286,855,250,852],[[467,759,476,733,498,721,494,763]]);
 for(let [cx,fY] of [[691,619],[673,640],[652,664]]){
   const d=(fY-eye)/115,p=d/1.82,y=eye+79*d;
   for(let i of [-1,1]){
    let u=cx+i*22*p;
    for(let j of [-1,1]){
     const center=u+j*6*p,z=fY+(j-1)*7*p;
     face(K,()=>d,[center-3*p,y,center+3*p,y,center+3*p+i*2*p,z,center-2*p+i*2*p,z],(x,v)=>[v===y?(x<center?449:467):(x<center+.5*p+i*2*p?448:462),v===y?862:937]);
    }
    panel(K,()=>d,u-8*p,y-5*p,u+8*p,y+6*p,439,862,463,871);
   }
   panel(K,()=>d,cx-39*p,y-5*p,cx+20*p,y+4*p,251,862,398,870);
   panel(chair,()=>d,cx-43*p,y-72*p,cx+41*p,y+5*p,0,0,290,249);
 }
 // A high density table setting. Brass, candle stems and stoneware are
 // independently profiled to keep the window visible behind them.
 const candles=cut(img.kitchen,68,510,146,195,[71,689,73,684,92,677,120,674,123,661,120,638,123,636,123,561,126,560,127,558,130,558,132,560,135,563,136,638,137,639,135,651,136,671,149,670,154,658,152,628,154,626,154,550,157,546,158,544,160,544,162,545,165,549,166,627,169,628,166,655,171,667,198,670,211,675,207,683,171,694,121,701,91,702,74,698]);
 panel(candles,()=>1.742,523,466,590,546,0,0,146,195);
 const bowl=cut(img.kitchen,309,553,90,65,[311,588,328,582,332,576,339,574,343,578,349,573,354,565,361,563,376,580,392,581,395,584,390,598,382,606,360,612,338,609,321,605]);
 panel(bowl,()=>1.546,589,507,636,538,0,0,90,65);
 const linen=cut(img.kitchen,150,680,189,57,[153,715,161,707,168,701,193,695,255,687,320,687,336,692,335,704,319,716,291,724,232,733,187,735,162,729]);
 panel(linen,()=>1.79,585,528,645,546,0,0,189,57);
 // Waterfall island. A rigid end gable, top slab and long return meet at
 // shared 3D corners. Inverse depth is constant across the entire end face.
 const x0=964,x1=1033,x2=1199,y0=505,y1=527,y2=663;
 const d1=ground(x1,y2),d0=d1*(x0-X)/(x1-X),xr=X+(x2-X)*d0/d1;
 const along=x=>d1*(x-X)/(x1-X),slab=(x,y)=>mix(d0,d1,(y-y0)/(y1-y0));
 const stone=()=>d1;

 // Actual travertine cladding and pronounced underside lip.
 const corner=eye+115*d0;
 face(K,along,[x0,y0,x1,y1,x1,y1+10,x0,y0+6.5],(x,y)=>{
  let r=(x-x0)/(x1-x0);return [1024+r*218,511+r*92+(y-y0-r*22)*2.51]
 });
 const matte=sheet(320,362);
 matte.drawImage(img.kitchen,1247,605,357,331,0,0,320,362);
 const wash=matte.createLinearGradient(0,0,0,362);
 wash.addColorStop(0,'#250f0abd');wash.addColorStop(.5,'#30140c7f');wash.addColorStop(1,'#170905ce');
 matte.fillStyle=wash;matte.fillRect(0,0,320,362);
 face(maps.push(matte.canvas)-1,along,[x0,y0+6.5,x1,y1+10,x1,y2,x0,corner],
    (x,y)=>[x===x0?0:320,y<550?0:362]);
 const endMat=sheet(372,337);
 endMat.drawImage(img.kitchen,1243,602,372,337,0,0,372,337);
 const falloff=endMat.createLinearGradient(0,0,18,337);
 falloff.addColorStop(0,'#ffddaa14');falloff.addColorStop(.34,'#ae693605');
 falloff.addColorStop(.94,'#270f0736');falloff.addColorStop(1,'#1d0d0755');
 endMat.fillStyle=falloff;endMat.fillRect(0,0,372,337);
 panel(maps.push(endMat.canvas)-1,stone,x1,y1,x2,y2,0,0,372,337);
 // Shadows of the still life fall on the horizontal face. The fruit and
 // vase stand upright at their individual locations on it.
 const top=sheet(380,84);
 top.drawImage(img.kitchen,1248,608,364,185,0,0,380,84);
 top.fillStyle='#ffc88053';top.fillRect(0,0,380,84);
 function pool(x,y,s,t){
  top.save();top.translate(x,y);top.scale(s,t);
  let g=top.createRadialGradient(0,0,0,0,0,1);
  g.addColorStop(0,'#2e1004e0');g.addColorStop(1,'#34180700');
  top.fillStyle=g;top.fillRect(-1,-1,2,2);top.restore()
 }
 pool(111,18,88,15);pool(139,64,121,19);
 top.fillStyle='#f8ca96';top.fillRect(0,81,380,3);
 let cover=maps.push(top.canvas)-1;
 face(cover,slab,[x0,y0,xr,y0,x2,y1,x1,y1],(x,y)=>[x===xr||x===x2?380:0,y===y0?0:84]);
 const fruit=cut(img.kitchen,1217,499,162,79,[1219,537,1239,534,1246,523,1254,521,1264,523,1272,513,1282,510,1288,513,1298,504,1311,505,1322,515,1334,514,1346,524,1350,538,1374,544,1372,553,1362,562,1343,569,1316,574,1271,572,1246,567,1231,557,1222,547]);
 panel(fruit,()=>slab(0,522),1047,492,1115,524,0,0,162,79);
 // One ceramic jug. The rear end of the counter stays uncluttered.
 const jug=cut(img.kitchen,1362,429,81,80,[1370,480,1371,472,1376,466,1383,462,1394,460,1391,443,1392,441,1403,440,1419,442,1421,443,1417,460,1424,462,1431,470,1434,478,1433,484,1429,492,1422,499,1420,502,1413,502,1401,498,1395,502,1383,501,1377,497,1372,491],[[1395,447,1417,447,1416,459,1412,459,1403,451,1398,458,1396,459]]);
 panel(jug,()=>slab(0,509),994,475,1036,513,0,0,81,80);
 // Walnut seats share the same material and true scale. Each chair has
 // independent legs, stretchers and a shadow on the floor under each foot.
 const seat=cut(img.kitchen,1048,635,150,49,[1051,648,1055,642,1070,638,1151,637,1172,642,1192,655,1193,671,1188,676,1176,678,1095,679,1074,676,1052,663]);
 for(const [cx,d] of [[961,1.392],[975,1.56],[993,1.735]]){
    const foot=eye+115*d,seatY=eye+63*d,h=foot-seatY-6;
    const q=d/1.735;
    for(let [i,j] of [[-1,-1],[1,-1],[-1,1],[1,1]]){
     const a=cx+(19*i+5*j)*q,b=a+i*7*q;
     const y=seatY+4*q+j*4*q,z=foot+(j-1)*6*q;
     face(K,()=>d,[a-3*q,y,a+3*q,y,b+2.3*q,z,b-2.3*q,z],
       (x,v)=>[v===y?(x<a?1079:1091):(x<b?1065:1074),v===y?683:884]);
     if(i===1){
       panel(K,()=>d,b-49*q,z-33*q,b,z-28*q,1096,795,1175,806);
     }
    }
    panel(seat,()=>d,cx-33*q,seatY-9*q,cx+33*q,seatY+12*q,0,0,150,49);
 }
 face(1,ground,[388,705,662,705,660,774,340,774]);
 // Clean backing under the pendants and three frosted glass shades.

 const glass=sheet(136,80);
 glass.beginPath();glass.ellipse(69,40,52.6,29.9,-.001,0,2*Math.PI);glass.clip();glass.drawImage(img.kitchen,-1256,-196);
 const opal=maps.push(glass.canvas)-1;
 for(let [u,y,f] of [[1025,386.5,1.35],[1045,379,1.52],[1072,368,1.75]]){
   let w=15*f;panel(opal,()=>f,u-w,y-w*.58,u+w,y+w*.58,0,0,136,80)
 }
 const weave=cut(img.kitchen,200,173,296,138,[206,239,213,215,232,197,262,186,303,180,346,178,390,181,432,189,463,199,480,213,490,231,486,252,475,267,458,279,421,293,376,300,323,301,276,294,244,284,219,268]);
 panel(weave,()=>1.36,566,354,680,409,0,0,296,138);
 rect(3,()=>2.475,390,551,568,750,390,551);
 rect(2,()=>2.73,190,148,562,316,190,148);
 return {maps,faces}
}
function camera(o,p){
 const [x,y,d,u,v]=p;
 if(!o.sight.active){
  const q=Math.max(.035,1-d*o.L.travel/Z)/o.L.zoom;
  return [o.L.x+(x-X)/q,o.L.y+(y-470)/q,q,u,v]
 }
 const [a,b,q]=project(o.sight,x,y,d);
 return [a,b,q,u,v]
}
export function frontGPU(gl,scene){
 const program=gl.createProgram();
 for(let [type,code] of [[gl.VERTEX_SHADER,`#version 300 es
 layout(location=0) in vec3 clip;
 layout(location=1) in vec2 tex;
 out vec2 uv;
 void main(){gl_Position=vec4(clip.xy*clip.z,0.,clip.z);uv=tex;}`],
 [gl.FRAGMENT_SHADER,`#version 300 es
 precision highp float;
 uniform sampler2D photo;
 uniform float amber,amount;
 in vec2 uv;
 out vec4 col;
 void main(){vec2 unit=1./vec2(textureSize(photo,0));
  col=texture(photo,uv);
  float size=max(length(dFdx(uv)/unit),length(dFdy(uv)/unit));
  float gain=.46*(1.-smoothstep(.42,1.18,size));
  if(gain>.01){
    vec2 x=vec2(unit.x,0.), y=vec2(0.,unit.y);
    vec4 a=textureLod(photo,uv-x,0.), b=textureLod(photo,uv+x,0.);
    vec4 c=textureLod(photo,uv-y,0.), d=textureLod(photo,uv+y,0.);
    vec4 mean=.25*(a+b+c+d);
    vec3 residual=col.rgb-mean.rgb;
    col.rgb+=gain*clamp(residual,-.093,.093)*smoothstep(.80,.99,mean.a);
  }
  col.a*=amount;col.rgb*=mix(vec3(1.),vec3(1.067,1.0,.856),amber);}`]]){
  const sh=gl.createShader(type);
  gl.shaderSource(sh,code);gl.compileShader(sh);
  if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));gl.attachShader(program,sh)
 }
 gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
 const amber=gl.getUniformLocation(program,'amber'),amount=gl.getUniformLocation(program,'amount');
 const vao=gl.createVertexArray();gl.bindVertexArray(vao);
 const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
 gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,20,0);
 gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,2,gl.FLOAT,false,20,12);
 const ext=gl.getExtension("EXT_texture_filter_anisotropic");
 const tex=scene.maps.map(m=>{
  const k=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,k);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,m);gl.generateMipmap(gl.TEXTURE_2D);
  if(ext)gl.texParameterf(gl.TEXTURE_2D,ext.TEXTURE_MAX_ANISOTROPY_EXT,4);
  return k
 });
 const data=new Float32Array(scene.faces.length*15);
 const ids=new Uint16Array(scene.faces.length);
 const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
 const winding=scene.faces.map(t=>cross(t[1],t[2],t[3]));
 return function(o){
  gl.useProgram(program);gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  gl.uniform1f(amber,1-sm(.035,.248,o.t));
  // The study fills the view for the last part of the track. Only submit
  // visible triangles, preserving the original back-to-front order.
  const left=X-o.width/2,right=X+o.width/2,top=Y-o.height/2,bottom=Y+o.height/2;
  let k=0,count=0;
  for(let i=0;i<scene.faces.length;i++){
   const tri=scene.faces[i];
   const A=camera(o,tri[1]),B=camera(o,tri[2]),C=camera(o,tri[3]);
   if(Math.max(A[0],B[0],C[0])<left||Math.min(A[0],B[0],C[0])>right||
      Math.max(A[1],B[1],C[1])<top||Math.min(A[1],B[1],C[1])>bottom||
      cross(A,B,C)*winding[i]<0)continue;
   ids[count++]=tri[0];
   const m=scene.maps[tri[0]];
   for(const [a,b,q,u,v] of [A,B,C]){
    data[k++]=2*(a-X)/o.width;data[k++]=-2*(b-Y)/o.height;data[k++]=q;data[k++]=u/m.width;data[k++]=v/m.height;
   }
  }
  if(!count)return;
  gl.bufferData(gl.ARRAY_BUFFER,data,gl.DYNAMIC_DRAW,0,k);
  gl.uniform1f(amount,1);
  for(let start=0,end=1;start<count;start=end,end++){
   let id=ids[start];while(end<count&&ids[end]===id)end++;
   gl.bindTexture(gl.TEXTURE_2D,tex[id]);
   gl.drawArrays(gl.TRIANGLES,start*3,(end-start)*3)
  }
 }
}
// Same projective faces on browsers without WebGL. Refine only the
// edges where a linear canvas mapping deviates visibly from a ray.
export function front2D(c,scene){
 const det=(a,b,d)=>(b[0]-a[0])*(d[1]-a[1])-(d[0]-a[0])*(b[1]-a[1]);
 const err=(a,b)=>Math.max(Math.abs(a[0]-b[0]),Math.abs(a[1]-b[1]))*Math.abs(a[2]-b[2])/(2*(a[2]+b[2]));
 const mid=(a,b)=>{
  let q=a[2]+b[2];
  return [(a[0]*a[2]+b[0]*b[2])/q,(a[1]*a[2]+b[1]*b[2])/q,q/2,(a[3]+b[3])*.5,(a[4]+b[4])*.5]
 };
 return o=>{
  const left=X-o.width/2,top=Y-o.height/2,right=W-left,bottom=H-top;
  const edge=.82*o.width/c.canvas.width;
  c.fillStyle='#281c15';c.fillRect(left,top,o.width,o.height);
  function triangle(m,a,b,d,n=0){
   if(Math.max(a[0],b[0],d[0])<left||Math.min(a[0],b[0],d[0])>right||
      Math.max(a[1],b[1],d[1])<top||Math.min(a[1],b[1],d[1])>bottom)return;
   if(n<10){
    let i=err(a,b),j=err(b,d),k=err(d,a);
    if(Math.max(i,j,k)>.88){
     if(j>=i&&j>=k)[a,b,d]=[b,d,a];else if(k>=i)[a,b,d]=[d,a,b];
     const v=mid(a,b);
     triangle(m,a,v,d,n+1);triangle(m,v,b,d,n+1);return
    }
   }
   const u=b[3]-a[3],v=b[4]-a[4],r=d[3]-a[3],s=d[4]-a[4],inv=1/(u*s-r*v);
   if(!Number.isFinite(inv))return;
   const x1=b[0]-a[0],y1=b[1]-a[1],x2=d[0]-a[0],y2=d[1]-a[1];
   const aa=(x1*s-x2*v)*inv,bb=(y1*s-y2*v)*inv,cc=(x2*u-x1*r)*inv,dd=(y2*u-y1*r)*inv;
   c.save();c.beginPath();
   const sign=Math.sign(det(a,b,d))||1;
   function corner(P,Q,R){
    let x=Q[0]-P[0],y=Q[1]-P[1],r=R[0]-Q[0],s=R[1]-Q[1];
    let L=Math.hypot(x,y)||1,M=Math.hypot(r,s)||1;
    let amount=sign*edge/Math.max(.17,1+(x*r+y*s)/(L*M));
    c.lineTo(Q[0]+amount*(y/L+s/M),Q[1]-amount*(x/L+r/M));
   }
   corner(d,a,b);corner(a,b,d);corner(b,d,a);c.closePath();c.clip();
   c.transform(aa,bb,cc,dd,a[0]-aa*a[3]-cc*a[4],a[1]-bb*a[3]-dd*a[4]);
   let l=Math.min(a[3],b[3],d[3])-6,t=Math.min(a[4],b[4],d[4])-6;
   let w=Math.max(a[3],b[3],d[3])+6-l,h=Math.max(a[4],b[4],d[4])+6-t;
   c.drawImage(m,l,t,w,h,l,t,w,h);c.restore();
  }
  for(let [id,p,q,r] of scene.faces){

   let a=camera(o,p),b=camera(o,q),d=camera(o,r);
   if(det(a,b,d)*det(p,q,r)<=0)continue;
   c.globalAlpha=1;
   triangle(scene.maps[id],a,b,d);
  }
  c.globalAlpha=1
 }
}