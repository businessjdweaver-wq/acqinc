/* Headless engine contract tests. Runs real engine functions in an isolated
   VM with a minimal scene (no cloud, DOM painting, or GPU). */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const read=n=>fs.readFileSync(path.join(__dirname,n),'utf8');
const {readEngineSources}=require('./tests/source-loader.cjs');
const engine=readEngineSources(),webgl=read('studio-webgl.js');
function extract(src,name){
 const start=src.indexOf('function '+name+'(');assert.ok(start>=0,name);
 const lines=src.slice(start).split('\n');let code='';
 for(const line of lines){code+=line+'\n';try{new vm.Script('('+code+')');return code}catch{}}
 throw Error('Cannot extract '+name);
}
function declaration(name){const line=engine.split('\n').find(l=>l.startsWith('const '+name+'='));assert.ok(line,name);return line}
const context=vm.createContext({console,structuredClone,performance,
  pieces:[],tokens:[],areas:[],selected:null,carry:null,drag:null,ghost:null,visionTool:null,formationDraft:null,lightingFrame:null,
  roomProfile:null,playing:false,terrainLocked:false,topDown:false,faces:[],maxHeight:60,defaultGrid:{width:40,depth:40},W:1200,H:800,S:34,C:.8,D:-.6,tilt:.69,panX:0,panY:0,
  treasureComponents:{},biologicalComponents:{},preferences:{graphicsQuality:2},types:{column:['Column',.5,.5,3],standee:['Standee',1,1,1],volume:['Volume',2,2,1]},
  pathWallSolids:()=>[],windowApertureTerrain:()=>context.pieces,hit:()=>({z:0}),furniturePlacementSurface:()=>({z:0}),floorSceneEditing:false,
  el:id=>(context.elements[id]??={close(){}}),elements:{},remember(){},refresh(){},message:msg=>{throw Error(msg)},
  validDifficultTerrain:()=>true
});
const fn=['normalizeSceneVerticalEnvironment','sceneVerticalEnvironment','sceneGrid','validSceneGrid','gridProjectionCenter','furnitureHeight','dimensions','terrainBounds','isSizedBoulder','sceneryPiece','formationLanding','stairSupportsStandee','supported','preservesSupport','wallVolume','canOverlapWall','treeColumn','treeMayPassThroughPlatform','valid','movementTerrainBlock','visionBlockers','shadeTreeColor','drawFurniture','drawBiomeColumn','terrainFootprint','turnTerrainPoints','rawPoint','point','face','rawInverse','inverse','candidate','pointInPolygon','cleanFormationSettings','parseBattlemapImport'];
const js=[read('studio-tunnels-mines.js'),...['columnDefaults','furnitureKinds','isFurniture','furnitureValues','terrainShapeDefaults'].map(declaration),...fn.map(n=>extract(engine,n)),extract(engine,'furnitureFootprint'),extract(webgl,'studioWebGLTriangles'),extract(webgl,'studioWebGLBaseColor')].join('\n');
vm.runInContext(js,context);
const run=src=>vm.runInContext(src,context);
const fixture=`const fixture=tunnelsMines.readyKinds().map((kind,i)=>({type:'column',x:8+(i%6)*5,y:8+Math.floor(i/6)*5,z:0,r:i%4,terrainShape:tunnelsMines.settings(kind,{bioSeed:101+i})})); const appearance={shape:'appearance',origin:[0,0,0],angle:0,size:1,appearance:{verticalEnvironment:{ceilingHeightFt:15}}};`;
run(fixture);
test('all 24 formations preserve settings and rotated dimensions through engine import',()=>{
 const result=run(`(()=>{pieces=[];areas=[appearance];const input=fixture.map(p=>({...p,z:p.terrainShape.mineMount==='ceiling'?3-dimensions(p)[2]:p.z}));const imported=parseBattlemapImport(JSON.parse(JSON.stringify({version:2,pieces:input,tokens:[],areas}))).pieces;
 return imported.length===24&&imported.every((p,i)=>JSON.stringify(p.terrainShape)===JSON.stringify(input[i].terrainShape)&&JSON.stringify(dimensions(p))===JSON.stringify(dimensions(input[i]))&&p.z===input[i].z)})()`);
 assert.equal(result,true);
});
test('actual standard face emission and WebGL tessellation retain all components in both camera modes',()=>{
 const result=run(`(()=>{const results=[];for(const td of [false,true])for(const quality of [2,3]){topDown=td;preferences.graphicsQuality=quality;faces=[];const start=performance.now();for(const p of fixture)drawBiomeColumn(p,false,null,p.terrainShape.componentKind,p.terrainShape);
 const good=faces.every(f=>f.world.flat().every(Number.isFinite)&&f.projected.flat().every(Number.isFinite)&&f.special&&f.biomeShape&&studioWebGLBaseColor(f,{column:'#ff0000'})===f.fill&&studioWebGLTriangles(f.world).length>=3);
 results.push({td,quality,count:faces.length,kinds:new Set(faces.map(f=>f.p.terrainShape.componentKind)).size,good,ms:performance.now()-start});}return results})()`);
 for(const r of result){assert.equal(r.kinds,24);assert.ok(r.good);assert.ok(r.count>100&&r.count<30000);console.log(JSON.stringify(r))}
});
test('movement and vision remain independent with all four toggle combinations',()=>{
 for(const move of [false,true])for(const vision of [false,true]){
  const result=run(`(()=>{const p={type:'column',x:15,y:15,z:0,r:0,terrainShape:tunnelsMines.settings('mineStalagmite',{furnMove:${move},furnVision:${vision}})};pieces=[p];areas=[];lightingFrame=null;
  const token={type:'standee',x:15,y:15,z:0,size:1,r:0};return [!valid(token,[p],null,areas),visionBlockers().some(b=>b.piece===p),movementTerrainBlock(p)]})()`);
  assert.equal(result[0],move);assert.equal(result[1],vision);assert.equal(result[2],move);
 }
});
test('ceiling-mounted components attach with normal and Alt placement',()=>{
 const result=run(`(()=>{pieces=[];areas=[appearance];topDown=true;return fixture.filter(p=>p.terrainShape.mineMount==='ceiling').flatMap(p=>[false,true].map(alt=>{const [x,y]=point(20.123,20.456,0),q=candidate(x,y,p,0,0,null,alt);return {top:q.z+dimensions(q)[2],alt,x:q.x}}))})()`);
 assert.equal(result.length,8);for(const r of result)assert.ok(Math.abs(r.top-3)<1e-8);assert.notEqual(result[0].x,result[1].x);
});
test('editing height of a ceiling-mounted piece preserves its top',()=>{
 const start=engine.indexOf("el('formationForm').onsubmit=e=>{"),end=engine.indexOf('\n};',start)+3;assert.ok(start>=0&&end>start);
 run(engine.slice(start,end));
 const result=run(`(()=>{const p={type:'column',x:15,y:15,z:1.6,r:0,terrainShape:tunnelsMines.settings('silkenCocoon')};pieces=[p];tokens=[];areas=[appearance];formationDraft={piece:p,values:{...p.terrainShape,furnHeight:20}};el('formationForm').onsubmit({preventDefault(){}});return p.z+dimensions(p)[2]})()`);
 assert.ok(Math.abs(result-3)<1e-8);
});
test('five-foot tunnel fits all hanging formations without altering horizontal dimensions',()=>{
 const result=run(`(()=>{pieces=[];areas=[{...appearance,appearance:{verticalEnvironment:{ceilingHeightFt:5}}}];topDown=true;return fixture.filter(p=>p.terrainShape.mineMount==='ceiling').map(p=>{const [x,y]=point(20,20,0),q=candidate(x,y,p);return q.z>=-1e-8&&Math.abs(q.z+dimensions(q)[2]-1)<1e-8&&JSON.stringify(dimensions(q).slice(0,2))===JSON.stringify(dimensions(p).slice(0,2))})})()`);
 assert.equal(result.length,4);assert.ok(result.every(Boolean));
});
test('legacy furniture and cave settings retain their original paths',()=>{
 const result=run(`(()=>{const rug={type:'column',x:0.25,y:0.25,z:0,r:0,terrainShape:{componentKind:'rug',furnWidth:40,furnDepth:25,furnMove:false}},cave={componentKind:'cave',caveHanging:true,caveHeight:45};
 return [isFurniture(rug),movementTerrainBlock(rug),dimensions(rug)[2],cleanFormationSettings(cave).caveHanging,cleanFormationSettings(cave).componentKind]})()`);
 assert.equal(JSON.stringify(result),JSON.stringify([true,false,.024,true,'cave']));
});
test('shipped test scene imports all 24 unique components and four journal groups',()=>{
 const raw=JSON.parse(read('tunnels-mines-test-scene.json'));
 context.showcase=raw;
 const result=run(`(()=>{pieces=[];tokens=[];areas=[];const parsed=parseBattlemapImport(showcase);return {kinds:parsed.pieces.map(p=>p.terrainShape.componentKind),count:parsed.pieces.length,flags:parsed.areas.filter(a=>a.shape==='journal').length,attached:parsed.pieces.filter(p=>p.terrainShape.mineMount==='ceiling').every(p=>Math.abs(p.z+dimensions(p)[2]-3)<1e-8)}})()`);
 assert.equal(result.count,24);assert.equal(new Set(result.kinds).size,24);assert.equal(result.flags,4);assert.ok(result.attached);
});
