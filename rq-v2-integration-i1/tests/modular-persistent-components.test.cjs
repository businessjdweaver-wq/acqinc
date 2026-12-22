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
 const ctx=vm.createContext({party,enemies,tiles,side:'player',ended:false,puzzleMode:false,storeMode:false,round:1,heroOrder:[0,1,2],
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
