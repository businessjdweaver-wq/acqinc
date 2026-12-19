const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync(__dirname+'/studio-room-sync.js','utf8');
const start=source.indexOf('function preservePlayerSheetStandee(');
const end=source.indexOf('\n// Compare only target references',start);
const preserve=vm.runInNewContext('('+source.slice(start,end).trim()+')');
const owns=token=>token.controllerNames?.includes('player');

test('same-scene snapshot retains sheet references and updates fields',()=>{
 const prior={roomId:'p',type:'standee',hp:10,obsolete:true,controllerNames:['player']};
 const roll=()=>prior.hp;
 const incoming=[{roomId:'p',type:'standee',hp:7,controllerNames:['player']},{roomId:'enemy'}];
 assert.equal(preserve(incoming,prior,false,owns),true);
 assert.equal(incoming[0],prior);
 assert.equal(roll(),7);
 assert.equal('obsolete' in prior,false);
});

test('scene changes, removed standees, loss of control, and duplicate IDs never preserve',()=>{
 const old={roomId:'p',controllerNames:['player']};
 assert.equal(preserve([{roomId:'p',controllerNames:['player']}],old,true,owns),false);
 assert.equal(preserve([{roomId:'q',controllerNames:['player']}],old,false,owns),false);
 assert.equal(preserve([{roomId:'p',controllerNames:[]}],old,false,owns),false);
 assert.equal(preserve([{roomId:'p',controllerNames:['player']},{roomId:'p',controllerNames:['player']}],old,false,owns),false);
});

test('diagnostic timeline is bounded, survives reload, and exports only recorded metadata',()=>{
 const code=fs.readFileSync(__dirname+'/studio-player-diagnostics.js','utf8');
 const storage=new Map(),handlers={};let blob,download;
 const sessionStorage={getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)};
 const context={sessionStorage,navigator:{userAgent:'test browser',onLine:true},Date,JSON,
  window:{addEventListener:(name,handler)=>{handlers[name]=handler}},
  document:{getElementById:id=>id==='battlemapBuild'?{textContent:'v1.test'}:null,
   createElement:()=>({click(){download=this.download}})},
  URL:{createObjectURL:value=>(blob=value,'blob:test'),revokeObjectURL(){}},
  Blob:class{constructor(parts){this.text=parts.join('')}},setTimeout:()=>{}};
 vm.runInNewContext(code,context);
 for(let i=0;i<310;i++)context.window.battlemapPlayerDiagnostics.record('sync',{revision:i});
 vm.runInNewContext(code,context);
 context.window.battlemapPlayerDiagnostics.setContext(()=>({role:'dm',sceneId:'scene-a',revision:42}));
 context.window.battlemapPlayerDiagnostics.download();
 const report=JSON.parse(blob.text);
 assert.equal(download,'battlemap-dm-diagnostics.json');
 assert.equal(report.events.at(-1).sceneId,'scene-a');
 assert.equal(report.events.at(-1).revision,42);
 assert.equal(report.events.length,300);
 assert.equal(report.events.at(-1).type,'diagnostic_download');
 assert.equal(report.build,'v1.test');
 assert.ok(report.events.some(event=>event.type==='page_started'));
 assert.equal(JSON.stringify(report).includes('character-sheet contents'),false);
});


test('target comparison captures snapshot changes, including cleared targets',()=>{
 const start=source.indexOf('function diagnosticTargetChanges(');
 const end=source.indexOf('\nfunction scheduleRoomPatch(',start);
 const compare=vm.runInNewContext('('+source.slice(start,end).trim()+')');
 const before=[{roomId:'a',targetRoomId:'b'},{roomId:'c'}];
 const after=[{roomId:'a'},{roomId:'c',targetRoomId:'b'}];
 const result=JSON.parse(JSON.stringify(compare(before,after)));
 assert.deepEqual(result,[{actorId:'a',previousTargetId:'b',targetId:null},{actorId:'c',previousTargetId:null,targetId:'b'}]);
 assert.deepEqual(JSON.parse(JSON.stringify(compare(before,before))),[]);
});

test('error diagnostic avoids arbitrary error messages and URLs',()=>{
 const code=fs.readFileSync(__dirname+'/studio-player-diagnostics.js','utf8');
 const handlers={},storage=new Map();let blob;
 const context={sessionStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},navigator:{userAgent:'test',onLine:true},Date,JSON,
  window:{addEventListener:(name,fn)=>{handlers[name]=fn}},document:{getElementById:()=>null,createElement:()=>({click(){}})},
  URL:{createObjectURL:value=>(blob=value,'blob:test'),revokeObjectURL(){}},Blob:class{constructor(parts){this.text=parts.join('')}},setTimeout:()=>{}};
 vm.runInNewContext(code,context);
 handlers.error({error:{name:'TypeError',message:'secret character text',stack:'TypeError: secret character text\n at x (https://example.com/private/studio-engine.js:42:7)'},lineno:42,colno:7});
 context.window.battlemapPlayerDiagnostics.download();
 const report=JSON.parse(blob.text),event=report.events.find(e=>e.type==='window_error');
 assert.equal(event.name,'TypeError');
 assert.equal(event.frames[0].file,'studio-engine.js');
 assert.ok(!blob.text.includes('secret character text'));
 assert.ok(!blob.text.includes('example.com'));
});

test('switching from DM to player removes the earlier DM timeline',()=>{
 const code=fs.readFileSync(__dirname+'/studio-player-diagnostics.js','utf8');
 const storage=new Map();let blob,role='dm';
 const context={sessionStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},navigator:{userAgent:'test',onLine:true},Date,JSON,
  window:{addEventListener(){}},document:{getElementById:()=>null,createElement:()=>({click(){}})},
  URL:{createObjectURL:value=>(blob=value,'blob:test'),revokeObjectURL(){}},Blob:class{constructor(parts){this.text=parts.join('')}},setTimeout:()=>{}};
 vm.runInNewContext(code,context);
 context.window.battlemapPlayerDiagnostics.setContext(()=>({role}));
 context.window.battlemapPlayerDiagnostics.record('dm_event',{actorId:'private-id'});
 role='player';context.window.battlemapPlayerDiagnostics.download();
 assert.ok(!blob.text.includes('private-id'));
 assert.equal(JSON.parse(blob.text).role,'player');
});
