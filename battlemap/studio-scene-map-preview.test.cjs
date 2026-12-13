const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {test}=require('node:test');

function previewFixture(){
 const draws=[];
 const context=vm.createContext({
  types:{wall:[null,3,1,2,'#afa28b'],column:[null,.5,.5,3,'#c7b698']},
  terrainThemes:{jungle:{ground:'#5d7042'}},
  sceneGrid:()=>({width:40,depth:40}),
  sceneWallPaths:areas=>areas.find(area=>area.shape==='appearance')?.wallPaths??[],
  flattenWallPath:wall=>({samples:wall.nodes}),
  naturalTerrainSettings:piece=>piece.terrainNatural,
  dimensions:()=>[3,1,2],
  terrainFootprint:piece=>[[piece.x,piece.y],[piece.x+3,piece.y],[piece.x+3,piece.y+1],[piece.x,piece.y+1]],
  validFloorCrop:value=>!!value,traceFloorCrop:()=>draws.push('crop'),floorFilter:()=>null,
  document:{createElement(tag){
   assert.equal(tag,'canvas');
   return {getContext(kind){
    assert.equal(kind,'2d');
    return new Proxy({},{
     get:(_,key)=>(...args)=>draws.push([key,...args])
    });
   }};
  }},
  Image:class{set src(value){draws.push(['src',value]);this.onload()}},
  setTimeout,clearTimeout
 });
 vm.runInContext(fs.readFileSync(require.resolve('./studio-scene-map-preview.js'),'utf8'),context);
 return {draws,project:context.sceneMapPreviewPieces,render:context.renderSceneMapPreview};
}

test('physical projection keeps walls, rooms and floor artwork and ignores gameplay state',()=>{
 const {project}=previewFixture();
 const wall={type:'wall',x:12,y:20,z:0};
 const style={shape:'appearance',appearance:{ground:'image',groundImage:'floor.png',floorImage:{width:100,depth:50}},
  wallPaths:[{nodes:[{p:[0,0]},{p:[0,3]}],thickness:.25,color:'#888888'}]};
 const room={shape:'room',origin:[12,20,0],size:3,depth:2};
 const map={pieces:[wall],areas:[style,room],tokens:[]};
 const model=project(map);
 assert.equal(model.outlines.length,3);
 assert.equal(model.floor.src,'floor.png');
 assert.equal(model.floor.width,20);
 assert.equal(model.outlines[2].stroke,.25);
 const played={...map,tokens:[{type:'standee'},{type:'flag'}],areas:[
  {...style,appearance:{...style.appearance,fogOfWar:true,fogRevision:3}},
  room,{shape:'cone'},{shape:'light'}
 ]};
 assert.deepEqual(project(played),model);
 assert.notDeepEqual(project({...map,pieces:[{...wall,x:15}]}),model);
 assert.notDeepEqual(project({...map,areas:[{...style,floorImageHidden:true},room]}),model);
});

test('physical previews use the selected floor image variant',()=>{
 const {project}=previewFixture();
 const model=project({areas:[{shape:'appearance',appearance:{ground:'image',groundImage:'light.jpg',
  floorImageVariants:{light:'light.jpg',dark:'dark.jpg'},floorImageVariant:'dark'}}]});
 assert.equal(model.floor.src,'dark.jpg');
});

test('raster previews are bounded and draw a floor image before terrain',async()=>{
 const {draws,project,render}=previewFixture();
 const model=project({
  pieces:[{type:'wall',x:0,y:0}],
  areas:[{shape:'appearance',appearance:{ground:'image',groundImage:'floor.png',
   floorImage:{x:0,y:0,width:100,depth:50,crop:[[]]}}}]
 });
 const {canvas,complete}=await render(model,224);
 assert.equal(complete,true);
 assert.equal(canvas.width,224);
 assert.equal(canvas.height,118);
 assert.ok(draws.findIndex(([method])=>method==='drawImage')<draws.findIndex(([method])=>method==='fill'));
 assert.ok(draws.includes('crop'));
});
