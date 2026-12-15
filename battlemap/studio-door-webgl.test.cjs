const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {test}=require('node:test');

const source=fs.readFileSync(require.resolve('./studio-webgl.js'),'utf8');
function setup(painter){
 const start=source.indexOf('const studioWebGLDoorTiles=new Map();');
 const end=source.indexOf('function studioWebGLBaseColor(',start);
 assert.ok(start>=0&&end>start,'WebGL door helpers exist');
 const brushes=[],canvases=[];
 const mainContext={name:'main canvas'};
 const document={createElement(tag){
  assert.equal(tag,'canvas');
  const brush={save(){this.saved=true;},restore(){this.restored=true;},scale(x,y){this.scaleXY=[x,y];}};
  const tile={width:0,height:0,getContext(kind){assert.equal(kind,'2d');return brush;}};
  brushes.push(brush);
  canvases.push(tile);
  return tile;
 }};
 const sandbox={document,ctx:mainContext,paintDoorDetails:painter??(()=>{})};
 vm.createContext(sandbox);
 vm.runInContext(source.slice(start,end)+';this.api={studioWebGLDoorUV,studioWebGLDoorTile,studioWebGLDoorTiles}',sandbox);
 return {sandbox,mainContext,brushes,canvases,api:sandbox.api};
}
const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-7,actual+' != '+expected);
function checkUV(uv,point,u,v){
 assert.ok(uv,'door face produces UV mapping');
 const result=uv(point);
 near(result[0],u);near(result[1],v);
}

test('WebGL decorations map to legacy door faces with correct height and width',()=>{
 const {api}=setup();
 const world=[[2,3,0],[4,3,0],[4,3,2],[2,3,2]];
 const uv=api.studioWebGLDoorUV(world);
 checkUV(uv,[3,3,1],.5,.5);
 checkUV(uv,[2.5,3,.5],.25,.25);
});

test('rotated and diagonal path-wall door faces retain local decoration alignment',()=>{
 const {api}=setup();
 checkUV(api.studioWebGLDoorUV([[1,1,0],[1,3,0],[1,3,2],[1,1,2]]),
  [1,1.5,1.5],.25,.75);
 checkUV(api.studioWebGLDoorUV([[0,0,0],[1,1,0],[1,1,2],[0,0,2]]),
  [.75,.75,1],.75,.5);
 assert.equal(api.studioWebGLDoorUV([[0,0,0],[0,0,0],[0,0,0],[0,0,0]]),null);
 assert.equal(api.studioWebGLDoorUV([[0,0,0],[1,0,0]]),null);
});

test('WebGL reuses the Standard door painter, caches styles and restores main canvas',()=>{
 let calls=0;
 const h=setup(face=>{
  calls++;
  assert.deepEqual(Array.from(face.projected[0]),[0,0]);
  assert.deepEqual(Array.from(face.projected[2]),[1,1]);
  assert.equal(face.p.details.paneling,'Four recessed panels');
  assert.notEqual(h.sandbox.ctx,h.mainContext);
 });
 const face={doorFace:true,doorDetailReverse:false,pathOpening:{kind:'Door'},p:{details:{paneling:'Four recessed panels'}}};
 const first=h.api.studioWebGLDoorTile(face);
 assert.equal(first.width,128);
 assert.equal(first.height,128);
 assert.deepEqual(h.brushes[0].scaleXY,[128,128]);
 assert.equal(h.brushes[0].restored,true);
 assert.strictEqual(h.sandbox.ctx,h.mainContext);
 assert.strictEqual(h.api.studioWebGLDoorTile(face),first);
 assert.equal(calls,1,'unchanged door styles should not repaint');
 const back=h.api.studioWebGLDoorTile({...face,doorDetailReverse:true});
 assert.notStrictEqual(back,first,'opposite-facing face uses separately oriented artwork');
 assert.equal(calls,2);
 assert.equal(h.api.studioWebGLDoorTile({...face,windowPane:true}),null);
 assert.equal(h.api.studioWebGLDoorTile({...face,p:{}}),null);
});

test('door painter errors cannot replace the active screen canvas',()=>{
 const h=setup(()=>{throw Error('drawing failed')});
 const face={doorFace:true,doorDetailReverse:false,p:{details:{handle:'Lever'}}};
 assert.throws(()=>h.api.studioWebGLDoorTile(face),/drawing failed/);
 assert.strictEqual(h.sandbox.ctx,h.mainContext);
 assert.equal(h.brushes[0].restored,true);
});

test('door detail texture precedes graphics quality fallback while fog still takes precedence',()=>{
 const start=source.indexOf('function studioWebGLMaterial(');
 const end=source.indexOf('function studioWebGLMapsFloorImage(',start);
 const method=source.slice(start,end);
 assert.ok(start>=0&&end>start);
 assert.ok(method.indexOf('if(face.rememberedFog||face.flatColumn)return null;')>=0);
 assert.ok(method.indexOf('studioWebGLDoorUV(face.world)')>0);
 assert.ok(method.indexOf('if(preferences.graphicsQuality===3&&!face.pathWall)return null;')>
  method.indexOf('studioWebGLDoorUV(face.world)'));
 assert.ok(method.includes('if(image)return {image,uv:doorUV};'));
});
