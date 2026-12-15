// Both cameras use the same geometry and depth buffer, including in browsers without WebGL.
function readTexture(photo,divisor=1) {
  const width=Math.ceil(photo.naturalWidth/divisor),height=Math.ceil(photo.naturalHeight/divisor);
  const c=document.createElement('canvas');
  c.width=width;c.height=height;
  const ctx=c.getContext('2d');
  ctx.imageSmoothingQuality='high';
  ctx.drawImage(photo,0,0,width,height);
  return {width,height,pixels:ctx.getImageData(0,0,width,height).data};
}
function makeRenderer(canvas,model) {
  const ctx=canvas.getContext('2d',{alpha:true});
  const min=[Infinity,Infinity,Infinity], max=[-Infinity,-Infinity,-Infinity];
  const meshes=model.meshes.map(([material,flags,points,indices,finish])=>{
    for(let i=0;i<points.length;i++){
      const n=i%3;
      min[n]=Math.min(min[n],points[i]);max[n]=Math.max(max[n],points[i]);
    }
    return {material,flags,points,indices,finish,projected:new Float32Array(points.length)};
  });
  const center=min.map((v,i)=>(v+max[i])/2);
  const W=max[0]-min[0],D=max[1]-min[1],H=max[2]-min[2];
  const diameter=Math.max(1,Math.hypot(W,D,H));
  const palette={wall:[225,188,144],wood:[188,138,88],roof:[73,82,89],glass:[96,134,148],
    frame:[52,57,58],door:[132,82,48],floor:[236,213,183],inside:[246,231,211],
    deck:[204,152,99],stone:[139,138,131]};
  const basis=(a,b)=>{
    const x=Math.sin(a),y=Math.cos(a),s=Math.sin(b),c=Math.cos(b);
    return [y,-x,0,x*s,y*s,-c,x*c,y*c,s];
  };
  let sun=basis(.51,.46);
  const visible=(mesh,mode)=>!(mode===1 && (mesh.flags&1) || mode===2 && (mesh.flags&2));
  const shadowSize=1536,lightScale=(shadowSize-8)/diameter;
  const shadows=new Float32Array(shadowSize**2);
  const faces=[];
  for(const mesh of meshes) {
    const {points:p,indices:idx,material}=mesh;
    for(let i=0;i<p.length;i++) p[i]-=center[i%3];
    // In-plane extents follow the actual panel cuts even on angled walls.
    let panel=null;
    if(mesh.finish==='osb'){
      let longest=0,ux=1,uy=0;
      for(let j=3;j<p.length/2;j+=3){
        const x=p[j]-p[j-3],y=p[j+1]-p[j-2],size=Math.hypot(x,y);
        if(size>longest){longest=size;ux=x/size;uy=y/size}
      }
      let lo=Infinity,hi=-Infinity,low=Infinity,high=-Infinity;
      for(let j=0;j<p.length;j+=3){
        const q=p[j]*ux+p[j+1]*uy;
        lo=Math.min(lo,q);hi=Math.max(hi,q);
        low=Math.min(low,p[j+2]);high=Math.max(high,p[j+2]);
      }
      panel={ux,uy,lo,hi,low,high};
    }
    mesh.offset=faces.length;
    for(let j=0;j<idx.length;j+=3) {
      const a=idx[j]*3,b=idx[j+1]*3,c=idx[j+2]*3;
      const u=p[b]-p[a],v=p[b+1]-p[a+1],w=p[b+2]-p[a+2];
      const e=p[c]-p[a],f=p[c+1]-p[a+1],g=p[c+2]-p[a+2];
      const x=v*g-w*f,y=w*e-u*g,z=u*f-v*e,mag=Math.hypot(x,y,z)||1;
      faces.push({panel,top:mesh.flags&1,finish:mesh.finish,nx:x/mag,ny:y/mag,nz:z/mag,material,rgb:palette[material]});
    }
  }

  // Barycentric scan conversion writes only depth and a face id; shade the visible pixels once.
  function raster(basis,scale,width,height,depth,ids,mode,cy,invCamera=0,cx=width/2) {
    depth.fill(-Infinity);
    const [a,b,,c,d,e,f,g,h]=basis;
    for(const mesh of meshes) {
      if(!visible(mesh,mode))continue;
      const {points,indices,projected:q}=mesh;
      for(let i=0;i<points.length;i+=3) {
        const x=points[i],y=points[i+1],z=points[i+2];
        // z/(1-z/d) is linear in screen space. Invert after the visibility test.
        const dist=f*x+g*y+h*z, k=1/(1-dist*invCamera);
        q[i]=cx+scale*k*(a*x+b*y);
        q[i+1]=cy+scale*k*(c*x+d*y+e*z);
        q[i+2]=dist*k;
      }
      for(let j=0;j<indices.length;j+=3) {
        const A=3*indices[j],B=3*indices[j+1],C=3*indices[j+2];
        const ax=q[A],ay=q[A+1],az=q[A+2],bx=q[B],by=q[B+1],cx=q[C],cy2=q[C+1];
        const ux=bx-ax,uy=by-ay,vx=cx-ax,vy=cy2-ay;
        const det=ux*vy-uy*vx;
        if(Math.abs(det)<.001) continue;
        const x0=Math.max(0,Math.ceil(Math.min(ax,bx,cx))), x1=Math.min(width-1,Math.floor(Math.max(ax,bx,cx)));
        const y0=Math.max(0,Math.ceil(Math.min(ay,by,cy2))), y1=Math.min(height-1,Math.floor(Math.max(ay,by,cy2)));
        const du=vy/det,dv=-uy/det,uz=q[B+2]-az,vz=q[C+2]-az;
        for(let y=y0;y<=y1;y++) {
          let u=(x0-ax)*du-(y-ay)*vx/det,v=(x0-ax)*dv+(y-ay)*ux/det;
          for(let x=x0,i=y*width+x;x<=x1;x++,i++,u+=du,v+=dv) {
            if(u<-.00001||v<-.00001||u+v>1.00001) continue;
            const z=az+u*uz+v*vz;
            if(z>depth[i]+.1) {
              depth[i]=z;
              if(ids) ids[i]=mesh.offset+j/3;
            }
          }
        }
      }
    }
  }
  let shadowMode=-1,depth,ids,img;
  function lightAt(x,y,z,soft) {
    const u=Math.round(shadowSize/2+lightScale*(sun[0]*x+sun[1]*y));
    const v=Math.round(shadowSize/2+lightScale*(sun[3]*x+sun[4]*y+sun[5]*z));
    if(u<3||v<3||u>=shadowSize-3||v>=shadowSize-3)return 1;
    const i=u+v*shadowSize,t=sun[6]*x+sun[7]*y+sun[8]*z+34;
    if(!soft) return shadows[i]>t?0:1;
    let lit=0;
    for(let k=-1;k<=1;k++) {
      const row=i+k*shadowSize;
      lit+=(shadows[row-1]<=t)+(shadows[row]<=t)+(shadows[row+1]<=t);
    }
    return lit/9;
  }
  const fract=x=>x-Math.floor(x);
  // Integrate a narrow groove over a pixel footprint, so sub-pixel cladding
  // joints and folds do not flicker as the angle of view changes.
  function band(u,halfWidth,footprint) {
    return Math.max(0,Math.min(1,(halfWidth+footprint*.5-Math.abs(u))/footprint,2*halfWidth/footprint));
  }
  return function draw(yaw,pitch,zoom,mode,moving,landscape,finish,day,overhead) {
    const box=canvas.getBoundingClientRect();
    if(!box.width||!box.height)return;
    const ratio=Math.min(moving?1:2,Math.sqrt((moving?225000:2650000)/(box.width*box.height)));
    const width=Math.round(box.width*ratio),height=Math.round(box.height*ratio);
    if(!img||width!==canvas.width||height!==canvas.height) {
      canvas.width=width;canvas.height=height;
      depth=new Float32Array(width*height);ids=new Uint32Array(width*height);
      img=ctx.createImageData(width,height);
    }
    const shadowKey=mode*2+Number(day);
    if(shadowKey!==shadowMode){
      sun=day?basis(1.32,.97):basis(.51,.42);
      raster(sun,lightScale,shadowSize,shadowSize,shadows,null,mode,shadowSize/2);
      shadowMode=shadowKey;
    }
    const b=basis(yaw,pitch);
    const fitWidth=Math.hypot(W,D);
    const invCamera=overhead ? 0 : 1/(diameter*(landscape ? 1.08 : 1.55));
    let scale=zoom*Math.min(width*.96/fitWidth,height*.72/(fitWidth*Math.sin(pitch)+H*Math.cos(pitch)));
    let cx=width/2,cy=height*.478+(mode===1?-H*.14*scale*Math.cos(pitch):0);
    {
      // Perspective foreshortening displaces the silhouette. Keep the entire
      // building in the default frame, including terraces, during a full orbit.
      let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
      for(const mesh of meshes) {
        if(!visible(mesh,mode))continue;
        const p=mesh.points;
        for(let j=0;j<p.length;j+=3) {
          const f=1/(1-invCamera*(b[6]*p[j]+b[7]*p[j+1]+b[8]*p[j+2]));
          const x=f*(b[0]*p[j]+b[1]*p[j+1]);
          const y=f*(b[3]*p[j]+b[4]*p[j+1]+b[5]*p[j+2]);
          left=Math.min(left,x);right=Math.max(right,x);
          top=Math.min(top,y);bottom=Math.max(bottom,y);
        }
      }
      if(right>left&&bottom>top) {
        const usableHeight=Math.max(height*.37,Math.min(height*.70,height-175*ratio));
        scale=zoom*Math.min(width*.91/(right-left),usableHeight/(bottom-top),width*1.12/fitWidth);
        cx-=scale*(left+right)/2;
        cy=height*.5-20*ratio-scale*(top+bottom)/2;
      }
    }
    raster(b,scale,width,height,depth,ids,mode,cy,invCamera,cx);
    const pixels=img.data;
    const floorZ=-H/2-14;
    const [xx,xy,,yx,yy,yz,zx,zy,zz]=b;
    const tw=landscape?.width||0,th=landscape?.height||0,tex=landscape?.pixels;
    const groundLine=cy+scale*(.56*H-.41*fitWidth*zz);
    const horizon=landscape ? cy+zz*scale/(yz*invCamera) : 0;
    const horizonBlend=Math.max(0,Math.min(1,(pitch-.075)*2));
    const edge=Math.max(-height*.5,Math.min(.61*height,groundLine*(1-horizonBlend)+(horizon+height*.09)*horizonBlend));
    const backScale=Math.min(.94*tw/width,.60*th/Math.max(1,edge));
    const maxShift=(tw-width*backScale)/2;
    const shift=.92*maxShift*Math.sin(yaw-.97);
    const groundScale=.34*th/Math.max(1,height-edge);
    const grassMix=Math.max(0,Math.min(.8,(pitch-.14)*2.8));
    const texX=new Int32Array(width);
    for(let x=0;x<width;x++)texX[x]=Math.floor(tw*.5+shift+(x-width*.5)*backScale);
    for(let y=0,i=0;y<height;y++) {
      const py=(y-cy)/scale;
      const texY=Math.floor(Math.max(0,Math.min(th-1,th*.635+(y-edge)*(y<edge?backScale:groundScale))));
      const row=tw*texY;
      const rayZ=zz-yz*py*invCamera;
      for(let x=0;x<width;x++,i++) {
        const idx=i*4,px=(x-cx)/scale;
        let dist=depth[i];
        if(dist===-Infinity) {
          dist=(floorZ-yz*py)/rayZ;
          const k=1-invCamera*dist;
          const X=(xx*px+yx*py)*k+zx*dist,Y=(xy*px+yy*py)*k+zy*dist;
          const dx=Math.max(0,Math.abs(X)-W*.42),dy=Math.max(0,Math.abs(Y)-D*.42);
          const groundShadow=dx>diameter*.6||dy>diameter*.6 ? 0 : 1-lightAt(X,Y,floorZ,!moving);
          const shade=groundShadow*.13+.21/(1+(dx*dx+dy*dy)/(.0023*diameter*diameter));
          if(landscape) {
            const t=(row+texX[x])*4;
            const contact=rayZ>0&&k>0 ? Math.min(.8,shade*3.26) : 0;
            const falloff=1-.14*((x/width-.5)**2+(.5-y/height)**2);
            const shadeFactor=falloff*(1-contact)*(day?1.03:.93);
            pixels[idx]=tex[t]*shadeFactor*.95+5;
            pixels[idx+1]=tex[t+1]*shadeFactor*.9+5;
            pixels[idx+2]=tex[t+2]*shadeFactor*.94+9;
            if(grassMix>0) {
              const u=Math.abs(fract(X*.000038)*2-1),v=Math.abs(fract(Y*.00022)*2-1);
              const j=4*((Math.floor(th*(.8+.19*v))*tw)+Math.floor(u*(tw-1)));
              const blend=grassMix*shadeFactor;
              for(let channel=0;channel<3;channel++)pixels[idx+channel]=pixels[idx+channel]*(1-grassMix)+tex[j+channel]*blend;
            }
            pixels[idx+3]=255;
            continue;
          }
          pixels[idx]=62;pixels[idx+1]=48;pixels[idx+2]=36;pixels[idx+3]=255*shade;
          continue;
        }
        const k=1/(1+dist*invCamera);
        dist*=k;
        const X=(xx*px+yx*py)*k+zx*dist,Y=(xy*px+yy*py)*k+zy*dist,Z=yz*py*k+zz*dist;
        const face=faces[ids[i]],{material:mat,nx,ny,nz,rgb}=face;
        const side=nx*(zx-X*invCamera)+ny*(zy-Y*invCamera)+nz*(zz-Z*invCamera)>0?1:-1;
        const direct=Math.max(0,(nx*sun[6]+ny*sun[7]+nz*sun[8])*side);
        const light=direct?lightAt(X,Y,Z,!moving):0;
        let lum=.765+.11*nz*side+.38*direct*light;
        const along=Math.abs(nx)>Math.abs(ny)?Y:X;
        const cladding=mat==='wall'||face.finish==='mineral'||face.finish==='wind';
        const facade=mode===0&&cladding ? (finish==='project'?face.finish:finish) : null;
        if(landscape||facade) {
          // The reflection samples the same trees as the background, using the
          // reflected viewing ray rather than a decal attached to the window.
          const up=nz*side, vertical=Math.abs(nz)<.13;
          const incidence=Math.abs(nx*(zx-X*invCamera)+ny*(zy-Y*invCamera)+nz*(zz-Z*invCamera));
          const occlusion=Math.min(1,Math.max(0,(Z-floorZ)/1150));
          let r,g,b;
          const directSun=direct*light;
          let level=((day ? .67 : .56)+.16*up+.72*directSun)*(.68+.32*occlusion);
          // Fixed light-space coordinates keep the dappled light on the siding
          // and roof stationary when the camera turns.
          if(landscape&&directSun>.01) {
            const shadowU=fract(.5+(sun[0]*X+sun[1]*Y)/22600);
            const shadowV=fract(.39+(sun[3]*X+sun[4]*Y+sun[5]*Z)/23700);
            const leaf=4*(1+(shadowU*(tw-2)|0)+(1+(shadowV*(th-2)|0))*tw);
            const shade=(tex[leaf]+tex[leaf+4]+tex[leaf-4]+tex[leaf+tw*4]+tex[leaf-tw*4])/950;
            if(shade<1)level*=1-.28*directSun*(1-shade);
          }
          if(mat==='glass') {
            const rx=zx-X*invCamera,ry=zy-Y*invCamera;
            const U=Math.atan2(Math.abs(nx)>.5 ? -rx : rx,Math.abs(ny)>.5 ? -ry : ry);
            const tx=fract(U*.42+.47);
            const ty=Math.min(.66,Math.max(.012,.258-Z*invCamera*3.26+(zz-.11)*.26));
            const t=4*((ty*th|0)*tw+(tx*tw|0));
            const fresnel=.56+.23*Math.max(0,1-incidence);
            const slat=fract(along/1820), curtain=slat<.18||slat>.88;
            const glow=curtain?1.02+.23*Math.sin(along*.078):.38;
            const glowLight=glow*(day ? .09 : .93+.15*Math.sin(Z*.001));
            r=tex[t]*fresnel+111*glowLight+8;
            g=tex[t+1]*fresnel*(day ? .97 : .83)+60*glowLight+9;
            b=tex[t+2]*fresnel*(day?1.11:.85)+23*glowLight+(day?22:10);
            level=.94+.18*light;
          } else if(mat==='roof'&&!vertical) {
            const pitchMm=face.finish==='c21'?105:face.finish==='st15'?250:368;
            const seam=fract(along/pitchMm+.5)-.5;
            const fp=1/(scale*pitchMm*Math.max(.17,incidence));
            const sheen=1-Math.min(1,incidence);
            const rib=Math.max(0,Math.min(1,(.53-fp)*3));
            level*=.91+rib*(-.53*band(seam,.086,fp)+.52*band(seam-.137,.048,fp));
            if(face.finish==='metalTile'||face.finish==='shingle'){
              const row=fract((Math.abs(nx)>Math.abs(ny)?X:Y)/330)-.5;
              level*=1-.41*band(row,.039,fp*.6);
            }
            const sky=up>0?(day?68:51)*sheen:0;
            r=32+sky;g=41+sky;b=51+sky;
          } else if(mat==='frame'||mat==='stone'||(mat==='roof'&&vertical)) {
            r=38;g=40;b=43;
            if(mat==='roof'){
              r=61;g=64;b=68;
              const fp=1/(scale*150*Math.max(.18,incidence));
              level*=1-.51*band(fract(along/150+.5)-.5,.054,fp);
            }
            if(mat==='stone')level*=1.3;
          } else {
            const deck=mat==='deck'||mat==='floor'&&!vertical;
            const base=vertical&&mat==='floor';
            const facing=Math.max(.12,incidence);
            const horizontal=base||facade==='wood';
            const u=vertical?(horizontal?Z:along):Y;
            const v=vertical?(horizontal?along:Z):X;
            const mip=Math.max(0,Math.min(5,Math.round(Math.log2(.39/(scale*Math.sqrt(facing))))));
            const map=cedar[mip];
            if(map) {
              const tu=fract(u/3260)*(map.width-1),tv=fract(.5-v/3630)*(map.height-1);
              const i=4*((tu|0)+(tv|0)*map.width);
              const p=map.pixels,weight=fract(tu);
              // Interpolate across the grain where the narrow seams run.
              r=(p[i]+weight*(p[i+4]-p[i]))*.85+21;
              g=(p[i+1]+weight*(p[i+5]-p[i+1]))*.86+25;
              b=(p[i+2]+weight*(p[i+6]-p[i+2]))*.91+27;
              level*=1.07;
            } else {r=175;g=118;b=73}
            if(mat==='door'){r*=.58;g*=.54;b*=.56}
            else if(deck){r*=1.04;g*=1.08;b*=1.16}
            else if(base){r*=.5;g*=.58;b*=.67}
            if(mat==='wood'&&face.top){r=50;g=50;b=48}
            if(facade) {
              const grain=.24*r+.63*g+.13*b;
              const footprint=1/(scale*facing);
              const h=Z+center[2];
              const s=along+(Math.abs(nx)>Math.abs(ny)?center[1]:center[0]);
              if(facade==='osb'){
                // Bare panel faces, with joints at the physical panel edges.
                const chips=fract(Math.sin(Math.floor(s/21)*79+Math.floor(h/10)*53)*2893);
                const tone=chips*24+grain*.11;
                r=189+tone;g=150+tone;b=94+tone;
                if(face.panel){
                  const {ux,uy,lo,hi,low,high}=face.panel;
                  const u=X*ux+Y*uy;
                  const distance=Math.min(u-lo,hi-u,Z-low,high-Z);
                  level*=1-.5*Math.max(0,1-distance/Math.max(8,footprint*.92));
                }
              } else if(facade==='mineral'||facade==='wind'){
                r=facade==='wind'?178:200;g=181;b=facade==='wind'?179:116;
              } else if(facade==='graphite'){
                r=grain*.32;g=grain*.34;b=grain*.36;
              } else if(facade==='ash'){
                r=grain*.78+98;g=grain*.77+85;b=grain*.74+63;
              } else if(facade==='siding'){
                const f=fract(h/204);
                r=225;g=227;b=220;
                level*=.9+.15*f-.35*band(f-.05,.037,footprint/204);
              } else if(facade==='c21'||facade==='st15'){
                const step=facade==='c21'?105:250,fp=footprint/step;
                const f=fract(s/step)-.5;
                r=70;g=82;b=89;
                level*=1-.5*band(f,.09,fp)+.4*band(f-.14,.05,fp);
              } else if(facade==='brick'||facade==='bitumen'){
                const bit=facade==='bitumen',course=bit?100:83,length=bit?333:260;
                const row=Math.floor(h/course),col=s/length+.5*(row&1);
                const shade=fract(Math.sin(row*23+Math.floor(col)*12.74)*457);
                const joint=Math.max(band(fract(h/course+.5)-.5,.05,footprint/course),band(fract(col+.5)-.5,.014,footprint/length));
                const mortar=bit?43:192;
                r=(1-joint)*(bit?86+31*shade:136+52*shade)+joint*mortar;
                g=(1-joint)*(bit?74+23*shade:65+36*shade)+joint*mortar;
                b=(1-joint)*(bit?64+22*shade:43+26*shade)+joint*mortar;
              }
            }
          }
          if(!moving) {
            const d=depth[i]+95;
            const a=Math.max(1,Math.round(scale*38)),c=a*width;
            const near=(depth[i-a]>d)+(depth[i+a]>d)+(depth[i-c]>d)+(depth[i+c]>d);
            level*=1-.115*near;
          }
          pixels[idx]=r*level*(1+(day ? .025 : .14)*directSun)+3;
          pixels[idx+1]=g*level+3;
          pixels[idx+2]=b*level*(day?1.06-.07*directSun:1.1-.26*directSun)+5;
          pixels[idx+3]=255;
          continue;
        }
        if(mat==='wall'||mat==='deck'||mat==='wood'||mat==='door'||mat==='floor') {
          const key=mat==='deck'?X:Math.abs(nz)>.8?Y:along;
          const grain=key/(mat==='deck'?145:128);
          const joints=fract(grain);
          const noise=fract(Math.sin(Math.floor(grain)*31.233)*4538);
          lum*=.965+.075*noise+.018*Math.sin(.28*key+Math.sin(Z*.002));
          if(joints<.046 && mat!=='wood')lum*=.78;
          if(mat==='wall'&&Z<floorZ+650)lum*=.92;
        } else if(mat==='roof') {
          const seam=fract((Math.abs(nx)>Math.abs(ny)?Y:X)/340);
          lum*=seam<.052?.66:seam<.1?1.31:1+.07*Math.sin(seam*3.14);
        } else if(mat==='glass') {
          const height=fract((Z+center[2])/3100);
          const reflection=fract(.00028*along+.00009*Z+.16*yaw);
          lum=.54+.76*height+.055*Math.sin(.0009*along+.0016*Z);
          if(reflection>.48&&reflection<.64)lum+=.13;
          if(reflection>.66&&reflection<.70)lum+=.07;
        }
        if(!moving) {
          const r=Math.max(1,Math.round(ratio*1.35));
          const near=depth[i]+110;
          if(depth[i-r]>near||depth[i+r]>near||depth[i-width*r]>near||depth[i+width*r]>near)lum*=.83;
        }
        pixels[idx]=rgb[0]*lum;pixels[idx+1]=rgb[1]*lum;pixels[idx+2]=rgb[2]*lum;pixels[idx+3]=255;
      }
    }
    ctx.putImageData(img,0,0);
  };
}

