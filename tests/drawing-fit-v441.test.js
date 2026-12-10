import test from 'node:test';
import assert from 'node:assert/strict';
import {fitDrawingSheet} from '../src/react/export/sheet-layout.js';

test('sheet fit stays idempotent and uses intrinsic dimensions inside a scaled preview',()=>{
 let writes=0;
 const style=new Proxy({}, {set(target,key,value){writes++;target[key]=value;return true;}});
 const content={style,scrollHeight:900,offsetHeight:900,scrollWidth:1000,offsetWidth:1000,getBoundingClientRect(){throw new Error('Screen transforms are not intrinsic sheet sizes');}};
 const viewport={clientWidth:1000,clientHeight:600,querySelector:()=>content};
 const sheet={dataset:{},querySelector:()=>viewport};
 viewport.clientWidth=0;
 assert.equal(fitDrawingSheet(sheet),1);
 assert.equal(writes,0,'hidden print portal is fitted after opening, never collapsed to zero');
 viewport.clientWidth=1000;
 assert.equal(fitDrawingSheet(sheet),.666666);
 const initialWrites=writes;
 for(let i=0;i<30;i++)assert.equal(fitDrawingSheet(sheet),.666666);
 assert.equal(writes,initialWrites,'observer callbacks must not keep resetting zoom/width');
 viewport.clientWidth=750;viewport.clientHeight=450;
 assert.equal(fitDrawingSheet(sheet),.5);
 content.scrollHeight=1200;content.offsetHeight=1200;
 assert.equal(fitDrawingSheet(sheet),.375,'late image/content height is fitted too');
});
