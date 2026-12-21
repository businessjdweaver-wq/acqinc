'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const M=require('../modular-cast.js'),card=require('../card-mechanics.js'),registry=require('../docs/power-components.json'),sample=require('../examples/instant-characters/rune-test.draft.json');
const hit={component:'damage',target:'frontEnemy',amount:12,bypassDefense:false};
const level=(effects=[hit],cost=5)=>({cost,effects});
test('runtime validator covers all 33 declared components; rejects malformed character and mastery with location',()=>{
 assert.deepEqual(Object.values(M.groups).flat().sort(),Object.keys(registry.components).sort());
 assert.equal(M.validateCharacter(structuredClone(sample)).id,sample.id);
 for(const modify of [
  x=>x.starTier=2,x=>x.name='<img>',x=>x.extra=true,x=>x.powers[1].color=x.powers[0].color,
  x=>x.powers[0].levels[0].effects[0].pattern.centers=2,
  x=>x.powers[0].levels[0].effects=[{component:'randomChoice'}],
  x=>x.powers[0].levels[0].cost=0,x=>x.powers[0].levels.pop()
 ]){const x=structuredClone(sample);modify(x);assert.throws(()=>M.validateCharacter(x));}
 assert.throws(()=>M.validateLevel(level([{...hit,amount:0}]),'Power 2 mastery 3'),/Power 2 mastery 3 effect 1/);
});
test('seed replay and target identity distinguish a replacement at an identical position',()=>{
 const a=M.replayRandom(42),b=M.replayRandom(42);
 assert.deepEqual(Array.from({length:12},a),Array.from({length:12},b));
 const actor={id:1};assert.equal(M.sameFingerprint({refs:[actor],key:'x'},{refs:[actor],key:'x'}),true);
 assert.equal(M.sameFingerprint({refs:[actor],key:'x'},{refs:[{id:1}],key:'x'}),false);
});
function mock({cancel=false,stale=false,counter=false,blockSecond=false,throwApply=false}={}){
 let energy=12,checks=0,applied=0,calls=0;
 const hooks={available:()=>energy>=5,canResolve:()=>true,
  prepare:async(e,i)=>cancel&&i===1?null:{
   check:paid=>{checks++;return !(!paid&&stale)&&!(paid&&blockSecond&&i===1);},
   apply:async()=>{if(throwApply)throw Error('failed adapter');applied++;return true;}
  },
  commit:()=>{calls++;energy-=5;return !counter;}};
 return {hooks,stats:()=>({energy,checks,applied,calls})};
}
test('preflight failure and cancelled second choice do not debit or apply first effect',async()=>{
 for(const scenario of [{cancel:true},{stale:true}]){
  const m=mock(scenario),r=await M.coordinator().cast(level([hit,hit]),m.hooks);
  assert.equal(r.paid,false);assert.equal(m.stats().energy,12);assert.equal(m.stats().applied,0);assert.equal(m.stats().calls,0);
 }
});
test('one payment for ordered components, counterspells retain payment, invalidated effect reported',async()=>{
 for(const [scenario,status,applied,skipped] of [[{},'resolved',2,0],[{counter:true},'countered',0,0],[{blockSecond:true},'partial-or-blocked',1,1],[{throwApply:true},'error',0,0]]){
  const m=mock(scenario),r=await M.coordinator().cast(level([hit,hit]),m.hooks);
  assert.equal(r.status,status);assert.equal(r.paid,true);assert.equal(r.applied,applied);assert.equal(r.skipped,skipped);
  assert.equal(m.stats().energy,7);assert.equal(m.stats().calls,1);
 }
});
test('async selection cannot launch another cast; coordinator unlocks after error',async()=>{
 const c=M.coordinator(),m=mock();let release;
 const hooks={...m.hooks,prepare:()=>new Promise(r=>{release=r;})};
 const pending=c.cast(level(),hooks);
 assert.equal((await c.cast(level(),m.hooks)).status,'busy');
 release(null);assert.equal((await pending).paid,false);
 assert.equal((await c.cast(level(),m.hooks)).status,'resolved');
});
const html=fs.readFileSync(path.join(__dirname,'../combat49.html'),'utf8');
function section(a,b){const i=html.indexOf(a),j=html.indexOf(b,i);assert.ok(i>=0&&j>i);return html.slice(i,j);}
function setup(effects,initial=[12,4,0,0,0,0,0]){
 const power=['Test',0,5,'Test','modular-three-star',{modularLevels:[level(effects)]}];
 const party=[{hp:90,max:100,name:'Caster',starTier:3,powers:[power]}],enemies=[{hp:100,name:'Target'}];
 const energy=initial.slice(),enemyEnergy=[3,2,0,0,0,0,0],logs=[];
 const ctx=vm.createContext({CARD_MECHANICS:card,RQModularCast:M,modularCastCoordinator:M.coordinator(),party,enemies,energy,enemyEnergy,
  level:()=>1,cost:()=>5,combatSandbox:true,threeStarSandbox:true,sandboxParams:new URLSearchParams("sandbox=1"),adventurePreview:false,ended:false,puzzleMode:false,storeMode:false,side:'player',busy:false,
  targetable:a=>!!a&&a.hp>0&&!a.away,heroStunned:()=>false,isEquipped:()=>true,boardPowerTargetActive:()=>false,
  livingEnemyLineup:()=>[0],frontEnemy:()=>0,damageEnemy:async amount=>{enemies[0].hp-=amount;},healHero:()=>0,
  generatedEnergyAmount:n=>n,charge:(color,n)=>energy[color]+=n,render(){},say:m=>logs.push(m),
  clearThreeStarPick(){},$:()=>({classList:{add(){}}}),commitHeroEnergy:(p,price)=>{energy[p[1]]-=price;return true;}});
 vm.runInContext(section('function planModularImpact','let inspectedHeroStrength')+
 section('function planModularResource','function charge(')+
 section('function modularCastFingerprint','async function runThreeStarPower'),ctx);
 return {ctx,energy,enemies,logs,run:()=>ctx.runModularThreeStarPower(0,0)};
}
test('real combat bridge pays once and resolves ordered direct and resource effects using live adapters',async()=>{
 const s=setup([hit,{component:'convertEnergy',fromColor:'red',toColor:'blue',spend:3,gain:4}]);
 await s.run();assert.equal(s.enemies[0].hp,88);assert.equal(s.energy[0],4);assert.equal(s.energy[2],4);
 assert.match(s.logs.at(-1),/2 effect\(s\) resolved/);assert.equal(s.ctx.busy,false);
});
test('conversion uses energy remaining after activation cost; insufficient conversion cannot debit or hit',async()=>{
 const s=setup([hit,{component:'convertEnergy',fromColor:'red',toColor:'blue',spend:5,gain:4}],[8,0,0,0,0,0,0]);
 await s.run();assert.equal(s.enemies[0].hp,100);assert.equal(s.energy[0],8);assert.match(s.logs.at(-1),/No energy spent/);
});
test('compound cast does not redirect a later effect to replacement enemy after wave change',async()=>{
 const s=setup([hit,hit]);
 s.ctx.damageEnemy=async()=>{s.ctx.enemies[0]={name:'Replacement',hp:100};};
 await s.run();assert.equal(s.ctx.enemies[0].hp,100);assert.equal(s.energy[0],7);assert.match(s.logs.at(-1),/1 effect\(s\) resolved; 1 blocked/);
});

