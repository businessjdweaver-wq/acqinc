"use strict";
{
 const dialog=document.createElement('dialog');
 document.body.append(dialog);
 const button=catalogButton('Import Session Canvas encounter',async()=>{
  if(!roomProfile?.gm||dialog.open)return;
  const ticket=roomProfile.token;
  await workspaceLoad;
  if(!roomProfile?.gm||roomProfile.token!==ticket)return;
  const runSelect=document.createElement('select'),file=document.createElement('input');
  file.type='file';file.accept='.json,application/json';
  const status=combatText('p','Choose a dungeon run and encounter JSON.');
  const table=document.createElement('table');
  const runs=window.BattlemapDungeonManifest.listDungeonRuns(scenes);
  runSelect.append(new Option('Select dungeon run',''));
  for(const run of runs)runSelect.append(new Option(run.label,run.id));
  let encounter=null,revision=0;
  function render(){
   table.replaceChildren();
   if(!encounter||!roomProfile?.gm||roomProfile.token!==ticket)return;
   const run=window.BattlemapDungeonManifest.listDungeonRuns(scenes).find(r=>r.id===runSelect.value);
   if(!run){status.textContent='Choose a dungeon run.';return}
   const protectedIds=new Set((roomState.profiles??[]).flatMap(p=>(p.characters??[]).map(c=>String(c.id))));
   const candidates=window.BattlemapEncounterImport.discoverStandees(run,{activeSceneId:roomDraftAttached?currentSceneId:null,activeTokens:tokens}).filter(c=>!protectedIds.has(c.roomId));
   const key=c=>JSON.stringify([c.sceneId,c.roomId]);
   const norm=s=>String(s).trim().toLowerCase();
   const head=table.createTHead().insertRow();
   for(const label of ['Creature','Area','HP','AC','Existing standee','Status'])head.append(combatText('th',label));
   const body=table.createTBody(),rows=[];
   for(const m of encounter.monsters){
    const row=body.insertRow();
    for(const value of [m.name,m.group,m.snapshot.hp,m.snapshot.ac])row.insertCell().textContent=value;
    const select=document.createElement('select');
    select.append(new Option('Unmatched',''));
    for(const c of candidates)select.append(new Option(c.sceneName+' — '+c.name,key(c)));
    row.insertCell().append(select);
    const state=row.insertCell();
    rows.push({m,select,state});
   }
   const used=new Set();
   for(const r of rows){
    const exact=candidates.filter(c=>norm(c.name)===norm(r.m.name));
    if(exact.length===1&&!used.has(key(exact[0]))){r.select.value=key(exact[0]);used.add(r.select.value)}
   }
   function refresh(){
    const counts=new Map();
    for(const r of rows)if(r.select.value)counts.set(r.select.value,(counts.get(r.select.value)||0)+1);
    for(const r of rows)r.state.textContent=!r.select.value?'Unmatched':counts.get(r.select.value)>1?'Duplicate — resolve':'Matched';
    status.textContent=rows.filter(r=>r.state.textContent==='Matched').length+' of '+rows.length+' matched. Preview only; no changes saved.';
   }
   for(const r of rows)r.select.onchange=refresh;
   refresh();
  }
  runSelect.onchange=render;
  file.onchange=async()=>{
   const selected=file.files[0],request=++revision;
   encounter=null;table.replaceChildren();
   if(!selected)return;
   try{
    if(selected.size>1500000)throw Error('File exceeds 1.5 MB.');
    const parsed=window.BattlemapEncounterImport.parseEncounter(await selected.text());
    if(request!==revision||!dialog.open||!roomProfile?.gm||roomProfile.token!==ticket)return;
    encounter=parsed;render();
   }catch(error){if(request===revision)status.textContent=error.message}
  };
  dialog.replaceChildren(combatText('h2','Session Canvas encounter mapping'),runSelect,file,status,table,catalogButton('Close',()=>dialog.close()));
  dialog.style.maxWidth='95vw';dialog.style.maxHeight='85vh';dialog.style.overflow='auto';
  dialog.showModal();
 });
 el('openDungeonManifest').after(button);
 const sync=()=>{button.hidden=el('openDungeonManifest').hidden};
 new MutationObserver(sync).observe(el('openDungeonManifest'),{attributes:true,attributeFilter:['hidden']});sync();
}
