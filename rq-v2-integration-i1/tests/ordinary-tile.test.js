'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const ordinary=require('../ordinary-tile.js');
const html=fs.readFileSync(require.resolve('../combat49.html'),'utf8');

// Exercise the actual inline combat functions without booting a DOM.
function combat(tiles){
 const ctx=vm.createContext({
  tiles,RQOrdinaryTile:ordinary,ORDINARY_COLOR_COUNT:7,alchemistBurns:new Map(),
  smokeTileRules:true,rnd:()=>0,paint(){},say(){},banner(){},window:{},cueAttackTile(){},
  specialNames:{attack:'Attack'},rearHero:()=>0,ended:false,isEquipped:()=>true,
  targetable:()=>true,level:()=>1,energy:[10],
  party:[{powers:[['Fleet Foot',0,null,null,'kestrel-fleet',{threshold:[1],strength:[2]}]]}]
 });
 for(const name of ['ordinaryNewHeroTile','fleetFootTileEligible','clearFleetFootTiles',
  'syncFleetFootPassive','placeFleetFootTiles','spawnSpecial','mycelialEligible','sporeTargetEligible',
  'echoEligible','monsterTileEligible','tileEffect','isAshenFire','shieldPlacementEligible']){
  const start=html.indexOf('function '+name+'(');
  assert.ok(start>=0,name);
  const end=html.slice(start).search(/\n(?=\S)/);
  const source=html.slice(start,start+end);
  vm.runInContext(source+(html[start+end+1]!=='}'?'':'\n}'),ctx);
 }
 return ctx;
}
test('ordinary palette, active markers and zero-index ownership on both sides',()=>{
 const ctx=combat([]);
 for(let v=0;v<7;v++)assert.ok(ordinary({v}));
 for(const v of [-1,7,null,undefined,1.5])assert.ok(!ordinary({v}));
 for(const name of [...ordinary.markers,...ordinary.owners]){
  const tile={v:0,[name]:ordinary.owners.includes(name)?0:true};
  for(const check of [ctx.ordinaryNewHeroTile,ctx.echoEligible,ctx.fleetFootTileEligible,
   t=>ctx.monsterTileEligible(t,'ordinary'),t=>ctx.tileEffect(t,{type:'create',special:'attack'})]){
   assert.equal(check(tile),false,name);
  }
  assert.equal(tile.special,name==='special'?true:undefined);
 }
});
test('passive skips unlocked Bleed Out until expiry and preserves replacements',()=>{
 const t={v:0,locked:false,bleedOut:{owner:0}},other={v:2};
 const ctx=combat([t,other]);
 ctx.syncFleetFootPassive();
 assert.equal(t.special,undefined);
 assert.equal(other.fleetFootOwner,0);
 delete t.bleedOut;
 ctx.syncFleetFootPassive();
 assert.equal(t.special,'attack');
 Object.assign(other,{special:'defense',specialOwner:'enemy',wovenLife:{owner:0}});
 ctx.clearFleetFootTiles();
 assert.equal(t.special,null);
 assert.equal(other.special,'defense');
 assert.equal(other.wovenLife.owner,0);
});
test('full and partial boards, manual creation, narrow smoke and shield exceptions',()=>{
 const tiles=Array.from({length:64},()=>({v:1,mycelialNetwork:0}));
 const ctx=combat(tiles);
 assert.equal(ctx.spawnSpecial('attack','enemy',5),0);
 tiles.splice(0,2,{v:2},{v:4});
 assert.equal(ctx.spawnSpecial('attack','enemy',5),2);
 assert.ok(ctx.tileEffect({v:0},{type:'create',special:'attack'}));
 assert.ok(ctx.mycelialEligible({v:1,smoke:true}));
 assert.ok(!ctx.mycelialEligible({v:1,smoke:true,corvinVeilOwner:0}));
 assert.ok(ctx.shieldPlacementEligible({v:1,special:'attack'},2));
 assert.ok(!ctx.shieldPlacementEligible({v:1,special:'attack',bleedOut:{}},2));
});
