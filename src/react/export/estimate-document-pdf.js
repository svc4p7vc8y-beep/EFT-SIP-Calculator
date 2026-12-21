import { markEstimatePage } from './estimate-watermark.js';

// The proposal uses PDF text in physical units. WebKit's foreignObject capture
// can reflow the cloned table after it has been measured and drop the last row.
const green='#194a39', ink='#152d27', muted='#415c52', light='#edf5ee', line='#cbdad2';
const left=10, width=190, top=10, end=281, right=200;
const text=node=>(node?.textContent||'').trim().replace(/\s+/gu,' ');
const get=(node,selector)=>text(node.querySelector(selector));
const items=(node,selector)=>Array.from(node.querySelectorAll(selector));
const strong={bold:true};
const amount={align:'right'};
const quiet={size:9,color:muted};
const col=(value,w,opt={})=>({value,w,...opt});

// Work on the temporary SVG only. Move automatic captions to the nearest
// unobstructed point inside their room, keeping user-positioned labels intact.
function placePlanLabels(root){
  const svg=root.querySelector('.print-plan-svg');
  if(!svg)return;
  const obstacles=items(svg,'.print-piles circle,.print-binding line,.print-inner-wall').map(el=>{
    const box=el.getBBox(),pad=2+parseFloat(getComputedStyle(el).strokeWidth||0)/2;
    return {x:box.x-pad,y:box.y-pad,w:box.width+2*pad,h:box.height+2*pad};
  });
  for(const g of items(svg,'.print-room,.print-platform')){
    const labels=items(g,':scope > text'),shape=g.querySelector(':scope > polygon,:scope > rect');
    if(!shape||!labels.length)continue;
    const bounds=shape.getBBox();
    const title=labels[0],cx=Number(title.getAttribute('x')),cy=Number(title.getAttribute('y'));
    const room=bounds.width-16;
    if(!g.hasAttribute('data-fixed-label')&&room>28&&title.getComputedTextLength()>room){
      const words=text(title).split(' ');
      if(words.length>1){
        const pivot=Math.ceil(words.length/2);
        title.textContent=words.slice(pivot).join(' ');
        const first=title.cloneNode(false);
        first.textContent=words.slice(0,pivot).join(' ');
        first.setAttribute('y',cy-parseFloat(getComputedStyle(title).fontSize)*1.15);
        g.append(first);labels.push(first);
      }
      for(const l of labels){
        const length=l.getComputedTextLength();
        if(length>room)l.style.fontSize=Math.max(8,parseFloat(getComputedStyle(l).fontSize)*room/length)+'px';
      }
    }
    const boxes=labels.map(l=>l.getBBox());
    const x=Math.min(...boxes.map(b=>b.x)),y=Math.min(...boxes.map(b=>b.y));
    const w=Math.max(...boxes.map(b=>b.x+b.width))-x,h=Math.max(...boxes.map(b=>b.y+b.height))-y;
    let best={dx:0,dy:0,score:Infinity};
    if(!g.hasAttribute('data-fixed-label')){
      for(let dx=-66;dx<=66;dx+=3)for(let dy=-66;dy<=66;dy+=3){
        const a=x+dx,b=y+dy,score=dx*dx+dy*dy;
        if(score>=best.score||a<bounds.x+3||b<bounds.y+3||a+w>bounds.x+bounds.width-3||b+h>bounds.y+bounds.height-3)continue;
        if(obstacles.some(o=>a<o.x+o.w&&a+w>o.x&&b<o.y+o.h&&b+h>o.y))continue;
        if(shape.isPointInFill&&![a,a+w].every(u=>[b,b+h].every(v=>shape.isPointInFill(new DOMPoint(u,v)))))continue;
        best={dx,dy,score};
      }
    }
    obstacles.push({x:x+best.dx,y:y+best.dy,w,h});
    for(const l of labels){
      l.setAttribute('transform','translate('+best.dx+' '+best.dy+')');
      l.style.stroke='white';l.style.strokeWidth='2px';l.style.paintOrder='stroke';
      svg.append(l);
    }
  }
}

