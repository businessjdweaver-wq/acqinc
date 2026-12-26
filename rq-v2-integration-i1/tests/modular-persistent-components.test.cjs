'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const card=require('../card-mechanics.js'),ordinary=require('../ordinary-tile.js'),grimm=require('../grimm-hester.js');
const html=fs.readFileSync(path.join(__dirname,'../combat49.html'),'utf8');
function section(a,b){const i=html.indexOf(a),j=html.indexOf(b,i);assert.ok(i>=0&&j>i);return html.slice(i,j);}
function setup(){
 const party=Array.from({length:3},(_,i)=>({name:'Hero '+i,hp:80,max:100,starTier:3}));
 const enemies=Array.from({length:3},()=>({hp:100}));
 const tiles=Array.from({length:64},(_,i)=>({r:i>>3,c:i%8,v:0}));
 const hits=[],heals=[];let seq=0;
 const math=Object.create(Math);math.random=()=>0.1;
 const ctx=vm.createContext({party,enemies,tiles,side:'player',ended:false,puzzleMode:false,storeMode:false,round:1,energy:[0,0,0,0,0,0,0],heroOrder:[0,1,2],
 CARD_MECHANICS:card,RQGrimmHester:grimm,Math:math,labels:['red','yellow','blue','purple','green','gray','ivory'],
 targetable:a=>!!a&&a.hp>0&&!a.away,partyUsesThreeStar:()=>true,ordinaryNewHeroTile:t=>ordinary(t,7),
 threeStarEffects:{interceptRound:new Map()},paint(){},render(){},say(){},float(){},combatSpriteTarget(){},flashModularWard(){},
 crypto:{randomUUID:()=>String(++seq)},livingEnemyLineup:()=>[2,1,0].filter(i=>enemies[i].hp>0),
 damageEnemy:(amount,i)=>hits.push([amount,i]),healHero:(actor,amount)=>{actor.hp=Math.min(actor.max,actor.hp+amount);heals.push(amount);},heal(){},
 heroCountdown:()=>undefined,modularCriticalGuard:(_i,damage)=>damage,emitCombatEvent(){},applyPartyHpLoss:(i,damage)=>party[i].hp-=damage,saveHealth(){},finish(){}});
 vm.runInContext(section('function modularPersistentValid','function threeStarSurvival')+
 section('function refillColor','function create(v,r,c')+
 'function share(hit,i,n,fixedDamage=false){'+section(" const woven=heroCountdown('wovenLife')"," const interception=areaTarget")+'}',ctx);
 return {party,enemies,tiles,hits,heals,ctx,apply:(e,tile,actor=0,extra={})=>ctx.applyModularPersistent(e,actor,{tile,...extra}),incoming:(i,n,area=false,fixed=false)=>{ctx.side='enemy';const v=ctx.threeStarIncoming(i,n,area,fixed);ctx.side='player';return [v.index,v.amount];}};
}
const effect=(component,more)=>({component,placement:'selected',duration:3,...more});
const ward=effect('mitigate',{target:'selectedAlly',amount:15,hits:2,singleOnly:true});
test('ward scope, multiple casters, charge spending, fixed/area exclusions, locks, cleanup',()=>{
 const s=setup(),[a,b,c]=s.tiles;
 assert.equal(s.apply(ward,a,0,{selectedAlly:2}).changed,1);
 assert.equal(s.apply(ward,b,0,{selectedAlly:1}).changed,0);
 assert.equal(s.apply(ward,b,1,{selectedAlly:2}).changed,1);
 assert.deepEqual(s.incoming(2,20,true),[2,20]);
 assert.deepEqual(s.incoming(2,20,false,true),[2,20]);
 assert.deepEqual(s.incoming(2,20),[2,5]);
 assert.equal(a.threeStarStatus.hits,1);
 a.locked=true;s.ctx.tickThreeStarCountdowns();assert.equal(a.threeStarStatus.remaining,3);
 assert.deepEqual(s.incoming(2,20),[2,5]);assert.equal(b.threeStarStatus.hits,1);
 s.party[1].hp=0;s.ctx.pruneModularPersistent();assert.equal(b.threeStarStatus,undefined);
 a.locked=false;assert.deepEqual(s.incoming(2,20),[2,5]);assert.equal(a.threeStarStatus,undefined);
 s.apply(ward,c,0,{selectedAlly:2});s.party[2].away=true;s.ctx.pruneModularPersistent();assert.equal(c.threeStarStatus,undefined);
});
test('interception and evasion use selected party slots and one-shot consumption',()=>{
 const s=setup(),[a,b]=s.tiles;
 const intercept=effect('intercept',{amount:7});
 assert.equal(s.apply(intercept,a,0,{selectedAlly:0}).changed,0);
 s.apply(intercept,a,0,{selectedAlly:2});
 assert.deepEqual(s.incoming(2,20,true),[2,20]);
 assert.deepEqual(s.incoming(2,20),[0,13]);assert.equal(a.threeStarStatus,undefined);
 s.apply(effect('evasion',{target:'selectedAlly'}),b,0,{selectedAlly:2});
 assert.deepEqual(s.incoming(2,20),[1,20]);assert.equal(b.threeStarStatus,undefined);
});
test('evasion optional heal targets the protected ally, clamps HP and works at full HP',()=>{
 const s=setup(),[a,b,c]=s.tiles,e=effect('evasion',{target:'selectedAlly',healAmount:25});
 assert.throws(()=>card.validatePersistentComponent({...e,healAmount:101}),/Invalid evasion/);
 assert.equal(s.apply(e,a,0,{selectedAlly:2}).changed,1);
 assert.equal(s.party[2].hp,100);assert.equal(s.party[0].hp,80);assert.equal(a.threeStarStatus.target,2);
 assert.equal(s.apply(e,b,0,{selectedAlly:1}).changed,0);assert.equal(s.party[1].hp,80);
 assert.deepEqual(s.incoming(2,20),[1,20]);
 assert.equal(s.apply(e,c,0,{selectedAlly:2}).changed,1);assert.equal(c.threeStarStatus.target,2);assert.equal(s.heals.length,1);
});
test('invisibility repeatedly evades without rank movement; locks, fixed hits, loss and expiry use existing lifecycle',()=>{
 const s=setup(),[a,b]=s.tiles,e=effect('invisibility',{target:'self',chance:50,duration:2});
 assert.throws(()=>card.validatePersistentComponent({...e,chance:101}),/Invalid invisibility/);
 assert.equal(s.apply(e,a,0).changed,1);
 assert.deepEqual(s.incoming(0,20),[0,0]);assert.deepEqual(s.incoming(0,20,true),[0,0]);
 assert.deepEqual(s.incoming(0,20,false,true),[0,20]);assert.equal(a.threeStarStatus.remaining,2);
 s.ctx.Math.random=()=>0.9;assert.deepEqual(s.incoming(0,20),[0,20]);
 s.ctx.Math.random=()=>0.1;a.locked=true;assert.deepEqual(s.incoming(0,20),[0,20]);s.ctx.tickThreeStarCountdowns();assert.equal(a.threeStarStatus.remaining,2);
 a.locked=false;s.ctx.tickThreeStarCountdowns();assert.deepEqual(s.incoming(0,20),[0,0]);s.ctx.tickThreeStarCountdowns();assert.equal(a.threeStarStatus,undefined);
 assert.equal(s.apply(e,b,0).changed,1);s.party[0].hp=0;s.ctx.pruneModularPersistent();assert.equal(b.threeStarStatus,undefined);
});
test('phantom pools independent, absorb once per hit, retaliate only when struck',()=>{
 const s=setup(),[a,b]=s.tiles,e=effect('summon',{hp:20,retaliate:6});
 s.apply(e,a);s.apply(e,b,1);
 assert.deepEqual(s.incoming(2,12),[2,0]);assert.equal(a.threeStarStatus.hp,8);
 assert.deepEqual(s.incoming(2,12),[2,4]);assert.equal(a.threeStarStatus,undefined);
 assert.equal(b.threeStarStatus.hp,20);assert.deepEqual(s.hits,[[6,undefined],[6,undefined]]);
});
test('timed expiry, recurring healing and destruction; once per enemy tick',()=>{
 const s=setup(),[a,b,c]=s.tiles;
 s.apply(effect('countdown',{duration:2,timing:'expiry',reward:{kind:'damage',target:'allEnemies',amount:9}}),a);
 s.apply(effect('countdown',{duration:2,timing:'eachTurn',reward:{kind:'heal',target:'self',amount:7}}),b,1);
 s.ctx.tickThreeStarCountdowns();assert.equal(s.hits.length,0);assert.equal(s.party[1].hp,87);
 a.locked=true;s.ctx.tickThreeStarCountdowns();assert.equal(s.party[1].hp,94);assert.equal(b.threeStarStatus,undefined);
 a.locked=false;s.ctx.tickThreeStarCountdowns();assert.deepEqual(s.hits,[[9,2],[9,1],[9,0]]);assert.equal(a.threeStarStatus,undefined);
 s.apply(effect('countdown',{timing:'eachTurn',reward:{kind:'heal',target:'self',amount:7}}),c,1);
 s.tiles[2]={v:0};s.ctx.tickThreeStarCountdowns();assert.equal(s.party[1].hp,94);
});
test('network uses distinct anchors and scales a single reward by surviving unlocked tiles',()=>{
 const s=setup(),[a,b,c]=s.tiles,e=effect('tileNetwork',{count:3,reward:{kind:'damage',target:'frontEnemy',amount:20}});
 assert.equal(s.apply(e,a,0,{tiles:[a,a,c]}).changed,0);
 assert.equal(s.apply(e,a,0,{tiles:[a,b,c]}).changed,3);
 assert.equal(a.threeStarStatus.modularId,c.threeStarStatus.modularId);
 s.tiles[0]={v:0};b.locked=true;s.ctx.tickThreeStarCountdowns();assert.deepEqual(s.hits,[[6,2]]);
 b.locked=false;s.ctx.tickThreeStarCountdowns();assert.deepEqual(s.hits,[[6,2],[13,2]]);
 s.ctx.pruneModularPersistent(true);assert.equal(c.threeStarStatus,undefined);
});
test('refill bias and shared damage use actual engine paths and legacy priority',()=>{
 const s=setup(),[a,b,c]=s.tiles;
 s.apply(effect('refillBias',{color:'ivory',chance:25}),a);
 assert.equal(s.ctx.refillColor(0,0,1),6);
 b.auraSentinel={chance:100};assert.equal(s.ctx.refillColor(0,0,1),2);delete b.auraSentinel;
 a.locked=true;assert.equal(s.ctx.refillColor(0,0,1),1);
 s.apply(effect('shareDamage',{reduction:25}),c);s.ctx.side='enemy';s.ctx.share(40,2,40);
 assert.deepEqual(s.party.map(p=>p.hp),[70,70,70]);
 c.locked=true;s.ctx.share(40,2,40);assert.deepEqual(s.party.map(p=>p.hp),[70,70,70]);
});
test('strict bounds, protected tiles, independent three-star casters and legal phase',()=>{
 const s=setup(),[a,b]=s.tiles;
 assert.throws(()=>s.apply({...ward,hits:4},a));
 assert.throws(()=>s.apply(effect('countdown',{timing:'expiry',reward:{kind:'heal',target:'allEnemies',amount:9}}),a));
 a.hay=true;assert.equal(s.apply(ward,a,0,{selectedAlly:1}).changed,0);
 s.party[0].starTier=2;assert.equal(s.apply(ward,b,0,{selectedAlly:1}).changed,0);
 s.ctx.storeMode=true;assert.equal(s.apply(ward,b,1,{selectedAlly:2}).changed,0);
 s.ctx.storeMode=false;s.ctx.side='enemy';assert.equal(s.apply(ward,b,1,{selectedAlly:2}).changed,0);
});

