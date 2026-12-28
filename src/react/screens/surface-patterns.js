// Shared by the WebGL viewer and the self-contained client viewer.
// One repeat in millimetres. These dimensions only set the scale of the artwork.
export const surfaceSizes = {
  osb:[1560,1560], timber:[1650,520], wood:[2400,1080], deck:[2600,1160],
  laminate:[2400,1520], interiorDoor:[960,2200], cedar:[1120,2600], ash:[1120,2600], graphite:[1120,2600],
  walnut:[1120,2600], slats:[640,2400], sage:[1120,2600],
  slate:[1050,1500], st15:[900,1000], c21:[800,1000], metalTile:[1460,1400], shingle:[1300,1080],
  siding:[1800,1600], brick:[1300,830], bitumen:[1320,1000], clinker:[1600,600],
  concrete:[1400,1400], plaster:[1400,1400], limestone:[2400,1200], travertine:[1800,1200],
  fiber:[2400,2400], zinc:[1600,2400], copper:[1600,2400], graphiteBrick:[1300,830],
  mineral:[780,780], wind:[1500,1500], vapor:[1500,1500], tile:[1200,1200],
  paint:[1100,1100], drywall:[1200,2400], csp:[1250,1250], waterproof:[1000,1000],
  sectional:[1200,1000], roller:[1000,1232], steel:[700,700], pvc:[700,700],
  soffit:[1200,900], screed:[1200,1200], eps:[600,600]
};