test('real automatic seedColor cast spends once only when safe positions exist',async()=>{
 const e={component:'seedColor',color:'yellow',count:7},s=setup([e]);
 const tiles=Array.from({length:64},(_,i)=>({id:i+1,r:i>>3,c:i%8,v:((i>>3)+2*(i%8))%7,el:{remove(){}}}));
 Object.assign(s.ctx,{tiles,labels:['red','yellow','blue','purple','green','gray','ivory'],ORDINARY_COLOR_COUNT:7,
  RQOrdinaryTile:require('../ordinary-tile.js'),alchemistBurns:new Map(),groveMode:false,sluiceMode:false,lumbermillMode:false,
  isAshenFire:()=>false,ordinaryNewHeroTile:t=>require('../ordinary-tile.js')(t,7),paint(){},float(){},
  animateModularBoardTiles:async()=>{},
  chooseThreeStarTile:()=>{throw Error('automatic seed should never prompt');},
  resolve:()=>{throw Error('seed must never resolve matches');}});
 vm.runInContext(section('function tileEffect(t,effect)','/* Phase 2B generic pattern adapter')+
 section('function modularBoardEligible','/* Card Studio pattern/trap adapter')+
 section('function runs(board=tiles)','function matchInfo()'),s.ctx);
 await s.run();assert.equal(s.energy[0],7);assert.equal(s.ctx.runs().length,0);
 assert.match(s.logs.at(-1),/1 effect\(s\) resolved/);
 for(const t of tiles)t.locked=true;
 await s.run();assert.equal(s.energy[0],7);assert.match(s.logs.at(-1),/No energy spent/);
});

test('compound restraint cancels free before any mutation and pays once for stun plus distinct chosen locks',async()=>{
 const stun={component:'stun',target:'frontEnemy',rounds:2,maxRank:1},lock={component:'lockSelectedTiles',count:4};
 const s=setup([stun,lock]),tiles=Array.from({length:64},(_,i)=>({id:i+1,r:i>>3,c:i%8,v:i%7,el:{remove(){}}}));
 const ordinary=require('../ordinary-tile.js');let picks=0,stuns=0,cancel=true;
 Object.assign(s.ctx,{tiles,RQOrdinaryTile:ordinary,ORDINARY_COLOR_COUNT:7,labels:['red','yellow','blue','purple','green','gray','ivory'],
  alchemistBurns:new Map(),groveMode:false,sluiceMode:false,lumbermillMode:false,isAshenFire:()=>false,ordinaryNewHeroTile:t=>ordinary(t,7),
  paint(){},float(){},animateModularBoardTiles:async()=>{},planModularStatus:()=>({id:0,actor:s.enemies[0]}),
  applyModularStatus:async()=>{stuns++;return {changed:1};},chooseThreeStarTile:async(label,eligible)=>{picks++;return cancel&&picks===2?null:tiles.find(eligible);}});
 vm.runInContext(section('function tileEffect(t,effect)','/* Phase 2B generic pattern adapter')+
 section('function modularBoardEligible','/* Card Studio pattern/trap adapter'),s.ctx);
 await s.run();assert.equal(s.energy[0],12);assert.equal(stuns,0);assert.equal(tiles.filter(t=>t.locked).length,0);
 cancel=false;picks=0;await s.run();assert.equal(s.energy[0],7);assert.equal(stuns,1);assert.equal(tiles.filter(t=>t.locked).length,4);
 for(const t of tiles)t.locked=true;
 await s.run();assert.equal(s.energy[0],2);assert.equal(stuns,2);assert.equal(tiles.filter(t=>t.locked).length,64);
});
