'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const card=require('../card-mechanics.js'),ordinary=require('../ordinary-tile.js'),enemyPowers=require('../enemy-powers.js');
const html=fs.readFileSync(path.join(__dirname,'../combat49.html'),'utf8');
function section(a,b){const i=html.indexOf(a),j=html.indexOf(b,i);assert.ok(i>=0&&j>i);return html.slice(i,j);}
function setup(){
 const party=[{name:'Caster',hp:100},{name:'Ally',hp:100},{name:'Front ally',hp:100}];
 const enemies=[{name:'Rear',hp:100},{name:'Middle',hp:100},{name:'Front',hp:100}];
 const tiles=Array.from({length:64},(_,i)=>({r:i>>3,c:i%8,v:0,el:{classList:{add(){},remove(){}}}}));
 const hits=[],callouts=[],logs=[];
 let seq=0;
 const ctx=vm.createContext({captureModularFormation(){},animateModularFormation(){},float(){},party,enemies,tiles,enemyOrder:[0,1,2],heroOrder:[0,1,2],druidStuns:new Map(),round:1,side:'player',ended:false,puzzleMode:false,storeMode:false,
  CARD_MECHANICS:card,labels:['red','yellow','blue','purple','green','gray','ivory'],ORDINARY_COLOR_COUNT:7,SUPPORT_COLOR:5,
  enemyEnergy:[4,4,4,4,4,4,4],energy:[0,0,0,0,0,0,0],monsterStatusLedger:enemyPowers.createStatusLedger(),
  targetable:a=>a.hp>0&&!a.away,ordinaryNewHeroTile:t=>ordinary(t,7),heroStunned:a=>!!a.stunned,
  heroCountdown:key=>tiles.find(t=>t[key]?.remaining>0&&t[key].team!=='enemy'),
  isAshenFire:t=>!!(t?.ashenMobileFire||t?.ashenStationaryFire),paint(){},render(){},say:m=>logs.push(m),
  showStunnedCallout:i=>callouts.push(i),damageEnemy:amount=>hits.push(amount),damageParty(){},
  wait:async()=>{},banner(){},setTimeout:fn=>fn(),crypto:{randomUUID:()=>String(++seq)}});
 vm.runInContext(section('function livingEnemyLineup(){','function rookPowerHasTarget')+
  section('function changeHeroFormation(i,j,insert=false){','function moveHero(')+
  section('function applyEnemyStun(index,rounds){','function refillColor(')+
  section('async function tickTraps(extendedOnly=false){','function trapDamage(')+
  section('let watcherActivationThisTurn=false;','function tickAsterAura('),ctx);
 return {ctx,party,enemies,tiles,hits,callouts,logs,apply:(e,sel={},actor=0,rng)=>ctx.applyModularStatus(e,actor,sel,rng),plan:(e,sel={},actor=0)=>ctx.planModularStatus(e,actor,sel)};
}
const stun=(rounds,maxRank=3,target='selectedEnemy')=>({component:'stun',target,rounds,maxRank});
const formation=(target,rank)=>({component:'formationMove',target,rank});
const extend=(ticks=2,maxRemaining=5)=>({component:'extendCountdown',ticks,maxRemaining});
const watcher={component:'counterspell',placement:'selected',color:'ivory',fortified:true};
const trap=(effect,extra={})=>({component:'trap',placement:'selected',duration:2,maxActive:1,effect,...extra});
test('stun max duration, rank limits and no additive stacking; shared legacy helper',async()=>{
 const s=setup();
 assert.equal((await s.apply(stun(2,1),{selectedEnemy:1})).changed,0);
 assert.equal((await s.apply(stun(2,2),{selectedEnemy:1})).changed,1);
 assert.equal(s.ctx.druidStuns.get(1),2);
 assert.equal((await s.apply(stun(1,3),{selectedEnemy:1})).changed,0);
 await s.apply(stun(3),{selectedEnemy:1});
 assert.equal(s.ctx.druidStuns.get(1),3);
 s.ctx.applyEnemyStun(1,1);assert.equal(s.ctx.druidStuns.get(1),3);
 assert.deepEqual(s.callouts,[1,1,1]);
 s.enemies[2].hp=0;assert.equal((await s.apply(stun(2,1,'frontEnemy'))).changed,0);
});
test('formation swaps living ranks only, honors Crimson Trail and stunned allies',async()=>{
 const s=setup();
 assert.equal((await s.apply(formation('self',1))).changed,1);
 assert.deepEqual(s.ctx.heroOrder,[2,1,0]);
 s.party[1].stunned=true;
 assert.equal((await s.apply(formation('selectedAlly',1),{selectedAlly:1})).changed,0);
 s.tiles[0].grimmTrail={team:'player',owner:0,remaining:2};
 assert.equal((await s.apply(formation('self',3))).changed,0);
 assert.equal((await s.apply(formation('frontEnemy',3))).changed,1);
 assert.deepEqual(s.ctx.enemyOrder,[2,1,0]);
 s.tiles[1].grimmTrail={team:'enemy',owner:0,remaining:2};
 assert.equal((await s.apply(formation('selectedEnemy',1),{selectedEnemy:2})).changed,0);
});
test('countdown extension real ledger, minion and native countdown, capped and no Iris reward',async()=>{
 const s=setup(),[a,b,c,d]=s.tiles;
 const ledger=s.ctx.monsterStatusLedger;
 ledger.add({owner:s.enemies[2],target:a,kind:'countdown',duration:4});
 assert.equal((await s.apply(extend(3,5),{tile:a})).added,1);
 assert.equal(ledger.active('countdown',a)[0].remaining,5);
 assert.equal((await s.apply(extend(3,5),{tile:a})).changed,0);
 b.minionCountdown={remaining:2,owner:1};
 assert.equal((await s.apply(extend(),{tile:b})).added,2);
 assert.equal(b.minionCountdown.remaining,4);assert.equal(b.irisExtension,undefined);
 c.trap=1;c.trapOwner='enemy';assert.equal((await s.apply(extend(),{tile:c})).added,2);
 assert.equal(c.trap,3);assert.equal(c.irisExtension,undefined);
 d.trap=1;d.thornclawFire=true;assert.equal((await s.apply(extend(),{tile:d})).changed,0);
 s.ctx.storeMode=true;assert.equal((await s.apply(extend(),{tile:c})).changed,0);
});
test('counterspell uses real engine cancellation, exactly one shared allied Watcher, lock disables',async()=>{
 const s=setup(),[a,b]=s.tiles;
 assert.equal((await s.apply(watcher,{tile:a})).changed,1);
 assert.equal(a.v,6);assert.equal(a.effectFortified,true);assert.equal(a.watcherReady,true);
 assert.equal((await s.apply(watcher,{tile:b},1)).changed,0);
 let fired=0;
 assert.equal(await s.ctx.enemyPowerActivation('Test',()=>fired++),false);
 assert.equal(a.watcherReady,false);assert.equal(fired,0);
 assert.equal(await s.ctx.enemyPowerActivation('Test',()=>fired++),true);assert.equal(fired,1);
 a.watcherReady=true;a.locked=true;
 assert.equal(await s.ctx.enemyPowerActivation('Test',()=>fired++),true);assert.equal(fired,2);
});
test('trap one-shot exact raw damage and drain, owner limits independent across casters',async()=>{
 const s=setup(),[a,b,c]=s.tiles;
 assert.equal((await s.apply(trap({kind:'damage',amount:17}),{tile:a})).changed,1);
 assert.equal((await s.apply(trap({kind:'damage',amount:17}),{tile:b})).changed,0);
 assert.equal((await s.apply(trap({kind:'drain',color:'red',amount:10}),{tile:b},1)).changed,1);
 assert.notEqual(a.hiddenTrap.id,b.hiddenTrap.id);
 assert.equal(b.hiddenTrap.modularOwner,1);
 s.ctx.resolveHiddenTrapMatches([a],'player',{remaining:24});assert.equal(s.hits.length,0);
 s.ctx.resolveHiddenTrapMatches([a,a,b],'enemy',{remaining:24});
 assert.deepEqual(s.hits,[17]);assert.equal(s.ctx.enemyEnergy[0],0);
 assert.equal(a.hiddenTrap,undefined);assert.equal(b.hiddenTrap,undefined);
 assert.equal((await s.apply(trap({kind:'damage',amount:5}),{tile:c})).changed,1);
});
test('trap expiration actual tick, locked delay, no tile deletion, independent placement RNG',async()=>{
 const s=setup(),[a,b]=s.tiles;
 await s.apply(trap({kind:'damage',amount:10},{placement:'random'}),{},0,()=>0);
 assert.equal(a.hiddenTrap.duration,2);
 a.locked=true;await s.ctx.tickTraps();assert.equal(a.hiddenTrap.duration,2);
 a.locked=false;await s.ctx.tickTraps();assert.equal(a.hiddenTrap.duration,1);
 await s.ctx.tickTraps();assert.equal(a.hiddenTrap,undefined);assert.equal(s.tiles[0],a);
 b.groveRoot=true;
 assert.equal((await s.apply(trap({kind:'damage',amount:10}),{tile:b})).changed,0);
});
test('strict definitions and invalid selections do not mutate',async()=>{
 const s=setup();
 assert.equal((await s.apply(stun(2),{selectedEnemy:99})).changed,0);
 assert.equal((await s.apply(extend(),{tile:{trap:2}})).changed,0);
 await assert.rejects(s.apply({...watcher,color:'gray'}),/Invalid counterspell/);
 await assert.rejects(s.apply(trap({kind:'drain',amount:31,color:'red'})),/Invalid trap/);
 await assert.rejects(s.apply(stun(6)),/Invalid stun/);
 assert.equal(s.ctx.druidStuns.size,0);assert.equal(s.tiles.some(t=>t.special||t.hiddenTrap),false);
});

