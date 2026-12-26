const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const vm=require('node:vm');

function relevantSource(source) {
  function between(a,b) {
    const start=source.indexOf(a), end=source.indexOf(b,start+1);
    assert.ok(start!==-1&&end>start,a);
    return source.slice(start,end);
  }
  return [
    between('const spcCloudGuard =','// ── SESSION IMAGE STORAGE'),
    between('function compactImagePayload(', 'async function uploadSessionImageFile('),
    between('let saveGen ', 'async function flushSaveNow('),
    between('async function spcRestoreGuardedSession(', 'async function saveOfflineSessionSnapshot(')
  ].join('\n');
}

function fixture(options={}) {
  const source=global.__SPC_TEST_SOURCE || relevantSource(readFileSync(join(__dirname,'session-planner-canvas.js'),'utf8'));
  const timers=new Map(), labels=[], snapshots=[], storage=new Map();
  let ticks=0, fetches=0, reloads=0, notices=[], value='first', restored=null, openedKey=null;
  const context=vm.createContext({
    window:{addEventListener(){}}, document:{getElementById(){return null}},
    localStorage:{getItem(){return null},removeItem(){}},
    sessionStorage:{setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},
    location:{reload(){reloads++}}, confirm:()=>options.confirm??false, alert:m=>notices.push(m),
    File, rqHideLogin(){}, rqShowLogin(){},
    importFocusedSessionJsonOffline: (file, skip, quiet)=>{restored={file,skip,quiet};},
    spcOpenOfflineDb:async()=>({transaction:()=>({objectStore:()=>({get:(key)=>{
      openedKey=key; const request={result:options.backup?{backup:options.backup}:undefined};
      queueMicrotask(()=>request.onsuccess());return request;
    }})})}),
    SPC_OFFLINE_DB_STORE:'fixture',
    console:{warn(){}}, inEncounterFocusMode:false, sessionState:{currentSessionId:'S',sessions:[{id:'S'}],arcSaveGen:0,campaignSaveGen:0},
    SB_URL:'https://synthetic.invalid',SB_KEY:'fixture',rqGetAuth:()=>null,
    setTimeout:(fn)=>{timers.set(++ticks,fn);return ticks;}, clearTimeout:(id)=>timers.delete(id),
    setCanvasSavedState:s=>labels.push(s), serializeCanvas:()=>({nodes:[{value}]}),
    saveOfflineSessionSnapshot:async(r,p,k)=>{
      if(options.fail) throw Error('Quota exceeded');
      if(options.beforeWrite) await options.beforeWrite();
      snapshots.push({reason:r,blocks:p,key:k});return true;
    },
    SPC_OFFLINE_BACKUP_PREFIX:'spc_offline_session_backup:',
    fetch:async()=>{fetches++;return {ok:true,status:200,text:async()=>options.body??'{}'};}
  });
  vm.runInContext(source,context);
  const run=expr=>vm.runInContext(expr,context);
  return {
    run, labels, snapshots, storage, notices, timers, get restored(){return restored;}, get openedKey(){return openedKey;}, get fetches(){return fetches;},get reloads(){return reloads;},
    edit(v){value=v;run('markDirty()');},
    async drain(){while(timers.size){assert.ok(ticks<30,'unexpected retry loop');const [id,fn]=timers.entries().next().value;timers.delete(id);await fn();}}
  };
}
test('the 90-request limit keeps the editor in place and coalesces local saves',async()=>{
  const h=fixture();
  h.run('spcCloudGuard.requests = 90'); h.edit('first edit'); await h.drain();
  assert.equal(h.fetches,0); assert.equal(h.reloads,0);
  assert.equal(h.snapshots.at(-1).blocks.nodes[0].value,'first edit');
  assert.equal(h.run('lastSavedGen'),0);
  h.edit('second'); h.edit('latest'); await h.drain();
  assert.equal(h.snapshots.length,2); assert.equal(h.snapshots.at(-1).blocks.nodes[0].value,'latest');
  assert.equal(h.labels.at(-1),'local-pending');assert.equal(h.fetches,0);
  assert.match(h.storage.get('spc_guard_backup_key'),/guard:S:/);
});
test('the existing download cap also switches to durable local saving',async()=>{
  const h=fixture({body:'{"fixture":1}'}); h.run('spcCloudGuard.bytes = 8 * 1024 * 1024 - 1'); h.edit('below the cap');
  await assert.rejects(h.run("sbFetch('synthetic')"),/download safety limit/);
  h.edit('kept after download cap');await h.drain();
  assert.equal(h.fetches,1); assert.equal(h.snapshots.at(-1).blocks.nodes[0].value,'kept after download cap');
});
test('a failed local write never claims saved and does not retry endlessly',async()=>{
  const h=fixture({fail:true}); h.run('spcCloudGuard.requests = 90'); h.edit('keep to export');await h.drain();
  assert.deepEqual(h.snapshots,[]);assert.equal(h.labels.at(-1),'local-error');assert.equal(h.timers.size,0);
  assert.equal(h.run('lastSavedGen'),0);assert.equal(h.storage.size,0);
  await h.run('spcToggleCloud()');assert.equal(h.reloads,0);assert.match(h.notices[0],/Export Offline JSON/);
});
test('completion of an older IndexedDB write does not label newer edits saved',async()=>{
  let release; const gate=new Promise(r=>{release=r;}); let onWrite;
  const started=new Promise(r=>{onWrite=r;});
  const h=fixture({beforeWrite:()=>{onWrite();return gate;}});
  h.edit('old');h.run('spcBlockCloud()');
  const first=h.run('spcWriteLocalSnapshot()');await started;
  h.edit('new');release();await first;
  assert.equal(h.labels.at(-1),'dirty');
  await h.drain();assert.equal(h.snapshots.at(-1).blocks.nodes[0].value,'new');
});
test('reconnect is opt-in and never starts a request itself',async()=>{
  const veto=fixture();veto.run('spcBlockCloud()');veto.edit('local');await veto.drain();
  await veto.run('spcToggleCloud()');assert.equal(veto.reloads,0);assert.equal(veto.storage.size,1);
  const confirm=fixture({confirm:true});confirm.run('spcBlockCloud()');confirm.edit('local');await confirm.drain();
  await confirm.run('spcToggleCloud()');assert.equal(confirm.reloads,1);assert.equal(confirm.fetches,0);
  assert.equal(confirm.storage.size,0);assert.equal(confirm.snapshots.length,1);
});
test('inline-only artwork survives compaction, while hosted art keeps compact references',()=>{
  const h=fixture();const result=h.run("const art='data:image/png;base64,'+'X'.repeat(110000); [compactImagePayload({dataUrl:art}).dataUrl,compactImagePayload({dataUrl:art,url:'https://images.invalid/art'}).dataUrl]");
  assert.ok(result[0].length>100000); assert.equal(result[1],'');
});

