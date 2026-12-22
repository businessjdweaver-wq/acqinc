/* Local-only three-star sandbox draft storage. Never writes a live roster. */
(function(root,factory){
 const api=factory(typeof module==='object'&&module.exports?require('../modular-cast.js'):root.RQModularCast);
 if(typeof module==='object'&&module.exports)module.exports=api;else root.RQModularDrafts=api;
})(globalThis,function(Cast){
 'use strict';
 const KEY='rqv2.threeStarSandbox.modularDrafts.v1',MAX=40,MAX_TEXT=512000;
 function context(heroes,legacyIds,records){
  const reserved=new Set([...legacyIds,...records.keys(),...heroes.keys()].map(String));
  const sprites=new Map(),icons=new Map();
  for(const [id,hero] of heroes)if(hero.starTier===3&&hero.spriteKey===id&&
   /^assets\/sprites\/three-star\/rqv2-[a-z0-9-]+-idle\.png$/.test(hero.sandboxSprite||'')){sprites.set(id,hero.sandboxSprite);icons.set(id,hero.icon);}
  return {reserved,sprites,icons};
 }
 function parse(text){
  if(typeof text!=='string'||text.length>MAX_TEXT)throw Error('JSON exceeds the 512,000 character limit.');
  let parsed;try{parsed=JSON.parse(text);}catch(e){throw Error('Invalid JSON: '+e.message);}
  const rows=Array.isArray(parsed)?parsed:[parsed];
  if(rows.length<1||rows.length>MAX)throw Error('Provide 1–40 character definitions.');
  return rows;
 }
 function validate(rows,ctx){
  if(!Array.isArray(rows)||rows.length>MAX)throw Error('At most 40 local drafts are supported.');
  const seen=new Set();
  for(const [index,row] of rows.entries()){
   try{
    Cast.validateCharacter(row);
    if(ctx.reserved.has(row.id)||seen.has(row.id))throw Error('Character ID already exists: '+row.id+'. Choose a distinct draft ID.');
    if(!ctx.sprites.has(row.spriteKey))throw Error('Unknown three-star sprite key: '+row.spriteKey);
    // Names appear in existing HTML attributes and legacy name checks. Keep
    // straight quotes out of imported labels; Unicode apostrophes are fine.
    if([row.name,row.species,row.subclass,...row.powers.map(p=>p.name)].some(s=>/["']/.test(s)))throw Error('Use typographic quotation marks instead of straight quotes in display names.');
    seen.add(row.id);
   }catch(e){throw Error('Character '+(index+1)+': '+e.message);}
  }
  return rows;
 }
 function read(storage,ctx){
  const text=storage.getItem(KEY);
  return text===null?[]:validate(parse(text),ctx);
 }
 async function verifySprites(rows,ctx,check){
  for(const key of new Set(rows.map(row=>row.spriteKey))){
   if(!await check(ctx.sprites.get(key)))throw Error('Sprite could not be loaded: '+key);
  }
 }
 function template(row,ctx,colors){
  return {id:row.id,name:'Draft · '+row.name,rosterTitle:row.subclass,cardTitle:row.subclass,
   icon:ctx.icons?.get(row.spriteKey)||'🧪',background:row.species,feature:row.subclass,creatureSize:'medium',max:row.baseHp,
   level:200,starTier:3,sandboxSprite:ctx.sprites.get(row.spriteKey),spriteKey:row.spriteKey,
   powers:row.powers.map(p=>[p.name,colors.indexOf(p.color),p.levels[0].cost,'Modular draft power','modular-three-star',
    {costs:p.levels.map(l=>l.cost),modularLevels:JSON.parse(JSON.stringify(p.levels))}])};
 }
 function templates(rows,ctx,colors){return new Map(rows.map(row=>[row.id,template(row,ctx,colors)]));}
 async function stage(text,storage,ctx,check){
  const added=parse(text),existing=read(storage,ctx),all=validate([...existing,...added],ctx);
  await verifySprites(all,ctx,check);
  const serialized=JSON.stringify(all);
  if(serialized.length>MAX_TEXT)throw Error('Combined drafts exceed storage limit.');
  storage.setItem(KEY,serialized);return all;
 }
 function clear(storage){storage.removeItem(KEY);}
 return Object.freeze({KEY,MAX,context,parse,validate,read,verifySprites,templates,stage,clear});
});
