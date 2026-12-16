"use strict";

const scenePanelDialog=el('sceneDialog');
const scenePanelCachePrefix='battlemap.activeDungeon.v1.';
const scenePanelMaxAge=5*60*1000;
let scenePanelAuthorized=null;
let scenePanelSession=null;
let scenePanelCacheKey=null;
let activeDungeonObserver=null;
let scenePanelTimer=null;

function resetScenePanel(){
 if(scenePanelCacheKey)try{localStorage.removeItem(scenePanelCacheKey)}catch{}
 scenePanelCacheKey=null;
 scenePanelAuthorized=null;
 scenePanelSession=null;
 closeSceneMapPreview();
 renderActiveDungeonRun(null);
 el('sceneList').replaceChildren();
 el('dungeonRuns').replaceChildren();
 el('archivedSceneList').replaceChildren();
 el('nextSessionQueue').replaceChildren();
 if(scenePanelDialog.open)scenePanelDialog.close();
 if(dungeonFlowchartWindow&&!dungeonFlowchartWindow.closed)dungeonFlowchartWindow.close();
 if(el('dungeonFlowchartDialog').open)el('dungeonFlowchartDialog').close();
}

const panelVersion=value=>JSON.stringify(value);
const scenePanelLocalVersion=()=>panelVersion([
 workspaceVersions.get(scenesKey)??0,workspaceVersions.get(sceneFoldersKey)??0
]);
const scenePanelCurrent=session=>scenePanelSession===session&&roomProfile===session.profile;
const scenePanelVisible=session=>scenePanelCurrent(session)&&scenePanelDialog.open;
const scenePanelSnapshot=()=>JSON.stringify([roomState.activeSceneId,currentSceneId,roomState.sceneId,
 roomDraftAttached,roomState.paused,nextSessionQueue,scenePanelLocalVersion(),scenes.length]);

function localScenePanel(section,{folder,scene_ids}){
 const archived=scenes.filter(scene=>scene.archived);
 const saved=scenes.filter(scene=>!scene.archived);
 if(section==='index')return {
  version:scenes,folders:[...new Set([...sceneFolders,...saved.map(scene=>scene.folder||'')])],
  archived:archived.length,dungeons:[],queue:[]
 };
 return {version:scenes,rows:section==='archive'?archived:
  section==='folder'?saved.filter(scene=>(scene.folder||'')===folder):saved.filter(scene=>scene_ids.includes(scene.id))};
}

function scenePanelRead(session,section,options={}){
 return session.profile?roomRpc('scene_panel',{ticket:session.profile.token,section,...options}):
  Promise.resolve(localScenePanel(section,options));
}

function scenePanelSameVersion(session,data){
 return session.profile?panelVersion(data.version)===session.version:data.version===session.version;
}

function scenePanelEntry(session,section,key,options={}){
 const id=JSON.stringify([section,key]);
 if(session.entries.has(id))return session.entries.get(id);
 const pending=scenePanelRead(session,section,options).then(data=>{
  if(!scenePanelCurrent(session)||!scenePanelSameVersion(session,data)){
   if(scenePanelVisible(session))void refreshScenePanel(session,true);
   throw Error('Scenes changed. Try again.');
  }
  return data.rows;
 }).catch(error=>{
  if(session.entries.get(id)===pending)session.entries.delete(id);
  if(scenePanelVisible(session)&&['authentication','authorization'].includes(error.kind)){
   resetScenePanel();
  }
  throw error;
 });
 session.entries.set(id,pending);
 return pending;
}

function bindScenePanelDetails(details,body,load){
 let revision=0;
 details.addEventListener('toggle',async()=>{
  const request=++revision;
  if(!details.open){
   body.replaceChildren();
   for(const nested of details.querySelectorAll('details[open]'))nested.open=false;
   return;
  }
  if(details.parentElement?.closest('details:not([open])'))return;
  body.replaceChildren(combatText('p','Loading…'));
  try{
   const nodes=await load();
   if(details.open&&request===revision)body.replaceChildren(...nodes);
  }catch(error){
   if(details.open&&request===revision)body.replaceChildren(combatText('p',error.message));
  }
 });
}

const sceneMapPreviewDialog=el('sceneMapPreviewDialog');
let sceneMapPreviewRequest=0;