test('guard recovery opens the exact backup key and never requests cloud data',async()=>{
  const backup={session:{id:'S',blocks:{nodes:[{value:'locally edited'}]}}};
  const h=fixture({backup});
  await h.run("spcRestoreGuardedSession('fixture-tab:S')");
  assert.equal(h.openedKey,'fixture-tab:S'); assert.equal(h.fetches,0);
  assert.equal(h.restored.skip,true); assert.equal(h.restored.quiet,true);
  assert.deepEqual(JSON.parse(await h.restored.file.text()),backup);
  assert.equal(h.run('spcCloudGuard.blocked'),true);
});
test('missing recovery snapshot does not silently load another session',async()=>{
  const h=fixture();
  await h.run("spcRestoreGuardedSession('missing')");
  assert.equal(h.restored,null);assert.equal(h.fetches,0);
  assert.match(h.notices[0],/could not be opened/);
});

test('reconnect does not clear recovery or reload when a newer edit arrives during its save',async()=>{
  let gate, release, onWrite;
  const h=fixture({confirm:true,beforeWrite:()=>{if(gate){onWrite();return gate;}}});
  h.run('spcBlockCloud()');h.edit('earlier durable edit');await h.drain();
  const key=h.storage.get('spc_guard_backup_key');
  let started=new Promise(r=>{onWrite=r;});
  gate=new Promise(r=>{release=r;});
  h.edit('generation being saved');
  const reconnect=h.run('spcToggleCloud()');
  await started;
  h.edit('newest edit during reconnect');
  release();gate=null;
  await reconnect;
  assert.equal(h.reloads,0);
  assert.equal(h.storage.get('spc_guard_backup_key'),key);
  assert.equal(h.run('spcCloudGuard.blocked'),true);
  assert.equal(h.labels.at(-1),'dirty');
  await h.drain();
  assert.equal(h.snapshots.at(-1).key,key);
  assert.equal(h.snapshots.at(-1).blocks.nodes[0].value,'newest edit during reconnect');
  await h.run('spcToggleCloud()');
  assert.equal(h.reloads,1);
  assert.equal(h.storage.has('spc_guard_backup_key'),false);
  assert.equal(h.fetches,0);
});
