'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');

const {readEngineSources}=require('./tests/source-loader.cjs');
const source=readEngineSources();
const html=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
function engineFunction(name){
 const start=source.indexOf('function '+name+'(');
 if(start<0)throw Error('Missing '+name);
 const opening=source.indexOf('){',start)+1;let depth=0;
 for(let i=opening;i<source.length;i++){
  if(source[i]==='{')depth++;
  if(source[i]==='}'&&!--depth)return source.slice(start,i+1);
 }
 throw Error('Unclosed '+name);
}

function wallOpeningFit(){
 return new Function('wallDistance','sampleWall','wallLerp',engineFunction('wallOpeningFit')+';return wallOpeningFit;')(
  (a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]),
  (path,s)=>{const t=s/path.length;return [t*path.length,0]},
  (a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t));
}

test('path wall apertures preserve quarter-grid widths selected in feet',()=>{
 const fit=wallOpeningFit(),wall={height:3},path={length:10,samples:[]};
 for(const [feet,width] of [[1.25,.25],[2.5,.5],[3.75,.75],[5,1]]){
  const opening={kind:'Door',at:.5,width,height:1.4,sill:0};
  const result=fit(wall,path,opening);
  assert.ok(result,`${feet} ft door fits a straight path`);
  assert.ok(Math.abs((result.end-result.start)-width)<1e-8,`${feet} ft aperture width retained`);
 }
});

test('standalone opening width UI exposes the requested quarter-grid choices',()=>{
 assert.match(html,/id="visionDoorWidth"[^>]*min="1\.25"[^>]*step="1\.25"/);
 const wall={x:10,y:10,z:0},masonry=()=>true;
 let size,cut;
 const place=new Function('hit','dimensions','openingWall','pieces','inverse','topDown','carveWallOpening',
  engineFunction('wallOpeningCut')+';return wallOpeningCut;')(
   ()=>({p:wall}),()=>size,masonry,[wall],()=>[11.5,11.5],true,
   (pieces,along,plane,left,right)=>{cut=[along,right-left];return new Map()});
 let selected=1.25;
 const make=new Function('el',engineFunction('defaultWallOpening')+';return defaultWallOpening;')
  (id=>({valueAsNumber:selected}));
 for(const [feet,width] of [[1.25,.25],[2.5,.5],[3.75,.75],[5,1]]){
  selected=feet;
  assert.equal(make('Door',.5).width,width,`${feet} ft selected path opening`);
  for(const axis of [0,1]){
   size=axis===0?[3,1,2]:[1,3,2];
   const {placement}=place([10,10],{kind:'Door',angle:0,doorWidth:width});
   assert.equal(placement.doorWidth,width);
   assert.deepEqual(cut,[axis,width],`${feet} ft standalone masonry cut on axis ${axis}`);
  }
 }
 assert.equal(make('Window',.5).width,.9,'window default remains unchanged');
});

test('portcullis sight configuration remains independent from door movement state',()=>{
 const stops=new Function(engineFunction('wallStopsMovement')+';return wallStopsMovement;')();
 const passage=new Function(engineFunction('openingPassesSight')+'\n'+engineFunction('wallPassage')+';return wallPassage;')();
 const closed={kind:'Door',doorStyle:'portcullis',open:false,gateBlocksSight:false};
 const solid={opening:closed,wall:{sight:false,light:0}};
 assert.equal(stops(solid),true,'closed gate blocks movement');
 assert.deepEqual(passage(solid),{sight:true,light:1},'open bars pass sight and light');
 const opaque={...solid,opening:{...closed,gateBlocksSight:true}};
 assert.equal(stops(opaque),true,'opaque closed gate still blocks movement');
 assert.deepEqual(passage(opaque),{sight:false,light:0},'opaque gate blocks sight and light');
 const secret={...solid,opening:{...closed,secret:true}};
 assert.deepEqual(passage(secret),{sight:false,light:0},'secret gate stays concealed while closed');
 const raised={...solid,opening:{...closed,open:true}};
 assert.equal(stops(raised),false,'raised gate clears movement');
 assert.deepEqual(passage(raised),{sight:true,light:1},'raised gate passes sight and light');
});

test('portcullis geometry keeps vertical bars inside the opening and adds two crossbeams',()=>{
 const emitGeometry=new Function(engineFunction('portcullisBarThickness')+'\n'+
  engineFunction('emitPortcullisGeometry')+';return emitPortcullisGeometry;')();
 function collect(gateCrossbeams){
  const faces=[];
  emitGeometry({width:1,height:2,world:(u,v,h)=>[u,v,h],
   settings:{gateColor:'#123456',gateSpacing:.25,gateThickness:.05,gateCrossbeams},
   emit:(points,color)=>faces.push({points,color})});
  assert.ok(faces.every(face=>face.color==='#123456'));
  const boxes=[];
  for(let i=0;i<faces.length;i+=6)boxes.push(faces.slice(i,i+6).flatMap(face=>face.points));
  for(const vertices of boxes.flat()){
   assert.ok(vertices[0]>=-1e-9&&vertices[0]<=1+1e-9,'bar remains inside aperture width');
   assert.ok(vertices[2]>=-1e-9&&vertices[2]<=2+1e-9,'bar remains inside aperture height');
   assert.ok(Math.abs(vertices[1])<=.025+1e-9,'bar thickness matches configured setting');
  }
  return boxes;
 }
 const bars=collect(false),withBeams=collect(true);
 assert.equal(bars.length,4,'four evenly spaced vertical bars fit the one-square opening');
 assert.equal(withBeams.length,bars.length+2,'crossbeam option adds exactly two horizontal members');
 for(const beam of withBeams.slice(bars.length)){
  const us=beam.map(vertex=>vertex[0]),hs=beam.map(vertex=>vertex[2]);
  assert.equal(Math.min(...us),0);assert.equal(Math.max(...us),1,'crossbeam spans the opening');
  assert.ok(Math.max(...hs)-Math.min(...hs)<=.051,'crossbeam thickness follows the configured bar thickness');
 }
});

