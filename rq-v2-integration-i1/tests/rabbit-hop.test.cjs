'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const cast=require('../modular-cast.js');
const html=fs.readFileSync(require.resolve('../combat49.html'),'utf8');
function section(a,b){const i=html.indexOf(a),j=html.indexOf(b,i);assert.ok(i>=0&&j>i);return html.slice(i,j);}
function setup({matching=true,fortified=false,otherLocked=false,matchFive=false,bottom=false}={}){
 let seq=0;const removed=new Set(),unlocked=[],charges=[],hits=[];
 function tile(v,r,c){const t={id:++seq,v,r,c,el:{classList:{add(){},remove(){}},remove(){removed.add(t)}}};return t;}
 const tiles=Array.from({length:64},(_,i)=>tile((i%8+2*(i>>3))%7,i>>3,i%8));
 const base=bottom?58:18,source=tiles[base],other=tiles[base+1];source.v=0;source.locked=true;source.effectFortified=fortified;other.locked=otherLocked;
 // A controlled first match is followed by a settled board. Exercise the real resolve path
 // without random cascades masking whether the original objects survived.
 const members=matchFive?[source,other,tiles[base+2],tiles[base+3],tiles[base+4]]:[source,other,tiles[base+2]];
 for(const t of members)t.v=0;
 let scans=0;
 const ctx=vm.createContext({tiles,matchInfo:()=>matching&&scans++===0?{all:members,runs:[members],components:[members],five:matchFive,four:false}:{all:[]},
  ended:false,astralTurnMatches:0,enemyAstralMatches:0,puzzleMode:false,scavengersMode:false,smokeTileRules:false,towerMode:false,
  sluiceMode:false,groveMode:false,lumbermillMode:false,ashenMode:false,loreMode:false,ORDINARY_COLOR_COUNT:7,
  isAshenFire:t=>!!(t?.ashenStationaryFire||t?.ashenMobileFire),paint(){},banner(){},say(){},wait:async()=>{},resolveHiddenTrapMatches(){},endCorvinVeilOnMatch(){},
  breakableLock:t=>t.locked,unlockTiles:ts=>{for(const t of ts){t.locked=false;unlocked.push(t);}},
  tileMatchEnergy:()=>1,ordinaryNewHeroTile:()=>true,place(){},create:tile,refillColor:(r,c,v)=>v,rnd:()=>1,charge:(i,n)=>charges.push([i,n]),
  advanceAttacker(){},render(){},heroCountdown:()=>null,RQGrimmHester:{matchMultiplier:()=>1},preferred:()=>null,energy:[0,0,0,0,0,0,0],party:[],heroStrength:[],
  labels:['red','yellow','blue','purple','green','gray','ivory'],damageEnemy:n=>hits.push(n),moves:()=>[{}],partyUsesThreeStar:()=>false});
 vm.runInContext(section('const deepTentacleFields=new Map();','function planModularPersistent')+section('async function resolve(who,','async function shopkeeperTheft('),ctx);
 return {ctx,source,other,tiles,removed,unlocked,charges,hits};
}
test('matched hopped locked and fortified tile is actually removed; another locked tile only unlocks',async()=>{
 const s=setup({fortified:true,otherLocked:true});
 await s.ctx.resolve('player',null,s.source,null,{hopSource:s.source});
 assert.ok(s.removed.has(s.source));assert.ok(!s.tiles.includes(s.source));assert.ok(!s.unlocked.includes(s.source));
 assert.ok(s.tiles.includes(s.other));assert.deepEqual(s.unlocked,[s.other]);
 assert.equal(s.charges.find(([c])=>c===0)[1],2);
});
test('normal matching retains lock behavior, hop without a match retains source, and match five consumes source instead of converting it',async()=>{
 let s=setup();await s.ctx.resolve('player');assert.ok(s.tiles.includes(s.source));assert.equal(s.source.locked,false);
 s=setup({matching:false});await s.ctx.resolve('player',null,s.source,null,{hopSource:s.source});assert.ok(s.tiles.includes(s.source));assert.equal(s.source.locked,true);
 s=setup({matchFive:true});await s.ctx.resolve('player',null,s.source,null,{hopSource:s.source});assert.ok(s.removed.has(s.source));assert.equal(s.source.special,undefined);
});
test('Hale has four yellow Rabbit Hop masteries with distances 2,3,4,5 and validates the complete roster',()=>{
 const rows=require('../content/three-star-redesign-drafts.json');
 for(const row of rows)cast.validateCharacter(row);
 const power=rows.find(r=>r.id==='sandbox-redesign-hale').powers.find(p=>p.id==='rabbit-hop');
 assert.equal(power.color,'yellow');assert.deepEqual(power.levels.map(l=>l.cost),[4,4,4,4]);
 assert.deepEqual(power.levels.map(l=>l.effects[0].maxDistance),[2,3,4,5]);assert.ok(power.levels.every(l=>l.effects[0].hop));
});

test('real match processing removes a tentacle on a locked enemy special without deleting the underlying tile',async()=>{
 const s=setup({bottom:true});const actor={hp:100};s.ctx.party.push(actor);
 Object.assign(s.ctx,{targetable:p=>p?.hp>0,heroStunned:()=>false,modularCountdown:()=>null,crypto:{randomUUID:()=> 'test-field'}});
 Object.assign(s.source,{locked:false,special:'attack',specialOwner:'enemy',specialStrength:5});
 s.ctx.applyDeepTentacles({component:'deepTentacles',count:1,maxRows:5,damagePerTile:1},0,{chosen:[s.source],target:null});
 assert.equal(s.source.locked,true);assert.ok(s.source.deepTentacle);
 await s.ctx.resolve('player');
 assert.ok(s.tiles.includes(s.source));assert.equal(s.source.special,'attack');assert.equal(s.source.specialStrength,5);
 assert.equal(s.source.locked,false);assert.equal(s.source.deepTentacle,undefined);
 assert.equal(s.ctx.syncDeepTentacles(),undefined);
});
