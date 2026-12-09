// Local originals and downloaded model files are stored separately from scene JSON.
const miniaturePrefix='battlemap.miniatures.v1/';
const miniatureAssets=new Map(),miniatureAssignments=new Map();
const miniatureFileLimit=24*1024*1024;
const miniatureBaseDefault={shape:'off',pattern:'solid',size:1,color:'#6b4b32',rimColor:'#241b16',ringCount:0,ringWidth:.28,ringColors:['#a54138','#d6ae48','#428baf']};
const miniatureRequests=new Map();
let miniatureWorker=null,miniatureRequestId=0,miniatureEditor=null;
const sharedStandeeBaseCache=new Map();
let sharedStandeeBaseScene='',sharedStandeeBaseFetch=null,sharedStandeeBaseFetchedAt=0,sharedStandeeBaseGeneration=0;
function resetSharedStandeeBaseCache(){sharedStandeeBaseGeneration++;sharedStandeeBaseCache.clear();sharedStandeeBaseScene='';sharedStandeeBaseFetch=null;sharedStandeeBaseFetchedAt=0}

function miniatureBaseSettings(settings){
 const base=settings?.base||{};
 const shape=['off','round','square'].includes(base.shape)?base.shape:'off';
 const pattern=['solid','stone','sand','snow','grass'].includes(base.pattern)?base.pattern:'solid';
 const size=Number(base.size);
 const color=value=>typeof value==='string'&&/^#[\da-f]{6}$/i.test(value)?value.toLowerCase():null;
 return {shape,pattern,size:Number.isFinite(size)?Math.min(1.6,Math.max(.65,size)):1,
  color:color(base.color)||miniatureBaseDefault.color,
  rimColor:color(base.rimColor)||miniatureBaseDefault.rimColor,
  ringWidth:Math.max(.05,Math.min(.5,Number(base.ringWidth)||.28)),
  ringCount:Math.max(0,Math.min(3,Math.trunc(Number(base.ringCount)||0))),
  ringColors:miniatureBaseDefault.ringColors.map((fallback,i)=>color(base.ringColors?.[i])||fallback)};
}
function miniatureBaseFromControls(){
 return miniatureBaseSettings({base:{shape:el('miniatureBaseShape').value,pattern:el('miniatureBasePattern').value,
  size:Number(el('miniatureBaseSize').value)/100,color:el('miniatureBaseColor').value,
  rimColor:el('miniatureBaseRimColor').value,ringCount:Number(el('miniatureBaseRingCount').value),ringWidth:Number(el('miniatureBaseRingWidth').value)/100,
  ringColors:[0,1,2].map(i=>el('miniatureBaseRing'+i).value)}});
}

function sharedStandeeBaseIdentity(token){return token?.characterRoomId||token?.roomId||null}
function sharedStandeeBaseContext(token){return !!(roomState.sceneId&&token?.roomId&&
 (roomProfile?.gm===false||roomProfile?.gm&&roomDraftAttached&&currentSceneId===roomState.sceneId))}
