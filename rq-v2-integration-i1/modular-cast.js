/* RQV2 Phase 2F1: strict draft validation and paid activation coordinator.
   No DOM, persistence, network, or arbitrary script execution. */
(function(root,factory){
 const api=factory(typeof module==='object'&&module.exports?require('./card-mechanics.js'):root.RQCardMechanics);
 if(typeof module==='object'&&module.exports)module.exports=api;else root.RQModularCast=api;
})(globalThis,function(card){
 'use strict';
 const groups=Object.freeze({
  board:Object.freeze(['destroyTiles','transformTiles','seedColor','lockSelectedTiles','lockTiles','unlockTiles','fortifyTiles','amplifySpecials','dampenSpecials','createSpecials','flipSpecials']),
  impact:Object.freeze(['damage','rankedDamage','rearDamage','heal','revive']),
  resource:Object.freeze(['generateEnergy','transferEnergy','convertEnergy','resourceDrain','resourceImpact']),
  status:Object.freeze(['stun','formationMove','extendCountdown','counterspell','trap','flight','swapTiles','matchStrike']),
  persistent:Object.freeze(['mitigate','intercept','evasion','invisibility','summon','shareDamage','countdown','tileNetwork','refillBias','transformation','deepTentacles'])
 });
 const colors=Object.freeze(['red','yellow','blue','purple','green','ivory']);
 const validators={board:'validateBoardComponent',impact:'validateImpactComponent',resource:'validateResourceComponent',status:'validateStatusComponent',persistent:'validatePersistentComponent'};
 function family(effect){
  const key=Object.keys(groups).find(k=>groups[k].includes(effect?.component));
  if(!key)throw Error('Unsupported component: '+String(effect?.component));
  return key;
 }
 function validateEffect(effect){
  const f=family(effect);
  card[validators[f]](effect);
  return f;
 }
 const exact=(value,keys)=>value!==null&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===keys.length&&keys.every(k=>Object.prototype.hasOwnProperty.call(value,k));
 const int=(v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max;
 const id=v=>typeof v==='string'&&/^[a-z][a-z0-9-]{0,63}$/.test(v);
 const label=(v,max)=>typeof v==='string'&&v.trim().length>0&&v.length<=max&&!/[<>&\u0000-\u001f\u007f]/.test(v);
 const require=(ok,msg)=>{if(!ok)throw Error(msg);};
 function validateLevel(level,path='Mastery'){
  require(exact(level,['cost','effects',...(level&&typeof level==='object'&&'passives' in level?['passives']:[]),...(level&&typeof level==='object'&&'airborneEffects' in level?['airborneEffects']:[]),...(level&&typeof level==='object'&&'transformedPower' in level?['transformedPower']:[])])&&int(level.cost,1,100)&&Array.isArray(level.effects)&&int(level.effects.length,1,4),path+': expected cost 1–100 and 1–4 effects');
  if('passives' in level){
   require(Array.isArray(level.passives)&&level.passives.length===1,path+': expected one passive component');
   const p=level.passives[0];
   require(exact(p,['component','thresholdPercent','amount'])&&p.component==='criticalGuard'&&int(p.thresholdPercent,1,100)&&int(p.amount,1,100),path+': invalid criticalGuard passive');
  }
  if('airborneEffects' in level)require(Array.isArray(level.airborneEffects)&&int(level.airborneEffects.length,1,4),path+': invalid airborne effects');
  if('transformedPower' in level){
   const alt=level.transformedPower;
   require(!level.airborneEffects&&exact(alt,['name','cost','effects'])&&label(alt.name,80)&&!/["']/.test(alt.name)&&int(alt.cost,1,100)&&Array.isArray(alt.effects)&&int(alt.effects.length,1,4)&&!alt.effects.some(e=>e?.component==='transformation'),path+': invalid transformed power');
  }
  for(const [label,effects] of [['effect',level.effects],['airborne effect',level.airborneEffects||[]],['transformed effect',level.transformedPower?.effects||[]]])effects.forEach((e,i)=>{try{validateEffect(e);}catch(err){throw Error(path+' '+label+' '+(i+1)+': '+err.message);}});
  return level;
 }
 function validateCharacter(record){
  require(exact(record,['schema','id','name','starTier','species','subclass','baseHp','spriteKey','powers']),'Invalid character fields');
  require(record.schema==='rq-instant-character-draft-v1'&&record.starTier===3,'Expected three-star draft v1 character');
  require(id(record.id)&&label(record.name,80)&&label(record.species,60)&&label(record.subclass,80),'Invalid character identity or display text');
  require(int(record.baseHp,1,10000)&&typeof record.spriteKey==='string'&&/^[a-z0-9][a-z0-9-]{0,79}$/.test(record.spriteKey),'Invalid HP or sprite key');
  require(Array.isArray(record.powers)&&record.powers.length===3,'Exactly three powers required');
  const ids=new Set(),usedColors=new Set();
  record.powers.forEach((p,i)=>{
   const path='Power '+(i+1);
   require(exact(p,['id','name','color','activation','levels'])&&id(p.id)&&label(p.name,80)&&colors.includes(p.color)&&p.activation==='active'&&Array.isArray(p.levels)&&p.levels.length===4,path+': invalid power fields or mastery count');
   require(!ids.has(p.id)&&!usedColors.has(p.color),path+': duplicate power ID or color');
   ids.add(p.id);usedColors.add(p.color);
   p.levels.forEach((l,j)=>validateLevel(l,path+' mastery '+(j+1)));
  });
  return record;
 }
 // The caller supplies a living target and a currently eligible, equipped power.
 // Threshold is evaluated before the hit, not after it; return prevented HP.
 function effectiveLevel(level,airborne,transformed=false){if(transformed&&level.transformedPower){const {cost,effects}=level.transformedPower;return {...level,cost,effects};}return airborne&&level.airborneEffects?{...level,effects:level.airborneEffects}:level;}
 function criticalGuardReduction(level,hp,max,damage){
  if(!(hp>0&&max>0&&damage>0))return 0;
  return Math.max(0,...(level?.passives||[]).filter(p=>p.component==='criticalGuard'&&hp*100<max*p.thresholdPercent).map(p=>Math.min(damage,p.amount)));
 }
 // Random values are replayed exactly in plan/recheck/apply rather than rerolled.
 function replayRandom(seed){
  let state=seed>>>0;
  return ()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
 }
 // Adapter plans contain live actor/tile references. Compare identity rather than
 // stringifying DOM elements or accidentally targeting replacement objects.
 function sameRefs(a,b){return a.length===b.length&&a.every((v,i)=>v===b[i]);}
 function sameFingerprint(a,b){return !!a&&!!b&&a.key===b.key&&sameRefs(a.refs,b.refs);}
 // A single coordinator instance serializes all modular casts. Adapters must
 // preview without mutation, then recheck before payment and each resolution.
 function coordinator(){
  let active=false;
  async function cast(level,hooks){
   if(active)return {status:'busy',paid:false,applied:0,skipped:0};
   active=true;let paid=false,applied=0,skipped=0;
   try{
    validateLevel(level);
    if(!hooks.available())return {status:'unavailable',paid,applied,skipped};
    const prepared=[];
    for(const [i,effect] of level.effects.entries()){
     const plan=await hooks.prepare(effect,i);
     if(!plan)return {status:'cancelled-or-ineligible',paid,applied,skipped};
     prepared.push(plan);
    }
    if(!hooks.available()||!prepared.every(p=>p.check(false)))return {status:'stale',paid,applied,skipped};
    // commit() must deduct once, then return false for a paid counterspell.
    paid=true;
    if(!hooks.commit())return {status:'countered',paid,applied,skipped};
    for(const p of prepared){
     if(!hooks.canResolve()||!p.check(true)){skipped++;continue;}
     const changed=await p.apply();
     if(changed)applied++;else skipped++;
    }
    return {status:skipped?'partial-or-blocked':'resolved',paid,applied,skipped};
   }catch(error){
    return {status:'error',paid,applied,skipped,error:String(error?.message||error)};
   }finally{active=false;}
  }
  return Object.freeze({cast,get active(){return active;}});
 }
 return Object.freeze({groups,colors,family,validateEffect,validateLevel,validateCharacter,effectiveLevel,criticalGuardReduction,replayRandom,sameFingerprint,coordinator});
});
