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
 content.style.transform='none';content.style.width='100%';
 const height=Math.max(content.scrollHeight,content.getBoundingClientRect().height),width=Math.max(content.scrollWidth,content.offsetWidth),scale=Math.min(1,viewport.clientHeight/Math.max(1,height),viewport.clientWidth/Math.max(1,width));
 content.style.transform=`scale(${scale})`;sheet.dataset.contentScale=String(scale);return scale;
}
export async function prepareDrawingSheets(root){
 await root.ownerDocument.fonts?.ready;
 await Promise.all([...root.querySelectorAll('img')].map(img=>img.decode?.().catch(()=>{})));
 for(const sheet of root.querySelectorAll('.mounting-sheet'))fitDrawingSheet(sheet);
}
