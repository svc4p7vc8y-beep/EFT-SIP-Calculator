import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { jsPDF } from 'jspdf';
import { writeEstimateDocument } from '../src/react/export/estimate-document-pdf.js';

const font = suffix => 'data:font/ttf;base64,' + readFileSync(
  new URL('../node_modules/dejavu-fonts-ttf/ttf/DejaVuSans'+suffix+'.ttf',import.meta.url)
).toString('base64');
const fonts = { regular: font(''), bold: font('-Bold') };
const header = ['Номенклатура','Вид','Ед.','Кол-во','Цена','Сумма'];
const row = values => ({querySelectorAll:()=>values.map(value=>({
  cloneNode:()=>({textContent:value,querySelectorAll:()=>[]})
}))});
async function print(names){
  const pdf = new jsPDF({unit:'mm',format:'a4'});
  const calls = [];
  const marked = new Set();
  const addImage = pdf.addImage.bind(pdf);
  pdf.addImage = (...args) => {
    if (args[6] === 'eft-estimate-mark') marked.add(pdf.getCurrentPageInfo().pageNumber);
    return addImage(...args);
  };
  const text = pdf.text.bind(pdf);
  pdf.text = (s,x,y,opt)=>{
    const w=pdf.getTextWidth(s);
    const start=opt.align==='right'?x-w:x;
    assert.ok(start>=10 && start+w<=200 && y<292, 'Content outside margins '+s);
    calls.push({s,x:start,y,page:pdf.getCurrentPageInfo().pageNumber});
    return text(s,x,y,opt);
  };
  const fields = {
    h2:{textContent:'СИП-конструкции'},
    'thead tr':row(header),
    'tfoot td:first-child':{textContent:'Итого раздела'},
    'tfoot td:last-child':{textContent:'12 000 ₽'}
  };
  const section = {
    querySelector:sel=>fields[sel],
    querySelectorAll:()=>names.map(n=>row([n,'Материал','компл.','2','5 100 ₽','10 200 ₽']))
  };
  const footer = {
    matches:sel=>sel==='.estimate-footer',
    querySelector:sel=>({textContent:sel==='p'?'Проверка':'Итого: 123 ₽'})
  };
  const source = {querySelector:sel=>sel==='.estimate-footer'?footer:null,children:[{
    matches:sel=>sel==='.estimate-client-pages',querySelectorAll:()=>[section]
  },footer]};
  await writeEstimateDocument(pdf,source,null,fonts);
  assert.ok(pdf.output('arraybuffer').byteLength>1000);
  assert.equal(marked.size, pdf.getNumberOfPages());
  const count = label=>calls.filter(c=>c.s===label).length;
  assert.equal(count(header[0]),pdf.getNumberOfPages());
  for(const label of ['Материал','компл.','5 100 ₽','10 200 ₽'])assert.equal(count(label),names.length);
  assert.equal(count('Итого раздела'),1);
  assert.equal(calls.find(c=>c.s==='Итого раздела').page,calls.find(c=>c.s==='Итого: 123 ₽').page);
  const details=calls.filter(c=>c.x===12&&c.y<281&&c.s!==header[0]&&!c.s.startsWith('СИП-конструкции')&&c.s!=='Итого раздела'&&c.s!=='Проверка');
  const compact=s=>s.replace(/\s+/g,'');
  assert.equal(compact(details.map(c=>c.s).join('')),compact(names.join('')));
  for(let i=1;i<details.length;i++){
    if(details[i].page===details[i-1].page)assert.ok(details[i].y-details[i-1].y>4);
  }
  return details;
}

test('A4 estimate keeps Cyrillic item names, prices, units and section totals across pages',async()=>{
  const names=Array.from({length:85},(_,i)=>'Позиция №'+i+' — комплект крепежа и сопутствующих материалов 145×45 мм');
  const printed=await print(names);
  assert.ok(printed.at(-1).page>2);
  for(const page of new Set(printed.map(c=>c.page))){
    assert.match(printed.find(c=>c.page===page).s,/^Позиция/);
  }
});

test('Even a multi-page unspaced item breaks between complete lines',async()=>{
  const printed=await print(['Щ'.repeat(4200)]);
  assert.equal(printed[0].page,1);
  assert.ok(printed.at(-1).page>2);
});

test('plan, inset image and dedicated 3D page get one clipped overlay each above the original',async()=>{
  const pdf=new jsPDF({unit:'mm',format:'a4'});
  const calls=[];
  const rect=pdf.rect.bind(pdf);
  pdf.rect=(x,y,w,h,style)=>{
    if(style===null)calls.push(['clip',x,y,w,h]);
    return rect(x,y,w,h,style);
  };
  pdf.addImage=(...args)=>{
    if(args[6]==='eft-estimate-mark')calls.push(['mark']);
    else calls.push([args[0],...args.slice(args[1]==='PNG'?2:1,args[1]==='PNG'?6:5)]);
    return pdf;
  };
  const block=(selector,children)=>({matches:s=>s===selector,querySelectorAll:()=>children});
  const article={parentNode:{cloneNode:()=>({append(){}})},cloneNode:()=>({querySelector:()=>null}),classList:{contains:()=>true}};
  const figure=(src,full)=>({classList:{contains:()=>full},querySelector:s=>s==='img'?{src,naturalWidth:400,naturalHeight:800}:null});
  const source={querySelector:()=>null,children:[
    block('.print-diagrams',[article]),
    block('.estimate-images',[figure('photo',false),figure('3D',true)])
  ]};
  await writeEstimateDocument(pdf,source,async()=>({width:800,height:500,toDataURL:()=>'plan'}),fonts);
  assert.equal(calls.filter(([kind])=>kind==='clip').length,3);
  for(const name of ['plan','photo','3D']){
    const i=calls.findIndex(([kind])=>kind===name);
    assert.ok(i>=0);
    assert.deepEqual(calls[i+1],['clip',...calls[i].slice(1)]);
    assert.equal(calls[i+2][0],'mark');
  }
});
