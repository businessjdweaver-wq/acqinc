/* Tactical exploration groundwork v1.500.
   Loaded in Studio shared scope; does not affect the existing fog renderer. */
const tacticalDiscoveryVersion=1;
const tacticalDiscoveryPrefix='battlemap.tacticalDiscovery.v1:';
let tacticalDiscoveryCache={key:null,value:null};
let tacticalLastRecorded=null;
let tacticalStorageError='';
let tacticalPreviousCenters=new Map();
const tacticalTeleportPending=new Set();
let tacticalDbPromise=null;
function tacticalDatabase(){
 if(!('indexedDB' in window))return Promise.reject(new Error('IndexedDB unavailable'));
 if(!tacticalDbPromise)tacticalDbPromise=new Promise((resolve,reject)=>{
  const request=indexedDB.open('battlemap-tactical-discovery',1);
  request.onupgradeneeded=()=>request.result.createObjectStore('exploration');
  request.onsuccess=()=>resolve(request.result);
  request.onerror=()=>reject(request.error);
 });
 return tacticalDbPromise;
}
async function tacticalDatabaseLoad(key){
 try{
  const db=await tacticalDatabase();
  return await new Promise((resolve,reject)=>{
   const req=db.transaction('exploration','readonly').objectStore('exploration').get(key);
   req.onsuccess=()=>resolve(req.result);
   req.onerror=()=>reject(req.error);
  });
 }catch(error){console.warn('Tactical IndexedDB read failed',error);return null}
}
async function tacticalDatabaseSave(key,value){
 try{
  const db=await tacticalDatabase();
  await new Promise((resolve,reject)=>{
   const transaction=db.transaction('exploration','readwrite');
   transaction.objectStore('exploration').put(value,key);
   transaction.oncomplete=resolve;
   transaction.onerror=()=>reject(transaction.error);
   transaction.onabort=()=>reject(transaction.error);
  });
  tacticalStorageError='';
 }catch(error){tacticalStorageError=error?.name||'IndexedDB unavailable';console.warn('Tactical IndexedDB write failed',error)}
}
let tacticalLoadedKeys=new Set();
function tacticalFogRevision(){return Number(areas.find(a=>a.shape==='appearance')?.appearance?.fogRevision)||0;}
function tacticalDiscoveryKey(){
 // A distinct key for each scene and account. Server-synchronized party-wide
 // discovery requires a separate authorized endpoint in a later version.
 const scene=requestedRoomScene||roomState?.sceneId||currentSceneId;
 const account=roomProfile?.name;
 return scene&&account?tacticalDiscoveryPrefix+encodeURIComponent(String(scene))+':'+encodeURIComponent(String(account))+':fog'+tacticalFogRevision():null;
}
function tacticalReadDiscovery(){
 const key=tacticalDiscoveryKey();
 if(!key)return {v:tacticalDiscoveryVersion,topology:'',cells:[]};
 if(tacticalDiscoveryCache.key===key&&tacticalDiscoveryCache.value)return tacticalDiscoveryCache.value;
 let value;
 try{value=JSON.parse(localStorage.getItem(key)||'null')}catch{}
 if(!value||value.v!==tacticalDiscoveryVersion||!Array.isArray(value.cells))
  value={v:tacticalDiscoveryVersion,topology:'',cells:[]};
 tacticalDiscoveryCache={key,value};
 if(!tacticalLoadedKeys.has(key)){
  tacticalLoadedKeys.add(key);
  void tacticalDatabaseLoad(key).then(saved=>{
   if(!saved||saved.v!==tacticalDiscoveryVersion||!Array.isArray(saved.cells))return;
   if(tacticalDiscoveryKey()!==key)return;
   const current=tacticalDiscoveryCache.key===key?tacticalDiscoveryCache.value:null;
   const topology=tacticalTopologyVersion();
   if(saved.topology!==topology)return;
   const cells=[...new Set([...(current?.topology===topology?current.cells:[]),...saved.cells])];
   const walls={...(saved.walls||{}),...(current?.topology===topology?current.walls||{}:{})};
   tacticalDiscoveryCache={key,value:{v:tacticalDiscoveryVersion,topology,cells,walls}};
   tacticalMapRender();
  });
 }
 return value;
}
function tacticalDiscoveryCell(point){
 if(!Array.isArray(point)||point.length<3||!point.slice(0,3).every(Number.isFinite))return null;
 return [Math.floor(point[0]),Math.floor(point[1]),Math.floor(point[2])].join(',');
}
function tacticalKnownAt(point){
 const cell=tacticalDiscoveryCell(point);
 if(!cell)return false;
 const state=tacticalReadDiscovery();
 return state.topology===tacticalTopologyVersion()&&state.cells.includes(cell);
}
function tacticalRecordExplored(points,blockers=visionBlockers(),visibilityVerified=false,wallUpdates={}){
 const key=tacticalDiscoveryKey();
 // GM preview and unauthenticated clients must not add to player memory.
 if(!key||roomProfile?.gm!==false||!Array.isArray(points))return 0;
 const topology=tacticalTopologyVersion(),old=tacticalReadDiscovery();
 // A changed wall layout starts a fresh discovery epoch. Do not reuse old cells.
 const known=new Set(old.topology===topology?old.cells:[]);
 let added=0;
 for(const point of points){
  const cell=tacticalDiscoveryCell(point);
  if(!cell||known.has(cell))continue;
  // The diagnostic flood-fill is not defined for scenes without opaque
  // boundaries or outside its 24k-cell budget. It cannot gate discovery;
  // the authoritative per-point visibility test below does that.
  // A valid ray is required even through an open portal. We remember only
  // directly observed sampled cells, never every cell in a connected region.
  if(!visibilityVerified&&!playerCanSeePoint(point,blockers))continue;
  known.add(cell);added++;
  if(known.size>=12000)break;
 }
 const walls={...(old.topology===topology?old.walls||{}:{}),...wallUpdates};
 if(added||Object.keys(wallUpdates).length||old.topology!==topology){
  const value={v:tacticalDiscoveryVersion,topology,cells:[...known],walls};
  tacticalDiscoveryCache={key,value};tacticalLastRecorded={key,value};
  void tacticalDatabaseSave(key,value);
  try{localStorage.setItem(key,JSON.stringify(value));tacticalStorageError=''}
  catch(error){
   tacticalStorageError=error?.name||'storage unavailable';
   // Reclaim only obsolete tactical-map records, never unrelated app data.
   if(error?.name==='QuotaExceededError'){
    try{
     const obsolete=[];
     for(let i=0;i<localStorage.length;i++){
      const item=localStorage.key(i);
      if(item?.startsWith(tacticalDiscoveryPrefix)&&item!==key)obsolete.push(item);
     }
     for(const item of obsolete)localStorage.removeItem(item);
     if(obsolete.length){localStorage.setItem(key,JSON.stringify(value));tacticalStorageError=''}
    }catch(retryError){tacticalStorageError=retryError?.name||'storage unavailable'}
   }
   if(tacticalStorageError)console.warn('Tactical discovery remains in memory only:',tacticalStorageError);
  }
 }
 return added;
}
function tacticalExplorationAt(point,blockers=visionBlockers()){
 if(tacticalVisibilityAt(point,blockers)==='visible')return 'visible';
 return tacticalKnownAt(point)?'explored':'unknown';
}

