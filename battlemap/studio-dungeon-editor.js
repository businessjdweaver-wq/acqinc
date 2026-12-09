"use strict";
{
 const dialog=el('dungeonManifestDialog');
 const fileInput=el('dungeonManifestFile');
 const input=el('dungeonManifestText');
 const status=el('dungeonManifestStatus');
 const links=el('dungeonManifestLinks');
 const install=el('installDungeonMaps');
 let installing=false;
 const maxManifestBytes=2*1024*1024;
 function clearResult(){
  status.textContent='';
  links.replaceChildren();
 }
 function checkManifest(){
  clearResult();
  if(!roomProfile?.gm)return null;
  try{
   const manifest=JSON.parse(input.value);
   const catalog=new Map(scenes.map(scene=>[scene.id,scene]));
   window.BattlemapDungeonManifest.validateManifest(manifest,catalog);
   const maps=new Map(manifest.maps.map(map=>[map.id,map.name]));
   for(const link of manifest.connections){
    const item=document.createElement('li');
    const direction=link.bidirectional?' ↔ ':' → ';
    const access=[link.gmOnly?'GM only':'',link.locked?'locked':''].filter(Boolean);
    item.textContent=link.name+': '+maps.get(link.from.mapId)+direction+maps.get(link.to.mapId)+
     (access.length?' ('+access.join(', ')+')':'');
    links.append(item);
   }
   status.textContent=manifest.name+' · '+manifest.maps.length+' maps · '+manifest.connections.length+' connections';
   return manifest;
  }catch(error){
   status.textContent='Manifest validation failed. '+error.message;
   return null;
  }
 }
 el('openDungeonManifest').onclick=()=>{
  if(roomProfile?.gm)dialog.showModal();
 };
 fileInput.onchange=async()=>{
  const file=fileInput.files[0];
  if(!file||!roomProfile?.gm)return;
  fileInput.value='';
  clearResult();
  try{
   if(file.size>maxManifestBytes)throw Error('Choose a manifest no larger than 2 MiB.');
   const contents=await file.text();
   if(!dialog.open||!roomProfile?.gm)return;
   input.value=contents;
   checkManifest();
  }catch(error){status.textContent=error.message}
 };
 const loadExample=el('loadDungeonExample');
 loadExample.onclick=async()=>{
  if(!roomProfile?.gm||installing)return;
  const previous=input.value,ticket=roomProfile.token;
  if(previous.trim()&&!confirm('Replace the current manifest text with the Elven Sanctum example?'))return;
  loadExample.disabled=true;
  try{
   const url=new URL('./examples/elven-sanctum.dungeon.json',document.baseURI);
   url.searchParams.set('build',el('battlemapBuild').textContent.trim());
   const response=await fetch(url);
   if(!response.ok)throw Error('The Elven Sanctum example could not be downloaded.');
   const contents=await response.text();
   if(!dialog.open||roomProfile?.token!==ticket||input.value!==previous||installing)return;
   input.value=contents;
   checkManifest();
  }catch(error){status.textContent=error.message}
  finally{loadExample.disabled=false}
 };
 input.oninput=clearResult;
 install.onclick=async()=>{
  if(installing||!roomProfile?.gm)return;
  const ticket=roomProfile.token;
  installing=install.disabled=true;
  try{
   await workspaceLoad;
   if(!roomProfile?.gm||roomProfile.token!==ticket)return;
   const manifest=checkManifest();
   if(!manifest)return;
   const baseFolder=folderPath(manifest.name.slice(0,100))||'Dungeon';
   const {nextDungeonFolder}=window.BattlemapDungeonManifest;
   const chooseFolder=current=>nextDungeonFolder(baseFolder,[...sceneFolders,...current.map(scene=>scene.folder||'')]);
   const additions=new Map();
   const dungeonRunId=crypto.randomUUID();
   for(const entry of manifest.maps){
    if(!Object.hasOwn(entry,'map'))continue;
    let context='Scene format';
    try{
     const map=parseBattlemapImport(entry.map,value=>{context=value});
     additions.set(entry.id,{id:crypto.randomUUID(),name:entry.name.trim().slice(0,80),published:false,dungeonRunId,map});
    }catch(error){throw Error(entry.name+' — '+context+': '+error.message)}
   }
   if(!additions.size){
    status.textContent='All maps already reference Scenes.';
    return;
   }
   const proposedFolder=chooseFolder(scenes);
   const separateRun=proposedFolder!==baseFolder;
   if(separateRun&&!confirm('A folder for this dungeon already exists. Add a separate run in '+proposedFolder+'?')){
    status.textContent='No scenes added.';
    return;
   }
   let savedFolder=proposedFolder;
   const sceneIds=new Map(manifest.maps.map(entry=>[entry.id,additions.get(entry.id)?.id??entry.sceneId]));
   for(const [mapId,scene] of additions){
    scene.dungeonRoutes=window.BattlemapDungeonManifest.routesFromMap(manifest,mapId,sceneIds);
   }
   await changeScenes(current=>{
    if(!roomProfile?.gm||roomProfile.token!==ticket)throw Error('The GM session changed.');
    const catalog=new Map(current.map(scene=>[scene.id,scene]));
    window.BattlemapDungeonManifest.validateManifest(manifest,catalog);
    for(const entry of manifest.maps){
     const map=(additions.get(entry.id)||catalog.get(entry.sceneId)).map;
     const grid=sceneGrid(map.areas);
     const left=grid.floorOriginX??0,top=grid.floorOriginY??0;
     for(const point of entry.entries){
      if(point.x<left||point.x>=left+grid.width||point.y<top||point.y>=top+grid.depth||point.z<0||point.z>maxHeight)
       throw Error(entry.name+' — '+point.name+' is outside the scene grid or elevation range.');
     }
    }
    savedFolder=chooseFolder(current);
    if(savedFolder!==proposedFolder)throw Error('The scene folders changed. Review the updated folder list and try again.');
    return [...current,...[...additions.values()].map(scene=>({...scene,folder:savedFolder}))];
   },{throwOnError:true});
   status.textContent='Added '+additions.size+' unpublished maps to '+savedFolder+'.';
   const initial=additions.get(manifest.start.mapId)||
    scenes.find(scene=>scene.id===manifest.maps.find(entry=>entry.id===manifest.start.mapId).sceneId);
   if(initial){
    links.append(catalogButton('Open starting map',async()=>{
     if(await startRoomScene('open',initial))dialog.close();
     else status.textContent='The maps were saved. Open the starting map from Scenes to retry.';
    }));
   }
  }catch(error){status.textContent='Could not add maps. '+error.message}
  finally{installing=install.disabled=false}
 };

 // Build runs from saved scenes without cloning or rewriting their maps.
 const builder=document.createElement('dialog');
 document.body.append(builder);
 const create=catalogButton('Create / extend dungeon run',async()=>{
  if(!roomProfile?.gm||builder.open)return;
  const ticket=roomProfile.token;
  try{
   await workspaceLoad;
   if(roomProfile?.token!==ticket||!roomProfile?.gm)return;
   const eligible=scenes.filter(scene=>!scene.archived&&!scene.dungeonRunId&&!Array.isArray(scene.dungeonRoutes));
   const runs=window.BattlemapDungeonManifest.listDungeonRuns(scenes).filter(run=>run.id.startsWith('run:'));
   builder.replaceChildren(combatText('h2','Create or extend dungeon run'));
   const target=document.createElement('select');
   target.append(new Option('New dungeon run',''));
   for(const run of runs)target.append(new Option(run.label,run.id));
   const name=document.createElement('input');name.placeholder='New dungeon name';name.maxLength=100;
   const group=document.createElement('fieldset');group.append(combatText('legend','Existing scenes (select in desired order)'));
   const selected=[];
   const start=document.createElement('select');
   function refreshStart(){
    start.replaceChildren(...selected.map(id=>new Option(eligible.find(scene=>scene.id===id).name,id)));
   }
   for(const scene of eligible){
    const label=document.createElement('label'),box=document.createElement('input');
    box.type='checkbox';box.onchange=()=>{
     if(box.checked)selected.push(scene.id);else selected.splice(selected.indexOf(scene.id),1);
     refreshStart();
    };
    label.style.display='block';label.append(box,scene.name+(scene.folder?' · '+scene.folder:''));group.append(label);
   }
   const startLabel=document.createElement('label');startLabel.append('Starting scene ',start);
   target.onchange=()=>{name.hidden=startLabel.hidden=!!target.value};
   const status=combatText('p','Existing dungeon members are excluded to protect their routes.');
   const close=catalogButton('Cancel',()=>builder.close());
   const save=catalogButton('Save dungeon run',async()=>{
    if(save.disabled||!roomProfile?.gm||roomProfile.token!==ticket)return;
    const ids=[...selected],existing=target.value,first=start.value,base=folderPath(name.value.trim());
    if(!ids.length||(!existing&&!base)){status.textContent='Choose scenes and enter a dungeon name.';return}
    save.disabled=close.disabled=true;
    try{
     const newId=crypto.randomUUID();
     await changeScenes(current=>{
      if(!roomProfile?.gm||roomProfile.token!==ticket)throw Error('The GM session changed.');
      const chosen=ids.map(id=>current.find(scene=>scene.id===id));
      if(chosen.some(scene=>!scene||scene.archived||scene.dungeonRunId||Array.isArray(scene.dungeonRoutes)))throw Error('Scene membership changed. Reopen the editor.');
      const run=existing&&window.BattlemapDungeonManifest.listDungeonRuns(current).find(item=>item.id===existing);
      if(existing&&!run)throw Error('The selected dungeon no longer exists.');
      const folder=run?run.maps[0].folder||run.label:window.BattlemapDungeonManifest.nextDungeonFolder(base,[...sceneFolders,...current.map(scene=>scene.folder||'')]);
      const runId=run?run.maps[0].dungeonRunId:newId;
      const ordered=existing?chosen:[chosen.find(scene=>scene.id===first),...chosen.filter(scene=>scene.id!==first)];
      const additions=ordered.map(scene=>({...scene,folder,dungeonRunId:runId,dungeonRoutes:[]}));
      if(existing)return current.map(scene=>additions.find(item=>item.id===scene.id)||scene);
      // Catalog order is the existing flowchart's starting layer order.
      return [...current.filter(scene=>!ids.includes(scene.id)),...additions];
     },{throwOnError:true});
     builder.close();
     el('sceneStatus').textContent='Saved dungeon membership for '+ids.length+' scenes.';
    }catch(error){status.textContent=error.message}
    finally{save.disabled=close.disabled=false}
   });
   builder.append(target,name,group,startLabel,status,save,close);
   builder.oncancel=event=>{if(save.disabled)event.preventDefault()};
   builder.showModal();
  }catch(error){el('sceneStatus').textContent=error.message}
 });
 el('openDungeonManifest').after(create);
 // Match the existing GM-only manifest control, including local/offline mode.
 new MutationObserver(()=>{create.hidden=el('openDungeonManifest').hidden}).observe(el('openDungeonManifest'),{attributes:true,attributeFilter:['hidden']});
 create.hidden=el('openDungeonManifest').hidden;
 el('validateDungeonManifest').onclick=checkManifest;
 el('exportDungeonManifest').onclick=()=>{
  const manifest=checkManifest();
  if(!manifest)return;
  const url=URL.createObjectURL(new Blob([JSON.stringify(manifest,null,2)+'\n'],{type:'application/json'}));
  const link=document.createElement('a');
  link.href=url;
  link.download='dungeon-manifest.json';
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
 };
}