'use strict';
const data=JSON.parse(document.getElementById('snapshot').textContent);
const $=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const fmt=(n,d=2)=>Number(n).toLocaleString('ru-RU',{maximumFractionDigits:d});
const money=n=>fmt(n,0)+' ₽',area=n=>fmt(n)+' м²';
const add=(parent,tag,text,cls='')=>{
  const node=document.createElement(tag);node.textContent=text;node.className=cls;parent.append(node);return node;
};
const set=(selector,text)=>{$(selector).textContent=text};
const choose=(selector,n)=>all(selector).forEach((el,i)=>el.setAttribute('aria-pressed',String(i===n)));
const size=fmt(data.width,3)+' × '+fmt(data.length,3)+' м';
const floors=data.floors;
const count=floors.reduce((n,f)=>n+f.rooms.length,0);
const priced=data.total!=null;
set('#number',(data.demo?'Пример':priced?'Предложение':'Проект')+(data.number?' № '+data.number:''));
set('time',data.date);
set('.kicker',data.demo?'Демонстрационный проект':'Энергоэффективные технологии');
set('h1','Дом '+size);
document.title='ЭФТ • Дом '+size;
for(const [label,value] of [['Площадь этажей',area(data.area)],['Этажей',floors.length],['Помещений',count]]) {
  const d=add($('.facts'),'div','');add(d,'strong',value);add(d,'span',label);
}
function row(list,key,value) {
  const r=add(list,'div','','row');add(r,'dt',key);add(r,'dd',value);
}
const facts=add($('#spec'),'dl','');
const spec=(group,key)=>data.specs.find(g=>g.title===group)?.rows.find(([k])=>k===key)?.[1];
const roof=spec('Кровля','Тип');
row(facts,'Габариты дома',size);
row(facts,'Площадь помещений',area(data.roomsArea));
if(data.outdoor>0)row(facts,'Террасы и крыльцо',area(data.outdoor));
const height=spec('СИП-конструкции','Высота стен');
if(height)row(facts,'Высота стен',height);
const base=data.specs.find(g=>g.title==='Фундамент и обвязка')?.rows[0];
if(base)row(facts,'Основание',base[0]);
if(roof)row(facts,'Кровля',roof.split(' · ').slice(0,2).join(' · '));
const cover=spec('Кровля','Покрытие');
if(cover)row(facts,'Материал кровли',cover);
add($('#spec'),'h2','Характеристики');
function group(parent,title,value) {
  const item=add(parent,'details',''),summary=add(item,'summary',title);
  if(value!=null)add(summary,'b',money(value));
  return add(item,'dl','');
}
for(const block of data.specs) {
  const list=group($('#spec'),block.title);
  for(const [k,v] of block.rows)row(list,k,v);
}
const note=(s,text)=>add($(s),'p',text,'subtle');
note('#spec','Участок, освещение и отделка показаны для примера. Состав поставки указан на вкладке «Состав».');
if(data.model.axesOnly)note('#spec','Часть опор скрыта, так как их размеры или высотные отметки не заданы.');
if(data.model.incomplete)note('#spec','Часть конструкций показана упрощённо или отсутствует. Геометрия требует уточнения.');
for(const block of data.sections) {
  const list=group($('#scope'),block.title,block.cost);
  for(const [name,qty,unit] of block.items)row(list,name,fmt(qty,3)+' '+unit);
}
if(!data.labor)note('#scope','Монтаж исключён из расчёта.');
if(priced) note('#scope','Суммы разделов округлены до рубля. Итог рассчитан до округления.');
add($('.total'),'span',priced?'Итого':'Проект дома');
add($('.total'),'strong',priced?money(data.total):area(data.area));
set('footer p',priced ? data.localPrices ? 'Расчёт по локальным ценам. Актуальность прайса требует проверки.' :
  'Предварительная стоимость на '+data.date+'.' : 'Состав и параметры на '+data.date+'.');

