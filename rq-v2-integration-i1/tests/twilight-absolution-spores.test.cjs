'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const source=fs.readFileSync(require.resolve('../combat49.html'),'utf8');
const code=source.slice(source.indexOf('function absolutionFortified('),source.indexOf('function juggernautChargeEligible('));
const tile=(r,c,fields={})=>({r,c,v:0,...fields});
function context(tiles,lv=4){
 const logs=[],painted=[],power=['Twilight Absolution',3,5];
 const c={tiles,ashenMode:false,smokeTileRules:false,party:[{powers:[power]}],energy:[0,0,0,10],level:()=>lv,cost:()=>5,commitHeroEnergy:(p,n)=>{c.energy[p[1]]-=n;return true;},say:s=>logs.push(s),paint:t=>painted.push(t),render:()=>{},float:()=>{},monsterStatusLedger:{prune(){c.pruned++;}},pruned:0,logs,painted};
 vm.createContext(c);vm.runInContext(code,c);return c;
}
const pending={power:{i:0,j:0}};
test('hostile bloom, slumber, and fungal anchor are eligible at every mastery; allied versions are protected',()=>{
 const c=context([]);
 for(const lv of [1,2,3,4]){
  for(const key of ['sporeSlumber','sporeBloom']){
   assert.equal(c.absolutionEligible(tile(0,0,{[key]:{team:'enemy'}}),lv),true);
   assert.equal(c.absolutionEligible(tile(0,0,{[key]:{owner:0}}),lv),false);
   assert.equal(!!c.absolutionEligible(tile(0,0,{[key]:{team:'enemy'}}),lv,false),false,'enemy AI eligibility unchanged');
  }
  assert.equal(c.absolutionEligible(tile(0,0,{enemyMycelium:{}}),lv),true);
  assert.equal(!!c.absolutionEligible(tile(0,0,{enemyMycelium:{flumphs:true}}),lv),false);
  assert.equal(c.absolutionEligible(tile(0,0,{mycelialNetwork:0}),lv),false);
 }
});
test('purification strips hostile fungal overlays without destroying underlying tile or triggering spore',()=>{
 const bloom=tile(3,3,{v:2,sporeBloom:{team:'enemy',level:1}});
 const slumber=tile(3,4,{v:4,sporeSlumber:{team:'enemy',remaining:1}});
 const network={owner:{hp:100}},anchor=tile(4,3,{enemyMycelium:network}),remote=tile(6,6,{enemyMycelium:network});
 const allied=tile(3,2,{sporeBloom:{owner:0},effectFortified:true}),alliedSpecial=tile(2,3,{special:'defense',specialOwner:'player',effectFortified:true});
 const c=context([bloom,slumber,anchor,remote,allied,alliedSpecial]);
 assert.equal(c.commitTwilightAbsolution(bloom,pending),true);
 assert.equal(c.energy[3],5);
 assert.equal(bloom.v,2);assert.equal(slumber.v,4);
 assert.equal(bloom.sporeBloom,undefined);assert.equal(slumber.sporeSlumber,undefined);assert.equal(anchor.enemyMycelium,undefined);assert.equal(remote.enemyMycelium,network);
 assert.equal(c.pruned,1);assert.ok(allied.sporeBloom);assert.equal(allied.effectFortified,true);assert.equal(alliedSpecial.effectFortified,true);
 assert.ok(c.logs.some(s=>s.includes('3 condition(s) removed')));
});
test('invalid target does not spend energy; lower mastery preserves original target footprint',()=>{
 const center=tile(3,3,{sporeBloom:{team:'enemy'}}),adj=tile(3,4,{sporeSlumber:{team:'enemy'}}),ally=tile(3,2,{sporeBloom:{owner:0}});
 const c=context([center,adj,ally],1);
 assert.equal(c.commitTwilightAbsolution(ally,pending),false);assert.equal(c.energy[3],10);
 assert.equal(c.commitTwilightAbsolution(center,pending),true);assert.equal(c.energy[3],5);
 assert.equal(center.sporeBloom,undefined);assert.ok(adj.sporeSlumber);assert.ok(ally.sporeBloom);
});
