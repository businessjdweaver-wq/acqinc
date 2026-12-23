'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const card=require('../card-mechanics.js'),catalog=require('../character-catalog.js');
const html=fs.readFileSync(path.join(__dirname,'../combat49.html'),'utf8');
function section(a,b){const i=html.indexOf(a),j=html.indexOf(b,i);assert.ok(i>=0&&j>i);return html.slice(i,j);}
const plain=x=>JSON.parse(JSON.stringify(x));
const pool=(component,extra={},opts={})=>({component,selection:'fullest',colors:['red','yellow','blue','purple','green','ivory'],poolCount:2,...opts,...extra});
const damage={kind:'damage',target:'frontEnemy',perPoint:3,cap:25,bypassDefense:false};
const heal={kind:'heal',target:'mostWoundedAlly',perPoint:2,cap:20};
function setup(suppression=0){
 const energy=[4,2,0,1,0,50,1],enemyEnergy=[3,8,8,0,1,90,2];
 const party=[{name:'Caster',hp:30,max:100,powers:[]},{name:'Ally',hp:15,max:50}],enemies=[{name:'Front',hp:100,max:100}];
 const hits=[],logs=[];
 const ctx=vm.createContext({CARD_MECHANICS:card,energy,enemyEnergy,party,enemies,side:'player',ended:false,puzzleMode:false,
  monsterStatusLedger:{active:kind=>kind==='suppression'?[{amount:suppression}]:[]},
  targetable:t=>t.hp>0&&!t.away,livingEnemyLineup:()=>[0],frontEnemy:()=>0,
  damageEnemy:(amount,id,opts)=>{hits.push({amount,id,opts});enemies[0].hp-=amount;},
  document:{querySelectorAll:()=>[],querySelector:()=>null},labels:['red','yellow','blue','purple','green','gray','ivory'],
  render(){},saveHealth(){},float(){},combatSpriteTarget(){},showBlightDrain(){},say:s=>logs.push(s)});
 vm.runInContext(section('function healHero(target,amount){','let inspectedHeroStrength=')+section('function generatedEnergyAmount(n){','async function swap(a,b,'),ctx);
 return {ctx,energy,enemyEnergy,party,enemies,hits,logs,apply:(e,sel={})=>ctx.applyModularResource(e,0,sel),plan:(e,sel={})=>ctx.planModularResource(e,0,sel)};
}
test('rank order deterministic, emptiest generation includes zero, drains skip empty pools; gray excluded',()=>{
 const s=setup();
 assert.deepEqual(card.rankResourcePools(s.enemyEnergy,[0,1,2,3,4,5,6],'fullest',{positiveOnly:true}),[5,1,2,0,6,4]);
 const plan=card.planResourceComponent(pool('generateEnergy',{perPool:4},{selection:'emptiest'}),s.energy,s.enemyEnergy);
 assert.deepEqual(plan.credits,[{color:2,amount:4},{color:4,amount:4}]);
 const steal=card.planResourceComponent(pool('transferEnergy',{perPool:3},{selection:'emptiest'}),s.energy,s.enemyEnergy);
 assert.deepEqual(steal.debits,[{team:'enemy',color:4,amount:1},{team:'enemy',color:6,amount:2}]);
 assert.deepEqual(card.planResourceComponent(pool('transferEnergy',{perPool:4},{selection:'specified',colors:['purple','blue','red'],poolCount:1}),s.energy,s.enemyEnergy).debits,[{team:'enemy',color:2,amount:4}]);
});
test('transfer conserves energy across teams and honors source cap even under suppression',async()=>{
 const s=setup(100),sum=a=>a.reduce((x,y)=>x+y,0),before=sum(s.energy)+sum(s.enemyEnergy);
 const result=await s.apply(pool('transferEnergy',{perPool:30},{selection:'emptiest'}));
 assert.equal(result.gained,3);assert.equal(result.removed,3);
 assert.equal(sum(s.energy)+sum(s.enemyEnergy),before);
 assert.equal(s.energy[5],50);assert.equal(s.enemyEnergy[5],90);
});
test('generation and conversion use actual charge suppression; full suppression/insufficient conversion are no-ops',async()=>{
 const s=setup(50);
 const generated=await s.apply(pool('generateEnergy',{perPool:5},{selection:'emptiest'}));
 assert.equal(generated.gained,4);assert.equal(s.energy[2],2);assert.equal(s.energy[4],2);
 const conversion={component:'convertEnergy',fromColor:'red',toColor:'blue',spend:3,gain:5};
 assert.deepEqual(plain(await s.apply(conversion)),{spent:3,removed:0,gained:2,points:0,impact:null});
 assert.equal(s.energy[0],1);assert.equal(s.energy[2],4);
 assert.equal((await s.apply(conversion)).spent,0);
 const t=setup(100);assert.equal((await t.apply(conversion)).spent,0);assert.equal(t.energy[0],4);
});
test('fixed and percentage drain respect caps, floors and actual-removal payoff',async()=>{
 const s=setup();
 const drain=pool('resourceDrain',{mode:'percent',amount:50,cap:5,reward:damage});
 const result=await s.apply(drain);
 assert.equal(result.removed,5);assert.equal(result.gained,0);assert.equal(result.points,5);
 assert.deepEqual(s.enemyEnergy,[3,4,7,0,1,90,2]);
 assert.equal(s.hits[0].amount,15);assert.equal(s.hits[0].opts.bypassDefense,false);
 const fixed=await s.apply(pool('resourceDrain',{mode:'fixed',amount:30,cap:10,reward:damage}));
 assert.equal(fixed.removed,10);assert.equal(s.hits[1].amount,25);
});
test('resource snapshot payoff does not change pools; heal uses actual healHero cap',async()=>{
 const s=setup();
 const before=s.energy.slice(),beforeEnemy=s.enemyEnergy.slice();
 const result=await s.apply(pool('resourceImpact',{poolOwner:'enemy',reward:heal}));
 assert.equal(result.points,16);assert.equal(result.impact.healed,20);
 assert.equal(s.party[0].hp,50);
 assert.deepEqual(s.energy,before);assert.deepEqual(s.enemyEnergy,beforeEnemy);
});
test('invalid reward target does not debit, unsupported fields and gray are rejected',async()=>{
 const s=setup(),before=s.enemyEnergy.slice();
 const effect=pool('resourceDrain',{mode:'fixed',amount:2,cap:4,reward:{...damage,target:'selectedEnemy'}});
 assert.equal((await s.apply(effect,{selectedEnemy:99})).removed,0);
 assert.deepEqual(s.enemyEnergy,before);
 for(const e of [
  pool('generateEnergy',{perPool:1},{colors:['gray'],poolCount:1}),
  pool('transferEnergy',{perPool:1},{colors:['red'],poolCount:2}),
  pool('resourceDrain',{mode:'fixed',amount:31,cap:30}),
  {component:'convertEnergy',fromColor:'red',toColor:'red',spend:1,gain:2},
  pool('resourceImpact',{poolOwner:'enemy',reward:{...damage,cap:1001}})
 ])await assert.rejects(s.apply(e));
 assert.deepEqual(s.enemyEnergy,before);
});
test('legacy Hardened Tumblers mastery and actual event listener preserve original amounts, including gray',()=>{
 const p=catalog.characters.flatMap(c=>c.powers).find(p=>p[4]==='unlock-theft');
 for(let lv=1;lv<=4;lv++)for(let count=0;count<=5;count++)
  assert.equal(card.unlockTheftAmount(p[5].resourceProfile,lv,count),count*[3,5,7,10][lv-1]+(lv===4?2*Math.max(0,count-1):0));
 const hero={name:'Sable · Locksmith',hp:90,powers:[p]},energy=[0,0,0,0,0,0,0],enemyEnergy=[4,4,0,0,0,20,1],anim=[];
 const ctx=vm.createContext({party:[hero],energy,enemyEnergy,CARD_MECHANICS:card,level:()=>4,isEquipped:()=>true,say(){},animateEnergyTheft:(...x)=>anim.push(x),onCombatEvent:(name,handler)=>{ctx.handler=handler;}});
 vm.runInContext(section("onCombatEvent('tile-unlocked',({count})=>{",'function unlockTiles(list)'),ctx);
 ctx.handler({count:2});
 assert.deepEqual(energy,[2,0,0,0,0,20,0]);assert.deepEqual(enemyEnergy,[2,4,0,0,0,0,1]);assert.deepEqual(anim,[[5,20],[0,2]]);
});