test('fortified construct has distinct appearance and clears its fortification on expiry, defeat or HP depletion',()=>{
 const e=effect('summon',{hp:20,retaliate:6,appearance:'construct',fortified:true});
 for(const scenario of ['expiry','knockout','hp']){
  const s=setup(),[a]=s.tiles;s.apply(e,a);
  assert.equal(a.effectFortified,true);assert.equal(a.threeStarStatus.name,'Construct Defender');
  if(scenario==='expiry')for(let n=0;n<3;n++)s.ctx.tickThreeStarCountdowns();
  else if(scenario==='knockout'){s.party[0].hp=0;s.ctx.pruneModularPersistent();}
  else s.incoming(2,25);
  assert.equal(a.threeStarStatus,undefined);assert.equal(a.effectFortified,false);
 }
 assert.throws(()=>card.validatePersistentComponent({...e,appearance:'unknown'}));
});

test('transformation anchor controls personal damage, duration, locks and removal',()=>{
 const s=setup(),[a,b]=s.tiles,e=effect('transformation',{duration:2,color:'red',damagePercent:50,scalePercent:150});
 b.v=1;
 assert.equal(s.apply(e,b).changed,0);
 assert.equal(s.apply(e,a).changed,1);
 assert.equal(s.ctx.transformedStrength(s.party[0],10),15);
 assert.equal(s.ctx.transformedStrength(s.party[1],10),10);
 assert.equal(s.ctx.activeTransformation(s.party[0]).scalePercent,150);
 assert.equal(s.apply(e,s.tiles[2]).changed,0);
 a.locked=true;s.ctx.tickThreeStarCountdowns();
 assert.equal(a.threeStarStatus.remaining,2);
 assert.equal(s.ctx.transformedStrength(s.party[0],10),10);
 a.locked=false;s.ctx.tickThreeStarCountdowns();assert.equal(s.ctx.transformedStrength(s.party[0],10),15);
 s.ctx.tickThreeStarCountdowns();assert.equal(s.ctx.activeTransformation(s.party[0]),null);
 s.apply(e,a);s.tiles[0]={v:0};assert.equal(s.ctx.activeTransformation(s.party[0]),null);
 s.apply(e,s.tiles[2]);s.party[0].hp=0;s.ctx.pruneModularPersistent();assert.equal(s.ctx.activeTransformation(s.party[0]),null);
});

