const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync(__dirname+'/studio-room-sync.js','utf8');
const start=source.indexOf('function preservePlayerSheetStandee(');
const end=source.indexOf('\nfunction scheduleRoomPatch(',start);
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
 for(let i=0;i<160;i++)context.window.battlemapPlayerDiagnostics.record('sync',{revision:i});
 vm.runInNewContext(code,context);
 context.window.battlemapPlayerDiagnostics.download();
 const report=JSON.parse(blob.text);
 assert.equal(download,'battlemap-player-diagnostics.json');
 assert.equal(report.events.length,150);
 assert.equal(report.events.at(-1).type,'diagnostic_download');
 assert.equal(report.build,'v1.test');
 assert.ok(report.events.some(event=>event.type==='page_started'));
 assert.equal(JSON.stringify(report).includes('character-sheet contents'),false);
});
