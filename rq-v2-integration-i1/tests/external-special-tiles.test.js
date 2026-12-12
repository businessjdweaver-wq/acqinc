'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const grimm=require('../grimm-corvin-enemies.js');
const debt=require('../patron-debt.js');
const {syncFleetFoot}=require('../monster-hunt.js');
const ordinary=require('../ordinary-tile.js');

function handlers(tiles){
 return grimm.createHandlers({tiles:()=>tiles,randomIndex:()=>0,enemyIndex:()=>0,round:()=>1,
  frontHero:()=>0,trapEligible:()=>true,paint(){},say(){},stunHero(){assert.fail('stale echo stunned a hero');}});
}

for(const [effect,v] of [['grimm-trail',0],['corvin-vanish',2],['corvin-echo',1],['corvin-traps',4]]){
 test(effect+' skips occupied tiles and rejects a stale selection',()=>{
  const candidate={v},blocked={v,enemyVeilOwner:0};
  const handler=handlers([blocked,candidate])[effect];
  assert.equal(handler.select({},{}),candidate);
  candidate.bleedOut={owner:0};
  handler.apply({},{count:2},candidate);
  assert.deepEqual(candidate,{v,bleedOut:{owner:0}});
  assert.deepEqual(blocked,{v,enemyVeilOwner:0});
  assert.equal(handler.select({},{}),null);
 });
}

test('Bleed Out intentionally locks a hostile special once and remembers its lock',()=>{
 const tile={v:2,locked:true,special:'attack',specialOwner:'player'};
 const handler=handlers([tile])['grimm-bleed'];
 assert.equal(handler.select(),tile);
 handler.apply({},{damage:3},tile);
 assert.equal(tile.bleedOut.introducedLock,false);
 handler.apply({},{damage:7},tile);
 assert.equal(tile.bleedOut.damage,3);
});

test('Patron Debt fits available space and never overlaps, even on direct attachment',()=>{
 const tiles=[{v:3,minionCountdown:{}},{v:6}];
 assert.equal(debt.attach(tiles[0],0,4),false);
 assert.equal(debt.canInvoke(tiles,4),true);
 assert.deepEqual(debt.invoke({tiles,owner:0,level:4}).tiles,[tiles[1]]);
 assert.equal(tiles[1].patronDebt.owner,0);
 assert.equal(debt.canInvoke(tiles,4),false);
 assert.equal(debt.invoke({tiles,owner:0,level:4}).ok,false);
});

test('enemy Fleet Foot replenishes only free space and preserves unrelated effects on cleanup',()=>{
 const tiles=[{v:0,bleedOut:{owner:0}},{v:2},{v:2}],order=[1,0],energy=[1];
 const actors=[{sandboxPowers:[{effect:'fleet-foot',color:0,threshold:1}]},{}];
 const sync=()=>syncFleetFoot({tiles:()=>tiles,enemies:()=>actors,enemyOrder:()=>order,enemyEnergy:()=>energy,
  targetable:()=>true,ended:()=>false,eligibleTile:t=>ordinary(t),randomIndex:()=>0,
  linkTile:(t,i)=>{t.linkedEnemy=i;},paint(){}});
 sync();
 assert.equal(tiles[0].special,undefined);
 assert.equal(tiles[1].monsterFleetFootOwner,0);
 tiles[1].bleedOut={owner:0};
 tiles[2].specialOwner='player';
 energy[0]=0;
 sync();
 assert.deepEqual(tiles[1].bleedOut,{owner:0});
 assert.equal(tiles[2].special,'attack');
 delete tiles[0].bleedOut;
 energy[0]=1;
 sync();
 assert.equal(tiles[0].monsterFleetFootOwner,0);
 assert.equal(tiles[1].special,null);
});
