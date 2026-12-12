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
 test('Bleed Out rank '+(index+1)+' creates one enemy Attack then targets normally',async()=>{
  const protectedTiles=[{v:0,locked:true},{v:1,mycelialNetwork:0},{v:2,special:'defense',specialOwner:'player'},{v:3,hiddenTrap:{owner:'player'}}];
  const before=structuredClone(protectedTiles);
  const first={v:0},last={v:6,linkedEnemy:0};
  const ctx=battle([first,...protectedTiles,last],index+1);
  const price=[7,7,7,6][index];
  assert.match(catalog.grimmHesterPowerDetail(power,index+1),new RegExp('strength '+strength+'\\b'));
  assert.equal(await ctx.castNewHeroPower(0,0),true);
  assert.deepEqual(protectedTiles,before);
  assert.deepEqual(first,{v:0});
  assert.deepEqual(last,{v:6,linkedEnemy:null,independent:true,special:'attack',specialOwner:'enemy',specialStrength:strength});
  assert.equal(ctx.pendingCardPattern,null);
  assert.equal(ctx.energy[4],20-price);
  await ctx.castNewHeroPower(0,0);
  assert.equal(ctx.pendingCardPattern.config.effect,'grimm-bleed');
  assert.equal(ctx.energy[4],20-price);
  await ctx.castNewHeroPower(0,0,last);
  assert.equal(last.locked,true);
  assert.equal(last.bleedOut.damage,[4,6,8,10][index]);
  assert.equal(last.bleedOut.conversions,[1,1,2,2][index]);
  assert.equal(ctx.energy[4],20-2*price);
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
 const blocked=battle([{v:2}]);
 blocked.monsterCountersPower=()=>true;
 await blocked.castNewHeroPower(0,0);
 assert.equal(blocked.energy[4],13);
 assert.equal(blocked.tiles[0].special,undefined);
});