const canvas=$('#model'),scene=$('.scene'),map=$('#map');
const draw=makeRenderer(canvas,data.model);
let mode=0,zoom=1,pitch=.117,yaw=.94,spinning=false,plan=false,frame=0,last=0;
let landscape=null,outdoor=true,finish='cedar',day=false,overhead=false;
const stage=$('.stage');
const samples=[
  ['cedar','Кедр','#a96b40'],['ash','Светлое дерево','#d7bd97'],
  ['graphite','Графит','#424649'],['siding','Сайдинг','#e2e4de'],
  ['brick','Кирпичные панели','#984f35'],['c21','Профлист','#607480']
];
const projectFacade=data.model.facade?.join(', ')||'Без финишной облицовки';
const projectCaption=projectFacade+(data.model.approximate?' · границы зон условные':'');
const finishName=()=>samples.find(([key])=>key===finish)?.[1]||'По проекту';
function selectFinish(value) {
  finish=value;
  const original=value==='project';
  $('#asBuilt').setAttribute('aria-pressed',String(original));
  choose('#samples button',samples.findIndex(([key])=>key===value));
  set('#selected',original?'Фасад по смете':finishName());
  set('#finishNote',original ? projectCaption+'. Оттенки условные.' : finishName()+' · примерка без изменения сметы');
  queue();
}
for(const [key,label,color] of samples){
  const button=add($('#samples'),'button','');
  button.title=label;button.setAttribute('aria-label',label);
  button.style.setProperty('--sample',color);
  add(button,'i','');button.onclick=()=>selectFinish(key);
}
$('#asBuilt').onclick=()=>selectFinish('project');
row(facts,'Фасад по смете',projectCaption);
if(data.model.filtered)note('#spec','В клиентской смете отключена часть позиций. Несущие конструкции показаны для ориентира.');
const dayPhoto=$('#day');
let daylight=null;
dayPhoto.onload=()=>{daylight=readTexture(dayPhoto);updateScene();queue()};
if(dayPhoto.dataset.src)dayPhoto.src=dayPhoto.dataset.src;
all('#lighting button').forEach((button,i)=>button.onclick=()=>{
  day=i===0;choose('#lighting button',i);queue();
});
$('#spin').setAttribute('aria-label','Автоматическое вращение');
$('#above').onclick=()=>{
  overhead=!overhead;
  yaw=overhead?0:.64;pitch=overhead?Math.PI/2:defaultPitch();zoom=1;
  updateScene();spin(false);
};
const photo=$('#clearing');
const woodMap=$('#cedar');
let cedar=[];
woodMap.onload=()=>{
  // Prefilter the small planks for moving, distant and grazing views.
  cedar=[1,2,4,8,16,32].map(k=>readTexture(woodMap,k));queue();
};
if(woodMap.dataset.src)woodMap.src=woodMap.dataset.src;
const setting=$('#setting');
function updateScene() {
  const active=mode===0&&!plan&&!!landscape;
  scene.classList.toggle('outdoor',active&&outdoor);
  setting.hidden=!active;
  $('#lighting').hidden=!active||!outdoor||!daylight;
  $('#finishes').hidden=mode!==0||plan;
  $('#above').hidden=mode===0||plan;
  $('#above').setAttribute('aria-pressed',String(overhead));
  set('#above',overhead?'Перспектива':'Сверху');
  setting.setAttribute('aria-label',outdoor?'В студию':'На участке');
  set('#setting span',outdoor?'В студию':'На участке');
}
function defaultPitch(){return mode===1 ? 1.05 : mode===0&&outdoor&&landscape ? .117 : .32}
setting.onclick=()=>{
  outdoor=!outdoor;updateScene();pitch=defaultPitch();zoom=1;spin(false);
};
photo.onload=()=>{
  landscape=readTexture(photo);
  updateScene();queue();
};
photo.onerror=()=>{outdoor=false;pitch=defaultPitch();queue()};
if(photo.dataset.src)photo.src=photo.dataset.src;
else {outdoor=false;pitch=.32}
function render(moving=false) {
  if(plan||outdoor&&!landscape&&!photo.complete)return;
  const onSite=mode===0&&outdoor&&landscape;
  draw(yaw,pitch,zoom,mode,moving,onSite?(day?daylight:landscape):null,finish,!!onSite&&day,overhead);
}
function tick(time) {
  frame=0;
  if(spinning)yaw+=Math.min(70,time-last)*.00026;
  last=time;
  render(spinning||touches.size>0);
  if(spinning)queue();
}
function queue(){if(!frame)frame=requestAnimationFrame(tick)}
function spin(value) {
  if(value&&overhead){overhead=false;pitch=defaultPitch();updateScene()}
  spinning=value;$('#spin').setAttribute('aria-pressed',String(value));
  $('#spin').setAttribute('aria-label',value?'Остановить вращение':'Обзор 360°');
  set('#spin span',value?'Остановить':'Обзор 360°');last=performance.now();queue();
}
const clamp=(x,min,max)=>Math.min(max,Math.max(min,x));
const scale=f=>{zoom=clamp(zoom*f,.56,3.8);queue()};
$('#spin').onclick=()=>spin(!spinning);
$('#plus').onclick=()=>scale(1.16);
$('#minus').onclick=()=>scale(1/1.16);
$('#home').onclick=()=>{overhead=false;yaw=mode===1 ? .64 : .94;pitch=defaultPitch();zoom=1;updateScene();spin(false)};
all('.modes button').forEach((el,i)=>el.onclick=()=>{
  mode=i;choose('.modes button',mode);$('#home').click();
});
function expand(){
  const yes=scene.classList.toggle('expanded'),label=yes?'Свернуть':'Развернуть';
  stage.classList.toggle('expanded',yes);
  $('#expand').title=label;$('#expand').setAttribute('aria-label',label);
  $('#expand path').setAttribute('d',yes?'M14 4v6h6M20 4l-6 6M4 14h6v6M4 20l6-6':'M14 4h6v6M20 4l-6 6M4 14v6h6M4 20l6-6');
  document.body.style.overflow=yes?'hidden':'';queue();
}
$('#expand').onclick=expand;
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&scene.classList.contains('expanded'))expand()});
canvas.onkeydown=e=>{
  if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','+','=','-','Home'].includes(e.key))return;
  e.preventDefault();spin(false);
  if(e.key==='Home'){$('#home').click();return}
  if(overhead&&e.key.startsWith('Arrow')){overhead=false;updateScene()}
  if(['+','=','-'].includes(e.key))scale(e.key==='-'?1/1.15:1.15);
  yaw+=e.key==='ArrowRight'?.12:e.key==='ArrowLeft'?-.12:0;
  pitch=clamp(pitch+(e.key==='ArrowUp'?.09:e.key==='ArrowDown'?-.09:0),.025,1.56);
};
const touches=new Map();
const span=()=>{const [a,b]=[...touches.values()];return Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))};
canvas.onpointerdown=e=>{
  spin(false);canvas.setPointerCapture(e.pointerId);touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
};
canvas.onpointermove=e=>{
  const prev=touches.get(e.pointerId);if(!prev)return;
  const before=touches.size===2?span():0;
  touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(before)scale(span()/before);
  else {
    if(overhead){overhead=false;updateScene()}
    yaw-=(e.clientX-prev.x)*.009;
    pitch=clamp(pitch+(e.clientY-prev.y)*.007,.025,1.56);
  }
  queue();
};
canvas.onlostpointercapture=canvas.onpointerup=canvas.onpointercancel=e=>{touches.delete(e.pointerId);queue()};
canvas.addEventListener('wheel',e=>{
  if(innerWidth<861&&!scene.classList.contains('expanded')&&!e.ctrlKey)return;
  e.preventDefault();scale(Math.exp(-clamp(e.deltaY,-150,150)*.0015));
},{passive:false});
new ResizeObserver(queue).observe(scene);
window.addEventListener('beforeprint',()=>render());
window.addEventListener('afterprint',queue);
$('.print').onclick=()=>{spin(false);window.print()};

