/* Player interaction toolbar; uses existing shared-scope map tools. */
(function(){
 const ruler=el('ruler'),area=el('areaAnchor'),areaButton=el('areaTool');
 // Foundry-inspired tool silhouettes; decorative only, preserving button labels.
 function addToolIcon(button,color,markup){
  const icon=document.createElementNS('http://www.w3.org/2000/svg','svg');
  icon.setAttribute('viewBox','0 0 24 24');icon.setAttribute('aria-hidden','true');
  icon.setAttribute('focusable','false');
  icon.style.cssText='width:16px;height:16px;vertical-align:-3px;margin-right:5px;color:'+color+';pointer-events:none';
  icon.innerHTML=markup;
  button.prepend(icon);
 }
 addToolIcon(ruler,'#e9bd62','<g transform="rotate(-40 12 12)" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M4 3h16v5h-6v13h-4V8H4z" fill="currentColor" fill-opacity=".2"/><path d="M7 3v3m4-3v3m4-3v3m3-3v3m-8 6h2m-2 4h2"/></g>');
 addToolIcon(areaButton,'#73c9d8','<g stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M4 20 9 3a18 18 0 0 1 12 12z" fill="currentColor" fill-opacity=".22"/><path d="M4 20h16V4" fill="none" stroke-dasharray="2.5 2.5"/><circle cx="4" cy="20" r="2" fill="currentColor"/></g>');
 const rulerHome=document.createComment('ruler home'),areaHome=document.createComment('area home');
 ruler.before(rulerHome);area.before(areaHome);
 const nav=document.createElement('nav');nav.id='playerInteractionTools';nav.hidden=true;nav.setAttribute('aria-label','Map interaction tools');
 nav.style.cssText='position:absolute;top:12px;left:12px;z-index:86;display:grid;gap:5px;justify-items:start';
 const select=document.createElement('button');select.type='button';select.textContent='↖ Select';select.title='Return to token selection';nav.append(select);
 const target=document.createElement('button');target.type='button';target.textContent='◎ Target';target.title='Choose a target (T)';
 const compassRose=document.createElement('div');compassRose.id='toolbarCompassRoseWrap';compassRose.setAttribute('role','img');compassRose.setAttribute('aria-label','Compass rose: north, east, south, and west');
 compassRose.innerHTML='<svg id="toolbarCompassRoseSvg" viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="39" fill="#231e18" stroke="#9b8969" stroke-width="1"/><circle cx="60" cy="60" r="28" fill="none" stroke="#9b8969" stroke-width=".5" opacity=".45"/><g id="toolbarCompassRose"><path d="M60 60 45 45 60 51 75 45 69 60 75 75 60 69 45 75Z" fill="#89755b" stroke="#d8c5a0" stroke-width=".6"/><path d="M60 60 53 49 60 20 67 49Z" fill="#d48962" stroke="#ffe3a7" stroke-width="1"/><path d="M60 60 67 71 60 96 53 71Z" fill="#e8d7b4" stroke="#9b8969" stroke-width="1"/><path d="M60 60 71 53 96 60 71 67Z M60 60 49 67 24 60 49 53Z" fill="#b5a184" stroke="#e8d7b4" stroke-width=".6"/><path d="M60 20V60M60 60 96 60M60 60V96M60 60H24" stroke="#30281f" stroke-width=".8"/><circle cx="60" cy="60" r="4" fill="#f9e7bd" stroke="#30281f"/></g><g text-anchor="middle" dominant-baseline="central" font-family="system-ui" font-size="12" font-weight="650" fill="#e8d7b4"><text id="toolbarCompassN" x="60" y="11" fill="#ffcc91" font-size="16" font-weight="800">N</text><text id="toolbarCompassE" x="109" y="60">E</text><text id="toolbarCompassS" x="60" y="109">S</text><text id="toolbarCompassW" x="11" y="60">W</text></g></svg>';
 const section=canvas.closest('section');section.append(nav);
 const initiative=el('initiativePanel');
 function layoutInitiative(){
  if(!initiative||initiative.ownerDocument!==document)return;
  if(nav.hidden){initiative.style.removeProperty('top');initiative.style.removeProperty('max-height');return}
  const offset=nav.offsetTop+nav.offsetHeight+8;
  initiative.style.top=offset+'px';
  initiative.style.maxHeight='min(55%, max(0px, calc(100% - '+(offset+12)+'px)))';
 }
 const toolbarResize=new ResizeObserver(layoutInitiative);
 toolbarResize.observe(nav);
 toolbarResize.observe(section);

 const label=document.createElement('label');label.textContent='DM / player tool shortcuts ';const defaults={select:'s',area:'a',target:'t',measure:'r',marquee:'m'},inputs={};for(const [tool,caption] of Object.entries({select:'Select',area:'Area templates',target:'Target',measure:'Hold to measure',marquee:'Marquee select'})){const field=document.createElement('label');field.textContent=caption+' ';const input=document.createElement('input');input.type='text';input.maxLength=1;input.size=2;input.setAttribute('aria-label',caption+' shortcut');field.append(input);label.append(field);inputs[tool]=input}
 const displayLabel=document.createElement('div');displayLabel.textContent='Map display shortcuts ';for(const [tool,caption] of Object.entries({flags:'Flags',grid:'Hold to show grid'})){const field=document.createElement('label');field.textContent=caption+' ';const input=document.createElement('input');input.type='text';input.maxLength=1;input.size=2;input.setAttribute('aria-label',caption+' shortcut');field.append(input);displayLabel.append(field);inputs[tool]=input}el('preferencesTitle').after(displayLabel);
 const hint=document.createElement('small');hint.setAttribute('role','status');displayLabel.append(hint);el('preferencesTitle').after(label);
 let held=null,gridHeldCode=null;
 function releaseGrid(){gridHeldCode=null;setLocalGridHeld(false)}
 const storageKey=()=> 'battlemap.measureHoldKey:'+encodeURIComponent(roomProfile?.name||'local');
 function validKey(k){return /^[a-z]$/.test(k)&&!['e','l','c',String(pathKey).toLowerCase()].includes(k)}
 function keys(){const result={...defaults,flags:'f',grid:'g'};try{const legacy=localStorage.getItem(storageKey());if(validKey(legacy||'')&&!Object.values(result).includes(legacy))result.measure=legacy;const saved=JSON.parse(localStorage.getItem(storageKey()+'.tools')||'null');for(const t of Object.keys(result)){const v=saved?.[t];if(validKey(v||'')&&!Object.keys(result).some(other=>other!==t&&result[other]===v))result[t]=v}}catch{}return result}
 window.battlemapDisplayKeys=keys;
 function key(){return keys().measure}
 const manage=document.createElement('details');manage.hidden=true;manage.style.cssText='background:var(--panel,#292d27);color:inherit;padding:6px;max-width:240px;max-height:40vh;overflow:auto';
 const summary=document.createElement('summary');summary.textContent='My placed templates';manage.append(summary);
 const list=document.createElement('div');manage.append(list);el('areaOptions').append(manage);
 const originalCanEditArea=canEditArea,originalCanEditDifficultTerrain=canEditDifficultTerrain;
 canEditDifficultTerrain=function(){return roomProfile?.gm===false?false:originalCanEditDifficultTerrain()};
 canEditArea=function(a){return !(roomProfile?.gm===false&&a.shape==='difficult')&&originalCanEditArea(a)};
 let lastList='';
 function updateAreas(){
  const player=roomProfile?.gm===false&&playing;
  manage.hidden=!player;
  const showSize=!player&&el('areaShape').value==='difficult';
  el('areaSize').hidden=!showSize;el('areaSizeLabel').hidden=!showSize;if(!player||!areaMode)hoveredPlayerAreaId=null;
  const difficult=el('areaChoices').querySelector('[data-shape="difficult"]');
  if(difficult)difficult.hidden=player;
  el('difficultTerrainOption').hidden=player;
  if(!player)return;
  const own=areas.filter(a=>a.areaOwner===roomProfile.name&&Object.hasOwn(areaSizes,a.shape)&&a.shape!=='difficult');
  const signature=JSON.stringify([currentSceneId,roomProfile.name,roomState.paused,own]);
  if(signature===lastList)return;lastList=signature;
  manage.open=own.length>0;
  hoveredPlayerAreaId=null;list.replaceChildren();
  if(!own.length){list.textContent='No placed templates';return}
  for(const a of own){
   const row=document.createElement('div');row.style.cssText='display:flex;align-items:center;gap:4px;margin-top:4px';
   const name=document.createElement('span');name.style.flex='1';name.textContent=({cone3d:'3D cone'})[a.shape]||a.shape[0].toUpperCase()+a.shape.slice(1);name.textContent+=' · '+a.size*5+' ft · elevation '+Number((a.origin[2]*5).toFixed(2))+' ft';row.append(name);
   const resolve=()=>areas.find(x=>x.roomId===a.roomId&&canEditArea(x));
   const edit=document.createElement('button');edit.type='button';edit.textContent='Edit';edit.disabled=!!roomState.paused;edit.onclick=()=>{const current=resolve();if(!current)return;exitTool();const r=edit.getBoundingClientRect();openAreaEditor(current,r.right,r.top)};
   const del=document.createElement('button');del.type='button';del.textContent='🗑';del.title='Delete template';del.setAttribute('aria-label','Delete template');del.disabled=!!roomState.paused;del.onclick=async()=>{const current=resolve();if(current&&await changePlayerArea('area_delete',current))refresh()};
   const highlight=()=>{hoveredPlayerAreaId=a.roomId;draw()};
   const clear=()=>{if(hoveredPlayerAreaId===a.roomId){hoveredPlayerAreaId=null;draw()}};
   row.addEventListener('pointerenter',highlight);row.addEventListener('pointerleave',clear);
   row.addEventListener('focusin',highlight);row.addEventListener('focusout',e=>{if(!row.contains(e.relatedTarget))clear()});
   const move=document.createElement('button');move.type='button';move.textContent='↔';move.title='Move template';move.setAttribute('aria-label','Move template');move.disabled=!!roomState.paused;move.onclick=()=>{const current=resolve();if(!current)return;exitTool();movingPlayerTemplate=current.roomId;areaMode=true;message('Click a new location for this template. Escape cancels.');refresh()};
   row.append(edit);list.append(row);
  }
 }
 const originalRefresh=refresh;
 refresh=function(...args){const result=originalRefresh(...args);updateAreas();return result};
 function ownTemplatesExist(){return areas.some(a=>a.areaOwner===roomProfile?.name&&Object.hasOwn(areaSizes,a.shape)&&a.shape!=='difficult')}
 function update(){
  const player=roomProfile?.gm===false&&playing,dm=roomProfile?.gm!==false;
  nav.hidden=!player;label.hidden=!(player||dm);displayLabel.hidden=!(player||dm);updateAreas();
  if(player&&areaMode&&ownTemplatesExist())manage.open=true;
  if(player&&ruler.parentNode!==nav){nav.append(ruler,area,target,compassRose)}
  if(!player&&ruler.parentNode===nav){rulerHome.after(ruler);areaHome.after(area)}
  layoutInitiative();
  if(player){const k=keys();select.title='Select ('+k.select.toUpperCase()+')';areaButton.title='Area templates ('+k.area.toUpperCase()+')';target.title='Target ('+k.target.toUpperCase()+')';ruler.title='Measure (hold '+k.measure.toUpperCase()+')';select.setAttribute('aria-pressed',String(!measuring&&!areaMode&&!facingTarget));target.setAttribute('aria-pressed',String(!!facingTarget))}
 }
 function release(restore=true){
  if(!held)return;
  const old=held;held=null;
  if(old.profile!==roomProfile||old.scene!==currentSceneId)return;
  if(measuring){measuring=false;route=restore?old.route:null;if(restore){areaMode=old.areaMode;areaOrigin=old.areaOrigin;areaPreview=old.areaPreview;facingTarget=old.facingTarget;panMode=old.panMode}refresh()}
 }
 let marqueeArmed=false,marqueeDrag=null;
 const marqueeBox=document.createElement('div');marqueeBox.setAttribute('aria-hidden','true');
 marqueeBox.style.cssText='position:absolute;z-index:99;pointer-events:none;border:1px solid #f1d27d;background:#f1d27d22;display:none';
 section.append(marqueeBox);
 function finishMarquee(event){
  if(!marqueeDrag||event.pointerId!==marqueeDrag.pointerId)return;
  const start=marqueeDrag,startPoint=coords(event),left=Math.min(start.x,startPoint[0]),right=Math.max(start.x,startPoint[0]),top=Math.min(start.y,startPoint[1]),bottom=Math.max(start.y,startPoint[1]);
  marqueeDrag=null;marqueeArmed=false;marqueeBox.style.display='none';
  if(roomProfile?.gm===false)return;
  const selectedItems=(playing?tokens:pieces).filter(item=>{
   if(playing&&item.type!=='standee'||playing&&standeeHidden(item))return false;
   const [width,depth]=dimensions(item),z=item.z||0;
   const corners=[[item.x,item.y],[item.x+width,item.y],[item.x+width,item.y+depth],[item.x,item.y+depth]]
    .map(([x,y])=>point(x,y,z));
   const xs=corners.map(p=>p[0]),ys=corners.map(p=>p[1]);
   return Math.max(...xs)>=left&&Math.min(...xs)<=right&&Math.max(...ys)>=top&&Math.min(...ys)<=bottom;
  });
  if(playing){playStandeeGroup.clear();for(const item of selectedItems)playStandeeGroup.add(item);selected=null;}
  else{group.clear();for(const item of selectedItems)group.add(item);selected=selectedItems[0]||null;}
  message(selectedItems.length?selectedItems.length+(playing?' standee(s)':' terrain piece(s)')+' selected.':'No objects selected.');refresh();
 }
 canvas.addEventListener('pointerdown',event=>{
  if(!marqueeArmed||roomProfile?.gm===false||event.button!==0||event.target!==canvas)return;
  event.preventDefault();event.stopImmediatePropagation();
  const [x,y]=coords(event);marqueeDrag={pointerId:event.pointerId,x,y,clientX:event.clientX,clientY:event.clientY};
  marqueeBox.style.display='block';marqueeBox.style.left=x+'px';marqueeBox.style.top=y+'px';marqueeBox.style.width='0';marqueeBox.style.height='0';
 },true);
 window.addEventListener('pointermove',event=>{
  if(!marqueeDrag||event.pointerId!==marqueeDrag.pointerId)return;
  event.preventDefault();event.stopImmediatePropagation();
  const [x,y]=coords(event),left=Math.min(marqueeDrag.x,x),top=Math.min(marqueeDrag.y,y);
  marqueeBox.style.left=left+'px';marqueeBox.style.top=top+'px';marqueeBox.style.width=Math.abs(x-marqueeDrag.x)+'px';marqueeBox.style.height=Math.abs(y-marqueeDrag.y)+'px';
 },true);
 window.addEventListener('pointerup',finishMarquee,true);
 window.addEventListener('pointercancel',event=>{if(marqueeDrag?.pointerId===event.pointerId){marqueeDrag=null;marqueeBox.style.display='none'}},true);
 select.onclick=()=>{release(false);marqueeArmed=false;if(carry)cancelMove();exitTool();message('Select or drag your token.');update()};
 target.onclick=()=>{release(false);if(carry||drag||roomState.paused)return;const controlled=tokens.filter(t=>ownsRoomStandee(t)&&!standeeHidden(t));const actor=controlled.includes(selected)?selected:controlled.find(t=>t.roomId===roomProfile.characterKey)??(controlled.length===1?controlled[0]:null);if(actor){exitTool();armFacingTarget(actor);update()}else message('Select your character first.')};
 ruler.addEventListener('click',()=>release(false),true);areaButton.addEventListener('click',()=>release(false),true);
 el('preferences').addEventListener('click',()=>{const k=keys();for(const t in inputs)inputs[t].value=k[t].toUpperCase();hint.textContent=''},true);
 for(const t in inputs)inputs[t].onchange=()=>{const k=keys(),v=inputs[t].value.toLowerCase();if(!validKey(v)||(['flags','grid'].includes(t)&&['s','a','t','r','w'].includes(v))||Object.keys(k).some(other=>other!==t&&k[other]===v)){hint.textContent=' Choose an unused letter (reserved shortcuts cannot be reused).';inputs[t].value=k[t].toUpperCase();return}k[t]=v;try{localStorage.setItem(storageKey()+'.tools',JSON.stringify(k));hint.textContent=' Saved on this device.'}catch{hint.textContent=' Could not save shortcut.'}update();drawJournalPins()};
 window.addEventListener('keydown',e=>{
  if(e.ctrlKey||e.metaKey||e.altKey||e.shiftKey||e.target?.closest?.('input,textarea,select,[contenteditable]')||document.querySelector('dialog[open]'))return;
  const k=keys(),pressed=e.key.toLowerCase();
  if(pressed===k.flags||pressed===k.grid){e.preventDefault();e.stopImmediatePropagation();if(!e.repeat){if(pressed===k.flags)cycleGuideposts();else{gridHeldCode=e.code;setLocalGridHeld(true)}}return}
  const dm=roomProfile?.gm!==false,player=roomProfile?.gm===false&&playing;
  if(!dm&&!player)return;
  if(e.key==='Escape'&&(held||measuring||areaMode||facingTarget||marqueeArmed)){e.preventDefault();e.stopImmediatePropagation();release(false);marqueeArmed=false;marqueeDrag=null;marqueeBox.style.display='none';exitTool();update();return}
  const action=Object.keys(k).find(t=>k[t]===pressed);
  if(!action){if(pressed==='t'){e.stopImmediatePropagation()}return}
  if(!dm&&action==='marquee')return;
  if(carry||drag||spellPlacement||pendingPolymorph||visionTool||journalPlacing||playerNoteMoveDraft)return;
  e.preventDefault();e.stopImmediatePropagation();if(e.repeat)return;
  if(action==='marquee'){release(false);marqueeArmed=!marqueeArmed;exitTool();message(marqueeArmed?'Drag across the map to select objects. Press '+k.marquee.toUpperCase()+' again or Esc to cancel.':'Marquee selection canceled.');return}
  if(action!=='measure'){
   release(false);
   if(action==='select'){if(dm){marqueeArmed=false;exitTool();message('Select or drag objects.')}else select.click()}
   else if(action==='area')areaButton.click();
   else if(action==='target'){
    if(player)target.click();
    else{const actor=selected?.type==='standee'&&tokens.includes(selected)?selected:playCombatStandee;if(actor&&tokens.includes(actor)&&!standeeHidden(actor)&&(!playing||roomProfile?.gm!==false||ownsRoomStandee(actor)&&!roomState.paused)){gmVisionStandee=null;armFacingTarget(actor)}else message('Select a standee first.')}
   }
   update();return
  }
  if(held||measuring)return;
  held={code:e.code,profile:roomProfile,scene:currentSceneId,route,areaMode,areaOrigin,areaPreview,facingTarget,panMode};
  route=null;areaMode=false;areaOrigin=null;areaPreview=null;facingTarget=null;panMode=false;measuring=true;message('Click two points to measure. Release '+key().toUpperCase()+' to return.');refresh();
 },true);
 window.addEventListener('keyup',e=>{if(gridHeldCode&&e.code===gridHeldCode){releaseGrid();e.preventDefault()}if(held&&e.code===held.code){e.preventDefault();release()}},true);
 window.addEventListener('blur',()=>{releaseGrid();release()});
 document.addEventListener('visibilitychange',()=>{if(document.hidden){releaseGrid();release()}});
 const observer=new MutationObserver(update);observer.observe(document.body,{attributes:true,attributeFilter:['class']});observer.observe(ruler,{attributes:true,attributeFilter:['aria-pressed']});observer.observe(areaButton,{attributes:true,attributeFilter:['aria-pressed']});
 update();
})();