test('Life Elixir drains at least one from each nonempty selected pool and heals even with no drain',async()=>{
 const d=require('../content/three-star-redesign-drafts.json'),e=d.flatMap(a=>a.powers).find(p=>p.id==='life-elixir').levels[3].effects[0];
 const s=setup();s.enemyEnergy.splice(0,7,0,3,3,3,0,18,0);
 const result=await s.apply(e);assert.equal(result.removed,2);assert.equal(result.impact.healed,35);assert.equal(s.enemyEnergy[5],18);
 s.enemyEnergy.splice(0,7,0,0,0,0,0,18,0);s.party[0].hp=30;
 const empty=await s.apply(e);assert.equal(empty.removed,0);assert.equal(empty.impact.healed,25);
 for(const a of s.party)a.hp=a.max;
 assert.equal(s.plan(e),null);
});

test('Soul Extraction rounds each positive pool up, previews the exact drain, and reports actual HP loss',async()=>{
 const s=setup(),power=require('../content/three-star-redesign-drafts.json').find(c=>c.spriteKey==='umber').powers[0];
 assert.deepEqual(power.levels.map(l=>l.effects[0].poolCount),[2,3,4,6]);
 const e=power.levels[3].effects[0];s.enemyEnergy.splice(0,7,3,1,2,1,3,90,0);
 const before=s.enemyEnergy.slice(),plan=card.planResourceComponent(e,s.energy,s.enemyEnergy);
 assert.equal(plan.points,7);assert.deepEqual(s.enemyEnergy,before);
 const preview=s.ctx.resourceDrainPreview(e,plan,s.enemyEnergy);
 assert.match(preview.text,/red: 3 → 1/);assert.match(preview.text,/35 raw damage/);
 const result=await s.apply(e,{selectedEnemy:0});
 assert.equal(result.removed,7);assert.deepEqual(s.enemyEnergy,[1,0,1,0,1,90,0]);
 assert.equal(s.hits[0].amount,35);assert.match(s.logs.join(' '),/35 HP lost/);
 assert.match(s.logs.join(' '),/red 3 → 1/);
 const all=[100,100,100,100,100,90,100];assert.equal(card.planResourceComponent(e,s.energy,all).points,20);
 const {roundUp,...old}=e;assert.equal(card.planResourceComponent(old,s.energy,before).points,3);
 assert.throws(()=>card.validateResourceComponent({...e,mode:'fixed'}),/Invalid resource drain/);
});
