const test=require('node:test'),assert=require('node:assert/strict'),mines=require('./studio-tunnels-mines.js');
const roots=Object.keys(mines.catalog).filter(k=>mines.catalog[k].family==='roots');
test('24 catalog entries, only six ready',()=>{
 assert.deepEqual(Object.keys(mines.familyLabels).map(f=>Object.values(mines.catalog).filter(k=>k.family===f).length),[6,8,4,6]);
 assert.deepEqual(mines.readyKinds(),roots);
 for(const [k,d] of Object.entries(mines.catalog)){
  const v=mines.settings(k);
  assert.deepEqual(mines.dimensions(k),d.feet.map(n=>n/5));
  assert.deepEqual(mines.settings(k,JSON.parse(JSON.stringify(v))),v);
  assert.equal(v.furnMove,false);assert.equal(v.furnVision,false);
  if(!roots.includes(k))assert.equal(mines.mesh(k),null);
 }
 assert.equal(mines.settings('__proto__'),null);
});
test('all root meshes finite, bounded, distinct, deterministic and detail-sensitive',()=>{
 const signatures=new Set();
 for(const kind of roots){
  const raw={bioSeed:73};
  for(let detail=0;detail<3;detail++){
   const faces=mines.mesh(kind,raw,detail);
   assert.ok(faces.length>20&&faces.length<2500,kind+': '+faces.length);
   assert.strictEqual(mines.mesh(kind,raw,detail),faces);
   const pts=faces.flatMap(f=>f.points);
   for(const p of pts)assert.ok(p.length===3&&p.every(Number.isFinite)&&Math.abs(p[0])<=.500001&&Math.abs(p[1])<=.500001&&p[2]>=-1e-8&&p[2]<=1.000001,kind);
   for(let i=0;i<3;i++){
    assert.ok(Math.abs(Math.min(...pts.map(p=>p[i]))-(i===2?0:-.5))<1e-8);
    assert.ok(Math.abs(Math.max(...pts.map(p=>p[i]))-(i===2?1:.5))<1e-8);
   }
   if(detail===1)signatures.add(JSON.stringify(faces));
  }
  assert.notDeepEqual(mines.mesh(kind,raw),mines.mesh(kind,{bioSeed:74}));
  assert.notDeepEqual(mines.mesh(kind,raw,0),mines.mesh(kind,raw,2));
  const first=mines.mesh(kind,raw,1);
  for(let i=100;i<205;i++)mines.mesh(kind,{bioSeed:i},0);
  assert.deepEqual(mines.mesh(kind,raw,1),first);
 }
 assert.equal(signatures.size,6);
});
test('independent dimensions and root editor settings survive JSON',()=>{
 const s=mines.settings('rootArch',{furnWidth:70,furnDepth:17.5,furnHeight:35,rootBranching:90,rootThickness:15,rootTangle:19,rootOpening:22,bioSeed:0,furnColor:'#ABCDEF',furnMove:true,furnVision:false,mineMaterial:'rottenWood'});
 assert.deepEqual(mines.dimensions('rootArch',s),[4,.5,3]);
 assert.deepEqual(mines.settings('rootArch',JSON.parse(JSON.stringify(s))),s);
 assert.equal(s.bioSeed,0);assert.equal(s.rootOpening,22);assert.equal(s.furnColor,'#abcdef');assert.equal(s.furnMove,true);assert.equal(s.furnVision,false);
});
test('root arches preserve a clear central path at nominal settings',()=>{
 const faces=mines.mesh('rootArch',{bioSeed:7});
 const lower=faces.flatMap(f=>f.points).filter(p=>p[2]<.45);
 assert.ok(lower.every(p=>Math.abs(p[0])>.15));
});
