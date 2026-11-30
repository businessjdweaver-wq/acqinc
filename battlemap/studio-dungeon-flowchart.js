"use strict";

let dungeonFlowchartWindow=null;

function showDungeonFlowchart(run){
 if(!roomProfile?.gm)return;
 if(dungeonFlowchartWindow&&!dungeonFlowchartWindow.closed){dungeonFlowchartWindow.focus();return;}
 const dialog=el('dungeonFlowchartDialog'),graph=el('dungeonFlowchartGraph');
 const canvas=el('dungeonFlowchartEdges'),paths=el('dungeonFlowchartPaths'),status=el('dungeonFlowchartStatus');
 const ticket=roomProfile.token;
 const catalog=new Map(scenes.map(scene=>[scene.id,scene]));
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
 const cards=new Map();
 let busy=false;
 async function act(id,operation){
  if(busy||!roomProfile?.gm||roomProfile.token!==ticket)return;
  let scene=scenes.find(item=>item.id===id);
  if(!scene||scene.archived)return;
  busy=true;
  graph.inert=true;
  status.textContent='';
  try{
   if(operation==='activate'&&!scene.published){
    if(!dialog.ownerDocument.defaultView.confirm('Publish '+scene.name+' and make it the live scene for players?'))return;
    await changeScenes(current=>{
     const latest=current.find(item=>item.id===id);
     if(!latest||latest.archived||roomProfile?.token!==ticket)throw Error('This scene is no longer available.');
     return current.map(item=>item===latest?{...item,published:true}:item);
    },{throwOnError:true});
    scene=scenes.find(item=>item.id===id);
    if(!scene||roomProfile?.token!==ticket)return;
    const updatedCard=cards.get(id);
    updatedCard.querySelector('small').textContent='Published';
    updatedCard.querySelector('[data-activate]').textContent='Activate for players';
   }
   if(!await startRoomScene(operation,scene)){
    status.textContent=el('sceneStatus').textContent||'Could not switch scenes.';
    return;
   }
   if(operation==='open'&&playing){
    el('mode').checked=false;
    el('mode').onchange();
   }
   if(dungeonFlowchartWindow&&!dungeonFlowchartWindow.closed){
    for(const [sceneId,card] of cards){
     const record=scenes.find(item=>item.id===sceneId);
     if(!record)continue;
     const live=roomState.activeSceneId===sceneId;
     card.querySelector('small').textContent=record.archived?'Archived':live?'Live':record.published?'Published':'Unpublished';
     const button=card.querySelector('[data-activate]');
     button.disabled=!!record.archived||live;
     button.textContent=record.published?'Activate for players':'Publish & activate';
    }
    status.textContent=operation==='activate'?scene.name+' is live.':'Opened '+scene.name+' in Battlemap Studio.';
    if(operation==='open')window.focus();
   }else dialog.close();
  }catch(error){status.textContent=error.message}
  finally{busy=graph.inert=false}
 }
 graph.replaceChildren(canvas);
 paths.replaceChildren();
 for(const layer of layers){
  const row=document.createElement('div');
  row.className='dungeon-flowchart-layer';
  for(const scene of layer){
   const card=document.createElement('div');
   card.className='dungeon-flowchart-card';
   const active=scene.id===roomState.activeSceneId;
   card.append(combatText('strong',scene.name));
   const state=scene.archived?'Archived':active?'Live':scene.published?'Published':'Unpublished';
   card.append(combatText('small',state));
   const edit=catalogButton('Edit scene',()=>act(scene.id,'open'));
   const activate=catalogButton(scene.published?'Activate for players':'Publish & activate',()=>act(scene.id,'activate'));
   activate.dataset.activate='';
   edit.disabled=!!scene.archived;
   activate.disabled=!!scene.archived||active;
   card.append(edit,activate);
   const standees=scene.id===currentSceneId&&roomDraftAttached?tokens:scene.map?.tokens??[];
   const ids=new Set(standees.map(token=>token.roomId));
   const players=(roomState.profiles??[]).filter(profile=>profile.characters?.some(character=>ids.has(character.id)));
   if(players.length)card.append(combatText('p','Assigned players: '+players.map(profile=>profile.name).join(', ')));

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

 function drawEdges(){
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
   if(!destination)continue;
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
