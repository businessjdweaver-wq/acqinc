// Shared-scope wall sampling, apertures and prism compilation.
// Loaded by studio-bootstrap.js; shared state is initialized by studio-engine.js.
function flattenWallPath(wall){
 const points=[wall.nodes[0].p];
 // World-space tessellation: preserve tight bends on thin walls while
 // avoiding dozens of nearly coplanar prisms on broad, smooth arcs.
 const curveTolerance=Math.max(.045,Math.min(.12,wall.thickness*.18));
 function cubic(a,b,c,d,depth){
  // Bound both deviation and excess control-polygon length. The latter
  // catches collinear control handles that double back on themselves.
  if(depth>=8||(wallDistance(a,b)+wallDistance(b,c)+wallDistance(c,d)-wallDistance(a,d)<curveTolerance*.12&&
     Math.max(wallDistance(b,wallLerp(a,d,1/3)),wallDistance(c,wallLerp(a,d,2/3)))<curveTolerance)){
   if(wallDistance(points.at(-1),d)>1e-5)points.push(d);
   return;
  }
  const ab=wallLerp(a,b,.5),bc=wallLerp(b,c,.5),cd=wallLerp(c,d,.5);
  const e=wallLerp(ab,bc,.5),f=wallLerp(bc,cd,.5),m=wallLerp(e,f,.5);
  cubic(a,ab,e,m,depth+1);cubic(m,f,cd,d,depth+1);
 }
 for(let i=0;i<wall.nodes.length-1+Number(wall.closed);i++){
  const a=wall.nodes[i],b=wall.nodes[(i+1)%wall.nodes.length];
  if(!a.out&&!b.in){if(wallDistance(a.p,b.p)>1e-5)points.push(b.p);continue}
  cubic(a.p,a.out||a.p,b.in||b.p,b.p,0);
 }
 let length=0;
 const samples=points.map((p,i)=>({p,s:i?(length+=wallDistance(points[i-1],p)):0}));
 return {samples,length};
}
function sampleWall(path,s){
 const i=path.samples.findIndex(sample=>sample.s>=s);
 if(i<=0)return (i<0?path.samples.at(-1):path.samples[0]).p;
 const a=path.samples[i-1],b=path.samples[i];
 return wallLerp(a.p,b.p,(s-a.s)/(b.s-a.s));
}
function wallOpeningFit(wall,path,opening){
 const center=opening.at*path.length;
 if(opening.sill+opening.height>wall.height+1e-6||opening.kind==='Window'&&opening.windowTop==='semicircle'&&opening.height<opening.width/2)return null;
 let half=opening.width/2,a,b,span,start,end;
 for(let attempt=0;attempt<5;attempt++){
  start=center-half;end=center+half;
  if(start<.01||end>path.length-.01)return null;
  a=sampleWall(path,start);b=sampleWall(path,end);span=wallDistance(a,b);
  if(span<opening.width*.985)return null;
  if(Math.abs(span-opening.width)<1e-5)break;
  half*=opening.width/span;
 }
 if(Math.abs(span-opening.width)>1e-4)return null;
 const dx=(b[0]-a[0])/span,dy=(b[1]-a[1])/span;
 if(path.samples.some(({p,s})=>s>start&&s<end&&Math.abs((p[0]-a[0])*dy-(p[1]-a[1])*dx)>.045))return null;
 return {opening,start,end,a,b};
}
function makeWallPrism(poly,z,top,wall,opening=null){
 const axes=[[1,0],[0,1],...poly.map((a,i)=>{
  const b=poly[(i+1)%poly.length],length=wallDistance(a,b);
  return length?[(a[1]-b[1])/length,(b[0]-a[0])/length]:[1,0];
 })];
 const spans=axes.map(axis=>{
  const dots=poly.map(p=>p[0]*axis[0]+p[1]*axis[1]);
  return [Math.min(...dots),Math.max(...dots)];
 });
 const [[left,right],[near,far]]=spans;
 const axisAlignedBox=!opening&&poly.length===4&&left<right&&near<far&&
  [[left,near],[left,far],[right,near],[right,far]].every(([x,y])=>
   poly.some(p=>p[0]===x&&p[1]===y))&&
  poly.every(([x,y],i)=>{const next=poly[(i+1)%4];return x===next[0]||y===next[1]});
 return {poly,z,top,axes,spans,wall,opening,axisAlignedBox,type:'volume',name:opening?.kind||'Wall'};
}
function mesaHeightAt(wall,distance){
 const spacing=1.2-(wall.mesaJaggedness??pathWallDefaults.mesaJaggedness)/100*.75;
 const amount=(wall.mesaVariation??pathWallDefaults.mesaVariation)/100*.32;
 const seed=String(wall.id||'mesa').split('').reduce((hash,char)=>Math.imul(hash^char.charCodeAt(0),16777619)>>>0,2166136261);
 const noise=index=>{
  let value=(seed^Math.imul(index+1,0x9e3779b1))>>>0;
  value=Math.imul(value^(value>>>16),0x7feb352d);value=Math.imul(value^(value>>>15),0x846ca68b);value^=value>>>16;
  return ((value>>>0)/4294967295)*2-1;
 };
 const point=distance/spacing,index=Math.floor(point),fraction=point-index;
 const profile=noise(index)+(noise(index+1)-noise(index))*fraction;
 return Math.min(maxHeight,wall.z+Math.max(wall.height*.48,wall.height*(1+profile*amount)));
}
function compileWallPath(wall){
 const cached=pathWallCache.get(wall);
 if(cached)return cached;
 const path=flattenWallPath(wall),solids=[],openings=[],invalid=[];
 for(const opening of wall.openings){
  const fit=wallOpeningFit(wall,path,opening);
  if(!fit||openings.some(o=>fit.start<o.end+.01&&fit.end>o.start-.01)){invalid.push(opening);continue}
  openings.push(fit);
 }
 const inside=s=>openings.find(o=>s>o.start+1e-7&&s<o.end-1e-7);
 const cuts=[...path.samples.filter(v=>!inside(v.s)),...openings.flatMap(o=>[{s:o.start,p:o.a},{s:o.end,p:o.b}])].sort((a,b)=>a.s-b.s)
  .filter((v,i,list)=>!i||v.s-list[i-1].s>1e-7);
 const sections=cuts.slice(1).map((b,i)=>{
  const a=cuts[i],length=wallDistance(a.p,b.p),half=wall.thickness/2;
  const offset=[(a.p[1]-b.p[1])*half/length,(b.p[0]-a.p[0])*half/length];
  return {a:a.p,b:b.p,offset,distance:a.s,opening:inside((a.s+b.s)/2)?.opening};
 }).filter(section=>section.offset.every(Number.isFinite));
 const renderSections=sections.flatMap(section=>{
  if(wall.texture!=='mesa'||section.opening)return [section];
  const step=1.2-(wall.mesaJaggedness??pathWallDefaults.mesaJaggedness)/100*.75;
  const stops=[section.distance];
  for(let mark=(Math.floor(section.distance/step)+1)*step;mark<section.distance+wallDistance(section.a,section.b)-1e-7;mark+=step)stops.push(mark);
  stops.push(section.distance+wallDistance(section.a,section.b));
  return stops.slice(1).map((distance,i)=>{
   const start=stops[i],t0=(start-section.distance)/wallDistance(section.a,section.b),t1=(distance-section.distance)/wallDistance(section.a,section.b);
   return {...section,a:wallLerp(section.a,section.b,t0),b:wallLerp(section.a,section.b,t1),distance:start,mesaProfile:true};
  });
 });
 const edge=(p,n,sign)=>[p[0]+sign*n[0],p[1]+sign*n[1]];
 const add=(poly,lo,hi,opening,ends,capPattern,topProfile)=>{
  if(hi-lo>1e-6){
   const solid=makeWallPrism(poly,wall.z+lo,wall.z+hi,wall,opening);
   if(topProfile){solid.topProfile=topProfile;solid.top=Math.max(...topProfile)}
   solids.push({...solid,ends,capPattern});
  }
 };
 const corner=p=>wall.nodes.some(node=>wallDistance(node.p,p)<1e-6&&(!node.in||!node.out));
 renderSections.forEach(({a,b,offset,distance,opening,mesaProfile},i)=>{
  const length=wallDistance(a,b);
  const capPattern={origin:a,along:b.map((n,i)=>(n-a[i])/length),distance};
  const poly=[edge(a,offset,1),edge(b,offset,1),edge(b,offset,-1),edge(a,offset,-1)];
  const ends=[!wall.closed&&i===0||corner(a),!wall.closed&&i===renderSections.length-1||corner(b)];
  if(opening){
   add(poly,0,opening.sill,null,ends,capPattern);
   add(poly,opening.sill+opening.height,wall.height,null,ends,capPattern);
   add(poly,opening.sill,opening.sill+opening.height,opening,[true,true],capPattern);
   if(opening.kind==='Window'&&['semicircle','pointed'].includes(opening.windowTop)){
    const profile=windowProfile(opening,opening.width,opening.height);
    for(let j=0;j<16;j++){
     const start=j/16,end=(j+1)/16;
     const inset=opening.sill+Math.max(profile(start*opening.width),profile(end*opening.width));
     const slice=[wallLerp(poly[0],poly[1],start),wallLerp(poly[0],poly[1],end),
      wallLerp(poly[3],poly[2],end),wallLerp(poly[3],poly[2],start)];
     add(slice,inset,opening.sill+opening.height,null,null,capPattern);
    }
   }
  }else if(mesaProfile){
   const profile=[mesaHeightAt(wall,distance),mesaHeightAt(wall,distance+length),mesaHeightAt(wall,distance+length),mesaHeightAt(wall,distance)];
   add(poly,0,Math.max(...profile)-wall.z,null,ends,capPattern,profile);
  }else add(poly,0,wall.height,null,ends,capPattern);
  const next=renderSections[i+1]??(wall.closed?renderSections[0]:null);
  if(!next||wallDistance(b,next.a)>1e-6)return;
  const turn=offset[0]*next.offset[1]-offset[1]*next.offset[0];
  if(Math.abs(turn)>1e-9){
   const sign=turn>0?-1:1;
   add([b,edge(b,offset,sign),edge(b,next.offset,sign)],0,wall.height,null,null,capPattern);
  }
 });
 const result={...path,solids,openings,invalid};
 pathWallCache.set(wall,result);
 return result;
}
function sceneWallPaths(sceneAreas=areas){
 return sceneAreas.find(a=>a.shape==='appearance')?.wallPaths??noWallPaths;
}
