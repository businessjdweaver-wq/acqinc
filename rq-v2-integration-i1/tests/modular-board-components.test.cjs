'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const card=require('../card-mechanics.js'),ordinary=require('../ordinary-tile.js');
const html=fs.readFileSync(path.join(__dirname,'../combat49.html'),'utf8');
function slice(a,b){const i=html.indexOf(a),j=html.indexOf(b,i);assert.ok(i>=0&&j>i);return html.slice(i,j);}
function setup(){
 const tiles=Array.from({length:64},(_,i)=>({id:i+1,r:i>>3,c:i%8,v:0,el:{remove(){}}}));
 const events=[],calls=[],animations=[];
 const state={tiles,enemies:[{enemyVeilExpires:5}],say(){},CARD_MECHANICS:card,RQOrdinaryTile:ordinary,ORDINARY_COLOR_COUNT:7,labels:['red','yellow','blue','purple','green','gray','ivory'],
  alchemistBurns:new Map(),ended:false,groveMode:false,sluiceMode:false,lumbermillMode:false,
  animateModularBoardTiles:async(ts,e)=>animations.push([e.component,ts.map(t=>t.id)]),
  isAshenFire:t=>!!(t?.ashenStationaryFire||t?.ashenMobileFire),paint(){},float(){},
  emitCombatEvent:(type,value)=>events.push({type,value}),
  settlePatternBoard:async(...args)=>calls.push(['settle',...args]),
  resolve:async(...args)=>calls.push(['resolve',...args]),charge:(...args)=>calls.push(['charge',...args])};
 state.ordinaryNewHeroTile=t=>ordinary(t,7)&&!state.alchemistBurns.has(t.r*8+t.c);
 const vmState=vm.createContext(state);
 vm.runInContext(slice('function modularCountdown(t)','function modularTrapPlacementCount')+slice('function tileEffect(t,effect)','/* Phase 2B generic pattern adapter')+
 slice('function modularEnemyInvisibilityAnchor','/* Card Studio pattern/trap adapter')+slice('function runs(board=tiles)','function matchInfo()'),vmState);
 return {...state,events,calls,animations,installLedger:ledger=>{vmState.monsterStatusLedger=ledger;vmState.storeMode=false;},tileEffect:vmState.tileEffect,matches:()=>vmState.runs(),run:(e,who='player',centers=[{x:0,y:0}],rng)=>vmState.applyModularBoard(e,who,centers,rng),plan:(e,who='player',centers=[{x:0,y:0}])=>vmState.planModularBoard(e,who,centers)};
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
test('protected generic color conversion preserves lock, fortification and special ownership',async()=>{
 const s=setup();Object.assign(s.tiles[0],{locked:true,effectFortified:true,special:'attack',specialOwner:'enemy',specialStrength:3});
 const e=specimen('transformTiles',{color:'purple',resolveMatches:true},{includeLocked:true,includeFortified:true});
 assert.equal((await s.run(e)).changed,1);const t=s.tiles[0];assert.equal(t.v,3);assert.equal(t.locked,true);assert.equal(t.effectFortified,true);assert.equal(t.specialOwner,'enemy');assert.equal(t.specialStrength,3);
 assert.deepEqual(s.calls,[['resolve','player']]);assert.equal(s.events.length,0);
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

test('match-safe seeding plans cumulatively with actual match scanner and preserves protected tiles, no cascades or energy',async()=>{
 const s=setup(),e={component:'seedColor',color:'yellow',count:7};
 for(const t of s.tiles)t.v=(t.r+t.c*2)%7;
 // Unrelated wild and existing yellow participate in the real scanner.
 s.tiles[0].special='wild';s.tiles[1].locked=true;s.tiles[2].effectFortified=true;s.tiles[3].special='attack';s.tiles[4].trap=2;s.alchemistBurns.set(5,true);
 assert.equal(s.matches().length,0);
 const before=s.tiles.map(t=>t.v),planned=s.plan(e);
 assert.equal(planned.length,7);assert.deepEqual(s.tiles.map(t=>t.v),before);
 assert.ok(planned.every(t=>t.c>5||t.r>0));
 assert.equal((await s.run(e)).changed,7);assert.equal(s.matches().length,0);assert.equal(s.calls.length,0);
 assert.deepEqual(s.tiles.slice(0,6).map(t=>t.v),before.slice(0,6));
 assert.equal(s.tiles.filter((t,i)=>t.v!==before[i]).length,7);
});
test('seedColor refuses collectively unsafe conversions, returns partial or empty plans, and validates strict fields',async()=>{
 const s=setup(),e={component:'seedColor',color:'yellow',count:7};
 // Stable board, only two candidate cells. Converting both would create a triple.
 for(const t of s.tiles){t.v=(t.r+t.c*2)%7;t.locked=true;}
 s.tiles[0].v=1;s.tiles[1].v=2;s.tiles[2].v=3;
 s.tiles[1].locked=false;s.tiles[2].locked=false;
 assert.equal(s.matches().length,0);
 assert.equal(s.plan(e).length,1);assert.equal((await s.run(e)).changed,1);assert.equal(s.matches().length,0);
 assert.equal(s.plan(e).length,0);assert.equal((await s.run(e)).changed,0);assert.equal(s.calls.length,0);
 for(const invalid of [{...e,count:0},{...e,count:17},{...e,color:'gray'},{...e,resolveMatches:true}]){
  assert.throws(()=>card.validateBoardComponent(invalid),/Invalid match-safe/);
 }
});
test('Reinforced Assemblies skips ineligible tiles, amplifies fortified friendly Attack tiles and has one effect',async()=>{
 const row=require('../content/three-star-redesign-drafts.json').find(c=>c.spriteKey==='vesper');
 const l=row.powers[1].levels[3];assert.equal(l.effects.length,1);assert.equal(l.cost,5);
 const s=setup(),e=l.effects[0];
 Object.assign(s.tiles[0],{special:'attack',specialOwner:'player',specialStrength:4,effectFortified:true});
 Object.assign(s.tiles[1],{special:'attack',specialOwner:'enemy',specialStrength:4});
 Object.assign(s.tiles[2],{special:'attack',specialOwner:'player',specialStrength:4,locked:true});
 Object.assign(s.tiles[8],{special:'energy',specialOwner:'player',specialStrength:1});
 assert.equal((await s.run(e)).changed,1);assert.equal(s.tiles[0].specialStrength,7);assert.equal(s.tiles[0].effectFortified,true);
 assert.equal(s.tiles[1].specialStrength,4);assert.equal(s.tiles[2].specialStrength,4);
 assert.deepEqual(row.powers[2].levels.map(l=>l.effects[0].fortified),[false,false,true,true]);
});

test('unlock reward uses actual count, includes locked specials, skips protected tiles and animates only real targets',async()=>{
 const s=setup(),e=specimen('unlockTiles',{energyReward:{color:'purple',perTile:2}},{includeLocked:true,includeFortified:true},{offsets:[{x:0,y:0},{x:1,y:0},{x:2,y:0},{x:3,y:0}]});
 s.tiles[0].locked=true;s.tiles[1].locked=true;s.tiles[1].special='attack';s.tiles[1].specialOwner='enemy';s.tiles[2].effectFortified=true;s.tiles[3].locked=true;s.tiles[3].threeStarStatus={};
 assert.deepEqual(plain(await s.run(e)),{changed:2,resources:{3:4}});
 assert.deepEqual(s.calls,[['charge',3,4,'player']]);assert.deepEqual(plain(s.animations),[['unlockTiles',[1,2]]]);
 assert.equal((await s.run(e)).changed,0);
 assert.throws(()=>card.validateBoardComponent({...e,energyReward:{color:'purple',perTile:0}}));
});
test('chosen locks do not overwrite protected tiles, award no resources and reject duplicates',async()=>{
 const s=setup(),e={component:'lockSelectedTiles',count:4};s.tiles[2].effectFortified=true;
 const picks=[{x:0,y:0},{x:1,y:0},{x:2,y:0}];
 assert.equal((await s.run(e,'player',picks)).changed,2);
 assert.equal(s.tiles[0].locked,true);assert.equal(s.tiles[1].locked,true);assert.equal(s.tiles[2].locked,undefined);
 assert.deepEqual(s.calls,[]);
 assert.equal((await s.run(e,'player',[{x:3,y:0},{x:3,y:0}])).changed,0);
});

test('Graveside Judgment weakens both hostile types in one pattern but never Energy or objective tiles',async()=>{
 const s=setup(),d=require('../content/three-star-redesign-drafts.json').find(r=>r.spriteKey==='dorrin'),e=d.powers.find(p=>p.id==='graveside-judgment').levels[3].effects[0];
 for(const [i,special,extra] of [[0,'attack',{linkedEnemy:0}],[1,'defense',{effectFortified:true}],[2,'energy',{}],[8,'attack',{specialOwner:'player'}],[9,'defense',{threeStarStatus:{}}],[10,'attack',{locked:true}],[16,'defense',{linkedEnemy:1}]])
  Object.assign(s.tiles[i],{special,specialOwner:'enemy',specialStrength:6,...extra});
 assert.deepEqual(plain(await s.run(e,'player',[{x:1,y:1}])),{changed:3,resources:{}});
 for(const i of [0,1,16])assert.equal(s.tiles[i].specialStrength,2);
 for(const i of [2,8,9,10])assert.equal(s.tiles[i].specialStrength,6);
 assert.equal(s.tiles[0].linkedEnemy,0);assert.equal(s.tiles[1].effectFortified,true);
 assert.throws(()=>card.validateBoardComponent({...e,includeLinked:'true'}),/includeLinked/);
});

test('Kiln Breaker dispels enemy veil only on removing the anchor; locked and unrelated markers remain protected',async()=>{
 const s=setup(),e=specimen('destroyTiles',{collectResources:false,resolveMatches:true,includeEnemyInvisibility:true},{tileKind:'special',owner:'enemy',includeFortified:true});
 Object.assign(s.tiles[0],{enemyVeilOwner:0,effectFortified:true});
 Object.assign(s.tiles[1],{enemyVeilOwner:0,locked:true});
 Object.assign(s.tiles[2],{corvinVeilOwner:0});
 Object.assign(s.tiles[3],{enemyVeilOwner:0,towerBrazier:true});
 assert.equal((await s.run(e)).changed,1);assert.equal(s.tiles[0].effectFortified,false);assert.equal(s.enemies[0].enemyVeilExpires,5);
 for(let x=1;x<=3;x++)assert.equal((await s.run(e,'player',[{x,y:0}])).changed,0);
 assert.equal((await s.run(e)).changed,1);assert.equal(s.tiles[0],null);assert.equal(s.enemies[0].enemyVeilExpires,undefined);
});
test('Stonebinding and Corrosive Reagent opt into enemy-linked targets across mastery levels',async()=>{
 const d=require('../content/three-star-redesign-drafts.json');
 for(const id of ['stonebinding-rune','catalytic-distillation']){
  const p=d.flatMap(a=>a.powers).find(p=>p.id===id);
  for(const l of p.levels)assert.equal(l.effects.find(e=>e.component===(id==='stonebinding-rune'?'lockTiles':'dampenSpecials')).includeLinked,true);
 }
 const s=setup(),e=specimen('lockTiles',{includeLinked:true},{includeFortified:true});
 Object.assign(s.tiles[0],{special:'attack',specialOwner:'enemy',linkedEnemy:0,specialStrength:3});
 assert.equal((await s.run(e)).changed,1);assert.equal(s.tiles[0].locked,true);assert.equal(s.tiles[0].linkedEnemy,0);
});

test('Stonebinding pauses a stripped enemy countdown until an unlock effect releases it',async()=>{
 const s=setup(),ledger=require('../enemy-powers.js').createStatusLedger(),owner=s.enemies[0];
 owner.hp=10;
 const t=s.tiles[0];Object.assign(t,{monsterCountdownName:'Charge',effectFortified:true});
 ledger.add({owner,target:t,kind:'countdown',duration:3});
 s.installLedger(ledger);
 const roster=require('../content/three-star-redesign-drafts.json');
 const rune=roster.find(c=>c.spriteKey==='soma').powers.find(p=>p.id==='stonebinding-rune').levels[0].effects[0];
 assert.ok(!s.plan(rune).includes(t));
 await ledger.advance();assert.equal(ledger.active('countdown',t)[0].remaining,2);
 t.effectFortified=false;
 assert.ok(s.plan(rune).includes(t));await s.run(rune);
 assert.equal(t.lockStyle,'stone');assert.equal(t.locked,true);
 await ledger.advance();assert.equal(ledger.active('countdown',t)[0].remaining,2);
 assert.equal(s.tileEffect(t,{type:'fortify'}),false);
 const unlock={component:'unlockTiles',pattern:{center:'selected',centers:1,offsets:[{x:0,y:0}]},filter:{tileKind:'anyEligible',owner:'any',special:'any',includeLocked:true,includeFortified:true}};
 await s.run(unlock);assert.equal(t.locked,false);
 await ledger.advance();assert.equal(ledger.active('countdown',t)[0].remaining,1);
 assert.equal(s.tileEffect(t,{type:'fortify'}),true);
 assert.equal(s.tileEffect(t,{type:'lock'}),false);
});

test('Turncoat Gambit captures eligible linked red Attack tiles at every mastery without changing strength or color',async()=>{
 const power=require('../content/three-star-redesign-drafts.json').find(c=>c.spriteKey==='nacre-of-reeds').powers.find(p=>p.id==='turncoat-gambit');
 for(const mastery of power.levels){
  const s=setup(),e=mastery.effects[0],center={x:5,y:1};
  const target=s.tiles[13];
  Object.assign(target,{v:0,special:'attack',specialOwner:'enemy',specialStrength:7,linkedEnemy:0,independent:false});
  const independent=s.tiles[12];
  Object.assign(independent,{v:2,special:'attack',specialOwner:'enemy',specialStrength:3,linkedEnemy:null,independent:true});
  for(const [index,extra] of [[14,{locked:true}],[5,{effectFortified:true}],[21,{special:'defense'}],[4,{special:'energy'}],[6,{specialOwner:'player'}],[20,{threeStarStatus:{}}]]){
   Object.assign(s.tiles[index],{special:'attack',specialOwner:'enemy',specialStrength:4,linkedEnemy:1,...extra});
  }
  assert.equal(mastery.cost,7);
  assert.equal(e.includeLinked,true);
  assert.deepEqual(plain(s.plan(e,'player',[center]).map(t=>t.id).sort((a,b)=>a-b)),[13,14]);
  assert.equal((await s.run(e,'player',[center])).changed,2);
  assert.deepEqual([target.v,target.special,target.specialOwner,target.specialStrength,target.linkedEnemy,target.independent],[0,'attack','player',7,null,false]);
  assert.deepEqual([independent.specialOwner,independent.specialStrength,independent.independent],['player',3,false]);
  for(const index of [14,5,21,4,6,20])assert.equal(s.tiles[index].linkedEnemy,1);
  assert.equal((await s.run(e,'player',[center])).changed,0);
  assert.equal(s.calls.length,0,'conversion is not an immediate attack or cascade');
 }
});
test('linked capture is opt-in; other flips and hostile directions are unchanged',async()=>{
 const s=setup();
 Object.assign(s.tiles[13],{special:'attack',specialOwner:'enemy',specialStrength:5,linkedEnemy:0});
 const e=specimen('flipSpecials',{owner:'ally'},{tileKind:'special',owner:'enemy',special:'attack'});
 const center=[{x:5,y:1}];
 assert.equal((await s.run(e,'player',center)).changed,0);
 assert.equal((await s.run({...e,includeLinked:false},'player',center)).changed,0);
 assert.throws(()=>card.validateBoardComponent({...e,includeLinked:'true'}),/Invalid includeLinked/);
 assert.equal((await s.run({...e,includeLinked:true,owner:'enemy'},'player',center)).changed,0);
 assert.equal((await s.run({...e,includeLinked:true},'player',center)).changed,1);
 assert.equal(s.tiles[13].linkedEnemy,null);
});
