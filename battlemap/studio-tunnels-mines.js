/* Tunnels & Mines: shared catalog and deterministic procedural geometry contract.
   Keep this module independent of DOM, scene state, and external assets.
   The engine must expose only kinds returned by readyKinds(). */
const tunnelsMines = (() => {
  'use strict';
  const familyLabels = Object.freeze({
    roots: 'Roots & Root Formations',
    geology: 'Geological Formations',
    minerals: 'Crystals & Minerals',
    pods: 'Eggs, Cocoons & Pods'
  });
  const material = (color, accent) => Object.freeze({color, accent});
  const materials = Object.freeze({
    roots: Object.freeze({
      wood: material('#705039','#967454'),
      paleWood: material('#a38a68','#d3ba90'),
      rottenWood: material('#42372c','#786651'),
      corruptedWood: material('#362c35','#81556b')
    }),
    geology: Object.freeze({
      limestone: material('#aba495','#d2c8ad'),
      granite: material('#777b80','#b3b2b0'),
      sandstone: material('#b99068','#dfbe91'),
      basalt: material('#49494f','#72727b'),
      obsidian: material('#282831','#595465'),
      ice: material('#9ccbdc','#d5edf5')
    }),
    minerals: Object.freeze({
      quartz: material('#c6dce5','#f2f6f8'),
      amethyst: material('#7656a0','#c3a5e5'),
      emerald: material('#287b55','#78d7a4'),
      sapphire: material('#385e95','#83b4ec'),
      ruby: material('#9e344b','#e48c9c'),
      jade: material('#588c79','#a7d6b5'),
      goldOre: material('#68605a','#d8ad42'),
      silverOre: material('#686d75','#cdd4df'),
      copperOre: material('#686051','#b97045'),
      ironOre: material('#595556','#a1624c'),
      magicalCrystal: material('#487b9d','#b2eaf4')
    }),
    pods: Object.freeze({
      shell: material('#c8b99b','#8a755d'),
      silk: material('#b8b0a0','#e7e0cd'),
      organic: material('#73644c','#ae936e'),
      seed: material('#74613d','#a79660'),
      amber: material('#b4752d','#edbe62')
    })
  });
  // Dimensions are feet (width, depth, height); normalized mesh coordinates
  // are centered on X/Y [-.5,.5], with local Z in [0,1].
  const catalog = Object.freeze(Object.fromEntries([
    ['exposedRoots','Exposed roots','roots',[10,15,2],'wood','floor'],
    ['tangledRootMound','Tangled root mound','roots',[10,10,5],'wood','floor'],
    ['rootArch','Root arch','roots',[10,5,15],'wood','floor'],
    ['hangingRoots','Hanging roots','roots',[5,5,10],'wood','ceiling'],
    ['heartroot','Heartroot','roots',[10,10,10],'wood','floor'],
    ['rootNexus','Root nexus','roots',[15,15,8],'wood','floor'],
    ['mineStalagmite','Stalagmite','geology',[3,3,8],'limestone','floor'],
    ['stalagmiteCluster','Stalagmite cluster','geology',[10,10,8],'limestone','floor'],
    ['mineStalactite','Stalactite','geology',[3,3,8],'limestone','ceiling'],
    ['stalactiteCluster','Stalactite cluster','geology',[10,10,8],'limestone','ceiling'],
    ['naturalStoneColumn','Natural stone column','geology',[5,5,15],'limestone','floor'],
    ['naturalRockArch','Natural rock arch','geology',[15,5,12],'limestone','floor'],
    ['basaltCluster','Basalt cluster','geology',[10,10,8],'basalt','floor'],
    ['rubbleMound','Rubble mound','geology',[10,10,3],'granite','floor'],
    ['crystalCluster','Crystal cluster','minerals',[5,5,5],'quartz','floor'],
    ['crystalMonolith','Crystal monolith','minerals',[5,5,12],'quartz','floor'],
    ['exposedMineralVein','Exposed mineral vein','minerals',[8,2,5],'goldOre','wall'],
    ['openGeode','Open geode','minerals',[5,5,4],'amethyst','floor'],
    ['giantEgg','Giant egg','pods',[3,3,5],'shell','floor'],
    ['eggCluster','Egg cluster','pods',[5,5,3],'shell','floor'],
    ['silkenCocoon','Silken cocoon','pods',[3,3,7],'silk','ceiling'],
    ['organicPod','Organic pod','pods',[5,5,8],'organic','floor'],
    ['seedPod','Seed pod','pods',[3,3,5],'seed','floor'],
    ['amberEnclosure','Amber enclosure','pods',[5,5,10],'amber','floor']
  ].map(([kind,name,family,feet,preset,mount]) => [kind,Object.freeze({
    kind,name,family,feet:Object.freeze(feet),preset,mount
  })])));
  const has = kind => Object.hasOwn(catalog,kind);
  const clamp = (n,min,max,fallback) => Number.isFinite(n) ? Math.max(min,Math.min(max,n)) : fallback;
  const color = (value,fallback) => typeof value==='string' && /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : fallback;
  const seed = value => Number.isInteger(value) && value>=0 && value<=0xffffffff ? value : 1;
  function random(value=1) {
    let state=seed(value);
    return () => ((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
  }
  // Use existing editor field names; 35 denotes nominal size, independent
  // axes. Defaults are decorative until an explicit obstacle is selected.
  function settings(kind,raw={}) {
    if(!has(kind)) return null;
    const def=catalog[kind], presets=materials[def.family];
    const preset=Object.hasOwn(presets,raw.mineMaterial) ? raw.mineMaterial : def.preset;
    const palette=presets[preset];
    return {
      componentKind:kind,
      furnWidth:clamp(raw.furnWidth,1,100,35),
      furnDepth:clamp(raw.furnDepth,1,100,35),
      furnHeight:clamp(raw.furnHeight,1,100,35),
      furnDetail:clamp(raw.furnDetail,0,100,50),
      furnColor:color(raw.furnColor,palette.color),
      furnAccent:color(raw.furnAccent,palette.accent),
      furnMove:raw.furnMove===true,
      furnVision:raw.furnVision===true,
      bioSeed:seed(raw.bioSeed),
      ...(def.family==='roots'?{
        rootBranching:clamp(raw.rootBranching,0,100,50),
        rootThickness:clamp(raw.rootThickness,0,100,50),
        rootTangle:clamp(raw.rootTangle,0,100,45),
        rootOpening:clamp(raw.rootOpening,0,100,60)
      }:{}),
      ...(def.family==='geology'?{
        geoCount:clamp(raw.geoCount,0,100,50),
        geoTaper:clamp(raw.geoTaper,0,100,75),
        geoIrregularity:clamp(raw.geoIrregularity,0,100,55),
        geoOpening:clamp(raw.geoOpening,0,100,60),
        geoHeightVariation:clamp(raw.geoHeightVariation,0,100,50),
        geoLayering:clamp(raw.geoLayering,0,100,40)
      }:{}),
      ...(def.family==='minerals'?{
        mineralDensity:clamp(raw.mineralDensity,0,100,50),
        mineralSize:clamp(raw.mineralSize,0,100,50),
        mineralVariation:clamp(raw.mineralVariation,0,100,50),
        mineralOpening:clamp(raw.mineralOpening,0,100,62),
        mineralSpread:clamp(raw.mineralSpread,0,100,50)
      }:{}),
      ...(def.family==='pods'?{
        podCount:clamp(raw.podCount,0,100,50),
        podTaper:clamp(raw.podTaper,0,100,55),
        podRidges:clamp(raw.podRidges,0,100,45),
        podTexture:clamp(raw.podTexture,0,100,45),
        podVariation:clamp(raw.podVariation,0,100,50)
      }:{}),
      mineMaterial:preset,
      mineMount:['floor','ceiling','wall'].includes(raw.mineMount) ? raw.mineMount : def.mount
    };
  }
  function dimensions(kind,raw={}) {
    const v=settings(kind,raw);
    if(!v) return null;
    return catalog[kind].feet.map((ft,i)=>ft/5*[v.furnWidth,v.furnDepth,v.furnHeight][i]/35);
  }
  const generators=new Map(),cache=new Map(),cacheLimit=96;
  function register(kind,generator) {
    if(!has(kind)||typeof generator!=='function'||generators.has(kind)) throw new TypeError('Invalid or duplicate Tunnels & Mines generator: '+kind);
    generators.set(kind,generator);
  }
  function readyKinds() {return Object.keys(catalog).filter(kind=>generators.has(kind));}
  // A generator receives normalized settings and deterministic random().
  // Output uses the existing face contract: {points,tone,material}.
  // Never invoke a placeholder generator for an unfinished component.
  function mesh(kind,raw={},detail=1) {
    if(!has(kind)||!generators.has(kind)) return null;
    const v=settings(kind,raw),level=Math.round(clamp(detail,0,2,1));
    const key=JSON.stringify([v,level]);
    if(cache.has(key)) {
      const result=cache.get(key);cache.delete(key);cache.set(key,result);return result;
    }
    const result=generators.get(kind)(v,random(v.bioSeed),level);
    if(!Array.isArray(result)||!result.length) throw new TypeError('Empty Tunnels & Mines mesh: '+kind);
    if(cache.size>=cacheLimit) cache.delete(cache.keys().next().value);
    cache.set(key,result);
    return result;
  }
  return Object.freeze({familyLabels,materials,catalog,has,settings,dimensions,random,register,readyKinds,mesh});
})();

// Root geometry: tapered, ridged tubes with continuous bends, secondary
// branches and knots. All local faces are normalized to their actual bounds
// so the component's visual size agrees with the editor and collision size.
function tunnelsMinesRootMesh(v,rand,detail){
 const faces=[],n=[5,7,9][detail],steps=[4,6,8][detail],tau=2*Math.PI;
 const thickness=.65+.85*v.rootThickness/100,tangle=v.rootTangle/100;
 const count=Math.round(2+5*v.rootBranching/100);
 const mix=(a,b,t)=>a.map((x,i)=>x+(b[i]-x)*t);
 const norm=a=>{const length=Math.hypot(...a)||1;return a.map(x=>x/length)};
 const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
 const emit=(points,tone,material='base')=>faces.push({points,tone,material});
 // Catmull-Rom interpolation keeps elbows smooth even at low detail.
 function interpolate(path,t){
  const k=Math.min(path.length-2,Math.floor(t*(path.length-1))),s=t*(path.length-1)-k;
  const a=path[Math.max(0,k-1)],b=path[k],c=path[k+1],d=path[Math.min(path.length-1,k+2)];
  return b.map((x,i)=>.5*((2*x)+(-a[i]+c[i])*s+(2*a[i]-5*x+4*c[i]-d[i])*s*s+(-a[i]+3*x-3*c[i]+d[i])*s*s*s));
 }
 function tube(path,start,end,material='base'){
  const segments=Math.max(steps,(path.length-1)*2),phase=rand()*tau;
  const centers=Array.from({length:segments+1},(_,i)=>interpolate(path,i/segments));
  let previous=null;
  const rings=centers.map((p,i)=>{
   const tangent=norm(centers[Math.min(i+1,segments)].map((x,k)=>x-centers[Math.max(0,i-1)][k]));
   let side=previous?norm(previous.map((x,k)=>x-tangent[k]*previous.reduce((s,y,j)=>s+y*tangent[j],0))):norm(cross(tangent,Math.abs(tangent[2])>.85?[0,1,0]:[0,0,1]));
   if(Math.hypot(...side)<.1)side=norm(cross(tangent,[0,1,0]));
   previous=side;const up=norm(cross(tangent,side));
   const radius=(start+(end-start)*(i/segments))*thickness;
   return Array.from({length:n},(_,j)=>{
    const a=j*tau/n,r=radius*(1+.14*Math.sin(a*3+phase+i*.35));
    return p.map((x,k)=>x+r*(side[k]*Math.cos(a)+up[k]*Math.sin(a)));
   });
  });
  for(let i=1;i<rings.length;i++)for(let j=0;j<n;j++){
   const k=(j+1)%n,tone=.70+.28*(.5+.5*Math.cos(j*tau/n+phase))+.03*Math.sin(i+j);
   const mat=j%4===0&&material==='base'?'accent':material;
   // Split the curved strip into triangles (nonplanar quads may not tessellate reliably).
   emit([rings[i-1][j],rings[i-1][k],rings[i][k]],tone,mat);
   emit([rings[i-1][j],rings[i][k],rings[i][j]],tone,mat);
  }
  emit([...rings[0]].reverse(),.78,material);emit(rings.at(-1),.9,material);
 }
 function radial(i,total,origin=[0,0,.16],endZ=.08,base=.065){
  const a=(i+(rand()-.5)*.6)*tau/total,dx=Math.cos(a),dy=Math.sin(a),bend=(rand()-.5)*tangle*.36;
  const path=[origin,[dx*.15-dy*bend,dy*.15+dx*bend,.22+rand()*.12],[dx*.30+dy*bend,dy*.30-dx*bend,endZ+.10],[dx*.46,dy*.46,endZ]];
  tube(path,base,.007);
  if(v.rootBranching>25){
   const b=path[2],side=i%2?1:-1;
   tube([path[1],mix(path[1],b,.75).map((x,k)=>x+(k===0?dy:k===1?-dx:0)*side*.09),[dx*.35+dy*.13*side,dy*.35-dx*.13*side,endZ]],base*.48,.004);
  }
 }
 switch(v.componentKind){
 case 'exposedRoots':
  for(let i=0;i<count;i++)radial(i,count,[0,0,.26],.04,.065);
  break;
 case 'tangledRootMound':
  for(let i=0;i<count+2;i++){
   const a=(i+rand()*.4)*tau/(count+2),b=a+Math.PI*(.6+tangle*.6),c=a+Math.PI;
   tube([[.46*Math.cos(a),.46*Math.sin(a),.04],[.23*Math.cos(b),.23*Math.sin(b),.55],[.18*Math.cos(c),.18*Math.sin(c),.77],[.45*Math.cos(c),.45*Math.sin(c),.12]],.065,.035);
  }break;
 case 'rootArch':{
  const opening=.23+.17*v.rootOpening/100;
  for(let i=0;i<Math.max(2,count-1);i++){
   const y=(i/(Math.max(2,count-1)-1)-.5)*.48;
   tube([[-.43,y,.04],[-opening,y+.06*Math.sin(i),.48],[-opening*.63,y-.05,.78],[0,y+.06,.87],[opening*.65,y-.06,.78],[opening,y,.48],[.43,y,.04]],.048+.015*rand(),.045);
  }
  // Small terminal roots splay away from the passage, not into it.
  for(const sign of [-1,1])for(let i=0;i<2;i++)tube([[sign*opening,0,.28],[sign*.43,(i-.5)*.18,.1],[sign*.49,(i-.5)*.38,.03]],.035,.006);
  break;
 }
 case 'hangingRoots':
  for(let i=0;i<count+2;i++){
   const a=i*tau/(count+2),x=.35*Math.cos(a),y=.35*Math.sin(a),end=.05+rand()*.35,bend=.13*tangle;
   tube([[x,y,.97],[x+Math.sin(a)*bend,y-Math.cos(a)*bend,.68],[x-Math.sin(a)*bend,y+Math.cos(a)*bend,.36+end*.25],[x*.75,y*.75,end]],.052,.005);
   if(v.rootBranching>35)tube([[x,y,.78],[x*.65,y*.65,.48],[x*.4,y*.4,end+.1]],.023,.004);
  }break;
 case 'heartroot':
  // Thick central heart and intertwined vascular roots, not a sphere decal.
  tube([[0,0,.08],[-.04,0,.28],[.02,.02,.48],[.08,0,.70],[0,0,.86]],.20,.09);
  for(let i=0;i<count;i++){
   const a=i*tau/count,dx=Math.cos(a),dy=Math.sin(a);
   tube([[dx*.45,dy*.45,.05],[dx*.25,dy*.25,.25],[dx*.14,dy*.14,.62],[dx*.05,dy*.05,.83]],.075,.036,i%3===0?'accent':'base');
  }break;
 case 'rootNexus':
  for(let i=0;i<count+2;i++){
   const a=i*tau/(count+2),dx=Math.cos(a),dy=Math.sin(a),end=.6+rand()*.29;
   tube([[dx*.46,dy*.46,.03],[dx*.30,dy*.30,.20],[dx*.12-dy*.10*tangle,dy*.12+dx*.10*tangle,.45],[dx*.04,dy*.04,end]],.10,.045);
  }break;
 }
 const low=[Infinity,Infinity,Infinity],high=[-Infinity,-Infinity,-Infinity];
 for(const f of faces)for(const p of f.points)for(let i=0;i<3;i++){low[i]=Math.min(low[i],p[i]);high[i]=Math.max(high[i],p[i]);}
 return faces.map(f=>({...f,points:f.points.map(p=>p.map((x,i)=>(x-low[i])/Math.max(1e-8,high[i]-low[i])-(i===2?0:.5)))}));
}
for(const kind of Object.keys(tunnelsMines.catalog).filter(k=>tunnelsMines.catalog[k].family==='roots'))tunnelsMines.register(kind,tunnelsMinesRootMesh);


// Geological geometry uses planar triangular facets and irregular stacked
// cross sections. Coordinates are normalized after assembly, not per stone.
function tunnelsMinesGeologyMesh(v,rand,detail){
 const faces=[],tau=2*Math.PI,rough=v.geoIrregularity/100,taper=v.geoTaper/100,
  heightVariation=v.geoHeightVariation/100,layering=v.geoLayering/100,count=Math.round(3+9*v.geoCount/100);
 const sides=[5,7,9][detail];
 const emit=(points,tone,material='base')=>faces.push({points,tone,material});
 function connect(rings,phase=0){
  for(let i=1;i<rings.length;i++)for(let j=0;j<rings[i].length;j++){
   const q=(j+1)%rings[i].length,a=rings[i-1][j],b=rings[i-1][q],c=rings[i][q],d=rings[i][j];
   const tone=.68+.24*(.5+.5*Math.cos(j*tau/rings[i].length+phase))+.08*(rand()-.5);
   const mat=(i%3===0&&layering>.55)?'accent':'base';
   emit([a,b,c],tone,mat);emit([a,c,d],tone,mat);
  }
  const bottom=rings[0],top=rings.at(-1);
  for(let i=1;i<bottom.length-1;i++)emit([bottom[0],bottom[i+1],bottom[i]],.70);
  for(let i=1;i<top.length-1;i++)emit([top[0],top[i],top[i+1]],.96);
 }
 function rock(x,y,z,r,h,{n=sides,shape='spike',lean=.15}={}){
  const phase=rand()*tau,dx=(rand()-.5)*lean*rough,dy=(rand()-.5)*lean*rough;
  const profile=shape==='basalt'?[[0,1],[.84,1],[1,.93]]:
   shape==='rubble'?[[0,.68],[.28,1],[.73,.76],[1,.32]]:
   shape==='column'?[[0,1],[.12,.82],[.31,.87],[.51,.68],[.72,.84],[.9,.77],[1,.94-taper*.28]]:
   [[0,1],[.20,.88],[.50,.70-taper*.23],[.79,.43-taper*.20],[1,.22*(1-taper)+.026]];
  const baseRad=Array.from({length:n},()=>1+(rand()-.5)*rough*.42);
  const rings=profile.map(([t,width],i)=>Array.from({length:n},(_,j)=>{
   const a=j*tau/n+phase;
   const radius=r*width*baseRad[j]*(1+(rand()-.5)*rough*(shape==='basalt'?.10:.24))*(1+.10*layering*Math.sin(i*2.4));
   return [x+dx*t+Math.cos(a)*radius,y+dy*t+Math.sin(a)*radius,z+h*t];
  }));
  connect(rings,phase);
 }
 function cluster(shape){
  const total=detail===0?Math.max(3,Math.round(count*.65)):count;
  for(let i=0;i<total;i++){
   const a=i*2.399963229728653,dist=i===0?0:.40*Math.sqrt(i/total),x=Math.cos(a)*dist,y=Math.sin(a)*dist;
   const r=(shape==='basalt'?.15:shape==='rubble'?.13:.115)*(1+(rand()-.5)*.55);
   const h=i===0?1:Math.max(.14,1-heightVariation*(.35+rand()*.65));
   rock(x,y,0,r,h,{shape,n:shape==='basalt'?6:sides,lean:shape==='basalt'?.03:.12});
  }
 }
 switch(v.componentKind){
  case 'mineStalagmite':case 'mineStalactite':rock(0,0,0,.45,1);break;
  case 'stalagmiteCluster':case 'stalactiteCluster':cluster('spike');break;
  case 'naturalStoneColumn':rock(0,0,0,.45,1,{shape:'column',lean:.09});break;
  case 'basaltCluster':cluster('basalt');break;
  case 'rubbleMound':{
   const total=detail===0?count:count*2;
   for(let i=0;i<total;i++){
    const angle=i*2.399963229728653,dist=.42*Math.sqrt(i/total);
    const height=(.3+.7*(1-dist/.48))*(1-heightVariation*.5*rand());
    rock(Math.cos(angle)*dist,Math.sin(angle)*dist,0,.13+rand()*.07,height,{shape:'rubble',n:Math.max(4,sides-2),lean:.12});
   }break;
  }
  case 'naturalRockArch':{
   // Build the span from cross sections along an elliptical centerline.
   // The lower legs remain apart, with a genuine open passage beneath.
   const opening=.20+.18*v.geoOpening/100,radius=.115-.045*v.geoOpening/100;
   const segments=[8,12,16][detail],phase=rand()*tau;
   const rings=Array.from({length:segments+1},(_,i)=>{
    const t=i*Math.PI/segments,cx=opening*Math.cos(t),cz=.08+.78*Math.sin(t);
    const nx=Math.cos(t),nz=Math.sin(t),cy=(rand()-.5)*rough*.065;
    return Array.from({length:sides},(_,j)=>{
     const a=j*tau/sides+phase,r=radius*(1+(rand()-.5)*rough*.55);
     return [cx+nx*r*Math.cos(a),cy+.22*Math.sin(a)*(1+(rand()-.5)*rough*.28),cz+nz*r*Math.cos(a)];
    });
   });
   connect(rings,phase);
   // Wide natural shoulders near the feet; do not cross the opening.
   for(const sign of [-1,1])rock(sign*opening,0,0,radius*1.15,.27,{shape:'column',lean:.03});
   break;
  }
 }
 const invert=['mineStalactite','stalactiteCluster'].includes(v.componentKind);
 // Clusters and columns are intentionally built upright, then mirrored in Z
 // for the ceiling-mounted counterparts. Reverse winding after reflection.
 const low=[Infinity,Infinity,Infinity],high=[-Infinity,-Infinity,-Infinity];
 for(const f of faces)for(const p of f.points)for(let i=0;i<3;i++){low[i]=Math.min(low[i],p[i]);high[i]=Math.max(high[i],p[i]);}
 return faces.map(f=>{
  const points=f.points.map(p=>p.map((x,i)=>(x-low[i])/Math.max(1e-8,high[i]-low[i])-(i===2?0:.5)));
  if(invert){for(const p of points)p[2]=1-p[2];points.reverse()}
  return {...f,points};
 });
}
for(const kind of Object.keys(tunnelsMines.catalog).filter(k=>tunnelsMines.catalog[k].family==='geology'))tunnelsMines.register(kind,tunnelsMinesGeologyMesh);


/* Mineral scatter: pointed faceted prisms, ore inclusions on a shallow
   stone backing, and an open, hollow geode shell. No image dependencies. */
function tunnelsMinesMineralMesh(v,rand,detail){
 const faces=[],tau=2*Math.PI,variation=v.mineralVariation/100,size=.55+v.mineralSize/100,
  density=v.mineralDensity/100, sides=[5,6,8][detail],ore=v.mineMaterial.endsWith('Ore');
 const emit=(points,tone,material='base')=>faces.push({points,tone,material});
 const norm=p=>{const l=Math.hypot(...p)||1;return p.map(x=>x/l)};
 const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
 function crystal(origin,direction,r,h,mat='base',n=sides){
  const axis=norm(direction),u=norm(cross(axis,Math.abs(axis[2])>.9?[0,1,0]:[0,0,1])),w=cross(axis,u),phase=rand()*tau;
  const shoulder=.65+rand()*.17,tip=h*(.92+rand()*.08);
  const ring=(t,rad)=>Array.from({length:n},(_,j)=>{
   const a=j*tau/n+phase;
   return origin.map((x,k)=>x+axis[k]*h*t+rad*(u[k]*Math.cos(a)+w[k]*Math.sin(a)));
  });
  const lower=ring(0,r*.86),upper=ring(shoulder,r),point=origin.map((x,k)=>x+axis[k]*tip);
  for(let j=0;j<n;j++){
   const k=(j+1)%n,tone=.70+.27*(.5+.5*Math.cos(j*tau/n+phase)),facet=mat==='accent'||j%3===0?'accent':'base';
   emit([lower[j],lower[k],upper[k]],tone,facet);
   emit([lower[j],upper[k],upper[j]],tone,facet);
   emit([upper[j],upper[k],point],Math.min(1.19,tone+.16),'accent');
  }
  for(let j=1;j<n-1;j++)emit([lower[0],lower[j+1],lower[j]],.66,mat);
 }
 function cluster(monolith){
  const count=Math.round((monolith?2:4)+(monolith?5:10)*density)*(detail===0?.65:1), total=Math.max(2,Math.round(count));
  crystal([0,0,0],[.04*variation,-.06*variation,1],monolith?.18*size:.15*size,1,ore?'accent':'base');
  for(let i=0;i<total;i++){
   const a=i*2.399963229728653+rand()*.3,dist=.13+.23*Math.sqrt((i+1)/total),
    radius=(monolith?.085:.11)*size*(.75+.5*rand()),h=(monolith?.40:.68)*(1-variation*.60*rand());
   crystal([dist*Math.cos(a),dist*Math.sin(a),.015],[.35*variation*Math.cos(a),.35*variation*Math.sin(a),1],radius,h,ore?'accent':'base');
  }
 }
 function vein(){
  // Front exposed at local -Y; the back is shallow enough to place flush
  // against a tunnel wall using normal rotation and placement controls.
  const n=[8,10,14][detail],front=[],back=[],phase=rand()*.35;
  for(let j=0;j<n;j++){
   const a=j*tau/n+phase,r=.85+.15*rand(),x=.46*r*Math.cos(a),z=.5+.47*r*Math.sin(a);
   front.push([x,-.15-.13*rand(),z]);back.push([x,.20+.07*rand(),z]);
  }
  const center=[0,-.24,.5];
  for(let j=0;j<n;j++){
   const k=(j+1)%n;emit([center,front[j],front[k]],.63+.18*rand());
   emit([front[j],back[j],back[k]],.61);emit([front[j],back[k],front[k]],.69);
   if(j>0&&j<n-1)emit([back[0],back[j+1],back[j]],.62);
  }
  const total=Math.round((5+15*density)*(detail===0?.65:1)),spread=.14+.21*v.mineralSpread/100;
  for(let i=0;i<total;i++){
   const t=total===1?.5:i/(total-1),x=(t-.5)*.76,z=.25+.50*t+(rand()-.5)*spread,
    r=(.045+.025*rand())*size,h=.09+.11*variation*rand();
   crystal([x,-.24,z],[(rand()-.5)*.5,-1,(rand()-.5)*.45],r,h,'accent',ore?5:sides);
  }
 }
 function geode(){
  // Hollow bowl opening toward -Y with separate interior and exterior
  // shells, joined only at their rim. Interior crystals face the cavity.
  const n=[12,16,22][detail],steps=[4,5,7][detail],opening=.37+.18*v.mineralOpening/100,
    depth=.35+.10*(1-v.mineralOpening/100),innerScale=.55+.31*v.mineralOpening/100;
  const radiusJ=Array.from({length:n},()=>1+(rand()-.5)*.18*variation);
  function ring(i,inner){
   const t=i/steps*Math.PI/2,rad=Math.max(.025,Math.cos(t))*(inner?innerScale:1);
   return Array.from({length:n},(_,j)=>{
    const a=j*tau/n,rr=rad*radiusJ[j]*opening;
    return [rr*Math.cos(a),-.31+(inner?.044:0)+Math.sin(t)*depth*(inner?.80:1),.53+rr*.88*Math.sin(a)];
   });
  }
  const outside=Array.from({length:steps+1},(_,i)=>ring(i,false)),inside=Array.from({length:steps+1},(_,i)=>ring(i,true));
  for(let i=1;i<=steps;i++)for(let j=0;j<n;j++){
   const k=(j+1)%n,a=outside[i-1][j],b=outside[i-1][k],c=outside[i][k],d=outside[i][j],
    p=inside[i-1][j],q=inside[i-1][k],r=inside[i][k],s=inside[i][j];
   emit([a,c,b],.45+.15*rand());emit([a,d,c],.49+.15*rand());
   emit([p,q,r],.79+.21*rand(),'accent');emit([p,r,s],.74+.24*rand(),'accent');
  }
  for(let j=0;j<n;j++){
   const k=(j+1)%n;emit([outside[0][j],inside[0][k],inside[0][j]],.92);
   emit([outside[0][j],outside[0][k],inside[0][k]],.75);
   if(j>0&&j<n-1){emit([outside[steps][0],outside[steps][k],outside[steps][j]],.53);emit([inside[steps][0],inside[steps][j],inside[steps][k]],.87,'accent')}
  }
  const total=Math.round((7+16*density)*(detail===0?.65:1));
  for(let i=0;i<total;i++){
   const a=i*2.399963229728653,t=.23+rand()*.86,rad=opening*innerScale*Math.cos(t);
   const x=rad*Math.cos(a),z=rad*.88*Math.sin(a),y=-.266+Math.sin(t)*depth*.8;
   crystal([x,y,.53+z],[-Math.cos(a)*.65,-.75,-Math.sin(a)*.65],(.025+.022*rand())*size,.08+.11*variation*rand(),'accent',sides);
  }
 }
 switch(v.componentKind){
  case 'crystalCluster':cluster(false);break;
  case 'crystalMonolith':cluster(true);break;
  case 'exposedMineralVein':vein();break;
  case 'openGeode':geode();break;
 }
 const low=[Infinity,Infinity,Infinity],high=[-Infinity,-Infinity,-Infinity];
 for(const f of faces)for(const p of f.points)for(let i=0;i<3;i++){low[i]=Math.min(low[i],p[i]);high[i]=Math.max(high[i],p[i]);}
 return faces.map(f=>({...f,points:f.points.map(p=>p.map((x,i)=>(x-low[i])/Math.max(1e-8,high[i]-low[i])-(i===2?0:.5)))}));
}
for(const kind of Object.keys(tunnelsMines.catalog).filter(k=>tunnelsMines.catalog[k].family==='minerals'))tunnelsMines.register(kind,tunnelsMinesMineralMesh);


/* Biological landmarks: independently seeded shells, ribbed plant pods,
   silk windings and an opaque faceted amber casing. */
function tunnelsMinesPodMesh(v,rand,detail){
 const faces=[],tau=2*Math.PI,variation=v.podVariation/100,taper=v.podTaper/100,
  texture=v.podTexture/100,ridges=v.podRidges/100;
 const sides=[8,12,16][detail],steps=[7,10,14][detail];
 const emit=(points,tone,material='base')=>faces.push({points,tone,material});
 const mix=(a,b,t)=>a.map((x,i)=>x+(b[i]-x)*t);
 function connect(rings,shade){
  const n=rings[0].length;
  for(let i=1;i<rings.length;i++)for(let j=0;j<n;j++){
   const k=(j+1)%n,a=rings[i-1][j],b=rings[i-1][k],c=rings[i][k],d=rings[i][j];
   const [tone,mat]=shade(i,j,n);
   emit([a,b,c],tone,mat);emit([a,c,d],tone,mat);
  }
  for(let j=1;j<n-1;j++){
   emit([rings[0][0],rings[0][j+1],rings[0][j]],.70);
   const top=rings.at(-1);emit([top[0],top[j],top[j+1]],.91);
  }
 }
 function shell(x,y,z,r,h,shape){
  const n=shape==='amber'?[6,8,10][detail]:sides,segments=shape==='amber'?[5,6,8][detail]:steps,
   phase=rand()*tau,dx=(rand()-.5)*variation*r*.65,dy=(rand()-.5)*variation*r*.65;
  const ribCount=shape==='seed'?3:shape==='organic'?5:shape==='cocoon'?5:0;
  function radius(t){
   const sine=Math.max(.025,Math.sin(Math.PI*t));
   if(shape==='egg')return Math.pow(sine,.52)*(1-(t-.25)*(.15+.47*taper));
   if(shape==='cocoon')return Math.pow(sine,.63)*(1-(t-.45)*(.1+.35*taper));
   if(shape==='organic')return Math.pow(sine,.40)*(1-(t-.25)*(.24+.35*taper));
   if(shape==='seed')return Math.pow(sine,.72)*(1-(t-.35)*(.12+.35*taper));
   return (.22+.78*Math.pow(sine,.40))*(1-(t-.4)*(.13+.35*taper));
  }
  const offset=Array.from({length:n},()=>1+(rand()-.5)*variation*(shape==='amber'?.44:.12));
  const point=(t,a,j,extra=0)=>{
   const rib=ribCount?1+(.04+.23*ridges)*Math.cos(ribCount*(a-phase)):1;
   const wobble=shape==='organic'?1+.07*variation*Math.sin(t*14+a*2):1;
   const rr=r*radius(t)*rib*wobble*(j===undefined?1:offset[j])+extra;
   return [x+dx*t+Math.cos(a)*rr,y+dy*t+Math.sin(a)*rr,z+h*t];
  };
  const rings=Array.from({length:segments+1},(_,i)=>Array.from({length:n},(_,j)=>point(i/segments,j*tau/n+phase,j)));
  connect(rings,(i,j)=>{
   let tone=.70+.24*(.5+.5*Math.cos(j*tau/n+phase))+.05*(rand()-.5);
   let mat='base';
   if(shape==='egg'&&rand()<texture*.31){mat='accent';tone*=.96}
   if(shape==='organic'||shape==='seed'){
    const seam=Math.cos(ribCount*j*tau/n);
    if(seam<-.34&&rand()<.42+texture*.45){mat='accent';tone*=.84}
   }
   if(shape==='cocoon'&&rand()<texture*.28)mat='accent';
   if(shape==='amber'&&rand()<.12+texture*.48){mat='accent';tone=Math.min(1.12,tone+.12)}
   return [tone,mat];
  });
  // Silk strips follow the tapered shell as actual narrow raised bands.
  if(shape==='cocoon'){
   const turns=3+Math.round(ridges*7),segments=turns*[9,12,16][detail],band=.009+.013*texture;
   for(let i=0;i<segments;i++){
    const t=.10+.79*i/segments,u=.10+.79*(i+1)/segments,a=phase+turns*tau*i/segments,b=phase+turns*tau*(i+1)/segments;
    const p=point(t-band,a,undefined,r*.045),q=point(u-band,b,undefined,r*.045),
     rr=point(u+band,b,undefined,r*.045),ss=point(t+band,a,undefined,r*.045);
    emit([p,q,rr],.97,'accent');emit([p,rr,ss],.91,'accent');
   }
  }
  return [x+dx,y+dy,z+h];
 }
 // Tapered segmented stalk/tether, with its bottom and top caps.
 function stalk(a,b,r,material='base'){
  const axis=b.map((x,i)=>x-a[i]),n=[5,6,8][detail],len=Math.hypot(...axis)||1;
  const dir=axis.map(x=>x/len),cross=(p,q)=>[p[1]*q[2]-p[2]*q[1],p[2]*q[0]-p[0]*q[2],p[0]*q[1]-p[1]*q[0]];
  const u0=cross(dir,Math.abs(dir[2])>.9?[0,1,0]:[0,0,1]),ul=Math.hypot(...u0)||1,u=u0.map(x=>x/ul),w=cross(dir,u);
  const rings=[0,.5,1].map((t,i)=>Array.from({length:n},(_,j)=>{
   const angle=j*tau/n,rr=r*(1-i*.29),c=mix(a,b,t);
   return c.map((x,k)=>x+rr*(Math.cos(angle)*u[k]+Math.sin(angle)*w[k]));
  }));
  connect(rings,(i,j)=>[.67+.24*(.5+.5*Math.cos(j*tau/n)),material]);
 }
 switch(v.componentKind){
 case 'giantEgg':shell(0,0,0,.43,1,'egg');break;
 case 'eggCluster':{
  const total=Math.round(3+6*v.podCount/100);
  shell(0,0,0,.19,1,'egg');
  for(let i=1;i<total;i++){
   const a=i*2.399963229728653+rand()*.25,dist=.20+.20*Math.sqrt(i/total);
   shell(dist*Math.cos(a),dist*Math.sin(a),0,.14+.032*rand(),.82-variation*.44*rand(),'egg');
  }break;
 }
 case 'silkenCocoon':{
  const top=shell(0,0,0,.38,.82,'cocoon');
  stalk(top,[top[0]*.8,top[1]*.8,1],.045,'accent');break;
 }
 case 'organicPod':{
  shell(0,0,.09,.37,.91,'organic');
  // Root-like anchoring tendrils give the pod a ground attachment.
  const total=4+Math.round(ridges*4);
  for(let i=0;i<total;i++){
   const a=i*tau/total+rand()*.25,dx=Math.cos(a),dy=Math.sin(a),mid=[dx*.25,dy*.25,.10];
   stalk([dx*.12,dy*.12,.28],mid,.06);stalk(mid,[dx*.49,dy*.49,0],.045);
  }break;
 }
 case 'seedPod':{
  const top=shell(0,0,.08,.43,.78,'seed');
  stalk(top,[top[0]+.07,top[1]-.025,1],.072);
  stalk([0,0,.15],[-.025,.035,0],.075);break;
 }
 case 'amberEnclosure':shell(0,0,0,.44,1,'amber');break;
 }
 const low=[Infinity,Infinity,Infinity],high=[-Infinity,-Infinity,-Infinity];
 for(const f of faces)for(const p of f.points)for(let i=0;i<3;i++){low[i]=Math.min(low[i],p[i]);high[i]=Math.max(high[i],p[i]);}
 return faces.map(f=>({...f,points:f.points.map(p=>p.map((x,i)=>(x-low[i])/Math.max(1e-8,high[i]-low[i])-(i===2?0:.5)))}));
}
for(const kind of Object.keys(tunnelsMines.catalog).filter(k=>tunnelsMines.catalog[k].family==='pods'))tunnelsMines.register(kind,tunnelsMinesPodMesh);

const tunnelsMinesReadyKinds=new Set(tunnelsMines.readyKinds());
if(typeof module==='object'&&module.exports)module.exports=tunnelsMines;