function sharedStandeeBaseKey(identity,index){return identity+'\u0000'+(Number.isInteger(index)?index:0)}
function sharedStandeeBaseLookup(token,index=token?.activeLook??0){
 const identity=sharedStandeeBaseIdentity(token);
 if(!identity)return null;
 return sharedStandeeBaseCache.get(sharedStandeeBaseKey(identity,index))||null;
}
function standeeBaseWithSharedOverride(token,fallback,index=token?.activeLook??0){
 const entry=sharedStandeeBaseLookup(token,index);
 return entry?.loaded&&entry.base?miniatureBaseSettings({base:entry.base}):fallback;
}
function sameMiniatureBase(a,b){return JSON.stringify(a)===JSON.stringify(b)}
function miniatureEditorAppearanceChanged(token){
 const draft=miniatureEditor;
 if(draft?.token!==token)return true;
 return !draft.initialControlState||JSON.stringify(miniatureAppearanceControlState(draft))!==JSON.stringify(draft.initialControlState);
}
function miniatureAppearanceControlState(draft){
 return {enabled:el('miniatureMode').value==='3d',id:draft.id,scale:Number(el('miniatureScale').value)/100,scaleMode:el('miniatureScaleMode').value,
  facing:Number(el('miniatureFacing').value),rotation:miniatureRotationFromControls(),doubleSided:el('miniatureDoubleSided').checked,
  forceOpaque:el('miniatureForceOpaque').checked,stlTarget:Number(el('miniatureStlResolution').value),
  paint:draft.paint||{},edgeStyle:el('miniatureEdgeStyle').value,edgeSmoothing:Number(el('miniatureEdgeSmoothing').value)/100,
  edgeSensitivity:Number(el('miniatureEdgeSensitivity').value)/100,edgeWidth:Number(el('miniatureEdgeWidth').value),
  edgeColor:el('miniatureEdgeColor').value,sculptShade:Number(el('miniatureSculptShade').value)/100,
  finishes:miniatureFinishFromControls()};
}
async function loadSharedStandeeBase(token,index=token?.activeLook??0){
 const identity=sharedStandeeBaseIdentity(token),scene=roomState.sceneId,ticket=roomProfile?.token,key=sharedStandeeBaseKey(sharedStandeeBaseIdentity(token),index);
 if(!identity||!scene||!ticket)return null;
 const cached=sharedStandeeBaseCache.get(key);
 if(cached?.loaded)return cached.base;
 await refreshSharedStandeeBases();
 const refreshed=sharedStandeeBaseCache.get(key);
 if(refreshed?.loaded)return refreshed.base;
 if(roomProfile?.gm!==true&&roomProfile?.gm!==false)return null;
 const generation=sharedStandeeBaseGeneration;
 const result=await roomRpc('standee_base_get',{ticket,requested_scene:scene,object_id:roomProfile?.gm===true?identity:token.roomId,look_index:index});
 if(roomProfile?.token!==ticket||roomState.sceneId!==scene)return null;
 if(generation===sharedStandeeBaseGeneration&&typeof result?.identity==='string'){
  sharedStandeeBaseCache.set(sharedStandeeBaseKey(result.identity,result.lookIndex??index),{identity:result.identity,lookIndex:result.lookIndex??index,base:result.base||null,loaded:true,targeted:true});
  draw('Shared standee base loaded');
 }
 return result?.base||null;
}
function setMiniatureBaseControls(base){
 const value=miniatureBaseSettings({base});
 el('miniatureBaseShape').value=value.shape;el('miniatureBasePattern').value=value.pattern;
 el('miniatureBaseSize').value=String(value.size*100);el('miniatureBaseColor').value=value.color;
 el('miniatureBaseRimColor').value=value.rimColor;el('miniatureBaseRingCount').value=String(value.ringCount);
 el('miniatureBaseRingWidth').value=String(Math.round(value.ringWidth*100));
 value.ringColors.forEach((color,i)=>el('miniatureBaseRing'+i).value=color);
 updateMiniatureEditor();
 return value;
}
async function selectMiniatureBaseLook(token,previousIndex,nextIndex){
 const draft=miniatureEditor;
 if(draft?.token!==token||previousIndex===nextIndex)return;
 const prior=miniatureBaseFromControls();
 draft.baseEdits??=new Map();draft.baseInitials??=new Map();
 draft.baseEdits.set(previousIndex,prior);
 if(draft.baseEdits.has(nextIndex)){
  setMiniatureBaseControls(draft.baseEdits.get(nextIndex));
  draft.baseIndex=nextIndex;
  return;
 }
 const fallback=miniatureBaseSettings({base:artDraft.looks[nextIndex]?.base??draft.initial?.base});
 const cached=sharedStandeeBaseLookup(token,nextIndex),next=cached?.loaded&&cached.base?miniatureBaseSettings({base:cached.base}):fallback;
 setMiniatureBaseControls(next);
 if(!draft.baseInitials.has(nextIndex))draft.baseInitials.set(nextIndex,next);
 draft.baseIndex=nextIndex;
 if(sharedStandeeBaseContext(token)&&!cached?.loaded){
  const request=++draft.baseSelectionSeq|| (draft.baseSelectionSeq=1);
  const ids=['miniatureBaseShape','miniatureBasePattern','miniatureBaseSize','miniatureBaseColor','miniatureBaseRimColor','miniatureBaseRingCount','miniatureBaseRingWidth','miniatureBaseRing0','miniatureBaseRing1','miniatureBaseRing2'];
  for(const id of ids)el(id).disabled=true;
  const shared=await loadSharedStandeeBase(token,nextIndex);
  if(miniatureEditor===draft&&draft.baseSelectionSeq===request&&artDraft?.token===token&&artDraft.index===nextIndex){
   const current=miniatureBaseFromControls();
   if(sameMiniatureBase(current,next)){
    const resolved=shared?miniatureBaseSettings({base:shared}):fallback;
    setMiniatureBaseControls(resolved);draft.baseInitials.set(nextIndex,resolved);
   }
   for(const id of ids)el(id).disabled=false;
  }
 }
}
function changedMiniatureBaseSlots(token,currentIndex){
 const draft=miniatureEditor;
 if(draft?.token!==token)return [];
 const values=new Map(draft.baseEdits||[]);
 values.set(currentIndex,miniatureBaseFromControls());
 return [...values].filter(([index,value])=>draft.baseInitials.has(index)&&!sameMiniatureBase(value,draft.baseInitials.get(index)));
}
function applySharedStandeeBases(rows){
 const next=new Map();
 const liveIdentity=new Set((tokens||[]).map(sharedStandeeBaseIdentity).filter(Boolean));
 const baselineIdentity=new Set((roomBaseline?.tokens||[]).map(sharedStandeeBaseIdentity).filter(Boolean));
 for(const [key,value] of sharedStandeeBaseCache){
  if(value.targeted&&liveIdentity.has(value.identity)&&!baselineIdentity.has(value.identity))next.set(key,value);
 }
 for(const row of rows||[])if(typeof row?.identity==='string'&&Number.isInteger(row.lookIndex))next.set(sharedStandeeBaseKey(row.identity,row.lookIndex),{identity:row.identity,lookIndex:row.lookIndex,base:row.base||null,loaded:true});
 const before=JSON.stringify([...sharedStandeeBaseCache].sort(([a],[b])=>a.localeCompare(b)));
 const after=JSON.stringify([...next].sort(([a],[b])=>a.localeCompare(b)));
 sharedStandeeBaseCache.clear();
 for(const [identity,value] of next)sharedStandeeBaseCache.set(identity,value);
 sharedStandeeBaseFetchedAt=Date.now();
 if(before!==after)draw('Shared standee bases synchronized');
}
async function refreshSharedStandeeBases(force=false){
 const scene=roomState.sceneId,ticket=roomProfile?.token;
 if(!scene||!ticket)return;
 if(sharedStandeeBaseScene!==scene){sharedStandeeBaseScene=scene;sharedStandeeBaseCache.clear();sharedStandeeBaseFetchedAt=0;sharedStandeeBaseFetch=null}
 if(sharedStandeeBaseFetch)return sharedStandeeBaseFetch;
 if(!force&&Date.now()-sharedStandeeBaseFetchedAt<15000)return;
 const generation=++sharedStandeeBaseGeneration;
 const request=roomRpc('standee_base_get',{ticket,requested_scene:scene,object_id:null}).then(result=>{
  if(generation!==sharedStandeeBaseGeneration)return;
  if(roomProfile?.token!==ticket||roomState.sceneId!==scene)return;
  const rows=Array.isArray(result?.appearances)?result.appearances:[];
  applySharedStandeeBases(rows);
 }).catch(error=>console.warn('Shared standee bases unavailable:',error.message)).finally(()=>{if(sharedStandeeBaseFetch===request)sharedStandeeBaseFetch=null});
 sharedStandeeBaseFetch=request;
 return request;
}
async function saveSharedStandeeBase(token,base,index=token?.activeLook??0){
 const scene=roomState.sceneId,ticket=roomProfile?.token,object=token?.roomId;
 if(!scene||!ticket||!object)throw Error('Activate a shared scene before saving this base.');
 const result=await roomRpc('standee_base_set',{ticket,requested_scene:scene,object_id:object,look_index:index,value:base});
 if(roomProfile?.token!==ticket||roomState.sceneId!==scene)throw Error('The scene changed while saving the shared base.');
 sharedStandeeBaseGeneration++;
 sharedStandeeBaseFetch=null;
 if(typeof result?.identity==='string')sharedStandeeBaseCache.set(sharedStandeeBaseKey(result.identity,result.lookIndex??index),{identity:result.identity,lookIndex:result.lookIndex??index,base:result.base||null,loaded:true});
 const hint=sharedStandeeBaseIdentity(token);
 if(hint&&typeof result?.identity==='string'&&hint!==result.identity)sharedStandeeBaseCache.set(sharedStandeeBaseKey(hint,index),{identity:hint,lookIndex:index,base:result.base||null,loaded:true});
 sharedStandeeBaseFetchedAt=0;
 draw('Shared standee base saved');
}

