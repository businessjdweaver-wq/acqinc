"use strict";
{
 const dialog=el('dungeonManifestDialog');
 const fileInput=el('dungeonManifestFile');
 const input=el('dungeonManifestText');
 const status=el('dungeonManifestStatus');
 const links=el('dungeonManifestLinks');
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
 input.oninput=clearResult;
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
