const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const C=require('../character-catalog'),S=require('../content/three-star-roster'),R=require('../encounter-randomizer');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const html=read('combat49.html'),roster=read('cloud-collection.html');
const bran={archetype:4,level:93,powers:[0,1,2],powerLevels:[4,4,4]};
const section=(start,end)=>{const a=html.indexOf(start),b=html.indexOf(end,a);assert.ok(a>=0&&b>a);return html.slice(a,b);};
const display=values=>values.map(n=>n.toFixed(1));
test('Bran level 93 roster uses the same base damage units as the AP combat preview',()=>{
 const hero=C.characters[bran.archetype];
 const expected=['0.6','4.2','4.2','0.6','0.6','0.0','4.2'];
 assert.deepEqual(display(C.characterTileDamage(hero,bran)),expected);
 assert.match(roster,/const scores=RQCharacterCatalog.characterTileDamage\(hero,\{\.\.\.m,level\}\)/);
 assert.match(roster,/const before=RQCharacterCatalog.characterTileDamage\(hero,\{\.\.\.m,level\}\),after=RQCharacterCatalog.characterTileDamage\(hero,future\)/);
 assert.match(html,/RQCharacterCatalog.tileDamageFromStrength\(transformedStrength\(p,heroStrength\[i\]\?\.\[c\]\|\|0\)\)\.toFixed\(1\)/);
 const party=[{...hero,level:bran.level}],heroStrength=[];
 const ctx=vm.createContext({party,heroStrength,window:{RQCharacterCatalog:C},RQCharacterCatalog:C,RQThreeStar:S});
 vm.runInContext(section('function recalculateHeroStrength(members){','refreshSandboxDamageStrengths();'),ctx);
 ctx.recalculateHeroStrength([bran]);
 assert.deepEqual(display(Array.from(heroStrength[0],C.tileDamageFromStrength)),expected);
 assert.match(html,/recalculateHeroStrength\(chosen\)/);
});
test('character level and learned mastery remain monotone and use unrounded damage at all ranks',()=>{
 for(const id of [4,9,26]){
  const hero=C.characters[id],level=C.characterBaseLevel(id),m={archetype:id,level,powers:[0,1,2],powerLevels:[1,1,1]};
  const first=C.characterTileDamage(hero,m),max=C.characterTileDamage(hero,{...m,level:C.characterLevelCap(id),powerLevels:[4,4,4]});
  assert.ok(max[hero.powers[0][1]]>first[hero.powers[0][1]]);
  assert.ok(max.every((n,i)=>n>=first[i]));
  assert.equal(max[5],0);
  assert.equal(first[hero.powers[0][1]],C.characterCombatStrengths(hero,m)[hero.powers[0][1]]/5);
 }
});
test('actual AP match damage preserves gray strongest hero, cascade, line clear, and trail bonuses',()=>{
 const hero=C.characters[bran.archetype],strengths=C.characterCombatStrengths(hero,bran);
 const run=(matched,depth=1,info={},lines=0,trailScale=1,multiplier=1)=>{
  const ctx=vm.createContext({matched,depth,info,lineClears:new Set(Array.from({length:lines},(_,i)=>i)),
   who:'player',puzzleMode:false,party:[hero],heroStrength:[strengths],energy:[0],labels:C.tileColorNames,
   preferred:()=>0,targetable:()=>true,heroStunned:()=>false,transformedStrength:(_,n)=>n*multiplier,
   heroCountdown:()=>null,RQGrimmHester:{matchMultiplier:()=>trailScale},RQCharacterCatalog:C,say:()=>{}});
  return vm.runInContext(section('let damage=matched.length*2','}else{if(who===\'enemy\'&&guestRun)')+'} damage;',ctx);
 };
 const tile=v=>({v});
 const natural=C.characterTileDamage(hero,bran)[1];
 assert.equal(run([tile(1),tile(1),tile(1)]),Math.round(3*natural));
 assert.equal(run([tile(5),tile(5),tile(5)]),Math.round(3*natural));
 assert.equal(run([tile(1),tile(1),tile(1),tile(1)],2,{four:true},2,1.4,1.25),Math.round(((4*natural*1.25+5)*1.5+4)*1.4));
});
test('random encounter rating budgets six three-tile matches in actual damage units',()=>{
 const team=R.build(26,[bran,{archetype:9,level:151,powers:[0,1,2],powerLevels:[4,3,2]}]);
 const strengths=team.map(m=>C.characterCombatStrengths(C.characters[m.archetype],m));
 const average=[0,1,2,3,4,6].reduce((sum,i)=>sum+Math.max(...strengths.map(s=>s[i]))/5,0)/6;
 const other=team.reduce((sum,m)=>sum+m.max+m.powers.reduce((a,j)=>a+8*m.powerLevels[j],0),0);
 assert.equal(R.rating(team),18*Math.round(average)+other);
});
test('all six one-star heroes earn exactly 60% HP and damage growth at the level cap',()=>{
 for(let archetype=0;archetype<6;archetype++){
  const hero=C.characters[archetype],natural=hero.powers[0][1],other=[0,1,2,3,4,6].find(c=>!hero.powers.some(p=>p[1]===c));
  const member={archetype,level:1,powers:[0,1,2],powerLevels:[4,4,4]};
  assert.equal(C.characterMaxHp(hero,archetype,1),hero.max);
  assert.equal(C.characterMaxHp(hero,archetype,100),Math.round(hero.max*1.6));
  assert.equal(C.characterMaxHp(hero,archetype,999),C.characterMaxHp(hero,archetype,100));
  assert.equal(C.characterMaxHp(hero,archetype,-1),hero.max);
  const initial=C.characterTileDamage(hero,member),end=C.characterTileDamage(hero,{...member,level:100});
  assert.ok(Math.abs(initial[natural]-2.7)<1e-9);
  assert.ok(Math.abs(end[natural]-4.32)<1e-9);
  assert.ok(Math.abs(end[other]-0.64)<1e-9);
  assert.equal(C.characterDamageMultiplier(archetype,100),1.6);
  assert.equal(C.characterDamageMultiplier(archetype,101),1.6);
  assert.equal(C.characterDamageMultiplier(archetype,1),1);
  for(let level=2;level<=100;level++){
   assert.ok(C.characterMaxHp(hero,archetype,level)>=C.characterMaxHp(hero,archetype,level-1));
   assert.ok(C.characterDamageMultiplier(archetype,level)>C.characterDamageMultiplier(archetype,level-1));
  }
 }
 const lark=C.characters[2],m={archetype:2,level:100,powers:[0,1,2],powerLevels:[4,4,4]};
 assert.equal(C.characterMaxHp(lark,2,100),147);
 assert.equal(Math.round(3*C.characterTileDamage(lark,m)[0]),13);
 assert.equal(Math.round(4*C.characterTileDamage(lark,m)[0]+5),22);
 assert.equal(Math.round(5*C.characterTileDamage(lark,m)[0]+8),30);
});
test('two- and three-star health, damage scaling and mastery retain their prior formulas',()=>{
 for(let archetype=6;archetype<C.characters.length;archetype++){
  const hero=C.characters[archetype],base=C.characterBaseLevel(archetype),max=C.characterLevelCap(archetype),color=hero.powers[0][1];
  for(const level of [base,base+1,base+50,max]){
   const progress=Math.min(base===200?100:99,level-base);
   assert.equal(C.characterMaxHp(hero,archetype,level),Math.round(hero.max*(1+progress*0.0025)));
   assert.equal(C.characterDamageMultiplier(archetype,level),base===200?S.scale(base+progress):1+progress*0.005);
   for(let mastery=1;mastery<=4;mastery++){
    const expected=base===200?S.output(15,base+progress,mastery)/5:15*[1,1.08,1.18,1.35][mastery-1]*(1+progress*0.005)/5;
    assert.equal(C.characterTileDamage(hero,{archetype,level,powers:[0],powerLevels:[mastery]})[color],expected);
   }
  }
 }
 const merrix=C.characters.findIndex(h=>h.name.startsWith('Merrix'));
 assert.equal(C.characterMaxHp(C.characters[merrix],merrix,101),186);
});
test('release uses updated canonical manifest and existing visible markers',()=>{
 assert.match(read('release.js'),/const version = 'I1\.\d+\.\d+'/);
 for(const name of ['combat49.html','cloud-collection.html','index.html','two-star-sandbox.html']){
  assert.match(read(name),/data-rq-build/);
  assert.match(read(name),/release\.js\?request=/);
  assert.match(read(name),/RQRelease\.loadScripts/);
 }
});