{
 const dialog=el('deleteDungeonDialog');
 const confirmDelete=el('confirmDeleteDungeon');
 const cancel=el('cancelDeleteDungeon');
 const status=el('deleteDungeonStatus');
 let pending=null,deleting=false;

 function dungeonDeleteBlocker(maps){
  if(maps.some(scene=>scene.published||scene.id===roomState.activeSceneId||scene.id===currentSceneId))
   return 'Open a different scene, deactivate live maps, and unpublish maps in this run before deleting.';
  if(maps.some(scene=>nextSessionQueue.includes(scene.id)))
   return 'Remove this run’s maps from Next session before deleting.';
  return '';
 }

 function openDungeonDelete(run){
  if(!roomProfile?.gm||deleting)return;
  pending={...run,ticket:roomProfile.token};
  el('deleteDungeonDescription').textContent='Permanently remove these '+run.maps.length+' maps from Scenes?';
  el('deleteDungeonMaps').replaceChildren(...run.maps.map(scene=>combatText('li',scene.name)));
  const blocker=dungeonDeleteBlocker(run.maps);
  status.textContent=blocker;
  confirmDelete.disabled=!!blocker;
  dialog.showModal();
 }

 window.openDungeonDelete=openDungeonDelete;

 dialog.addEventListener('cancel',event=>{if(deleting)event.preventDefault()});
 dialog.addEventListener('close',()=>{pending=null});
 confirmDelete.onclick=async()=>{
  if(!pending||deleting||!roomProfile?.gm||roomProfile.token!==pending.ticket)return;
  const request=pending;
  deleting=confirmDelete.disabled=cancel.disabled=true;
  try{
   await changeScenes(current=>{
    if(!roomProfile?.gm||roomProfile.token!==request.ticket)throw Error('The GM session changed.');
    const run=window.BattlemapDungeonManifest.listDungeonRuns(current).find(item=>item.id===request.id);
    const signature=maps=>JSON.stringify(maps.map(scene=>[scene.id,scene.name]).sort());
    if(!run||signature(run.maps)!==signature(request.maps))
     throw Error('The dungeon maps changed. Close this dialog and review the run again.');
    const blocker=dungeonDeleteBlocker(run.maps);
    if(blocker)throw Error(blocker);
    const ids=new Set(run.maps.map(scene=>scene.id));
    return current.filter(scene=>!ids.has(scene.id));
   },{throwOnError:true});
   dialog.close();
   el('sceneStatus').textContent='Deleted '+request.label+' and its '+request.maps.length+' maps from Scenes.';
  }catch(error){status.textContent=error.message}
  finally{deleting=confirmDelete.disabled=cancel.disabled=false}
 };
}
