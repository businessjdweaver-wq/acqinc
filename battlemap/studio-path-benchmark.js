// Run the production render paths against local copies of one doorway and
// observer. Each synthetic draw restores the live state before yielding.
const pathWallBenchmarkButton=document.createElement('button');
pathWallBenchmarkButton.type='button';
pathWallBenchmarkButton.textContent='Compare path-wall renderers';
wallCompareButton.insertAdjacentElement('afterend',pathWallBenchmarkButton);
const pathWallBenchmarkStatus=document.createElement('output');
pathWallBenchmarkStatus.id='pathWallBenchmarkStatus';
pathWallBenchmarkStatus.setAttribute('role','status');
pathWallBenchmarkButton.insertAdjacentElement('afterend',pathWallBenchmarkStatus);
pathWallBenchmarkButton.onclick=()=>{
 pathWallBenchmarkStatus.textContent='Preparing renderer comparison…';
 void runPathWallBenchmark().catch(error=>{
  pathWallBenchmarkStatus.textContent='Could not start the renderer comparison: '+error.message;
  console.error('Path-wall benchmark setup failed',error);
 });
};

function benchmarkDoorRoute(token){
 const start=basePoint(token);
 const walls=sceneWallPaths(),candidates=[];
 const appearance=areas.find(a=>a.shape==='appearance');
 function addCandidate(opening,a,b,z,thickness,withDoor,kind){
  if(opening.secret||opening.locked||Math.abs(start[2]-z)>.25)return;
  const x=(a[0]+b[0])/2,y=(a[1]+b[1])/2;
  const distance=Math.hypot(start[0]-x,start[1]-y),length=Math.hypot(b[0]-a[0],b[1]-a[1]);
  if(distance>3||length+1e-5<token.size)return;
  const nx=(a[1]-b[1])/length,ny=(b[0]-a[0])/length;
  const side=Math.sign((start[0]-x)*nx+(start[1]-y)*ny)||1;
  const offset=(token.size/2+thickness/2+.25)*side;
  const from=[x+nx*offset,y+ny*offset,start[2]],to=[x-nx*offset,y-ny*offset,start[2]];
  if(![from,to].every(([px,py])=>px>=token.size/2&&py>=token.size/2&&
   px<=gridLimit(0)-token.size/2&&py<=gridLimit(1)-token.size/2&&visibleProjection([point(px,py,z)])))return;
  candidates.push({kind,distance,from,to,withDoor});
 }
 for(const wall of walls){
  for(const {opening,a,b} of compileWallPath(wall).openings){
   if(opening.kind!=='Door')continue;
   addCandidate(opening,a,b,wall.z+opening.sill,wall.thickness,open=>areas.map(area=>area!==appearance?area:{
    ...area,wallPaths:walls.map(item=>item!==wall?item:{...item,openings:item.openings.map(door=>door!==opening?door:{...door,open})})
   }),'Path-wall door');
  }
 }
 for(const opening of areas){
  if(opening.shape!=='opening'||opening.kind!=='Door'||!opening.origin)continue;
  const [x,y,z]=opening.origin;
  const half=(opening.doorWidth??1)/2;
  const a=opening.angle===0?[x+.5-half,y+.5]:[x+.5,y+.5-half];
  const b=opening.angle===0?[x+.5+half,y+.5]:[x+.5,y+.5+half];
  addCandidate(opening,a,b,z,.1,open=>areas.map(area=>area!==opening?area:{...area,open}),'Legacy door');
 }
 candidates.sort((a,b)=>a.distance-b.distance);
 for(const candidate of candidates){
  const {withDoor,...route}=candidate;
  const opened=withDoor(true),closed=withDoor(false);
  const liveAreas=areas;
  try{
   areas=opened;
   if(!movementSegment(candidate.from,candidate.to,token).blocked)return {...route,opened,closed};
  }finally{areas=liveAreas}
 }
 return null;
}

