const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync(__dirname+'/combat49.html','utf8');
const css=fs.readFileSync(__dirname+'/paper-kingdom.css','utf8');
const snippet=source.slice(source.indexOf('const woodlandGrowthByNode='),source.indexOf('function layoutPixelSpriteStage(){'));
const ctx=vm.createContext({silhouette:img=>img?.shape||null,merrixPlantVisuals:()=>{}});
vm.runInContext(snippet,ctx);
const frame=(width,rank,size=1,bounds={width:55,height:100},down=false,solo=false,enlargement=1)=>ctx.woodlandSpriteFrame(width,142,rank,size,bounds,down,solo,enlargement);
test('all upright ranks are grounded and torso-framed at distinct head locations',()=>{
 for(const width of [320,390,768]){
  const a=frame(width,0),b=frame(width,1),c=frame(width,2);
  assert.equal(a.close,true);assert.equal(b.close,true);assert.equal(c.close,true);
  assert.ok(a.scale>b.scale&&b.scale>=c.scale);
  assert.ok(a.left+a.width/2>b.left+b.width/2&&b.left+b.width/2>c.left+c.width/2);
  assert.ok(Math.abs(a.top+a.height-142)<.001);
  for(const f of [a,b,c]){assert.ok(f.left>=-f.width*.28-.001&&f.left+f.width<=width/2+.001&&f.top>=0);assert.ok(Math.abs(f.top+f.height-142)<.001);}
  assert.ok(b.scale/a.scale>=.80&&c.scale/a.scale>=.70);
 }
});
test('wide creatures and fallen combatants are not torso cropped',()=>{
 assert.equal(frame(390,0,1,{width:130,height:65}).close,false);
 assert.equal(frame(390,0,1,undefined,true).close,false);
 assert.ok(frame(390,0,1.2).scale>=frame(390,0,.8).scale);
});
test('layout promotes remaining enemies, mirrors positions, and clips actual opaque bounds',()=>{
 const style=()=>({setProperty(k,v){this[k]=v;}});
 function node(front){
  const classes=new Set(front?['sprite-front']:[]);
  const img={naturalWidth:70,naturalHeight:120,style:style(),shape:{w:70,h:120,rows:Array.from({length:120},(_,i)=>i>=10&&i<110?[5,59]:null)}};
  return {img,style:style(),classList:{contains:k=>classes.has(k),toggle:(k,v)=>v?classes.add(k):classes.delete(k)},querySelector:()=>img,querySelectorAll:()=>[]};
 }
 const hero=node(true),rear=node(false),enemy=node(true),stage={style:style()};
 const layout=(nodes)=>ctx.layoutWoodlandSpriteStage(stage,[{nodes:[hero],forward:1},{nodes,forward:-1}],390,()=>1);
 layout([rear,enemy]);
 assert.ok(enemy.classList.contains('rq-woodland-close'));assert.ok(rear.classList.contains('rq-woodland-close'));
 assert.ok(parseFloat(enemy.style.left)>=195);assert.ok(parseFloat(hero.style.left)<195);
 const oldScale=parseFloat(rear.img.style.height);rear.classList.toggle('sprite-front',true);layout([rear]);
 assert.ok(rear.classList.contains('rq-woodland-close'));assert.ok(parseFloat(rear.img.style.height)>oldScale);
 assert.match(rear.img.style['clip-path'],/^inset\(/);
});
test('camera is Woodland-only and overlays retain contrast and semantic targeting legend',()=>{
 assert.match(source,/dataset.rqTheme==='paper'&&!spriteLab.enabled/);
 assert.match(source,/Pattern key: gold dot = selected tile; red = affected tiles/);
 const phase4=css.slice(css.indexOf('Woodland phase 4'));
 assert.match(phase4,/\.rq-launcher-power\.ready\s*\{[^}]*#b6cdbb/);
 assert.match(phase4,/\.strength-details\s*\{[^}]*var\(--wood-modal\)/);
 assert.match(phase4,/\.combat-health-unit\.front \.hp \{outline:1px solid #c4d6c5/);
});

test('enlargement bypasses former 122% cap for upright sprites without moving stage or teammates',()=>{
 const normal=frame(390,0),larger=frame(390,0,1,undefined,false,false,1.5);
 assert.ok(Math.abs(larger.scale/normal.scale-1.5)<.001);
 assert.ok(larger.width>normal.width&&larger.height>normal.height);
 assert.equal(larger.top+larger.height,142);
 assert.ok(larger.top>=0);
 const wide={width:130,height:65},full=frame(390,0,1,wide,false,false,1.5);
 assert.equal(full.close,false);
 assert.ok(Math.abs(full.height-full.scale*wide.height)<.001);
});
test('identical opponents mirror the same placement and animate only changed enlargement',()=>{
 const style=()=>({setProperty(k,v){this[k]=v;}});
 const make=(front)=>{const img={naturalWidth:55,naturalHeight:100,style:style(),animations:[],animate(k,o){this.animations.push({k,o});}};const set=new Set(front?['sprite-front']:[]);
  return {img,style:style(),classList:{contains:k=>set.has(k),toggle:(k,v)=>v?set.add(k):set.delete(k)},querySelector:()=>img,querySelectorAll:()=>[]};
 };
 const heroes=[make(false),make(false),make(true)],enemies=[make(false),make(false),make(true)];
 const stage={style:style()},width=390;let grow=1;
 ctx.window={matchMedia:()=>({matches:false})};
 const draw=()=>ctx.layoutWoodlandSpriteStage(stage,[{nodes:heroes,forward:1},{nodes:enemies,forward:-1}],width,()=>1,n=>n===heroes[2]?grow:1);
 draw();const dims=n=>[n.style.left,n.style.top,n.style.width,n.style.height];
 for(let i=0;i<3;i++){
  assert.equal(heroes[i].style.width,enemies[i].style.width);
  assert.ok(Math.abs(parseFloat(heroes[i].style.left)+parseFloat(enemies[i].style.left)+parseFloat(heroes[i].style.width)-width)<.001);
 }
 const unaffected=[...heroes.slice(0,2),...enemies].map(dims);
 grow=1.5;draw();assert.deepEqual([...heroes.slice(0,2),...enemies].map(dims),unaffected);
 assert.equal(stage.style.height,'142px');assert.ok(heroes[2].classList.contains('rq-woodland-enlarged'));
 assert.equal(heroes[2].img.animations.length,1);draw();assert.equal(heroes[2].img.animations.length,1);
 grow=1;draw();assert.equal(heroes[2].img.animations.length,2);
 ctx.window={matchMedia:()=>({matches:true})};grow=1.5;draw();assert.equal(heroes[2].img.animations.length,2);
});