test('Whispering Snare persists through enemy ticks, fires on either match once, and drains only on enemy match',async()=>{
 const s=setup(),power=require('../content/three-star-redesign-drafts.json').find(c=>c.spriteKey==='umber').powers[1],e=power.levels[3].effects[0];
 assert.deepEqual(power.levels.map(l=>l.effects[0].effect.damage),[14,16,18,20]);
 assert.deepEqual(power.levels.map(l=>l.effects[0].effect.playerMatchDamage),[7,8,9,10]);
 const [a,b,c,d]=s.tiles;assert.equal((await s.apply(e,{tiles:[a,b,c]})).changed,3);
 assert.equal(a.hiddenTrap.duration,null);assert.equal(s.plan(e,{tiles:[d]}),null);
 for(let i=0;i<10;i++)await s.ctx.tickTraps();
 assert.ok(a.hiddenTrap&&b.hiddenTrap&&c.hiddenTrap);assert.equal(a.hiddenTrap.duration,null);
 const before=s.ctx.enemyEnergy.slice();
 s.ctx.resolveHiddenTrapMatches([a,a],'player',{remaining:24});assert.deepEqual(s.hits,[10]);assert.deepEqual(s.ctx.enemyEnergy,before);assert.equal(a.hiddenTrap,undefined);
 s.ctx.resolveHiddenTrapMatches([b,b],'enemy',{remaining:24});assert.deepEqual(s.hits,[10,20]);assert.equal(s.ctx.enemyEnergy[0],0);assert.equal(b.hiddenTrap,undefined);assert.ok(c.hiddenTrap);
 assert.throws(()=>card.validateStatusComponent({...e,effect:{...e.effect,playerMatchDamage:20}}),/Invalid compound trap effect/);
});

