const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {test}=require('node:test');
const engine=fs.readFileSync(require.resolve('./studio-engine.js'),'utf8');
const sync=fs.readFileSync(require.resolve('./studio-room-sync.js'),'utf8');
const cut=(source,start,end)=>{
 const a=source.indexOf(start),b=source.indexOf(end,a);
 assert.ok(a>=0&&b>a);
 return source.slice(a,b);
};
const plain=value=>JSON.parse(JSON.stringify(value));
function environment(){
 const context=vm.createContext({structuredClone,areas:[],buckets:['areas','pieces','tokens']});
 vm.runInContext(cut(engine,'function normalizeSceneVerticalEnvironment(','let ctx='),context);
 vm.runInContext(cut(sync,'function canonicalSceneValue(','function applySceneChange(')+
  cut(sync,'function mergeRoomPathDoorState(','const challengeOptions='),context);
 return context;
}
test('vertical environment defaults, quarter feet and scene isolation',()=>{
 const context=environment();
 const defaults={ceilingHeightFt:null,constrainVision:true,constrainMovement:true,showCeilingToPlayers:true,combatReminder:true};
 assert.deepEqual(plain(context.sceneVerticalEnvironment()),defaults);
 context.areas.push({shape:'appearance',appearance:{verticalEnvironment:{ceilingHeightFt:5.25,constrainVision:false}}});
 assert.deepEqual(plain(context.sceneVerticalEnvironment()),{...defaults,ceilingHeightFt:5.25,constrainVision:false});
 for(const value of [NaN,Infinity,-5,0,'5'])assert.equal(context.normalizeSceneVerticalEnvironment({ceilingHeightFt:value}).ceilingHeightFt,null);
 assert.equal(context.normalizeSceneVerticalEnvironment({ceilingHeightFt:5.3}).ceilingHeightFt,5.25);
 context.areas.length=0;
 assert.equal(context.sceneVerticalEnvironment().ceilingHeightFt,null);
});
test('vertical settings use standard scene deltas and preserve conflicting GM edits',()=>{
 const context=environment();
 const prior={roomId:'appearance',shape:'appearance',appearance:{verticalEnvironment:{ceilingHeightFt:5,combatReminder:true},ambient:{level:1}}};
 const remote=structuredClone(prior),local=structuredClone(prior);
 remote.appearance.verticalEnvironment.ceilingHeightFt=7.25;
 assert.equal(context.compactAppearanceSettings(prior,remote),null);
 const delta=plain(context.sceneDelta({areas:[prior],pieces:[],tokens:[]},{areas:[remote],pieces:[],tokens:[]}));
 assert.equal(delta.length,1);
 assert.equal(delta[0].item.appearance.verticalEnvironment.ceilingHeightFt,7.25);
 local.appearance.verticalEnvironment={combatReminder:true,ceilingHeightFt:5};
 context.mergeRoomOpeningState(local,prior,remote);
 assert.equal(local.appearance.verticalEnvironment.ceilingHeightFt,7.25,'equal objects merge regardless of key order');
 local.appearance.verticalEnvironment.ceilingHeightFt=9;
 context.mergeRoomOpeningState(local,remote,prior);
 assert.equal(local.appearance.verticalEnvironment.ceilingHeightFt,9,'pending local changes are retained');
 const created={roomId:'appearance',shape:'appearance',appearance:{}};
 context.mergeRoomOpeningState(created,undefined,remote);
 assert.equal(created.appearance.verticalEnvironment.ceilingHeightFt,7.25);
 context.mergeRoomOpeningState(created,remote,prior);
 assert.equal(created.appearance.verticalEnvironment.ceilingHeightFt,5);
 const removed=structuredClone(prior);delete removed.appearance.verticalEnvironment;
 context.mergeRoomOpeningState(created,prior,removed);
 assert.equal(Object.hasOwn(created.appearance,'verticalEnvironment'),false);
});
