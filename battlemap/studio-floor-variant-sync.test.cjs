const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {test}=require('node:test');

const syncSource=fs.readFileSync(require.resolve('./studio-room-sync.js'),'utf8');
const webglSource=fs.readFileSync(require.resolve('./studio-webgl.js'),'utf8');

function applyPlayerDelta(areas,change){
 const start=syncSource.indexOf('function applyRoomEvents('),end=syncSource.indexOf('\nasync function connectRoomRealtime()',start);
 assert.ok(start>=0&&end>start);
 const context=vm.createContext({roomProfile:{gm:false},pieces:[],tokens:[],areas,
  canonicalSceneValue:value=>JSON.stringify(value),
  applySceneChange(scene,event){
   const list=scene[event.bucket],index=list.findIndex(item=>item.roomId===event.id);
   if(index>=0)list[index]=structuredClone(event.item);else list.push(structuredClone(event.item));
  }});
 vm.runInContext(syncSource.slice(start,end)+';this.apply=applyRoomEvents;',context);
 return context.apply([{kind:'delta',body:{revision:2,changes:[change]}}],false,1);
}

test('DM floor variant delta updates the player scene appearance',()=>{
 const areas=[{shape:'appearance',roomId:'appearance-1',appearance:{ground:'image',groundImage:'light.jpg',
  floorImageVariants:{light:'light.jpg',dark:'dark.jpg'},floorImageVariant:'light'}}];
 const redrawn=applyPlayerDelta(areas,{bucket:'areas',id:'appearance-1',item:{...areas[0],appearance:{...areas[0].appearance,floorImageVariant:'dark'}}});
 assert.equal(redrawn,true);
 assert.equal(areas[0].appearance.floorImageVariant,'dark');
});

test('WebGL resolves the selected floor variant instead of the base image',()=>{
 const start=webglSource.indexOf('let studioWebGLFloorSource=null;'),end=webglSource.indexOf('\nfunction studioWebGLFloorMapping',start);
 assert.ok(start>=0&&end>start);
 const context=vm.createContext({areas:[],studioWebGLEnabled:false,draw(){},Image:class{set src(value){this.url=value}}});
 vm.runInContext(webglSource.slice(start,end)+';this.resolve=webGLFloorImage;',context);
 const image=context.resolve({ground:'image',groundImage:'base.jpg',floorImageVariants:{light:'light.jpg',dark:'dark.jpg'},floorImageVariant:'dark'});
 assert.equal(image.url,'dark.jpg');
});
