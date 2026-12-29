const test=require('node:test');
const assert=require('node:assert/strict');
const r=require('../encounter-randomizer');
const catalog=require('../character-catalog');
const member=archetype=>({archetype,level:catalog.characterBaseLevel(archetype),powers:[0,2],powerLevels:[2,1,3]});
test('prefer missing guests and fall back to full roster',()=>{
 const all=catalog.characters.map((_,i)=>member(i));
 assert.equal(r.guest(all.filter(m=>m.archetype!==32)),32);
 assert.equal(r.guest(all,()=>0),26);
 assert.equal(r.guest(all,()=>.999),all.length-1);
});
test('temporary mastery and mixed tiers survive transport without altering ownership',()=>{
 for(const ids of [[0,1],[6,9],[0,9],[1,28],[29,30]]){
  const pair=ids.map(member),snapshot=structuredClone(pair);
  const team=r.build(26,pair),p=r.params(team);
  assert.deepEqual(team[0].powerLevels,[4,4,4]);
  assert.deepEqual(team[1].powers,[0,2]);
  assert.deepEqual(team[2].powerLevels,[2,1,3]);
  assert.deepEqual(r.build(Number(p.get('party').split(',')[0]),JSON.parse(p.get('guestRun'))),team);
  assert.deepEqual(pair,snapshot);
 }
 assert.throws(()=>r.build(26,[member(26),member(8)]));
 assert.throws(()=>r.build(26,[member(8),member(8)]));
 assert.ok(r.rating(r.build(26,[member(28),member(29)]))>r.rating(r.build(26,[member(1),member(2)])));
});
test('mixed enemy rolls match budget and vary background',()=>{
 const window={RQContentRegistry:{}};
 require('node:vm').runInNewContext(require('node:fs').readFileSync(require.resolve('../content/sandbox-characters'),'utf8'),{window});
 const record=require('../content/enemy-parties/sandbox-iron-brood.json');
 const foes=record.combatants.map(f=>({name:f.name,max:f.hp,sandboxPowers:f.powers}));
 const registry={enemyParties:new Map([[record.id,{...record,foes}]])};
 let seed=1;
 const rng=()=>((seed=seed*16807%2147483647)/2147483647);
 const scenes=new Set(),types=new Set();
 for(let i=0;i<300;i++){
  const team=r.build(26+i%20,[member(i%6),member(6+i%20)]);
  const e=r.encounter(team,registry,window.RQSandboxCharacters,rng);
  assert.equal(new Set(e.foes.map(f=>f.name)).size,3);
  for(const f of e.foes){
   assert.ok(f.max>0&&f.hp===f.max);
   types.add(f.minionPower?'minion':f.returningPower?'story':'monster');
  }
  assert.equal(e.foes.reduce((n,f)=>n+f.hp,0)+18*e.matchDamage+e.abilityCost,r.rating(team));
  scenes.add(e.background);
 }
 assert.equal(types.size,3);
 assert.equal(scenes.size,10);
});