function miniatureAccount(){
 return roomProfile?.name?'account/'+encodeURIComponent(roomProfile.name):'offline';
}
function miniatureAssignmentKey(token){
 const id=token.roomId||token.trackingId;
 return id?miniaturePrefix+miniatureAccount()+'/standee/'+encodeURIComponent(id):null;
}
function miniatureAssetKey(id,settings){
 const prefix=miniaturePrefix+miniatureAccount();
 return settings?.assetRef
  ?prefix+'/shared-decode/'+(roomState.sceneId||'offline')+'/'+settings.assetRef+'/'+(settings.stlTarget||60000)
  :prefix+'/asset/'+id;
}
const miniatureFileTypes=new Map([['glb','model/gltf-binary'],['stl','model/stl'],['zip','application/zip'],['unity3d','application/vnd.unity']]);
const miniatureDownloadQueue=[];
const miniatureParallelDownloads=Number(navigator.deviceMemory)>4?2:1;
let miniatureDecodeQueue=Promise.resolve();
let miniatureDownloads=0,miniatureSceneAbort=new AbortController(),miniatureRetryTimer=null,miniatureRetryAt=Infinity;
function cancelSharedMiniatureLoads(){
 miniatureSceneAbort.abort();
 miniatureSceneAbort=new AbortController();
 clearTimeout(miniatureRetryTimer);
 for(const [key,value] of miniatureAssets)if(key.includes('/shared-decode/')&&value.error)miniatureAssets.delete(key);
 miniatureRetryTimer=null;
 miniatureRetryAt=Infinity;
}
function queueMiniatureDownload(task){
 return new Promise((resolve,reject)=>{
  miniatureDownloadQueue.push({task,resolve,reject});
  drainMiniatureDownloads();
 });
}
function drainMiniatureDownloads(){
 while(miniatureDownloads<miniatureParallelDownloads&&miniatureDownloadQueue.length){
  const {task,resolve,reject}=miniatureDownloadQueue.shift();
  miniatureDownloads++;
  Promise.resolve().then(task).then(resolve,reject).finally(()=>{
   miniatureDownloads--;drainMiniatureDownloads();
  });
 }
}
function sharedMiniatureContext(token){
 const ticket=roomProfile?.token,scene=roomState.sceneId,object=token?.roomId;
 return ticket&&scene&&object?{ticket,scene,object,signal:miniatureSceneAbort.signal}:null;
}
function sameMiniatureContext(context){
 return context&&!context.signal.aborted&&roomProfile?.token===context.ticket&&roomState.sceneId===context.scene;
}
async function requestSharedMiniature(context,ref,file,readBody,kind='model'){
 if(!sameMiniatureContext(context))throw new DOMException('Scene changed','AbortError');
 const type=file&&(kind==='paint'?'application/octet-stream':miniatureFileTypes.get(file.name.split('.').pop().toLowerCase()));
 if(file&&(!type||!file.size||file.size>(kind==='paint'?8388608:miniatureFileLimit)))throw Error(kind==='paint'?'Paint exceeds 8 MiB.':'Choose a supported miniature no larger than 24 MiB.');
 const endpoint=new URL('/functions/v1/battlemap-miniature',roomApi);
 const request=new AbortController();
 const cancel=()=>request.abort();
 const timer=setTimeout(()=>request.abort(new DOMException('The miniature download or upload timed out.','TimeoutError')),60000);
 context.signal.addEventListener('abort',cancel,{once:true});
 try{
  const response=await fetch(endpoint,{method:file?'PUT':'GET',headers:{
   apikey:roomKey,'x-room-ticket':context.ticket,'x-scene-id':context.scene,
   'x-standee-id':context.object,'x-asset-ref':ref,'x-asset-kind':kind,...(file?{'Content-Type':type}:{})
  },body:file,signal:request.signal});
  if(!response.ok){
   const result=await response.json().catch(()=>null);
   throw Object.assign(Error(result?.message||'Shared miniature request failed.'),{status:response.status});
  }
  if(readBody)return await readBody(response);
 }finally{
  clearTimeout(timer);
  context.signal.removeEventListener('abort',cancel);
 }
}
async function uploadSharedMiniaturePaint(context,paint){
 const bytes=StudioMiniaturePaint.encode(paint);
 if(bytes.length===4)return null;
 const digest=await crypto.subtle.digest('SHA-256',bytes);
 const ref=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
 await requestSharedMiniature(context,ref,new Blob([bytes],{type:'application/octet-stream'}),null,'paint');
 return ref;
}
async function readSharedMiniaturePaint(context,ref){
 if(!sameMiniatureContext(context)||!/^[a-f0-9]{64}$/.test(ref))throw Error('Invalid paint context or reference.');
 const cacheKey=miniaturePrefix+miniatureAccount()+'/shared-paint/'+ref;
 async function verify(blob){
  if(!(blob instanceof Blob)||blob.size<4||blob.size>8388608)throw Error('Invalid paint asset size.');
  const bytes=new Uint8Array(await blob.arrayBuffer());
  const digest=await crypto.subtle.digest('SHA-256',bytes);
  if(Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('')!==ref)throw Error('Paint checksum mismatch.');
  return StudioMiniaturePaint.decode(bytes);
 }
 const cached=await savedValue(cacheKey,null);
 if(cached?.file){try{const paint=await verify(cached.file);if(sameMiniatureContext(context))return paint;}catch{}}
 const blob=await requestSharedMiniature(context,ref,null,async response=>{
  if(response.headers.get('Content-Type')?.split(';')[0]!=='application/octet-stream')throw Error('Invalid paint format.');
  return response.blob();
 },'paint');
 const paint=await verify(blob);
 if(!sameMiniatureContext(context))throw new DOMException('Scene changed','AbortError');
 void storeValue(cacheKey,{file:blob},{skipWorkspace:true});
 return paint;
}
async function readSharedMiniature(context,ref){
 if(!sameMiniatureContext(context))throw new DOMException('Scene changed','AbortError');
 const cacheKey=miniaturePrefix+miniatureAccount()+'/shared-file/'+ref;
 const saved=await savedValue(cacheKey,null);
 if(saved?.file instanceof Blob&&saved.file.size<=miniatureFileLimit)return saved.file;
 const file=await requestSharedMiniature(context,ref,null,async response=>{
  const ext=[...miniatureFileTypes].find(([,mime])=>mime===response.headers.get('Content-Type')?.split(';')[0])?.[0];
  if(!ext)throw Error('The shared miniature format is unavailable.');
  const blob=await response.blob();
  if(!blob.size||blob.size>miniatureFileLimit)throw Error('The shared miniature has an invalid size.');
  return new File([blob],ref+'.'+ext,{type:blob.type});
 });
 if(sameMiniatureContext(context))void storeValue(cacheKey,{file},{skipWorkspace:true});
 return file;
}
function miniatureDownloadRetry(delay){
 const at=Date.now()+delay;
 if(at>=miniatureRetryAt)return;
 clearTimeout(miniatureRetryTimer);
 miniatureRetryAt=at;
 miniatureRetryTimer=setTimeout(()=>{
  miniatureRetryTimer=null;miniatureRetryAt=Infinity;
  draw('Retry shared miniatures');
 },delay);
}
const miniatureMigrations=new Map();
let migratingMiniatures=false;
function queueLocalMiniatureMigrations(sceneTokens){
 if(!roomProfile?.gm||!roomDraftAttached||currentSceneId!==roomState.sceneId)return;
 for(const token of sceneTokens){
  if(Object.hasOwn(token,'miniature')||!miniatureAssignmentKey(token))continue;
  const context=sharedMiniatureContext(token);
  if(!context)continue;
  const key=context.scene+'/'+context.object;
  if(!miniatureMigrations.has(key))miniatureMigrations.set(key,{token,context});
 }
 if(!migratingMiniatures)void migrateLocalMiniatures();
}
async function migrateLocalMiniatures(){
 migratingMiniatures=true;
 try{
  for(const [key,entry] of miniatureMigrations){
   const {token,context}=entry;
   if(entry.done||entry.retryAt>Date.now())continue;
   if(!sameMiniatureContext(context)){miniatureMigrations.delete(key);continue;}
   try{
    const settings=await savedValue(miniatureAssignmentKey(token),null)||
     (token.trackingId?await savedValue(miniatureAssignmentKey({trackingId:token.trackingId}),null):null);
    if(!settings?.id){entry.done=true;continue;}
    const saved=await savedValue(miniatureAssetKey(settings.id),null);
    if(!(saved?.file instanceof Blob)){
     entry.done=true;
     message('A saved 3D miniature could not be shared because its original file is missing on this device.');
     continue;
    }
    const ref=settings.id.split('-stl-')[0];
    await requestSharedMiniature(context,ref,saved.file);
    if(!sameMiniatureContext(context))continue;
    const value=StudioMiniatureScene.serialize({...settings,stlTarget:saved.stlTarget},ref);
    await roomRpc('miniature_appearance',{ticket:context.ticket,requested_scene:context.scene,object_id:context.object,value,expected_revision:null});
    entry.done=true;
    void pollRoom();
   }catch(error){
    if(sameMiniatureContext(context)){
     message('Miniature sharing delayed: '+error.message+' Local original kept.');
     if(!error.status||error.status>=500||error.status===429){
      entry.retryAt=Date.now()+roomBackoff(entry.failures=(entry.failures||0)+1,2000);
      setTimeout(()=>{if(!migratingMiniatures&&sameMiniatureContext(context))void migrateLocalMiniatures();},entry.retryAt-Date.now());
     }else entry.done=true;
    }
   }
  }
 }finally{migratingMiniatures=false;}
}
function resetMiniatureWorker(message){
 miniatureWorker?.terminate();miniatureWorker=null;
 for(const request of miniatureRequests.values()){
  request.cleanup();
  request.reject(typeof message==='string'?new Error(message):message);
 }
 miniatureRequests.clear();
}
function decodeStudioMiniature(buffer,filename='',stlTarget=60000,signal){
 // Start each timeout when its model reaches the worker. A slow first model
 // must not use up the time allotted to the next one.
 const job=miniatureDecodeQueue.then(()=>{
  if(signal?.aborted)throw new DOMException('Scene changed','AbortError');
  return decodeOneStudioMiniature(buffer,filename,stlTarget,signal);
 });
 miniatureDecodeQueue=job.catch(()=>{});
 return job;
}
function decodeOneStudioMiniature(buffer,filename,stlTarget,signal){
 if(!miniatureWorker){
  const url=new URL('./studio-miniature-worker.js',document.baseURI);
  url.searchParams.set('build',el('battlemapBuild').textContent.trim());
  miniatureWorker=new Worker(url);
  miniatureWorker.onmessage=({data})=>{
   const request=miniatureRequests.get(data.id);
   if(!request)return;
   miniatureRequests.delete(data.id);
   request.cleanup();
   if(data.error)request.reject(new Error(data.error));
   else request.resolve(data.asset);
  };
  miniatureWorker.onerror=()=>resetMiniatureWorker('The miniature reader could not start.');
 }
 return new Promise((resolve,reject)=>{
  const id=++miniatureRequestId;
  const cancel=()=>resetMiniatureWorker(new DOMException('Scene changed','AbortError'));
  const timer=setTimeout(()=>resetMiniatureWorker(new DOMException('The miniature took too long to decode.','TimeoutError')),90000);
  const cleanup=()=>{clearTimeout(timer);signal?.removeEventListener('abort',cancel);};
  signal?.addEventListener('abort',cancel,{once:true});
  miniatureRequests.set(id,{resolve,reject,cleanup});
  try{miniatureWorker.postMessage({id,buffer,stlTarget,expectStl:/\.stl$/i.test(filename),expectUnity:/\.unity3d$/i.test(filename),expectZip:/\.zip$/i.test(filename)},[buffer])}
  catch(error){cleanup();miniatureRequests.delete(id);reject(error)}
 });
}
function releaseMiniatureBitmaps(asset){
 for(const image of asset?.bitmaps||[])image.close();
}
function cacheStudioMiniature(key,asset){
 const old=miniatureAssets.get(key);
 if(old?.asset===asset)return;
 if(old?.asset)releaseMiniatureBitmaps(old.asset);
 miniatureAssets.set(key,{asset,lastUsed:performance.now()});
}
function collectStudioMiniatures(active){
 const inactive=[...miniatureAssets].filter(([key,entry])=>entry.asset&&!active.has(key))
  .sort(([,a],[,b])=>b.lastUsed-a.lastUsed);
 for(const [key,entry] of inactive.slice(3)){
  releaseMiniatureBitmaps(entry.asset);
  miniatureAssets.delete(key);
 }
}
function loadStudioMiniature(id,settings,token){
 const key=miniatureAssetKey(id,settings),known=miniatureAssets.get(key);
 if(known?.promise)return known.promise;
 if(known?.asset)return Promise.resolve(known.asset);
 if(known?.error&&known.retryAt>Date.now())return Promise.reject(known.error);
 const shared=!!settings?.assetRef;
 const context=shared?sharedMiniatureContext(token):null;
 const load=async()=>{
  const saved=shared?null:await savedValue(key,null);
  const file=shared?await readSharedMiniature(context,settings.assetRef):saved?.file;
  if(!(file instanceof Blob)||file.size>miniatureFileLimit)throw Error('Miniature file is unavailable.');
  if(shared&&!sameMiniatureContext(context))throw new DOMException('Scene changed','AbortError');
  const asset=await decodeStudioMiniature(await file.arrayBuffer(),file.name,shared?settings.stlTarget:saved?.stlTarget,context?.signal);
  if(shared&&!sameMiniatureContext(context)){
   releaseMiniatureBitmaps(asset);
   throw new DOMException('Scene changed','AbortError');
  }
  cacheStudioMiniature(key,asset);
  return asset;
 };
 const promise=(shared?queueMiniatureDownload(load):load()).catch(error=>{
  const failures=(known?.failures||0)+1;
  const delay=roomBackoff(failures,1800);
  if(shared&&!sameMiniatureContext(context))miniatureAssets.delete(key);
  else{
   const retryable=shared&&failures<4&&(!error.status||error.status>=500||error.status===429);
   miniatureAssets.set(key,{error,failures,retryAt:retryable?Date.now()+delay:Infinity});
   if(retryable)miniatureDownloadRetry(delay);
   else if(shared){
    console.warn('Shared miniature could not load:',error.name,error.status||'',error.message);
    message('Showing 2D standee. '+error.message);
   }
  }
  throw error;
 });
 miniatureAssets.set(key,{promise});
 return promise;
}
const normalizedSharedMiniatures=new WeakMap();
function normalizedSharedMiniature(settings){
 if(!settings||typeof settings!=='object'||settings.version!==1||!/^[a-f0-9]{64}$/.test(settings.assetRef))return null;
 if(normalizedSharedMiniatures.has(settings))return normalizedSharedMiniatures.get(settings);
 const number=(value,min,max,fallback)=>typeof value==='number'&&Number.isFinite(value)
  ?Math.max(min,Math.min(max,value)):fallback;
 const normalized={...settings,id:settings.assetRef,enabled:settings.enabled===true,
  scale:number(settings.scale,.25,3,1),facing:number(settings.facing,-180,180,0),
  rotation:[0,1,2].map(i=>number(settings.rotation?.[i],-360,360,0)),
  stlTarget:number(settings.stlTarget,1000,120000,60000),
  edgeSmoothing:number(settings.edgeSmoothing,0,1,.6),edgeSensitivity:number(settings.edgeSensitivity,0,1,.65),
  edgeWidth:number(settings.edgeWidth,0,16,0),sculptShade:number(settings.sculptShade,0,1,.65),
  paint:settings.paint&&typeof settings.paint==='object'&&!Array.isArray(settings.paint)?settings.paint:{}};
 normalizedSharedMiniatures.set(settings,normalized);
 return normalized;
}
const sharedPaintLoads=new WeakMap();
function hydrateSharedMiniaturePaint(settings,token){
 if(!settings?.paintRef)return Promise.resolve(settings?.paint||{});
 const context=sharedMiniatureContext(token);
 if(!context)return Promise.reject(Error('Paint room context unavailable.'));
 const existing=sharedPaintLoads.get(settings);
 if(existing&&existing.context.ticket===context.ticket&&existing.context.scene===context.scene&&existing.context.signal===context.signal&&(!existing.retryAt||existing.retryAt>Date.now()))return existing.promise;
 const promise=queueMiniatureDownload(()=>readSharedMiniaturePaint(context,settings.paintRef)).then(paint=>{
  if(!sameMiniatureContext(context))throw new DOMException('Scene changed','AbortError');
  settings.paint=paint;
  draw('Miniature paint loaded');
  return paint;
 }).catch(error=>{
  if(sharedPaintLoads.get(settings)?.promise===promise){
   sharedPaintLoads.set(settings,{context,promise,retryAt:Date.now()+15000});
   if(sameMiniatureContext(context))miniatureDownloadRetry(15000);
  }
  throw error;
 });
 sharedPaintLoads.set(settings,{context,promise});
 return promise;
}
function sceneMiniatureSettings(token){
 if(Object.hasOwn(token,'miniature')){
  const settings=normalizedSharedMiniature(token.miniature);
  if(settings?.enabled&&settings.paintRef&&(!sharedPaintLoads.has(settings)||sharedPaintLoads.get(settings).retryAt<=Date.now()))void hydrateSharedMiniaturePaint(settings,token).catch(error=>console.warn('Miniature paint unavailable:',error.message));
  if(!settings?.enabled)return null;
  const base=standeeBaseWithSharedOverride(token,settings.base);
  return base===settings.base?settings:{...settings,base};
 }
 const key=miniatureAssignmentKey(token);
 if(!key)return null;
 if(!miniatureAssignments.has(key)){
  miniatureAssignments.set(key,null);
  void savedValue(key,null).then(value=>{
   if(miniatureAssignments.get(key)!==null||!value?.id)return;
   miniatureAssignments.set(key,value);
   draw('Miniature settings loaded');
  });
 }
 const settings=miniatureAssignments.get(key);
 const base=standeeBaseWithSharedOverride(token,settings?.base);
 const effective=settings&&base!==settings.base?{...settings,base}:settings;
 return effective?.enabled?effective:null;
}
function sceneMiniatureAsset(id,assetKey,settings,token){
 const entry=miniatureAssets.get(assetKey);
 if(entry?.asset){
  entry.lastUsed=performance.now();
  return entry.asset;
 }
 if(!entry||entry.retryAt<=Date.now())
  void loadStudioMiniature(id,settings,token).then(()=>draw('Miniature loaded'),()=>{});
 else if(Number.isFinite(entry.retryAt))miniatureDownloadRetry(entry.retryAt-Date.now());
 return null;
}
async function localMiniatureLibrary(){
 const db=await storageReady;
 if(!db)return [];
 const prefix=miniaturePrefix+miniatureAccount()+'/label/';
 return new Promise((resolve,reject)=>{
  const request=db.transaction('saves').objectStore('saves').getAll(IDBKeyRange.bound(prefix,prefix+'\uffff'));
  request.onsuccess=()=>resolve(request.result.sort((a,b)=>a.name.localeCompare(b.name)));
  request.onerror=()=>reject(request.error);
 });
}
function miniatureRotationFromControls(){return ['X','Y','Z'].map(a=>Number(el('miniatureRotation'+a).value));}
const miniatureFinishSliders={
 washStrength:'miniatureWashStrength',
 dryBrushStrength:'miniatureDryBrushStrength',
 zenithalStrength:'miniatureZenithalStrength'
};
const miniatureFinishChoices={
 washTint:'miniatureWashTint',
 dryBrushTint:'miniatureDryBrushTint',
 material:'miniatureMaterialFinish'
};
function miniatureFinishFromControls(){
 const finish={};
 for(const [key,id] of Object.entries(miniatureFinishSliders))finish[key]=Number(el(id).value)/100;
 for(const [key,id] of Object.entries(miniatureFinishChoices))finish[key]=el(id).value;
 return studioMiniatureFinishSettings(finish);
}
function updateMiniatureFinishOutput(input){input.nextElementSibling.value=input.value+'%';}
function setMiniatureFinishControls(value){
 const finish=studioMiniatureFinishSettings(value);
 for(const [key,id] of Object.entries(miniatureFinishSliders)){
  const input=el(id);
  input.value=String(Math.round(finish[key]*100));
  updateMiniatureFinishOutput(input);
 }
 for(const [key,id] of Object.entries(miniatureFinishChoices))el(id).value=finish[key];
}
function miniatureFields(){
 return ['miniatureMode','miniatureLibrary','miniatureFile','miniatureScale','miniatureScaleMode','miniatureFacing','miniatureRotationX','miniatureRotationY','miniatureRotationZ',
  'miniatureBaseShape','miniatureBasePattern','miniatureBaseSize','miniatureBaseColor','miniatureBaseRimColor','miniatureBaseRingCount','miniatureBaseRingWidth','miniatureBaseRing0','miniatureBaseRing1','miniatureBaseRing2','miniatureDoubleSided','miniatureForceOpaque',
  'miniatureFinishPreview',...Object.values(miniatureFinishSliders),...Object.values(miniatureFinishChoices)]
  .map(el);
}
function updateMiniatureEditor(){
 const draft=miniatureEditor;
 if(!draft)return;
 const enabled=el('miniatureMode').value==='3d';
 el('miniatureOptions').hidden=!enabled;
 el('miniatureArtScaleRow').hidden=enabled;
 const base=miniatureBaseFromControls();
 el('miniatureBaseControls').hidden=base.shape==='off';
 el('miniatureBaseRingWidth').closest('label').hidden=!base.ringCount;
 el('miniatureBaseRingWidthValue').textContent=Math.round(base.ringWidth*100)+'%';
 for(let i=0;i<3;i++)el('miniatureBaseRing'+i).closest('label').hidden=i>=base.ringCount;
 el('miniatureBaseSizeValue').value=el('miniatureBaseSizeValue').textContent=`${Math.round(base.size*100)}%`;
 const isStl=!!draft.asset?.sourceTriangles;
 el('miniaturePaintPanel').hidden=el('miniatureFinishing').hidden=!(enabled&&isStl);
 if(!enabled||!draft.asset){
  el('miniaturePreview').hidden=true;
  disposeStudioMiniaturePreview();
  return;
 }
 renderStudioMiniaturePreview(draft.asset,{
  base,modelScale:Number(el('miniatureScale').value)/100,scaleMode:el('miniatureScaleMode').value,footprint:1,
  referenceHeight:standeeArtHeight(draft.token)/S/Math.max(1,draft.token.size||1),paint:draft.paint,
  inspectionDirection:miniatureInspectionDirection(),inspectionIntensity:Number(el('miniatureLampIntensity').value)/100,
  edgeStyle:el('miniatureEdgeStyle').value,edgeSmoothing:Number(el('miniatureEdgeSmoothing').value)/100,
  edgeSensitivity:Number(el('miniatureEdgeSensitivity').value)/100,edgeWidth:Number(el('miniatureEdgeWidth').value),
  edgeColor:el('miniatureEdgeColor').value,sculptShade:Number(el('miniatureSculptShade').value)/100,
  rotation:miniatureRotationFromControls(),doubleSided:el('miniatureDoubleSided').checked,forceOpaque:el('miniatureForceOpaque').checked,
  enhancedFinishes:!isStl||el('miniatureFinishPreview').checked,finishes:isStl?miniatureFinishFromControls():undefined
 });
}
async function openMiniatureEditor(token){
 const panel=el('standeeMiniatures');
 panel.hidden=roomProfile?.gm===false&&!ownsRoomStandee(token);
 if(panel.hidden)return;
 const draft=miniatureEditor={token,asset:null,id:'',file:null,change:0,busy:false};
 el('miniatureFile').value='';
 el('miniaturePaintMode').checked=false;
 el('miniatureFinishing').open=false;
 el('miniatureFinishPreview').checked=true;
 setMiniatureFinishControls();
 el('miniatureStlResolutionRow').hidden=true;
 el('miniatureStlResolution').value='60000';
 el('miniatureMode').value='2d';
 el('miniatureScale').value='100';
 el('miniatureArtScale').value=String(Math.round((artDraft?.token===token?artDraft.looks[artDraft.index]?.artScale:token.looks?.[token.activeLook]?.artScale)||1)*100);
 el('miniatureScaleMode').value='height';
 el('miniatureFacing').value='0';
 for(const a of ['X','Y','Z'])el('miniatureRotation'+a).value='0';
 el('miniatureBaseShape').value=miniatureBaseDefault.shape;
 el('miniatureBasePattern').value=miniatureBaseDefault.pattern;
 el('miniatureBaseSize').value=String(miniatureBaseDefault.size*100);
 el('miniatureBaseColor').value=miniatureBaseDefault.color;
 el('miniatureBaseRimColor').value=miniatureBaseDefault.rimColor;
 el('miniatureBaseRingCount').value='0';
 el('miniatureBaseRingWidth').value='28';
 miniatureBaseDefault.ringColors.forEach((c,i)=>el('miniatureBaseRing'+i).value=c);
 el('miniatureDoubleSided').checked=true;
 el('miniatureForceOpaque').checked=true;
 el('miniatureSculptShade').value='65';el('miniatureEdgeWidth').value='0';el('miniatureEdgeSensitivity').value='65';el('miniatureEdgeSmoothing').value='60';el('miniatureEdgeStyle').value='cel';el('miniatureEdgeColor').value='#202020';
 el('miniaturePreviewRotation').value='0';
 el('miniaturePreviewElevation').value='25';
 el('miniatureStatus').textContent='';
 for(const input of miniatureFields())input.disabled=true;
 updateMiniatureEditor();
 try{
  const [library,settings]=await Promise.all([localMiniatureLibrary(),(Object.hasOwn(token,'miniature')?Promise.resolve(normalizedSharedMiniature(token.miniature)):savedValue(miniatureAssignmentKey(token),null))]);
  if(miniatureEditor!==draft)return;
  if(sharedStandeeBaseContext(token))await refreshSharedStandeeBases();
  if(miniatureEditor!==draft)return;
  const select=el('miniatureLibrary');
  select.replaceChildren(new Option('Choose a saved miniature',''),...library.map(({name,id})=>new Option(name,id)));
  if(settings?.paintRef)await hydrateSharedMiniaturePaint(settings,token);
  if(miniatureEditor!==draft)return;
  draft.initial=settings;
  draft.paint={...(settings?.paint||{})};draft.paintUndo=[];draft.paintRedo=[];
  setMiniatureFinishControls(settings?.finishes);
   const lookIndex=artDraft?.token===token?artDraft.index:token.activeLook??0;
   const sharedBase=sharedStandeeBaseContext(token)?await loadSharedStandeeBase(token,lookIndex):null;
   if(miniatureEditor!==draft)return;
   const base=setMiniatureBaseControls(sharedBase||token.looks?.[lookIndex]?.base||settings?.base);
   draft.baseIndex=lookIndex;draft.baseEdits=new Map();draft.baseInitials=new Map([[lookIndex,base]]);

  if(settings?.id){
   draft.id=settings.id;
   select.value=settings.id;
   el('miniatureMode').value=settings.enabled?'3d':'2d';
   el('miniatureScale').value=String(settings.scale*100);
 el('miniatureScaleMode').value=settings.scaleMode==='footprint'?'footprint':'height';
   el('miniatureFacing').value=String(settings.facing);
   ['X','Y','Z'].forEach((a,i)=>el('miniatureRotation'+a).value=String(settings.rotation?.[i]??0));
   el('miniatureDoubleSided').checked=settings.doubleSided!==false;
   el('miniatureForceOpaque').checked=settings.forceOpaque!==false;
 el('miniatureSculptShade').value=String(Math.round((settings.sculptShade??.65)*100));el('miniatureEdgeWidth').value=String(settings.edgeWidth??0);el('miniatureEdgeSensitivity').value=String(Math.round((settings.edgeSensitivity??.65)*100));el('miniatureEdgeSmoothing').value=String(Math.round((settings.edgeSmoothing??.6)*100));el('miniatureEdgeStyle').value=settings.edgeStyle||'geometric';el('miniatureEdgeColor').value=settings.edgeColor||'#202020';
   if(settings.stlTarget)el('miniatureStlResolution').value=String(settings.stlTarget);
   if(settings.enabled)await chooseStudioMiniature(settings.id);
  }
  draft.initialControlState=miniatureAppearanceControlState(draft);
 }catch(error){
  if(miniatureEditor===draft)el('miniatureStatus').textContent=error.message;
 }finally{
  if(miniatureEditor===draft){
   for(const input of miniatureFields())input.disabled=false;
   updateMiniatureEditor();
  }
 }
}
async function chooseStudioMiniature(id){
 const draft=miniatureEditor;
 if(!draft)return;
 const change=++draft.change;
 draft.id=id;draft.file=null;draft.asset=null;draft.busy=!!id;
 el('miniatureStatus').textContent=id?'Loading miniature…':'';
 updateMiniatureEditor();
 try{
  const shared=draft.initial?.assetRef&&id===draft.initial.id?draft.initial:null;
  const asset=id?await loadStudioMiniature(id,shared,draft.token):null;
  if(miniatureEditor!==draft||change!==draft.change)return;
  draft.asset=asset;
  el('miniatureStlResolutionRow').hidden=!asset?.sourceTriangles;
  el('miniatureStatus').textContent='';
  updateMiniatureEditor();
 }catch(error){
  if(miniatureEditor===draft&&change===draft.change)el('miniatureStatus').textContent=error.message;
 }finally{
  if(change===draft.change)draft.busy=false;
 }
}
async function pickStudioMiniature(file){
 const draft=miniatureEditor;
 if(!draft||!file)return;
 const change=++draft.change;
 draft.busy=true;draft.id='';draft.file=null;draft.asset=null;draft.paint={};draft.paintUndo=[];draft.paintRedo=[];
 el('miniatureStatus').textContent='Reading miniature…';
 updateMiniatureEditor();
 let asset;
 try{
  if(file.size>miniatureFileLimit)throw Error('Choose a ZIP, .unity3d, STL, or GLB no larger than 24 MB.');
  const stl=/\.stl$/i.test(file.name),stlTarget=Number(el('miniatureStlResolution').value);
  draft.sourceFile=file;
  el('miniatureStlResolutionRow').hidden=!stl;
  const raw=await file.arrayBuffer();
  const hash=await crypto.subtle.digest('SHA-256',raw);
  const id=Array.from(new Uint8Array(hash),value=>value.toString(16).padStart(2,'0')).join('')+(stl?'-stl-'+stlTarget:'');
  asset=await decodeStudioMiniature(raw,file.name,stlTarget);
  if(miniatureEditor!==draft||draft.change!==change){releaseMiniatureBitmaps(asset);return}
  const existing=miniatureAssets.get(miniatureAssetKey(id))?.asset;
  if(existing){releaseMiniatureBitmaps(asset);asset=existing}
  else cacheStudioMiniature(miniatureAssetKey(id),asset);
  Object.assign(draft,{id,file,asset,stlTarget});
  if(stl)el('miniatureScaleMode').value='footprint';
  el('miniatureLibrary').value='';
  el('miniatureStatus').textContent=file.name+(asset.sourceTriangles?' · '+asset.sourceTriangles.toLocaleString()+' → '+(asset.primitives[0].indices.length/3).toLocaleString()+' triangles':'');
  updateMiniatureEditor();
 }catch(error){
  if(miniatureEditor===draft&&draft.change===change)el('miniatureStatus').textContent=error.message;
 }finally{
  if(draft.change===change)draft.busy=false;
 }
}
async function saveMiniatureEditor(token){
 const draft=miniatureEditor;
 if(draft?.token!==token)return;
 if(draft.saving)throw Error('The miniature is already being saved.');
 const enabled=el('miniatureMode').value==='3d';
 if(!enabled&&artDraft?.token===token&&!sharedStandeeBaseContext(token)){
  const look=artDraft.looks[artDraft.index];
  look.base=miniatureBaseFromControls();
 }
 if(!enabled&&!draft.initial)return;
 if(draft.busy)throw Error('Wait for the miniature to finish loading.');
 if(enabled&&(!draft.id||!draft.asset))throw Error('Choose a valid 3D miniature.');
 if(!await storageReady)throw Error('Browser storage is unavailable.');
 if(!token.roomId)token.trackingId??=crypto.randomUUID();
 const key=miniatureAssignmentKey(token);
 const settings={id:draft.id,enabled,scale:Number(el('miniatureScale').value)/100,scaleMode:el('miniatureScaleMode').value,facing:Number(el('miniatureFacing').value),
  paint:draft.paint||{},edgeStyle:el('miniatureEdgeStyle').value,edgeSmoothing:Number(el('miniatureEdgeSmoothing').value)/100,edgeSensitivity:Number(el('miniatureEdgeSensitivity').value)/100,edgeWidth:Number(el('miniatureEdgeWidth').value),edgeColor:el('miniatureEdgeColor').value,sculptShade:Number(el('miniatureSculptShade').value)/100,rotation:miniatureRotationFromControls(),base:miniatureBaseFromControls(),doubleSided:el('miniatureDoubleSided').checked,forceOpaque:el('miniatureForceOpaque').checked};
 if(draft.asset?.sourceTriangles||(!draft.asset&&draft.initial?.finishes))settings.finishes=miniatureFinishFromControls();
 if(!Number.isFinite(settings.scale)||settings.scale<.25||settings.scale>3||!Number.isFinite(settings.facing)||Math.abs(settings.facing)>180)
  throw Error('Enter a valid miniature scale and facing offset.');
 const db=await storageReady;
 const id=draft.id;
 const shared=draft.initial?.assetRef&&id===draft.initial.id?draft.initial:null;
 settings.stlTarget=shared?.stlTarget||draft.stlTarget||60000;
 draft.saving=true;
 try{await new Promise((resolve,reject)=>{
  const tx=db.transaction('saves','readwrite');
  const store=tx.objectStore('saves');
  tx.oncomplete=resolve;tx.onabort=tx.onerror=()=>reject(Error('The miniature could not be saved to browser storage.'));
  if(draft.file&&enabled){
   store.put({name:draft.file.name,file:draft.file,stlTarget:draft.stlTarget},miniatureAssetKey(id));
   store.put({name:draft.file.name,id},miniaturePrefix+miniatureAccount()+'/label/'+id);
  }
  if(!shared)store.put(settings,key);
 });
 if(roomProfile?.gm&&roomDraftAttached&&currentSceneId===roomState.sceneId)token.roomId??=token.trackingId||crypto.randomUUID();
 const context=sharedMiniatureContext(token);
 if(context&&(roomProfile?.gm===false||roomDraftAttached&&currentSceneId===context.scene)){
  const ref=shared?.assetRef||id?.split('-stl-')[0];
  if(!ref)throw Error('Choose a miniature file before sharing.');
  if(!shared){
   const saved=draft.file?{file:draft.file}:await savedValue(miniatureAssetKey(id),null);
   if(!(saved?.file instanceof Blob))throw Error('The original miniature file is unavailable on this device.');
   await requestSharedMiniature(context,ref,saved.file);
  }
  if(!sameMiniatureContext(context)||miniatureEditor!==draft)throw Error('The scene changed during miniature save.');
  // Upload paint before publishing its reference.
  if(Object.keys(settings.paint).length){
   settings.paintRef=await uploadSharedMiniaturePaint(context,settings.paint);
   if(!sameMiniatureContext(context)||miniatureEditor!==draft)throw Error('The scene changed during paint upload.');
  }
  const value=StudioMiniatureScene.serialize(settings,ref);
  delete value.base;
  // Shared appearances carry paint by reference; local editor settings retain the dictionary.
  delete value.paint;
  if(roomProfile?.gm===false){
   await roomRpc('miniature_appearance',{ticket:context.ticket,requested_scene:context.scene,object_id:context.object,value,expected_revision:roomRevision});
   await pollRoom();
  }else{
   token.miniature=value;
   scheduleRoomPatch();
  }
 }
 miniatureAssignments.set(key,settings);
 }finally{draft.saving=false;}
}
function closeMiniatureEditor(){
 miniatureEditor=null;
 el('miniaturePreview').hidden=true;
 disposeStudioMiniaturePreview();
}

