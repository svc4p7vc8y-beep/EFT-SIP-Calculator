// Seams are defined by the ridge and drip edge of each miniature roof plane.
// Paint them in study UVs once, before generating the study texture's mip chain.
export function miniatureRoof(ctx){
 const k=2.5,ox=1002,oy=566;
 const uv=([x,y])=>[1237+k*(x-ox),554+k*(y-oy)];
 const tile=document.createElement('canvas'),s=5;
 tile.width=266*s;tile.height=64*s;
 const q=tile.getContext('2d',{willReadFrequently:true});
 q.scale(s,s);q.translate(-1237,-554);
 function line(a,b,width,colour,dx=0,dy=0){
   q.beginPath();q.moveTo(a[0]+dx,a[1]+dy);q.lineTo(b[0]+dx,b[1]+dy);
   q.lineWidth=width;q.strokeStyle=colour;q.stroke()
 }
 function plane(A,B,C,D,n,porch=false){
   [A,B,C,D]=[A,B,C,D].map(uv);
   const point=(a,b,k)=>[a[0]+k*(b[0]-a[0]),a[1]+k*(b[1]-a[1])];
   q.save();q.beginPath();for(const p of [A,B,D,C])q.lineTo(...p);q.closePath();q.clip();
   const tint=q.createLinearGradient(...A,A[0]+(porch?2:28),D[1]);
   (porch?['#766052','#b29881','#dac0a1']:['#706561','#968781','#b4a49b','#8e7e77']).forEach((c,i,a)=>tint.addColorStop(i/(a.length-1),c));
   q.fillStyle=tint;q.fill();
   const scale=porch?.54:1;
   for(let k=0;k<=n;k++){
     const t=k/n,p=t/(1+.145*(1-t)),a=point(A,B,p),b=point(C,D,p);
     // Short bevels, shadow on the right of the fold, lamp light on its lip.
     line(a,b,3.6*scale,'#2719132b',1.35*scale);
     line(a,b,1.52*scale,'#564a43',.48*scale);
     line(a,b,.87*scale,'#edd4b3',-.56*scale,-.1);
   }
   q.restore();
   line(C,D,1.8,'#35201bcc',0,.24);line(C,D,.85,'#f4d2aa',0,-.56);
   line(A,B,porch?.85:1.85,'#51423e');line(A,B,.66,'#f8d4af',0,-.62);
   line(B,D,1.64,'#473730');line(B,D,.72,'#fcd8a4',.55,.26);
 }
 plane([1028.2,585.1],[1064.7,587.6],[1006.25,588.45],[1038.9,591.1],6,true);
 plane([1065.1,570],[1097.1,571.75],[1028.2,585.1],[1064.7,587.6],10);
 // Box-filter at the true texture resolution. A direct GPU reduction
 // samples just four neighbours and makes thin diagonal folds sparkle.
 const pixels=q.getImageData(0,0,tile.width,tile.height).data;
 const low=document.createElement('canvas');low.width=266;low.height=64;
 const out=low.getContext('2d'),outData=out.createImageData(266,64);
 for(let y=0;y<64;y++)for(let x=0;x<266;x++){
   let r=0,g=0,b=0,total=0;
   for(let j=0;j<s;j++)for(let i=0;i<s;i++){
     const k=((y*s+j)*tile.width+x*s+i)*4,a=pixels[k+3];
     r+=pixels[k]*a;g+=pixels[k+1]*a;b+=pixels[k+2]*a;total+=a
   }
   if(!total)continue;
   const m=4*(y*266+x);
   outData.data[m]=r/total;outData.data[m+1]=g/total;
   outData.data[m+2]=b/total;outData.data[m+3]=total/(s*s)
 }
 out.putImageData(outData,0,0);
 ctx.save();ctx.translate(ox,oy);ctx.scale(1/k,1/k);ctx.imageSmoothingEnabled=true;
 ctx.drawImage(low,0,0);ctx.restore()
}