/* Observe a small neighborhood around owned standees and active remote
   vision proxies. Called after an authoritative scene snapshot, never from
   the drawing loop. All samples are individually ray-checked. */
let tacticalScanTimer=null,tacticalScanSignature='',tacticalScanStatus='Waiting for player scene';
function tacticalScheduleScan(){
 if(roomProfile?.gm!==false||!(requestedRoomScene||roomState?.sceneId)){tacticalScanStatus='No player scene selected';return;}
 const observers=visionObservers(tokens).filter(t=>ownsRoomStandee(t)&&!t.incognito&&!t.conditions?.includes('dead')&&(!t.conditions?.includes('blinded')||t.blindsight>0));
 const centers=[...observers.map(standeeVisionBase),...spellEyes()];
 // Sample only short, continuous standee movements. Large jumps (including
 // teleportation and scene changes) must never reveal the intervening route.
 const epoch=[requestedRoomScene||roomState.sceneId,tacticalFogRevision(),tacticalTopologyVersion()].join('|');
 const scanCenters=[];
 const nextCenters=new Map();
 observers.forEach((observer,i)=>{
  const current=centers[i],id=String(observer.roomId);
  const previous=tacticalPreviousCenters.get(id);
  const teleporting=tacticalTeleportPending.has(id);
  if(previous&&teleporting&&Math.hypot(current[0]-previous.point[0],current[1]-previous.point[1])>0)tacticalTeleportPending.delete(id);
  nextCenters.set(id,{epoch,point:current});
  if(previous?.epoch===epoch){
   const a=previous.point,dist=Math.hypot(current[0]-a[0],current[1]-a[1]);
   if(dist>0&&!teleporting&&Math.abs(current[2]-a[2])<.5){
    const steps=Math.min(240,Math.ceil(dist*2));
    for(let j=1;j<steps;j++)scanCenters.push([
     a[0]+(current[0]-a[0])*j/steps,
     a[1]+(current[1]-a[1])*j/steps,
     a[2]+(current[2]-a[2])*j/steps]);
   }
  }
 });
 tacticalPreviousCenters=nextCenters;
 // Keep teleport markers until the corresponding standee position changes.
 const signature=[requestedRoomScene||roomState.sceneId,tacticalFogRevision(),tacticalTopologyVersion(),...centers.map(p=>p.join(',')),...observers.map(t=>[t.roomId,t.vision,t.darkvision,t.torch,t.torchBright,t.torchDim].join(':')),JSON.stringify(areas.filter(a=>a.shape==='opening')),JSON.stringify(sceneWallPaths().map(w=>w.openings))].join('|');
 if(signature===tacticalScanSignature&&tacticalReadDiscovery().topology===tacticalTopologyVersion())return;
 tacticalScanStatus=centers.length?'Scanning '+centers.length+' vision source(s)':'No controlled vision sources';
 tacticalScanSignature=signature;
 clearTimeout(tacticalScanTimer);
 tacticalScanTimer=setTimeout(()=>{
  if(roomProfile?.gm!==false||!(requestedRoomScene||roomState?.sceneId)){tacticalScanStatus='Scan aborted: no selected scene';return}
  const samples=[];
  // Search the entire potentially visible footprint, not merely neighboring
  // squares. Authoritative line-of-sight and lighting checks still gate every
  // candidate, so this does not grant vision through walls or darkness.
  for(const [x,y,z] of [...centers.slice(0,12),...scanCenters.filter((_,i)=>i%4===0).slice(0,12)]){
   const radius=12; // 60 feet at five feet per grid square
   samples.push([x,y,z]);
   for(let dx=-radius;dx<=radius;dx++)for(let dy=-radius;dy<=radius;dy++){
    if(dx*dx+dy*dy>radius*radius)continue;
    samples.push([Math.floor(x)+dx+.5,Math.floor(y)+dy+.5,z]);
   }
  }
  try{
   const blockers=visionBlockers();
   const knownState=tacticalReadDiscovery(),topology=tacticalTopologyVersion();
   const alreadyKnown=new Set(knownState.topology===topology?knownState.cells:[]);
   const unique=new Map();
   for(const point of samples){
    const cell=tacticalDiscoveryCell(point);
    if(cell&&!alreadyKnown.has(cell)&&!unique.has(cell))unique.set(cell,point);
   }
   const candidates=[...unique.values()].filter(p=>playerCanSeePoint(p,blockers));
   tacticalScanStatus='Sources '+centers.length+' · samples '+samples.length+' · new candidates '+unique.size+' · visible '+candidates.length;
   const wallUpdates=tacticalObserveWalls(centers,blockers,knownState,topology);
   const added=tacticalRecordExplored(candidates,blockers,true,wallUpdates);
   tacticalScanStatus+=' · added '+added+' · stored '+tacticalMapCells().length;
   tacticalMapRender();
  }catch(error){tacticalScanStatus='Scan error: '+error.message;console.warn('Tactical discovery scan failed',error)}
 },100);
}

