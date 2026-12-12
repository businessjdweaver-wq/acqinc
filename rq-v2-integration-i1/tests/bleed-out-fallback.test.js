'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const catalog=require('../character-catalog.js');
const RQGrimmHester=require('../grimm-hester.js');
const RQOrdinaryTile=require('../ordinary-tile.js');
const html=require('node:fs').readFileSync(require.resolve('../combat49.html'),'utf8');
const power=catalog.characters.flatMap(h=>h.powers).find(p=>p[4]==='grimm-bleed');

function battle(tiles,rank=1){
 const ctx=vm.createContext({
  tiles,party:[{name:'Grimm',powers:[power]}],side:'player',busy:false,ended:false,
  energy:Array(7).fill(20),pendingCardPattern:null,puzzleMode:false,
  RQGrimmHester,eligibleBleedOut:RQGrimmHester.eligibleBleedOut,RQOrdinaryTile,
  ORDINARY_COLOR_COUNT:7,alchemistBurns:new Map(),rnd:size=>size-1,
  level:()=>rank,cost:()=>power[5].costs[rank-1],targetable:()=>true,isEquipped:()=>true,
  chooseCardPatternCenter(config){ctx.pendingCardPattern={config};return true;},
  $:()=>({classList:{add(){}}}),monsterCountersPower:()=>false,
  paint(){},banner(){},say(){},render(){},animateTargetedPowerTiles(){}
 });
 for(const name of ['ordinaryNewHeroTile','grimmPowerUnavailable','cleanNewHeroTiles',
  'assignEnemyTileLink','commitHeroEnergy','castNewHeroPower']){
  const source=html.match(new RegExp('^(?:async )?function '+name+'\\([^\\n]*?(?:\\}$|[\\s\\S]*?^\\}$)','m'));
  assert.ok(source,name);
  vm.runInContext(source[0],ctx);
 }
 return ctx;
}

for(const [index,strength] of [5,4,2,1].entries()){
 test('Bleed Out rank '+(index+1)+' creates and locks one enemy Attack for one payment',async()=>{
  const protectedTiles=[{v:0,locked:true},{v:1,mycelialNetwork:0},{v:2,special:'defense',specialOwner:'player'},{v:3,hiddenTrap:{owner:'player'}}];
  const before=structuredClone(protectedTiles);
  const first={v:0},last={v:6,linkedEnemy:0};
  const ctx=battle([first,...protectedTiles,last],index+1);
  const price=[7,7,7,6][index];
  assert.match(catalog.grimmHesterPowerDetail(power,index+1),new RegExp('strength '+strength+'\\b'));
  assert.equal(await ctx.castNewHeroPower(0,0),true);
  assert.deepEqual(protectedTiles,before);
  assert.deepEqual(first,{v:0});
  assert.deepEqual(structuredClone(last),{v:6,linkedEnemy:null,independent:true,special:'attack',specialOwner:'enemy',specialStrength:strength,
   locked:true,bleedOut:{owner:0,damage:[4,6,8,10][index],conversions:[1,1,2,2][index],introducedLock:true}});
  assert.equal(ctx.pendingCardPattern,null);
  assert.equal(ctx.energy[4],20-price);
  assert.equal(await ctx.castNewHeroPower(0,0),false);
  assert.equal(ctx.energy[4],20-price);
 });
}
test('no spend on protected board, active effect or puzzle',async()=>{
 for(const ctx of [battle([{v:1,fortifyLayers:1}]),battle([{v:2},{v:1,locked:true,trap:2,trapOwner:0,bleedOut:{owner:0}}]),Object.assign(battle([{v:0}]),{puzzleMode:true})]){
  assert.ok(ctx.grimmPowerUnavailable(0,'grimm-bleed'));
  assert.equal(await ctx.castNewHeroPower(0,0),false);
  assert.equal(ctx.energy[4],20);
  assert.ok(!ctx.tiles.some(t=>t.special));
 }
});
test('enemy countdown takes priority and counterspell consumes the cast',async()=>{
 const ctx=battle([{v:0},{v:1,minionCountdown:{owner:0}}]);
 await ctx.castNewHeroPower(0,0);
 assert.ok(ctx.pendingCardPattern);
 assert.equal(ctx.energy[4],20);
 await ctx.castNewHeroPower(0,0,ctx.tiles[1]);
 assert.equal(ctx.tiles[1].locked,true);
 assert.equal(ctx.tiles[1].bleedOut.owner,0);
 assert.equal(ctx.tiles[0].special,undefined);
 assert.equal(ctx.energy[4],13);
 const blocked=battle([{v:2}]);
 blocked.monsterCountersPower=()=>true;
 await blocked.castNewHeroPower(0,0);
 assert.equal(blocked.energy[4],13);
 assert.equal(blocked.tiles[0].special,undefined);
});

test('fallback ticks against the front enemy and spreads red only to ordinary neighbors',async()=>{
 const tile={r:1,c:1,v:1},left={r:1,c:0,v:3},right={r:1,c:2,v:4},above={r:0,c:1,v:5,locked:true};
 const ctx=battle([left,right,above,tile],4);
 const hits=[];
 Object.assign(ctx,{frontEnemy:()=>1,enemies:[{},{}],damageEnemy:(amount,id)=>hits.push([amount,id]),animatePowerTile(){},resolve(){}});
 vm.runInContext(html.slice(html.indexOf('async function tickBleedOut()'),html.indexOf('async function castNewHeroPower(')),ctx);
 await ctx.castNewHeroPower(0,0);
 await ctx.tickBleedOut();
 await ctx.tickBleedOut();
 assert.deepEqual(hits,[[10,1],[10,1]]);
 assert.deepEqual([left.v,right.v,above.v],[0,0,5]);
 assert.equal(ctx.energy[4],14);
});
