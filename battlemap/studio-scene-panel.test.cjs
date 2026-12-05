const assert=require('node:assert/strict');
const fs=require('node:fs');
const {test}=require('node:test');
const vm=require('node:vm');
const {webcrypto}=require('node:crypto');
const manifest=require('./studio-dungeon-manifest.js');

class Element{
 constructor(tag,text=''){
  this.tag=tag;this.textContent=text;this.children=[];this.dataset={};this.listeners={};this.open=false;
 }
 get isConnected(){return !!this.parentElement?.isConnected||this.tag==='sceneList'}
 getContext(){return {drawImage(){}}}
 append(...nodes){for(const node of nodes){node.parentElement=this;this.children.push(node)}}
 replaceChildren(...nodes){for(const child of this.children)child.parentElement=null;this.children=[];this.append(...nodes)}
 setAttribute(){}
 addEventListener(event,handler){this.listeners[event]=handler}
 querySelectorAll(){
  return this.children.flatMap(child=>[...(child.tag==='details'&&child.open?[child]:[]),...child.querySelectorAll()]);
 }
 closest(){return this.tag==='details'&&!this.open?this:this.parentElement?.closest()}
 showModal(){this.open=true}
 close(){this.open=false;this.listeners.close?.()}
 toggle(open){this.open=open;return this.listeners.toggle?.()}
}

function fixture(){
 const elements=new Map(),storage=new Map(),calls=[],previewCalls=[];
 let catalogVersion=1,physicalX=10;
 const el=id=>{
  if(!elements.has(id))elements.set(id,new Element(id));
  return elements.get(id);
 };
 let version=[1,1],folder='Vault';
 const first={id:'a',name:'Entry',folder,dungeonRunId:'vault',dungeonRoutes:[]};
 const second={id:'b',name:'Hall',folder:'Hall',dungeonRunId:'hall',dungeonRoutes:[]};
 const loose={id:'x',name:'Loose',folder:''};
 let pendingIndex,pendingMap,fail;
 const context=vm.createContext({
  el,document:{createElement:tag=>new Element(tag)},combatText:(tag,text)=>new Element(tag,text),
  catalogButton:(label,onclick)=>Object.assign(new Element('button',label),{onclick}),
  roomProfile:{gm:true,token:'test-room'},roomState:{activeSceneId:'a'},roomApi:'test:',
  currentSceneId:null,roomDraftAttached:false,workspaceVersions:new Map(),dungeonFlowchartWindow:null,
  scenesKey:'scenes',sceneFoldersKey:'folders',scenes:[],sceneFolders:[],nextSessionQueue:[],
  renderSceneRow:scene=>new Element('div',scene.name),preloadQueuedScenes(){},
  sceneMapPreviewPieces:map=>map.pieces,
  renderSceneMapPreview(pieces,size){
   previewCalls.push([pieces[0].x,size]);
   return {canvas:Object.assign(new Element('canvas'),{width:size,height:size}),complete:true};
  },
  window:{BattlemapDungeonManifest:manifest},crypto:webcrypto,TextEncoder,
  ResizeObserver:class{observe(){}disconnect(){}},
  setInterval(){return 1},clearInterval(){},setTimeout,
  localStorage:{getItem:key=>storage.get(key)??null,setItem:(key,value)=>storage.set(key,value),removeItem:key=>storage.delete(key)},
  layoutDungeonFlowchart:run=>({layers:[run.maps],edges:new Map()}),
  async roomRpc(name,args){
   if(name==='saved_scene'){
    calls.push([name,args.requested_scene]);
    assert.equal(args.operation,'load');
    assert.equal(args.ticket,'test-room');
    if(pendingMap)await pendingMap;
    return {scene:{map:{pieces:[{x:physicalX}]}}};
   }
   assert.equal(name,'scene_panel');
   calls.push([args.section,args.folder??args.scene_ids]);
   if(fail)throw fail;
   if(args.section==='index'){
    if(pendingIndex)await pendingIndex;
    return {version,folders:[folder,'Hall'],archived:0,queue:[],dungeons:[{...first,folder},second]};
   }
   if(args.section==='run')return {version,rows:args.scene_ids.includes('a')?[{...first,folder}]:[second]};
   return {version,rows:args.folder===''?[loose]:args.folder===folder?[{...first,folder}]:[]};
  }
 });
 el('sceneSource').onchange=()=>{};
 vm.runInContext(fs.readFileSync(require.resolve('./studio-scene-panel.js'),'utf8'),context);
 const run=code=>vm.runInContext(code,context);
 run('scenePanelAuthorized=roomProfile');
 return {el,run,calls,storage,context,previewCalls,updateMap(x){
  physicalX=x;
  version=[++catalogVersion,1];
 },holdMap(){
  let release;
  pendingMap=new Promise(resolve=>{release=resolve});
  return ()=>{pendingMap=null;release()};
 },holdIndex(){
  let release;
  pendingIndex=new Promise(resolve=>{release=resolve});
  return ()=>{pendingIndex=null;release()};
 },moveFolder(){folder='Moved';version=[2,1]},deny(){fail=Object.assign(Error('Denied'),{kind:'authorization'})}};
}

