const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'studio-interactions.js'),'utf8');
const start=source.indexOf('async function appendImportedScene('),end=source.indexOf('\n// Persist the working catalog scene',start);
assert.ok(start>=0&&end>start);
function harness(responses,{version=9,refresh=null}={}){
 const status={},button={},calls=[],old={id:'existing',map:{pieces:[]}},context=vm.createContext({
  savingScenes:false,roomProfile:{gm:true,token:'test-gm'},workspaceLoad:Promise.resolve(),workspaceQueue:Promise.resolve(),
  scenes:[old],scenesKey:'scene-key',workspaceVersions:new Map([['scene-key',version]]),structuredClone,
  setTimeout:fn=>{fn();return 0},el:id=>id==='sceneStatus'?status:button,
  roomRpc:async(name,args)=>{calls.push({name,args});const r=responses.shift();if(r instanceof Error)throw r;return r},
  readWorkspace:async()=>{if(!refresh)throw Error('refresh unavailable');return refresh},
  applyWorkspaceCatalog:r=>{context.scenes=r.scenes;context.workspaceVersions.set('scene-key',r.version);return true},
  renderScenes(){},storeValue:async()=>true
 });
 vm.runInContext(source.slice(start,end),context);
 return {context,calls,old,status,button,run:scene=>context.appendImportedScene(scene)};
}
const scene=()=>({id:'new',name:'New',published:false,map:{pieces:[],areas:[],tokens:[{miniature:{paint:{large:'data'},modelId:'ref'}}]}});
test('append sends only imported scene, strips inline paint and retains existing scene',async()=>{
 const h=harness([{catalogVersion:10,revision:1,created:true}]);
 const value=scene();assert.equal(await h.run(value),true);assert.equal(h.calls.length,1);
 assert.equal(h.calls[0].name,'saved_scene');assert.equal(h.calls[0].args.operation,'create');
 assert.equal(h.calls[0].args.requested_scene,'new');
 assert.equal(h.calls[0].args.payload.map.tokens[0].miniature.paint,undefined);
 assert.ok(value.map.tokens[0].miniature.paint);
 assert.equal(h.context.scenes[0],h.old);assert.equal(h.context.scenes.length,2);
 assert.equal(h.context.workspaceVersions.get('scene-key'),10);
 assert.equal(h.button.disabled,false);
});
test('lost response retries same ID; idempotent acknowledgment reconciles catalog',async()=>{
 const err=Object.assign(Error('timeout'),{transient:true});
 const h=harness([err,{catalogVersion:10,revision:1,created:false}],{refresh:{version:10,scenes:[{id:'existing'},{id:'new'}]}});
 await h.run(scene());assert.equal(h.calls.length,2);
 assert.equal(h.calls[0].args.requested_scene,h.calls[1].args.requested_scene);
 assert.equal(h.context.scenes.length,2);assert.equal(h.context.workspaceVersions.get('scene-key'),10);
});
test('concurrent writes and failed refresh do not advance stale catalog version',async()=>{
 const h=harness([{catalogVersion:12,revision:1,created:true}]);
 await h.run(scene());assert.equal(h.context.scenes.length,2);
 assert.equal(h.context.workspaceVersions.get('scene-key'),9);
});
test('failed append preserves existing catalog',async()=>{
 const h=harness([Error('Sign in as GM')]);
 await assert.rejects(h.run(scene()),/Sign in as GM/);assert.equal(h.context.scenes.length,1);
 assert.equal(h.context.workspaceVersions.get('scene-key'),9);assert.equal(h.button.disabled,false);
});
