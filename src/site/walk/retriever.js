import {cl,mix,sm,path} from './stage.js';
// Left / right orbit, neck axis, pitch, yaw and roll. All contact points
// are measured in the reference plates, in pixels before pad compensation.
const poses=[
 [210,214,263,225,256,205,.49,-.26,.18],
 [212,205,271,211,258,201,.414,-.21,.10],
 [218,181,276,187,257,184,.33,-.17,.074],
 [218,145,275,147,254,153,.215,-.106,.023],
 [220,119,278,122,252,131,.142,-.06,.051],
 [216,88,274,87,249,103,.016,-.02,-.026],
 [213,86,267,68,243,95,-.063,.032,-.29],
 [186,82,237,72,230,87,-.105,-.36,-.109],
 [184,71,235,65,226,81,-.174,-.477,-.103],
 [164,59,207,56,214,77,-.27,-.756,-.07],
 [172,42,211,43,220,72,-.416,-.98,.004],
 [169,28,206,34,217,72,-.556,-1.13,.065]
];
const noses=[[211,270],[223,262],[234,238],[237,197],[242,170],[245,132],[256,116],[195,121],[186,103],[146,87],[146,59],[130,37]];
const crown=[[251,152],[251,144],[250,119],[250,87],[247,60],[246,35],[241,27],[237,24],[236,24],[216,19],[215,14],[210,10]];
// Tips of the hanging ear, lower jaw, and outside of the far cheek.
const softTissue=[
 [325,275,222,293,189,212],[326,266,228,289,194,207],[320,251,240,269,200,182],
 [318,218,240,231,201,145],[316,197,244,201,201,118],[312,160,246,166,200,88],
 [308,139,256,152,196,85],[288,142,212,157,180,96],[282,146,204,145,171,92],
 [258,139,176,132,151,85],[250,137,166,110,142,73],[245,135,153,91,123,54]
];
poses.forEach((p,i)=>p.push(...noses[i],[7,5,0][i>>2],...crown[i],...softTissue[i]));
// The inquisitive tilt is a neck rotation, not a waypoint on the yaw arc.
// Turning through the tilted pose sent the nose briefly in the wrong direction.
const keys=poses.map((v,i)=>[i,...v]).filter(k=>k[0]!==6);
function pairAt(n){
 const a=n>=5&&n<7?5:Math.min(10,Math.floor(n));
 const b=a===5?7:a+1;
 return [a,b,sm(a,b,n)]
}
function anchorsAt(n){
 // Convolve the path, not the image. Banking and muzzle velocity remain
 // continuous on both sides of each sampled orientation.
 const spread=.41*sm(3.25,5.1,n)*sm(11,10.48,n);
 const a=path(keys,n-spread),b=path(keys,n),c=path(keys,n+spread);
 return b.map((v,i)=>.5*v+.25*(a[i]+c[i]))
}
function performanceAt(n,t){
 const p=anchorsAt(n),awake=sm(1.5,4.9,n);
 const {sin,cos,exp}=Math;
 // Chest expands for less time than it exhales. The paws never participate.
 const cycle=t*1.91+.15*sin(.94*t);
 const breath=sin(cycle)+.22*sin(cycle*2-.25);
 const gaze=(.54*sin(1.34*t+.32)+.24*sin(2.68*t+.9)+.15*cos(.57*t))*awake;
 let phase=(t+.27+.19*sin(t*.359)+.12*sin(t*.179))%12.91;
 const pulse=(s,len)=>sm(s,s+len*.41,phase)*(1-sm(s+len*.46,s+len,phase));
 const blink=(pulse(1.34,.173)+pulse(5.46,.212)+pulse(8.76,.162)+.66*pulse(9.08,.16))*awake;
 let tick=.66*pulse(2.66,.26)-.26*pulse(2.82,.31)+pulse(6.72,.27)-.29*pulse(6.95,.3)+.36*pulse(11.3,.24);
 const tilt=awake*(.023*sin(.95*t)-.012*cos(2.9*t+.2)+.081*pulse(3.1,1.94)-.062*pulse(9.37,2.07));
 const sniff=sin(t*13.3)*(.8*pulse(4.04,1.25)+.7*pulse(10.2,1.38));
 const pitchMotion=awake*(.024*sin(1.63*t)+.011*sin(3.45*t)+.023*sniff-.012*blink+.032*pulse(7.53,1.79));
 return {p,awake,breath,gaze,blink,tick,tilt,pitchMotion,sniff};
}
const meshVS=`#version 300 es
layout(location=0)in vec2 point;
uniform vec4 eyes,source,destination,target,muzzle,top,pendant,jowls,cheek,pair;
uniform vec3 drift;
uniform vec3 spin,life;
uniform vec2 uvOrigin;
uniform sampler2D outline;
out vec2 uv;out float side;out float anchor;
out vec2 coatUV;
mat3 yaw(float a){float s=sin(a),c=cos(a);return mat3(c,0,-s,0,1,0,s,0,c);}
mat3 pitch(float a){float s=sin(a),c=cos(a);return mat3(1,0,0,0,c,-s,0,s,c);}
mat3 roll(float a){float s=sin(a),c=cos(a);return mat3(c,s,0,-s,c,0,0,0,1);}
float surface(vec2 u){
 vec2 r=(u-source.xy)/vec2(116.,127.);
 vec2 d=(u-muzzle.xy)/vec2(39.,44.);
 return sqrt(max(0.,1.-.58*dot(r,r)))*65.+exp(-dot(d,d))*35.;
}
vec2 pointOnSkull(mat3 bone,vec2 at){
 return destination.xy+(bone*vec3(at-source.xy,surface(at))).xy;
}
float contour(float index,float x){
 return textureLod(outline,vec2(clamp(x/384.,0.,1.),(index+.5)/12.),0.).r*255.;
}
float fall(vec2 v,float r){return 1./(r+dot(v,v));}
void main(){
 vec2 p=point,rel=point-source.xy;
 float awake=life.z,rad=length(rel/vec2(112.,116.));
 float head=(1.-smoothstep(.75,1.27,rad))*smoothstep(91.,143.,p.x);
 float face=1.-smoothstep(31.,80.,length(p-muzzle.xy));
 float paws=1.-smoothstep(210.,267.,p.y);
 head=max(head*paws,face);
 float body=1.-smoothstep(167.,251.,p.y);
 float chest=body*smoothstep(86.,213.,p.x);
 float ear=1.-smoothstep(9.,61.,length(p-pendant.xy));
 float farEar=smoothstep(42.,72.,-rel.x)*smoothstep(-12.,39.,rel.y)*head;
 head=max(head,.92*ear);
 // Rotate a convex cranium with a projecting muzzle; fit the physical pivots
 // for eyes, cheeks, chin and ears, leaving the paws on their contact plane.
 mat3 bone=roll(spin.z)*yaw(spin.y)*pitch(spin.x);
 vec2 u=pointOnSkull(bone,point);
 vec3 a=vec3(fall(p-eyes.xy,11.),fall(p-eyes.zw,11.),fall(p-muzzle.xy,23.));
 vec4 b=vec4(fall(p-top.xy,78.),fall(p-pendant.xy,89.),fall(p-jowls.xy,58.),fall(p-cheek.xy,31.));
 float total=dot(a,vec3(1.))+dot(b,vec4(1.));
 vec2 correction=(target.xy-pointOnSkull(bone,eyes.xy))*a.x+
 (target.zw-pointOnSkull(bone,eyes.zw))*a.y+
 (muzzle.zw-pointOnSkull(bone,muzzle.xy))*a.z+
 (top.zw-pointOnSkull(bone,top.xy))*b.x+
 (pendant.zw-pointOnSkull(bone,pendant.xy))*b.y+
 (jowls.zw-pointOnSkull(bone,jowls.xy))*b.z+
 (cheek.zw-pointOnSkull(bone,cheek.xy))*b.w;
 u+=correction/total;
 // The nasal plane remains rigid across the turn and moves before the throat.
 float nose=1.-smoothstep(12.,35.,length(p-muzzle.xy));
 u=mix(u,muzzle.zw+(bone*vec3(p-muzzle.xy,0.)).xy,nose);
 mat3 motion=roll(drift.z)*yaw(drift.y)*pitch(drift.x);
 vec2 delta=(motion*vec3(u-destination.xy,surface(point))).xy-(u-destination.xy);
 vec2 d=u-point;
 // Pin the back and front feet to a common coat surface. The neck and
 // shoulders keep their full range, including the underslung jaw.
 vec2 rest=vec2(point.x,point.y+pair.w-5.);
 float back=(1.-smoothstep(103.,169.,point.x))*(1.-head);
 float toes=smoothstep(204.,257.,rest.y)*awake*(1.-face);
 anchor=max(back,toes);
 coatUV=(rest+vec2(384.,341.))/vec2(1536.,1024.);
 p.x+=head*d.x+.11*chest*(1.-head)*(destination.x-source.x);
 p.y+=head*d.y+.14*chest*(1.-head)*(destination.y-source.y);
 // Match both shoulders at the outside silhouette. The head may rise while
 // the back remains motionless. Align the toes between different atlas rows.
 float outside=contour(pair.x,point.x);
 float rim=(1.-smoothstep(3.,43.,point.y-outside))*smoothstep(102.,164.,point.x)*(1.-smoothstep(318.,355.,point.x));
 float targetY=mix(contour(pair.y,p.x),contour(pair.y+(pair.y==5.?2.:1.),p.x),pair.z);
 float lift=point.y-outside+targetY;
 p.y+=clamp(lift-p.y,-30.,30.)*rim*(1.-face);
 // Hold the line of the shoulder level behind the approaching muzzle.
 float toBack=smoothstep(12.,33.,muzzle.z-p.x)*smoothstep(47.,78.,p.y)*(1.-smoothstep(5.,30.,point.y-outside));
 float flankRim=contour(5.,p.x)+5.-source.w;
 p.y+=clamp(flankRim+point.y-outside-p.y,-17.,21.)*toBack*(1.-anchor);
 p.y+=(pair.w-source.w)*(1.-head);
 p+=delta*head;
 p=mix(p,vec2(rest.x,rest.y+5.-source.w),anchor);
 // Lids close from the top. The two ears follow the skull with a small delay.
 vec2 eye=length(point-eyes.xy)<length(point-eyes.zw)?eyes.xy:eyes.zw;
 vec2 v=point-eye;
 float lid=(1.-smoothstep(3.,11.,abs(v.x)))*(1.-smoothstep(4.,16.,abs(v.y)));
 p.y-=source.z*lid*(v.y-1.25)*.91;
 p.x+=.54*chest*life.x+.65*ear*life.y;
 p.y+=-life.x*(body*1.24+chest*.85)+life.y*(ear*5.65+farEar*2.43);
 p.y-=body*awake*.61;
 p.y+=life.y*1.24*(1.-smoothstep(5.,54.,length(point-vec2(125.,234.))));
 side=(p.x-245.)/155.;
 gl_Position=vec4((p.x-192.)/216.,(161.-p.y-source.w)/177.,.45-.009*surface(point),1.);
 uv=(point+uvOrigin)/vec2(1536.,1024.);
}`;
const meshFS=`#version 300 es
precision highp float;
in vec2 uv;in float side;in float anchor;
in vec2 coatUV;
uniform sampler2D atlas;
uniform float light,weight;
uniform vec4 eyes,source,muzzle;
uniform vec2 uvOrigin;
uniform vec3 life;
out vec4 col;
void main(){
 vec2 texel=1./vec2(1536.,1024.);
 vec2 p=uv/texel-uvOrigin;
 vec2 d=length(p-eyes.xy)<length(p-eyes.zw)?p-eyes.xy:p-eyes.zw;
 float cornea=(1.-smoothstep(3.3,6.35,length(d)))*life.z;
 vec4 fur=mix(texture(atlas,uv),texture(atlas,coatUV),anchor);
 if(fur.a<.005)discard;
 vec2 x=vec2(texel.x,0.),y=vec2(0.,texel.y);
 vec4 avg=(texture(atlas,uv+x)+texture(atlas,uv-x)+texture(atlas,uv+y)+texture(atlas,uv-y))*.25;
 fur.rgb+=clamp(fur.rgb-avg.rgb,vec3(-.079),vec3(.079))*.61*smoothstep(.73,.98,avg.a)*(1.-anchor);
 float shade=1.-.147*smoothstep(235.,300.,p.y);
 fur.rgb*=vec3(.893,.863,.835)*shade;
 // Warm bounce follows the moving flame. Small specular highlights remain
 // in physical locations on the open corneas and the damp tip of the nose.
 fur.rgb+=vec3(.21,.087,.02)*smoothstep(.14,.87,side)*light*fur.rgb;
 vec2 glint=d-vec2(1.95,-1.86);
 float catchlight=exp(-dot(glint,glint)*.83);
 float deep=exp(-dot(d+vec2(1.15,1.05),d+vec2(1.15,1.05))*.13);
 fur.rgb*=1.-.118*cornea*deep;
 fur.rgb+=vec3(1.,.875,.685)*catchlight*cornea*(.4+light*.35)*(1.-source.z);
 vec2 wet=(p-muzzle.xy+vec2(-3.,7.))/vec2(8.,3.);
 fur.rgb+=vec3(.09,.071,.052)*light*exp(-dot(wet,wet));
 col=weight*vec4(fur.rgb*fur.a,fur.a);
}`;
// Per-pose upper silhouette, stored as heights of the coat above the rug.
function profiles(image){
 const q=document.createElement('canvas');q.width=1536;q.height=1024;
 const g=q.getContext('2d',{willReadFrequently:true});g.drawImage(image,0,0);
 const pixels=g.getImageData(0,0,1536,1024).data,heights=new Uint8Array(384*12);
 for(let r=0;r<12;r++)for(let x=0;x<384;x++){
  let idx=4*(384*(r%4)+x+341*(r>>2)*1536)+3,y=0;
  while(y<255&&pixels[idx+6144*y]<118)y++;
  heights[384*r+x]=y
 }
 return heights
}
function makeRig(image){
 const canvas=document.createElement('canvas');canvas.width=540;canvas.height=442;
 const gl=canvas.getContext('webgl2',{alpha:true,antialias:false,depth:true,premultipliedAlpha:true,powerPreference:'low-power'});
 if(!gl)return null;
 let prog=gl.createProgram();
 for(let [kind,code] of [[gl.VERTEX_SHADER,meshVS],[gl.FRAGMENT_SHADER,meshFS]]){
 let sh=gl.createShader(kind);gl.shaderSource(sh,code);gl.compileShader(sh);
 if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));gl.attachShader(prog,sh)
 }
 gl.linkProgram(prog);if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(prog));
 gl.useProgram(prog);const loc=n=>gl.getUniformLocation(prog,n);
 let vertices=[],indices=[],w=110,h=96;
 for(let j=0;j<=h;j++)for(let i=0;i<=w;i++){
 const k=j*(w+1)+i;vertices.push(1+i*(382/w),2+j*(335/h));
 if(i<w&&j<h)indices.push(k,k+1,k+w+1,k+w+1,k+1,k+w+2)
 }
 let v=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,v);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),gl.STATIC_DRAW);
 gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
 let el=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,el);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(indices),gl.STATIC_DRAW);
 const tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
 const params=['eyes','source','destination','spin','life','uvOrigin','light','weight','target','muzzle','drift','top','pendant','jowls','cheek','pair'].map(loc);
 gl.activeTexture(gl.TEXTURE1);
 let edge=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,edge);
 gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,384,12,0,gl.RED,gl.UNSIGNED_BYTE,profiles(image));
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
 gl.uniform1i(loc('outline'),1);gl.activeTexture(gl.TEXTURE0);
 gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);
 gl.clearColor(0,0,0,0);
 const {sin,cos,pow,exp}=Math;
 return function(q,num,t,energy){
 if(gl.isContextLost())return false;
 const {p,awake,breath,gaze,blink,tick,tilt,pitchMotion}=performanceAt(num,t);
 const [lo,hi,weight]=pairAt(num);
 gl.clear(gl.COLOR_BUFFER_BIT);
 gl.uniform3f(params[4],breath,tick+energy,awake);
 gl.uniform1f(params[6],.71+.22*sin(5.33*t)+.09*sin(13.1*t));
 gl.uniform4f(params[8],p[0],p[1],p[2],p[3]);
 gl.uniform3f(params[10],pitchMotion,gaze*.071,tilt);
 for(let j=0;j<2;j++){
  let w=j?weight:1-weight;
  if(w<=0)continue;
  let i=j?hi:lo,a=poses[i];
  gl.uniform4f(params[0],a[0],a[1],a[2],a[3]);
  gl.uniform4f(params[1],a[4],a[5],blink,p[11]);
  gl.uniform4f(params[2],p[4],p[5],0,0);
  gl.uniform3f(params[3],(p[6]-a[6])*.91,(p[7]-a[7])*.94,p[8]-a[8]);
  gl.uniform2f(params[5],(i%4)*384,(i>>2)*341);
  gl.uniform1f(params[7],w);
  gl.uniform4f(params[9],a[9],a[10],p[9],p[10]);
  gl.uniform4f(params[11],a[12],a[13],p[12],p[13]);
  for(let l=0;l<3;l++){let k=14+l*2;gl.uniform4f(params[12+l],a[k],a[k+1],p[k],p[k+1])}
  gl.uniform4f(params[15],i,lo,weight,a[11]);
  if(w<.9999){
   gl.enable(gl.DEPTH_TEST);gl.clear(gl.DEPTH_BUFFER_BIT);gl.depthFunc(gl.LESS);
   gl.colorMask(false,false,false,false);
   gl.drawElements(gl.TRIANGLES,indices.length,gl.UNSIGNED_SHORT,0);
   gl.colorMask(true,true,true,true);gl.depthFunc(gl.EQUAL)
  }
  gl.drawElements(gl.TRIANGLES,indices.length,gl.UNSIGNED_SHORT,0);
  gl.disable(gl.DEPTH_TEST);
 }
 q.drawImage(canvas,-216,-320,432,354);return true
 }
}
// The low-power renderer uses the same pose clock, skull anchors and neck pivot.
function softRig(image){
 const sheet=document.createElement('canvas');sheet.width=1536;sheet.height=1024;
 let ctx=sheet.getContext('2d',{willReadFrequently:true});
 ctx.drawImage(image,0,0);
 const data=ctx.getImageData(0,0,1536,1024).data;
 const w=416,h=352,c=document.createElement('canvas');
 c.width=w;c.height=h;
 const dst=c.getContext('2d'),output=dst.createImageData(w,h),out=output.data;
 const stride=8,cols=1+w/stride,rows=1+h/stride,uv=new Float32Array(cols*rows*4);
 const tmp=new Float32Array(8);
 const hair=profiles(image);
 function crownAt(i,u){let a=cl(u,0,382),x=Math.floor(a),k=i*384+x;return mix(hair[k],hair[k+1],a-x)}
 function sample(x,y,off,result){
  if(x<1||x>=382||y<1||y>=339){tmp.fill(0,result,result+4);return}
  const left=x|0,top=y|0,base=off+((top*1536+left)<<2);
  let a=x-left,b=y-top,m=(1-a)*(1-b),n=a*(1-b),k=(1-a)*b,l=a*b;
  for(let j=0;j<4;j++){
   let i=base+j;
   tmp[result+j]=m*data[i]+n*data[i+4]+k*data[i+6144]+l*data[i+6148]
  }
 }
 function offset(i){return ((i%4)*384+(i>>2)*341*1536)*4}
 return (q,num,t,ear)=>{
  let [i,j,wt]=pairAt(num);
  const a=poses[i],b=poses[j],{p,awake,breath,gaze,blink,tick,tilt,pitchMotion}=performanceAt(num,t);
  // Inverse skinning for a low power canvas. Evaluate the bones on a lattice
  // then sample the two registered surfaces with subpixel precision.
  const f0=offset(i),f1=offset(j);
  let anchors=[0,2,9,12,14,16,18];
  for(let r=0;r<rows;r++)for(let s=0;s<cols;s++){
    const x=s*stride-16,y=r*stride-15-p[11],dx=x-p[4],dy=y-p[5];
    const dd=(x-p[9])**2+(y-p[10])**2,face=1-sm(27,50,Math.sqrt(dd));
    const lens=Math.sqrt(dx*dx+dy*dy);
    let head=Math.max(face,(1-sm(79,138,lens))*sm(88,148,x)*(1-sm(210,271,y)));
    let chest=(1-sm(187,267,y))*sm(84,221,x);
    let z=62*Math.sqrt(Math.max(0,1-.59*(lens/120)**2))+33*Math.exp(-dd/1780);
    let u=x-head*(gaze*.071*z-tilt*dy)-breath*(.34*chest);
    let v=y-head*(tilt*dx-pitchMotion*z)+breath*(1-sm(177,274,y))*(1.16+.61*chest);
    v-=4.6*head*sm(46,85,Math.abs(dx))*sm(-23,38,dy)*(.69*tick+ear);
    for(let k of [0,2]){
     let ex=x-p[k],ey=y-p[k+1];
     v+=blink*ey*1.2*(1-sm(3,13,Math.abs(ex)))*(1-sm(2,14,Math.abs(ey)))
    }
    const rim=mix(crownAt(i,u),crownAt(j,u),wt);
    let protect=(1-sm(2,42,v-rim))*sm(110,157,u)*(1-sm(317,359,u))*(1-face);
    let ix=((r*cols+s)<<2);
    for(let h=0;h<2;h++){
     const A=h?b:a;
     let ddx=0,ddy=0,sum=0;
     for(let k=0;k<anchors.length;k++){
      let n=anchors[k],ex=u-p[n],ey=v-p[n+1],m=1/(65+ex*ex+ey*ey);
      if(k===3&&y>p[1])m=0;
      ddx+=m*(A[n]-p[n]);ddy+=m*(A[n+1]-p[n+1]);sum+=m;
     }
     let sx=u+head*(ddx/sum)+(1-head)*chest*(A[4]-p[4])*.12;
     let sy=v+head*(ddy/sum)+(1-head)*(chest*(A[5]-p[5])*.15+p[11]-A[11]);
     const lock=Math.max((1-sm(103,169,x))*(1-head),sm(204,257,y+p[11]-5)*awake*(1-face));
     uv[ix++]=mix(sx,u,lock);uv[ix++]=mix(mix(sy,crownAt(h?j:i,sx)+v-rim,protect),v+p[11]-A[11],lock)
    }
  }
  for(let y=0;y<h;y++){
   let src=(y>>3)*cols*4,ry=(y&7)*.125;
   for(let x=0;x<w;x+=8,src+=4){
    let k=src,l=src+cols*4;
    let u=mix(uv[k],uv[l],ry),v=mix(uv[k+1],uv[l+1],ry),
        m=mix(uv[k+2],uv[l+2],ry),n=mix(uv[k+3],uv[l+3],ry),
        du=(mix(uv[k+4],uv[l+4],ry)-u)*.125,dv=(mix(uv[k+5],uv[l+5],ry)-v)*.125,
        dm=(mix(uv[k+6],uv[l+6],ry)-m)*.125,dn=(mix(uv[k+7],uv[l+7],ry)-n)*.125;
    for(let step=0;step<8;step++,u+=du,v+=dv,m+=dm,n+=dn){
     let pos=(y*w+x+step)*4;
     sample(u,v,f0,0);
     if(wt>0)sample(m,n,f1,4);
     let aa=tmp[3]*(1-wt),bb=tmp[7]*wt,s=aa+bb;
     out[pos+3]=s;if(s<.5)continue;
     out[pos]=.905*(aa*tmp[0]+bb*tmp[4])/s;
     out[pos+1]=.85*(aa*tmp[1]+bb*tmp[5])/s;
     out[pos+2]=.81*(aa*tmp[2]+bb*tmp[6])/s;
    }
   }
  }
  dst.putImageData(output,0,0);q.drawImage(c,-208,-320)
 }
}
// Gaze follows the guest, with a short moment of eye contact at the threshold.
const gazeTrack=[[.17,5],[.255,5.02],[.297,5.13],[.342,6.18],[.382,7.16],[.411,8.04],[.446,9.1],[.467,10.04],[.499,10.94],[.54,11]];
const liftCurve=[[0,0],[.12,.32],[.26,1],[.36,1.24],[.608,2.95],[.878,4.74],[1.02,5.1],[1.26,5.04]];
export function follower(){
 let awake=false,prev=0,pose=0,velocity=0,elapsed=0,rest=0,ear=0,omega=0,quiet=0,lastT=0,pursuit=0,away=0;
 return function(t,clock,portrait){
  const dt=cl(clock-prev,0,.1);prev=clock;
  if(!dt)return [pose,ear];
  // Scroll is a bearing, never a playhead. Compute velocities in seconds,
  // including during reversal or while the guest is standing still.
  const v=cl((t-lastT)/dt,-.36,.36);
  const count=Math.ceil(dt*120),h=dt/count;
  for(let j=1;j<=count;j++){
    const x=mix(lastT,t,j/count);
    pursuit=mix(pursuit,v,1-Math.exp(-h*10));
    quiet=Math.abs(pursuit)<.011?quiet+h:0;
    away=x<.104+.012*portrait?away+h:0;
    if(!awake&&x>.168+.015*portrait){awake=true;elapsed=0;rest=pose}
    if(awake&&away>.68){awake=false;elapsed=0;rest=pose}
    elapsed+=h*(1+(awake?.69:0)*sm(.045,.312,pursuit));
    const a=elapsed;
    const focus=path(gazeTrack,x+.033*pursuit)[0];
    // A quiet visitor gets a second look. The dog glances aside and back
    // at unhurried intervals; a new wheel event never resets that motion.
    const s=a+.26*Math.sin(.57*a);
    const phase=s%14.5;
    const glance=(u,d)=>sm(u,u+.34*d,phase)*(1-sm(u+.52*d,u+d,phase));
    const curiosity=.85*glance(2.12,2.31)-.72*glance(5.85,2.42)+.47*glance(10.13,2.89);
    const intent=sm(.26,1.24,quiet);
    const wander=.105*Math.sin(1.94*a)+.084*Math.sin(3.03*a+.8)+curiosity*(1-2*sm(8.05,9.17,focus));
    const look=cl(focus+intent*wander,4.73,10.96);
    const lift=path(liftCurve,a)[0];
    let target=awake?mix(lift,look,sm(.67,1.26,a)):rest*(1-sm(.08,1.62,a));
    if(awake&&rest>.19)target=mix(rest,look,sm(.015,cl(Math.abs(look-rest)*.18,.41,1.33),a));
    // Critically damped neck. Substeps bound both angular acceleration
    // and travel through the long three-quarter turn at a low frame rate.
    const rate=awake?mix(22,13.6,sm(.74,1.42,a)):12.3;
    const speed=awake?8.15+2.87*sm(.08,.29,pursuit):6.2;
    const force=rate*rate*(target-pose)-2*rate*velocity;
    velocity=cl(velocity+cl(force,-65,65)*h,-speed,speed);
    pose=cl(pose+h*velocity,0,11);
    if((pose===0&&velocity<0)||(pose===11&&velocity>0))velocity=0;
    const sound=awake?-.82*sm(0,.105,a)*(1-sm(.105,.262,a)):0;
    const desired=cl(velocity*.081+sound,-.77,.82);
    omega+=(205*(desired-ear)-18*omega)*h;ear+=omega*h
  }
  lastT=t;return [pose,ear]
 }
}
export function actor(image){
 let rig;try{rig=makeRig(image)}catch(err){console.warn(err.message)}
 // Exercise both blended poses while the architectural sketch is on
 // screen. This compiles the depth pass before the dog raises its head.
 if(rig)rig(document.createElement('canvas').getContext('2d'),.5,0,0);
 const follow=follower();let simple;
 return (q,t,clock,portrait)=>{
 const [pose,ear]=follow(t,clock,portrait);
 if(rig&&rig(q,pose,clock,ear))return;
 if(!simple)simple=softRig(image);
 simple(q,pose,clock,ear)
 }
}