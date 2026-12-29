const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync(__dirname+'/combat49.html','utf8');
const css=fs.readFileSync(__dirname+'/paper-kingdom.css','utf8');
const snippet=source.slice(source.indexOf('const woodlandGrowthByNode='),source.indexOf('function layoutPixelSpriteStage(){'));
const ctx=vm.createContext({RQContentRegistry:require('./content/registry'),silhouette:img=>img?.shape||null,merrixPlantVisuals:()=>{}});
vm.runInContext(snippet,ctx);
const frame=(width,rank,size=1,bounds={width:55,height:100},down=false,solo=false,enlargement=1)=>ctx.woodlandSpriteFrame(width,142,rank,size,bounds,down,solo,enlargement);
test('front portrait is grounded and supporting ranks are raised at phone widths',()=>{
 for(const width of [320,375,390,430]){
  const a=frame(width,0),b=frame(width,1),c=frame(width,2);
  assert.equal(a.close,true);assert.equal(b.close,true);assert.equal(c.close,true);
  assert.ok(a.scale>b.scale&&b.scale>=c.scale);
  assert.ok(a.left+a.width/2>c.left+c.width/2&&c.left+c.width/2>b.left+b.width/2);
  assert.ok(Math.abs(a.top+a.height-142)<.001);
  for(const f of [a,b,c]){assert.ok(f.left>=-f.width*.28-.001&&f.left+f.width<=width/2+.001&&f.top>=0);assert.ok(f.top+f.height<=142+.001);}
  assert.ok(Math.abs(b.scale/a.scale-.65)<.000001);
  assert.ok(Math.abs(c.scale/a.scale-.45)<.000001);
  assert.ok(b.left>=-b.width*.25-.001&&c.left>=0);
  assert.ok(b.left+b.width*.35>=-.001);
  assert.ok(b.top<a.top&&c.top<a.top);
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
 assert.ok(rear.classList.contains('rq-depth-mid'));
 assert.ok(parseFloat(enemy.style.left)>=195);assert.ok(parseFloat(hero.style.left)<195);
 const oldScale=parseFloat(rear.img.style.height);rear.classList.toggle('sprite-front',true);layout([rear]);
 assert.ok(rear.classList.contains('rq-woodland-close'));assert.ok(!rear.classList.contains('rq-depth-mid'));assert.ok(!rear.classList.contains('rq-depth-rear'));assert.ok(parseFloat(rear.img.style.height)>oldScale);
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
 assert.ok(Math.abs(full.scale/frame(390,0,1,wide).scale-1.5)<.001);
 assert.equal(full.height,Math.min(142,full.scale*wide.height)); // oversized full-body art is cropped, not resized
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
 assert.equal(stage.style.height,'220px');assert.ok(heroes[2].classList.contains('rq-woodland-enlarged'));
 assert.equal(heroes[2].img.animations.length,1);draw();assert.equal(heroes[2].img.animations.length,1);
 grow=1;draw();assert.equal(heroes[2].img.animations.length,2);
 ctx.window={matchMedia:()=>({matches:true})};grow=1.5;draw();assert.equal(heroes[2].img.animations.length,2);
});

test('portrait placement seeks visible faces at 320–430 px and desktop keeps the same focal width',()=>{
 const style=()=>({setProperty(k,v){this[k]=v;}});
 const make=(front)=>{const img={naturalWidth:70,naturalHeight:100,style:style(),shape:{w:70,h:100,rows:Array.from({length:100},(_,i)=>i<40?[12,57]:[4,65])}};
 return {img,style:style(),classList:{contains:k=>k==='sprite-front'&&front,toggle(){}},querySelector:()=>img,querySelectorAll:()=>[]};};
 const draw=(w)=>{
  const nodes=[make(false),make(false),make(true)],foes=[make(false),make(false),make(true)],stage={style:style()};
  ctx.layoutWoodlandSpriteStage(stage,[{nodes,forward:1},{nodes:foes,forward:-1}],w,()=>1);
  return {nodes,foes,height:parseFloat(stage.style.height)};
 };
 for(const w of [320,375,390,430]){
  const {nodes,foes,height}=draw(w);
  const [back,mid,front]=nodes;
  assert.ok(parseFloat(back.style.top)<parseFloat(front.style.top));
  assert.ok(parseFloat(mid.style.top)<parseFloat(front.style.top));
  assert.ok(Math.abs(parseFloat(front.style.top)+parseFloat(front.style.height)-height)<.001);
  assert.ok(height<=220&&height>=198);
  for(let i=0;i<3;i++)assert.ok(Math.abs(parseFloat(nodes[i].style.left)+parseFloat(foes[i].style.left)+parseFloat(nodes[i].style.width)-w)<.001);
 }
 const mobile=draw(430),desktop=draw(1200);
 assert.equal(mobile.height,desktop.height);
 for(let i=0;i<3;i++){
  assert.equal(mobile.nodes[i].style.width,desktop.nodes[i].style.width);
  assert.ok(Math.abs(parseFloat(desktop.nodes[i].style.left)-parseFloat(mobile.nodes[i].style.left)-(1200-430)/2)<.001);
 }
});
test('head visibility scorer distinguishes occluded and clear rear portraits',()=>{
 const bounds={width:50,height:100,headCenter:.5,faceY:.34},frame={left:10,top:0,scale:1,width:50,height:100,close:true};
 const layer={bounds,frame,shape:null,forward:1,x:0,y:0,count:3};
 const blocked={...layer,frame:{...frame,left:20}};
 const adjusted=ctx.woodlandPlaceRear(layer,[blocked],195,176,2);
 assert.ok(ctx.woodlandFaceVisibility({...layer,frame:adjusted},[blocked],195)>=ctx.woodlandFaceVisibility(layer,[blocked],195));
 assert.equal(ctx.woodlandFaceVisibility(layer,[],195),1);
});

test('rank reduction is exact for upright and wide silhouettes, including width-limited portraits',()=>{
 for(const width of [320,375,390,430])for(const bounds of [{width:55,height:100},{width:96,height:100},{width:130,height:65}]){
  for(const size of [.7,1,1.3]){
   const [a,b,c]=[0,1,2].map(rank=>frame(width,rank,size,bounds));
   assert.ok(Math.abs(b.scale/a.scale-.65)<.000001);
   assert.ok(Math.abs(c.scale/a.scale-.45)<.000001);
   for(const f of [a,b,c]){
    assert.ok(f.left+f.clipStart>=-1e-8);
    assert.ok(f.left+f.width-f.clipEnd<=width/2+1e-8);
    assert.ok(f.width-f.clipStart-f.clipEnd>0);
   }
   if(a.close)for(const rank of [1,2]){
    const normal=frame(width,rank,size,bounds),grown=frame(width,rank,size,bounds,false,false,1.5);
    assert.ok(Math.abs(grown.scale/normal.scale-1.5)<.000001);
   }
  }
 }
});

test('actual Rusk and scavenger silhouette bounds preserve native sizes at every mobile rank',()=>{
 // Alpha >=128 bounds measured from approved clean sprite PNGs at I1.16.541.
 const actors=[
  {name:'Rusk',size:1,bounds:{width:1191,height:1196}},
  {name:'Ash Picker',size:.7,bounds:{width:1059,height:1169}},
  {name:'Smoke Stalker',size:.7,bounds:{width:1150,height:1252}},
  {name:'Scrap Hauler',size:.7,bounds:{width:1146,height:1239}}
 ];
 for(const width of [320,375,390,430]){
  const h=Math.round(Math.max(198,Math.min(220,width*.45+44)));
  const reference=ctx.woodlandCameraReference(width,h,actors);
  for(const rank of [0,1,2]){
   const frames=actors.map(({size,bounds})=>ctx.woodlandSpriteFrame(width,h,rank,size,bounds,false,false,1,3,reference));
   const fullHeights=frames.map((f,i)=>f.scale*actors[i].bounds.height);
   for(let i=1;i<actors.length;i++){
    assert.ok(Math.abs(fullHeights[i]/fullHeights[0]-.7)<1e-8);
    // Goblins now retain the whole body while Medium front ranks show a torso.
    assert.ok(Math.abs(frames[i].height/fullHeights[i]-1)<1e-8);
    assert.ok(Math.abs(frames[0].height/fullHeights[0]-(rank===0?.66:1))<1e-8);
   }
   assert.ok(Math.abs(fullHeights[0]/reference-[1,.65,.45][rank])<1e-8);
  }
 }
});
test('all six size categories preserve their full-body ratio without shrinking a Medium opponent',()=>{
 const sizes=[.35,.70,1,1.35,1.65,1.95];
 for(const width of [320,375,390,430]){
  const h=Math.round(Math.max(198,Math.min(220,width*.45+44))),bounds={width:90,height:100};
  const ref=ctx.woodlandCameraReference(width,h);
  for(const size of sizes)for(const rank of [0,1,2]){
   const a=ctx.woodlandSpriteFrame(width,h,rank,1,bounds);
   const b=ctx.woodlandSpriteFrame(width,h,rank,size,bounds);
   assert.ok(Math.abs(b.scale/a.scale-size)<1e-8);
   assert.ok(Math.abs(a.scale*bounds.height-ref*[1,.65,.45][rank])<1e-8);
   assert.ok(Math.abs(a.top+a.height-b.top-b.height)<1e-8);
   assert.ok(b.left+b.clipStart>=-1e-8);
   assert.ok(b.left+b.width-b.clipEnd<=b.innerLimit+1e-8);
   if(rank===0&&size<1)assert.ok(Math.abs(b.height-b.scale*bounds.height)<1e-8);
  }
 }
});
test('Rotting Grove wide minion never zooms the battle or breaks shared rank ground planes',()=>{
 // Opaque bounds measured directly from the approved sprite artwork.
 const vega={width:1164,height:1241},grimm={width:291,height:320},alda={width:249,height:320};
 const rootling={width:960,height:957},sporeling={width:927,height:931},thorncrawler={width:1209,height:800};
 for(const width of [320,375,390,430]){
  const h=Math.round(Math.max(198,Math.min(220,width*.45+44)));
  const heroes=[vega,grimm,alda].map(bounds=>({bounds,size:1}));
  const enemies=[{bounds:rootling,size:.7},{bounds:thorncrawler,size:1},{bounds:sporeling,size:.7}];
  const before=ctx.woodlandCameraReference(width,h,heroes);
  const after=ctx.woodlandCameraReference(width,h,[...heroes,...enemies]);
  assert.equal(after,before);
  const a=heroes.map(({bounds,size},rank)=>ctx.woodlandSpriteFrame(width,h,rank,size,bounds,false,false,1,3,after));
  const b=enemies.map(({bounds,size},rank)=>ctx.woodlandSpriteFrame(width,h,rank,size,bounds,false,false,1,3,after));
  for(let i=0;i<3;i++)assert.ok(Math.abs(a[i].top+a[i].height-b[i].top-b[i].height)<1e-8);
  assert.ok(b[1].height===b[1].scale*thorncrawler.height);
  assert.ok(width-((a[0].left+a[0].width-a[0].clipEnd)+(b[0].left+b[0].width-b[0].clipEnd))>=width*.09-1e-8);
 }
});
test('compact goblin formations leave center breathing room and move rear ranks inward',()=>{
 for(const width of [320,375,390,430]){
  const h=Math.round(Math.max(198,Math.min(220,width*.45+44))),bounds={width:1059,height:1169};
  const a=[0,1,2].map(rank=>ctx.woodlandSpriteFrame(width,h,rank,.7,bounds));
  const b=[0,1,2].map(rank=>ctx.woodlandSpriteFrame(width,h,rank,1,bounds));
  const inner=f=>f.left+f.width-f.clipEnd,center=f=>f.left+f.width/2;
  assert.ok(width-inner(a[0])-inner(b[0])>=width*.09-1e-8);
  assert.ok(center(a[0])<center(b[0]));
  assert.ok(center(a[1])>center(b[1]));
  assert.ok(center(a[2])>center(b[2]));
 }
});
test('production layout uses one camera for differently sized opposing silhouettes',()=>{
 const style=()=>({setProperty(k,v){this[k]=v;}});
 const make=(width,height,size)=>{
  const img={naturalWidth:width,naturalHeight:height,style:style()};
  const classes=new Set(['sprite-front']);
  return {size,img,style:style(),classList:{contains:k=>classes.has(k),toggle:(k,v)=>v?classes.add(k):classes.delete(k)},
   querySelector:()=>img,querySelectorAll:()=>[]};
 };
 for(const width of [320,390,430]){
  const ally=make(1191,1196,1),enemy=make(1059,1169,.7),stage={style:style()};
  const factions=[{nodes:[ally],forward:1},{nodes:[enemy],forward:-1}];
  let growth=1;
  const draw=()=>ctx.layoutWoodlandSpriteStage(stage,factions,width,n=>n.size,n=>n===enemy?growth:1);
  draw();
  const before=[ally.style.width,ally.style.height,ally.style.left,ally.style.top];
  assert.ok(Math.abs(parseFloat(enemy.img.style.height)/parseFloat(ally.img.style.height)-.7)<1e-8);
  const original=parseFloat(enemy.img.style.height);
  growth=1.5;draw();
  assert.ok(Math.abs(parseFloat(enemy.img.style.height)/original-1.5)<1e-8);
  assert.deepEqual([ally.style.width,ally.style.height,ally.style.left,ally.style.top],before);
 }
});
test('live layout crops giant and wide enemies to their side without resizing the surviving medium hero',()=>{
 const style=()=>({setProperty(k,v){this[k]=v;}});
 const make=(width,height,size,front=true)=>{
  const img={naturalWidth:width,naturalHeight:height,style:style()},classes=new Set(front?['sprite-front']:[]);
  return {size,img,style:style(),classList:{contains:k=>classes.has(k),toggle:(k,v)=>v?classes.add(k):classes.delete(k)},
    querySelector:()=>img,querySelectorAll:()=>[]};
 };
 for(const width of [320,390,430]){
  const ally=make(1164,1241,1),giant=make(1209,800,1.95),small=make(927,931,.7,false);
  const stage={style:style()},draw=nodes=>ctx.layoutWoodlandSpriteStage(stage,[{nodes:[ally],forward:1},{nodes,forward:-1}],width,n=>n.size);
  const dims=n=>[n.style.left,n.style.top,n.style.width,n.style.height,n.img.style.height];
  draw([small,giant]);
  const before=dims(ally);
  assert.ok(Math.abs(parseFloat(giant.img.style.height)/parseFloat(ally.img.style.height)-1.95)<1e-8);
  assert.ok(parseFloat(giant.style.left)>=width*.545-1e-8);
  assert.ok(parseFloat(giant.style.left)+parseFloat(giant.style.width)<=width+1e-8);
  assert.ok(parseFloat(giant.style.width)<parseFloat(giant.img.style.width));
  small.classList.toggle('sprite-front',true);
  draw([small]);
  assert.deepEqual(dims(ally),before);
 }
});
test('rank transition animates from measured former position and honors reduced motion',()=>{
 const animations=[],node={animate:(k,o)=>animations.push({k,o})},img={naturalWidth:100};
 const current={scale:1,top:50},previous={rank:1,left:25,top:5,scale:.65};
 ctx.window={matchMedia:()=>({matches:false})};
 ctx.woodlandAnimateRank(node,img,0,current,60,previous);
 assert.equal(animations.length,1);
 assert.equal(animations[0].k[0].translate,'-35px -45px');
 assert.equal(animations[0].k[0].scale,'0.65');
 ctx.woodlandAnimateRank(node,img,1,current,60,previous);
 assert.equal(animations.length,1);
 ctx.window={matchMedia:()=>({matches:true})};
 ctx.woodlandAnimateRank(node,img,0,current,60,previous);
 assert.equal(animations.length,1);
});

test('second rank is tucked toward its bottom outer corner without changing rank scale',()=>{
 for(const width of [320,375,390,430]){
  const h=Math.round(Math.max(198,Math.min(220,width*.45+44)));
  const bounds={width:70,height:100,headCenter:.55,faceY:.34};
  const front=ctx.woodlandSpriteFrame(width,h,0,1,bounds);
  const mid=ctx.woodlandSpriteFrame(width,h,1,1,bounds);
  const rear=ctx.woodlandSpriteFrame(width,h,2,1,bounds);
  assert.ok(mid.left<=width*.075);
  assert.ok(mid.top>rear.top);
  assert.ok(mid.top+mid.height<=h);
  const layer={bounds,frame:mid,shape:null,forward:1,x:0,y:0,count:3};
  const placed=ctx.woodlandPlaceRear(layer,[{...layer,frame:front}],width/2,h,1);
  assert.ok(placed.left<=width*.075+.001);
  assert.ok(placed.top>=mid.top-10-.001);
  assert.ok(placed.top+placed.height<=h+.001);
  assert.equal(placed.scale,mid.scale);
  assert.ok(Math.abs(mid.scale/front.scale-.65)<.000001);
  assert.ok(Math.abs(rear.scale/front.scale-.45)<.000001);
 }
 assert.match(css,/html\[data-rq-theme="paper"\] #game #spriteStage \.sprite-figure\.sprite-front:not\(\.sprite-down\)\s*\{\s*filter:drop-shadow/);
});

test('taller mobile camera allows only rank two to crop at the outer edge and keeps face band inside',()=>{
 for(const width of [320,375,390,430]){
  const height=Math.round(Math.max(198,Math.min(220,width*.45+44)));
  const bounds={width:70,height:100,headCenter:.6,faceY:.34};
  const front=ctx.woodlandSpriteFrame(width,height,0,1,bounds);
  const mid=ctx.woodlandSpriteFrame(width,height,1,1,bounds);
  const rear=ctx.woodlandSpriteFrame(width,height,2,1,bounds);
  assert.ok(mid.left<0&&mid.left>=-mid.width*.25-.001);
  assert.ok(mid.left+(.6-.15)*mid.width>=0);
  assert.ok(mid.top>rear.top+15);
  assert.ok(front.left>=0&&rear.left>=0);
  assert.equal(front.top+front.height,height);
 }
});

test('rank three is tucked inward and behind rank two at phone widths, with visible faces',()=>{
 for(const width of [320,375,390,430]){
  const h=Math.round(Math.max(198,Math.min(220,width*.45+44)));
  const bounds={width:70,height:100,headCenter:.6,faceY:.34};
  const layer=rank=>({bounds,frame:ctx.woodlandSpriteFrame(width,h,rank,1,bounds),shape:null,forward:1,x:0,y:0,count:3});
  const front=layer(0),mid=layer(1),rear=layer(2);
  mid.frame=ctx.woodlandPlaceRear(mid,[front],width/2,h,1);
  rear.frame=ctx.woodlandPlaceRear(rear,[front,mid],width/2,h,2);
  assert.ok(rear.frame.top>=h*.10);
  assert.ok(rear.frame.left>mid.frame.left);
  assert.ok(rear.frame.top+rear.frame.height>mid.frame.top);
  assert.ok(ctx.woodlandLowerOverlap(rear,mid)>.15);
  assert.ok(ctx.woodlandFaceVisibility(rear,[front,mid],width/2)>.75);
 }
});
test('atmospheric tint is rank-dependent, sprite-only, and leaves alpha intact',()=>{
 assert.match(source,/classList.toggle\('rq-depth-mid',!down&&rank===1\)/);
 assert.match(source,/classList.toggle\('rq-depth-rear',!down&&rank>=2\)/);
 assert.match(source,/classList.remove\?\.\('rq-woodland-close','rq-woodland-enlarged','rq-depth-mid','rq-depth-rear'\)/);
 const matrix=id=>source.match(new RegExp('id="'+id+'"[^>]*><feColorMatrix[^>]*values="([^"]+)"'))[1].trim().split(/\s+/).map(Number);
 const mid=matrix('rqDepthMid'),rear=matrix('rqDepthRear');
 assert.equal(mid.length,20);assert.equal(rear.length,20);
 assert.ok(mid[0]<1&&rear[0]<mid[0]&&rear[14]>mid[14]);
 assert.deepEqual(mid.slice(15),[0,0,0,1,0]);assert.deepEqual(rear.slice(15),[0,0,0,1,0]);
 assert.match(source,/\.rq-depth-mid:not\(\.sprite-down\)>img\s*\{\s*filter:url\(#rqDepthMid\)/);
 assert.match(source,/\.rq-depth-rear:not\(\.sprite-down\)>img\s*\{\s*filter:url\(#rqDepthRear\)/);
});

test('front rank has only a subtle mirrored outward-edge shadow',()=>{
 assert.match(css,/\.sprite-figure\.sprite-front:not\(\.sprite-down\)\s*\{\s*filter:drop-shadow\(-2px 0 \.75px #09120c70\);/);
 assert.match(css,/\.sprite-figure\.sprite-front\.sprite-enemy:not\(\.sprite-down\)\s*\{\s*filter:drop-shadow\(2px 0 \.75px #09120c70\);/);
 assert.match(css,/\.sprite-figure\.sprite-front:not\(\.sprite-down\)>img\s*\{\s*filter:none;/);
 assert.doesNotMatch(css,/drop-shadow\(0 3px 5px #000c\)/);
});

test('Woodland 16 emblems keep Classic fallback and use only presentation pixels',()=>{
 const iconStart=source.indexOf('function woodlandPixelEmblem(glyph,variant=0)');
 const start=source.indexOf('const woodlandPixelEmblemCache=');
 const end=source.indexOf('const loreGlyphPaths',start);
 assert.ok(start>=0&&iconStart>start&&end>iconStart);
 const calls=[];
 const context=vm.createContext({document:{createElement:()=>({getContext:()=>({fillRect:(...args)=>calls.push(args),strokeText:()=>{},fillText:()=>{}}),toDataURL:()=> 'data:image/png;base64,TEST'})},heroIconHtml:()=> 'CLASSIC'});
 vm.runInContext(source.slice(start,end),context);
 const art=vm.runInContext('woodlandPixelEmblemArt',context);
 for(const {rows,palette} of Object.values(art)){
  assert.equal(rows.length,16);
  for(const row of rows){assert.equal(row.length,16);for(const pixel of row)assert.ok(pixel==='.'||Number(pixel)<palette.length);}
 }
 const first=context.woodlandHeroIconHtml({icon:'🐄'});
 assert.match(first,/rq-emblem-classic">CLASSIC/);
 assert.match(first,/rq-emblem-pixel" src="data:image\/png;base64,TEST"/);
 assert.ok(calls.length>0);const count=calls.length;
 context.woodlandHeroIconHtml({icon:'🐄'});assert.equal(calls.length,count);
 assert.match(context.woodlandHeroIconHtml({icon:'🐇'}),/rq-emblem-pixel/);
 assert.match(source,/else \{let heroIndex=preferred\('player',t.v\);icon.classList.add\('rq-ordinary-emblem'\)/);
 assert.match(css,/\.rq-emblem-pixel \{display:none\}/);
 assert.match(css,/html\[data-rq-theme="paper"\] #game \.rq-emblem-pixel \{[^}]*image-rendering:pixelated/);
});
test('Woodland 16 preserves exceptional tile faces and restricts pixel font to small readouts',()=>{
 assert.match(css,/\.tile:not\(:is\(\.special-tile,\.trap,\.power,\.hay,\.rat,\.locked,\.fortified,\.selected,/);
 assert.match(css,/font-family:WoodlandDigits;src:url\(data:font\/woff;base64,/);
 assert.match(css,/unicode-range:U\+002B,U\+002D-002F,U\+0030-0039,U\+2212/);
 assert.match(css,/\.mini-power:not\(\.passive-power\) \.track \{\s*border-radius:3px;clip-path:var\(--w16-corner\)/);
});

test('all 46 roster entries and converted objective glyphs have deterministic original pixel art',()=>{
 const start=source.indexOf('const woodlandPixelEmblemCache=');
 const end=source.indexOf('const loreGlyphPaths',start);
 const raster=()=>{
  const pixels=Array(256).fill('.');
  const ctx={fillStyle:'#000',fillRect(x,y,w,h){
   for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++)if(i>=0&&i<16&&j>=0&&j<16)pixels[j*16+i]=this.fillStyle;
  }};
  return {ctx,pixels};
 };
 let current;
 const context=vm.createContext({document:{createElement:()=>{current=raster();return {getContext:()=>current.ctx,toDataURL:()=> 'data:image/png;base64,'+Buffer.from(current.pixels.join(',')).toString('base64')};}},heroIconHtml:()=> 'CLASSIC'});
 vm.runInContext(source.slice(start,end),context);
 const {characters}=require('./character-catalog');
 assert.equal(characters.length,46);
 const symbols=[...new Set(characters.map(x=>x.icon.replace(/\uFE0F/g,'')))];
 const signatures=new Set();
 for(const glyph of symbols){
  const pixels=context.woodlandPixelEmblem(glyph);
  assert.ok(pixels.startsWith('data:image/png;base64,'),glyph);
  assert.ok(current.pixels.filter(p=>p!=='.').length>=15,glyph);
  assert.ok(new Set(current.pixels).size>=3,glyph);
  assert.ok(!signatures.has(pixels),'duplicate emblem: '+glyph);
  signatures.add(pixels);
 }
 for(const glyph of ['__FEE_BAG__','⏳','🌾','💧','🌱','🌿','🌼','➤','✦','✧','⚔','🪤','💥','🔗','🕸','👻','💨','🤖','🗿','👾','🫧','♨','__GROVE_ROOT__','🧑','🔧','🦊','💣','🔀','↔','🔁']){
  assert.ok(context.woodlandPixelEmblem(glyph),glyph);
 }
 assert.notEqual(context.woodlandPixelEmblem('🛡',4),context.woodlandPixelEmblem('🛡',9));
 assert.notEqual(context.woodlandPixelEmblem('🛡',9),context.woodlandPixelEmblem('🛡',44));
 assert.equal(context.woodlandEmblemHtml('unknown','fallback'),'fallback');
 assert.match(source,/if\(specialGlyph&&!\['__LORE_GLYPH__','__LUMBER_FIRE__','__WOVEN_LIFE__','__CRIMSON_TRAIL__'\]\.includes\(specialGlyph\)\)/);
 assert.match(source,/icon\.classList\.add\('rq-special-emblem'\)/);
 assert.match(source,/icon\.style\.setProperty\('filter','brightness\(0\)','important'\)/);
 assert.match(css,/\.rq-launcher-head \.rq-emblem-pixel \{[^}]*image-rendering:pixelated/);
});

test('Woodland 32 pilot uses distinct authored character art and preserves shared-glyph fallback',()=>{
 const start=source.indexOf('const woodlandPixelEmblemCache=');
 const end=source.indexOf('const loreGlyphPaths',start);
 const context=vm.createContext({
  document:{createElement:()=>({getContext:()=>({fillRect(){}}),toDataURL:()=> 'data:image/png;base64,TEST'})},
  heroIconHtml:()=> 'CLASSIC',
  RQRelease:{url:path=>path+'?build=TEST'}
 });
 vm.runInContext(source.slice(start,end),context);
 for(const [archetype,icon,name] of [[6,'⚙️','orin'],[11,'🎭','elowen'],[22,'🐊','rusk']]){
  const markup=context.woodlandHeroIconHtml({archetype,icon});
  assert.match(markup,/rq-emblem-classic">CLASSIC/);
  assert.match(markup,/rq-emblem-detail/);
  assert.ok(markup.includes('assets/emblems/woodland32/'+name+'.png?build=TEST'));
  const png=fs.readFileSync(__dirname+'/assets/emblems/woodland32/'+name+'.png');
  assert.equal(png.subarray(1,4).toString(),'PNG');
  assert.equal(png.readUInt32BE(16),64);
  assert.equal(png.readUInt32BE(20),64);
  assert.equal(png[25],6); // RGBA transparency
 }
 assert.match(context.woodlandHeroIconHtml({name:'Elowen · Illusionist',icon:'🎭'}),/rq-emblem-detail/);
 assert.doesNotMatch(context.woodlandHeroIconHtml({archetype:2,icon:'🎭'}),/rq-emblem-detail/);
 assert.doesNotMatch(context.woodlandHeroIconHtml({archetype:11,icon:'🐄'}),/rq-emblem-detail/);
 const pilot=css.slice(css.indexOf('/* Woodland 32 pilot:'));
 assert.match(pilot,/\.mini-power:not\(\.passive-power\) \.track \{[\s\S]*?clip-path:none;border-radius:999px/);
 assert.match(pilot,/border:1px solid var\(--meter-edge\)/);
 assert.match(pilot,/\.rq-resource-emblem \{\s*border:0/);
});

test('ordinary Woodland tile symbols use only tile-relative shades for every roster archetype',()=>{
 const start=source.indexOf('const woodlandPixelEmblemCache=');
 const end=source.indexOf('const loreGlyphPaths',start);
 const context=vm.createContext({heroIconHtml:()=> 'CLASSIC'});
 vm.runInContext(source.slice(start,end),context);
 const {characters,tileColors}=require('./character-catalog');
 const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
 for(const [index,hero] of characters.entries()){
  for(const [c,color] of tileColors.entries()){
   if(c===5)continue; // support-gray retains its neutral square
   const rendered=context.woodlandBoardEmblemHtml({...hero,archetype:index},color);
   assert.match(rendered,/rq-emblem-classic">CLASSIC/);
   assert.match(rendered,/class="rq-board-emblem"/,hero.name);
   assert.doesNotMatch(rendered,/rq-emblem-detail|data:image|https?:/);
   const colors=[...rendered.matchAll(/fill="(#[0-9a-f]{6})"/g)].map(m=>m[1]);
   const tones=context.woodlandBoardPalette(color);
   assert.ok(colors.length>0&&new Set(colors).size<=3,hero.name);
   assert.ok(colors.every(x=>tones.includes(x)),hero.name);
   assert.ok(colors.every(x=>x!=='#000000'&&x!=='#ffffff'),hero.name);
   const [r,g,b]=rgb(color);
   const l=r*.2126+g*.7152+b*.0722;
   if(c===1||c===6){
    assert.ok(colors.every(x=>{const [r,g,b]=rgb(x);return r*.2126+g*.7152+b*.0722<l;}),'dark tone on light tiles');
   }
  }
 }
 assert.notEqual(context.woodlandBoardEmblemHtml({archetype:2,icon:'🎭'},tileColors[3]),context.woodlandBoardEmblemHtml({archetype:11,icon:'🎭'},tileColors[3]));
 assert.equal(context.woodlandBoardEmblemHtml({icon:'unsupported'},tileColors[0]),'CLASSIC');
 assert.match(source,/else \{let heroIndex=preferred\('player',t.v\);icon.classList.add\('rq-ordinary-emblem'\)[\s\S]*?woodlandBoardEmblemHtml\(hero,C\[t.v\]\)/);
 assert.match(source,/rq-launcher-head[\s\S]*?woodlandHeroIconHtml\(p,32\)/);
 assert.match(source,/rq-resource-emblem[\s\S]*?woodlandHeroIconHtml\(p,24\)/);
 assert.match(css,/\.rq-board-emblem \{display:none\}/);
 assert.match(css,/html\[data-rq-theme="paper"\] #game #board \.rq-ordinary-emblem \.rq-emblem-classic:has\(\+\.rq-board-emblem\) \{display:none\}/);
});
test('framed HUD uses genuine nine-slice stepped artwork and reserves a border around the board',()=>{
 const frame=css.slice(css.indexOf('/* Woodland heraldry and framed HUD'));
 const png=Buffer.from(frame.match(/--wood-panel-frame:url\("data:image\/png;base64,([^"]+)"\)/)[1],'base64');
 assert.equal(png.readUInt32BE(16),24);
 assert.equal(png.readUInt32BE(20),24);
 assert.equal(png[25],6);
 const data=png.subarray(41,41+png.readUInt32BE(33));
 const raw=require('node:zlib').inflateSync(data);
 const pixel=(x,y)=>raw.subarray(y*97+1+x*4,y*97+1+x*4+4);
 assert.equal(pixel(0,0)[3],0,'transparent stepped corner');
 assert.equal(pixel(12,12)[3],0,'transparent interior');
 assert.equal(pixel(12,1)[3],255,'highlight rim');
 assert.notDeepEqual(pixel(12,1),pixel(12,2),'different bevel tones');
 assert.match(frame,/:is\(#combatHealthRow,#board,#rqSupportSlot\)/);
 assert.match(frame,/#combatHealthRow #rqCombatPauseButton/);
 assert.match(frame,/:is\(\.member\.hero-card,\.member\.hero-card\.front,\.member\.hero-card:last-child\)/);
 assert.match(frame,/border-image:var\(--wood-panel-frame\) 9 stretch/);
 assert.match(frame,/#game #board \{\s*border-width:5px/);
 assert.match(frame,/border-image-width:9px/);
 assert.match(frame,/border-width:4px;border-image-width:8px/);
 assert.equal(pixel(4,0)[3],0);
 assert.equal(pixel(6,0)[3],255);
 assert.match(frame,/#rqVisibleBuild \{\s*border:4px solid/);
 assert.doesNotMatch(frame,/clip-path:[^;]*#[^;]*board/);
});

test('Woodland resource markers distinguish charging, ready and passive powers',()=>{
 const markers=css.slice(css.indexOf('/* Uncharged and disabled:'));
 assert.match(markers,/\.mini-power:not\(\.passive-power\)::after \{[\s\S]*?clip-path:polygon\(0 40%,100% 40%,100% 60%,0 60%\);animation:none/);
 assert.match(markers,/\.mini-power.ready:not\(:disabled\):not\(\.passive-power\)::after \{[\s\S]*?animation:woodlandBoltPulse 1.3s steps\(2,end\) infinite/);
 assert.match(markers,/@media \(prefers-reduced-motion:reduce\) \{[\s\S]*?animation:none;opacity:1/);
 assert.match(source,/isPassivePower\(i,j\)\?'passive-power':energy\[pw\[1\]\]>=cost\(i,j\)\?'ready'/);
});