function closeSceneMapPreview(){
 sceneMapPreviewRequest++;
 if(sceneMapPreviewDialog.open)sceneMapPreviewDialog.close();
 el('sceneMapPreviewImage').replaceChildren();
}

el('sceneMapPreviewClose').onclick=closeSceneMapPreview;
sceneMapPreviewDialog.addEventListener('click',event=>{
 if(event.target===sceneMapPreviewDialog)closeSceneMapPreview();
});
sceneMapPreviewDialog.addEventListener('close',()=>{
 if(!sceneMapPreviewDialog.open){
  sceneMapPreviewRequest++;
  el('sceneMapPreviewImage').replaceChildren();
 }
});

async function showSceneMapPreview(scene,pieces){
 const request=++sceneMapPreviewRequest,body=el('sceneMapPreviewImage');
 el('sceneMapPreviewTitle').textContent=scene.name+' · Map preview';
 body.replaceChildren(combatText('p','Loading preview…'));
 sceneMapPreviewDialog.showModal();
 try{
  const {canvas:image}=await renderSceneMapPreview(pieces,840);
  if(request===sceneMapPreviewRequest&&sceneMapPreviewDialog.open)body.replaceChildren(image);
 }catch{
  if(request===sceneMapPreviewRequest&&sceneMapPreviewDialog.open){
   body.replaceChildren(combatText('p','Map preview unavailable.'));
  }
 }
}

function scenePanelMapSource(session,scene,version){
 if(!session.profile)return scene.map;
 const catalogVersion=JSON.parse(version)[0];
 if(workspaceVersions.get(scenesKey)===catalogVersion){
  if(session.mapCatalogSource!==scenes){
   session.mapCatalogSource=scenes;
   session.mapCatalog=new Map(scenes.map(item=>[item.id,item]));
  }
  return session.mapCatalog.get(scene.id)?.map;
 }
}

function addSceneMapPreview(session,scene,details,row){
 const version=session.version,button=catalogButton('Loading preview…',enqueue);
 button.className='scene-map-thumbnail';
 button.disabled=true;
 row.append(button);
 const visible=()=>scenePanelVisible(session)&&session.version===version&&row.isConnected&&
  details.open&&!details.parentElement?.closest('details:not([open])');
 const cache=session.mapPreviews;
 async function load(){
  if(!visible())return;
  button.disabled=true;
  button.textContent='Loading preview…';
  try{
   let entry=cache.get(scene.id);
   if(!session.profile||entry?.version!==version||!entry.complete){
    const map=scenePanelMapSource(session,scene,version)??(session.profile?
     (await roomRpc('saved_scene',{ticket:session.profile.token,operation:'load',requested_scene:scene.id})).scene?.map:null);
    if(!visible())return;
    if(!map)throw Error('Saved map unavailable.');
    const pieces=sceneMapPreviewPieces(map);
    const floorSource=pieces.floor?.src;
    const signature=JSON.stringify({...pieces,floor:pieces.floor?{...pieces.floor,src:undefined}:null});
    const result=entry?.signature===signature&&entry.pieces.floor?.src===floorSource&&entry.complete?{canvas:entry.thumbnail,complete:true}:
     await renderSceneMapPreview(pieces,224);
    if(!visible())return;
    entry={version,signature,pieces,thumbnail:result.canvas,complete:result.complete};
   }
   cache.delete(scene.id);
   cache.set(scene.id,entry);
   if(cache.size>48)cache.delete(cache.keys().next().value);
   const image=document.createElement('canvas');
   image.width=entry.thumbnail.width;
   image.height=entry.thumbnail.height;
   image.getContext('2d').drawImage(entry.thumbnail,0,0);
   image.setAttribute('aria-hidden','true');
   button.replaceChildren(image);
   button.setAttribute('aria-label','Preview map: '+scene.name);
   button.title='Preview map';
   button.onclick=()=>{
    if(visible())void showSceneMapPreview(scene,entry.pieces);
   };
   button.disabled=false;
  }catch(error){
   if(!visible())return;
   if(['authentication','authorization'].includes(error.kind)){
    resetScenePanel();
    return;
   }
   button.textContent='Retry preview';
   button.disabled=false;
  }
 }
 // Serialize preview work so opening a large folder never starts a burst of scene reads.
 function enqueue(){
  button.disabled=true;
  session.mapPreviewQueue=session.mapPreviewQueue.then(()=>new Promise(resolve=>setTimeout(resolve,0))).then(load);
 }
 enqueue();
}