test('portcullis bars and frame mount on the viewed side of a deep wall',()=>{
 const pieces=[];
 const getReveal=new Function('pieces','openingWall','dimensions',
  engineFunction('standalonePortcullisReveal')+';return standalonePortcullisReveal;')(
   pieces,()=>true,piece=>piece.extents);
 const door={angle:0,origin:[1,1,0],cutDepth:1};
 assert.deepEqual(getReveal(door,1),[-.5,.5]);
 assert.deepEqual(getReveal({...door,angle:Math.PI/2},1),[-.5,.5]);
 delete door.cutDepth;
 assert.deepEqual(getReveal(door,1),[0,0]);
 pieces.push({x:0,y:1,z:0,extents:[1,1,2]});
 assert.deepEqual(getReveal(door,1),[-.5,.5],'legacy jamb supplies both wall faces');
 const camera=new Function('angle','x','y',engineFunction('portcullisCameraSide')+
  '\n'+engineFunction('portcullisNearMount')+
  '\nreturn portcullisNearMount([-.5,.5],.095,portcullisCameraSide(x,y));');
 assert.ok(camera(0,0,1)-.095>.5);
 assert.ok(camera(Math.PI,0,1)+.095<-.5);
 assert.ok(camera(Math.PI/2,1,0)-.095>.5);
 assert.ok(camera(-Math.PI/2,1,0)+.095<-.5);
});

test('path door clearance is local and accepts an exact footprint fit',()=>{
 let path={openings:[]};
 const check=new Function('dimensions','sceneWallPaths','compileWallPath','wallDistance',
  engineFunction('openPathDoorBlocksMover')+';return openPathDoorBlocksMover;')(
   mover=>[mover.size,mover.size,1],()=>[{z:0}],()=>path,
   (a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]));
 const mover={size:1},opening={kind:'Door',open:true,sill:0,height:2,width:.75,customDoorWidth:true};
 const fit={opening,a:[4,0],b:[4.75,0]};
 path={openings:[fit]};
 assert.equal(check([0,2,0],[1,2,0],mover),null,
  'movement far from an unrelated narrow open door remains allowed');
 assert.equal(check([4.375,-1,0],[4.375,1,0],mover)?.blocked,true,
  'a crossed opening narrower than the mover is blocked');
 assert.equal(check([4.375,-1,3],[4.375,1,3],mover),null,
  'moving above the wall does not cross the opening');
 opening.width=1;
 fit.b=[5,0];
 assert.equal(check([4.5,-1,0],[4.5,1,0],mover),null,
  'a door exactly as wide as the mover permits passage');
});

test('a portcullis uses depth at the overlap with masonry in Standard rendering',()=>{
 const order=new Function('showThroughTerrain','playerAllyCameraVisible',
  'S','tilt',
  ['faceWinding','faceOverlap','projectedFaceDepth','occludingFaceOrderSnapshot',
   'sameOccludingFaceOrderSnapshot','orderOccludingFaces'].map(engineFunction).join('\n')+
  '\nlet occludingFaceOrderCache=null;return orderOccludingFaces;')(false,()=>false,1,0);
 const bar={doorFace:true,portcullisBar:true,p:{},z:null,depth:2,
  projected:[[0,0,2],[1,0,2],[1,4,2],[0,4,2]]};
 const masonry={p:{type:'volume'},z:null,depth:5,
  projected:[[0,0,1],[12,0,9],[12,4,9],[0,4,1]]};
 assert.deepEqual(order([bar,masonry]),[masonry,bar],
  'a distant wall edge paints first even if the wall center is nearer');
 const freshBar={...bar,p:{}},freshMasonry={...masonry,p:{type:'volume'},
  projected:masonry.projected.map(point=>point.slice())};
 const cached=order([freshBar,freshMasonry]);
 assert.equal(cached[0],freshMasonry,'cached ordering remaps to the current face objects');
 assert.equal(cached[1],freshBar,'cached ordering preserves current face identity');
 const nearer={...masonry,projected:masonry.projected.map(([x,y])=>[x,y,3])};
 assert.deepEqual(order([bar,nearer]),[bar,nearer],
  'genuinely nearer masonry still covers the gate');
});
