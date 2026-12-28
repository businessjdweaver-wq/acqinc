const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(__dirname+'/combat49.html','utf8');
const section=(a,b)=>{const start=source.indexOf(a),end=source.indexOf(b,start+1);assert.ok(start>=0&&end>start);return source.slice(start,end);};
const runtime=section('async function applyCardPattern(', '/* Phase 2E1: shared status adapter')+
 section('function chooseCardPatternCenter(', 'let tileDevMode=')+
 section('function unlockTiles(', "document.addEventListener('change'")+
 section('function cancelTarget(', 'function astralSwapEligible(');
function fixture(name='Sable',lv=4){
 const classes=()=>({classList:{set:new Set(),add(...a){a.forEach(x=>this.set.add(x));},remove(...a){a.forEach(x=>this.set.delete(x));}}});
 const tiles=Array.from({length:64},(_,i)=>({r:i>>3,c:i%8,locked:false,el:classes()}));
 const els={targetPanel:classes(),targetText:classes()},events=[],damage=[],healing=[];
 const ctx=vm.createContext({tiles,pendingCardPattern:null,busy:false,ended:false,side:'player',groveMode:false,
  newHeroTypes:new Set(),energy:[0,0,0,20,0,0,20],$:id=>els[id],say(){},banner(){},paint(){},render(){},
  monsterCountersPower:()=>false,wait:async()=>{},damageEnemy:n=>damage.push(n),heal:n=>healing.push(n),
  emitCombatEvent:(name,data)=>events.push([name,data.count]),clearThreeStarPick(){},ashenBrigadeTarget:false,
  merrixLightningTarget:null,supportTarget:null,backgroundTarget:null,convertTarget:null,lineTarget:null,target:null});
 for(const name of ['card-mechanics.js','character-catalog.js'])vm.runInContext(fs.readFileSync(__dirname+'/'+name,'utf8'),ctx);
 ctx.CARD_MECHANICS=ctx.RQCardMechanics;
 const power=ctx.RQCharacterCatalog.characters.find(c=>c.name.startsWith(name)).powers[1];
 ctx.party=[{powers:[power],hp:100}];ctx.cost=()=>power[2];
 vm.runInContext(runtime,ctx);
 const config={...power[5],...power[5].patternLevels[lv-1]};
 return {ctx,tiles,els,events,damage,healing,config,power};
}
test('L4 overlapping crosses unlock only explicitly selected union, once and with one energy debit',async()=>{
 const {ctx,tiles,events,damage,config,power}=fixture();
 const first=tiles[18],second=tiles[26],hiddenOffset=tiles[20];
 for(const t of [first,second,tiles[17],tiles[34],hiddenOffset])t.locked=true;
 ctx.chooseCardPatternCenter(config,'player',{i:0,j:0});
 await ctx.commitCardPatternCenter(first);
 assert.equal(ctx.energy[power[1]],20);assert.ok(first.locked);
 assert.ok(first.el.classList.set.has('charge-preview-origin'));
 assert.equal(await ctx.commitCardPatternCenter(first),false);
 await ctx.commitCardPatternCenter(second);
 assert.equal(ctx.energy[power[1]],16);assert.equal(hiddenOffset.locked,true);
 for(const i of [18,26,17,34])assert.equal(tiles[i].locked,false);
 assert.deepEqual(events,[['tile-unlocked',4]]);assert.deepEqual(damage,[48]);
 assert.ok(tiles.every(t=>t.el.classList.set.size===0));
});
test('cancelling after first center clears highlights and spends nothing',async()=>{
 const {ctx,tiles,config,power}=fixture();tiles[18].locked=true;
 ctx.chooseCardPatternCenter(config,'player',{i:0,j:0});await ctx.commitCardPatternCenter(tiles[18]);ctx.cancelTarget();
 assert.equal(ctx.pendingCardPattern,null);assert.equal(ctx.energy[power[1]],20);assert.ok(tiles[18].locked);
 assert.ok(tiles.every(t=>t.el.classList.set.size===0));
});
test('L2 selects two single tiles, while L1/L3 still need only one center',async()=>{
 for(const lv of [1,2,3]){
  const {ctx,tiles,config,power,damage}=fixture('Sable',lv);
  tiles[0].locked=tiles[63].locked=tiles[2].locked=true;
  ctx.chooseCardPatternCenter(config,'player',{i:0,j:0});await ctx.commitCardPatternCenter(tiles[0]);
  if(lv===2){assert.equal(ctx.energy[3],20);await ctx.commitCardPatternCenter(tiles[63]);assert.equal(tiles[63].locked,false);}
  else assert.equal(tiles[63].locked,true);
  assert.equal(ctx.energy[power[1]],16);assert.ok(tiles[2].locked);assert.deepEqual(damage,[lv===2?16:lv===1?6:10]);
 }
});
test('Nessa shares the two-center rule and heals only for actual releases',async()=>{
 const {ctx,tiles,config,power,healing}=fixture('Nessa',4);
 tiles[0].locked=true;tiles[63].locked=true;
 ctx.chooseCardPatternCenter(config,'player',{i:0,j:0});await ctx.commitCardPatternCenter(tiles[0]);await ctx.commitCardPatternCenter(tiles[63]);
 assert.equal(ctx.energy[power[1]],15);assert.deepEqual(healing,[16]);
});