function pathWallBenchmarkStats(samples,key,quantile=.5){
 const values=samples.map(s=>s[key]).filter(Number.isFinite).sort((a,b)=>a-b);
 if(!values.length)return null;
 if(quantile===.5&&values.length%2===0)return roundedMs((values[values.length/2-1]+values[values.length/2])/2);
 return values[Math.ceil(values.length*quantile)-1];
}

function pathWallBenchmarkCamera(midpoint,heading){
 const live={angle,tilt,C,D,panX,panY};
 try{
  angle=heading;tilt=.69;
  C=Math.cos(angle);D=Math.sin(angle);
  panX=0;panY=0;
  const [x,y]=point(...midpoint);
  return {angle,tilt,zoom,panX:W/2-x,panY:H*.55-y};
 }finally{({angle,tilt,C,D,panX,panY}=live)}
}

async function runPathWallBenchmark(){
 const status=pathWallBenchmarkStatus;
 if(pathWallBenchmarkButton.disabled)return;
 if(roomProfile?.gm!==false){status.textContent='Join as a player to run this lighting and visibility comparison.';return}
 const unsupported=studioWebGLUnavailableReason();
 if(unsupported){status.textContent=unsupported;return}
 const floorImage=webGLFloorImage(areas.find(a=>a.shape==='appearance')?.appearance);
 if(floorImage&&!floorImage.complete){status.textContent='The floor image is loading. Retry when it finishes.';return}

 if(document.hidden||drag||carry||moveConfirmPending||cameraDetailTimer!==null||!W||!H){
  status.textContent='Finish movement and let the camera settle before running the benchmark.';return;
 }
 if(topDown){status.textContent='Switch to the 3D view to run the rotation comparison.';return}
 const eligible=t=>t?.type==='standee'&&ownsRoomStandee(t)&&!t.flying&&!t.incognito&&!t.conditions?.includes('dead');
 const token=eligible(selected)?selected:tokens.find(eligible);
 if(!token){status.textContent='Select a standee you control to run the benchmark.';return}
 const door=benchmarkDoorRoute(token);
 if(!door){status.textContent='Move beside a visible, unlocked door with room on both sides, then retry.';return}
 try{prepareStudioWebGL()}
 catch(error){status.textContent='WebGL unavailable. '+error.message;return}

 const midpoint=door.from.map((value,index)=>(value+door.to[index])/2);
 const camera=pathWallBenchmarkCamera(midpoint,-.64),scene=currentSceneId,revision=roomRevision;
 const dimensionsAtStart=[W,H],quality=preferences.graphicsQuality;
 const rendererBefore=studioWebGLEnabled,results=[];
 const controls=[pathWallBenchmarkButton,wallCompareButton,railButton,
  ...['studioWebGLToggle','performanceTest','performanceTextureTest','performanceReset','performanceCopy'].map(el)];
 const disabled=controls.map(control=>control.disabled);
 controls.forEach(control=>control.disabled=true);
 const interrupt=new AbortController();
 for(const type of ['pointerdown','keydown','wheel','visibilitychange']){
  document.addEventListener(type,()=>interrupt.abort(),{capture:true,signal:interrupt.signal});
 }
 pathWallBenchmarkReport=null;
 const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
 const validate=()=>{
  if(interrupt.signal.aborted||document.hidden||scene!==currentSceneId||revision!==roomRevision||
   !tokens.includes(token)||carry||drag||!playing||topDown||W!==dimensionsAtStart[0]||H!==dimensionsAtStart[1]||
   preferences.graphicsQuality!==quality)throw Error('Benchmark interrupted. Keep the scene still and the tab visible, then retry.');
 };
 try{
  for(const [index,webgl] of [false,true,true,false].entries()){
   validate();
   const renderer=webgl?'WebGL':'Standard';
   status.textContent='Path-wall comparison · pass '+(index+1)+' of 4 · '+renderer;
   const observer={...token};
   const testTokens=tokens.map(t=>t===token?observer:t);
   studioWebGLFrame=null;
   fogCache=null;fogSectorRayCache=null;
   const memory=fogMemoryState;
   let testMemory=memory?{...memory,seen:new Set(memory.seen),shading:new Map(memory.shading)}:null;
   const samples=[];
   let workerJob=null;
   function measure(phase,action,position,opened,offset=0,preview=false){
    const live={areas,tokens,selected,angle,tilt,zoom,panX,panY,C,D,fogMemoryState,pendingFogTravel,
     progressiveLight,studioWebGLEnabled,playerStandeePreview};
    pathWallBenchmarkDrawing=true;
    try{
     areas=opened?door.opened:door.closed;
     tokens=testTokens;selected=observer;
     Object.assign(observer,{x:position[0]-token.size/2,y:position[1]-token.size/2,z:position[2]});
     ({angle,tilt,zoom,panX,panY}=offset?pathWallBenchmarkCamera(midpoint,camera.angle+offset):camera);
     C=Math.cos(angle);D=Math.sin(angle);
     studioWebGLEnabled=webgl;
     fogMemoryState=testMemory;
     pendingFogTravel=null;
     playerStandeePreview=null;
     const started=performance.now();
     if(preview){
      const next={...observer,x:door.to[0]-token.size/2,y:door.to[1]-token.size/2,z:door.to[2]};
      playerStandeePreview={scene:currentSceneId,token:next};
      paintPlayerStandees(next);
      samples.push({phase,drawMs:roundedMs(performance.now()-started)});
      if(webgl)workerJob=queueWorkerSightlines(next,observer);
      return;
     }
     draw(action);
     const sample=performanceSamples.at(-1);
     if(sample?.action!==action||webgl&&sample.renderer!=='WebGL trial'||webgl&&!studioWebGLEnabled)
      throw Error('The selected renderer could not finish the benchmark.');
     if(phase!=='Warmup')samples.push({...sample,phase});
    }finally{
     testMemory=fogMemoryState;
     ({areas,tokens,selected,angle,tilt,zoom,panX,panY,C,D,fogMemoryState,pendingFogTravel,
      progressiveLight,studioWebGLEnabled,playerStandeePreview}=live);
     pathWallBenchmarkDrawing=false;
    }
   }
   const step=async(...args)=>{const time=await frame();validate();measure(...args);return time};
   const orbit=async(opened,position,afterMove)=>{
    let prior;
    for(const [i,offset] of offsets.entries()){
     const phase=afterMove?(i===0?'First orbit after move':'Orbit after move'):'Orbit before move';
     const time=await step(phase,'Test: Orbit preview',position,opened,offset);
     if(prior!==undefined)samples.at(-1).frameIntervalMs=roundedMs(time-prior);
     prior=time;
    }
   };
   const offsets=[-.06,-.12,-.18,-.24,-.18,-.12,-.06,0];
   await step('Warmup','Test: Path wall warmup',door.from,false);
   await orbit(false,door.from,false);
   await step('Open door','Test: Path wall opening',door.from,true);
   await step('Standee preview','Test: Path wall standee preview',door.from,true,0,true);
   if(workerJob){
    const waiting=performance.now();
    await waitForWebGLFogRays(workerJob);
    samples.push({phase:'Fog worker preparation',waitMs:roundedMs(performance.now()-waiting),
     workerMs:workerJob.workerMs??null,pending:workerJob.pending,points:workerJob.points.length,lightPoints:workerJob.lightPoints.length});
   }
   await step('Confirmed move','Confirmed move · medium',door.to,true);
   await orbit(true,door.to,true);
   results.push({renderer,pass:index+1,samples});
  }
  const phases=['Orbit before move','Open door','Standee preview','Confirmed move','First orbit after move','Orbit after move'];
  const summary=['Standard','WebGL'].map(renderer=>({renderer,phases:phases.map(phase=>{
   const samples=results.filter(result=>result.renderer===renderer).flatMap(result=>result.samples).filter(s=>s.phase===phase);
   return {phase,count:samples.length,medianDrawMs:pathWallBenchmarkStats(samples,'drawMs'),
    p95DrawMs:pathWallBenchmarkStats(samples,'drawMs',.95),p95FrameIntervalMs:pathWallBenchmarkStats(samples,'frameIntervalMs',.95),medianFogMs:pathWallBenchmarkStats(samples,'fogGeometryMs'),
    medianTexturedFaces:pathWallBenchmarkStats(samples,'webGLTexturedFaces'),
    medianCutawayFaces:pathWallBenchmarkStats(samples,'webGLCutawayFaces'),
    medianWorkerSightHits:pathWallBenchmarkStats(samples,'fogWorkerSightHits'),medianWorkerLightHits:pathWallBenchmarkStats(samples,'fogWorkerLightHits')};
  })}));
  pathWallBenchmarkReport={camera,viewport:dimensionsAtStart,quality,pieces:pieces.length,
   pathWalls:sceneWallPaths().length,door:{kind:door.kind,from:door.from,to:door.to},
   summary,passes:results,notes:'Local synthetic replay. Draw times exclude network, presentation and deferred sharp-light work. Orbit frame intervals are measured between animation callbacks.'};
  status.textContent=summary.map(({renderer,phases})=>renderer+' · move '+phases[3].medianDrawMs+
   ' ms · first orbit '+phases[4].medianDrawMs+' ms').join(' / ')+' · Copy log to share.';
 }catch(error){status.textContent=error.message;console.error('Path-wall benchmark interrupted',error)}
 finally{
  interrupt.abort();
  studioWebGLEnabled=rendererBefore;
  studioWebGLFrame=null;fogCache=null;fogSectorRayCache=null;
  controls.forEach((control,index)=>control.disabled=disabled[index]);
  draw('Test: restore');updatePerformanceReadout();
 }
}

