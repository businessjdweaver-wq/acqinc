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

const {autoMatches,previewStats,plannerRow,standeeKey}=require('./studio-encounter-import.js');
const sample=()=>parseEncounter(JSON.stringify({...pkg,encounterId:'xibalba'}));
const token=(id,extra={})=>({type:'standee',roomId:id,name:'Oni A',hp:80,maxHp:100,ac:12,...extra});
const run=(items,extra={})=>({maps:[{id:'ruins',name:'Ruins',map:{tokens:items},...extra}]});
test('preserves absolute damage, allows an explicit reset, and keeps dead standees dead',()=>{
 const m=sample().monsters[0],c=discoverStandees(run([token('oni')]))[0];
 assert.deepEqual(previewStats(m,c).patch,{name:'Oni A',displayName:'Oni A',maxHp:195,hp:175,ac:18});
 assert.equal(previewStats(m,c,{resetHp:true}).patch.hp,195);
 assert.deepEqual(previewStats(m,c,{name:false,hp:false,ac:true}).patch,{ac:18});
 const dead=discoverStandees(run([token('dead',{conditions:['dead'],hp:0})]))[0];
 assert.equal(previewStats(m,dead,{resetHp:true}).patch.hp,0);
 const zero=discoverStandees(run([token('zero',{hp:0})]))[0];
 assert.equal(previewStats(m,zero).patch.hp,0);
});
test('blocks player, linked owner, duplicate IDs, pools, archived and working scenes',()=>{
 const items=[token('pc',{role:'pc'}),token('linked',{ownerStandeeId:'hero'}),token('pool',{hpPoolId:'shared'}),token('dup'),token('dup'),token('npc')];
 const cs=discoverStandees(run(items),{protectedIds:['hero']});
 assert.ok(cs.slice(0,5).every(c=>c.blocked));
 assert.equal(cs[5].blocked,'');
 assert.ok(discoverStandees(run(items),{blockedScenes:['ruins']}).every(c=>c.blocked));
 assert.equal(discoverStandees(run(items,{published:true}))[5].blocked,'');
 assert.ok(discoverStandees(run(items,{published:true}),{blockedScenes:['ruins']}).every(c=>c.blocked==='Open or live scene'));
 assert.ok(discoverStandees(run(items,{archived:true,published:true})).every(c=>c.blocked==='Archived scene'));
 assert.throws(()=>previewStats(sample().monsters[0],cs[0]),/protected|Player/);
});
test('persistent links take priority over exact names and collisions are not auto-assigned',()=>{
 const p=sample(),items=[token('linked',{name:'Old name'}),token('exact')];
 let candidates=discoverStandees(run(items,{encounterImportLinks:{linked:{encounterId:'xibalba',creatureId:'oni'}}}));
 assert.deepEqual(autoMatches(p,candidates),[{monsterId:'oni',key:standeeKey(candidates[0]),kind:'Linked'}]);
 candidates=discoverStandees(run([token('a'),token('b')]));
 assert.equal(autoMatches(p,candidates)[0].kind,'Ambiguous');
 const two={...p,monsters:[p.monsters[0],{...p.monsters[0],id:'other'}]};
 assert.ok(autoMatches(two,discoverStandees(run([token('a')]))).every(m=>!m.key));
});
test('normalizes custom encounter saves and skills and rejects invalid stats',()=>{
 const p=sample(),m={...p.monsters[0],snapshot:{...p.monsters[0].snapshot,saves:'DEX +5, CON +9',skills:'Animal Handling +4, Perception +6'}};
 const row=plannerRow(m);
 assert.deepEqual(row.saves,{dex:5,con:9});
 assert.deepEqual(row.skills,{'animal handling':4,perception:6});
 for(const ac of [null,'',true,100,-1])assert.throws(()=>parseEncounter(JSON.stringify({...pkg,monsters:[{...creature,snapshot:{...creature.snapshot,ac}}]})),/Invalid HP or AC/);
});

test('published inactive standees can auto-match and preview without altering publication',()=>{
 const maps=run([token('a')],{published:true});
 const before=JSON.stringify(maps),candidates=discoverStandees(maps);
 assert.equal(candidates[0].published,true);
 assert.equal(autoMatches(sample(),candidates)[0].kind,'Exact name');
 assert.equal(previewStats(sample().monsters[0],candidates[0]).patch.hp,175);
 assert.equal(JSON.stringify(maps),before);
});
