'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const html=require('node:fs').readFileSync(__dirname+'/combat49.html','utf8');
function section(start,end){
 const i=html.indexOf(start),j=html.indexOf(end,i+1);
 assert.ok(i>=0&&j>i,start);
 return html.slice(i,j);
}
function setup(size,lv=4){
 const frames=[],flights=[],painted=[];
 const tiles=Array.from({length:size},(_,c)=>({el:{isConnected:true},r:0,c}));
 const ctx=vm.createContext({
  tiles,party:[{hp:40,name:'Tor',powers:[[,,,, 'rage-engine']]}],enemies:[{}],
  speed:.5,level:()=>lv,rnd:()=>0,isEquipped:()=>true,ordinaryNewHeroTile:t=>!t.special,
  ragePendingDamage:new Map(),rageDamageBank:new Map(),say(){},isAshenFire:()=>false,
  tilePowerAnimationAt:new WeakMap(),requestAnimationFrame:cb=>frames.push(cb),
  window:{RQPowerFeedback:{flight:(...args)=>flights.push(args)}},
  combatSpriteTarget:(side,index)=>side+index,
  paint(t){painted.push(t);assert.ok(ctx.tilePowerAnimationAt.has(t))},
  assignEnemyTileLink(t,i){t.linkedEnemy=i;ctx.paint(t)}
 });
 vm.runInContext(section('function cueAttackTile','function syncFleetFootPassive')+
  section('function settleRageEngines','function mycelialEligible')+
  section('function releaseSporeBlooms','async function resolve(who,'),ctx);
 return {ctx,painted,flights,flush(){frames.splice(0).forEach(cb=>cb())}};
}
test('Rage Engine batches only placed tiles and preserves the three-burst cap and bank',()=>{
 for(const size of [0,1,2,5,8]){
  const {ctx,painted,flights,flush}=setup(size);
  ctx.ragePendingDamage.set(0,105);
  ctx.settleRageEngines();
  assert.equal(ctx.rageDamageBank.get(0),30);
  assert.equal(ctx.ragePendingDamage.size,0);
  assert.equal(painted.length,Math.min(size,6));
  assert.equal(flights.length,0);
  flush();
  assert.deepEqual(flights.map(args=>args.slice(0,5)),painted.map((t,i)=>['hero0',t.el,'ember',i,.5]));
  assert.ok(painted.every(t=>t.specialStrength===3&&t.specialOwner==='player'));
 }
});
test('unspent rage carries over, and moved or captured targets suppress stale effects',()=>{
 const {ctx,flights,flush}=setup(4,1);
 ctx.ragePendingDamage.set(0,39);ctx.settleRageEngines();flush();
 assert.equal(flights.length,0);
 ctx.ragePendingDamage.set(0,41);ctx.settleRageEngines();
 ctx.tiles[0].c=5;flush();
 assert.equal(flights.length,1);
 assert.equal(ctx.tiles[1].specialStrength,2);
 assert.ok(flights[0][5]());
 ctx.tiles[1].specialOwner='enemy';
 assert.ok(!flights[0][5]());
});
test('each bloom launches from its own origin and preserves enemy links and matched tiles',()=>{
 const {ctx,flights,flush}=setup(5);
 const a={x:0,y:20},b={x:45,y:60};
 ctx.releaseSporeBlooms([{origin:a,bloom:{level:1}},{origin:b,bloom:{level:4,team:'enemy',owner:ctx.enemies[0]}}],[ctx.tiles[0]]);
 flush();
 assert.equal(ctx.tiles[0].special,undefined);
 assert.deepEqual(flights.map(([from,,kind,i])=>[from,kind,i]),[[a,'spore',0],[b,'enemySpore',0],[b,'enemySpore',1]]);
 assert.equal(ctx.tiles[1].specialOwner,'player');
 assert.equal(ctx.tiles[2].linkedEnemy,0);
 assert.equal(ctx.tiles[3].specialStrength,3);
});
test('enemy rage links each successful attack to its caster',()=>{
 const {ctx,flights,flush}=setup(2);
 Object.assign(ctx,{stunnedEnemy:null,sporeStunned:new Set(),merrixPlantLastTurn:new Set(),merrixPlantTurns:new Map(),
  monsterTileEligible:t=>!t.special,randomEligibleMonsterTile:eligible=>ctx.tiles.find(eligible)});
 Object.assign(ctx.enemies[0],{hp:10,sandboxPowers:[{effect:'rage-engine',threshold:10,amount:5}],ragePending:31});
 const begin=html.indexOf("await ledger.advance('hero',()=>ended);");
 const block=html.slice(begin).split('\n').slice(1).join('\n');
 vm.runInContext(block.slice(0,block.indexOf(' for(const tile of [...tiles])')),ctx);
 flush();
 assert.equal(ctx.enemies[0].rageBank,1);
 assert.deepEqual(flights.map(([from,,kind,i])=>[from,kind,i]),[['enemy0','enemyEmber',0],['enemy0','enemyEmber',1]]);
 assert.ok(ctx.tiles.every(t=>t.linkedEnemy===0&&t.specialStrength===5));
});