// Replay the same local moves across builds with the captured camera.
let sightlineReplayReport=null;
const sightlineReplayButton=document.createElement('button');
sightlineReplayButton.type='button';
sightlineReplayButton.textContent='Replay sightlines';
const sightlineRouteButton=document.createElement('button');
sightlineRouteButton.type='button';
sightlineRouteButton.textContent='Set sightline route';
pathWallBenchmarkButton.before(sightlineReplayButton,sightlineRouteButton);
const sightlineReplayRoutes=new Map();
const sightlineReplayCamera=Object.freeze({angle:-.64,tilt:.69,zoom:1,panX:0,panY:0});
function sightlineReplayStorageKey(){
 return 'battlemap.sightlineReplay.v2:'+JSON.stringify([currentSceneId,roomProfile?.name]);
}
function savedSightlineReplayRoute(){
 const key=sightlineReplayStorageKey();
 if(sightlineReplayRoutes.has(key))return sightlineReplayRoutes.get(key);
 try{return JSON.parse(localStorage.getItem(key))}catch{return null}
}
function captureSightlineReplayRoute(){
 if(roomProfile?.gm!==false||!currentSceneId||!playerFogEnabled()||playerFogOverview())
  throw Error('Join a 3D player scene with sightline fog to set a route.');
 const unavailable=studioWebGLUnavailableReason();
 if(unavailable)throw Error(unavailable);
 if(!W||!H||carry||drag||roomMoving||moveConfirmPending)
  throw Error('Finish movement before setting the sightline route.');
 const eligible=t=>t?.type==='standee'&&t.roomId&&ownsRoomStandee(t)&&!t.flying&&!t.incognito&&
  !t.conditions?.includes('dead');
 const token=eligible(selected)?selected:tokens.find(t=>t.torch&&eligible(t))??tokens.find(eligible);
 if(!token)throw Error('Select a standee you control.');
 const origin=basePoint(token),route=[origin];
 const visited=new Set(['0,0']);
 const directions=[[1,0],[0,1],[-1,0],[0,-1]];
 const radius=token.size/2;
 let best=route.slice(),checks=0;
 const findRoute=(point,x=0,y=0,lastDirection=null)=>{
  if(route.length>best.length)best=route.slice();
  if(route.length===7||checks>=160)return;
  const ordered=lastDirection?[lastDirection,...directions.filter(dir=>dir!==lastDirection)]:directions;
  for(const dir of ordered){
   const [dx,dy]=dir;
   const nextX=x+dx,nextY=y+dy,key=nextX+','+nextY;
   const next=[origin[0]+nextX,origin[1]+nextY,origin[2]];
   if(visited.has(key)||next[0]<radius||next[1]<radius||
    next[0]>gridLimit(0)-radius||next[1]>gridLimit(1)-radius)continue;
   if(++checks>160)return;
   if(movementSegment(point,next,token).blocked)continue;
   route.push(next);visited.add(key);
   findRoute(next,nextX,nextY,dir);
   route.pop();visited.delete(key);
   if(best.length===7)return;
  }
 };
 findRoute(origin);
 if(best.length<4)throw Error('Choose a standee with room to take three steps without revisiting a square.');
 const setup={tokenId:token.roomId,size:token.size,positions:best,camera:sightlineReplayCamera,
  viewport:[W,H],dpr:devicePixelRatio,quality:preferences.graphicsQuality,
  fogPreference:preferences.fogMemory,lights:activeLights().length};
 const key=sightlineReplayStorageKey();
 sightlineReplayRoutes.set(key,setup);
 try{localStorage.setItem(key,JSON.stringify(setup))}catch{}
 return setup;
}
sightlineRouteButton.onclick=()=>{
 const status=el('performanceStatus');
 try{
  captureSightlineReplayRoute();
  status.textContent='Sightline route and camera saved. Choose Replay sightlines to measure.';
 }catch(error){status.textContent=error.message}
};
sightlineReplayButton.onclick=()=>void runSightlineReplay();
async function runSightlineReplay(){
 const status=el('performanceStatus');
 if(sightlineReplayButton.disabled||railTravelRunning)return;
 let setup,token;
 try{
  if(roomProfile?.gm!==false||!playerFogEnabled()||playerFogOverview()||studioWebGLUnavailableReason()||
   document.hidden||carry||drag||roomMoving||moveConfirmPending||cameraDetailTimer!==null||panSettleTimer!==null)
   throw Error('Use a settled, visible 3D player view with sightline fog.');
  setup={...(savedSightlineReplayRoute()??captureSightlineReplayRoute()),camera:sightlineReplayCamera};
  token=tokens.find(t=>t.roomId===setup.tokenId&&ownsRoomStandee(t));
  if(!token||token.size!==setup.size||token.flying||token.incognito||token.conditions?.includes('dead'))
   throw Error('Set a new route for the standee you want to measure.');
  if(setup.viewport[0]!==W||setup.viewport[1]!==H||setup.dpr!==devicePixelRatio||
   setup.quality!==preferences.graphicsQuality||setup.fogPreference!==preferences.fogMemory||
   setup.lights!==activeLights().length)
   throw Error('Restore the saved viewport, graphics and fog settings, and light count, or set a new route.');
  const positions=setup.positions;
  if(!Array.isArray(positions)||positions.length<4||positions.length>7||
   positions.some(point=>!Array.isArray(point)||point.length!==3||!point.every(Number.isFinite))||
   new Set(positions.map(point=>point.join(','))).size!==positions.length||
   positions.slice(1).some((point,i)=>movementSegment(positions[i],point,token).blocked))
   throw Error('The saved route is blocked or invalid. Set a new route in this scene.');
 }catch(error){status.textContent=error.message;return}

 const scene=currentSceneId,revision=roomRevision,profile=roomProfile,renderer=studioWebGLEnabled;
 const liveTokens=tokens;
 const observer={...token},testTokens=tokens.map(t=>t===token?observer:t);
 const controls=[...el('performancePanel').querySelectorAll('button'),el('studioWebGLToggle')];
 const enabled=controls.filter(button=>!button.disabled);
 enabled.forEach(button=>button.disabled=true);
 const interrupt=new AbortController();
 for(const type of ['pointerdown','keydown','wheel','visibilitychange']){
  document.addEventListener(type,()=>interrupt.abort(),{capture:true,signal:interrupt.signal});
 }
 const validate=()=>{
  if(interrupt.signal.aborted||document.hidden||scene!==currentSceneId||revision!==roomRevision||
   profile!==roomProfile||liveTokens!==tokens||drag||carry||roomMoving||moveConfirmPending||
   W!==setup.viewport[0]||H!==setup.viewport[1]||devicePixelRatio!==setup.dpr||
   preferences.graphicsQuality!==setup.quality||preferences.fogMemory!==setup.fogPreference||
   activeLights().length!==setup.lights)
   throw Error('Replay interrupted because the scene or viewport changed.');
 };
 const nextFrame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
 const passes=[];
 const reuseBefore=studioCpuTerrainReuseEnabled;
 const liveMemory=fogMemoryState;
 sightlineReplayReport=null;
 let testMemory=null;
 const resetPass=mode=>{
  studioCpuTerrainReuseEnabled=mode==='Retained';
  resetStudioCpuTerrain();
  studioWebGL?.resetTerrainCache();
  studioWebGLFrame=null;fogCache=null;fogSectorRayCache=null;lightingCache=null;lastSceneRayIndex=null;
  persistentFogPatchGeometry={scene:null,patches:new Map(),count:0};
  fogIlluminationCache=null;fogMovingLightCache={signature:null,positions:new Map()};
  recentSharpLightTargets.clear();sharpLightTargetScene=null;
  fogRecentSamplePoints.clear();
  testMemory=liveMemory?{...liveMemory,seen:new Set(liveMemory.seen),shading:new Map(),dirty:false,pending:false}:null;
 };
 const visiblePatchKeys=()=>{
  const frame=studioWebGLFrame;
  if(!frame)return [];
  const entry=face=>JSON.stringify([face.wallId??face.p?.roomId??null,face.p?.type??null,
   !!face.doorFace,!!face.fixtureFace,!!face.rememberedFog,!!face.perimeterOnly,face.world??face.lightSample]);
  return frame.terrain.map(entry).concat((frame.outlines??[]).map(entry),
   [...frame.visibleTokens].map(actor=>JSON.stringify(['standee',actor.roomId??null,...basePoint(actor)]))).sort();
 };
 const measure=(position,action,warmDestination=null)=>{
  const live={tokens,selected,angle,tilt,zoom,panX,panY,C,D,fogMemoryState,pendingFogTravel,studioWebGLEnabled,playerStandeePreview};
  Object.assign(observer,{x:position[0]-token.size/2,y:position[1]-token.size/2,z:position[2]});
  tokens=testTokens;selected=observer;
  ({angle,tilt,zoom,panX,panY}=setup.camera);
  C=Math.cos(angle);D=Math.sin(angle);
  fogMemoryState=testMemory;pendingFogTravel=null;
  studioWebGLEnabled=true;playerStandeePreview=null;
  pathWallBenchmarkDrawing=true;
  const fields=['candidateLookupMs','candidateLookups','sightIntersectionMs','sightRays',
   'lightIntersectionMs','lightRays','illuminationMs','illuminationLookups'];
  const profile=Object.fromEntries(fields.map(name=>[name,0]));
  const previous=performanceSamples.at(-1);
  try{
   sightlineReplayProfile=profile;
   const start=performance.now();
   draw(action);
   const mainThreadMs=roundedMs(performance.now()-start);
   sightlineReplayProfile=null;
   const sample=performanceSamples.at(-1);
   if(sample===previous||sample?.action!==action||sample.renderer!=='WebGL trial'||!studioWebGLEnabled)
    throw Error('WebGL did not finish the sightline replay draw.');
   const next=warmDestination?{...observer,x:warmDestination[0]-token.size/2,
    y:warmDestination[1]-token.size/2,z:warmDestination[2]}:null;
   const worker=next?queueWorkerSightlines(next,observer,true):null;
   for(const name of fields)if(name.endsWith('Ms'))profile[name]=roundedMs(profile[name]);
   return {sample:{...sample,position,mainThreadMs,...profile},worker,patchKeys:visiblePatchKeys()};
  }finally{
   sightlineReplayProfile=null;
   testMemory=fogMemoryState;
   ({tokens,selected,angle,tilt,zoom,panX,panY,C,D,fogMemoryState,pendingFogTravel,studioWebGLEnabled,playerStandeePreview}=live);
   pathWallBenchmarkDrawing=false;
  }
 };
 try{
  const keys=['mainThreadMs','candidateLookupMs','sightIntersectionMs','lightIntersectionMs','illuminationMs',
   'fogGeometryMs','lightingMs','groundGeometryMs','faceGeometryMs','webGLTerrainUploadMs',
   'webGLPositionUploadVertices','webGLReusedVertices','cpuGroundFacesReused','cpuWallFacesReused','cpuFogPatchKeysReused'];
  const patchLists=[];
  for(const mode of ['Rebuilt','Retained']){
   await nextFrame();validate();
   resetPass(mode);
   const samples=[];
   const [origin,...positions]=setup.positions;
   let {worker}=measure(origin,'Confirmed move · sightline replay setup',positions[0]);
   const checks=[];
   for(const [i,position] of positions.entries()){
    status.textContent=mode+' terrain · move '+(i+1)+' of '+positions.length+'…';
    if(worker)await waitForWebGLFogRays(worker);
    await nextFrame();validate();
    const prior=worker;
    const result=measure(position,'Confirmed move · sightline replay',positions[i+1]??null);
    worker=result.worker;
    if(mode==='Rebuilt')patchLists.push(result.patchKeys);
    else{
     const baseline=patchLists[i],candidate=result.patchKeys;
     checks.push({step:i+1,rebuilt:baseline.length,retained:candidate.length,
      matches:baseline.length===candidate.length&&baseline.every((key,index)=>key===candidate[index])});
    }
    samples.push({...result.sample,workerPending:prior?.pending??null,
     workerReadyPoints:prior?.sightResults.points.size??0,
     workerCompleteFogPoints:prior?.fogResults?.points.size??0});
   }
   const medianMs=Object.fromEntries(keys.map(key=>[key,pathWallBenchmarkStats(samples,key)]));
   passes.push({mode,medianMs,samples,checks});
  }
  const [rebuilt,retained]=passes;
  const patchesMatch=retained.checks.every(check=>check.matches);
  sightlineReplayReport={sceneId:scene,revision,renderer:'WebGL',setup,planarAuditEnabled:planarVisionAuditEnabled,
   medianMs:retained.medianMs,samples:retained.samples,passes,patchesMatch,
   note:'Both passes use the same fixed camera and fresh-position route. Visibility comparison uses exact world patch coordinates and render classifications. Illumination timings overlap other phases. Timings exclude network and presentation.'};
  status.textContent='Sightline replay · rebuilt '+rebuilt.medianMs.mainThreadMs+' ms · retained '+
   retained.medianMs.mainThreadMs+' ms · '+(patchesMatch?'visible patches match':'visible patches differ')+' · Copy log to share.';
 }catch(error){status.textContent=error.message}
 finally{
  interrupt.abort();
  studioWebGLEnabled=renderer;studioCpuTerrainReuseEnabled=reuseBefore;resetStudioCpuTerrain();
  studioWebGLFrame=null;fogCache=null;fogSectorRayCache=null;lightingCache=null;
  enabled.forEach(button=>button.disabled=false);
  draw('Test: Sightline replay restore');
  updatePerformanceReadout();
 }
}
