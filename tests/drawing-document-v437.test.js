import test from 'node:test';import assert from 'node:assert/strict';
import {combineScheduleRows,schedulePages} from '../src/react/export/sheet-layout.js';
test('document combines exact specification duplicates without losing quantity or distinct machining',()=>{
 const a={name:'Б-1 · доска',profile:'45×145',length:3000,qty:2,definitionKey:'plain'};const input=[a,{...a,qty:3},{...a,length:2500},{...a,definitionKey:'notched'}],before=JSON.stringify(input),rows=combineScheduleRows(input);
 assert.equal(rows.length,3);assert.equal(rows[0].qty,5);assert.equal(JSON.stringify(input),before);assert.equal(rows.reduce((s,r)=>s+r.qty,0),9);
});
test('long descriptions get their own continuation pages while keeping every position once',()=>{
 const rows=Array.from({length:30},(_,i)=>({name:`Позиция ${i} `+'составная деталь '.repeat(i%4+1),profile:'45×145',length:3000+i,qty:i+1,position:i+1}));const pages=schedulePages(rows,20);
 assert.ok(pages.length>2);assert.deepEqual(pages.flat().map(r=>r.position),rows.map(r=>r.position));assert.equal(pages.flat().reduce((s,r)=>s+r.qty,0),465);assert.deepEqual(schedulePages([]),[]);
});
