'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const card=require('../card-mechanics.js'),ordinary=require('../ordinary-tile.js');
const html=fs.readFileSync(path.join(__dirname,'../combat49.html'),'utf8');
function slice(a,b){const i=html.indexOf(a),j=html.indexOf(b,i);assert.ok(i>=0&&j>i);return html.slice(i,j);}
function setup(){
 const tiles=Array.from({length:64},(_,i)=>({r:i>>3,c:i%8,v:0,el:{remove(){}}}));
 const events=[],calls=[];
 const state={tiles,CARD_MECHANICS:card,RQOrdinaryTile:ordinary,ORDINARY_COLOR_COUNT:7,labels:['red','yellow','blue','purple','green','gray','ivory'],
  alchemistBurns:new Map(),ended:false,groveMode:false,sluiceMode:false,lumbermillMode:false,
  isAshenFire:t=>!!(t?.ashenStationaryFire||t?.ashenMobileFire),paint(){},float(){},
  emitCombatEvent:(type,value)=>events.push({type,value}),
  settlePatternBoard:async(...args)=>calls.push(['settle',...args]),
  resolve:async(...args)=>calls.push(['resolve',...args]),charge:(...args)=>calls.push(['charge',...args])};
 state.ordinaryNewHeroTile=t=>ordinary(t,7)&&!state.alchemistBurns.has(t.r*8+t.c);
 const vmState=vm.createContext(state);
 vm.runInContext(slice('function tileEffect(t,effect)','/* Phase 2B generic pattern adapter')+
 slice('function modularBoardEligible','/* Card Studio pattern/trap adapter'),vmState);
 return {...state,events,calls,run:(e,who='player',centers=[{x:0,y:0}],rng)=>vmState.applyModularBoard(e,who,centers,rng),plan:(e,who='player',centers=[{x:0,y:0}])=>vmState.planModularBoard(e,who,centers)};
}
const specimen=(component,extra={},filter={},pattern={})=>({component,pattern:{center:'selected',offsets:[{x:0,y:0}],centers:1,...pattern},filter:{tileKind:'anyEligible',owner:'any',special:'any',includeLocked:false,includeFortified:false,...filter},...extra});
const plain=v=>JSON.parse(JSON.stringify(v));
test('clipping, overlap, center counts, deterministic random, and invalid fields',()=>{
 const e=specimen('lockTiles',{}, {},{centers:2,offsets:[{x:0,y:0},{x:1,y:0},{x:-1,y:0}]});
 assert.deepEqual(card.boardComponentIndices(8,8,e,{centers:[{x:0,y:0},{x:1,y:0}]}),[0,1,2]);
 assert.throws(()=>card.boardComponentIndices(8,8,e,{centers:[{x:0,y:0}]}),/selected centers/);
 assert.throws(()=>card.boardComponentIndices(8,8,e,{centers:[{x:-1,y:0},{x:1,y:0}]}),/Invalid board/);
 assert.deepEqual(card.boardComponentIndices(8,8,{...e,pattern:{...e.pattern,center:'random'}},{random:()=>0}),[0,1]);
 assert.throws(()=>card.validateBoardComponent({...e,amount:4}),/fields/);
 assert.throws(()=>card.validateBoardComponent(specimen('transformTiles',{color:'gray',resolveMatches:true})),/color/);
 assert.throws(()=>card.validateBoardComponent(specimen('amplifySpecials',{amount:101})),/amount/);
 assert.throws(()=>card.validateBoardComponent(specimen('notSupported')),/Unsupported/);
});
test('lock, unlock and fortify use actual legacy primitive with event and no-op parity',async()=>{
 const s=setup();
 assert.equal((await s.run(specimen('lockTiles'))).changed,1);
 assert.equal(s.tiles[0].locked,true);
 assert.equal((await s.run(specimen('lockTiles'))).changed,0);
 assert.equal((await s.run(specimen('unlockTiles',{}, {includeLocked:true}))).changed,1);
 assert.equal(s.events[0].type,'tile-unlocked');
 assert.equal(s.tiles[0].locked,false);
 assert.equal((await s.run(specimen('fortifyTiles'))).changed,1);
 assert.equal(s.tiles[0].effectFortified,true);
});
test('create, amplify, dampen, flip: team-relative ownership, independent effects and no overwrite',async()=>{
 const s=setup(),create=specimen('createSpecials',{owner:'ally',special:'defense',strength:3,fortified:true});
 assert.equal((await s.run(create)).changed,1);
 assert.equal(s.tiles[0].specialOwner,'player');assert.equal(s.tiles[0].specialStrength,3);assert.equal(s.tiles[0].effectFortified,true);
 assert.equal((await s.run(create)).changed,0);
 const filter={tileKind:'special',owner:'ally',special:'defense',includeFortified:true};
 assert.equal((await s.run(specimen('amplifySpecials',{amount:5},filter))).changed,1);
 assert.equal(s.tiles[0].specialStrength,8);
 assert.equal((await s.run(specimen('dampenSpecials',{amount:10},filter))).changed,1);
 assert.equal(s.tiles[0].specialStrength,0);
 assert.equal((await s.run(specimen('dampenSpecials',{amount:1},filter))).changed,0);
 assert.equal((await s.run(specimen('flipSpecials',{owner:'ally'},{...filter,owner:'enemy'}),'enemy')).changed,1);
 assert.equal(s.tiles[0].specialOwner,'enemy');
 assert.equal((await s.run(specimen('createSpecials',{owner:'ally',special:'attack',strength:4,fortified:false}),'player',[{x:1,y:0}])).changed,1);
 assert.equal(s.tiles[1].specialOwner,'player');assert.equal(s.tiles[0].specialOwner,'enemy');
});
test('destroy collects only removed tiles; fortify absorbs first hit; cascade policy explicit',async()=>{
 const s=setup();s.tiles[0].effectFortified=true;s.tiles[1].v=2;
 const e=specimen('destroyTiles',{collectResources:true,resolveMatches:false},{includeFortified:true},{offsets:[{x:0,y:0},{x:1,y:0}]});
 assert.deepEqual(plain(await s.run(e)),{changed:2,resources:{2:1}});
 assert.equal(s.tiles[0].effectFortified,false);assert.equal(s.tiles[1],null);
 assert.deepEqual(s.calls,[['charge',2,1,'player'],['settle','player',false]]);
});
test('transform honors color and cascade setting; no-op does not resolve',async()=>{
 const s=setup();
 assert.equal((await s.run(specimen('transformTiles',{color:'ivory',resolveMatches:false}))).changed,1);
 assert.equal(s.tiles[0].v,6);assert.equal(s.calls.length,0);
 assert.equal((await s.run(specimen('transformTiles',{color:'ivory',resolveMatches:true}))).changed,0);
 assert.equal((await s.run(specimen('transformTiles',{color:'blue',resolveMatches:true}))).changed,1);
 assert.deepEqual(s.calls,[['resolve','player']]);
});
test('protected, linked and persistent tiles fail closed even when filter includes modifiers',async()=>{
 const s=setup();
 for(const [i,key] of ['towerBrazier','rat','trap','smoke','groveRoot','sluiceGear','ashenMobileFire','threeStarStatus','hiddenTrap','lumberFire'].entries())s.tiles[i][key]=true;
 Object.assign(s.tiles[10],{special:'attack',specialOwner:'enemy',linkedEnemy:0});s.alchemistBurns.set(11,true);
 const e=specimen('destroyTiles',{collectResources:true,resolveMatches:true},{includeLocked:true,includeFortified:true});
 for(let i=0;i<12;i++)assert.equal((await s.run(e,'player',[{x:i%8,y:i>>3}])).changed,0,keyName(i));
 assert.equal(s.calls.length,0);
 function keyName(i){return 'protected tile '+i;}
});
test('legacy explicit mastery is independent of display name, and copies coordinates',()=>{
 const catalog=require('../character-catalog.js');
 const p=catalog.characters.flatMap(c=>c.powers).find(p=>p[0]==='Raise the Bulwark');
 const renamed=['Independent new name',...p.slice(1)];
 const ctx=vm.createContext({party:[{powers:[renamed]}],level:()=>4});
 vm.runInContext(slice('function progressedPattern','function chooseProgressedPattern'),ctx);
 const result=ctx.progressedPattern(0,0); assert.equal(result.strength,2);assert.equal(result.bulwarkExtraFortify,true);
 result.cells[0].x=42;assert.equal(ctx.progressedPattern(0,0).cells[0].x,0);
});
