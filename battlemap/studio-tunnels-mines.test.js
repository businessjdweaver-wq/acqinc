const test=require('node:test');
const assert=require('node:assert/strict');
const mines=require('./studio-tunnels-mines.js');
test('catalog covers all 24 planned kinds, without exposing unimplemented generators',()=>{
 const kinds=Object.keys(mines.catalog);
 assert.deepEqual(Object.keys(mines.familyLabels).map(f=>kinds.filter(k=>mines.catalog[k].family===f).length),[6,8,4,6]);
 assert.deepEqual(mines.readyKinds(),[]);
 for(const k of kinds){
  const d=mines.catalog[k],s=mines.settings(k);
  assert.ok(d.feet.every(n=>n>0));
  assert.ok(Object.hasOwn(mines.materials[d.family],d.preset));
  assert.deepEqual(mines.dimensions(k),d.feet.map(n=>n/5));
  assert.equal(s.furnMove,false);
  assert.equal(s.furnVision,false);
  assert.equal(mines.mesh(k),null);
  assert.deepEqual(mines.settings(k,JSON.parse(JSON.stringify(s))),s);
 }
 assert.equal(mines.settings('tree'),null);
 assert.equal(mines.settings('__proto__'),null);
});
test('normalization, independent dimensions and seed reproducibility',()=>{
 const s=mines.settings('exposedRoots',{furnWidth:70,furnDepth:17.5,furnHeight:35,bioSeed:0,furnColor:'#ABCDEF',furnMove:true,furnVision:false,mineMaterial:'rottenWood'});
 assert.deepEqual(mines.dimensions('exposedRoots',s),[4,1.5,.4]);
 assert.equal(s.bioSeed,0);
 assert.equal(s.furnColor,'#abcdef');
 assert.equal(s.furnMove,true);
 assert.equal(s.furnVision,false);
 assert.equal(s.mineMaterial,'rottenWood');
 assert.equal(mines.settings('rootArch',{furnWidth:Infinity,bioSeed:-1,mineMaterial:'ice'}).bioSeed,1);
 const a=mines.random(73),b=mines.random(73);
 assert.deepEqual(Array.from({length:20},a),Array.from({length:20},b));
});
test('registered geometry is seeded, cached, bounded and isolated by detail',()=>{
 let calls=0;
 mines.register('exposedRoots',(settings,rand,detail)=>{calls++;return [{points:[[0,0,0],[rand(),0,0],[0,1,detail]],tone:1,material:'base'}]});
 assert.deepEqual(mines.readyKinds(),['exposedRoots']);
 assert.throws(()=>mines.register('exposedRoots',()=>[]));
 const a=mines.mesh('exposedRoots',{bioSeed:3});
 assert.strictEqual(mines.mesh('exposedRoots',{bioSeed:3}),a);
 assert.equal(calls,1);
 assert.notDeepEqual(mines.mesh('exposedRoots',{bioSeed:4}),a);
 assert.notDeepEqual(mines.mesh('exposedRoots',{bioSeed:3},2),a);
 for(let n=10;n<110;n++)mines.mesh('exposedRoots',{bioSeed:n});
 const regenerated=mines.mesh('exposedRoots',{bioSeed:3});
 assert.notStrictEqual(regenerated,a);
 assert.deepEqual(regenerated,a);
});
