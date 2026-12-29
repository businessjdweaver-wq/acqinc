const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, 'combat49.html'), 'utf8');
function section(start,end) {
  const a=source.indexOf(start), b=source.indexOf(end,a);
  assert.ok(a>=0&&b>a);
  return source.slice(a,b);
}
const holdSource=section('let defeatedEnemyVisualHold=null;', 'function preserveDefeatedEnemySprite');
const lineupSource=section('function livingEnemyLineup()', '// Undertow stores');
const layoutSource=section('let encounterSpriteCamera=null,', 'let spriteLayoutObserver=null;');
function harness(storeMode=true,adaptive=false){
  let pending=[], renders=0, nodes=[];
  const style=()=>({setProperty(k,v){this[k]=v;}});
  function figure(id,enemy,front){
    const img={naturalWidth:60,naturalHeight:100,complete:true,style:style()};
    const classes=new Set(['sprite-figure',...(enemy?['sprite-enemy']:[]),...(front?['sprite-front']:[])]);
    return {dataset:enemy?{spriteEnemy:String(id)}:{spriteHero:String(id)},style:style(),
      classList:{contains:k=>classes.has(k)},querySelector:()=>img,querySelectorAll:()=>[]};
  }
  const stage={clientWidth:1000,hidden:false,style:style(),querySelectorAll(sel){return nodes.filter(n=>n.classList.contains('sprite-enemy')===!sel.includes(':not'));},
    querySelector(){return nodes.find(n=>n.dataset.spriteHero!==undefined&&n.classList.contains('sprite-front'));}};
  const ctx=vm.createContext({enemies:[{hp:50},{hp:50},{hp:50}],enemyOrder:[2,1,0],party:[{name:'Hero'}],
    targetable:e=>e.hp>0&&!e.away,setTimeout:fn=>pending.push(fn),render:()=>{renders++;draw();},
    document:{getElementById:()=>stage},spritePreviewEnabled:true,storeMode,sandboxEnemyParty:adaptive?{ai:'monster'}:null,
    RQContentRegistry:{creatureSizeMultiplier:()=>1,creatureSizeScales:{small:.7}},activeTransformation:()=>null,silhouette:()=>null,
    spriteLab:{enabled:false},pairGap:()=>20,merrixPlantVisuals:()=>{},spriteLabReportUpdate:()=>{}});
  vm.runInContext(holdSource+lineupSource+layoutSource,ctx);
  const run=expr=>vm.runInContext(expr,ctx);
  function draw(){
    const ranks=Array.from(run('visualEnemyLineup()'));
    nodes=[figure(0,false,true),...ranks.slice().reverse().map(id=>figure(id,true,id===ranks[0]))];
    run('layoutPixelSpriteStage()');
  }
  function ko(id){run('holdEnemyVisualFormation('+id+')');ctx.enemies[id].hp=0;draw();}
  const heights=()=>Object.fromEntries(nodes.filter(n=>n.dataset.spriteEnemy!==undefined).map(n=>[n.dataset.spriteEnemy,parseFloat(n.style.height)]));
  const flush=()=>{for(const fn of pending.splice(0))fn();};
  return {ctx,run,draw,ko,heights,flush,get renders(){return renders;}};
}
for(const removed of [0,1,2])test('merchant rank compacts after KO of rank '+removed,()=>{
 const h=harness();h.draw();assert.deepEqual(h.heights(),{0:115,1:78.2,2:57.5});
 h.ko(removed);assert.deepEqual(h.heights(),{0:115,1:78.2,2:57.5});
 h.flush();const survivors=[0,1,2].filter(id=>id!==removed);
 assert.equal(h.heights()[survivors[0]],115);
 assert.equal(h.heights()[survivors[1]],78.2);
 assert.equal(h.renders,1);
});
test('consecutive KOs retain the original visual lineup until the final hold expires',()=>{
 const h=harness();h.draw();h.ko(0);h.ko(1);
 assert.deepEqual(Array.from(h.run('visualEnemyLineup()')),[0,1,2]);
 h.flush();assert.deepEqual(h.heights(),{2:115});assert.equal(h.renders,1);
});
test('adaptive creature layout promotes surviving rank using the encounter camera',()=>{
 const h=harness(false,true);h.draw();const before=h.heights();h.ko(0);h.flush();
 const after=h.heights();assert.equal(after[1],before[0]);assert.equal(after[2],before[1]);
});
test('stage signature, sprite nodes and front marker use the same visual lineup',()=>{
 const render=section('function renderPixelSpriteStage()', 'function render(){');
 assert.match(render,/const enemyVisualRanks=visualEnemyLineup\(\)/);
 assert.equal((render.match(/enemyVisualRanks\.slice\(\)\.reverse\(\)/g)||[]).length,2);
 assert.match(render,/enemyVisualRanks\[0\]===i/);
});
