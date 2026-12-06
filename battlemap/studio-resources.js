"use strict";

// Resource counters are private by default and stored by the server beside the
// standee's private combat record. Dungeon transfers already carry that record.
(()=>{
 const dialog=document.createElement('dialog');
 dialog.id='characterResourcesDialog';
 dialog.className='form-dialog';
 dialog.setAttribute('aria-labelledby','characterResourcesTitle');
 dialog.innerHTML='<form method="dialog" class="character-resources-form"><div class="resource-dialog-header"><div><h2 id="characterResourcesTitle">Character resources</h2><p id="characterResourcesStatus" role="status"></p></div><button type="submit">Close</button></div><div id="characterResourcesList"></div><div class="resource-dialog-actions"><button id="characterResourceAdd" type="button">Add counter</button><button id="characterResourcePreset" type="button" aria-expanded="false" aria-controls="characterResourcePresetPicker">Choose class resources</button><button id="characterResourceSave" type="button">Save resources</button></div><section id="characterResourcePresetPicker" class="resource-preset-picker" hidden aria-label="Choose D&amp;D class resources"><div class="resource-preset-heading"><div><h3>Choose class resources</h3><p>Select counters to add. Set current, maximum, and reset rules in the editor.</p></div><span id="characterResourcePresetCount" role="status"></span></div><div id="characterResourcePresetGroups"></div><div class="resource-preset-actions"><button id="characterResourcePresetAdd" type="button" disabled>Add selected resources</button><button id="characterResourcePresetCancel" type="button">Cancel</button></div></section><fieldset class="resource-rest"><legend>Rest</legend><p>Preview which counters will reset before applying the rest.</p><div class="resource-rest-actions"><button id="characterShortRest" type="button">Preview short rest</button><button id="characterLongRest" type="button">Preview long rest</button></div></fieldset></form>';
 document.body.append(dialog);
 const list=dialog.querySelector('#characterResourcesList'),status=dialog.querySelector('#characterResourcesStatus');
 const presetPicker=dialog.querySelector('#characterResourcePresetPicker');
 const presetGroups=dialog.querySelector('#characterResourcePresetGroups');
 const presetCount=dialog.querySelector('#characterResourcePresetCount');
 const presetAdd=dialog.querySelector('#characterResourcePresetAdd');
 const addHudButton=document.createElement('button');
 addHudButton.type='button';addHudButton.id='hudResourcesOpen';addHudButton.textContent='Resources';
 el('standeeHudForm').querySelector('.radial-actions').prepend(addHudButton);
 const toolbarButton=document.createElement('button');
 toolbarButton.type='button';toolbarButton.id='characterResourcesOpen';toolbarButton.textContent='Resources';toolbarButton.title='Open resources for the selected character';
 el('initiativeToggle').after(toolbarButton);
 const resourceBar=document.createElement('div');
 resourceBar.id='characterResourceBar';
 resourceBar.setAttribute('aria-label','Character resource bar');
 resourceBar.innerHTML='<div class="resource-bar-title"><strong>Resources</strong><span id="characterResourceBarName">Select a character</span></div><span id="characterResourceBarStatus" role="status"></span><div id="characterResourceBarCounters"></div><div id="characterResourceSpellMenu" class="resource-bar-spell-menu"></div><div class="resource-bar-actions"><button id="characterResourceBarManage" type="button" disabled>Manage</button><button id="characterResourceBarDock" type="button">Dock</button><button id="characterResourceBarPopout" type="button">Pop out</button></div>';
 el('map').parentElement.append(resourceBar);
 const resourceBarName=resourceBar.querySelector('#characterResourceBarName');
 const resourceBarStatus=resourceBar.querySelector('#characterResourceBarStatus');
 const resourceBarCounters=resourceBar.querySelector('#characterResourceBarCounters');
 const resourceBarManage=resourceBar.querySelector('#characterResourceBarManage');
 const resourceBarDock=resourceBar.querySelector('#characterResourceBarDock');
 const resourceBarPopout=resourceBar.querySelector('#characterResourceBarPopout');
 const resourceBarSpellMenu=resourceBar.querySelector('#characterResourceSpellMenu');
 const resourceBarHost=el('resourceBarHost');
 let target=null,draft=[],canManage=false,loading=false;
 let resourceBarToken=null,resourceBarKey=null,resourceBarResources=[],resourceBarCanManage=false,resourceBarRequest=0,resourceBarSaving=false;
 let resourceBarDocked=false,spellMenuCloseTimer=null;
 function makeId(){return 'r-'+crypto.randomUUID()}
 function clone(value){return JSON.parse(JSON.stringify(value))}
 function canManageToken(token){return roomProfile?.gm===true||roomProfile?.gm===false&&ownsRoomStandee(token)||!roomProfile}
 function renderResourceBar(){
  const token=resourceBarToken;
  const spellWasOpen=resourceBar.dataset.spellOpen==='true';
  resourceBar.hidden=!!roomProfile&&!roomState.sceneId&&!currentSceneId;
  resourceBarName.textContent=token?(token.playerDisplayName||token.displayName||token.name||'Selected character'):'Select a character standee';
  resourceBarManage.disabled=!token||!resourceBarCanManage||resourceBarSaving;
  resourceBarDock.textContent=resourceBarDocked?'Undock':'Dock';
  resourceBar.dataset.docked=String(resourceBarDocked);
  resourceBarCounters.replaceChildren();
  resourceBarSpellMenu.replaceChildren();
  if(!token){resourceBar.dataset.spellOpen='false';resourceBarStatus.textContent='Choose a character on the map to see counters.';return}
  if(!resourceBarResources.length){resourceBar.dataset.spellOpen='false';resourceBarStatus.textContent=resourceBarCanManage?'No counters yet. Use Manage to add some.':'No shared counters.';return}
  resourceBarStatus.textContent=resourceBarCanManage?'':'Shared counters';
  const spellSlots=resourceBarResources.filter(resource=>resource.kind==='spell');
  const counters=resourceBarResources.filter(resource=>resource.kind!=='spell');
  const appendCounter=(container,resource,isSpell=false)=>{
   const item=document.createElement('div');item.className='resource-bar-counter';
   if(isSpell)item.classList.add('resource-bar-counter-spell');
   const label=document.createElement('strong');label.textContent=resource.name;label.title=resource.name;
   const value=document.createElement('output');value.textContent=resource.current+' / '+resource.max;
   const actions=document.createElement('div');actions.className='resource-bar-counter-actions';
   if(resourceBarCanManage){
    for(const [delta,glyph] of [[-1,'−'],[1,'+']]){
     const button=document.createElement('button');button.type='button';button.textContent=glyph;button.disabled=resourceBarSaving||delta<0&&resource.current<=0||delta>0&&resource.current>=resource.max;
     button.setAttribute('aria-label',(delta<0?'Decrease ':'Increase ')+resource.name);
     button.onclick=()=>void adjustResourceBar(resource.id,delta);actions.append(button);
    }
   }
   item.append(label,value,actions);container.append(item);
  };
  counters.forEach(resource=>appendCounter(resourceBarCounters,resource));
  if(spellSlots.length){
   const trigger=document.createElement('button');trigger.type='button';trigger.id='resourceSpellSlotsToggle';trigger.className='resource-bar-spell-trigger';
   trigger.textContent='Spell slots · '+spellSlots.length;trigger.setAttribute('aria-haspopup','true');trigger.setAttribute('aria-expanded','false');
   trigger.onmouseenter=()=>setSpellMenuOpen(true);trigger.onmouseleave=()=>scheduleSpellMenuClose();
   trigger.onfocus=()=>setSpellMenuOpen(true);trigger.onblur=event=>{if(!resourceBarSpellMenu.contains(event.relatedTarget))scheduleSpellMenuClose()};
   trigger.onclick=()=>setSpellMenuOpen(resourceBar.dataset.spellOpen!=='true');
   trigger.onkeydown=event=>{if(event.key==='Escape'){setSpellMenuOpen(false);trigger.blur()}};
   resourceBarCounters.prepend(trigger);
   const heading=document.createElement('strong');heading.className='resource-bar-spell-heading';heading.textContent='Spell slots';resourceBarSpellMenu.append(heading);
   spellSlots.slice().sort((a,b)=>Number((a.name.match(/Level (\d+)/)||[])[1]||0)-Number((b.name.match(/Level (\d+)/)||[])[1]||0)).forEach(resource=>appendCounter(resourceBarSpellMenu,resource,true));
   resourceBarSpellMenu.onmouseenter=()=>{if(spellMenuCloseTimer)clearTimeout(spellMenuCloseTimer)};
   resourceBarSpellMenu.onmouseleave=()=>scheduleSpellMenuClose();
   resourceBarSpellMenu.onfocusout=event=>{if(!resourceBarSpellMenu.contains(event.relatedTarget))scheduleSpellMenuClose()};
   const barRect=resourceBar.getBoundingClientRect(),triggerRect=trigger.getBoundingClientRect();
   resourceBarSpellMenu.style.left=Math.max(0,Math.min(triggerRect.left-barRect.left,barRect.width-300))+'px';
   setSpellMenuOpen(spellWasOpen);
  }else{
   resourceBar.dataset.spellOpen='false';
  }
 }
 function setSpellMenuOpen(open){
  if(spellMenuCloseTimer){clearTimeout(spellMenuCloseTimer);spellMenuCloseTimer=null}
  resourceBar.dataset.spellOpen=String(open);
  resourceBar.querySelector('#resourceSpellSlotsToggle')?.setAttribute('aria-expanded',String(open));
 }
 function scheduleSpellMenuClose(){
  if(spellMenuCloseTimer)clearTimeout(spellMenuCloseTimer);
  spellMenuCloseTimer=setTimeout(()=>{
   if(!resourceBarSpellMenu.matches(':hover')&&!resourceBarSpellMenu.contains(document.activeElement)&&!resourceBar.querySelector('#resourceSpellSlotsToggle')?.matches(':hover,:focus'))setSpellMenuOpen(false);
  },120);
 }
 function resourceBarSelection(){
  if(selected?.type==='standee')return selected;
  if(roomProfile?.gm!==false)return null;
  const owned=tokens.filter(token=>token.type==='standee'&&ownsRoomStandee(token));
  return owned.find(token=>token.roomId===roomProfile.characterKey)||owned[0]||null;
 }
 async function updateResourceBar(force=false){
  const token=resourceBarSelection();
  const profile=roomProfile,scene=roomState.sceneId||currentSceneId||null;
  const identity=token?(token.roomId||token.id||token.name||'standee'):null;
  const key=token?JSON.stringify([profile?.token||'local',scene,identity]):null;
  resourceBarToken=token;resourceBarCanManage=!!token&&canManageToken(token);
  if(!force&&key===resourceBarKey){renderResourceBar();return}
  resourceBarKey=key;resourceBarResources=[];const request=++resourceBarRequest;
  if(!token){renderResourceBar();return}
  resourceBarStatus.textContent='Loading counters…';renderResourceBar();
  try{
   const result=profile?await roomRpc('resources',{ticket:profile.token,requested_scene:roomState.sceneId,object_id:token.roomId,operation:'get',expected_revision:roomRevision}):{resources:Array.isArray(token.resources)?token.resources:[]};
   if(request!==resourceBarRequest||profile!==roomProfile||key!==resourceBarKey)return;
   resourceBarResources=Array.isArray(result.resources)?clone(result.resources):[];
   renderResourceBar();
  }catch(error){
   if(request!==resourceBarRequest||profile!==roomProfile||key!==resourceBarKey)return;
   resourceBarStatus.textContent=error.message;renderResourceBar();
  }
 }
 resourceBarManage.onclick=()=>{if(resourceBarToken)void openFor(resourceBarToken)};
 function dockResourceBar(){
  if(resourceBarHost&&!resourceBarDocked){resourceBarHost.append(resourceBar);resourceBarDocked=true;renderResourceBar();updateResourceBarOffset()}
 }
 function undockResourceBar(){
  if(resourceBarDocked){el('map').parentElement.append(resourceBar);resourceBarDocked=false;renderResourceBar();updateResourceBarOffset()}
 }
 function updateResourceBarOffset(){
  const offset=resourceBar.hidden||resourceBarDocked?0:resourceBar.offsetHeight+8;
  document.documentElement.style.setProperty('--resource-bar-offset',offset+'px');
 }
 function popOutResourceBar(wasDocked=resourceBarDocked){
  if(!resourceBarDocked)window.showCharacterResourcesPanel?.(true);
  const win=window.detachCharacterResources?.(closeRequested=>{
   if(!wasDocked){undockResourceBar();return false}
   return !closeRequested;
  });
  if(!win&&!wasDocked){undockResourceBar();window.showCharacterResourcesPanel?.(false)}
  return win;
 }
 resourceBarDock.onclick=()=>{
  if(resourceBarDocked){undockResourceBar();window.showCharacterResourcesPanel?.(false)}
  else{dockResourceBar();window.showCharacterResourcesPanel?.(true)}
 };
 resourceBarPopout.onclick=()=>window.popOutCharacterResources?.(resourceBarDocked);
 window.dockCharacterResourceBar=dockResourceBar;
 window.undockCharacterResourceBar=undockResourceBar;
 window.isCharacterResourceBarDocked=()=>resourceBarDocked;
 window.popOutCharacterResources=popOutResourceBar;
 function applyVisibility(){
  const token=hudToken;
  addHudButton.hidden=roomProfile?.gm===false&&!ownsRoomStandee(token);
 }
 function resourceRow(resource,index){
  const row=document.createElement('fieldset');row.className='character-resource-row';
  row.dataset.resourceId=resource.id;
  const legend=document.createElement('legend');legend.textContent=resource.name;row.append(legend);
  const grid=document.createElement('div');grid.className='character-resource-fields';
  const field=(labelText,type,value,name)=>{
   const label=document.createElement('label');label.textContent=labelText;
   const input=document.createElement('input');input.type=type;input.value=value;
   if(type==='number'){input.min='0';input.max='99999';input.step='1'}
   input.disabled=!canManage;input.setAttribute('aria-label',resource.name+' '+labelText);
   input.onchange=()=>{const parsed=type==='number'?Number(input.value):input.value;if(type==='number'&&(!Number.isInteger(parsed)||parsed<0||parsed>99999||name==='current'&&parsed>draft[index].max)){input.value=String(resource[name]);return}draft[index][name]=type==='text'?parsed.trim():parsed;if(name==='name'){legend.textContent=draft[index].name}if(name==='max'&&draft[index].current>parsed){draft[index].current=parsed;render()}};
   label.append(input);grid.append(label);return input;
  };
  field('Name','text',resource.name,'name').maxLength=40;
  const current=field('Current','number',resource.current,'current');
  current.dataset.resourceField='current';
  const currentLabel=current.closest('label');
  const adjust=document.createElement('div');adjust.className='bar resource-adjust';
  for(const [delta,label] of [[-1,'−'],[1,'+']]){const button=document.createElement('button');button.type='button';button.textContent=label;button.disabled=!canManage;button.setAttribute('aria-label',(delta<0?'Decrease ':'Increase ')+resource.name);button.onclick=()=>{draft[index].current=Math.max(0,Math.min(draft[index].max,draft[index].current+delta));current.value=String(draft[index].current)};adjust.append(button)}
  currentLabel.append(adjust);
  field('Maximum','number',resource.max,'max');
  const resetLabel=document.createElement('label');resetLabel.textContent='Reset rule';
  const reset=document.createElement('select');
  for(const [value,label] of [['manual','Manual'],['short','Short rest'],['long','Long rest']]){const option=document.createElement('option');option.value=value;option.textContent=label;reset.append(option)}
  reset.value=resource.reset;reset.disabled=!canManage;reset.onchange=()=>draft[index].reset=reset.value;resetLabel.append(reset);grid.append(resetLabel);
  const visibleLabel=document.createElement('label');visibleLabel.className='resource-visible';
  const visible=document.createElement('input');visible.type='checkbox';visible.checked=!!resource.visible;visible.disabled=!canManage;visible.onchange=()=>draft[index].visible=visible.checked;
  visibleLabel.append(visible,document.createTextNode('Visible to other players'));grid.append(visibleLabel);
  const kind=document.createElement('small');kind.className='resource-kind';kind.textContent=resource.kind==='custom'?'Custom counter':resource.kind==='spell'?'Spell slot':resource.kind==='pact'?'Pact magic':resource.kind==='hitDice'?'Hit dice':'';grid.append(kind);
  const remove=document.createElement('button');remove.type='button';remove.className='resource-remove';remove.textContent='Remove';remove.disabled=!canManage;
  remove.onclick=()=>{draft.splice(index,1);render()};grid.append(remove);
  row.append(grid);list.append(row);
 }
 function render(){
  list.replaceChildren();
  for(const id of ['characterResourceAdd','characterResourcePreset','characterResourceSave','characterShortRest','characterLongRest'])dialog.querySelector('#'+id).disabled=!canManage;
  if(!draft.length){list.textContent='No resource counters yet. Add one manually or choose class resources.';updatePresetPickerState();return}
  draft.forEach(resourceRow);
  updatePresetPickerState();
 }
 function updatePresetPickerState(){
  const checkboxes=[...presetGroups.querySelectorAll('input[type=checkbox]')];
  const selected=checkboxes.filter(input=>input.checked&&!input.disabled).length;
  const available=Math.max(0,40-draft.length);
  presetCount.textContent=selected+' selected · '+available+' counter'+(available===1?'':'s')+' available';
  presetAdd.disabled=!canManage||selected===0||selected>available;
  if(selected>available)presetCount.textContent+=' · reduce selection to fit the 40-counter limit';
 }
 function buildPresetPicker(){
  presetGroups.replaceChildren();
  for(const [groupIndex,group] of dndResourcePresetGroups.entries()){
   const details=document.createElement('details');details.className='resource-preset-group';details.open=groupIndex===0;
   const summary=document.createElement('summary');summary.textContent=group.name;details.append(summary);
   const options=document.createElement('div');options.className='resource-preset-options';
   for(const preset of group.resources){
    const label=document.createElement('label');label.className='resource-preset-option';
    const checkbox=document.createElement('input');checkbox.type='checkbox';checkbox.value=preset.id;
    const name=document.createElement('span');name.textContent=preset.name;
    const existing=draft.some(resource=>resource.name===preset.name);
    checkbox.disabled=existing;
    checkbox.addEventListener('change',updatePresetPickerState);
    label.append(checkbox,name);
    const note=document.createElement('small');note.textContent=existing?'Already added':preset.reset==='manual'?'Manual reset':preset.reset==='short'?'Short rest':'Long rest';label.append(note);
    options.append(label);
   }
   details.append(options);presetGroups.append(details);
  }
  updatePresetPickerState();
 }
 async function openFor(token){
  if(loading||!token||token.type!=='standee')return;
  target=token;loading=true;status.textContent='Loading resources…';list.replaceChildren();
  canManage=canManageToken(token);
  try{
   if(roomProfile){
    const result=await roomRpc('resources',{ticket:roomProfile.token,requested_scene:roomState.sceneId,object_id:token.roomId,operation:'get',expected_revision:roomRevision});
    draft=Array.isArray(result.resources)?clone(result.resources):[];
   }else draft=Array.isArray(token.resources)?clone(token.resources):[];
   status.textContent=canManage?'Counters are private unless you turn on visibility.':'Showing counters this player chose to share.';
   if(token===resourceBarToken){resourceBarResources=clone(draft);resourceBarCanManage=canManage;renderResourceBar()}
   render();dialog.show();
  }catch(error){status.textContent=error.message;dialog.show()}
  finally{loading=false}
 }
 async function adjustResourceBar(id,delta){
  const token=resourceBarToken;
  if(!token||!resourceBarCanManage||resourceBarSaving)return;
  const index=resourceBarResources.findIndex(resource=>resource.id===id);
  if(index<0)return;
  const next=clone(resourceBarResources),resource=next[index];
  resource.current=Math.max(0,Math.min(resource.max,resource.current+delta));
  if(resource.current===resourceBarResources[index].current)return;
  resourceBarSaving=true;resourceBarStatus.textContent='Saving…';renderResourceBar();
  try{
   const validated=validateResourceCounters(next);
   if(roomProfile){
    const result=await roomRpc('resources',{ticket:roomProfile.token,requested_scene:roomState.sceneId,object_id:token.roomId,operation:'save',value:validated,expected_revision:roomRevision});
    resourceBarResources=Array.isArray(result.resources)?clone(result.resources):clone(validated);
    await pollRoom();
   }else{
    remember();token.resources=clone(validated);resourceBarResources=clone(validated);
   }
   if(target===token&&dialog.open){
    const updated=resourceBarResources.find(item=>item.id===id);
    const edited=draft.find(item=>item.id===id);
    if(updated&&edited){
     edited.current=Math.min(updated.current,edited.max);
     const row=[...list.querySelectorAll('.character-resource-row')].find(item=>item.dataset.resourceId===id);
     const input=row?.querySelector('[data-resource-field="current"]');
     if(input)input.value=String(edited.current);
    }
   }
   resourceBarStatus.textContent='Saved.';
  }catch(error){resourceBarStatus.textContent=error.message}
  finally{resourceBarSaving=false;renderResourceBar()}
 }
 addHudButton.onclick=()=>openFor(hudToken);
 toolbarButton.onclick=()=>{
  const token=resourceBarSelection();
  if(!token){
   status.textContent='Select a character standee on the map first.';
   dialog.show();
   return;
  }
  void openFor(token);
 };
 el('standeeHudForm').addEventListener('change',applyVisibility);
 const originalOpenStandeeHud=openStandeeHud;
 openStandeeHud=function(...args){const value=originalOpenStandeeHud.apply(this,args);applyVisibility();return value};
 el('characterResourceAdd').onclick=()=>{
  if(!canManage||draft.length>=40)return;
  const name=prompt('Counter name');if(!name||!name.trim())return;
  draft.push({id:makeId(),name:name.trim().slice(0,40),current:0,max:0,reset:'manual',visible:false,kind:'custom'});render();
 };
 buildPresetPicker();
 el('characterResourcePreset').onclick=()=>{
  if(!canManage)return;
  presetPicker.hidden=!presetPicker.hidden;
  el('characterResourcePreset').setAttribute('aria-expanded',String(!presetPicker.hidden));
  if(!presetPicker.hidden)buildPresetPicker();
 };
 presetAdd.onclick=()=>{
  if(!canManage)return;
  const selected=[...presetGroups.querySelectorAll('input[type=checkbox]:checked:not(:disabled)')].map(input=>input.value);
  if(!selected.length)return;
  try{
   const count=selected.length;
   draft=addSelectedResourcePresets(draft,selected,makeId);
   buildPresetPicker();render();
   status.textContent='Added '+count+' class resource'+(count===1?'':'s')+'. Set values, then save resources.';
  }catch(error){status.textContent=error.message}
 };
 el('characterResourcePresetCancel').onclick=()=>{
  presetPicker.hidden=true;el('characterResourcePreset').setAttribute('aria-expanded','false');
 };
 async function save(next,restKind=null){
  const savedTarget=target;
  if(!savedTarget||!canManage)return;
  const maxHp=Number(savedTarget.maxHp);
  const longRestMaxHp=restKind==='long'&&Number.isInteger(maxHp)&&maxHp>0?maxHp:null;
  let hpRestoreError='';status.textContent='Saving…';
  try{
   next=restKind?resetResourceCounters(next,restKind):validateResourceCounters(next);
   if(roomProfile){
    const result=await roomRpc('resources',{ticket:roomProfile.token,requested_scene:roomState.sceneId,object_id:savedTarget.roomId,operation:restKind?'rest':'save',value:restKind?{kind:restKind}:next,expected_revision:roomRevision});
    if(Array.isArray(result.resources))draft=clone(result.resources);
    if(longRestMaxHp!==null){
     try{
      await pollRoom();
      try{await customizeRoomObject(savedTarget,'stats',{hp:String(longRestMaxHp)})}
      catch(error){
       if(error.kind!=='conflict')throw error;
       await pollRoom();
       await customizeRoomObject(savedTarget,'stats',{hp:String(longRestMaxHp)});
      }
      savedTarget.hp=longRestMaxHp;refresh();
     }
     catch(error){hpRestoreError=error.message}
    }
    await pollRoom();
   }else{
    remember();savedTarget.resources=clone(next);draft=clone(savedTarget.resources);
    if(longRestMaxHp!==null){changeCombatStats(savedTarget,{hp:longRestMaxHp});refresh()}
   }
   status.textContent=hpRestoreError?'Rest counters reset, but HP could not be restored: '+hpRestoreError:restKind?(restKind==='short'?'Short':'Long')+' rest applied.':'Resources saved.';render();
   const isBarTarget=savedTarget===resourceBarToken||!!savedTarget.roomId&&savedTarget.roomId===resourceBarToken?.roomId||!savedTarget.roomId&&savedTarget.id===resourceBarToken?.id;
   if(isBarTarget){
    resourceBarResources=clone(draft);resourceBarCanManage=canManageToken(resourceBarToken||savedTarget);renderResourceBar();
    if(restKind)await updateResourceBar(true);
   }
  }catch(error){status.textContent=error.message}
 }
 el('characterResourceSave').onclick=()=>save(draft);
 for(const [id,kind] of [['characterShortRest','short'],['characterLongRest','long']])el(id).onclick=()=>{
  const affected=draft.filter(resource=>resource.reset===kind);
  const maxHp=Number(target?.maxHp);
  const hitPointChange=kind==='long'?(Number.isInteger(maxHp)&&maxHp>0?'Hit points: '+(target.hp??'unknown')+' → '+maxHp:'Hit points: unchanged (maximum HP is not set).'):null;
  if(!affected.length&&!hitPointChange){status.textContent='No counters are set to reset on a '+kind+' rest.';return}
  const preview=[...affected.map(resource=>resource.name+': '+resource.current+' → '+resource.max),...(hitPointChange?[hitPointChange]:[])].join('\n');
  if(confirm('Preview '+kind+' rest. These counters will reset:\n\n'+preview+'\n\nApply this rest?'))void save(draft,kind);
 };
 toolbarButton.disabled=false;
 addHudButton.hidden=true;
 resourceBar.dataset.collapsed='false';
 const originalRefresh=refresh;
 refresh=function(...args){const result=originalRefresh(...args);void updateResourceBar();return result};
 window.updateCharacterResourceBar=()=>void updateResourceBar();
 if(typeof ResizeObserver!=='undefined')new ResizeObserver(updateResourceBarOffset).observe(resourceBar);
 updateResourceBarOffset();
 const cameraToolbar=el('cameraToolbar');
 const cameraCube=el('viewCube');
 const workspaceSidebar=el('workspaceSidebar');
 const updateResourceBarDock=()=>{
  const toolbarDocked=!cameraToolbar.hasAttribute('data-floating')&&!cameraToolbar.hasAttribute('data-popped-out');
  let offset=toolbarDocked?cameraToolbar.offsetHeight+8:0;
  if(!resourceBar.hidden&&!resourceBarDocked&&!cameraCube.closest('#cameraPanel')&&cameraCube.getClientRects().length&&!cameraCube.hasAttribute('data-popped-out')){
   const bar=resourceBar.getBoundingClientRect(),cube=cameraCube.getBoundingClientRect();
   const bottom=innerHeight-(12+offset),top=bottom-resourceBar.offsetHeight;
   if(bar.left<cube.right&&bar.right>cube.left&&cube.bottom>top&&cube.top<bottom)offset=Math.max(offset,innerHeight-cube.top-4);
  }
  let workspaceOffset=24;
  if(!resourceBarDocked&&!resourceBar.hidden&&workspaceSidebar&&!workspaceSidebar.hidden&&workspaceSidebar.getClientRects().length){
   const bounds=el('map').parentElement.getBoundingClientRect(),panel=workspaceSidebar.getBoundingClientRect();
   const overlapsBar=panel.bottom>bounds.bottom-resourceBar.offsetHeight-16&&panel.top<bounds.bottom;
   if(overlapsBar){
    const available=panel.left-bounds.left-24;
    if(available<520)offset=Math.max(offset,bounds.bottom-panel.top+12);
    else workspaceOffset=Math.max(24,bounds.right-panel.left+24);
   }
  }
  document.documentElement.style.setProperty('--resource-toolbar-offset',offset+'px');
  document.documentElement.style.setProperty('--resource-workspace-offset',workspaceOffset+'px');
 };
 if(typeof ResizeObserver!=='undefined')new ResizeObserver(updateResourceBarDock).observe(resourceBar);
 if(typeof ResizeObserver!=='undefined')new ResizeObserver(updateResourceBarDock).observe(cameraToolbar);
 new MutationObserver(updateResourceBarDock).observe(cameraToolbar,{attributes:true,attributeFilter:['data-floating','data-popped-out','data-toolbar-minimized']});
 if(typeof ResizeObserver!=='undefined')new ResizeObserver(updateResourceBarDock).observe(cameraCube);
 new MutationObserver(updateResourceBarDock).observe(cameraCube,{attributes:true,attributeFilter:['data-floating','data-popped-out','data-compass-minimized','data-controls-minimized','data-expanded','style']});
 if(typeof ResizeObserver!=='undefined')new ResizeObserver(updateResourceBarDock).observe(workspaceSidebar);
 new MutationObserver(updateResourceBarDock).observe(workspaceSidebar,{attributes:true,attributeFilter:['hidden','style','class']});
 window.addEventListener('resize',updateResourceBarDock);
 updateResourceBarDock();
 void updateResourceBar(true);
})();
