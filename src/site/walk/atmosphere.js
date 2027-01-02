import {mix,sm,cl} from './stage.js';
const {sin,cos}=Math;
function noiseField(){
 const map=new Float32Array(65536);let seed=43;
 for(let i=0;i<map.length;i++){seed=(Math.imul(1664525,seed)+1013904223)>>>0;map[i]=seed/4294967295-.5}
 return function(x,y){
 let u=Math.floor(x),v=Math.floor(y),a=x-u,b=y-v;a=a*a*(3-2*a);b=b*b*(3-2*b);
 let j=(v*256+u)&65535;
 return mix(mix(map[j],map[(j+1)&65535],a),mix(map[(j+256)&65535],map[(j+257)&65535],a),b)
 }
}
export const noise=noiseField();
export function fire(){
 const f=new ImageData(155,170);
 const center=new Float64Array(8),height=new Float64Array(8),width=new Float64Array(8);
 return function(t){
 // The flame envelope depends on the clock, not the sampled pixel.
 for(let m=0;m<8;m++){
   center[m]=9+m*19.4+6*sin(m*2.5+t*3.2);
   height[m]=.44+.19*sin(t*4.1+m*7.2)+.12*cos(t*6.73+m*.757);
   width[m]=12+5*sin(m+2*t);
 }
 const flicker=.026*sin(7*t);
 for(let j=0;j<170;j++){
 let v=(169-j)/169;
 let drift=12*sin(v*5-t*3)+4*cos(v*11-t*4.7);
 for(let i=0;i<155;i++){
 let b=(j*155+i)*4;
 let x=(i+drift*v)/27,y=j/42+t*4.15;
 let n=noise(x,y),r=noise(x*2+n,y*1.47),n2=noise(x*4+n*3,y*3.03);
 let z=i+(.36+v)*(30*n+13*r+11*n2+drift);
 let d=0;
 for(let m=0;m<8;m++){
   let rad=(z-center[m])/width[m];
   d=Math.max(d,height[m]-.42*rad*rad);
 }
 let flame=d*.79-v+.52*n+.25*r+.149*n2+flicker+.1;
 let g=cl(flame*1.48+.10),a=sm(-.087,.092,flame)*sm(0,.09,v)*sm(.96,.81,v);
 f.data[b]=255;f.data[b+1]=50+197*sm(.02,.77,g);f.data[b+2]=4+157*sm(.34,1,g);f.data[b+3]=a*232;
 }}
 return f}
}
export function smoke(){
 const offset=new Float64Array(3),spread=new Float64Array(3);
 const f=new ImageData(154,208);
 return function(t){
 for(let j=0;j<208;j++){
 let h=(207-j)/207,u=sm(0,.068,h)*sm(1,.45,h);
 let d=16*sin(7*h-t*1.67)+9*sin(t*.89+14*h)+16*sin(t*.69);
 // These steam currents are constant along each row.
 for(let k=-1;k<2;k++){
   offset[k+1]=12*sin(9*h-1.92*t+k*4)*(.24+h)+k*(11+6*cos(11*h-t+k));
   spread[k+1]=4+10*h+1.7*cos(9*h-t+k*3);
 }
 const falloff=sm(0,.49,h);
 for(let i=0;i<154;i++){
 let b=(j*154+i)*4,px=i-77;
 let n=noise(i/48,j/68+t*.98),n2=noise(i/16+n,j/21+t*2.45);
 let x=px+(29*n+10*n2+d)*falloff;
 let density=0;
 for(let k=0;k<3;k++){
   const r=(x+offset[k])/spread[k];density+=1/(1+r*r);
 }
 f.data[b]=243;f.data[b+1]=237;f.data[b+2]=227;
 f.data[b+3]=u*density*(60+43*n+21*n2);
 }}
 return f}
}