async function until(condition){
 for(let attempt=0;attempt<50&&!condition();attempt++)await new Promise(resolve=>setTimeout(resolve,5));
 assert.ok(condition());
}

test('cold and warm opens request only index, active run and expanded folders',async()=>{
 const {el,run,calls,storage,holdIndex}=fixture();
 run('openScenesPanel()');
 await until(()=>el('activeDungeonRun').children[0]?.textContent==='Active dungeon · Vault'&&storage.size===1);
 assert.deepEqual(calls.map(([section])=>section),['index','run']);
 const unassigned=el('sceneList').children[0];
 assert.equal(unassigned.children[0].textContent,'Unassigned');
 assert.equal(unassigned.open,false);
 assert.equal(el('dungeonRuns').children[1].open,false);
 await unassigned.toggle(true);
 assert.equal(unassigned.children[1].children[0].textContent,'Loose');
 await unassigned.toggle(false);
 await unassigned.toggle(true);
 assert.equal(calls.filter(([section])=>section==='folder').length,1);

 el('sceneDialog').close();
 const release=holdIndex();
 run('openScenesPanel()');
 await until(()=>el('activeDungeonRun').children[0]?.textContent==='Active dungeon · Vault');
 assert.equal(el('activeDungeonRun').children.some(child=>child.tag==='button'),false);
 release();
 await until(()=>el('sceneList').children.length===3&&el('activeDungeonRun').children.some(child=>child.tag==='button'));
 assert.deepEqual(calls.filter(([section])=>section!=='saved_scene').map(([section])=>section),['index','run','folder','index']);
 assert.equal(el('sceneList').children[0].open,false);
 await el('sceneList').children[0].toggle(true);
 assert.equal(calls.filter(([section])=>section==='folder').length,1);
});

test('folder version, active scene changes and authorization invalidate stale results',async()=>{
 const {el,run,calls,storage,context,moveFolder,deny}=fixture();
 run('openScenesPanel()');
 await until(()=>el('activeDungeonRun').children[0]?.textContent==='Active dungeon · Vault');
 await el('sceneList').children[1].toggle(true);
 moveFolder();
 await run('refreshScenePanel(scenePanelSession,true)');
 assert.deepEqual(el('sceneList').children.map(folder=>folder.children[0].textContent),['Unassigned','Moved','Hall']);
 await el('sceneList').children[1].toggle(true);
 assert.deepEqual(calls.filter(([section])=>section==='folder').map(([,folder])=>folder),['Vault','Moved']);
 context.roomState.activeSceneId='b';
 await run('refreshScenePanel(scenePanelSession,true)');
 assert.equal(el('activeDungeonRun').children[0].textContent,'Active dungeon · Hall');
 context.roomState.activeSceneId=null;
 await run('refreshScenePanel(scenePanelSession,true)');
 assert.equal(el('activeDungeonRun').hidden,true);
 assert.equal(storage.size,0);
 deny();
 await run('refreshScenePanel(scenePanelSession,true)');
 assert.equal(el('sceneDialog').open,false);
 assert.equal(el('sceneList').children.length,0);
});