/* Deliberately sparse tactical map: only sight-verified sampled squares are
   drawn. Never copy the full scene canvas, geometry, enemy tokens or fog. */
let tacticalMapWindow=null,tacticalMapRefresh=null;
const tacticalMapViews=new WeakMap();
function tacticalMapCells(){
 const state=tacticalReadDiscovery(),topology=tacticalTopologyVersion();
 if(state.topology===topology)return state.cells;
 // A topology mismatch must never expose previously discovered rooms.
 return [];
}
// Discover short boundary segments only from a directly visible adjacent sample.
function tacticalObserveWalls(centers,blockers,state,topology){
 const updates={},known=state.topology===topology?state.walls||{}:{};
 let candidates=0,observed=0;const knownCount=Object.keys(known).length;let addedCount=0;
 const emit=(a,b,z,kind,offset=.06)=>{
  const length=Math.hypot(b[0]-a[0],b[1]-a[1]);
  if(length<.001)return;
  const nx=-(b[1]-a[1])/length,ny=(b[0]-a[0])/length;
  const count=Math.ceil(length);
  for(let i=0;i<count;i++){
   const p=wallLerp(a,b,i/count),q=wallLerp(a,b,(i+1)/count),m=wallLerp(p,q,.5);
   for(const level of new Set(centers.map(c=>Math.floor(c[2])))){
    if(Math.abs(level-z)> .99||!centers.some(c=>Math.floor(c[2])===level&&Math.hypot(c[0]-m[0],c[1]-m[1])<=12))continue;
    const key=[level,...p,...q].map(v=>Math.round(v*1000)/1000).join(',');
    if(known[key]?.kind===kind)continue;
    if(knownCount+addedCount>=12000&&!known[key])continue;
    candidates++;
    if(![-1,1].some(side=>[offset,offset+.15].some(gap=>playerCanSeePoint([m[0]+nx*gap*side,m[1]+ny*gap*side,level],blockers))))continue;
    observed++;if(!known[key]&&!updates[key])addedCount++;
    updates[key]={a:p,b:q,level,kind};
   }
  }
 };
 for(const piece of windowApertureTerrain()){
  const [w,d,h]=dimensions(piece);
  if(!(piece.type==='wall'||wallVolume(piece)||piece.type==='volume'&&!piece.form&&Math.min(w,d)<=.75)||piece.groundSurface||legacyFloorSlab(piece)||h<.65)continue;
  const poly=terrainFootprint(piece);
  for(let i=0;i<poly.length;i++)emit(poly[i],poly[(i+1)%poly.length],piece.z,'wall');
 }
 for(const wall of sceneWallPaths()){
  const compiled=compileWallPath(wall);
  const cuts=[...compiled.samples.filter(v=>!compiled.openings.some(o=>v.s>o.start&&v.s<o.end)),...compiled.openings.flatMap(o=>[{s:o.start,p:o.a},{s:o.end,p:o.b}])].sort((a,b)=>a.s-b.s);
  for(let i=1;i<cuts.length;i++){
   const a=cuts[i-1],b=cuts[i],opening=compiled.openings.find(o=>(a.s+b.s)/2>o.start&&(a.s+b.s)/2<o.end)?.opening;
   const kind=!opening||opening.secret?'wall':opening.kind==='Window'?'window':opening.open?'open':'door';
   emit(a.p,b.p,wall.z,kind,wall.thickness/2+.06);
  }
 }
 for(const opening of areas){
  if(opening.shape!=='opening'||!['Door','Window'].includes(opening.kind))continue;
  const [x,y,z]=opening.origin,half=(opening.doorWidth??1)/2;
  const a=opening.angle===0?[x+.5-half,y+.5]:[x+.5,y+.5-half];
  const b=opening.angle===0?[x+.5+half,y+.5]:[x+.5,y+.5+half];
  emit(a,b,z,opening.secret?'wall':opening.kind==='Window'?'window':opening.open?'open':'door',.08);
 }
 tacticalScanStatus+=' · wall candidates '+candidates+' · seen '+observed+' · remembered '+(knownCount+addedCount);
 return updates;
}
function tacticalMapMarkup(){
 return '<!doctype html><html><head><meta charset="utf-8"><title>Tactical map</title><style>body{margin:0;background:#171c1a;color:#eee;font:14px system-ui}header{padding:10px;display:flex;justify-content:space-between;align-items:center}canvas{display:block;width:100%;height:calc(100vh - 52px);background:#101412}button{cursor:pointer}</style></head><body><header><strong>Tactical map · explored squares only</strong><span id="count"></span></header><canvas id="tacticalCanvas"></canvas></body></html>';
}
function tacticalDrawCanvas(canvas,label){
 if(!canvas)return;
 const width=Math.max(240,Math.round(canvas.clientWidth||320)),height=Math.max(180,Math.round(canvas.clientHeight||240));
 if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height}
 const ctx=canvas.getContext('2d');ctx.clearRect(0,0,width,height);
 const cells=tacticalMapCells().map(key=>key.split(',').map(Number)).filter(p=>p.length===3&&p.every(Number.isFinite));
 const owned=tokens.filter(t=>ownsRoomStandee(t)&&!t.incognito).map(t=>standeeVisionBase(t)).filter(p=>p.every(Number.isFinite));
 const floor=owned.length?Math.floor(owned[0][2]):cells.length?cells[0][2]:0;
 const visible=cells.filter(p=>p[2]===floor);
 const notes=visiblePlayerNotes(true).filter(note=>Math.floor(note.origin[2])===floor);
 const xs=[...visible.map(p=>p[0]),...owned.map(p=>p[0]),...notes.map(n=>n.origin[0])];
 const ys=[...visible.map(p=>p[1]),...owned.map(p=>p[1]),...notes.map(n=>n.origin[1])];
 const minX=xs.length?Math.min(...xs)-2:0,maxX=xs.length?Math.max(...xs)+3:20;
 const minY=ys.length?Math.min(...ys)-2:0,maxY=ys.length?Math.max(...ys)+3:20;
 const scale=Math.max(3,Math.min(35,(width-24)/(maxX-minX),(height-24)/(maxY-minY)));
 const ox=(width-(maxX-minX)*scale)/2,oy=(height-(maxY-minY)*scale)/2;
 const markers=notes.map(note=>({note,x:ox+(note.origin[0]-minX)*scale,y:oy+(note.origin[1]-minY)*scale}));
 tacticalMapViews.set(canvas,{ox,oy,minX,minY,scale,floor,markers,scene:tacticalDiscoveryKey()});
 ctx.fillStyle='#526f68';
 for(const [x,y] of visible)ctx.fillRect(ox+(x-minX)*scale+.7,oy+(y-minY)*scale+.7,Math.max(1,scale-1.4),Math.max(1,scale-1.4));
 const state=tacticalReadDiscovery();
 if(state.topology===tacticalTopologyVersion())for(const wall of Object.values(state.walls||{})){
  if(wall.level!==floor)continue;
  ctx.strokeStyle=({wall:'#c4bba6',door:'#bd9155',open:'#bd9155',window:'#82b6cb'})[wall.kind]||'#c4bba6';
  ctx.lineWidth=Math.max(1.4,Math.min(3,scale*.22));
  ctx.setLineDash(wall.kind==='open'?[2,3]:[]);
  ctx.beginPath();ctx.moveTo(ox+(wall.a[0]-minX)*scale,oy+(wall.a[1]-minY)*scale);
  ctx.lineTo(ox+(wall.b[0]-minX)*scale,oy+(wall.b[1]-minY)*scale);ctx.stroke();
 }
 ctx.setLineDash([]);
 ctx.fillStyle='#f5d28d';
 for(const p of owned){if(Math.floor(p[2])!==floor)continue;ctx.beginPath();ctx.arc(ox+(p[0]-minX)*scale,oy+(p[1]-minY)*scale,Math.max(3,scale*.27),0,Math.PI*2);ctx.fill()}
 ctx.font='bold 12px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
 for(const {note,x,y} of markers){
  ctx.beginPath();ctx.arc(x,y,8,0,Math.PI*2);ctx.fillStyle='#213832';ctx.fill();
  ctx.strokeStyle='#9bdac7';ctx.stroke();ctx.fillStyle='#e9fff8';ctx.fillText(note.marker||'•',x,y,14);
 }
 if(label){const state=tacticalReadDiscovery();const key=tacticalDiscoveryKey();const mismatch=state.topology!==tacticalTopologyVersion();label.textContent=visible.length+' squares · stored '+state.cells.length+' · level '+floor+' · '+tacticalScanStatus+(mismatch?' · topology mismatch':'')+(tacticalStorageError?' · storage '+tacticalStorageError:'')+(tacticalLastRecorded?.key&&tacticalLastRecorded.key!==key?' · storage key changed':'');}
}
function tacticalMapCellAt(canvas,clientX,clientY){
 const view=tacticalMapViews.get(canvas),rect=canvas.getBoundingClientRect();
 if(!view||!rect.width||!rect.height||view.scene!==tacticalDiscoveryKey())return null;
 const x=(clientX-rect.left)*canvas.width/rect.width,y=(clientY-rect.top)*canvas.height/rect.height;
 const cell=[Math.floor((x-view.ox)/view.scale+view.minX),Math.floor((y-view.oy)/view.scale+view.minY),view.floor];
 return tacticalMapCells().includes(cell.join(','))?cell:null;
}
function tacticalNoteAt(canvas,clientX,clientY){
 const view=tacticalMapViews.get(canvas),rect=canvas.getBoundingClientRect();
 if(!view||!rect.width||!rect.height||view.scene!==tacticalDiscoveryKey())return null;
 let nearest=null,best=16;
 for(const {note,x,y} of view.markers){
  const distance=Math.hypot(rect.left+x*rect.width/canvas.width-clientX,rect.top+y*rect.height/canvas.height-clientY);
  if(distance<=best){best=distance;nearest=note}
 }
 return nearest;
}
function bindTacticalMapContext(canvas){
 const doc=canvas.ownerDocument,win=doc.defaultView;
 let menu=null;
 const preview=doc.createElement('div');
 preview.hidden=true;
 preview.style.cssText='position:fixed;z-index:10001;pointer-events:none;max-width:280px;white-space:pre-wrap;overflow-wrap:anywhere;padding:8px;background:#213832;color:#e9fff8;border:1px solid #9bdac7;border-radius:6px';
 doc.body.append(preview);
 const hidePreview=()=>{preview.hidden=true;canvas.style.cursor=''};
 canvas.addEventListener('pointermove',event=>{
  const note=tacticalNoteAt(canvas,event.clientX,event.clientY);
  if(!note||menu){hidePreview();return}
  canvas.style.cursor='pointer';
  const notes=note.notes||'';
  preview.textContent=[(note.marker||'•')+' '+(note.title||'Scene note'),notes.length>220?notes.slice(0,220)+'…':notes].join('\n');
  preview.hidden=false;
  preview.style.left=Math.max(4,Math.min(event.clientX+14,win.innerWidth-preview.offsetWidth-4))+'px';
  preview.style.top=Math.max(4,Math.min(event.clientY+14,win.innerHeight-preview.offsetHeight-4))+'px';
 });
 canvas.addEventListener('pointerleave',hidePreview);
 canvas.addEventListener('click',event=>{
  const note=tacticalNoteAt(canvas,event.clientX,event.clientY);
  if(!note)return;
  hidePreview();
  if(doc===document){openPlayerNote(note);return}
  const detail=doc.createElement('dialog');
  detail.style.cssText='width:min(26rem,85vw);color:#e9fff8;background:#213832;border:1px solid #9bdac7;border-radius:6px';
  const title=doc.createElement('h2'),body=doc.createElement('p'),button=doc.createElement('button');
  title.textContent=(note.marker||'•')+' '+(note.title||'Scene note');
  body.style.cssText='white-space:pre-wrap;overflow-wrap:anywhere';
  body.textContent=note.notes;
  button.textContent='Close';button.onclick=()=>detail.close();
  detail.append(title,body,button);
  doc.body.append(detail);
  detail.onclose=()=>detail.remove();
  detail.showModal();
 });
 const close=()=>{menu?.remove();menu=null};
 doc.addEventListener('pointerdown',event=>{if(menu&&!menu.contains(event.target))close()});
 doc.addEventListener('keydown',event=>{if(event.key==='Escape'&&menu){event.preventDefault();event.stopPropagation();close()}},true);
 canvas.addEventListener('contextmenu',event=>{
  event.preventDefault();
  hidePreview();
  close();
  const caster=mapDimensionDoorCaster();
  const cell=tacticalMapCellAt(canvas,event.clientX,event.clientY);
  const note=tacticalNoteAt(canvas,event.clientX,event.clientY);
  if(!cell||carry||spellPlacement)return;
  const [x,y,z]=cell,origin=[x+.5,y+.5,z];
  const canPlaceNote=playerNoteCanCreate()&&floorAcceptsDestination(origin[0],origin[1],0,0);
  const ownedNotes=playerNoteCanCreate()?playerNotesOwned():[];
  const target=caster?spellRangeTargetInGrid(origin[0],origin[1],z,caster,'dimension_door',true):null;
  if(!canPlaceNote&&!ownedNotes.length&&!(note&&canEditPlayerNote(note))&&!caster)return;
  const scene=tacticalDiscoveryKey();
  menu=doc.createElement('div');
  menu.style.cssText='position:fixed;z-index:10000;padding:5px;display:grid;gap:4px;max-height:70vh;overflow:auto;background:#28241c;border:1px solid #756448;border-radius:6px';
  const addAction=(label,action,disabled=false)=>{
   const button=doc.createElement('button');button.type='button';button.textContent=label;button.disabled=disabled;
   button.onclick=()=>{close();if(scene===tacticalDiscoveryKey()&&tacticalMapCells().includes(cell.join(',')))action()};
   menu.append(button);return button;
  };
  if(note&&canEditPlayerNote(note))addAction('Move this note here',()=>void movePlayerNoteTo(note,origin));
  if(note)addAction('Open scene note',()=>doc===document?openPlayerNote(note):showTacticalNote(doc,note));
  if(canPlaceNote)addAction('Add scene note here',()=>openPlayerNote({shape:'player_note',size:1,angle:0,origin}));
  for(const owned of ownedNotes){
   if(note?.roomId===owned.roomId)continue;
   const label='Move '+(owned.marker||'•')+' '+(owned.title||'scene note')+' here';
   addAction(label,()=>void movePlayerNoteTo(owned,origin),!floorAcceptsDestination(origin[0],origin[1],0,0));
  }
  if(caster)addAction(target.inRange?'Dimension Door here':'Dimension Door · out of range',()=>{
   if(scene===tacticalDiscoveryKey()&&tacticalMapCells().includes(cell.join(',')))
    castDimensionDoorAtSquare(caster,spellRangeTargetInGrid(origin[0],origin[1],z,caster,'dimension_door',true));
  },!target.inRange);
  addAction('Close',()=>{});
  doc.body.append(menu);
  menu.style.left=Math.max(4,Math.min(event.clientX,win.innerWidth-menu.offsetWidth-4))+'px';
  menu.style.top=Math.max(4,Math.min(event.clientY,win.innerHeight-menu.offsetHeight-4))+'px';
  menu.querySelector('button:not(:disabled)')?.focus();
 });
}
function showTacticalNote(doc,note){
 const detail=doc.createElement('dialog');
 detail.style.cssText='width:min(26rem,85vw);color:#e9fff8;background:#213832;border:1px solid #9bdac7;border-radius:6px';
 const title=doc.createElement('h2'),body=doc.createElement('p'),button=doc.createElement('button');
 title.textContent=(note.marker||'•')+' '+(note.title||'Scene note');
 body.style.cssText='white-space:pre-wrap;overflow-wrap:anywhere';body.textContent=note.notes;
 button.textContent='Close';button.onclick=()=>detail.close();
 detail.append(title,body,button);doc.body.append(detail);detail.onclose=()=>detail.remove();detail.showModal();
}
function tacticalMapRender(){
 const panel=document.getElementById('tacticalMapPanel');
 if(panel&&!panel.hidden)tacticalDrawCanvas(document.getElementById('tacticalMapCanvas'),document.getElementById('tacticalMapCount'));
 if(tacticalMapWindow&&!tacticalMapWindow.closed){
  try{tacticalDrawCanvas(tacticalMapWindow.document.getElementById('tacticalCanvas'),tacticalMapWindow.document.getElementById('count'))}catch{}
 }
}
function tacticalMapOpenWindow(){
 const win=window.open('','battlemap-tactical-map','width=640,height=600,resizable=yes');
 if(!win){message('Allow pop-up windows to detach the tactical map.');return}
 tacticalMapWindow=win;
 win.document.open();win.document.write(tacticalMapMarkup());win.document.close();
 bindTacticalMapContext(win.document.getElementById('tacticalCanvas'));
 tacticalMapRender();
}
function tacticalMapInit(){
 const button=document.getElementById('tacticalMapToggle'),panel=document.getElementById('tacticalMapPanel'),playerButton=document.getElementById('playerTacticalMap');
 if(!button||!panel)return;panel.style.display='none';
 bindTacticalMapContext(document.getElementById('tacticalMapCanvas'));

 document.addEventListener('tactical-map-opened',()=>{try{tacticalScanSignature='';tacticalScheduleScan();tacticalMapRender()}catch(error){tacticalScanStatus='Map error: '+error.message;console.warn('Tactical map rendering error',error)}});

 document.getElementById('tacticalMapPopout').addEventListener('click',tacticalMapOpenWindow);
 tacticalMapRefresh=setInterval(()=>{if(playerButton)playerButton.hidden=roomProfile?.gm!==false||!roomState?.active;if(!panel.hidden||tacticalMapWindow&&!tacticalMapWindow.closed){if(tacticalReadDiscovery().topology!==tacticalTopologyVersion())tacticalScheduleScan();tacticalMapRender()}},1500);
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',tacticalMapInit,{once:true});
else tacticalMapInit();
