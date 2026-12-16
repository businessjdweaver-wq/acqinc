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
   if(!id||id.length>160||ids.has(id))throw Error('Missing or duplicate creature ID: '+id);
   ids.add(id);
   if(typeof s.name!=='string'||!s.name.trim()||!crs.has(String(s.cr)))throw Error('Invalid name or CR for '+id);
   const numeric=v=>typeof v==='number'||typeof v==='string'&&v.trim()!==''?Number(v):NaN;
   const hp=numeric(s.hp),ac=numeric(s.ac);
   if(!Number.isSafeInteger(hp)||hp<1||hp>99999||!Number.isSafeInteger(ac)||ac<0||ac>99)throw Error('Invalid HP or AC for '+id);
   const name=String(m.name||s.name).trim();
   if(!name||name.length>80)throw Error('Creature name must be 1–80 characters: '+id);
   return {id,name,group:String(m.group||'Unassigned').slice(0,80),typeName:String(m.typeName||s.name),snapshot:{...s,hp,ac}};
  });
  const encounterId=String(pkg.encounterId||'').trim();
  if(encounterId.length>160)throw Error('Encounter ID is too long.');
  return {encounterId,title:String(pkg.title||'Encounter'),monsters};
 }
 // The caller supplies the authorized run and, when available, its attached live draft.
 // Return detached descriptors only; never mutate scene or token state.
 function discoverStandees(run,{activeSceneId=null,activeTokens=null,blockedScenes=[],protectedIds=[]}={}){
  if(!run||!Array.isArray(run.maps))throw Error('Select a dungeon run.');
  const result=[],protectedSet=new Set(protectedIds);
  for(const scene of run.maps){
   const list=scene.id===activeSceneId&&Array.isArray(activeTokens)?activeTokens:scene.map?.tokens;
   if(!Array.isArray(list))continue;
   for(const token of list){
    if(token?.type!=='standee'||token.dungeonInactive||!token.roomId)continue;
    const id=String(token.roomId);
    const blocked=scene.archived?'Archived scene':scene.published?'Published scene':blockedScenes.includes(scene.id)?'Open or live scene':
     list.filter(t=>t?.roomId===token.roomId).length!==1?'Duplicate standee ID':
     token.hpPoolId?'Shared HP pool':token.baseRole==='pc'||token.role==='pc'||(!token.baseRole&&!token.role&&token.name==='Adventurer'&&token.icon==='⚔'&&!token.src)||
     token.familiarOwner||token.controllerNames?.length||[id,token.characterRoomId,token.ownerStandeeId].some(value=>value&&protectedSet.has(String(value)))?'Player-controlled standee':'';
    result.push({sceneId:String(scene.id),sceneName:String(scene.name||''),roomId:id,name:String(token.displayName||token.name||'Standee'),
     aliases:[token.name,token.displayName].filter(Boolean),trackingId:String(token.trackingId||''),blocked,
     before:statState(token),association:structuredClone(scene.encounterImportLinks?.[id]??null)});
   }
  }
  return result;
 }
 const statFields=['name','displayName','hp','maxHp','ac','saveDc'];
 function statState(token){
  return structuredClone(Object.fromEntries([...statFields,'conditions'].map(k=>[k,token[k]??null])));
 }
 function standeeKey(c){return JSON.stringify([c.sceneId,c.roomId])}
 const norm=s=>String(s??'').normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
 function autoMatches(encounter,candidates){
  const usable=candidates.filter(c=>!c.blocked),suggestions=encounter.monsters.map(m=>{
   const existing=candidates.filter(c=>c.association?.encounterId===encounter.encounterId&&encounter.encounterId&&c.association.creatureId===m.id);
   if(existing.length)return existing.length===1&&!existing[0].blocked?{monsterId:m.id,key:standeeKey(existing[0]),kind:'Linked'}:{monsterId:m.id,key:'',kind:'Existing link unavailable'};
   const sameName=usable.filter(c=>c.aliases.some(a=>norm(a)===norm(m.name)));
   const sameArea=sameName.filter(c=>norm(c.sceneName)===norm(m.group));
   const exact=sameArea.length?sameArea:sameName;
   if(exact.length===1)return {monsterId:m.id,key:standeeKey(exact[0]),kind:'Exact name'};
   if(exact.length>1)return {monsterId:m.id,key:'',kind:'Ambiguous'};
   const words=norm(m.typeName).split(' ').filter(Boolean);
   const similar=usable.filter(c=>norm(c.sceneName)===norm(m.group)&&c.aliases.some(a=>{
    const name=norm(a);return words.length&&name&&(words.every(w=>name.split(' ').includes(w))||name===norm(m.typeName));
   }));
   return similar.length===1?{monsterId:m.id,key:standeeKey(similar[0]),kind:'Suggested — confirm'}:{monsterId:m.id,key:'',kind:similar.length>1?'Ambiguous':'Unmatched'};
  });
  const counts=new Map();
  for(const s of suggestions)if(s.key)counts.set(s.key,(counts.get(s.key)||0)+1);
  return suggestions.map(s=>s.key&&counts.get(s.key)>1?{...s,key:'',kind:'Ambiguous'}:s);
 }
 function previewStats(monster,candidate,{name=true,hp=true,ac=true,resetHp=false}={}){
  if(candidate.blocked)throw Error(candidate.blocked);
  const before=candidate.before,patch={};
  if(name){patch.name=monster.name;patch.displayName=monster.name}
  if(hp){
   const max=monster.snapshot.hp;
   const dead=Array.isArray(before.conditions)&&before.conditions.includes('dead');
   const damaged=before.hp===0?0:before.hp==null?max:before.maxHp==null?Math.min(max,before.hp):max-Math.max(0,before.maxHp-before.hp);
   patch.maxHp=max;patch.hp=dead?0:resetHp?max:Math.max(0,Math.min(max,damaged));
  }
  if(ac)patch.ac=monster.snapshot.ac;
  return {before,patch,after:{...before,...patch}};
 }
 // Only the supported Battlemap combat block schema is emitted. Convert the
 // prose save/skill lists used in the Xibalba encounter to keyed modifiers.
 function plannerRow(monster){
  const row=structuredClone(monster.snapshot);
  const bonuses=value=>typeof value==='string'?Object.fromEntries([...value.matchAll(/([A-Za-z][A-Za-z ]*?)\s+([+-]\d+)/g)].map(m=>[m[1].trim().toLowerCase(),Number(m[2])])):value;
  row.saves=bonuses(row.saves);row.skills=bonuses(row.skills);
  return row;
 }
 const api={parseEncounter,discoverStandees,standeeKey,autoMatches,previewStats,plannerRow,statState};
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.BattlemapEncounterImport=api;
})(globalThis);
