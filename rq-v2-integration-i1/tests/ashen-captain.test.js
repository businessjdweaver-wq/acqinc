'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {kits,powersFor,createHandlers}=require('../ashen-captain.js');
const {activate}=require('../enemy-powers.js');

function fixture(){
 const actor={hp:100,max:100},hero={hp:100},enemy={hp:40,max:100},mobile=[{r:0,c:0}],stationary=[{r:2,c:1}],events=[];
 const ctx={
  enemies:()=>[actor,enemy],frontHero:()=>hero,tiles:()=>[{r:5,c:0}],
  ashenStationaryFires:()=>stationary,ashenMobileFires:()=>mobile,
  ashenCanRise:tile=>mobile.includes(tile),moveAshenFire:async tile=>events.push(['rise',tile]),
  ashenOrdinaryTile:()=>true,placeAshenFire:(tile,type)=>{events.push(['place',type,tile]);return true;},
  ashenSpreadCandidates:()=>[{r:3,c:2},{r:3,c:3}],ashenDefenseTiles:()=>[{}],
  damageAll:n=>events.push(['damage-all',n]),animateAshenSiphon:(_actor,n)=>events.push(['siphon',n]),
  healActor:(target,n)=>{events.push(['heal',target,n]);target.hp=Math.min(target.max,target.hp+n);},
  say:message=>events.push(['say',message])
 };
 const handlers=createHandlers(ctx);
 const activation=async(_name,apply)=>{await apply();return true;};
 return {actor,hero,enemy,mobile,stationary,events,ctx,handlers,activation};
}

test('all three enemies have four immutable mastery ranks',()=>{
 for(const role of ['raider','reinforcement','captain']){
  assert.equal(kits[role].length,4);
  for(let level=1;level<=4;level++)assert.equal(powersFor(role,level).length,3);
 }
 assert.equal(powersFor('captain',4)[1].count,3);
 assert.equal(powersFor('reinforcement',4)[0].count,3);
 assert.equal(powersFor('reinforcement',4)[1].count,2);
});

test('Captain amplifies Scorched Earth from stationary fires alone and animates before damage',async()=>{
 const f=fixture();f.mobile.push({r:1,c:1});
 const energy=[6,0,0,0,0,0,0];
 await activate({actor:f.actor,power:powersFor('captain',1)[0],energy,handlers:f.handlers,activation:f.activation});
 assert.equal(energy[0],0);
 assert.deepEqual(f.events.filter(e=>['siphon','damage-all'].includes(e[0])),[['siphon',1],['damage-all',21]]);
});

test('Ashen Resolve heals surviving enemies without reviving defeated ones',async()=>{
 const f=fixture(),fallen={hp:0,max:50};f.ctx.enemies=()=>[f.actor,f.enemy,fallen];
 await activate({actor:f.actor,power:powersFor('captain',2)[2],energy:[0,0,0,0,0,0,7],handlers:f.handlers,activation:f.activation});
 assert.equal(f.enemy.hp,52);
 assert.equal(fallen.hp,0);
 assert.deepEqual(f.events.filter(e=>e[0]==='siphon'),[['siphon',1]]);
});

test('Captain fire spread obeys the global cap and only creates stationary fires',async()=>{
 const f=fixture();f.stationary=Array.from({length:7},(_,r)=>({r,c:0}));f.ctx.ashenStationaryFires=()=>f.stationary;
 const power=powersFor('captain',4)[1];
 await activate({actor:f.actor,power,energy:[0,10,0,0,0,0,0],handlers:f.handlers,activation:f.activation});
 assert.equal(f.events.filter(e=>e[0]==='place').length,1);
 assert.equal(f.events.find(e=>e[0]==='place')[1],'stationary');
});

test('Ash Raider rising embers only moves mobile fires',async()=>{
 const f=fixture();
 await activate({actor:f.actor,power:powersFor('raider',1)[0],energy:[0,0,5,0,0,0,0],handlers:f.handlers,activation:f.activation});
 assert.equal(f.events.filter(e=>e[0]==='rise').length,1);
 assert.equal(f.events.filter(e=>e[0]==='place').length,0);
});


test('Scorched Earth reaches 50 raw damage at rank four with eight fires',async()=>{
 const f=fixture();
 f.ctx.ashenStationaryFires=()=>Array.from({length:8},(_,c)=>({r:2,c}));
 await activate({actor:f.actor,power:powersFor('captain',4)[0],energy:[6,0,0,0,0,0,0],handlers:f.handlers,activation:f.activation});
 assert.deepEqual(f.events.filter(e=>e[0]==='damage-all'),[['damage-all',50]]);
});