const tentacleRows=()=>require('../content/three-star-redesign-drafts.json').find(c=>c.spriteKey==='ossa').powers.find(p=>p.id==='pressure-of-the-deep').levels;
function tentacles(s,e=tentacleRows()[3].effects[0]){
 s.ctx.modularCountdown=t=>t?.trap&&t.trapOwner!=='player'?{kind:'legacy',timer:t,remaining:t.trap}:t?.minionCountdown?{kind:'minion',timer:t.minionCountdown,remaining:t.minionCountdown.remaining}:t?.monsterCountdownName?{kind:'ledger',timer:t,remaining:3}:null;
 return s.apply(e,null);
}
const segments=s=>s.tiles.filter(t=>t?.deepTentacle);
test('Pressure of the Deep all mastery depths, costs and fixed damage per surviving segment',()=>{
 for(const [i,lv] of tentacleRows().entries()){
  const s=setup(),e=lv.effects[0];
  assert.equal(lv.cost,i<2?8:7);assert.deepEqual(lv.effects,[{component:'deepTentacles',count:5,maxRows:i+2,damagePerTile:1}]);
  assert.equal(tentacles(s,e).changed,5);assert.equal(segments(s).length,5);
  assert.ok(segments(s).every(t=>t.r===7&&t.v===0&&!t.locked));
  for(let round=1;round<=7;round++){
   s.ctx.tickThreeStarCountdowns();
   assert.equal(s.hits.at(-1)[0],5*Math.min(round,i+2));
   assert.equal(segments(s).length,5*Math.min(round+1,i+2));
   assert.ok(segments(s).every(t=>t.r>=6-i));
  }
 }
});
test('Tentacles entangle linked attacks, fortified countdowns and defense without stealing unrelated locks',()=>{
 const s=setup(),attack=s.tiles[59],countdown=s.tiles[60],defense=s.tiles[58],prelocked=s.tiles[61],objective=s.tiles[57];
 Object.assign(attack,{special:'attack',specialOwner:'enemy',specialStrength:5,linkedEnemy:0});
 Object.assign(countdown,{trap:3,trapOwner:1,effectFortified:true});
 Object.assign(defense,{special:'defense',specialOwner:'enemy',specialStrength:4});
 Object.assign(prelocked,{special:'attack',specialOwner:'enemy',locked:true,lockSource:'another-power'});
 objective.towerBrazier=true;
 assert.equal(tentacles(s).changed,5);
 for(const t of [attack,countdown,defense,prelocked])assert.equal(t.locked,true);
 assert.equal(countdown.trap,3);assert.equal(countdown.effectFortified,true);assert.equal(attack.linkedEnemy,0);
 assert.equal(objective.deepTentacle,undefined);
 s.party[0].hp=0;s.ctx.pruneModularPersistent();
 assert.equal(segments(s).length,0);for(const t of [attack,countdown,defense])assert.equal(t.locked,false);
 assert.equal(prelocked.lockSource,'another-power');assert.equal(prelocked.locked,true);assert.equal(countdown.effectFortified,true);
});
test('Matching any segment stops that column, including a bound match; other columns grow and recast replaces',()=>{
 const s=setup();const root=s.tiles[59];Object.assign(root,{special:'attack',specialOwner:'enemy'});
 tentacles(s);s.ctx.tickThreeStarCountdowns();assert.equal(segments(s).length,10);
 s.ctx.matchDeepTentacles(new Set([root]),new Set([root]));
 // The existing match unlock path owns this lock until it emits its unlock event.
 assert.equal(root.deepTentacle,undefined);assert.equal(root.locked,true);root.locked=false;delete root.lockSource;
 s.ctx.tickThreeStarCountdowns();assert.equal(segments(s).length,13);assert.equal(s.hits.at(-1)[0],9);
 assert.equal(s.tiles[43].deepTentacle,undefined);
 assert.equal(tentacles(s).changed,5);assert.equal(segments(s).length,5);assert.ok(segments(s).every(t=>t.r===7));
 s.ctx.clearDeepTentacles();assert.equal(segments(s).length,0);
});
test('Tentacles stay at board coordinates on swap, remove destroyed segments, and fail closed on blocked recast',()=>{
 const s=setup();tentacles(s);const a=s.tiles[59],b=s.tiles[51];
 Object.assign(b,{special:'defense',specialOwner:'enemy'});
 s.tiles[59]=b;s.tiles[51]=a;b.r=7;a.r=6;
 s.ctx.syncDeepTentacles();assert.equal(a.deepTentacle,undefined);assert.ok(b.deepTentacle);assert.equal(b.locked,true);
 s.tiles[59]={r:7,c:3,v:0};s.ctx.syncDeepTentacles();assert.equal(s.tiles[59].deepTentacle,undefined);
 s.ctx.tickThreeStarCountdowns();assert.equal(s.tiles[51].deepTentacle,undefined);assert.equal(segments(s).length,8);
 const old=segments(s).length;
 for(const t of s.tiles.slice(56))if(!t.deepTentacle)t.towerBrazier=true;
 assert.equal(tentacles(s).changed,0);assert.equal(segments(s).length,old);
});
test('Tentacle validator rejects malformed parameters',()=>{
 for(const extra of [{count:9},{maxRows:6},{damagePerTile:0},{duration:3}])
  assert.throws(()=>card.validatePersistentComponent({...tentacleRows()[3].effects[0],...extra}),/Invalid deep tentacles/);
});