function renderSceneFolders(session,data){
 const root=el('sceneList'),input=el('sceneFolders');
 const expanded=new Set([...root.querySelectorAll('details[open]')].map(node=>node.dataset.folder));
 const folders=new Map();
 root.replaceChildren();
 input.replaceChildren();
 function add(path){
  if(folders.has(path))return folders.get(path);
  const split=path.lastIndexOf('/');
  const parent=split<0?root:add(path.slice(0,split));
  const details=document.createElement('details'),body=document.createElement('div');
  details.dataset.folder=path;
  details.append(combatText('summary',path?path.slice(split+1):'Unassigned'),body);
  parent.append(details);
  folders.set(path,details);
  if(path){
   const option=document.createElement('option');
   option.value=path;
   input.append(option);
  }
  bindScenePanelDetails(details,body,async()=>{
   const rows=await scenePanelEntry(session,'folder',path,{folder:path});
   if(!scenePanelVisible(session)||!details.open||!details.isConnected||
    details.parentElement?.closest('details:not([open])'))return [];
   return rows.length?rows.map(scene=>{
    const row=renderSceneRow(scene);
    addSceneMapPreview(session,scene,details,row);
    return row;
   }):[combatText('p','No scenes in this folder.')];
  });
  details.open=expanded.has(path);
  return details;
 }
 add('');
 for(const path of data.folders)if(path)add(path);
}

function renderScenePanelQueue(data){
 const queue=el('nextSessionQueue');
 queue.hidden=!roomProfile?.gm;
 queue.replaceChildren();
 if(queue.hidden)return;
 const byId=new Map(data.queue.map(scene=>[scene.id,scene]));
 const list=document.createElement('ol');
 for(const id of nextSessionQueue){
  const scene=byId.get(id);
  if(!scene)continue;
  const row=combatText('li',scene.name+' ');
  row.append(catalogButton('Open',()=>startRoomScene('open',scene)),catalogButton('Remove',()=>toggleQueuedScene(id)));
  list.append(row);
 }
 queue.append(combatText('strong','Next session'),list.children.length?list:combatText('p','Queue scenes from the list below.'));
}

async function scenePanelRun(session,run){
 const rows=await scenePanelEntry(session,'run',run.id,{scene_ids:run.maps.map(scene=>scene.id)});
 const byId=new Map(rows.map(scene=>[scene.id,scene]));
 return {...run,maps:run.maps.map(scene=>byId.get(scene.id)).filter(Boolean),catalog:rows};
}

function renderScenePanelRuns(session,runs,active){
 const container=el('dungeonRuns');
 const open=new Set([...container.querySelectorAll('details[open]')].map(node=>node.dataset.run));
 container.replaceChildren();
 const inactive=runs.filter(run=>run!==active);
 container.hidden=!inactive.length;
 if(container.hidden)return;
 container.append(combatText('h3','Dungeon runs'));
 for(const run of inactive){
  const details=document.createElement('details'),body=document.createElement('div');
  details.dataset.run=run.id;
  details.append(combatText('summary',run.label+' · '+run.maps.length+' '+(run.maps.length===1?'map':'maps')),body);
  bindScenePanelDetails(details,body,async()=>{
   const loaded=await scenePanelRun(session,run);
   return [combatText('p',loaded.maps.map(scene=>scene.name).join(' · ')),
    catalogButton('Open flowchart',()=>showDungeonFlowchart(loaded)),
    ...(session.profile?.gm&&run.id.startsWith('run:')?[catalogButton('Import encounter',()=>window.openEncounterImport(run.id))]:[]),
    catalogButton('Delete dungeon',()=>window.openDungeonDelete(loaded))];
  });
  details.open=open.has(run.id);
  container.append(details);
 }
}

