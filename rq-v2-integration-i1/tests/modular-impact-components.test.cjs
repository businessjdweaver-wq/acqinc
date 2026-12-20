'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const card=require('../card-mechanics.js');
const html=fs.readFileSync(path.join(__dirname,'../combat49.html'),'utf8');
function section(a,b){const i=html.indexOf(a),j=html.indexOf(b,i);assert.ok(i>=0&&j>i);return html.slice(i,j);}
const clone=x=>JSON.parse(JSON.stringify(x));
const damage=(target,amount=20,bypassDefense=false,extra={})=>({component:'damage',target,amount,bypassDefense,...extra});
const heal=(target,amount=20,extra={})=>({component:'heal',target,amount,...extra});
const revive=(target,amount=20)=>({component:'revive',target,amount});
function setup(){
 const party=[{name:'Caster',hp:80,max:100},{name:'Wounded',hp:10,max:50},{name:'Down',hp:0,max:40}];
 const enemies=[{name:'Rear',hp:100,max:100},{name:'Middle',hp:100,max:100},{name:'Front',hp:100,max:100}];
 const calls=[],logs=[];
 const ctx=vm.createContext({party,enemies,enemyOrder:[0,1,2],enemyHP:300,side:'player',round:1,ended:false,puzzleMode:false,
  CARD_MECHANICS:card,monsterStatusLedger:null,smokeTileRules:false,tiles:[],enemyMerrixConfusion:null,
  specialStrengthTotal:(owner,kind)=>owner==='enemy'&&kind==='defense'?6:owner==='player'&&kind==='strike'?2:0,
  targetable:a=>a.hp>0&&!a.away,frontEnemy:()=>ctx.enemyOrder.slice().reverse().find(i=>ctx.enemies[i]?.hp>0&&!ctx.enemies[i].away),
  merrixProtection:()=>null,render(){},saveHealth(){},say:s=>logs.push(s),float(){},combatSpriteTarget(){},
  preserveDefeatedEnemySprite:()=>null,holdEnemyVisualFormation(){},clearDefeatedAntagonistTiles:i=>calls.push(['clear',i]),
  malvekClaims:new Map(),showDamageAfterFormation(){},showCombatDamage(){},damageParty(){},
  minionWaveDefinition:null,advanceMinionWave:()=>false,towerMode:false,
  finish:()=>{ctx.ended=true;calls.push(['finish']);}});
 vm.runInContext(section('function damageEnemy(n,index=null,','const rageDamageBank=')+
  section('function livingEnemyLineup(){','function rookPowerHasTarget')+
  section('function healHero(target,amount){','let inspectedHeroStrength='),ctx);
 return {ctx,party,enemies,calls,logs,apply:(e,sel={})=>ctx.applyModularImpact(e,0,sel),plan:(e,sel={})=>ctx.planModularImpact(e,0,sel)};
}
test('actual damage engine applies defense and strike modifiers, bypass only skips defense tiles',async()=>{
 const s=setup();
 await s.apply(damage('frontEnemy'));
 assert.equal(s.enemies[2].hp,84);
 await s.apply(damage('selectedEnemy',20,true),{selectedEnemy:0});
 assert.equal(s.enemies[0].hp,78);
 s.ctx.smokeTileRules=true;s.ctx.tiles=[{smoke:true},{smoke:true}];
 await s.apply(damage('rankEnemy',20,true,{rank:2}));
 assert.equal(s.enemies[1].hp,80);
});
test('ranked damage uses formation order and area hits, not a retarget after knockout',async()=>{
 const s=setup();s.enemies[2].hp=3;
 const r=await s.apply({component:'rankedDamage',amounts:[10,20,30],bypassDefense:false});
 assert.equal(r.applied,3);assert.deepEqual(s.enemies.map(e=>e.hp),[74,84,0]);
 assert.deepEqual(s.calls,[['clear',2]]);
 const t=setup();t.enemies[2].hp=1;t.enemies[1].hp=1;
 t.ctx.clearDefeatedAntagonistTiles=()=>{ t.ctx.enemies=t.enemies.map((e,i)=>({name:'Replacement '+i,hp:100,max:100})); };
 // Simulate a wave replacement from a damage callback.
 await t.apply(damage('allEnemies',10));
 assert.deepEqual(t.ctx.enemies.map(e=>e.hp),[100,100,100]);
});
test('single target forwards existing interception and area does not use single-target flag',async()=>{
 const s=setup(),calls=[];
 s.ctx.damageEnemy=(amount,id,options)=>calls.push({amount,id,options});
 await s.apply(damage('frontEnemy'));
 await s.apply(damage('selectedEnemy'),{selectedEnemy:1});
 await s.apply(damage('allEnemies'));
 assert.equal(calls[0].id,null);assert.equal(calls[0].options.singleTarget,true);
 assert.equal(calls[1].id,1);assert.equal(calls[1].options.singleTarget,true);
 assert.deepEqual(calls.slice(2).map(x=>x.id),[2,1,0]);assert.ok(calls.slice(2).every(x=>!x.options.singleTarget));
});
test('heal prioritizes relative HP, caps gains, supports group and never revives',async()=>{
 const s=setup();
 assert.equal((await s.apply(heal('mostWoundedAlly',100))).healed,40);
 assert.equal(s.party[1].hp,50);assert.equal(s.party[2].hp,0);
 assert.equal((await s.apply(heal('self'))).healed,20);
 assert.equal((await s.apply(heal('allLivingAllies'))).applied,0);
 s.party[0].hp=70;s.party[1].hp=25;
 assert.equal((await s.apply(heal('mostWoundedAllies',10,{count:2}))).healed,20);
 assert.equal((await s.apply(heal('selectedAlly'),{selectedAlly:2})).applied,0);
});
test('revive caps at max, targets only fallen allies, and does not revive caster from KO',async()=>{
 const s=setup();
 assert.equal((await s.apply(revive('selectedAlly'),{selectedAlly:0})).revived,0);
 assert.equal((await s.apply(revive('firstFallenAlly',200))).revived,1);
 assert.equal(s.party[2].hp,40);
 assert.equal((await s.apply(revive('firstFallenAlly'))).revived,0);
 s.party[0].hp=0;
 assert.equal((await s.apply(revive('firstFallenAlly'))).revived,0);
});
test('invalid targets and invalid definitions fail before any effects',async()=>{
 const s=setup();
 assert.equal((await s.apply(damage('selectedEnemy'),{selectedEnemy:99})).applied,0);
 s.enemies[2].away=1;
 assert.equal((await s.apply(damage('selectedEnemy'),{selectedEnemy:2})).applied,0);
 assert.equal((await s.apply(damage('rankEnemy',20,false,{rank:3}))).applied,0);
 await assert.rejects(s.apply(damage('frontEnemy',20,false,{rank:1})),/Invalid damage/);
 await assert.rejects(s.apply({component:'rankedDamage',amounts:[0],bypassDefense:false}),/Invalid ranked/);
 await assert.rejects(s.apply(heal('mostWoundedAllies',20,{count:4})),/Invalid wounded/);
 s.ctx.puzzleMode=true;
 assert.equal((await s.apply(damage('allEnemies'))).applied,0);
 assert.deepEqual(s.enemies.map(e=>e.hp),[100,100,100]);
});
test('legacy healing mastery and fortification bonuses preserve all four original curves',()=>{
 const powers=require('../character-catalog.js').characters.flatMap(c=>c.powers);
 const mira=powers.find(p=>p[0]==='Mentor’s Promise')[5].healingProfile;
 const bran=powers.find(p=>p[0]==='Rallying Cry')[5].healingProfile;
 const seren=powers.find(p=>p[0]==='Moonlit Benediction')[5].healingProfile;
 for(let lv=1;lv<=4;lv++){
  for(const n of [0,1,4,10,16]){
   assert.equal(card.masteryHealing(mira,lv,n),32+8*(lv-1));
   assert.equal(card.masteryHealing(bran,lv,n),32+8*(lv-1)+Math.min(n,10)*(lv+1));
  }
  assert.equal(card.masteryHealing(seren,lv),[24,36,44,56][lv-1]);
  assert.equal(seren.revive[lv-1],[0,0,20,35][lv-1]);
 }
});
