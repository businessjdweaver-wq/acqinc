'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const M=require('../modular-cast.js'),card=require('../card-mechanics.js'),registry=require('../docs/power-components.json'),sample=require('../examples/instant-characters/rune-test.draft.json');
const hit={component:'damage',target:'frontEnemy',amount:12,bypassDefense:false};
const level=(effects=[hit],cost=5)=>({cost,effects});
test('runtime validator covers all declared components; rejects malformed character and mastery with location',()=>{
 assert.deepEqual(Object.values(M.groups).flat().sort(),Object.keys(registry.components).sort());
 assert.equal(M.validateCharacter(structuredClone(sample)).id,sample.id);
 for(const modify of [
  x=>x.starTier=2,x=>x.name='<img>',x=>x.extra=true,x=>x.powers[1].color=x.powers[0].color,
  x=>x.powers[0].levels[0].effects[0].pattern.centers=9,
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

test('critical guard validates separately from paid cast and never adds active prerequisites',async()=>{
 const rows=require('../content/three-star-redesign-drafts.json');
 for(const row of rows)M.validateCharacter(row);
 const p=rows.find(r=>r.spriteKey==='dorrin').powers.find(p=>p.id==='not-yet-your-time');
 assert.deepEqual(p.levels.map(l=>l.effects[0].amount),[25,40,60,85]);
 assert.deepEqual(p.levels.map(l=>l.passives[0].amount),[3,5,7,10]);
 const lv=p.levels[3];
 assert.equal(M.criticalGuardReduction(lv,24,100,20),10);
 assert.equal(M.criticalGuardReduction(lv,25,100,20),0);
 assert.equal(M.criticalGuardReduction(lv,0,100,20),0);
 assert.equal(M.criticalGuardReduction(lv,24,100,4),4);
 assert.equal(M.criticalGuardReduction({},24,100,20),0);
 for(const passive of [{component:'unknown',thresholdPercent:25,amount:10},{...lv.passives[0],thresholdPercent:0},{...lv.passives[0],amount:101}]){
  assert.throws(()=>M.validateLevel({...lv,passives:[passive]}),/passive/);
 }
 const calls=[];
 const result=await M.coordinator().cast(lv,{available:()=>true,prepare:async e=>{calls.push(e.component);return {check:()=>true,apply:()=>true};},commit:()=>true,canResolve:()=>true});
 assert.equal(result.applied,1);assert.deepEqual(calls,['revive']);
});
test('critical guard combat adapter respects equipment, living caster, threshold and strongest guard',()=>{
 const html=fs.readFileSync(path.join(__dirname,'../combat49.html'),'utf8');
 const source=html.slice(html.indexOf('function modularCriticalGuard('),html.indexOf('function applyPartyHpLoss('));
 const guard=(name,amount)=>({name,hp:100,max:100,starTier:3,powers:[[name,3,11,'','modular-three-star',{modularLevels:[{passives:[{component:'criticalGuard',thresholdPercent:25,amount}]}]}]]});
 const party=[guard('Dorrin',10),guard('Other',7),{name:'Recipient',hp:24,max:100,starTier:3,powers:[]}],logs=[];
 const ctx=vm.createContext({party,side:'enemy',combatSandbox:true,threeStarSandbox:true,partyUsesThreeStar:()=>true,targetable:a=>a.hp>0&&!a.away,isEquipped:i=>i!==ctx.unequipped,level:()=>1,RQModularCast:M,say:s=>logs.push(s),float(){},combatSpriteTarget(){}});
 vm.runInContext(source,ctx);
 assert.equal(ctx.modularCriticalGuard(2,18),8);assert.match(logs[0],/Dorrin.*10 damage/);
 assert.equal(ctx.modularCriticalGuard(2,4),0);
 ctx.unequipped=0;assert.equal(ctx.modularCriticalGuard(2,18),11);
 party[1].away=true;assert.equal(ctx.modularCriticalGuard(2,18),18);
 ctx.unequipped=-1;party[0].hp=0;assert.equal(ctx.modularCriticalGuard(2,18),18);
 party[0].hp=100;party[2].hp=25;assert.equal(ctx.modularCriticalGuard(2,18),18);
 party[2].hp=10;ctx.side='player';assert.equal(ctx.modularCriticalGuard(2,18),18);
 ctx.side='enemy';ctx.threeStarSandbox=false;assert.equal(ctx.modularCriticalGuard(2,18),18);
});

test('Turncoat Gambit paid cast selects linked Attack at row 2 column 6, converts once, and grants mastery 4 energy',async()=>{
 const p=require('../content/three-star-redesign-drafts.json').find(c=>c.spriteKey==='nacre-of-reeds').powers.find(p=>p.id==='turncoat-gambit'),mastery=p.levels[3];
 const s=setup(mastery.effects,[0,0,0,0,0,0,10]),ordinary=require('../ordinary-tile.js');
 const tiles=Array.from({length:64},(_,i)=>({id:i+1,r:i>>3,c:i%8,v:i%7,el:{remove(){}}}));
 const target=tiles[13];Object.assign(target,{v:0,special:'attack',specialOwner:'enemy',specialStrength:5,linkedEnemy:0});
 const power=s.ctx.party[0].powers[0];power[0]=p.name;power[1]=6;power[5].modularLevels=[mastery];s.ctx.cost=()=>mastery.cost;
 let picks=0,paid=0;const commit=s.ctx.commitHeroEnergy;
 Object.assign(s.ctx,{tiles,RQOrdinaryTile:ordinary,ORDINARY_COLOR_COUNT:7,labels:['red','yellow','blue','purple','green','gray','ivory'],
  alchemistBurns:new Map(),groveMode:false,sluiceMode:false,lumbermillMode:false,isAshenFire:()=>false,ordinaryNewHeroTile:t=>ordinary(t,7),
  paint(){},float(){},animateModularBoardTiles:async()=>{},
  chooseThreeStarTile:async(label,eligible)=>{picks++;return eligible(target)?target:null;},
  commitHeroEnergy:(power,price)=>{paid++;return commit(power,price);}});
 vm.runInContext(section('function tileEffect(t,effect)','/* Phase 2B generic pattern adapter')+
 section('function modularBoardEligible','/* Card Studio pattern/trap adapter'),s.ctx);
 await s.run();
 assert.equal(picks,1);assert.equal(paid,1);assert.equal(s.energy[6],3);assert.equal(s.energy[2],2);
 assert.equal(target.specialOwner,'player');assert.equal(target.specialStrength,5);assert.equal(target.linkedEnemy,null);
 assert.match(s.logs.at(-1),/2 effect\(s\) resolved/);
 s.energy[6]=10;await s.run();assert.equal(paid,1);assert.equal(s.energy[6],10);assert.equal(s.energy[2],2);
 assert.match(s.logs.at(-1),/No energy spent/);
});

test('Pressure of the Deep real paid cast charges 7 red, replaces rather than stacking and refuses blocked bottom row',async()=>{
 const mastery=require('../content/three-star-redesign-drafts.json').find(c=>c.spriteKey==='ossa').powers.find(p=>p.id==='pressure-of-the-deep').levels[3];
 const s=setup(mastery.effects,[21,0,0,0,0,0,0]),ordinary=require('../ordinary-tile.js');
 const tiles=Array.from({length:64},(_,i)=>({id:i+1,r:i>>3,c:i%8,v:i%7,el:{remove(){}}}));
 const power=s.ctx.party[0].powers[0];power[0]='Pressure of the Deep';power[5].modularLevels=[mastery];s.ctx.cost=()=>mastery.cost;
 Object.assign(s.ctx,{tiles,round:1,ORDINARY_COLOR_COUNT:7,labels:['red','yellow','blue','purple','green','gray','ivory'],ordinaryNewHeroTile:t=>ordinary(t,7),
  paint(){},float(){},crypto:{randomUUID:()=>String(Math.random())},animateModularBoardTiles:async()=>{},modularCountdown:()=>null,
  chooseThreeStarTile:()=>{throw Error('bottom row placement is automatic');}});
 vm.runInContext(section('function modularPersistentValid','function threeStarSurvival'),s.ctx);
 await s.run();assert.equal(s.energy[0],14);assert.equal(tiles.filter(t=>t.deepTentacle).length,5);
 s.ctx.tickDeepTentacles();assert.equal(tiles.filter(t=>t.deepTentacle).length,10);
 await s.run();assert.equal(s.energy[0],7);assert.equal(tiles.filter(t=>t.deepTentacle).length,5);
 for(const t of tiles.slice(56))if(!t.deepTentacle)t.towerBrazier=true;
 // Remove one segment and make its cell ineligible. A cancelled recast keeps the survivors.
 s.ctx.matchDeepTentacles(new Set([tiles[59]]));tiles[59].towerBrazier=true;
 await s.run();assert.equal(s.energy[0],7);assert.equal(tiles.filter(t=>t.deepTentacle).length,4);
 assert.match(s.logs.at(-1),/No energy spent/);
});
