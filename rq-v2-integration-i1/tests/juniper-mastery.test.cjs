'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const source=fs.readFileSync(require.resolve('../combat49.html'),'utf8');
const cards=require('../card-mechanics.js'),modular=require('../modular-cast.js');
const published=require('../content/three-star-redesign-drafts.json');
const juniper=published.find(r=>r.id==='sandbox-redesign-juniper');
const [road,ambush,stones]=juniper.powers.map(p=>p.levels[3]);
const slice=(a,b)=>source.slice(source.indexOf(a),source.indexOf(b));
test('Juniper L4 powers validate and are available through published guest templates',()=>{
 for(const r of published)modular.validateCharacter(r);
 const catalog=require('../character-catalog.js'),randomizer=require('../encounter-randomizer.js');
 const p=randomizer.publishedTemplates(published)[catalog.characters.findIndex(h=>h.spriteKey==='juniper')].powers;
 assert.deepEqual(p.map(x=>x[5].modularLevels[3]),[road,ambush,stones]);
 assert.equal(road.cost,5);assert.equal(road.effects[0].maxDistance,7);assert.equal(road.effects[0].swaps,2);
 assert.equal(ambush.cost,5);assert.deepEqual(ambush.effects[0].ambush,{damage:30,stunRounds:1,energyColor:'green',energy:1});
 assert.equal(stones.cost,6);assert.equal(stones.effects[0].pattern.offsets.length,9);
 assert.deepEqual(stones.effects[0].pattern.offsets,[-1,0,1].flatMap(y=>[-1,0,1].map(x=>({x,y}))));
 assert.throws(()=>cards.validateStatusComponent({...road.effects[0],hop:true}));
 assert.throws(()=>cards.validateStatusComponent({...ambush.effects[0],target:'self'}));
});
function context(count){
 const log=[],events=[],party=[{hp:100}],enemies=Array.from({length:count},(_,id)=>({name:'Enemy '+id,hp:100})),order=enemies.map((_,i)=>i).reverse();
 const c={CARD_MECHANICS:cards,party,enemies,enemyOrder:order,heroOrder:[0],tiles:[],ended:false,puzzleMode:false,side:'player',druidStuns:new Map(),targetable:a=>a?.hp>0,heroStunned:()=>false,enemySwapOrder:(a,b)=>a!==b,heroCountdown:()=>null,labels:['red','yellow','blue','purple','green','ivory'],energy:[0,0,0,0,0,0],say:x=>log.push(x),render:()=>{},captureModularFormation:()=>new Map(),animateModularFormation:async()=>events.push('animate'),swapEnemyRanks:(a,b)=>{const i=order.indexOf(a),j=order.indexOf(b);[order[i],order[j]]=[order[j],order[i]];events.push('move');return true;},damageEnemy:async(n,i)=>{events.push('damage');enemies[i].hp-=n;},applyEnemyStun:(i,n)=>{events.push('stun');c.druidStuns.set(i,n);return true;},charge:(i,n)=>{c.energy[i]+=n;events.push('energy');},log,events};
 vm.createContext(c);vm.runInContext(slice('function planModularStatus(','function placeCardTrap('),c);return c;
}
test('Crossroads Ambush pulls and damages the same enemy and then stuns it',async()=>{
 const c=context(3);await c.applyModularStatus(ambush.effects[0],0,{selectedEnemy:2});
 assert.equal(c.enemyOrder.at(-1),2);assert.equal(c.enemies[2].hp,70);assert.equal(c.enemies[0].hp,100);assert.equal(c.druidStuns.get(2),1);assert.equal(c.energy[4],1);
 assert.deepEqual(c.events,['move','animate','energy','damage','stun']);
});
test('Crossroads Ambush retains damage and stun when front, last alive, or formation locked',async()=>{
 for(const [count,id,locked] of [[3,0,false],[1,0,false],[3,2,true]]){
  const c=context(count);if(locked)c.enemySwapOrder=()=>false;
  await c.applyModularStatus(ambush.effects[0],0,{selectedEnemy:id});
  assert.equal(c.enemies[id].hp,70);assert.equal(c.druidStuns.get(id),1);assert.equal(c.energy[4],1);assert.ok(!c.events.includes('move'));
 }
});
test('Hidden Road resolves each swap in sequence, and optional cancellation spends nothing extra',async()=>{
 for(const answer of ['swap','finish',null]){
  const c=context(1),a={r:0,c:0},b={r:7,c:7},nextA={r:1,c:1},nextB={r:7,c:6};c.tiles=[a,b];c.modularSwapPairEligible=(x,y)=>x!==y&&c.tiles.includes(x)&&c.tiles.includes(y);
  c.swap=async(x,y)=>c.events.push('swap');c.resolve=async()=>{c.events.push('resolve');c.tiles=[nextA,nextB];};c.swapAttackColor=()=>0;
  c.malvekChoice=async()=>{c.events.push('choice');return answer;};let selected=[nextA,nextB];c.chooseThreeStarTile=async()=>selected.shift();
  await c.applyModularStatus(road.effects[0],0,{tiles:[a,b]});
  assert.deepEqual(c.events,answer==='swap'?['swap','resolve','choice','swap','resolve']:['swap','resolve','choice']);
  assert.equal(c.energy[4],0);
 }
});
