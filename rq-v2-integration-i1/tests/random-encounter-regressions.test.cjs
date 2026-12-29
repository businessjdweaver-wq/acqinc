const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'../combat49.html'),'utf8');
function section(start,end){const a=html.indexOf(start),b=html.indexOf(end,a);assert.ok(a>=0&&b>a);return html.slice(a,b);}
function harness(extra={}){
 const c=vm.createContext({tiles:[],enemies:[{hp:100}],party:[],ended:false,busy:false,side:'player',round:1,
  minionWaveDefinition:null,guestRun:true,ratMode:false,storeMode:false,groveMode:false,sluiceMode:false,
  loreMode:false,puzzleMode:false,lumbermillMode:false,monsterStatusLedger:null,
  paint:()=>{},render:()=>{},say:()=>{},eligibleBleedOut:()=>false,isAshenFire:()=>false,
  enemyPowerActivation:async(_,f)=>{await f();return true;},tickTraps:async()=>{},
  targetable:a=>a?.hp>0,heroStunned:()=>false,isEquipped:()=>true,isPassivePower:()=>false,cost:()=>7,level:()=>1,
  animatePowerTile:async()=>{},powerEmote:()=>'',
  $:()=>({classList:{remove(){},add(){}},textContent:''}),...extra});
 vm.runInContext(section('function modularCountdown(t){','function modularTrapPlacementCount'),c);
 vm.runInContext(section('function clearMinionCountdown(tile){','function allActiveHeroesStunned'),c);
 return c;
}
test('random encounter aftermath advances minion timers, pauses locks and detonates once',async()=>{
 let hits=0;
 const tile={r:1,c:2,minionCountdown:{owner:0,power:{name:'Sentry'},remaining:3,fresh:true}};
 const c=harness({tiles:[tile],applyMinionCountdown:async()=>hits++});
 const aftermath=section('if(!ended){if(ratMode)await advanceRats();','for(const p of party)if(p.corvinVeil');
 const turn=()=>vm.runInContext('(async()=>{'+aftermath+'})()',c);
 await turn();assert.equal(tile.minionCountdown.remaining,3);
 await turn();assert.equal(tile.minionCountdown.remaining,2);
 tile.locked=true;await turn();assert.equal(tile.minionCountdown.remaining,2);
 tile.locked=false;await turn();assert.equal(tile.minionCountdown.remaining,1);
 await turn();await turn();assert.equal(hits,1);assert.equal(tile.minionCountdown,undefined);
});
test('defeated owners clear countdowns without detonation',async()=>{
 let hits=0;const tile={minionCountdown:{owner:0,remaining:1}};
 const c=harness({tiles:[tile],enemies:[{hp:0}],applyMinionCountdown:async()=>hits++});
 await c.tickMinionCountdowns();assert.equal(hits,0);assert.equal(tile.minionCountdown,undefined);
});
function mira(tile,ledger=null){
 const c=harness({tiles:[tile],monsterStatusLedger:ledger,party:[{powers:[['Magnifying Glass',1,0,0,'inspect']]}]});
 vm.runInContext(section('async function activateCardPower(i,j){','async function pickBackgroundTarget(t){'),c);
 return c;
}
test('Mira disarms minion and ledger countdowns while preserving their tile color',async()=>{
 for(const kind of ['minion','ledger']){
  const tile={v:2,minionCountdown:kind==='minion'?{owner:0,remaining:3,power:{name:'Sentry'}}:undefined};
  const ledger=require('../enemy-powers').createStatusLedger();
  const c=mira(tile,ledger);
  if(kind==='ledger')ledger.add({owner:c.enemies[0],target:tile,kind:'countdown',duration:3});
  await c.activateCardPower(0,0);
  assert.ok(c.backgroundTarget.inspectEligible(tile));
  await c.backgroundTarget.inspectApply(tile);
  assert.equal(tile.v,2);assert.equal(tile.minionCountdown,undefined);assert.equal(ledger.active('countdown',tile).length,0);
 }
});
test('Mira strips protection before disarming the underlying countdown',async()=>{
 const tile={v:2,effectFortified:true,minionCountdown:{owner:0,remaining:3,power:{name:'Sentry'}}};
 const c=mira(tile);await c.activateCardPower(0,0);await c.backgroundTarget.inspectApply(tile);
 assert.equal(tile.effectFortified,false);assert.ok(tile.minionCountdown);
 await c.backgroundTarget.inspectApply(tile);assert.equal(tile.minionCountdown,undefined);
});
function soma(tiles,pick){
 let paid=0,damage=0,selections=0;
 const c=harness({tiles,party:[{name:'Soma',hp:100,starTier:3,level:1,powers:[['Faultline',4,7,'','three-star',{effects:[['hit',27,'front'],['strip','tile']]}]]}],
  energy:[0,0,0,0,7],threeStarEffects:{marks:new Map(),interceptRound:new Map()},
  frontEnemy:()=>0,monsterTileEligible:()=>true,RQThreeStar:{output:n=>n},
  livingEnemyLineup:()=>[0],chooseThreeStarTile:async(_,eligible)=>{selections++;return pick===null?null:tiles.find(eligible);},
  commitHeroEnergy:()=>{paid++;return true;},damageEnemy:n=>damage+=n});
 vm.runInContext(section('async function runThreeStarPower(i,j,enemyIndex){','async function usePower('),c);
 return {cast:()=>c.runThreeStarPower(0,0),result:()=>({paid,damage,selections})};
}
test('Faultline damages without fortifications and strips a chosen hostile tile when present',async()=>{
 const noTargets=soma([{v:2}]);await noTargets.cast();assert.deepEqual(noTargets.result(),{paid:1,damage:27,selections:0});
 const tile={special:'attack',specialOwner:'enemy',effectFortified:true};
 const targeted=soma([tile]);await targeted.cast();assert.deepEqual(targeted.result(),{paid:1,damage:27,selections:1});assert.equal(tile.effectFortified,false);
 const cancel=soma([{...tile,effectFortified:true}],null);await cancel.cast();assert.deepEqual(cancel.result(),{paid:0,damage:0,selections:1});
});