function renderActiveDungeonRun(run,activeId,verified){
 activeDungeonObserver?.disconnect();
 activeDungeonObserver=null;
 const container=el('activeDungeonRun');
 container.replaceChildren();
 container.hidden=!run;
 if(!run)return;
 container.append(combatText('h3','Active dungeon · '+run.label));
 const viewport=document.createElement('div'),graph=document.createElement('div'),canvas=document.createElement('canvas');
 viewport.className='dungeon-flowchart-viewport';
 graph.className='dungeon-flowchart-graph';
 canvas.className='dungeon-flowchart-edges';
 canvas.setAttribute('aria-hidden','true');
 graph.append(canvas);
 viewport.append(graph);
 const catalog=new Map(run.catalog.map(scene=>[scene.id,scene]));
 const {layers,edges}=layoutDungeonFlowchart(run,catalog);
 const cards=new Map();
 for(const layer of layers){
  const row=document.createElement('div');
  row.className='dungeon-flowchart-layer';
  for(const scene of layer){
   const card=document.createElement('div');
   card.className='dungeon-flowchart-card';
   card.append(combatText('strong',scene.name));
   if(scene.id===activeId)card.append(combatText('small','Live'));
   cards.set(scene.id,card);
   row.append(card);
  }
  graph.append(row);
 }
 const paths=document.createElement('details'),list=document.createElement('ul');
 paths.append(combatText('summary','Path details'),list);
 for(const {source,destination,route,reverse} of edges.values()){
  list.append(combatText('li',source.name+(reverse?' ↔ ':' → ')+(destination?.name??'Unavailable map')+' · '+route.name));
 }
 container.append(viewport);
 if(list.children.length)container.append(paths);
 activeDungeonObserver=new ResizeObserver(()=>drawDungeonEdges(graph,canvas,cards,edges));
 activeDungeonObserver.observe(graph);
 if(verified){
  container.append(catalogButton('Open flowchart',()=>showDungeonFlowchart(run)));
  if(roomProfile?.gm&&run.id.startsWith('run:'))container.append(catalogButton('Import encounter',()=>window.openEncounterImport(run.id)));
 }
}

async function renderCachedActiveDungeon(session,activeId){
 if(!activeId||!session.profile||scenePanelAuthorized!==session.profile||!globalThis.crypto?.subtle)return;
 try{
  // A digest scopes the storage to this room session without storing its credential.
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(roomApi+session.profile.token));
  if(!scenePanelVisible(session)||session.activeId!==activeId)return;
  const key=scenePanelCachePrefix+Array.from(new Uint8Array(bytes),byte=>byte.toString(16).padStart(2,'0')).join('');
  scenePanelCacheKey=key;
  if(session.verified)return;
  const saved=JSON.parse(localStorage.getItem(key));
  if(saved?.activeId===activeId&&saved.expires>Date.now()&&
    (!session.version||panelVersion(saved.version)===session.version)&&
    (!workspaceVersions.has(scenesKey)||panelVersion(saved.version)===scenePanelLocalVersion())){
   session.cachedVersion=panelVersion(saved.version);
   renderActiveDungeonRun(saved.run,activeId,false);
  }
 }catch{}
}

