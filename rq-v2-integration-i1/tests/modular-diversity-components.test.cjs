'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const card=require('../card-mechanics.js'),ordinary=require('../ordinary-tile.js'),cast=require('../modular-cast.js');
const html=fs.readFileSync(path.join(__dirname,'../combat49.html'),'utf8');
function section(a,b){const i=html.indexOf(a),j=html.indexOf(b,i);assert.ok(i>=0&&j>i);return html.slice(i,j);}
function setup(){
 const party=[{name:'Hero 1',hp:100},{name:'Hero 2',hp:100}],tiles=Array.from({length:64},(_,i)=>({r:i>>3,c:i%8,v:i%7}));
 const hits=[],moves=[],logs=[];
 const ctx=vm.createContext({party,tiles,side:'player',puzzleMode:false,ended:false,sluiceMode:false,groveMode:false,lumbermillMode:false,
  targetable:a=>!!a&&a.hp>0&&!a.away,CARD_MECHANICS:card,RQOrdinaryTile:ordinary,ORDINARY_COLOR_COUNT:7,alchemistBurns:new Map(),
  render(){},say:m=>logs.push(m),damageEnemy:async n=>hits.push(n),place:t=>moves.push([t.r,t.c]),wait:async()=>{},
  swapAttackColor:()=>0,resolve:async(who,color,a,b,options)=>{ctx.lastResolution={who,a,b,options};ctx.astralTurnMatches+=3;return false;},astralTurnMatches:7,
  allActiveHeroesStunned:()=>false,moveTotals:()=>({}),matchInfo:()=>({all:[1]}),astralAwaitingRegularMatch:false,
  tickAttackTiles:async()=>{},advanceFriendlyRats:async()=>{},tickReturningShields:async()=>{},recordRewindMove(){},releaseAstralFlurry(){},enemyTurn:async()=>{ctx.enemyTurns++;},enemyTurns:0,patronDebtVictoryPending:false,busy:false});
 vm.runInContext(section('const modularFlight=new Map()','function flightTurns')+section('function planModularStatus','function placeCardTrap')+section('async function swap(a,b,','async function resolve(')+section('async function playerMove(a,b,free=false)','let tileInfoShort='),ctx);
 return {ctx,party,tiles,hits,moves,logs,apply:(e,selection={},actor=0)=>ctx.applyModularStatus(e,actor,selection)};
}
test('long-range and orthogonal swaps preserve identity, reject protected targets and do not consume normal move',async()=>{
 const s=setup(),a=s.tiles[0],b=s.tiles[18],c=s.tiles[3],e={component:'swapTiles',maxDistance:3,geometry:'any'};
 assert.equal(cast.validateEffect(e),'status');
 assert.equal((await s.apply({...e,geometry:'orthogonal'},{tiles:[a,b]})).changed,0);
 b.locked=true;assert.equal((await s.apply(e,{tiles:[a,b]})).changed,0);b.locked=false;b.effectFortified=true;assert.equal((await s.apply(e,{tiles:[a,b]})).changed,0);b.effectFortified=false;
 b.special='attack';b.specialOwner='enemy';b.specialStrength=4;
 assert.equal((await s.apply(e,{tiles:[a,b]})).changed,1);assert.equal(s.tiles[0],b);assert.equal(s.tiles[18],a);assert.equal(b.specialStrength,4);assert.equal(s.ctx.enemyTurns,0);
 assert.equal((await s.apply({...e,geometry:'orthogonal'},{tiles:[b,c]})).changed,1);assert.equal(s.tiles[3],b);
 assert.equal((await s.apply(e,{tiles:[b,b]})).changed,0);
});
test('match strike counts only the next successful regular move and caps the bonus',async()=>{
 const s=setup(),e={component:'matchStrike',perMatch:15,cap:30};
 assert.equal(cast.validateEffect(e),'status');
 assert.throws(()=>cast.validateEffect({...e,cap:1}),/Invalid match strike/);
 assert.equal((await s.apply(e)).changed,1);assert.equal((await s.apply(e)).changed,0);
 await s.ctx.playerMove(s.tiles[0],s.tiles[1],true);assert.deepEqual(s.hits,[]);assert.equal(s.ctx.enemyTurns,0);
 s.ctx.matchInfo=()=>({all:[]});await s.ctx.playerMove(s.tiles[0],s.tiles[1]);assert.deepEqual(s.hits,[]);assert.equal(s.ctx.enemyTurns,0);
 s.ctx.matchInfo=()=>({all:[1]});await s.ctx.playerMove(s.tiles[0],s.tiles[1]);assert.deepEqual(s.hits,[30]);assert.equal(s.ctx.enemyTurns,1);
 await s.ctx.playerMove(s.tiles[0],s.tiles[1]);assert.deepEqual(s.hits,[30]);
 assert.equal((await s.apply(e)).changed,1);s.party[0].hp=0;await s.ctx.playerMove(s.tiles[0],s.tiles[1]);assert.deepEqual(s.hits,[30]);
});

test('Rabbit Hop permits a locked, fortified, linked combat source but keeps destination restrictions and range',async()=>{
 const s=setup(),a=s.tiles[0],b=s.tiles[18],e={component:'swapTiles',maxDistance:2,geometry:'any',hop:true};
 a.locked=true;a.effectFortified=true;a.special='attack';a.specialOwner='enemy';a.linkedEnemy=0;
 assert.equal(cast.validateEffect(e),'status');
 assert.throws(()=>cast.validateEffect({...e,hop:false}),/Invalid tile swap/);
 assert.throws(()=>cast.validateEffect({...e,maxDistance:1}),/Invalid tile swap/);
 assert.equal((await s.apply(e,{tiles:[a,s.tiles[1]]})).changed,0);
 assert.equal((await s.apply(e,{tiles:[a,s.tiles[27]]})).changed,0);
 b.locked=true;assert.equal((await s.apply(e,{tiles:[a,b]})).changed,0);b.locked=false;
 a.towerBrazier=true;assert.equal((await s.apply(e,{tiles:[a,b]})).changed,0);delete a.towerBrazier;
 assert.equal((await s.apply(e,{tiles:[a,b]})).changed,1);
 assert.equal(s.tiles[18],a);assert.equal(s.tiles[0],b);
 assert.equal(a.locked,true);assert.equal(a.effectFortified,true);assert.equal(a.linkedEnemy,0);
 assert.equal(s.ctx.lastResolution.options.hopSource,a);assert.equal(s.ctx.enemyTurns,0);
 assert.throws(()=>cast.validateEffect({...e,hop:undefined}),/Invalid tile swap/);
});
