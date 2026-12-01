'use strict';
(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.RQAshenCaptain=api;
})(globalThis,function(){
 'use strict';

 // Each entry is one mastery rank. The combat adapter supplies board legality,
 // mutations, targeting, and the Captain's fire-siphon animation.
 const stationaryFireLimit=8;
 const kits=Object.freeze({
  raider:Object.freeze([
   Object.freeze([
    Object.freeze({name:'Rising Embers',color:2,cost:5,effect:'ashen-rise'}),
    Object.freeze({name:'Sweeping Smoke',color:4,cost:6,effect:'ashen-sweep',shift:1}),
    Object.freeze({name:'Ignite the Ruins',color:1,cost:6,effect:'ashen-ignite',count:1,damage:12})]),
   Object.freeze([
    Object.freeze({name:'Rising Embers',color:2,cost:5,effect:'ashen-rise'}),
    Object.freeze({name:'Sweeping Smoke',color:4,cost:6,effect:'ashen-sweep',shift:1}),
    Object.freeze({name:'Ignite the Ruins',color:1,cost:6,effect:'ashen-ignite',count:2,damage:16})]),
   Object.freeze([
    Object.freeze({name:'Rising Embers',color:2,cost:5,effect:'ashen-rise'}),
    Object.freeze({name:'Sweeping Smoke',color:4,cost:6,effect:'ashen-sweep',shift:1}),
    Object.freeze({name:'Ignite the Ruins',color:1,cost:6,effect:'ashen-ignite',count:2,damage:16})]),
   Object.freeze([
    Object.freeze({name:'Rising Embers',color:2,cost:5,effect:'ashen-rise'}),
    Object.freeze({name:'Sweeping Smoke',color:4,cost:6,effect:'ashen-sweep',shift:2}),
    Object.freeze({name:'Ignite the Ruins',color:1,cost:6,effect:'ashen-ignite',count:3,damage:24})])
  ]),
  reinforcement:Object.freeze([
   Object.freeze([
    Object.freeze({name:'Barricade',color:6,cost:6,effect:'ashen-barricade',count:1}),
    Object.freeze({name:'Reinforce the Line',color:2,cost:6,effect:'ashen-reinforce',count:1,strength:2}),
    Object.freeze({name:'Shieldbreaker',color:0,cost:6,effect:'ashen-shieldbreaker',damage:20,stun:1,perFortification:3})]),
   Object.freeze([
    Object.freeze({name:'Barricade',color:6,cost:6,effect:'ashen-barricade',count:2}),
    Object.freeze({name:'Reinforce the Line',color:2,cost:6,effect:'ashen-reinforce',count:1,strength:3}),
    Object.freeze({name:'Shieldbreaker',color:0,cost:6,effect:'ashen-shieldbreaker',damage:24,stun:1,perFortification:3})]),
   Object.freeze([
    Object.freeze({name:'Barricade',color:6,cost:6,effect:'ashen-barricade',count:2}),
    Object.freeze({name:'Reinforce the Line',color:2,cost:6,effect:'ashen-reinforce',count:2,strength:3}),
    Object.freeze({name:'Shieldbreaker',color:0,cost:6,effect:'ashen-shieldbreaker',damage:28,stun:1,perFortification:4})]),
   Object.freeze([
    Object.freeze({name:'Barricade',color:6,cost:6,effect:'ashen-barricade',count:3}),
    Object.freeze({name:'Reinforce the Line',color:2,cost:6,effect:'ashen-reinforce',count:2,strength:4}),
    Object.freeze({name:'Shieldbreaker',color:0,cost:6,effect:'ashen-shieldbreaker',damage:32,stun:2,perFortification:4})])
  ]),
  captain:Object.freeze([
   Object.freeze([
    Object.freeze({name:'Scorched Earth',color:0,cost:6,effect:'ashen-scorched-earth',damage:18,perFire:3,cap:42}),
    Object.freeze({name:'Fan the Flames',color:1,cost:10,effect:'ashen-fan-flames',count:1,maxFires:stationaryFireLimit}),
    Object.freeze({name:'Ashen Resolve',color:6,cost:7,effect:'ashen-resolve',heal:8,perFire:2,cap:22})]),
   Object.freeze([
    Object.freeze({name:'Scorched Earth',color:0,cost:6,effect:'ashen-scorched-earth',damage:20,perFire:3,cap:44}),
    Object.freeze({name:'Fan the Flames',color:1,cost:10,effect:'ashen-fan-flames',count:2,maxFires:stationaryFireLimit}),
    Object.freeze({name:'Ashen Resolve',color:6,cost:7,effect:'ashen-resolve',heal:10,perFire:2,cap:24})]),
   Object.freeze([
    Object.freeze({name:'Scorched Earth',color:0,cost:6,effect:'ashen-scorched-earth',damage:23,perFire:3,cap:47}),
    Object.freeze({name:'Fan the Flames',color:1,cost:10,effect:'ashen-fan-flames',count:2,maxFires:stationaryFireLimit}),
    Object.freeze({name:'Ashen Resolve',color:6,cost:7,effect:'ashen-resolve',heal:12,perFire:2,cap:26})]),
   Object.freeze([
    Object.freeze({name:'Scorched Earth',color:0,cost:6,effect:'ashen-scorched-earth',damage:26,perFire:3,cap:50}),
    Object.freeze({name:'Fan the Flames',color:1,cost:10,effect:'ashen-fan-flames',count:3,maxFires:stationaryFireLimit}),
    Object.freeze({name:'Ashen Resolve',color:6,cost:7,effect:'ashen-resolve',heal:14,perFire:2,cap:28})])
  ])
 });

 function powersFor(role,level=1){
  const ranks=kits[role];
  if(!ranks)return [];
  return ranks[Math.max(0,Math.min(3,Math.trunc(Number(level)||1)-1))];
 }
 function fireCount(ctx){return (ctx.ashenStationaryFires?.()||[]).length;}
 function createHandlers(ctx){
  const alive=()=> (ctx.enemies?.()||[]).filter(enemy=>enemy?.hp>0);
  const injured=()=>alive().filter(enemy=>enemy.hp<enemy.max).sort((a,b)=>a.hp/a.max-b.hp/b.max);
  const mobile=()=>ctx.ashenMobileFires?.()||[];
  const ordinary=()=> (ctx.tiles?.()||[]).filter(tile=>ctx.ashenOrdinaryTile?.(tile));
  const pick=function*(pool,count){const selected=pool.slice(0,count);yield*selected;};
  const handlers={
   'ashen-rise':{
    select:()=>mobile().find(tile=>ctx.ashenCanRise?.(tile))||null,
    apply:async(_actor,_p,tile)=>{if(ctx.ashenCanRise?.(tile))await ctx.moveAshenFire?.(tile);}
   },
   'ashen-sweep':{
    select:()=>{const targets=ctx.ashenShiftTargets?.()||[],rows=new Map();for(const segment of targets){const row=Math.floor(segment.start/8);if(!rows.has(row))rows.set(row,[]);rows.get(row).push(segment);}const choices=[...rows.values()];if(!choices.length)return null;const pick=pool=>pool[ctx.random?ctx.random(pool.length):Math.floor(Math.random()*pool.length)];return pick(pick(choices));},
    apply:async(_actor,p,target)=>ctx.ashenShiftRow?.(target,p.shift)
   },
   'ashen-ignite':{
    select:actor=>mobile().length<8&&ordinary().some(tile=>tile.r>=6)?actorTarget(actor):null,
    apply:(_actor,p)=>{
     const candidates=ordinary().filter(tile=>tile.r>=6);
     let created=0;
     const chosen=[];for(let row=7;row>=6&&chosen.length<Math.min(p.count,8-mobile().length);row--){const pool=candidates.filter(t=>t.r===row);while(pool.length&&chosen.length<Math.min(p.count,8-mobile().length)){chosen.push(pool.splice(ctx.random?ctx.random(pool.length):Math.floor(Math.random()*pool.length),1)[0]);}}
     for(const tile of chosen){
      if(!ctx.ashenOrdinaryTile?.(tile))continue;
      if(ctx.placeAshenFire?.(tile,'mobile',p.damage))created++;
     }
     ctx.say?.('Ash Raider ignites '+created+' mobile black fires near the bottom of the board. They threaten damage only if they reach the top.');
    }
   },
   'ashen-barricade':{
    select:(_actor,p)=>ctx.ashenDefenseCandidates?.().length?actorTarget(_actor):null,
    apply:(_actor,p)=>ctx.ashenCreateDefense?.(p.count,_actor)
   },
   'ashen-reinforce':{
    select:actor=>ctx.ashenDefenseTiles?.().length?actorTarget(actor):null,
    apply:(_actor,p)=>ctx.ashenFortifyDefense?.(p.count,p.strength)
   },
   'ashen-shieldbreaker':{
    select:()=>ctx.frontHero?.()||null,
    apply:async(_actor,p,target)=>{
     const bonus=Math.max(0,ctx.ashenFortifications?.()||0)*p.perFortification;
     await ctx.damageFront?.(p.damage+bonus);
     if(target.hp>0)ctx.stunFront?.(p.stun,target);
     ctx.say?.('Shieldbreaker deals '+(p.damage+bonus)+' damage, including '+bonus+' from enemy fortifications, and stuns the frontline.');
    }
   },
   'ashen-scorched-earth':{
    select:(_actor,p)=>typeof ctx.damageAll==='function'?_actor:null,
    apply:async(_actor,p)=>{
     const fires=fireCount(ctx),damage=Math.min(p.cap,p.damage+fires*p.perFire);
     if(fires)await ctx.animateAshenSiphon?.(_actor,fires);
     await ctx.damageAll(damage);
     ctx.say?.('Scorched Earth deals '+damage+' damage to the party ('+fires+' stationary fires intensify it).');
    }
   },
   'ashen-fan-flames':{
    select:(_actor,p)=>{
     const room=Math.max(0,p.maxFires-fireCount(ctx));
     return room&&ctx.ashenSpreadCandidates?.().some(tile=>ctx.ashenOrdinaryTile?.(tile))?_actor:null;
    },
    apply:(_actor,p)=>{
     const room=Math.max(0,p.maxFires-fireCount(ctx));
     const candidates=ctx.ashenSpreadCandidates?.()||[];let created=0;
     for(const tile of pick(candidates,p.count)){
      if(created>=room)break;
      if(!ctx.ashenOrdinaryTile?.(tile))continue;
      if(ctx.placeAshenFire?.(tile,'stationary'))created++;
     }
     ctx.say?.('Fan the Flames spreads '+created+' stationary red fires. The hazard limit is '+p.maxFires+'.');
    }
   },
   'ashen-resolve':{
    select:()=>injured()[0]||null,
    apply:async(_actor,p)=>{
     const fires=fireCount(ctx),amount=Math.min(p.cap,p.heal+fires*p.perFire);
     if(fires)await ctx.animateAshenSiphon?.(_actor,fires);
     let healed=0;
     for(const enemy of injured()){
      if(enemy.hp<=0)continue;
      const before=enemy.hp;await ctx.healActor?.(enemy,amount);healed+=Math.max(0,enemy.hp-before);
     }
     ctx.say?.('Ashen Resolve heals '+healed+' total HP among surviving enemies ('+fires+' stationary fires strengthen it).');
    }
   }
  };
  return Object.freeze(handlers);
 }
 function actorTarget(actor){return actor||null;}
 return Object.freeze({kits,powersFor,createHandlers,stationaryFireLimit});
});