test('Undertow sustains rank for two white per additional round and blocks competing moves until release',async()=>{
 const s=setup(),effect={...formation('frontEnemy',3),fallbackStunRounds:1,sustainIvory:2};
 s.ctx.energy[6]=5;
 assert.equal((await s.apply(effect)).changed,1);
 assert.equal(s.enemies[2].undertowHold.rank,3);
 assert.equal(s.ctx.energy[6],5);
 assert.equal(s.ctx.swapEnemyRanks(2,0),false);
 assert.equal((await s.apply(formation('selectedEnemy',1),{selectedEnemy:2})).changed,0);
 s.ctx.sustainUndertow();assert.equal(s.ctx.energy[6],3);
 s.ctx.sustainUndertow();assert.equal(s.ctx.energy[6],3);
 s.ctx.round++;s.ctx.sustainUndertow();assert.equal(s.ctx.energy[6],1);
 s.ctx.round++;s.ctx.sustainUndertow();assert.equal(s.ctx.energy[6],1);
 assert.equal(s.enemies[2].undertowHold,undefined);
 assert.equal(s.ctx.swapEnemyRanks(2,0),true);
});
test('Undertow hold compacts after an enemy KO and releases on caster KO without payment',async()=>{
 const s=setup();s.ctx.energy[6]=4;
 await s.apply({...formation('frontEnemy',3),sustainIvory:2});
 s.enemies[0].hp=0;s.ctx.enforceUndertowRanks();assert.equal(s.ctx.livingEnemyLineup().at(-1),2);
 s.party[0].hp=0;s.ctx.sustainUndertow();assert.equal(s.enemies[2].undertowHold,undefined);assert.equal(s.ctx.energy[6],4);
 assert.throws(()=>card.validateStatusComponent({...formation('selectedAlly',2),sustainIvory:2}),/Invalid formation move/);
});

test('Normal enemy color-match advancement cannot break Undertow',async()=>{
 const s=setup();await s.apply({...formation('frontEnemy',3),sustainIvory:2});
 Object.assign(s.ctx,{enemyStrength:[[1],[2],[10]],heroStrength:[],transformedStrength:()=>0});
 vm.runInContext(section('function advanceAttacker(who,color){','let inspectedSpecialTile'),s.ctx);
 s.ctx.advanceAttacker('enemy',0);
 assert.equal(s.ctx.livingEnemyLineup().at(-1),2);
 assert.match(s.logs.at(-1),/Undertow prevents/);
});
