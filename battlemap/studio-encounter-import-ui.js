"use strict";
{
 const dialog=document.createElement('dialog');
 document.body.append(dialog);
 async function openImport(preselectedRun=''){
  if(!roomProfile?.gm||dialog.open||button.disabled)return;
  const ticket=roomProfile.token;
  const authorized=()=>roomProfile?.gm&&roomProfile.token===ticket;
  button.disabled=true;
  try{
   await workspaceLoad;
   await workspaceQueue;
   if(!authorized())return;
   if(!await refreshSceneCatalog())throw Error('Could not refresh the shared scene catalog.');
   if(!authorized())return;
   const api=window.BattlemapEncounterImport;
   const runSelect=document.createElement('select'),file=document.createElement('input');
   file.type='file';file.accept='.json,application/json';
   const status=combatText('p','Choose a dungeon run and encounter JSON.');
   status.setAttribute('role','status');
   const table=document.createElement('table'),scroll=document.createElement('div');
   scroll.style.overflow='auto';scroll.append(table);
   const runs=window.BattlemapDungeonManifest.listDungeonRuns(scenes);
   runSelect.append(new Option('Select dungeon run',''));
   for(const run of runs){
    const option=new Option(run.label,run.id);
    option.disabled=!run.id.startsWith('run:');runSelect.append(option);
   }
   if(preselectedRun)runSelect.value=preselectedRun;
   const checkbox=(text,checked=false)=>{
    const label=document.createElement('label'),input=document.createElement('input');
    input.type='checkbox';input.checked=checked;label.append(input,' '+text+' ');return {label,input};
   };
   const name=checkbox('Name',true),hp=checkbox('HP',true),ac=checkbox('AC',true),reset=checkbox('Reset HP to maximum'),unmatched=checkbox('Unmatched only');
   const filter=document.createElement('select');filter.setAttribute('aria-label','Filter by encounter area');
   const sceneFilter=document.createElement('select');sceneFilter.setAttribute('aria-label','Filter by target scene');
   const fields=document.createElement('fieldset');
   fields.append(combatText('legend','Update public properties'),name.label,hp.label,ac.label,reset.label,
    combatText('small','Combat actions, checks and saves are always imported. Standees marked dead remain at 0 HP.'));
   const match=catalogButton('Auto-match all',()=>auto());
   const selectAll=catalogButton('Select all confirmed matches',()=>{
    for(const r of rows)if(r.select.value&&!r.suggested&&!r.box.disabled)r.box.checked=true;
    refresh();
   });
   const clear=catalogButton('Clear selection',()=>{for(const r of rows)r.box.checked=false;refresh()});
   const apply=catalogButton('Apply selected',()=>void save());
   const close=catalogButton('Close',()=>dialog.close());
   let encounter=null,request=0,rows=[],candidates=[],catalogVersion=null,busy=false;
   const options=()=>({name:name.input.checked,hp:hp.input.checked,ac:ac.input.checked,resetHp:reset.input.checked&&hp.input.checked});
   const disabledIds=()=>[currentSceneId,roomState.sceneId,roomState.activeSceneId].filter(Boolean);
   const protectedIds=()=> (roomState.profiles??[]).flatMap(p=>(p.characters??[]).map(c=>String(c.id)));
   const byKey=()=>new Map(candidates.map(c=>[api.standeeKey(c),c]));
   function render(){
    rows=[];candidates=[];table.replaceChildren();apply.disabled=true;
    if(!encounter||!authorized())return;
    const run=window.BattlemapDungeonManifest.listDungeonRuns(scenes).find(r=>r.id===runSelect.value);
    if(!run){status.textContent='Choose a dungeon run.';return}
    catalogVersion=workspaceVersions.get(scenesKey);
    candidates=api.discoverStandees(run,{activeSceneId:roomDraftAttached?currentSceneId:null,activeTokens:tokens,blockedScenes:disabledIds(),protectedIds:protectedIds()});
    const head=table.createTHead().insertRow();
    for(const label of ['Apply','Creature','Area','CR','Existing standee','HP (current/max)','AC','Name after','Status'])head.append(combatText('th',label));
    const body=table.createTBody();
    sceneFilter.replaceChildren(new Option('All target scenes',''),...run.maps.map(s=>new Option(s.name,s.id)));
    filter.replaceChildren(new Option('All encounter areas',''),...[...new Set(encounter.monsters.map(m=>m.group))].map(g=>new Option(g,g)));
    for(const m of encounter.monsters){
     const row=body.insertRow(),box=document.createElement('input');box.type='checkbox';box.setAttribute('aria-label','Apply '+m.name);
     row.insertCell().append(box);
     for(const value of [m.name,m.group,m.snapshot.cr])row.insertCell().textContent=value;
     const select=document.createElement('select');select.setAttribute('aria-label','Standee for '+m.name);
     select.append(new Option('Unmatched',''));
     for(const c of candidates){
      const option=new Option(c.sceneName+' — '+c.name+(c.blocked?' ('+c.blocked+')':c.published?' (Published)':''),api.standeeKey(c));
      option.disabled=!!c.blocked;select.append(option);
     }
     row.insertCell().append(select);
     const r={m,row,box,select,hp:row.insertCell(),ac:row.insertCell(),name:row.insertCell(),state:row.insertCell(),kind:'Unmatched',suggested:false};
     rows.push(r);
     select.onchange=()=>{r.kind=select.value?'Manual':'Unmatched';r.suggested=false;r.box.checked=!!select.value;refresh()};
     box.onchange=()=>{if(box.checked&&r.suggested){r.kind='Confirmed suggestion';r.suggested=false}refresh()};
    }
    auto();
   }
   function auto(){
    if(!encounter||!rows.length||busy)return;
    const matches=new Map(api.autoMatches(encounter,candidates).map(m=>[m.monsterId,m]));
    for(const r of rows){
     const m=matches.get(r.m.id);
     r.select.value=m.key;r.kind=m.kind;r.suggested=m.kind==='Suggested — confirm';
     r.box.checked=!!m.key&&!r.suggested;
    }
    refresh();
   }
   function refresh(){
    reset.input.disabled=!hp.input.checked;
    const lookup=byKey(),counts=new Map(),fmt=n=>n??'—';
    for(const r of rows)if(r.select.value)counts.set(r.select.value,(counts.get(r.select.value)||0)+1);
    let selected=0,matched=0;
    for(const r of rows){
     const c=lookup.get(r.select.value),duplicate=counts.get(r.select.value)>1;
     r.box.disabled=!c||!!c.blocked||duplicate;
     if(r.box.disabled)r.box.checked=false;
     r.state.textContent=duplicate?'Duplicate — resolve':r.kind;
     if(c&&!c.blocked&&!duplicate)matched++;
     if(c&&!c.blocked){
      const {before,after}=api.previewStats(r.m,c,options());
      r.hp.textContent=fmt(before.hp)+'/'+fmt(before.maxHp)+' → '+fmt(after.hp)+'/'+fmt(after.maxHp);
      r.ac.textContent=fmt(before.ac)+' → '+fmt(after.ac);
      r.name.textContent=after.displayName||after.name||'—';
     }else{
      r.hp.textContent='— → '+r.m.snapshot.hp+'/'+r.m.snapshot.hp;
      r.ac.textContent='— → '+r.m.snapshot.ac;r.name.textContent=r.m.name;
     }
     if(r.box.checked)selected++;
     r.row.hidden=!!(filter.value&&filter.value!==r.m.group)||!!(sceneFilter.value&&c?.sceneId!==sceneFilter.value)||unmatched.input.checked&&!!c&&!duplicate&&!r.suggested;
    }
    status.textContent=matched+' of '+rows.length+' matched; '+selected+' selected across all areas. '+candidates.filter(c=>c.blocked).length+' protected or unavailable standees.';
    if(!encounter?.encounterId)status.textContent+=' This file needs a stable encounterId before applying.';
    apply.disabled=busy||!selected||!encounter?.encounterId||!runSelect.value.startsWith('run:')||!Number.isSafeInteger(catalogVersion);
    match.disabled=selectAll.disabled=clear.disabled=busy||!rows.length;
   }
   for(const item of [name,hp,ac,reset,unmatched])item.input.onchange=refresh;
   filter.onchange=sceneFilter.onchange=refresh;
   runSelect.onchange=render;
   file.onchange=async()=>{
    const selected=file.files[0],id=++request;
    encounter=null;rows=[];table.replaceChildren();apply.disabled=true;
    if(!selected)return;
    try{
     if(selected.size>1500000)throw Error('File exceeds 1.5 MB.');
     const parsed=api.parseEncounter(await selected.text());
     if(id!==request||!dialog.open||!authorized())return;
     encounter=parsed;render();
    }catch(error){if(id===request)status.textContent=error.message}
   };
   async function save(){
    if(busy||apply.disabled||!authorized())return;
    const lookup=byKey(),chosen=rows.filter(r=>r.box.checked&&!r.box.disabled);
    let updates;
    try{updates=chosen.map(r=>{
     const c=lookup.get(r.select.value),{before,patch,after}=api.previewStats(r.m,c,options());
     const block=plannerCombatBlock(api.plannerRow(r.m));
     // Keep the private stat block consistent with opted-out public stats.
     Object.assign(block,{name:after.displayName||after.name,maxHp:after.maxHp,ac:after.ac,saveDc:after.saveDc});
     return {sceneId:c.sceneId,roomId:c.roomId,creatureId:r.m.id,before,patch,block};
    });}catch(error){status.textContent='Could not prepare the stat block: '+error.message;return}
    if(!confirm('Apply '+updates.length+' selected stat blocks to existing standees? Artwork and positions are unchanged. Existing individual Planner or D&D Beyond stat-block links on these standees will be replaced.'))return;
    busy=true;dialog.inert=true;
    try{
     await workspaceQueue;
     if(!authorized())throw Error('The GM session changed.');
     if(savingScenes||sceneAutosaveBusy||startingRoomScene||workspaceVersions.get(scenesKey)!==catalogVersion)throw Error('Scene catalog changed or is saving. Close and reopen the importer.');
     if(updates.some(u=>disabledIds().includes(u.sceneId)))throw Error('A selected scene is now open or live. Close and reopen the importer.');
     savingScenes=true;
     let result;
     try{
      result=await roomRpc('encounter_import',{ticket,run_id:runSelect.value.slice(4),encounter_id:encounter.encounterId,expected_version:catalogVersion,updates});
     }finally{savingScenes=false}
     if(!authorized())return;
     if(result?.updated!==updates.length||!Number.isSafeInteger(result.catalogVersion))throw Error('The server did not confirm the import. Reopen to verify before retrying.');
     // Do not advance the cached version before the full catalog has refreshed.
     if(!await refreshSceneCatalog()){
      rows=[];table.replaceChildren();apply.disabled=true;
      status.textContent='Saved '+result.updated+' standees. Close and reopen Scenes to refresh.';
      return;
     }
     renderScenes();render();
     for(const r of rows)r.box.checked=false;
     refresh();status.textContent='Saved '+result.updated+' standees. '+status.textContent;
    }catch(error){status.textContent='Import not confirmed: '+error.message+' Reopen the importer to check the saved state before retrying.';apply.disabled=true}
    finally{busy=false;dialog.inert=false}
   }
   dialog.replaceChildren(combatText('h2','Session Canvas encounter mapping'),
    combatText('p','Published and unpublished scenes can be imported. Switch away from any open or live scene first. Shared HP pools and player-controlled standees are protected.'),
    runSelect,file,fields,match,selectAll,clear,filter,sceneFilter,unmatched.label,status,scroll,apply,close);
   dialog.style.maxWidth='95vw';dialog.style.maxHeight='85vh';dialog.style.overflow='auto';
   dialog.oncancel=e=>{if(busy)e.preventDefault()};
   apply.disabled=match.disabled=selectAll.disabled=clear.disabled=true;
   dialog.showModal();
  }catch(error){el('sceneStatus').textContent=error.message}
  finally{button.disabled=false}
 }
 const button=catalogButton('Import Session Canvas encounter',()=>void openImport());
 window.openEncounterImport=runId=>void openImport(runId);
 el('openDungeonManifest').after(button);
 const sync=()=>{button.hidden=el('openDungeonManifest').hidden};
 new MutationObserver(sync).observe(el('openDungeonManifest'),{attributes:true,attributeFilter:['hidden']});sync();
}