el('miniatureMode').addEventListener('change',()=>{
 if(el('miniatureMode').value==='3d'&&miniatureEditor?.id&&!miniatureEditor.asset&&!miniatureEditor.busy)
  void chooseStudioMiniature(miniatureEditor.id);
 updateMiniatureEditor();
});
el('miniatureLibrary').addEventListener('change',event=>void chooseStudioMiniature(event.target.value));
el('miniatureStlResolution').addEventListener('change',async()=>{
 const draft=miniatureEditor;
 if(!draft)return;
 try{
  const file=draft.sourceFile||(draft.initial?.assetRef&&draft.id===draft.initial.id
   ?await readSharedMiniature(sharedMiniatureContext(draft.token),draft.initial.assetRef)
   :(await savedValue(miniatureAssetKey(draft.id),null))?.file);
  if(file&&miniatureEditor===draft)await pickStudioMiniature(file);
 }catch(error){
  if(miniatureEditor===draft)el('miniatureStatus').textContent=error.message;
 }
});
el('miniatureSculptShade').addEventListener('input',updateMiniatureEditor);
for(const id of Object.values(miniatureFinishSliders)){
 el(id).addEventListener('input',event=>{
  updateMiniatureFinishOutput(event.currentTarget);
  updateMiniatureEditor();
 });
}
for(const id of Object.values(miniatureFinishChoices))el(id).addEventListener('input',updateMiniatureEditor);
el('miniatureFinishPreview').addEventListener('change',updateMiniatureEditor);
el('miniatureScale').addEventListener('input',updateMiniatureEditor);
el('miniatureArtScale').addEventListener('input',()=>{const look=artDraft?.token===miniatureEditor?.token?artDraft.looks[artDraft.index]:null;if(look)look.artScale=Number(el('miniatureArtScale').value)/100;draw()});
el('miniatureScaleMode').addEventListener('change',updateMiniatureEditor);
el('miniatureBaseRingWidth').addEventListener('input',updateMiniatureEditor);
el('miniatureFile').addEventListener('change',event=>void pickStudioMiniature(event.target.files[0]));
for(const id of ['miniaturePreviewRotation','miniaturePreviewElevation'])
 el(id).addEventListener('input',updateMiniatureEditor);