function shape(tag,attributes,parent=map) {
  const node=document.createElementNS('http://www.w3.org/2000/svg',tag);
  for(const [k,v] of Object.entries(attributes))node.setAttribute(k,v);
  parent.append(node);return node;
}
function showFloor(index) {
  const f=floors[index];map.replaceChildren();$('#rooms').replaceChildren();choose('.floor button',index);
  set('#mapTitle','План • '+f.floor+' этаж');
  const points=[...f.outline,...f.platforms.flat()],xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);
  const x=Math.min(...xs),y=Math.min(...ys),w=Math.max(...xs)-x,h=Math.max(...ys)-y;
  const unit=Math.max(w,h)/42;
  map.setAttribute('viewBox',[x-unit,y-unit,w+unit*2,h+unit*2].join(' '));
  for(const p of f.platforms)shape('polygon',{points:p,fill:'#dcc5a4',stroke:'#9d7d52','stroke-width':45});
  shape('polygon',{points:f.outline,fill:'#fffefa',stroke:'#293c33','stroke-width':150});
  const select=n=>{
    choose('.room',n);
    const room=f.rooms[n];
    set('#mapTitle',f.floor+' этаж · '+room.name+' · '+area(room.area));
    all('#map g polygon').forEach((el,i)=>el.setAttribute('fill',i===n?'#b3d2b9':'#f9faf5'));
  };
  f.rooms.forEach((room,i)=>{
    const g=shape('g',{tabindex:0,role:'button','aria-label':room.name+' '+area(room.area)});
    shape('polygon',{points:room.points,fill:'#f9faf5',stroke:'#506359','stroke-width':60},g);
    const [cx,cy]=room.label;
    shape('circle',{cx,cy,r:unit*1.12,fill:'#224b37'},g);
    shape('text',{x:cx,y:cy+unit*.44,'font-size':unit*1.3,'text-anchor':'middle',fill:'white'},g).textContent=i+1;
    const btn=add($('#rooms'),'button','','room');add(btn,'i',i+1);add(btn,'span',room.name);add(btn,'b',area(room.area));
    btn.onclick=()=>{select(i);if(innerWidth<=860)scene.scrollIntoView({block:'start'})};
    g.onclick=()=>{select(i);if(innerWidth>860&&!scene.classList.contains('expanded'))btn.scrollIntoView({block:'nearest'})};
    g.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();g.onclick()}};
  });
  const line=([x1,y1,x2,y2],stroke,width)=>shape('line',{x1,y1,x2,y2,stroke,'stroke-width':width});
  f.walls.forEach(points=>line(points,'#506359',95));
  for(const [glass,...coords] of f.openings) {
    line(coords,'#fffefa',190);
    if(glass)line(coords,'#6497a8',85);
  }
  if(f.rooms.length)select(0);
  else note('#rooms','На этом этаже помещения не выделены.');
}
floors.forEach((f,i)=>{const b=add($('.floor'),'button',f.floor+' этаж');b.onclick=()=>showFloor(i)});
all('.tabs button').forEach((button,index)=>button.onclick=()=>{
  choose('.tabs button',index);plan=index===2;updateScene();spin(false);
  ['#spec','#scope','#plan'].forEach((s,i)=>$(s).hidden=i!==index);
  $('.content').scrollTop=0;
  for(const s of ['#spin','#model','#home','.controls','.hint'])$(s).hidden=plan;
  map.toggleAttribute('hidden',!plan);$('#mapTitle').hidden=!plan;
  if(plan)showFloor(0);else queue();
  if(innerWidth<=860)scene.scrollIntoView({block:'start'});
});
updateScene();
selectFinish(data.demo?'cedar':'project');