export async function writeEstimateDocument(pdf,source,render,fonts){
  const {regular,bold}=fonts||await import('./estimate-pdf-fonts.js');
  for(const [style,data] of [['normal',regular],['bold',bold]]){
    const file='DejaVuSans-'+style+'.ttf';
    pdf.addFileToVFS(file,data.split(',')[1]);
    pdf.addFont(file,'DejaVu',style);
  }
  let y=top, dedicated=false;
  const page=()=>{pdf.addPage('a4','portrait');y=top;dedicated=false;};
  const space=h=>{if(dedicated||y+h>end&&y>top)page();};
  const font=c=>{pdf.setFont('DejaVu',c.bold?'bold':'normal');pdf.setFontSize(c.size||10);};
  const rect=(x,y,w,h,bg)=>{pdf.setFillColor(bg);pdf.rect(x,y,w,h,'F');};
  const rule=()=>{pdf.setDrawColor(line);pdf.setLineWidth(.18);pdf.line(left,y,right,y);};
  function measure(c){
    font(c);
    const limit=c.w-4.4,lines=[];
    let current='';
    for(const word of String(c.value||'').trim().split(/\s+/u)){
      const next=current?current+' '+word:word;
      if(pdf.getTextWidth(next)<=limit){current=next;continue;}
      if(current)lines.push(current);
      current='';
      for(const ch of word){
        if(current&&pdf.getTextWidth(current+ch)>limit){lines.push(current);current='';}
        current+=ch;
      }
    }
    lines.push(current);
    return {...c,lines,step:(c.size||10)*.45};
  }
  function draw(c,x,at){
    font(c);pdf.setTextColor(c.color||ink);
    const dx=c.align==='right'?c.w-2:c.align==='center'?c.w/2:2;
    c.lines.forEach((s,i)=>pdf.text(s,x+dx,at+c.step*(i+.77),{align:c.align||'left'}));
  }
  function row(cells,bg,pad=1.45){
    const cols=cells.map(measure);
    return {cols,bg,pad,h:Math.max(...cols.map(c=>c.lines.length*c.step))+2*pad};
  }
  const areas = new Map();
  let markText = false;
  function paint(r){
    if (markText && r.bg !== green) {
      const current = pdf.getCurrentPageInfo().pageNumber;
      const bands = areas.get(current) || [];
      if (bands.length && bands.at(-1)[1] === y) bands.at(-1)[1] += r.h;
      else bands.push([y,y+r.h]);
      areas.set(current,bands);
    }
    let x=left;
    if(r.bg)rect(x,y,width,r.h,r.bg);
    for(const c of r.cols){
      if(c.bg)rect(x,y,c.w,r.h,c.bg);
      draw(c,x,y+r.pad);
      x+=c.w;
    }
    y+=r.h;
  }
  // Normally rows move as a unit. Even a pasted multi-page description
  // can only break between complete lines, with the table heading repeated.
  function emit(r,repeat=null,reserve=0){
    if(dedicated||y+r.h+reserve>end&&y>top&&(r.h<=end-top-20||end-y<40)){page();repeat?.();}
    let pending=r;
    while(pending.h>end-y+.001){
      const capacity=end-y-2*r.pad;
      if(capacity<Math.max(...pending.cols.map(c=>c.step)))throw Error('Слишком длинная шапка раздела сметы.');
      const split=pending.cols.map(c=>Math.floor(capacity/c.step));
      const part=(rest)=>{
        const cols=pending.cols.map((c,i)=>({...c,lines:rest?c.lines.slice(split[i]):c.lines.slice(0,split[i])}));
        return {...r,cols,h:Math.max(...cols.map(c=>c.lines.length*c.step))+2*r.pad};
      };
      paint(part(false));pending=part(true);page();repeat?.();
    }
    paint(pending);
  }
  function paragraph(value,options={},bg){
    if(value)emit(row([col(value,width,options)],bg));
  }
  function heading(value,keep=14){
    const r=row([col(value,width,{...strong,size:12,color:green})],null,2);
    space(r.h+keep);emit(r);
  }
  function banner(node){
    const brand=node.querySelector('.print-brand'),title=node.querySelector('.print-title-project');
    const a=[measure(col(get(brand,'strong'),78,{...strong,size:11,color:'#ffffff'})),measure(col(get(brand,'span'),78,{size:9,color:'#e0efe7'}))];
    const b=[measure(col(get(title,'span'),90,{size:8,color:'#e0efe7',...amount})),measure(col(get(title,'h1'),90,{...strong,size:14,color:'#ffffff',...amount})),measure(col(get(title,'strong'),90,{size:9,color:'#ffffff',...amount}))];
    const block=arr=>arr.reduce((n,c)=>n+c.lines.length*c.step+1,0);
    const h=Math.max(block(a),block(b),15)+6;
    const contacts=items(node,'.print-brand-contacts>*').map(text);
    const contactRow=row([col(contacts[0],38,quiet),col(contacts[1],91,{...quiet,...strong}),col(contacts[2],61,{...quiet,...amount})],light,2);
    if(h+contactRow.h>end-top){
      paragraph(text(brand),strong);for(const n of title.children)paragraph(text(n),strong);
    }else{
      space(h+contactRow.h);
      rect(left,y,width,h,green);
      const logo=brand.querySelector('img');
      if(logo?.naturalWidth){
        const k=Math.min(14/logo.naturalWidth,13/logo.naturalHeight);
        rect(left+2,y+3,16,15,'#ffffff');
        pdf.addImage(logo,'PNG',left+10-logo.naturalWidth*k/2,y+10.5-logo.naturalHeight*k/2,logo.naturalWidth*k,logo.naturalHeight*k);
      }
      for(const [arr,x] of [[a,left+19],[b,right-90]]){
        let at=y+3;
        for(const c of arr){draw(c,x,at);at+=c.lines.length*c.step+1;}
      }
      y+=h;
    }
    emit(contactRow);y+=3;
  }
  function facts(node){
    const groups=items(node,'dl').map(dl=>items(dl,'div'));
    // Balance the two halves instead of reserving a tall empty address column.
    if(groups.length===2&&groups[1].length>groups[0].length+1){
      groups[0].push(...groups[1].splice(Math.ceil((groups[0].length+groups[1].length)/2)));
    }
    for(let i=0;i<Math.max(...groups.map(g=>g.length));i++){
      const cells=groups.flatMap(g=>[col(g[i]?get(g[i],'dt'):'',43,quiet),col(g[i]?get(g[i],'dd'):'',52,{size:9,...strong})]);
      emit(row(cells));rule();
    }
    y+=3;
  }
  function totals(node){
    const stats=items(node,'.stat');
    const cells=(sel,size)=>stats.map((s,i)=>col(get(s,sel),width/stats.length,{size,bold:size>10,bg:i===2?green:light,color:i===2?'#ffffff':ink}));
    const a=row(cells('span',9)),b=row(cells('strong',12));
    space(a.h+b.h);paint(a);paint(b);y+=3;
  }
  function overview(node){
    heading(get(node,'h2'));paragraph(get(node,'p'),quiet);
    const entries=items(node,'dl>div'),note=row([col(get(node,'footer'),width,quiet)]);
    for(const group of entries){
      const data=items(group,'dd>span').map(s=>text(s).replace(/^•\s*/, ''));
      emit(row([col(get(group,'dt'),43,{...strong,size:9,color:green}),col(data.join('  •  ')||get(group,'dd'),147,{size:9.5})],null,1.15),null,group===entries.at(-1)?note.h:0);
      rule();
    }
    emit(note);y+=2;
  }
  function scope(node){
    heading(get(node,'header h2'),30);paragraph(get(node,'header p'),quiet);
    const cards=items(node,'article'),note=row([col(get(node,'footer'),width,quiet)]);
    for(const item of cards){
      const name=row([col(get(item,'h3'),140,{...strong,color:green}),col(get(item,'.commercial-scope-heading strong'),50,{...strong,...amount})],light);
      const body=items(item,':scope > p,:scope > small,dt,dd,.commercial-scope-tags').map(n=>{
        const value=n.matches('.commercial-scope-tags')?items(n,'span').map(text).join(' · '):
          n.matches('dd')&&n.children.length?items(n,'p').map(text).join(' '):text(n);
        return row([col(value,width,n.matches('dt')?{...strong,size:9.5}:n.matches('small,.commercial-scope-tags')?quiet:{size:9.5})],null,1);
      });
      const h=body.reduce((sum,r)=>sum+r.h,name.h);
      space(h<105?h+(item===cards.at(-1)?note.h+2:0):name.h+12);emit(name);
      body.forEach((r,i)=>emit(r,()=>paint(name),i===body.length-2?Math.min(12,body[i+1].h):0));
      y+=2;
    }
    emit(note);y+=3;
  }
  function footerRow(node){return row([col(get(node,'p'),117,{...quiet,color:'#ffffff'}),col(get(node,'strong'),73,{...strong,...amount,size:12,color:'#ffffff'})],green,3);}
  function table(section,reserve=0){
    const title=get(section,'h2');
    const widths=[77,23,18,17,26,29];
    const cells=(tr,header=false)=>items(tr,'th,td').map((td,i)=>{
      const copy=td.cloneNode(true);
      copy.querySelectorAll('.eft-unit,.no-print').forEach(n=>n.remove());
      const value=text(copy);
      const opt={align:i>2?'right':'left',size:header?8.5:i===0?9.5:i===1?8.5:9,bold:header||i===5,color:header?'#ffffff':ink};
      if(!header&&i>1){
        font(opt);
        while(pdf.getTextWidth(value)>widths[i]-4.4&&opt.size>8){opt.size-=.25;font(opt);}
      }
      return col(value,widths[i],opt);
    });
    const rows=items(section,'tbody tr').map((tr,i)=>row(cells(tr),i%2?'#f5f8f6':'#ffffff',1.6));
    if(!rows.length){heading(title);paragraph(get(section,'.empty-state'),quiet);return;}
    const labels=row(cells(section.querySelector('thead tr'),true),green,1.8);
    const total=row([col(get(section,'tfoot td:first-child'),140,strong),col(get(section,'tfoot td:last-child'),50,{...strong,...amount})],light,2);
    const name=more=>row([col(title+(more?' · продолжение':''),width,{...strong,size:12,color:green})],null,2);
    const continued=()=>{paint(name(true));paint(labels);};
    const first=name(false);
    const groupHeight=rows.reduce((sum,r)=>sum+r.h,first.h+labels.h+total.h+reserve);
    space(groupHeight<95?groupHeight:first.h+labels.h+Math.min(36,rows[0].h+(rows[1]?.h||total.h)));
    paint(first);paint(labels);
    rows.forEach((r,i)=>{
      const last=i===rows.length-1;
      emit(r,continued,last?total.h+reserve:0);
      rule();
    });
    emit(total,continued);y+=4;
  }
  async function diagram(article){
    const group=article.parentNode.cloneNode(false);
    group.className='print-diagrams one';
    const copy=article.cloneNode(true);
    const name=get(copy,'h2');
    copy.querySelector('h2')?.remove();
    const svg=copy.querySelector('svg');
    if(svg){
      svg.style.setProperty('max-height','none','important');
      svg.style.setProperty('height','auto','important');
      svg.style.setProperty('width','100%','important');
    }
    group.append(copy);
    const canvas=await render(group,placePlanLabels);
    try{
      const k=Math.min(width/canvas.width,(end-top-13)/canvas.height);
      const w=canvas.width*k,h=canvas.height*k;
      if(article.classList.contains('print-diagram-sheet')&&y>top)page();
      heading(name,h+2);
      pdf.addImage(canvas.toDataURL('image/png'),'PNG',left+(width-w)/2,y,w,h,undefined,'FAST');
      markEstimatePage(pdf, [[y,y+h]], {left:left+(width-w)/2, width:w});
      y+=h+3;
      dedicated=article.classList.contains('print-diagram-sheet');
    }finally{canvas.width=canvas.height=0;}
  }
  function image(figure){
    const img=figure.querySelector('img'),full=figure.classList.contains('is-full-page');
    const caption=row([col(get(figure,'figcaption .print-only')||img.alt,width,{...strong,align:'center'})]);
    const available=(full?end-top:126)-caption.h;
    const k=Math.min(width/img.naturalWidth,available/img.naturalHeight);
    const w=img.naturalWidth*k,h=img.naturalHeight*k;
    if(full&&y>top)page();
    space(h+caption.h);
    if(full)y+=(available-h)/2;
    pdf.addImage(img.src,left+(width-w)/2,y,w,h);
    markEstimatePage(pdf, [[y,y+h]], {left:left+(width-w)/2, width:w});
    y+=h;paint(caption);y+=3;
    dedicated=full;
  }
  const logo=source.querySelector('.print-brand img');
  if(logo?.decode)await logo.decode().catch(()=>{});
  for(const node of source.children){
    if(node.matches('.no-print,.estimate-source-ledger'))continue;
    markText = node.matches('.project-summary') || node.matches('.proposal-overview') ||
      node.matches('.commercial-scope') || node.matches('.estimate-client-pages');
    if(node.matches('.print-title'))banner(node);
    else if(node.matches('.estimate-offline-price-note')){paragraph(text(node),quiet,'#fff4db');y+=2;}
    else if(node.matches('.project-summary'))facts(node);
    else if(node.matches('.estimate-totals'))totals(node);
    else if(node.matches('.proposal-overview'))overview(node);
    else if(node.matches('.print-diagrams')){for(const a of items(node,'article'))await diagram(a);}
    else if(node.matches('.estimate-images'))items(node,'figure').forEach(image);
    else if(node.matches('.estimate-file-references')){
      heading(get(node,'h2'));paragraph(get(node,'p'),quiet);
      for(const a of items(node,'li a'))paragraph(text(a));
    }
    else if(node.matches('.commercial-scope'))scope(node);
    else if(node.matches('.estimate-client-pages')){
      const sections=items(node,'.estimate-section');
      const footer=source.querySelector('.estimate-footer');
      const reserve=footer ? footerRow(footer).h+4 : 0;
      sections.forEach((section,i)=>table(section,i===sections.length-1 ? reserve : 0));
    }
    else if(node.matches('.estimate-footer')){
      emit(footerRow(node));
    }else paragraph(text(node));
  }
  const pages=pdf.getNumberOfPages();
  const project=get(source,'.print-title-project strong');
  for(let n=1;n<=pages;n++){
    pdf.setPage(n);markEstimatePage(pdf,areas.get(n));y=284;rule();
    draw(measure(col('ЭФТ   /   '+project,148,quiet)),left,286);
    draw(measure(col(n+' / '+pages,42,{...quiet,...amount})),158,286);
  }
}
