'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const powers=require('../enemy-powers.js');
const html=fs.readFileSync(require('node:path').join(__dirname,'../combat49.html'),'utf8');
const start=html.indexOf('function monsterTileEligible'),end=html.indexOf('function refillMonsterTestEnergy',start);
assert.ok(start>=0&&end>start);
const p={name:'Overclock',effect:'amplify-board-special',amount:3,color:2,cost:6};
function setup(tiles,animate=async()=>{}){
 const ctx=vm.createContext({tiles,party:[{hp:100}],frontHero:()=>0,rnd:()=>0,
  fortifiedBoundary:()=>false,isAshenFire:()=>false,ordinaryNewHeroTile:t=>!t.special,
  render(){},animatePowerTile:animate,powerEmote:()=>'',ended:false,tileEffect:(t,e)=>{t.specialStrength+=e.amount;}});
 vm.runInContext(html.slice(start,end),ctx);
 const handler={select:(a,p)=>ctx.selectMonsterAdvanced(p.effect,a,p,{}),apply:(a,p,t)=>ctx.applyMonsterAdvanced(p.effect,a,p,t,{},()=>{})};
 const energy=[0,0,6],actor={hp:100};
 return {energy,handler,cast:()=>powers.activate({power:p,energy,actor,handlers:{[p.effect]:handler},activation:async(_,apply)=>{await apply();return true;}})};
}
const special=(owner)=>({special:'attack',specialOwner:owner,specialStrength:2});
test('Overclock skips a player-only board without spending blue energy',async()=>{
 const player=special('player'),s=setup([player]);
 assert.equal(await s.cast(),false);assert.equal(s.energy[2],6);assert.equal(player.specialStrength,2);
});
test('Overclock amplifies an enemy tile only and retains six-blue cost',async()=>{
 const player=special('player'),enemy=special('enemy'),s=setup([player,enemy]);
 assert.equal(await s.cast(),true);assert.equal(enemy.specialStrength,5);assert.equal(player.specialStrength,2);assert.equal(s.energy[2],0);
});
test('Overclock rechecks ownership after animation',async()=>{
 const enemy=special('enemy'),s=setup([enemy],async t=>{t.specialOwner='player';});
 await s.cast();assert.equal(enemy.specialStrength,2);
});
