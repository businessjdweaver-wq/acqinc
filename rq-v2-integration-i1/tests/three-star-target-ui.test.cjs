const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const html=fs.readFileSync(require('node:path').join(__dirname,'../combat49.html'),'utf8');
function block(a,b){const start=html.indexOf(a),end=html.indexOf(b,start);assert.ok(start>=0&&end>start);return html.slice(start,end);}
function fixture(){
 const element=()=>{const names=new Set();return {dataset:{},style:{},textContent:'',classList:{add:(...v)=>v.forEach(x=>names.add(x)),remove:(...v)=>v.forEach(x=>names.delete(x)),contains:x=>names.has(x),toggle:(x,v)=>v?names.add(x):names.delete(x)}}};
 const nodes={},$=id=>nodes[id]||=element(),tiles=Array.from({length:6},(_,id)=>({id,el:element(),locked:id===5}));
 const handlers={},messages=[],timers=new Map();let seq=0;
 const board={addEventListener:(name,fn)=>handlers[name]=fn,setPointerCapture(){}};
 const c=vm.createContext({$,tiles,board,console,say:v=>messages.push(v),syncInlineTargetControls:()=>{$('inlineTargetText').textContent=$('targetText').textContent;$('inlineTargetText').classList.toggle('hidden',$('targetPanel').classList.contains('hidden'));},threeStarPick:null,side:'player',busy:true,ended:false,enemyTarget:null,tileDevMode:false,pendingCardPattern:null,boardPowerTargetActive:()=>!!c.threeStarPick, isInspectableSpecial:t=>t.locked,openSpecialTileModal:t=>messages.push('inspect '+t.id),setTimeout:fn=>{timers.set(++seq,fn);return seq;},clearTimeout:id=>timers.delete(id),pick:t=>c.resolveThreeStarTile(t),target:null,convertTarget:null,lineTarget:null,backgroundTarget:null,selected:null,playerMove:()=>assert.fail('target dragged into swap')});
 vm.runInContext(block('function clearThreeStarPick(){','// Modular effects use').replace('function clearThreeStarPick(){','function clearThreeStarPick(){'),c); // UI helper precedes clear
 vm.runInContext(block('function updateThreeStarTargetUI(){','function clearThreeStarPick(){'),c);
 vm.runInContext(block('let swipeGesture=null,suppressSwipeClick=false;','function isInspectableSpecial(t)')+block('function cancelSpecialHold(){','let pendingCardPattern=null;').replace("function tileAtPointerEvent(e){const el=e.target.closest?.('.tile');return el?tiles.find(t=>t&&t.el===el):null;}","function tileAtPointerEvent(e){return e.tile;}"),c);
 const event=(t,x=0)=>({tile:t,pointerId:1,isPrimary:true,button:0,clientX:x,clientY:0,preventDefault(){},stopPropagation(){}});
 const tap=t=>{handlers.pointerdown(event(t));handlers.pointerup(event(t));};
 return {c,tiles,$,handlers,messages,timers,event,tap};
}
test('three-star targeting highlights distinct picks, rejects repeat and cancels without effects',async()=>{
 const {c,tiles,$,tap,messages}=fixture();
 const eligible=t=>!t.locked; const p=c.chooseThreeStarTile('Choose tile 1 of 4 to lock',eligible);
 assert.equal($('inlineTargetText').textContent,'Choose tile 1 of 4 to lock');assert.equal(tiles.filter(t=>t.el.classList.contains('rq-target-eligible')).length,5);
 tap(tiles[0]);assert.equal(await p,tiles[0]);
 const next=c.chooseThreeStarTile('Choose tile 2 of 4 to lock',eligible,[tiles[0]]);
 assert.ok(tiles[0].el.classList.contains('rq-target-chosen'));tap(tiles[0]);assert.match(messages.at(-1),/ineligible/);assert.equal(c.threeStarPick.chosen.length,1);
 c.clearThreeStarPick();assert.equal(await next,null);assert.ok($('inlineTargetText').classList.contains('hidden'));assert.equal(tiles.filter(t=>t.el.classList.contains('rq-target-chosen')).length,0);assert.equal(tiles.filter(t=>t.locked).length,1);
});
test('long press during selection inspects without consuming it; drag does not choose',async()=>{
 const {c,tiles,handlers,event,timers,messages,tap}=fixture();
 const p=c.chooseThreeStarTile('Choose tile 2 of 4 to lock',t=>!t.locked,[tiles[0]]);
 const pending=c.threeStarPick;handlers.pointerdown(event(tiles[5]));const timer=[...timers.values()].at(-1);timer();handlers.pointerup(event(tiles[5]));assert.equal(c.threeStarPick,pending);assert.equal(messages.at(-1),'inspect 5');
 handlers.pointerdown(event(tiles[2]));handlers.pointermove(event(tiles[2],35));handlers.pointerup(event(tiles[2],35));assert.equal(c.threeStarPick,pending);tap(tiles[2]);assert.equal(await p,tiles[2]);
});
test('monster countdown uses its live ledger owner, remaining and damage, not an opaque tile label',()=>{
 const {c,tiles,$}=fixture();
 const t=tiles[5];t.el.dataset.monsterCountdown='2';t.monsterCountdownName='Siege Charge';
 c.monsterStatusLedger={active:()=>[{owner:{name:'Ironback Beetle'},amount:55,remaining:2}]};
 vm.runInContext(block('function breakableLock(t)','function unlockTiles(list)')+block('function isInspectableSpecial(t){','function dismissSpecialTileModal()')+block('function openSpecialTileModal(t){','const encounterInstructions='),c);c.isAshenFire=()=>false;
 c.openSpecialTileModal(t);assert.match($('specialTileModalTitle').textContent,/Siege Charge · Ironback Beetle/);assert.match($('specialTileModalBody').textContent,/2 enemy turn.*55 incoming damage.*lock pauses/);
});
