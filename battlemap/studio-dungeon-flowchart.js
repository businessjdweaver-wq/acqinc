"use strict";

let dungeonFlowchartWindow=null;

function layoutDungeonFlowchart(run,catalog){
 const maps=new Map(run.maps.map(scene=>[scene.id,scene]));
 const edges=new Map();
 for(const source of run.maps){
  for(const route of source.dungeonRoutes??[]){
   const destination=catalog.get(route.sceneId);
   if(destination)maps.set(destination.id,destination);
   const reverse=destination?.dungeonRoutes?.some(link=>link.id===route.id&&link.sceneId===source.id);
   const ids=reverse?[source.id,route.sceneId].sort():[source.id,route.sceneId];
   edges.set(JSON.stringify([route.id,...ids]),{source,destination,route,reverse});
  }
 }
 const neighbors=new Map([...maps.keys()].map(id=>[id,new Set()]));
 for(const {source,destination} of edges.values()){
  if(!destination)continue;
  neighbors.get(source.id).add(destination.id);
  neighbors.get(destination.id).add(source.id);
 }
 const layers=[],depths=new Map();
 for(const scene of maps.values()){
  if(depths.has(scene.id))continue;
  depths.set(scene.id,layers.length);
  const pending=[scene.id];
  for(const id of pending){
   const depth=depths.get(id);
   (layers[depth]??=[]).push(maps.get(id));
   for(const adjacent of neighbors.get(id)){
    if(depths.has(adjacent))continue;
    depths.set(adjacent,depth+1);
    pending.push(adjacent);
   }
  }
 }
 return {layers,edges};
}

function drawDungeonEdges(graph,canvas,cards,edges){
  const bounds=graph.getBoundingClientRect(),scale=graph.ownerDocument.defaultView.devicePixelRatio||1;
  const width=Math.ceil(bounds.width*scale),height=Math.ceil(bounds.height*scale);
  if(!width||!height)return;
  if(canvas.width!==width)canvas.width=width;
  if(canvas.height!==height)canvas.height=height;
  const context=canvas.getContext('2d');
  context.setTransform(scale,0,0,scale,0,0);
  context.clearRect(0,0,bounds.width,bounds.height);
  context.lineWidth=2;
  function center(card){
   const rect=card.getBoundingClientRect();
   return {x:rect.left-bounds.left+rect.width/2,y:rect.top-bounds.top+rect.height/2,w:rect.width/2,h:rect.height/2};
  }
  function arrow(x,y,angle){
   context.beginPath();
   context.moveTo(x,y);
   context.lineTo(x-9*Math.cos(angle-.45),y-9*Math.sin(angle-.45));
   context.lineTo(x-9*Math.cos(angle+.45),y-9*Math.sin(angle+.45));
   context.closePath();
   context.fill();
  }
  for(const {source,destination,route,reverse} of edges.values()){
   if(!destination||source.id===destination.id)continue;
   const a=center(cards.get(source.id)),b=center(cards.get(destination.id));
   const dx=b.x-a.x,dy=b.y-a.y;
   const start=Math.min(a.w/Math.abs(dx),a.h/Math.abs(dy));
   const end=Math.min(b.w/Math.abs(dx),b.h/Math.abs(dy));
   const x1=a.x+dx*start,y1=a.y+dy*start,x2=b.x-dx*end,y2=b.y-dy*end;
   const angle=Math.atan2(dy,dx);
   context.strokeStyle=context.fillStyle=route.locked?'#f1a67d':'#e7bb76';
   context.setLineDash(route.locked||route.gmOnly?[5,4]:[]);
   context.beginPath();
   context.moveTo(x1,y1);
   context.lineTo(x2,y2);
   context.stroke();
   arrow(x2,y2,angle);
   if(reverse)arrow(x1,y1,angle+Math.PI);
  }
 }