test('A tentacle-bound hostile countdown really pauses in the existing enemy tick handler',async()=>{
 const s=setup(),tile=s.tiles[59];tile.minionCountdown={owner:0,power:{name:'Test timer'},remaining:3,fresh:false};
 tentacles(s);assert.equal(tile.locked,true);
 vm.runInContext(section('async function tickMinionCountdowns()','async function enemyTurn()'),s.ctx);
 await s.ctx.tickMinionCountdowns();assert.equal(tile.minionCountdown.remaining,3);
 s.ctx.clearDeepTentacles();assert.equal(tile.locked,false);
 await s.ctx.tickMinionCountdowns();assert.equal(tile.minionCountdown.remaining,2);
});

test('Tentacles harvest energy and energy5 once on placement and growth while preserving tile, color and armor',()=>{
 const s=setup(),a=s.tiles[59],b=s.tiles[51],c=s.tiles[60];
 Object.assign(a,{v:6,special:'energy',specialOwner:'player'});
 Object.assign(b,{v:2,special:'energy5',specialOwner:'player',effectFortified:true});
 Object.assign(c,{v:1,special:'energy',specialOwner:'enemy'});
 tentacles(s);
 assert.equal(s.ctx.energy[6],1);assert.equal(s.ctx.energy[1],1);assert.equal(s.tiles[59],a);assert.equal(a.v,6);assert.equal(a.special,null);assert.ok(a.deepTentacle);
 s.ctx.tickDeepTentacles();assert.equal(s.ctx.energy[2],1);assert.equal(s.tiles[51],b);assert.equal(b.v,2);assert.equal(b.special,null);assert.equal(b.effectFortified,true);
 s.ctx.syncDeepTentacles();s.ctx.tickDeepTentacles();assert.equal(s.ctx.energy[2],1);assert.equal(s.ctx.energy[6],1);assert.ok(b.deepTentacle);
 s.ctx.clearDeepTentacles();assert.equal(b.special,null);assert.equal(b.effectFortified,true);
});