for(const id of ['miniatureBaseSize','miniatureBaseColor','miniatureBaseRimColor','miniatureBaseRing0','miniatureBaseRing1','miniatureBaseRing2'])
 el(id).addEventListener('input',updateMiniatureEditor);
for(const id of ['miniatureRotationX','miniatureRotationY','miniatureRotationZ','miniatureBaseShape','miniatureBaseRingCount','miniatureDoubleSided','miniatureForceOpaque'])
 el(id).addEventListener('change',updateMiniatureEditor);
el('miniatureBasePattern').addEventListener('change',updateMiniatureEditor);

const miniatureDrop=el('miniatureDrop');
miniatureDrop.addEventListener('dragover',event=>{
 if(!event.dataTransfer.types.includes('Files'))return;
 event.preventDefault();
 miniatureDrop.classList.add('is-dragging');
});
miniatureDrop.addEventListener('dragleave',event=>{
 if(!miniatureDrop.contains(event.relatedTarget))miniatureDrop.classList.remove('is-dragging');
});
miniatureDrop.addEventListener('drop',event=>{
 event.preventDefault();
 miniatureDrop.classList.remove('is-dragging');
 if(el('miniatureFile').disabled)return;
 const {files}=event.dataTransfer;
 if(files.length===1)void pickStudioMiniature(files[0]);
 else if(files.length>1)el('miniatureStatus').textContent='Drop one miniature file at a time.';
});

