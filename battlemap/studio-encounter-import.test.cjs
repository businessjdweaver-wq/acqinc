"use strict";
const test=require('node:test'),assert=require('node:assert/strict');
const {parseEncounter,discoverStandees}=require('./studio-encounter-import.js');
const creature={id:'oni',name:'Oni A',group:'Ruins',snapshot:{name:'Oni',cr:'11',hp:195,ac:18}};
const pkg={format:'session-canvas-encounter',schemaVersion:1,monsters:[creature]};
test('accepts encounter and rejects invalid packages',()=>{
 assert.equal(parseEncounter(JSON.stringify(pkg)).monsters[0].name,'Oni A');
 assert.throws(()=>parseEncounter(JSON.stringify({...pkg,monsters:[creature,creature]})),/duplicate/);
 assert.throws(()=>parseEncounter(JSON.stringify({...pkg,schemaVersion:2})));
 assert.throws(()=>parseEncounter(JSON.stringify({...pkg,monsters:[{...creature,snapshot:{...creature.snapshot,hp:-1}}]})),/HP/);
});
test('discovers run standees using attached draft without mutation',()=>{
 const token={type:'standee',roomId:'a',name:'Oni'};
 const run={maps:[{id:'1',name:'Ruins',map:{tokens:[token]}},{id:'2',name:'Cave',map:{tokens:[{...token,roomId:'b'},{...token,roomId:'c',dungeonInactive:true}]}}]};
 const before=JSON.stringify(run);
 assert.deepEqual(discoverStandees(run).map(x=>x.roomId),['a','b']);
 assert.deepEqual(discoverStandees(run,{activeSceneId:'1',activeTokens:[]}).map(x=>x.roomId),['b']);
 assert.equal(JSON.stringify(run),before);
});
