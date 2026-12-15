'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'../combat49.html'),'utf8');
const extract=(name)=>{const start=source.indexOf('function '+name+'(');assert.ok(start>=0,name);const end=source.indexOf('\nfunction ',start+1);return source.slice(start,end);};
const code=['absolutionFortified','absolutionEligible','absolutionTargets','commitTwilightAbsolution'].map(extract).join('\n');
function run(tiles,center,lv=4,available=10){
 const logs=[],floats=[],painted=[];let spent=0;
 const ctx={tiles,level:()=>lv,cost:()=>5,party:[{powers:[['Twilight Absolution',3]]}],energy:[0,0,0,available],ashenMode:true,smokeTileRules:true,isAshenFire:t=>!!t.ashenMobileFire,clearAshenFire:t=>delete t.ashenMobileFire,clearMinionCountdown:t=>delete t.minionCountdown,commitHeroEnergy:()=>{spent++;return true},paint:t=>painted.push(t),float:(_,value)=>floats.push(value),say:s=>logs.push(s),render(){}};
 vm.createContext(ctx);vm.runInContext(code,ctx);
 const ok=ctx.commitTwilightAbsolution(center,{power:{i:0,j:0}});
 return {ok,logs,floats,painted,spent};
}
test('L4 purifies adjacent fire and fortified defense independently',()=>{
 const fire={r:6,c:6,ashenMobileFire:true},defense={r:5,c:6,special:'defense',specialOwner:'enemy',specialStrength:5,effectFortified:true,fortifyLayers:2,locked:true},diagonal={r:5,c:5,special:'defense',specialOwner:'enemy',specialStrength:3};
 const result=run([fire,defense,diagonal],fire);
 assert.equal(result.ok,true);assert.equal(result.spent,1);assert.equal(fire.ashenMobileFire,undefined);assert.equal(defense.specialStrength,3);assert.equal(defense.special,'defense');assert.equal(defense.effectFortified,false);assert.equal(defense.fortifyLayers,undefined);assert.equal(defense.locked,false);assert.equal(diagonal.specialStrength,3);assert.deepEqual(result.floats,['−2 strength']);assert.ok(result.logs.some(s=>s.includes('R6 C7')&&s.includes('5 → 3')&&s.includes('fortification removed')));assert.match(result.logs.at(-1),/3 condition\(s\) removed, 1 enemy special\(s\) weakened/);
});
test('L4 removes a directly selected depleted defense and preserves allied special',()=>{
 const defense={r:0,c:0,special:'defense',specialOwner:'enemy',specialStrength:1,linkedEnemy:1,independent:true,watcherReady:true},ally={r:0,c:1,special:'attack',specialOwner:'player',specialStrength:4};
 const result=run([defense,ally],defense);
 assert.equal(defense.special,null);assert.equal(defense.specialStrength,0);assert.equal(defense.specialOwner,null);assert.equal(defense.linkedEnemy,null);assert.equal(defense.watcherReady,undefined);assert.equal(ally.specialStrength,4);assert.deepEqual(result.floats,['−1 strength']);assert.match(result.logs.at(-1),/1 condition\(s\) removed, 0 enemy special\(s\) weakened/);
});
test('L2 removes layered fire conditions without reducing special strength',()=>{
 const fire={r:2,c:2,ashenMobileFire:true,effectFortified:true,locked:true,special:'defense',specialOwner:'enemy',specialStrength:5};
 const result=run([fire],fire,2);
 assert.equal(fire.ashenMobileFire,undefined);assert.equal(fire.effectFortified,false);assert.equal(fire.locked,false);assert.equal(fire.specialStrength,5);assert.equal(result.floats.length,0);
});
test('invalid or unaffordable targets do not spend energy; patron debt stays fortified',()=>{
 const debt={r:1,c:1,patronDebt:{fortified:true},effectFortified:true},def={r:4,c:4,special:'defense',specialOwner:'enemy',specialStrength:3};
 assert.equal(run([debt],debt).spent,0);assert.equal(debt.effectFortified,true);
 assert.equal(run([def],def,4,0).spent,0);assert.equal(def.specialStrength,3);
});