function showDungeonFlowchart(run){
 if(!roomProfile?.gm)return;
 if(dungeonFlowchartWindow&&!dungeonFlowchartWindow.closed){dungeonFlowchartWindow.focus();return;}
 const dialog=el('dungeonFlowchartDialog'),graph=el('dungeonFlowchartGraph');
 const canvas=el('dungeonFlowchartEdges'),paths=el('dungeonFlowchartPaths'),status=el('dungeonFlowchartStatus');
 const ticket=roomProfile.token;
 const catalog=new Map((run.catalog??scenes).map(scene=>[scene.id,scene]));
 const {layers,edges}=layoutDungeonFlowchart(run,catalog);
 const cards=new Map();
 const selection=el('dungeonTravelSelection');
 selection.hidden=true;
 let busy=false;
 const integrityButton=catalogButton('Check character placement',checkIntegrity);
 async function checkIntegrity(){
  if(busy||!roomProfile?.gm||roomProfile.token!==ticket)return;
  busy=graph.inert=selection.inert=true;
  try{
   const report=await roomRpc('dungeon_integrity',{ticket});
   selection.replaceChildren();
   const group=document.createElement('fieldset');
   group.append(combatText('legend','Character placement integrity'));
   if(!report.supported)group.append(combatText('p',report.message));
   else if(!maps.has(report.activeSceneId))group.append(combatText('p','The live scene is outside this flowchart.'));
   else {
    for(const c of report.characters){
     group.append(combatText('p',c.name+' · '+c.status.replaceAll('_',' ')+(c.hp==null?'':' · HP '+c.hp)));
    }
    const recoverable=report.characters.filter(c=>c.status==='inactive_conflict');
    if(recoverable.length){
     group.append(combatText('p','Recovery restores all listed inactive conflicts in this scene only. Characters registered elsewhere will not move.'));
     group.append(catalogButton('Review recovery',()=>{
      if(busy)return;
      const confirmGroup=document.createElement('fieldset');
      confirmGroup.append(combatText('legend','Confirm recovery'));
      for(const c of recoverable)confirmGroup.append(combatText('p',c.name));
      confirmGroup.append(catalogButton('Confirm recovery',()=>recoverPlacements(report,recoverable)),catalogButton('Cancel',checkIntegrity));
      selection.replaceChildren(confirmGroup);
     }));
    }
   }
   group.append(catalogButton('Close report',()=>{selection.hidden=true}));
   selection.append(group);selection.hidden=false;
  }catch(error){status.textContent=error.message;}
  finally{busy=graph.inert=selection.inert=false;}
 }
 async function recoverPlacements(report,characters){
  if(busy||!roomProfile?.gm||roomProfile.token!==ticket)return;
  busy=graph.inert=selection.inert=true;
  let recovered=false;
  try{
   await outboundRoom;await privateCombatWrite;await flushRoomPatch();
   if(roomPatchBusy||roomPatchPending||savingScenes)throw Error('Wait for scene edits to finish syncing.');
   if(!await flushSceneAutosave())throw Error('Save the current scene before recovery.');
   const result=await roomRpc('dungeon_recover',{ticket,expected_scene:report.activeSceneId,expected_revision:report.revision,selected_ids:characters.map(c=>c.identity)});
   recovered=true;
   if(roomPollTask)await roomPollTask;
   const record=await roomRpc('saved_scene',{ticket,operation:'load',requested_scene:report.activeSceneId});
   scenes=scenes.map(item=>item.id===record.scene.id?record.scene:item);
   await refreshSceneCatalog();
   await pollRoom();
   for(const [id,card] of cards){const scene=scenes.find(item=>item.id===id);if(scene)updateCard(scene,card);}
   status.textContent=result.recovered+' character placements recovered.';
  }catch(error){status.textContent=(recovered?'Recovery committed; refresh the scene: ':'')+error.message;}
  finally{busy=graph.inert=selection.inert=false;}
  await checkIntegrity();
 }

 function updateCard(scene,card){
  const live=roomState.activeSceneId===scene.id;
  card.querySelector('small').textContent=scene.archived?'Archived':live?'Live':scene.published?'Published':'Unpublished';
  const button=card.querySelector('[data-activate]');
  button.disabled=!!scene.archived||live;
  button.textContent=scene.published?'Activate for players':'Publish & activate';
  const standees=scene.id===currentSceneId&&roomDraftAttached?tokens:(scenes.find(item=>item.id===scene.id)?.map??scene.map)?.tokens??[];
  const ids=new Set(standees.filter(token=>!token.dungeonInactive).map(token=>token.roomId));
  const players=(roomState.profiles??[]).filter(profile=>profile.characters?.some(character=>ids.has(character.id)));
  const roster=card.querySelector('[data-roster]');
  roster.textContent=players.length?'Assigned players: '+players.map(profile=>profile.name).join(', '):'';
  roster.hidden=!players.length;
 }

 async function travelRequest(id,confirmation){
  if(busy||!roomProfile?.gm||roomProfile.token!==ticket)return;
  const scene=catalog.get(id);
  if(!scene||scene.archived)return;
  busy=graph.inert=selection.inert=true;
  status.textContent='';
  try{
   await outboundRoom;
   await privateCombatWrite;
   await flushRoomPatch();
   if(roomPatchBusy||roomPatchPending||savingScenes)throw Error('Wait for scene edits to finish syncing.');
   const args={ticket,destination_id:id};
   if(confirmation){
    if(!await flushSceneAutosave())throw Error('Save the current scene before transferring characters.');
    // Autosave may have changed the encounter revision; obtain a fresh preview.
    const latest=await roomRpc('dungeon_activate',args);
    if(latest.sourceId!==confirmation.expected_source||latest.revision!==confirmation.expected_revision)throw Error('The live scene changed. Review the character list again.');
    clearTimeout(sceneAutosaveTimer);sceneAutosaveTimer=null;
    await roomRpc('dungeon_activate',{...args,...confirmation});
    selection.hidden=true;
    if(roomPollTask)await roomPollTask;
    // Refresh the two records changed by this transaction before attaching the destination.
    const affected=[...new Set([confirmation.expected_source,id].filter(Boolean))];
    const records=await Promise.all(affected.map(requested_scene=>roomRpc('saved_scene',{ticket,operation:'load',requested_scene})));
    const replacements=new Map(records.map(record=>[record.scene.id,record.scene]));
    scenes=scenes.map(item=>replacements.get(item.id)??item);
    const refreshed=await refreshSceneCatalog();
    viewRoomScene(id);
    await pollRoom();
    for(const [sceneId,card] of cards){
     const record=scenes.find(item=>item.id===sceneId);
     if(record)updateCard(record,card);
    }
    const count=confirmation.selected_ids.length;
    status.textContent=scene.name+' is live. '+count+' '+(count===1?'character moved.':'characters moved.')+
      (refreshed?'':' Reopen the flowchart to refresh the scene roster.');
    return;
   }
   selection.hidden=true;
   const preview=await roomRpc('dungeon_activate',args);
   selection.replaceChildren();
   const group=document.createElement('fieldset');
   group.append(combatText('legend','Move characters to '+scene.name));
   if(!preview.characters.length){group.append(combatText('p','No characters will transfer. If this is unexpected, check character placement before activating.'));group.append(catalogButton('Check character placement',checkIntegrity));}
   const inputs=[];
   for(const character of preview.characters){
    const label=document.createElement('label'),input=document.createElement('input');
    input.type='checkbox';
    input.checked=true;
    input.value=character.id;
    label.append(input,character.name);
    group.append(label);
    inputs.push(input);
   }
   const submit=combatText('button',preview.characters.length?(scene.published?'Activate and move selected':'Publish, activate and move selected'):(scene.published?'Activate map':'Publish & activate map'));
   submit.type='button';
   group.append(submit,catalogButton('Cancel',()=>{selection.hidden=true}));
   selection.append(group);
   submit.onclick=event=>{
    event.preventDefault();
    void travelRequest(id,{
     selected_ids:inputs.filter(input=>input.checked).map(input=>input.value),
     expected_source:preview.sourceId,expected_revision:preview.revision,publish_destination:!scene.published
    });
   };
   selection.hidden=false;
   selection.scrollIntoView({block:'nearest'});
  }catch(error){
   selection.hidden=true;
   status.textContent=error.message;
  }finally{busy=graph.inert=selection.inert=false}
 }

 async function edit(id){
  if(busy||!roomProfile?.gm||roomProfile.token!==ticket)return;
  const scene=catalog.get(id);
  if(!scene||scene.archived)return;
  busy=graph.inert=true;
  selection.hidden=true;
  try{
   if(!await startRoomScene('open',scene)){
    status.textContent=el('sceneStatus').textContent||'Could not open the scene.';
    return;
   }
   if(playing){el('mode').checked=false;el('mode').onchange()}
   if(dungeonFlowchartWindow&&!dungeonFlowchartWindow.closed){
    status.textContent='Opened '+scene.name+' in Battlemap Studio.';
    window.focus();
   }else dialog.close();
  }finally{busy=graph.inert=false}
 }
 graph.replaceChildren(canvas);
 paths.replaceChildren();
 graph.append(integrityButton);
 for(const layer of layers){
  const row=document.createElement('div');
  row.className='dungeon-flowchart-layer';
  for(const scene of layer){
   const card=document.createElement('div');
   card.className='dungeon-flowchart-card';
   card.append(combatText('strong',scene.name),document.createElement('small'));
   const editButton=catalogButton('Edit scene',()=>edit(scene.id));
   const activate=catalogButton('Activate for players',()=>travelRequest(scene.id));
   activate.dataset.activate='';
   editButton.disabled=!!scene.archived;
   const roster=document.createElement('p');
   roster.dataset.roster='';
   card.append(editButton,activate,roster);
   updateCard(scene,card);
   cards.set(scene.id,card);
   row.append(card);
  }
  graph.append(row);
 }
 for(const {source,destination,route,reverse} of edges.values()){
  const flags=[route.locked?'Locked':'',route.gmOnly?'GM only':''].filter(Boolean);
  const direction=source.name+(reverse?' ↔ ':' → ')+(destination?.name??'Unavailable map');
  paths.append(combatText('li',route.name+' · '+direction+(flags.length?' · '+flags.join(', '):'')));
 }
 if(!paths.children.length)paths.append(combatText('li','No saved paths.'));
 el('dungeonFlowchartTitle').textContent=run.label;
 status.textContent='';
 dialog.showModal();

 const drawEdges=()=>drawDungeonEdges(graph,canvas,cards,edges);
 let observer=new ResizeObserver(drawEdges);
 observer.observe(graph);
 const pop=el('dungeonFlowchartPopout'),close=el('dungeonFlowchartClose'),playersButton=el('dungeonFlowchartPlayers');
 const home=dialog.parentNode;
 function closeChart(){
  if(busy)return;
  if(dungeonFlowchartWindow&&!dungeonFlowchartWindow.closed)dungeonFlowchartWindow.close();
  else dialog.close();
 }
 close.onclick=closeChart;
 playersButton.onclick=()=>{
  if(busy||!roomProfile?.gm||roomProfile.token!==ticket)return;
  closeChart();
  if(el('sceneDialog').open)el('sceneDialog').close();
  window.focus();
  if(playing){
   el('mode').checked=false;
   el('mode').onchange();
  }
  el('userAccounts').click();
 };
 pop.onclick=()=>{
  if(busy)return;
  if(dungeonFlowchartWindow&&!dungeonFlowchartWindow.closed){
   const win=dungeonFlowchartWindow;
   win.addEventListener('pagehide',()=>{
    if(!dialog.isConnected||dialog.ownerDocument!==document)return;
    dialog.showModal();
    observer=new ResizeObserver(drawEdges);
    observer.observe(graph);
    window.focus();
   },{once:true});
   win.close();
   return;
  }
  const win=window.open('','_blank','popup,width=800,height=780');
  if(!win){status.textContent='Allow pop-ups for Battlemap Studio to detach the flowchart.';return}
  dungeonFlowchartWindow=win;
  const doc=win.document;
  doc.title=run.label+' · Dungeon flowchart';
  doc.documentElement.lang='en';
  const viewport=doc.createElement('meta');
  viewport.name='viewport';
  viewport.content='width=device-width, initial-scale=1';
  doc.head.append(viewport);
  for(const source of document.querySelectorAll('link[rel~="stylesheet"]')){
   const style=doc.createElement('link');
   style.rel='stylesheet';
   style.href=source.href;
   doc.head.append(style);
  }
  doc.body.classList.add('dungeon-flowchart-popup');
  dialog.close();
  doc.body.append(dialog);
  dialog.setAttribute('open','');
  pop.textContent='Return to main window';
  observer.disconnect();
  observer=new win.ResizeObserver(drawEdges);
  observer.observe(graph);
  function restore(){
   if(dungeonFlowchartWindow!==win)return;
   dungeonFlowchartWindow=null;
   observer.disconnect();
   dialog.removeAttribute('open');
   home.append(dialog);
   pop.textContent='Pop out';
   window.removeEventListener('pagehide',closePopup);
  }
  function closePopup(){win.close()}
  win.addEventListener('pagehide',restore,{once:true});
  window.addEventListener('pagehide',closePopup,{once:true});
  win.focus();
 };
 dialog.onclose=()=>{
  if(!dungeonFlowchartWindow&&!dialog.open)observer.disconnect();
 };
}
