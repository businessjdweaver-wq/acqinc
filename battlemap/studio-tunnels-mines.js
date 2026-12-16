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
if(typeof module==='object'&&module.exports)module.exports=tunnelsMines;
