const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {test}=require('node:test');

const engine=fs.readFileSync(require.resolve('./studio-engine.js'),'utf8');

test('folded Image Manager art is cropped from its existing source at render time',()=>{
 const start=engine.indexOf('function standeeLookArt('),end=engine.indexOf('\nfunction standeeGridPixelSize()',start);
 assert.ok(start>=0&&end>start);
 const draws=[],canvases=[];
 const source={complete:true,naturalWidth:800,naturalHeight:600};
 const context=vm.createContext({foldedArtCache:new Map(),getArt:url=>{assert.equal(url,'/art/folded.png');return source},
  document:{createElement(tag){assert.equal(tag,'canvas');const calls=[];const canvas={width:0,height:0,calls,
   getContext(kind){assert.equal(kind,'2d');return {translate:(...args)=>calls.push(['translate',...args]),
    rotate:value=>calls.push(['rotate',value]),drawImage:(...args)=>calls.push(['drawImage',...args])}}};canvases.push(canvas);return canvas;}}});
 vm.runInContext(engine.slice(start,end),context);
 const image=context.standeeLookArt({frontCrop:{region:[400,0,400,600,2],crop:[20,30,300,500],canvas:[300,500],placement:[0,0,300,500]}},'front','/art/folded.png');
 assert.equal(canvases.length,2);
 assert.equal(canvases[0].width,400);
 assert.equal(canvases[0].height,600);
 assert.deepEqual(canvases[0].calls.find(call=>call[0]==='drawImage').slice(1),[source,400,0,400,600,-200,-300,400,600]);
 assert.deepEqual(canvases[1].calls.find(call=>call[0]==='drawImage').slice(1),[canvases[0],20,30,300,500,0,0,300,500]);
 assert.equal(image,canvases[1]);
 assert.equal(context.standeeLookArt({frontCrop:{region:[400,0,400,600,2],crop:[20,30,300,500],canvas:[300,500],placement:[0,0,300,500]}},'front','/art/folded.png'),image);
});