test('minions use compact full-body frames with decreasing rank size at phone widths',()=>{
 const c=vm.createContext({RQContentRegistry:require('../content/registry'),silhouette:()=>null,merrixPlantVisuals:()=>{}});
 vm.runInContext(section('const woodlandGrowthByNode=','function layoutPixelSpriteStage(){'),c);
 const style=()=>({setProperty(k,v){this[k]=v;}});
 function node(front,width,height){
  const classes=new Set(front?['sprite-front']:[]);
  const img={naturalWidth:width,naturalHeight:height,style:style()};
  return {img,style:style(),classList:{contains:k=>classes.has(k),toggle:(k,v)=>v?classes.add(k):classes.delete(k)},querySelector:()=>img,querySelectorAll:()=>[]};
 }
 for(const width of [320,390,430])for(const bodyWidth of [90,120,150]){
  const hero=node(true,60,100),foes=[node(false,bodyWidth,100),node(false,bodyWidth,100),node(true,bodyWidth,100)];
  const factions=[{nodes:[hero],forward:1},{nodes:foes,forward:-1}],stage={style:style()};
  c.layoutWoodlandSpriteStage(stage,factions,width,()=>1,()=>1,n=>foes.includes(n));
  const sizes=foes.map(n=>parseFloat(n.style.width));
  assert.ok(sizes[2]>sizes[1]&&sizes[1]>sizes[0]);
  assert.ok(sizes[2]<=width*.24+.01);
  for(const n of foes){
   assert.ok(Math.abs(parseFloat(n.style.height)-parseFloat(n.img.style.height))<.01);
   assert.ok(!n.classList.contains('rq-woodland-close'));
  }
  const heroHeight=hero.img.style.height;
  c.layoutWoodlandSpriteStage(stage,factions,width,()=>1);
  assert.equal(hero.img.style.height,heroHeight);
  assert.ok(parseFloat(foes[2].style.width)>sizes[2]);
 }
});
