import test from 'node:test';
import assert from 'node:assert/strict';
import {eftApi} from '../src/shared/team-api.js';

test('temporary DB failure recovers on read and login, never replays a save',async t=>{
 const wait=globalThis.setTimeout;
 t.mock.method(globalThis,'setTimeout',(fn)=>wait(fn,0));
 let calls=0;
 t.mock.method(globalThis,'fetch',async()=>{
   calls++;
   return calls%2===1?new Response('{"ok":false,"code":"database_unavailable"}',{status:503}):new Response('{"ok":true}');
 });
 for(const [action,method] of [['projects','GET'],['login','POST'],['session','GET']]){
   calls=0;assert.equal((await eftApi(action,{method})).ok,true);assert.equal(calls,2);
 }
 for(const [action,method] of [['project','PUT'],['price-catalog','PUT'],['project','POST']]){
   calls=0;await assert.rejects(eftApi(action,{method}),{status:503});assert.equal(calls,1);
 }
});
test('a persistent outage fails visibly and a cancellation stops the retry',async t=>{
 let calls=0;
 t.mock.method(globalThis,'fetch',async()=>{calls++;return new Response('{"ok":false,"code":"database_unavailable"}',{status:503})});
 const abort=new AbortController();const request=eftApi('projects',{signal:abort.signal});abort.abort();
 await assert.rejects(request,{name:'AbortError'});assert.equal(calls,1);
 await assert.rejects(eftApi('projects'),{code:'database_unavailable'});assert.equal(calls,3);
});
