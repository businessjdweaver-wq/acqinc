const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync(__dirname+'/combat49.html','utf8');
const css=fs.readFileSync(__dirname+'/paper-kingdom.css','utf8');
const snippet=source.slice(source.indexOf('function woodlandSpriteFrame('),source.indexOf('function layoutPixelSpriteStage(){'));
const ctx=vm.createContext({silhouette:img=>img?.shape||null,merrixPlantVisuals:()=>{}});
vm.runInContext(snippet,ctx);
const frame=(width,rank,size=1,bounds={width:55,height:100},down=false,solo=false)=>ctx.woodlandSpriteFrame(width,142,rank,size,bounds,down,solo);
test('front rank is cropped and grounded; rear ranks retain full silhouette at distinct locations',()=>{
 for(const width of [320,390,768]){
  const a=frame(width,0),b=frame(width,1),c=frame(width,2);
  assert.equal(a.close,true);assert.equal(b.close,false);assert.equal(c.close,false);
  assert.ok(a.scale>b.scale&&b.scale>=c.scale);
  assert.ok(a.left+a.width/2>b.left+b.width/2&&b.left+b.width/2>c.left+c.width/2);
  assert.ok(Math.abs(a.top+a.height-142)<.001);
  for(const f of [a,b,c])assert.ok(f.left>=0&&f.left+f.width<=width/2+.001&&f.top>=0&&f.top+f.height<=142+.001);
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
 assert.ok(enemy.classList.contains('rq-woodland-close'));assert.ok(!rear.classList.contains('rq-woodland-close'));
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