test('an inactive run is fetched only after expansion when nothing is live',async()=>{
 const {el,run,context,calls}=fixture();
 context.roomState.activeSceneId=null;
 run('openScenesPanel()');
 await until(()=>el('dungeonRuns').children.length===3);
 assert.deepEqual(calls.map(([section])=>section),['index']);
 const runDetails=el('dungeonRuns').children[1];
 assert.equal(runDetails.open,false);
 await runDetails.toggle(true);
 assert.equal(runDetails.children[1].children[0].textContent,'Entry');
 await runDetails.toggle(false);
 await runDetails.toggle(true);
 assert.deepEqual(calls.map(([section])=>section),['index','run']);
});

test('thumbnails are lazy, reuse physical maps and open a dismissible read-only preview',async()=>{
 const {el,run,context,calls,previewCalls,updateMap}=fixture();
 context.roomState.activeSceneId=null;
 run('openScenesPanel()');
 const folders=el('sceneList');
 await until(()=>folders.children.length===3);
 assert.deepEqual(calls,[['index',[]]]);
 assert.deepEqual(previewCalls,[]);
 const thumbnail=()=>folders.children[0].children[1].children[0]?.children[0];
 await folders.children[0].toggle(true);
 await until(()=>thumbnail()?.disabled===false);
 assert.deepEqual(calls,[['index',[]],['folder',''],['saved_scene','x']]);
 assert.deepEqual(previewCalls,[[10,224]]);
 thumbnail().onclick();
 assert.equal(el('sceneMapPreviewDialog').open,true);
 await until(()=>el('sceneMapPreviewImage').children[0]?.tag==='canvas');
 assert.deepEqual(previewCalls,[[10,224],[10,840]]);
 assert.equal(context.currentSceneId,null);
 assert.equal(context.roomState.activeSceneId,null);
 el('sceneMapPreviewClose').onclick();
 assert.equal(el('sceneMapPreviewDialog').open,false);
 assert.equal(el('sceneDialog').open,true);
 await folders.children[0].toggle(false);
 await folders.children[0].toggle(true);
 await until(()=>thumbnail()?.disabled===false);
 assert.equal(calls.filter(([kind])=>kind==='saved_scene').length,1);

 // A new catalog version with identical physical data keeps the cached thumbnail.
 updateMap(10);
 await run('refreshScenePanel(scenePanelSession,true)');
 await folders.children[0].toggle(true);
 await until(()=>thumbnail()?.disabled===false);
 assert.deepEqual(previewCalls,[[10,224],[10,840]]);
 updateMap(50);
 await run('refreshScenePanel(scenePanelSession,true)');
 await folders.children[0].toggle(true);
 await until(()=>thumbnail()?.disabled===false);
 assert.deepEqual(previewCalls,[[10,224],[10,840],[50,224]]);
});

test('verified workspace maps supply thumbnails without another read',async()=>{
 const {el,run,context,calls,previewCalls}=fixture();
 context.roomState.activeSceneId=null;
 context.scenes=[{id:'x',map:{pieces:[{x:20}]}}];
 context.workspaceVersions.set('scenes',1);
 run('openScenesPanel()');
 await until(()=>el('sceneList').children.length===3);
 await el('sceneList').children[0].toggle(true);
 await until(()=>previewCalls.length===1);
 assert.deepEqual(calls,[['index',[]],['folder','']]);
 assert.deepEqual(previewCalls,[[20,224]]);
});

test('collapsing a folder drops in-flight thumbnail rendering',async()=>{
 const {el,run,context,calls,previewCalls,holdMap}=fixture();
 context.roomState.activeSceneId=null;
 const release=holdMap();
 run('openScenesPanel()');
 await until(()=>el('sceneList').children.length===3);
 const folder=el('sceneList').children[0];
 await folder.toggle(true);
 await until(()=>calls.some(([section])=>section==='saved_scene'));
 await folder.toggle(false);
 release();
 await run('scenePanelSession.mapPreviewQueue');
 assert.equal(folder.children[1].children.length,0);
 assert.deepEqual(previewCalls,[]);
});