export function surfacePattern(key,atlas) {
  const canvas=document.createElement('canvas'),n=key==='osb'?1024:512;
  canvas.width=canvas.height=n;
  const ctx=canvas.getContext('2d');
  let seed=73467;
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
  function rect(x,y,w,h,color) {ctx.fillStyle=color;ctx.fillRect(x,y,w,h)}
  function ramp(x,y,w,h,vertical,stops) {
    const g=ctx.createLinearGradient(x,y,vertical?x:x+w,vertical?y+h:y);
    for(const [k,color] of stops)g.addColorStop(k,color);
    rect(x,y,w,h,g);
  }
  // A guard band around each of the nine source samples prevents edge bleed.
  function sample(cell,x,y,w,h,alpha=1,flip=false) {
    if(!atlas?.naturalWidth)return;
    const dx=atlas.naturalWidth/3,dy=atlas.naturalHeight/3;
    ctx.save();ctx.globalAlpha=alpha;
    if(flip){ctx.translate(x+w,y);ctx.scale(-1,1);x=0;y=0}
    ctx.drawImage(atlas,(cell%3)*dx+4,Math.floor(cell/3)*dy+4,dx-8,dy-8,x,y,w,h);
    ctx.restore();
  }
  function backing(cell,base,strength) {
    rect(0,0,n,n,base);
    for(let y=0;y<2;y++)for(let x=0;x<2;x++){
      ctx.save();ctx.translate(n*x,n*y);ctx.scale(x?-1:1,y?-1:1);
      sample(cell,0,0,n/2,n/2,strength);ctx.restore();
    }
  }
  function boards(vertical,count,cell,tint,alpha) {
    ctx.save();
    if(vertical){ctx.translate(n,0);ctx.rotate(Math.PI/2)}
    const step=n/count;
    for(let j=0;j<count;j++){
      const y=j*step;
      ctx.save();ctx.beginPath();ctx.rect(0,y,n,step);ctx.clip();
      rect(0,y,n,step,tint);
      sample(cell,0,y-random()*step*2,n,step*3,alpha,random()>.5);
      rect(0,y,n,step,'rgba(37,19,8,'+(random()*.13)+')');
      if(key==='laminate'){
        const start=(j*3%8)*n/8;
        for(const x of [start,(start+n/2)%n])rect(x,y,1,step,'#3426187a');
      }
      const gap=key==='slats'?7:key==='laminate'?1:key==='deck'?2.5:2;
      rect(0,y,n,gap,key==='laminate'?'#2b180d61':'#25190fd6');
      rect(0,y+gap,n,1.3,'#fff3cf77');
      ctx.restore();
    }
    ctx.restore();
  }
  const timber={
    wood:[false,8,1,'#a35d28',.54],deck:[false,8,2,'#8a562b',.76],
    laminate:[false,8,2,'#39281f',.17],interiorDoor:[true,5,1,'#89583d',.24],
    cedar:[true,8,2,'#a65223',.55],
    ash:[true,8,1,'#ded6c6',.35],graphite:[true,8,2,'#181d24',.13],
    walnut:[true,8,2,'#432318',.34],sage:[true,8,1,'#425449',.16],
    slats:[true,16,2,'#95491d',.65]
  };
  if(timber[key])boards(...timber[key]);
  else if(key==='osb'){
    // Wrap the same strand across boundaries. No mirrored tiles.
    rect(0,0,n,n,'#d3b285');
    const shades=['#cda575','#ebd2a4','#d8b484','#e6c699','#c69b6b','#dfbf8e','#f2d8ab','#d6ae79','#b98d5a'];
    for(let i=0;i<4900;i++){
      const x=random()*n,y=random()*n,angle=(random()-.5)*(i<2200?Math.PI:1.55);
      const l=11+random()*38,w=1+random()*Math.min(10,l*.28);
      const color=shades[Math.floor(random()*shades.length)];
      const a=random()*.48,b=random()*.38;
      const dx=x<52?n:x>n-52?-n:0,dy=y<52?n:y>n-52?-n:0;
      const chip=new Path2D();
      chip.moveTo(-l,-w*.46);chip.lineTo(-l*(1-a),-w);
      chip.lineTo(l*.7,-w*(1-b));chip.lineTo(l,-w*.32);
      chip.lineTo(l*(1-a),w*.22);chip.lineTo(l*(1-b),w*.78);
      chip.lineTo(-l*.67,w);chip.lineTo(-l*.84,w*.34);chip.closePath();
      for(const left of dx?[x,x+dx]:[x])for(const top of dy?[y,y+dy]:[y]){
        ctx.save();ctx.translate(left,top);ctx.rotate(angle);
        ctx.strokeStyle='#76502b66';ctx.lineWidth=1.6;ctx.stroke(chip);
        ctx.fillStyle=color;ctx.fill(chip);
        ctx.clip(chip);
        rect(-l,-w*.82,l*1.86,.9,'#fff6d790');
        rect(-l,-w*.3,l*(1+a),.65,'#8a502842');
        rect(-l*.6,w*b,l*1.55,.72,'#fff9d967');
        rect(-l*.8,w*.64,l*1.75,.8,'#92612e52');
        ctx.restore();
      }
    }
  }
  else if(key==='timber'){
    rect(0,0,n,n,'#e3b37a');sample(1,0,0,n,n,.57);
  } else if(['brick','bitumen','shingle','clinker','graphiteBrick','limestone','tile'].includes(key)){
    const [cols,rows,cell,tint,alpha,joint,gap]={
      brick:[5,10,3,'#68392d',.62,'#c7b8a5',4],
      clinker:[4,10,3,'#663227',.41,'#38312e',5],
      graphiteBrick:[5,10,6,'#353638',.35,'#959388',4],
      bitumen:[4,10,6,'#8d5940',.49,'#2a2421',4],
      shingle:[4,8,6,'#384145',.59,'#171b20',3],
      tile:[2,2,7,'#e1dedb',.77,'#91897f',1.3],
      limestone:[3,4,5,'#c5bfb1',.55,'#7d7165',2.3]
    }[key];
    const w=n/cols,h=n/rows;
    rect(0,0,n,n,joint);
    for(let row=0;row<rows;row++)for(let col=-1;col<cols;col++){
      const x=w*(col+(key!=='tile'&&row%2 ? .5 : 0)),y=row*h;
      const shade=random()*(key==='tile' ? .04 : .24);
      rect(x,y,w-gap,h-gap,tint);sample(cell,x,y,w-gap,h-gap,alpha,(col+row)%2!==0);
      rect(x,y,w-gap,h-gap,'rgba(24,15,9,'+shade+')');
      rect(x,y,w-gap,1.5,'#ffffff42');
      if(key==='shingle'||key==='bitumen')ramp(x,y,w-gap,h*.28,true,[[0,'#13100d96'],[1,'#17130d00']]);
    }
  } else if(key==='slate'){
    // Seven waves per repeat, fine cement grain and a slight shadow at the lap.
    for(let x=0;x<n;x++){
      const t=x/n*14*Math.PI,shade=Math.round(155+28*Math.sin(t)+10*Math.cos(t));
      rect(x,0,1,n,'rgb('+shade+','+(shade+2)+','+(shade+1)+')');
    }
    for(let i=0;i<26000;i++)rect(random()*n,random()*n,1,1,random()>.5?'#ffffff25':'#28282026');
    ramp(0,0,n,7,true,[[0,'#3038359c'],[1,'#30383500']]);
    rect(0,n-2,n,2,'#ffffff64');
  } else if(['st15','c21','zinc','copper','metalTile'].includes(key)){
    const standing=key==='zinc'||key==='copper',wide=standing||key==='st15';
    const step=wide||key==='metalTile'?128:64;
    rect(0,0,n,n,({zinc:'#40474c',copper:'#a5613b',c21:'#54626b',metalTile:'#59403a',st15:'#45494c'})[key]);
    for(let x=0;x<n;x+=step){
      // ST-15 uses broad flat pans with narrow folded ribs. C-21 has a repeating trapezoidal section.
      const stops=wide?[[0,'#fafcff14'],[.79,'#1523321e'],[.835,'#0a121858'],[.85,'#10131a94'],[.875,'#fff9ec63'],[.916,'#fffef823'],[.94,'#0e111650'],[.97,'#fbfbff51'],[1,'#12192241']]:
        [[0,'#0005'],[.15,'#0004'],[.18,'#fff4'],[.3,'#fff2'],[.32,'#fff1'],[.7,'#0001'],[.74,'#0005'],[.88,'#0006'],[.92,'#fff2'],[1,'#0005']];
      ramp(x,0,step,n,false,standing?[[0,'#070c15aa'],[.03,'#fff8ef96'],[.06,'#0005'],[.1,'#ffffff12'],[1,'#10141723']]:stops);
    }
    if(key==='metalTile')for(let y=0;y<n;y+=128)ramp(0,y,n,128,true,[[0,'#0009'],[.07,'#0002'],[.9,'#ffffff0b'],[1,'#ffebd458']]);
  } else if(key==='sectional'){
    // Joints follow the real number of sections in the scene.
    backing(2,'#e1e4e3',.04);
    for(let y=0;y<n;y+=16)ramp(0,y,n,16,true,[[0,'#00000012'],[.18,'#ffffff27'],[1,'#00000008']]);
  } else if(['roller','siding','soffit'].includes(key)){
    const step=({roller:32,siding:64,soffit:64})[key];
    backing(1,key==='siding'?'#ecece4':key==='roller'?'#707881':'#ced2d1',.06);
    for(let y=0;y<n;y+=step){
      ramp(0,y,n,step,true,[[0,'#0008'],[.04,'#0002'],[.12,'#fff3'],[.9,'#0001'],[1,'#fff5']]);
      if(key==='soffit')for(let x=0;x<n;x+=7)for(let j=12;j<step-5;j+=8)rect(x,y+j,3,5,'#161e23b3');
    }
  } else {
    const [cell,color,amount]=({
      concrete:[4,'#b3ada6',.9],csp:[4,'#b2b2af',.52],mineral:[8,'#dbb360',.94],
      waterproof:[6,'#34383a',.36],drywall:[4,'#dedbd1',.09],plaster:[4,'#f5f3e7',.16],
      paint:[4,'#f1f0e9',.07],fiber:[4,'#79736c',.24],travertine:[5,'#e8dbc6',.87],
      vapor:[4,'#e8e6d8',.08],wind:[4,'#909e9a',.12],steel:[4,'#434a4f',.08],
      pvc:[4,'#ecece7',.045],screed:[4,'#aeaaa2',.6],eps:[4,'#fafafa',.09]
    })[key]||[4,'#d3cfc7',.3];
    backing(cell,color,amount);
    if(key==='fiber'||key==='travertine')for(let t=0;t<n;t+=256){
      rect(t,0,2,n,'#161616ab');rect(0,t,n,2,'#161616ab');
      rect(t+2,0,1,n,'#ffffff70');
    }
    if(key==='wind'||key==='vapor'){
      for(let i=0;i<n;i+=12){rect(i,0,1,n,'#3a413f19');rect(0,i,n,1,'#3a413f19')}
      rect(0,32,n,2,'#31534866');
    }
  }
  return canvas;
}
