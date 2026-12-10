// Display-only pagination. Original project quantities and geometry remain unchanged.
export function combineScheduleRows(rows=[]){
 const groups=new Map();
 for(const row of rows){const key=JSON.stringify([row.name,row.profile,row.length??null,row.unit??null,row.definitionKey??null]);const existing=groups.get(key);if(existing)existing.qty+=Number(row.qty)||0;else groups.set(key,{...row,qty:Number(row.qty)||0});}
 return [...groups.values()];
}
export function schedulePages(rows=[],lineBudget=24){
 const pages=[];let page=[],used=0;
 for(const row of combineScheduleRows(rows)){const lines=Math.max(1,Math.ceil(String(row.name||'').length/34),Math.ceil(String(row.profile||'').length/26));if(page.length&&used+lines>lineBudget){pages.push(page);page=[];used=0;}page.push(row);used+=lines;}
 if(page.length)pages.push(page);return pages;
}
export function fitDrawingSheet(sheet){
 const viewport=sheet.querySelector('.mounting-content'),content=viewport?.querySelector(':scope>.sheet-content-inner');
 if(!viewport||!content)return 1;
 // The print portal is initially display:none. Fit only after it has a page box.
 if(!viewport.clientWidth||!viewport.clientHeight)return 1;
 // Measure layout dimensions, not transformed screen bounds. Keeping the same
 // intrinsic width/zoom makes repeated fitting stable inside ResizeObserver.
 const widthPx=`${viewport.clientWidth}px`;
 if(content.style.width!==widthPx)content.style.width=widthPx;
 const height=Math.max(content.scrollHeight,content.offsetHeight),width=Math.max(content.scrollWidth,content.offsetWidth);
 const scale=Math.min(1,viewport.clientHeight/Math.max(1,height),viewport.clientWidth/Math.max(1,width));
 const value=String(Math.floor(scale*1000000)/1000000);
 if(content.style.zoom!==value)content.style.zoom=value;
 if(sheet.dataset.contentScale!==value)sheet.dataset.contentScale=value;
 return Number(value);
}
export async function prepareDrawingSheets(root){
 await root.ownerDocument.fonts?.ready;
 await Promise.all([...root.querySelectorAll('img')].map(img=>img.decode?.().catch(()=>{})));
 for(const sheet of root.querySelectorAll('.mounting-sheet'))fitDrawingSheet(sheet);
}

export function usefulAssemblyPage(page){return !/^(Марки и узлы|Основание · крупный|Стеновые панели · крупный|Н1 ·|Н3 \/ Н5|Н4 ·|Крыша · сверка|Крыша · общий|Разрез кровли ·|План стропильной системы ·|Каталог одинаковых|Закупка перегородок|Сводная деталировка)/.test(page.title);}

export function trimDocumentContents(pages){const count=Math.ceil(pages.filter(p=>!p.title.startsWith('Ведомость листов')).length/32);let index=0;return pages.filter(p=>!p.title.startsWith('Ведомость листов')||index++<count);}
export function compactMarks(marks){const groups=new Map(),other=[];for(const mark of marks){const m=String(mark).match(/^(.*?)(\d+)$/);if(!m){other.push(mark);continue;}if(!groups.has(m[1]))groups.set(m[1],[]);groups.get(m[1]).push(Number(m[2]));}for(const [prefix,list]of groups){const values=[...new Set(list)].sort((a,b)=>a-b);for(let i=0;i<values.length;i++){const first=values[i];let last=first;while(values[i+1]===last+1)last=values[++i];other.push(first===last?prefix+first:prefix+first+'–'+prefix+last);}}return other.join(', ');}

// Keep all roof sheets in one consecutive block; the source page objects survive.
export function orderAlbumPages(pages){
 const isRoof=p=>/^(Кровля|SIP-кровля|Крыша|Разрез кровли|План стропильной|Стропила|Обрешётка|Опоры ·|Прогон)/.test(p.title);
 const roof=pages.filter(isRoof),rest=pages.filter(p=>!isRoof(p));if(!roof.length)return [...pages];
 const anchor=rest.findIndex(p=>/^(Обвязка и несущие|Каталог одинаковых|Закупка|Сводная)/.test(p.title));rest.splice(anchor<0?rest.length:anchor,0,...roof);return rest;
}