let miniaturePaintDragging=false;
function miniaturePaintCheckpoint(d){
 (d.paintUndo??=[]).push({...d.paint});if(d.paintUndo.length>20)d.paintUndo.shift();d.paintRedo=[];
}
function miniaturePaintAt(event){
 const d=miniatureEditor;if(!d?.asset?.sourceTriangles||!el('miniaturePaintMode').checked)return;
 const tool=el('miniaturePaintTool').value,diameter=Number(el('miniaturePaintDiameter').value);
 let faces=studioMiniaturePaintPick(event,['brush','erase'].includes(tool)&&diameter>1?diameter/2:0);if(!faces.length)return;
 if(tool==='sample'){el('miniaturePaintColor').value=d.paint?.[faces[0]]||'#7a7a7a';return;}
 if(tool==='fill')faces=studioMiniaturePaintRegion(d.asset,faces[0],Number(el('miniaturePaintAngle').value),d.paint,Number(el('miniatureFillRange').value),el('miniatureFillCleanup').checked);
 const paint={...d.paint};for(const face of faces){if(tool==='erase')delete paint[face];else paint[face]=el('miniaturePaintColor').value;}
 d.paint=paint;updateMiniatureEditor();
}
el('miniaturePreview').addEventListener('pointerdown',event=>{
 const d=miniatureEditor;if(!el('miniaturePaintMode').checked||!d?.asset?.sourceTriangles)return;
 event.preventDefault();const tool=el('miniaturePaintTool').value;
 if(tool!=='sample')miniaturePaintCheckpoint(d);
 miniaturePaintDragging=['brush','erase'].includes(tool);
 if(miniaturePaintDragging)el('miniaturePreview').setPointerCapture(event.pointerId);
 miniaturePaintAt(event);
});
el('miniaturePreview').addEventListener('pointermove',event=>{if(miniaturePaintDragging)miniaturePaintAt(event);});
for(const name of ['pointerup','pointercancel','lostpointercapture'])el('miniaturePreview').addEventListener(name,()=>miniaturePaintDragging=false);
el('miniaturePaintDiameter').addEventListener('input',()=>el('miniaturePaintDiameterValue').textContent=el('miniaturePaintDiameter').value+' px');
el('miniaturePaintUndo').addEventListener('click',()=>{const d=miniatureEditor;if(d?.paintUndo?.length){(d.paintRedo??=[]).push({...d.paint});d.paint=d.paintUndo.pop();updateMiniatureEditor();}});
el('miniaturePaintRedo').addEventListener('click',()=>{const d=miniatureEditor;if(d?.paintRedo?.length){(d.paintUndo??=[]).push({...d.paint});d.paint=d.paintRedo.pop();updateMiniatureEditor();}});
el('miniaturePaintClear').addEventListener('click',()=>{const d=miniatureEditor;if(d){miniaturePaintCheckpoint(d);d.paint={};updateMiniatureEditor();}});
el('miniaturePaintAll').addEventListener('click',()=>{const d=miniatureEditor;if(!d?.asset?.sourceTriangles)return;miniaturePaintCheckpoint(d);const color=el('miniaturePaintColor').value;d.paint=Object.fromEntries(Array.from({length:d.asset.primitives[0].indices.length/3},(_,i)=>[i,color]));updateMiniatureEditor();});

function miniatureInspectionDirection(){const a=Number(el('miniatureLampAzimuth').value)*Math.PI/180,e=Number(el('miniatureLampElevation').value)*Math.PI/180;return [Math.cos(a)*Math.cos(e),Math.sin(a)*Math.cos(e),Math.sin(e)];}
for(const id of ['miniatureLampAzimuth','miniatureLampElevation','miniatureLampIntensity'])el(id).addEventListener('input',updateMiniatureEditor);

for(const id of ['miniatureEdgeWidth','miniatureEdgeColor','miniatureEdgeSensitivity','miniatureEdgeSmoothing','miniatureEdgeStyle'])el(id).addEventListener('input',updateMiniatureEditor);
