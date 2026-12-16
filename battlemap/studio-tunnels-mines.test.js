const test=require('node:test'),assert=require('node:assert/strict'),mines=require('./studio-tunnels-mines.js');
const roots=Object.keys(mines.catalog).filter(k=>mines.catalog[k].family==='roots');
const geology=Object.keys(mines.catalog).filter(k=>mines.catalog[k].family==='geology');
const minerals=Object.keys(mines.catalog).filter(k=>mines.catalog[k].family==='minerals');
const pods=Object.keys(mines.catalog).filter(k=>mines.catalog[k].family==='pods');
test('24 catalog entries, all twenty-four ready',()=>{
 assert.deepEqual(Object.keys(mines.familyLabels).map(f=>Object.values(mines.catalog).filter(k=>k.family===f).length),[6,8,4,6]);
 assert.deepEqual(mines.readyKinds(),[...roots,...geology,...minerals,...pods]);
 for(const [k,d] of Object.entries(mines.catalog)){
  const v=mines.settings(k);
  assert.deepEqual(mines.dimensions(k),d.feet.map(n=>n/5));
  assert.deepEqual(mines.settings(k,JSON.parse(JSON.stringify(v))),v);
  assert.equal(v.furnMove,false);assert.equal(v.furnVision,false);
  assert.ok(mines.mesh(k).length>0);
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

test('eight geology meshes are finite, bounded, deterministic and distinct',()=>{
 const signatures=new Set();
 for(const kind of geology){
  const raw={bioSeed:73};
  for(let detail=0;detail<3;detail++){
   const faces=mines.mesh(kind,raw,detail);
   assert.ok(faces.length>12&&faces.length<2500,kind+': '+faces.length);
   assert.strictEqual(mines.mesh(kind,raw,detail),faces);
   const pts=faces.flatMap(f=>f.points);
   for(const p of pts)assert.ok(p.length===3&&p.every(Number.isFinite)&&Math.abs(p[0])<=.500001&&Math.abs(p[1])<=.500001&&p[2]>=-1e-8&&p[2]<=1.000001,kind);
   for(let i=0;i<3;i++){
    assert.ok(Math.abs(Math.min(...pts.map(p=>p[i]))-(i===2?0:-.5))<1e-8,kind);
    assert.ok(Math.abs(Math.max(...pts.map(p=>p[i]))-(i===2?1:.5))<1e-8,kind);
   }
   if(detail===1)signatures.add(JSON.stringify(faces));
  }
  assert.notDeepEqual(mines.mesh(kind,raw),mines.mesh(kind,{bioSeed:74}));
  assert.notDeepEqual(mines.mesh(kind,raw,0),mines.mesh(kind,raw,2));
 }
 assert.equal(signatures.size,8);
});
test('hanging stone is vertically mirrored with reversed winding and ceiling mount',()=>{
 for(const [up,down] of [['mineStalagmite','mineStalactite'],['stalagmiteCluster','stalactiteCluster']]){
  const a=mines.mesh(up,{bioSeed:8}),b=mines.mesh(down,{bioSeed:8});
  assert.equal(mines.settings(down).mineMount,'ceiling');
  assert.equal(mines.settings(up).mineMount,'floor');
  assert.deepEqual(b,a.map(f=>({...f,points:f.points.map(([x,y,z])=>[x,y,1-z]).reverse()})));
 }
});
test('geology editor persists settings and uses material palettes',()=>{
 const s=mines.settings('naturalRockArch',{geoOpening:85,geoCount:2,geoTaper:9,geoIrregularity:23,geoLayering:91,geoHeightVariation:15,mineMaterial:'obsidian',furnWidth:70,furnVision:true});
 assert.deepEqual(mines.settings('naturalRockArch',JSON.parse(JSON.stringify(s))),s);
 assert.equal(s.furnColor,mines.materials.geology.obsidian.color);
 assert.equal(s.geoOpening,85);assert.equal(s.furnMove,false);assert.equal(s.furnVision,true);
 assert.deepEqual(mines.dimensions('naturalRockArch',s),[6,1,2.4]);
});
test('stone arch has an open lower passage',()=>{
 const pts=mines.mesh('naturalRockArch',{bioSeed:7}).flatMap(f=>f.points);
 assert.ok(pts.filter(p=>p[2]<.45).every(p=>Math.abs(p[0])>.15));
});

test('four mineral meshes are finite, bounded, deterministic, faceted and distinct',()=>{
 const signatures=new Set();
 for(const kind of minerals){
  const raw={bioSeed:73};
  for(let detail=0;detail<3;detail++){
   const faces=mines.mesh(kind,raw,detail);
   assert.ok(faces.length>20&&faces.length<2500,kind+': '+faces.length);
   assert.strictEqual(mines.mesh(kind,raw,detail),faces);
   assert.ok(faces.some(f=>f.material==='accent')&&faces.some(f=>f.material==='base'));
   assert.ok(faces.every(f=>f.points.length===3&&Number.isFinite(f.tone)));
   const pts=faces.flatMap(f=>f.points);
   for(const p of pts)assert.ok(p.length===3&&p.every(Number.isFinite)&&Math.abs(p[0])<=.500001&&Math.abs(p[1])<=.500001&&p[2]>=-1e-8&&p[2]<=1.000001,kind);
   for(let i=0;i<3;i++){
    assert.ok(Math.abs(Math.min(...pts.map(p=>p[i]))-(i===2?0:-.5))<1e-8,kind);
    assert.ok(Math.abs(Math.max(...pts.map(p=>p[i]))-(i===2?1:.5))<1e-8,kind);
   }
   if(detail===1)signatures.add(JSON.stringify(faces));
  }
  assert.notDeepEqual(mines.mesh(kind,raw),mines.mesh(kind,{bioSeed:74}));
  assert.notDeepEqual(mines.mesh(kind,raw,0),mines.mesh(kind,raw,2));
  assert.notDeepEqual(mines.mesh(kind,{...raw,mineralDensity:0}),mines.mesh(kind,{...raw,mineralDensity:100}));
 }
 assert.equal(signatures.size,4);
});
test('mineral settings and all eleven material palettes round trip',()=>{
 assert.equal(Object.keys(mines.materials.minerals).length,11);
 for(const [mineMaterial,palette] of Object.entries(mines.materials.minerals)){
  const s=mines.settings('exposedMineralVein',{mineMaterial,mineralDensity:3,mineralSize:82,mineralVariation:21,mineralSpread:93,mineralOpening:17,furnDepth:70});
  assert.deepEqual(mines.settings('exposedMineralVein',JSON.parse(JSON.stringify(s))),s);
  assert.equal(s.furnColor,palette.color);assert.equal(s.furnAccent,palette.accent);
  assert.equal(s.mineMount,'wall');assert.equal(s.furnMove,false);assert.equal(s.furnVision,false);
  assert.deepEqual(mines.dimensions('exposedMineralVein',s),[1.6,.8,1]);
 }
});
test('geode cavity is not capped on its outward-facing side and aperture is adjustable',()=>{
 const opts={bioSeed:9,mineralDensity:0,mineralSize:0,mineralVariation:0};
 const faces=mines.mesh('openGeode',opts);
 // Intersect a center ray along local Y at z=.5. No shell triangle
 // intersects the central opening in the front half of the mesh.
 function intersections(f){
  const [a,b,c]=f.points,dx=b[0]-a[0],dz=b[2]-a[2],ex=c[0]-a[0],ez=c[2]-a[2],det=dx*ez-dz*ex;
  if(Math.abs(det)<1e-9)return [];
  const u=(-a[0]*ez-(.5-a[2])*ex)/det,w=(dx*(.5-a[2])+dz*a[0])/det;
  return u>=0&&w>=0&&u+w<=1?[a[1]+u*(b[1]-a[1])+w*(c[1]-a[1])]:[];
 }
 const hits=faces.flatMap(intersections);
 assert.ok(hits.length>0);assert.ok(hits.every(y=>y>-.10),JSON.stringify(hits));
 assert.notDeepEqual(mines.mesh('openGeode',{...opts,mineralOpening:0}),mines.mesh('openGeode',{...opts,mineralOpening:100}));
});

test('six biological meshes are distinct, deterministic, finite and normalized',()=>{
 const signatures=new Set();
 for(const kind of pods){
  for(let detail=0;detail<3;detail++){
   const raw={bioSeed:73},faces=mines.mesh(kind,raw,detail);
   assert.ok(faces.length>20&&faces.length<5000,kind+': '+faces.length);
   assert.strictEqual(mines.mesh(kind,raw,detail),faces);
   assert.ok(faces.every(f=>f.points.length===3&&Number.isFinite(f.tone)&&['base','accent'].includes(f.material)));
   assert.ok(faces.some(f=>f.material==='base')&&faces.some(f=>f.material==='accent'),kind);
   const pts=faces.flatMap(f=>f.points);
   for(const p of pts)assert.ok(p.length===3&&p.every(Number.isFinite)&&Math.abs(p[0])<=.500001&&Math.abs(p[1])<=.500001&&p[2]>=-1e-8&&p[2]<=1.000001,kind);
   for(let i=0;i<3;i++){
    assert.ok(Math.abs(Math.min(...pts.map(p=>p[i]))-(i===2?0:-.5))<1e-8,kind);
    assert.ok(Math.abs(Math.max(...pts.map(p=>p[i]))-(i===2?1:.5))<1e-8,kind);
   }
   if(detail===1)signatures.add(JSON.stringify(faces));
  }
  assert.notDeepEqual(mines.mesh(kind,{bioSeed:73}),mines.mesh(kind,{bioSeed:74}));
  assert.notDeepEqual(mines.mesh(kind,{bioSeed:73},0),mines.mesh(kind,{bioSeed:73},2));
  for(const value of [0,100]){
   const mesh=mines.mesh(kind,{bioSeed:0,podCount:value,podTaper:value,podRidges:value,podTexture:value,podVariation:value},2);
   assert.ok(mesh.length<5000&&mesh.every(f=>f.points.every(p=>p.every(Number.isFinite))),kind);
  }
 }
 assert.equal(signatures.size,6);
});
test('cluster density, cocoon windings and shell shapes respond to editor settings',()=>{
 const raw={bioSeed:123};
 assert.ok(mines.mesh('eggCluster',{...raw,podCount:100}).length>mines.mesh('eggCluster',{...raw,podCount:0}).length);
 assert.ok(mines.mesh('silkenCocoon',{...raw,podRidges:100}).length>mines.mesh('silkenCocoon',{...raw,podRidges:0}).length);
 for(const kind of pods){
  assert.notDeepEqual(mines.mesh(kind,{...raw,podTaper:0}),mines.mesh(kind,{...raw,podTaper:100}));
  assert.notDeepEqual(mines.mesh(kind,{...raw,podTexture:0}),mines.mesh(kind,{...raw,podTexture:100}));
 }
});
test('cocoon has a narrow tether at ceiling end',()=>{
 assert.equal(mines.settings('silkenCocoon').mineMount,'ceiling');
 const pts=mines.mesh('silkenCocoon',{bioSeed:41}).flatMap(f=>f.points);
 const width=p=>Math.max(...p.map(v=>v[0]))-Math.min(...p.map(v=>v[0]));
 assert.ok(width(pts.filter(p=>p[2]>.95))<.35*width(pts.filter(p=>p[2]>.25&&p[2]<.60)));
 for(const k of pods.filter(k=>k!=='silkenCocoon'))assert.equal(mines.settings(k).mineMount,'floor');
});
test('biological settings and five materials survive JSON import',()=>{
 assert.equal(Object.keys(mines.materials.pods).length,5);
 for(const [mineMaterial,palette] of Object.entries(mines.materials.pods)){
  const s=mines.settings('organicPod',{mineMaterial,podCount:3,podRidges:86,podTaper:27,podTexture:83,podVariation:32,furnWidth:70});
  assert.deepEqual(mines.settings('organicPod',JSON.parse(JSON.stringify(s))),s);
  assert.equal(s.furnColor,palette.color);assert.equal(s.furnAccent,palette.accent);
  assert.equal(s.furnMove,false);assert.equal(s.furnVision,false);
  assert.deepEqual(mines.dimensions('organicPod',s),[2,1,1.6]);
 }
});
