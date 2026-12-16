"use strict";
(function(root){
 const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
 const crs=new Set(['0','1/8','1/4','1/2',...Array.from({length:30},(_,i)=>String(i+1))]);
 function parseEncounter(text){
  if(typeof text!=='string'||new TextEncoder().encode(text).length>1500000)throw Error('Choose an encounter JSON smaller than 1.5 MB.');
  const pkg=JSON.parse(text);
  if(!object(pkg)||pkg.format!=='session-canvas-encounter'||pkg.schemaVersion!==1||!Array.isArray(pkg.monsters)||pkg.monsters.length>150)throw Error('Expected Session Canvas encounter schema version 1 (up to 150 creatures).');
  const ids=new Set();
  const monsters=pkg.monsters.map((m,i)=>{
   if(!object(m)||!object(m.snapshot))throw Error('Missing snapshot for creature '+(i+1));
   const id=String(m.id??'').trim(),s=m.snapshot;
   if(!id||ids.has(id))throw Error('Missing or duplicate creature ID: '+id);
   ids.add(id);
   if(typeof s.name!=='string'||!s.name.trim()||!crs.has(String(s.cr)))throw Error('Invalid name or CR for '+id);
   const hp=Number(s.hp),ac=Number(s.ac);
   if(!Number.isSafeInteger(hp)||hp<1||!Number.isSafeInteger(ac)||ac<0)throw Error('Invalid HP or AC for '+id);
   return {id,name:String(m.name||s.name).slice(0,160),group:String(m.group||'Unassigned').slice(0,80),typeName:String(m.typeName||s.name),snapshot:s};
  });
  return {encounterId:String(pkg.encounterId||''),title:String(pkg.title||'Encounter'),monsters};
 }
 // The caller supplies the authorized run and, when available, its attached live draft.
 // Return detached descriptors only; never mutate scene or token state.
 function discoverStandees(run,{activeSceneId=null,activeTokens=null}={}){
  if(!run||!Array.isArray(run.maps))throw Error('Select a dungeon run.');
  const result=[];
  for(const scene of run.maps){
   const list=scene.id===activeSceneId&&Array.isArray(activeTokens)?activeTokens:scene.map?.tokens;
   if(!Array.isArray(list))continue;
   for(const token of list){
    if(token?.type!=='standee'||token.dungeonInactive||!token.roomId)continue;
    result.push({sceneId:String(scene.id),sceneName:String(scene.name||''),roomId:String(token.roomId),name:String(token.name||'Standee'),trackingId:String(token.trackingId||'')});
   }
  }
  return result;
 }
 const api={parseEncounter,discoverStandees};
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.BattlemapEncounterImport=api;
})(globalThis);