async function refreshScenePanel(session,force=false){
 const fingerprint=scenePanelSnapshot();
 if(!force&&session.snapshot===fingerprint&&session.source===scenes&&session.folders===sceneFolders)return;
 session.snapshot=fingerprint;
 session.source=scenes;
 session.folders=sceneFolders;
 const request=++session.request;
 const activeId=roomState.activeSceneId||null;
 if(session.activeId!==activeId||session.localVersion!==scenePanelLocalVersion()){
  if(session.activeId!==undefined&&scenePanelCacheKey)try{localStorage.removeItem(scenePanelCacheKey)}catch{}
  renderActiveDungeonRun(null);
  session.activeId=activeId;
  session.localVersion=scenePanelLocalVersion();
 }
 if(session.rendered!==fingerprint)session.verified=false;
 const cache=session.verified?null:renderCachedActiveDungeon(session,activeId);
 const title=el('sceneStatus');
 try{
  const data=await scenePanelRead(session,'index',{scene_ids:nextSessionQueue});
  if(!scenePanelVisible(session)||session.request!==request)return;
  if(session.cachedVersion&&session.cachedVersion!==panelVersion(data.version)){
   session.cachedVersion=null;
   renderActiveDungeonRun(null);
   if(scenePanelCacheKey)try{localStorage.removeItem(scenePanelCacheKey)}catch{}
  }
  const sameVersion=scenePanelSameVersion(session,data);
  if(!sameVersion){
   closeSceneMapPreview();
   session.entries.clear();
   session.version=session.profile?panelVersion(data.version):data.version;
  }
  if(title.dataset.catalogError){title.textContent='';delete title.dataset.catalogError}
  if(sameVersion&&session.rendered===fingerprint&&session.verified)return;
  session.verified=false;
  renderSceneFolders(session,data);
  renderScenePanelQueue(data);
  const archive=el('archivedScenes');
  archive.hidden=!session.profile||!data.archived;
  if(archive.hidden)archive.open=false;
  el('archivedSceneCount').textContent='Archived scenes ('+data.archived+')';
  if(archive.open)void renderScenePanelArchive(session);
  const runs=window.BattlemapDungeonManifest.listDungeonRuns(data.dungeons);
  const active=activeId&&runs.find(run=>run.maps.some(scene=>scene.id===activeId));
  renderScenePanelRuns(session,runs,active);
  const run=active?await scenePanelRun(session,active):null;
  if(!scenePanelVisible(session)||session.request!==request)return;
  session.verified=true;
  session.rendered=fingerprint;
  renderActiveDungeonRun(run,activeId,true);
  await cache;
  if(!scenePanelVisible(session)||session.request!==request)return;
  if(scenePanelCacheKey)try{
   if(run)localStorage.setItem(scenePanelCacheKey,JSON.stringify({run,activeId,version:data.version,expires:Date.now()+scenePanelMaxAge}));
   else localStorage.removeItem(scenePanelCacheKey);
  }catch{}
 }catch(error){
  if(!scenePanelVisible(session)||session.request!==request)return;
  if(['authentication','authorization'].includes(error.kind)){resetScenePanel();return}
  renderActiveDungeonRun(null);
  title.dataset.catalogError='true';
  title.textContent='Could not load Scenes. '+error.message;
 }
}

let scenePanelArchiveRequest=0;
async function renderScenePanelArchive(session){
 const list=el('archivedSceneList'),request=++scenePanelArchiveRequest;
 if(!el('archivedScenes').open||!scenePanelVisible(session)){list.replaceChildren();return}
 list.replaceChildren(combatText('li','Loading…'));
 try{
  const rows=await scenePanelEntry(session,'archive','');
  if(!scenePanelVisible(session)||request!==scenePanelArchiveRequest)return;
  list.replaceChildren(...rows.map(scene=>{
   const row=combatText('li',scene.folder?scene.folder+' / '+scene.name:scene.name);
   row.append(catalogButton('Restore',()=>setSceneArchived(scene.id,false)));
   return row;
  }));
 }catch(error){
  if(scenePanelVisible(session)&&request===scenePanelArchiveRequest)list.replaceChildren(combatText('li',error.message));
 }
}

el('archivedScenes').addEventListener('toggle',()=>{
 if(scenePanelSession)void renderScenePanelArchive(scenePanelSession);
});

function renderScenes(){
 if(scenePanelSession&&scenePanelDialog.open)void refreshScenePanel(scenePanelSession);
}

scenePanelDialog.addEventListener('close',()=>{
 clearInterval(scenePanelTimer);
 if(!scenePanelDialog.open)closeSceneMapPreview();
 renderActiveDungeonRun(null);
});

function openScenesPanel(){
 if(roomProfile&&!roomProfile.gm||scenePanelDialog.open)return;
 if(!scenePanelSession||scenePanelSession.profile!==roomProfile){
  scenePanelSession={profile:roomProfile,entries:new Map(),request:0,mapPreviews:new Map(),mapPreviewQueue:Promise.resolve()};
 }
 const session=scenePanelSession;
 session.rendered=null;
 session.verified=false;
 for(const id of ['sceneList','dungeonRuns','nextSessionQueue','archivedSceneList'])el(id).replaceChildren();
 el('archivedScenes').open=false;
 el('archivedScenes').hidden=true;
 el('sceneCreation').open=false;
 el('openDungeonManifest').hidden=!roomProfile?.gm;
 el('sceneSource').onchange();
 if(session.profile)preloadQueuedScenes();
 scenePanelDialog.showModal();
 void refreshScenePanel(session,true);
 if(session.profile)scenePanelTimer=setInterval(()=>{
  if(scenePanelVisible(session))void refreshScenePanel(session,true);
 },30000);
}
