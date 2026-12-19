// Shared-scope support, collision and carry geometry.
// Loaded by studio-bootstrap.js; shared state is initialized by studio-engine.js.
function standeeLocalFloor(p,ceiling=p.z){
 return p.flying?shadowLevel(p,ceiling):Math.min(p.z,ceiling);
}
function standeeLandingPosition(token,position,others){
 const levels=[...new Set([0,...pieces.map(piece=>piece.z+dimensions(piece)[2])])].filter(z=>z<=token.z).sort((a,b)=>b-a);
 return levels.map(z=>({...position,z})).find(candidate=>supported(candidate,others)&&valid(candidate,others,token));
}
function floorContainsStandeeCenter(floor,x,y){
 if(floor.form==='cylinder')return cylinderContainsPoint(floor,x,y);
 if(!floor.form&&!floor.terrainYaw){
  const [w,d]=dimensions(floor);
  return x>=floor.x&&x<floor.x+w&&y>=floor.y&&y<floor.y+d;
 }
 return pointInPolygon([x,y],terrainFootprint(floor));
}
function resolveGroundedSlab(p){
 if(p.type!=='standee'||p.flying)return p;
 const [x,y,z]=basePoint(p);
 let top=z;
 for(const floor of pieces){
  if(!legacyFloorSlab(floor)&&!floor.groundSurface)continue;
  const surface=floor.z+dimensions(floor)[2];
  if(floor.z<=z+1e-7&&surface>z&&surface<=z+1+1e-7&&floorContainsStandeeCenter(floor,x,y))top=Math.max(top,surface);
 }
 return top===z?p:{...p,z:top};
}
function standeeVisionBase(p){
 const base=basePoint(p);
 if(p.flying)return base;
 const [x,y,z]=base;
 for(const floor of pieces){
  if(!(floor.groundSurface||legacyFloorSlab(floor))||floor.openingCut||floor.stairTread||!['volume','terrace','stone','bridge'].includes(floor.type))continue;
  const top=floor.z+dimensions(floor)[2];
  if(floor.z>z+1e-7||top<=z+1e-7||top>z+1+1e-7)continue;
  if(!floorContainsStandeeCenter(floor,x,y))continue;
  base[2]=Math.max(base[2],top);
 }
 return base;
}
// Return the part of a segment that overlaps the open bounds.
function movementInterval(start,end,bounds){
 let low=0,high=1;
 for(let i=0;i<bounds.length;i++){
  const [min,max]=bounds[i],delta=end[i]-start[i];
  if(!delta){if(start[i]<=min||start[i]>=max)return null;continue}
  const a=(min-start[i])/delta,b=(max-start[i])/delta;
  low=Math.max(low,Math.min(a,b));high=Math.min(high,Math.max(a,b));
  if(high-low<1e-8)return null;
 }
 return [low,high];
}
function movementSide(token){
 return token.movementSide==='party'||token.movementSide==='monsters'?token.movementSide:standeeRole(token)==='enemy'?'monsters':'party';
}
function movementTerrainBlock(p){
 if(isFurniture(p))return tunnelsMinesReadyKinds.has(p.terrainShape.componentKind)?p.terrainShape.furnMove===true:p.terrainShape.componentKind!=='rug'&&(p.terrainShape.furnMove??true);
 return ['terrace','stone','wall','volume','pillar','bridge','crate'].includes(p.type);
}
function movementPlatformSupports(piece,[x,y,z]){
 if(piece.type==='ropeBridge')return Math.abs((bridgeSurfaceHeight(piece,x,y)??Infinity)-z)<.2;
 return !piece.openingCut&&(!wallVolume(piece)||Math.min(...dimensions(piece).slice(0,2))>0.5)&&
  (piece.groundSurface||piece.stairTread||['volume','terrace','stone','bridge'].includes(piece.type))&&
  Math.abs(piece.z+dimensions(piece)[2]-z)<1e-7&&
  (piece.form==='cylinder'?cylinderContainsPoint(piece,x,y):carryPointInsideFloor([x,y],terrainFootprint(piece)));
}
function openPathDoorBlocksMover(start,end,mover){
 const half=mover.size/2,height=dimensions(mover)[2];
 const cross=(a,b)=>a[0]*b[1]-a[1]*b[0];
 for(const wall of sceneWallPaths()){
  const path=compileWallPath(wall);
  for(const fit of path.openings){
   const opening=fit.opening;
   if(opening.kind!=='Door'||!opening.open)continue;
   const r=[end[0]-start[0],end[1]-start[1]],s=[fit.b[0]-fit.a[0],fit.b[1]-fit.a[1]],q=[fit.a[0]-start[0],fit.a[1]-start[1]],den=cross(r,s);
   if(Math.abs(den)<1e-8)continue;
   const t=cross(q,s)/den,u=cross(q,r)/den;
   if(t<0||t>1||u<0||u>1)continue;
   const z=start[2]+(end[2]-start[2])*t-wall.z;
   const apertureBottom=wall.z+opening.sill,apertureTop=apertureBottom+opening.height;
   const moverBottom=start[2]+(end[2]-start[2])*t,moverTop=moverBottom+height;
   if(moverTop<=apertureBottom+1e-6||moverBottom>=apertureTop-1e-6)continue;
   if(!(opening.customDoorWidth||opening.doorStyle==='portcullis'))continue;
   const length=wallDistance(fit.a,fit.b),projectedHalf=half*(Math.abs(s[0])+Math.abs(s[1]))/Math.max(1e-8,length),usable=opening.width-2*projectedHalf;
   const fitsWidth=usable>=-1e-6&&u*length>=projectedHalf-1e-6&&(1-u)*length>=projectedHalf-1e-6;
   if(!fitsWidth||z<opening.sill-1e-6||z+height>opening.sill+opening.height+1e-6)
    return {cost:5*Math.hypot(...end.map((v,i)=>v-start[i])),hazards:[],blocked:true,blocker:{name:'Doorway is too narrow or low for this standee'}};
  }
 }
 return null;
}
// Sweep the moving square against a convex terrain footprint extruded
// between bottom and top. XY axes plus footprint edge normals implement
// continuous SAT; contact at the top or a side alone is not penetration.
function flightPrismInterval(start,end,outline,bottom,top,half,height){
 if(outline.length<3||top<=bottom||start[2]>=top-1e-7||start[2]+height<=bottom+1e-7)return null;
 const axes=[[1,0],[0,1]];
 for(let i=0;i<outline.length;i++){
  const [x,y]=outline[i],[u,v]=outline[(i+1)%outline.length],length=Math.hypot(u-x,v-y);
  if(length>1e-8)axes.push([(y-v)/length,(u-x)/length]);
 }
 const project=([x,y],axis)=>x*axis[0]+y*axis[1];
 const bounds=axes.map(axis=>{
  const values=outline.map(p=>project(p,axis)),margin=half*(Math.abs(axis[0])+Math.abs(axis[1]));
  return [Math.min(...values)-margin+1e-7,Math.max(...values)+margin-1e-7];
 });
 return movementInterval(axes.map(axis=>project(start,axis)),axes.map(axis=>project(end,axis)),bounds);
}
function flightTerrainBlocker(start,end,mover){
 const half=mover.size/2,height=dimensions(mover)[2];
 const solids=[...windowApertureTerrain(),...areas.filter(a=>a.kind==='Window'&&a.windowTop&&a.windowTop!=='flat').flatMap(windowWallSections)];
 for(const p of solids){
  if(p.type==='ropeBridge'){
   const [a,b]=[p.start,p.end];if(!a||!b)continue;
   const dx=b[0]-a[0],dy=b[1]-a[1],length=Math.hypot(dx,dy);if(!length)continue;
   const width=(p.width??1)/2,nx=-dy/length*width,ny=dx/length*width;
   const count=Math.max(2,Math.ceil(length*4)),sag=p.sag??0;
   if(start[2]>=Math.max(a[2],b[2])-1e-7||start[2]+height<=Math.min(a[2],b[2])-sag-(p.plankThickness??.07)+1e-7||
    Math.max(start[0],end[0])+half<=Math.min(a[0],b[0])-width||Math.min(start[0],end[0])-half>=Math.max(a[0],b[0])+width||
    Math.max(start[1],end[1])+half<=Math.min(a[1],b[1])-width||Math.min(start[1],end[1])-half>=Math.max(a[1],b[1])+width)continue;
   const zAt=t=>a[2]+(b[2]-a[2])*t-4*sag*t*(1-t);
   for(let i=0;i<count;i++){
    const t=i/count,u=(i+1)/count,x=a[0]+dx*t,y=a[1]+dy*t,X=a[0]+dx*u,Y=a[1]+dy*u;
    const z0=zAt(t),z1=zAt(u),mid=zAt((t+u)/2);
    if(flightPrismInterval(start,end,[[x+nx,y+ny],[X+nx,Y+ny],[X-nx,Y-ny],[x-nx,y-ny]],Math.min(z0,z1,mid)-(p.plankThickness??.07),Math.max(z0,z1),half,height))return p;
   }
   continue;
  }
  if(!movementTerrainBlock(p))continue;
  const [, , , ,bottom,top]=terrainBounds(p);
  if(top<=bottom||start[2]>=top-1e-7||start[2]+height<=bottom+1e-7)continue;
  if(flightPrismInterval(start,end,terrainFootprint(p),bottom,top,half,height))return p;
 }
 return null;
}
function movementSegment(start,end,mover,members=[]){
 const distance=5*Math.hypot(...end.map((v,i)=>v-start[i]));
 if(!mover||!distance)return {cost:distance,hazards:[],blocked:false};
 if(mover.type==='standee'&&mover.flying&&
  !ceilingFlightFits(sceneVerticalEnvironment(),end[2],standeeVisibilityHeight(mover,standeeScale(mover)))&&
  !(start[0]===end[0]&&start[1]===end[1]&&end[2]<start[2]))
  return {cost:distance,hazards:[],blocked:true,blocker:{type:'sceneCeiling',name:'Scene ceiling'}};
 for(const bridge of carry?.gmMovementOverride?[]:pieces.filter(p=>p.type==='ropeBridge'&&p.handrails!==false)){
  const dx=bridge.end[0]-bridge.start[0],dy=bridge.end[1]-bridge.start[1],len2=dx*dx+dy*dy;if(!len2)continue;
  const lateral=point=>((dx*(point[1]-bridge.start[1])-dy*(point[0]-bridge.start[0]))/Math.sqrt(len2)),along=point=>((point[0]-bridge.start[0])*dx+(point[1]-bridge.start[1])*dy)/len2;
  const la=lateral(start),lb=lateral(end),ta=along(start),tb=along(end),edge=(bridge.width??1)/2;
  const insideA=Math.abs(la)<=edge,insideB=Math.abs(lb)<=edge;if(insideA!==insideB||la*lb<0){const side=la>0||lb>0?1:-1,boundary=side*edge,t=(boundary-la)/(lb-la),alongAt=ta+(tb-ta)*t,zAt=start[2]+(end[2]-start[2])*t;if(t>=0&&t<=1&&alongAt>.02&&alongAt<.98&&Math.abs(zAt-(bridgeSurfaceHeight(bridge,bridge.start[0]+dx*alongAt,bridge.start[1]+dy*alongAt)??Infinity))<.3)return {cost:distance,hazards:[],blocked:true,blocker:bridge}}
 }
 const half=mover.size/2, height=dimensions(mover)[2],intervals=[];
 const wall=pathWallSolids().find(solid=>wallStopsMovement(solid)&&wallPrismInterval(solid,start,end,0,height));
 if(wall)return {cost:distance,hazards:[],blocked:true,blocker:wall};
 // Vertical adjustment has its own swept-volume validation and escape rule.
 if(mover.flying&&Math.abs(start[2]-end[2])<1e-7&&!carry?.light&&!carry?.arcaneEye){
  const blocker=flightTerrainBlocker(start,end,mover);
  if(blocker)return {cost:distance,hazards:[],blocked:true,blocker};
 }
 for(const piece of pieces){
  if(!isSizedBoulder(piece))continue;
  const [left,near,right,far,base,top]=terrainBounds(piece);
  if(!mover.flying&&Math.abs(start[2]-end[2])<=1&&start[2]!==end[2]){
   const landing=formationLanding(piece,pieces);
   if(landing&&[start,end].some(([x,y,z])=>z===landing.z&&pointInPolygon([x,y],landing.points)))continue;
  }
  // Boulder bounds are conservative approximations of irregular geometry.
  // Treat passage through their clearance envelope as squeezing, not a wall.
  const squeeze=movementInterval(start,end,[[left-half,right+half],[near-half,far+half],[base-height,top]]);
  if(squeeze)intervals.push(squeeze);
 }
 const narrowPathDoor=openPathDoorBlocksMover(start,end,mover);
 if(narrowPathDoor)return narrowPathDoor;
 for(const opening of visionObjects()){
  const window=opening.kind==='Window';
  if(opening.shape!=='opening'||(!window&&opening.kind!=='Door'))continue;
  const [x,y,z]=opening.origin;
  const axis=opening.angle===0?1:0;
  const width=opening.doorWidth??1;
  const bounds=axis===1?[[x+.5-width/2,x+.5+width/2],[y+.45,y+.55]]:[[x+.45,x+.55],[y+.5-width/2,y+.5+width/2]];
  const interval=movementInterval(start,end,[...bounds,[z+(window?windowBottom(opening):0)-height,z+(window?windowTop(opening):doorLeafHeight(opening))]]);
  if(!interval)continue;
  if(!opening.open)return {cost:distance,hazards:[],blocked:true,blocker:{name:window?'A closed window':'A closed opening'}};
  const plane=opening.origin[axis]+.5;
  const delta=end[axis]-start[axis];
  if(!delta)continue;
  const crossing=(plane-start[axis])/delta;
  if(crossing<interval[0]||crossing>interval[1]||crossing===0)continue;
  const along=1-axis,usable=width-mover.size,at=start[along]+(end[along]-start[along])*crossing,center=opening.origin[along]+.5;
  if(opening.kind==='Door'&&(opening.customDoorWidth||opening.doorStyle==='portcullis')&&
   (usable<-1e-6||Math.abs(at-center)>Math.max(0,usable)/2+1e-6))
   return {cost:distance,hazards:[],blocked:true,blocker:{name:'Opening is too narrow for this standee'}};
  if(!window){
   const configured=standeeSizes.findIndex(size=>size.id===opening.doorSize);
   const gap=standeeSizeIndex(mover)-(configured<0?2:configured);
   if(gap>1)return {cost:distance,hazards:[],blocked:true,blocker:{name:'A doorway too small for this standee'}};
   if(gap<=0)continue;
  }
  const length=Math.min(1,5/distance),lo=Math.max(0,Math.min(1-length,crossing-length/2));
  intervals.push([lo,lo+length]);
 }
 if(!mover.flying){
  const stairCrossings=pieces.filter(p=>p.stairTread).flatMap(p=>{
   const [w,d,h]=dimensions(p);
   const span=movementInterval(start.slice(0,2),end.slice(0,2),[[p.x,p.x+w],[p.y,p.y+d]]);
   return span?[{p,span,top:p.z+h}]:[];
  });
  // Include a floor that meets the stair run so a gradual route can step onto
  // that floor before the treads, rather than intersecting its riser as a ramp.
  if(stairCrossings.length)for(const p of pieces){
   if(p.stairTread||p.form||!['volume','terrace','stone','bridge'].includes(p.type))continue;
   const [w,d,h]=dimensions(p),top=p.z+h;
   if(top>Math.max(start[2],end[2])+1e-7||top<Math.min(start[2],end[2])-1e-7)continue;
   const span=movementInterval(start.slice(0,2),end.slice(0,2),[[p.x,p.x+w],[p.y,p.y+d]]);
   if(span&&(Math.abs(top-start[2])<1e-7&&span[0]<1e-7||Math.abs(top-end[2])<1e-7&&span[1]>1-1e-7||stairCrossings.some(t=>t.p.stairTread&&span[0]<=t.span[1]+1e-7&&span[1]>=t.span[0]-1e-7)))stairCrossings.push({p,span,top});
  }
  stairCrossings.sort((a,b)=>a.span[0]-b.span[0]);
  const changingElevation=Math.abs(start[2]-end[2])>1e-7;
  let stairHeight=start[2];
  const walkableStairs=new Set();
  let lastStairSpan=null;
  for(const {p,top,span} of stairCrossings){
   if(p.z>Math.max(start[2],end[2])+height)continue;
   if(top>Math.max(start[2],end[2])+1e-7||top<Math.min(start[2],end[2])-1e-7)continue;
   if(!changingElevation&&top-stairHeight>1+1e-7)return {cost:distance,hazards:[],blocked:true,blocker:p};
   if(stairHeight-top>1+1e-7)continue;
   walkableStairs.add(p);stairHeight=top;lastStairSpan=span;
  }
  for(const p of [...windowApertureTerrain(),...areas.filter(a=>a.kind==='Window'&&a.windowTop&&a.windowTop!=='flat').flatMap(windowWallSections)]){
   if(!movementTerrainBlock(p)||isSizedBoulder(p))continue;
   const [w,d,h]=dimensions(p),top=p.z+h;
   if((mover.size>=3||carry?.light)&&h<=1&&!p.stairTread)continue;
   if(h<=0||p.z>=Math.max(start[2],end[2])+height)continue;
   // A rising or descending path may intersect the riser of its own landing.
   if(changingElevation&&(movementPlatformSupports(p,start)||movementPlatformSupports(p,end)))continue;
   if(p.terrainYaw){
    const path=turnTerrainPoints([start,end],p,-p.terrainYaw),margin=h>1?0:half;
    const span=movementInterval(...path,[[p.x-margin,p.x+w+margin],[p.y-margin,p.y+d+margin],[p.z-height,top]]);
    if(span&&h>1)return {cost:distance,hazards:[],blocked:true,blocker:p};
    if(span)intervals.push(span);
    continue;
   }
   const margin=p.stairTread?0:half;
   const footprint=[[p.x-margin,p.x+w+margin],[p.y-margin,p.y+d+margin]];
   if(walkableStairs.has(p))continue;
   // A straight rising segment intersects a landing's riser even when stairs lead onto its top.
   // Allow the landing only after the center path has reached a connected stair run.
   if(!p.stairTread&&['volume','terrace','stone','bridge'].includes(p.type)&&!p.form&&
    lastStairSpan&&Math.abs(top-end[2])<1e-7&&Math.abs(stairHeight-end[2])<=1+1e-7&&
    end[0]>=p.x&&end[0]<=p.x+w&&end[1]>=p.y&&end[1]<=p.y+d){
    const landingSpan=movementInterval(start.slice(0,2),end.slice(0,2),[[p.x,p.x+w],[p.y,p.y+d]]);
    if(landingSpan&&landingSpan[0]>=lastStairSpan[0]-1e-7&&landingSpan[0]<=lastStairSpan[1]+1e-7)continue;
   }
   if(h>1||p.stairTread){
    // The controlled square can overlap a corner in transit. Check the center path.
    const solid=[[p.x,p.x+w],[p.y,p.y+d],[p.z-height,top]];
    if(movementInterval(start,end,solid))return {cost:distance,hazards:[],blocked:true,blocker:p};
   }else{
    const interval=movementInterval(start,end,[...footprint,[p.z-height,top+1e-8]]);
    if(interval)intervals.push(interval);
   }
  }
 }
 for(const area of areas){
  if(area.shape!=='difficult'||start[2]!==area.origin[2]||end[2]!==area.origin[2])continue;
  const interval=movementInterval(start,end,difficultBounds(area).map(([lo,hi])=>[lo-half,hi+half]));
  if(interval)intervals.push(interval);
 }
 for(const token of tokens){
  if(token===mover||members.includes(token)||standeeHidden(token))continue;
  if(token.conditions?.includes('dead')){
   if(!mover.flying){
    const interval=movementInterval(start,end,[[token.x-half,token.x+token.size+half],[token.y-half,token.y+token.size+half],[token.z-.25,token.z+.25]]);
    if(interval)intervals.push(interval);
   }
   continue;
  }
  if(onStandeePlatform(token,mover,start)||onStandeePlatform(token,mover,end))continue;
  const interval=movementInterval(start,end,[[token.x-half,token.x+token.size+half],[token.y-half,token.y+token.size+half],[token.z-1,token.z+1]]);
  if(!interval)continue;
  if(movementSide(token)!==movementSide(mover))return {cost:distance,hazards:[],blocked:true,blocker:token};
  if(standeeSizeIndex(token)-standeeSizeIndex(mover)<2)intervals.push(interval);
 }
 const hazards=[];
 for(const interval of intervals.sort((a,b)=>a[0]-b[0])){
  const last=hazards.at(-1);
  if(last&&interval[0]<=last[1])last[1]=Math.max(last[1],interval[1]);else hazards.push(interval);
 }
 return {cost:distance*(1+hazards.reduce((sum,[a,b])=>sum+b-a,0)),hazards,blocked:false};
}
function carriedMembers(){return carry?.members||[carry?.piece]}
function carriedPosition(member){
 const leader=carry.piece;
 return resolveGroundedSlab({...member,x:member.x+ghost.x-leader.x,y:member.y+ghost.y-leader.y,z:member.flying?member.z:member.z+ghost.z-leader.z});
}
function carryPointInsideFloor(point,polygon){
 const tolerance=1e-7;
 return polygon.every(([x,y],index)=>{
  const [u,v]=polygon[(index+1)%polygon.length];
  const dx=u-x,dy=v-y;
  return dx*(point[1]-y)-dy*(point[0]-x)>=-tolerance*Math.hypot(dx,dy);
 });
}
function floorAcceptsDestination(x,y,width,depth,image=importedFloorFootprint()){
 if(![x,y,width,depth].every(Number.isFinite))return false;
 const grid=sceneGrid(),left=Number(grid.floorOriginX)||0,top=Number(grid.floorOriginY)||0;
 const floor=[[left,top],[left+grid.width,top],[left+grid.width,top+grid.depth],[left,top+grid.depth]];
 // The imported artwork can extend beyond the original battlefield. Accept
 // partial squares by their center, while keeping the normal footprint rule.
 if(image&&carryPointInsideFloor([x+width/2,y+depth/2],image))return true;
 return [[x,y],[x+width,y],[x+width,y+depth],[x,y+depth]]
  .every(point=>carryPointInsideFloor(point,floor));
}
// Physical support must not depend on fog or projected face ordering.
function walkingTerrainAt(x,y,z){
 return pieces.some(p=>!p.openingCut&&!p.stairTread&&
  ['volume','terrace','stone','bridge'].includes(p.type)&&
  p.z<=z+1e-7&&p.z+dimensions(p)[2]>z+1e-7&&
  floorContainsStandeeCenter(p,x,y));
}
function preserveWalkingElevation(next,x,y,snap){
 const mover=carry.piece;
 if(mover.type!=='standee'||mover.flying||carry.light||carry.arcaneEye)return next;
 const last=route?.points?.at(-1)||basePoint(mover),z=last[2];
 if(next.z>=z-1e-7)return next;
 // Reproject the pointer at the current route elevation, rather than
 // retaining XY coordinates calculated on an incorrectly selected lower plane.
 const [a,b]=inverse(x,y,z);
 const same={...next,...(snap===false?{x:a-carry.dx-.5,y:b-carry.dy-.5}:snapStandeeToGrid(mover,a,b,carry.dx,carry.dy)),z};
 const [cx,cy]=basePoint(same);
 const support=pieces.some(p=>!p.openingCut&&!p.stairTread&&
  ['volume','terrace','stone','bridge'].includes(p.type)&&
  Math.abs(p.z+dimensions(p)[2]-z)<1e-7&&floorContainsStandeeCenter(p,cx,cy));
 if(support&&!walkingTerrainAt(cx,cy,z))return same;
 return next;
}
function validCarryDestination(){
 if(!ghost||!carry)return false;
 const image=importedFloorFootprint();
 if(carry.arcaneEye)return Number.isFinite(ghost.z)&&ghost.z>=0&&floorAcceptsDestination(ghost.x,ghost.y,1,1,image);
 // The GM adjudicates elevation. Route collision is checked independently.
 return carriedMembers().every(member=>{
  const p=carriedPosition(member),[w,d]=dimensions(p);
  const onBridge=p.type==='standee'&&!p.flying&&pieces.some(bridge=>{
   if(bridge.type!=='ropeBridge'||(bridge.width??1)<.35)return false;
   const dx=bridge.end[0]-bridge.start[0],dy=bridge.end[1]-bridge.start[1],length2=dx*dx+dy*dy;
   const x=p.x+p.size/2,y=p.y+p.size/2;
   const t=length2?((x-bridge.start[0])*dx+(y-bridge.start[1])*dy)/length2:-1;
   // Quarter-square snapping can shift either coordinate by up to .125.
   const endpointTolerance=Math.SQRT2*.125/Math.sqrt(length2);
   return length2>0&&t>=-endpointTolerance-1e-7&&t<=1+endpointTolerance+1e-7&&Math.abs((bridgeSurfaceHeight(bridge,x,y)??Infinity)-p.z)<.25;
  });
  // Elevated walking surfaces are independent of the ground artwork bounds.
  const onElevatedSurface=p.type==='standee'&&!p.flying&&p.z>0&&flatCenterSupportsStandee(p,pieces);
  const floorOK=floorAcceptsDestination(p.x,p.y,w,d,image);
  const [cx,cy]=basePoint(p);
  const embedded=p.type==='standee'&&!p.flying&&!carry.light&&walkingTerrainAt(cx,cy,p.z);
  const ok=!embedded&&Number.isFinite(p.z)&&p.z>=-1e-7&&(onBridge||onElevatedSurface||floorOK);
  if(!ok)carry.destinationDiagnostic={mode:roomProfile?.gm?'GM':'player',testing:roomState.testing,origin:[member.x,member.y,member.z],destination:[p.x,p.y,p.z],ghost:[ghost.x,ghost.y,ghost.z],size:p.size,grid:sceneGrid(),image,bridge:onBridge,elevated:onElevatedSurface,floor:floorOK,layer:el(playing?'playLayer':'layer')?.value,focus:cameraFocusElevation,surfaces:movementSurfaces.length};
  return ok;
 });
}
function reportCarryDestinationFailure(){
 const detail=JSON.stringify(carry?.destinationDiagnostic??{ghost:ghost&&[ghost.x,ghost.y,ghost.z],carry:!!carry});
 console.warn('Movement destination rejected',detail);
 message('Destination rejected: '+detail);
 window.prompt('Movement diagnostics — copy this text for troubleshooting',detail);
}
function carrySegment(start,end){
 // Standee moves must be checked against path-wall solids, just like other movement.
 // Only explicit GM override and arcane-eye movement bypass collision checks.
 if(carry?.gmMovementOverride&&roomProfile?.gm===false&&carry.piece?.flying&&
  !ceilingFlightFits(sceneVerticalEnvironment(),end[2],standeeVisibilityHeight(carry.piece,standeeScale(carry.piece))))
  return {cost:5*Math.hypot(...end.map((v,i)=>v-start[i])),hazards:[],blocked:true,blocker:{type:'sceneCeiling',name:'Scene ceiling'}};
 if(carry?.arcaneEye||carry?.gmMovementOverride)return {cost:5*Math.hypot(...end.map((v,i)=>v-start[i])),hazards:[],blocked:false};
 if(!carry)return movementSegment(start,end);
 const leader=basePoint(carry.piece),members=carriedMembers();
 return members.map(member=>{
  const offset=basePoint(member).map((v,i)=>v-leader[i]);
  const translate=p=>p.map((v,i)=>i===2&&member.flying?member.z:v+offset[i]);
  return movementSegment(translate(start),translate(end),member,members);
 }).reduce((a,b)=>a.blocked?a:b.blocked||b.cost>a.cost?b:a);
}
function standeeDetour(start,end,blocker){
 const mover=carry.piece,z=start[2];
 if(z!==end[2])return [];
 const half=mover.size/2;
 const bounds=[[blocker.x-half,blocker.x+blocker.size+half],[blocker.y-half,blocker.y+blocker.size+half]];
 const occupied=[...pieces,...tokens];
 let best=[],bestCost=Infinity;
 const corners=bounds[0].flatMap(x=>bounds[1].map(y=>[x,y,z]))
  .filter(([x,y])=>valid({...mover,x:x-half,y:y-half,z},occupied,mover));
 const consider=waypoints=>{
  const points=[start,...waypoints,end];
  const segments=points.slice(1).map((point,i)=>carrySegment(points[i],point));
  if(segments.some(segment=>segment.blocked))return;
  const cost=segments.reduce((sum,segment)=>sum+segment.cost,0);
  if(cost<bestCost){best=waypoints;bestCost=cost}
 };
 for(const corner of corners){
  consider([corner]);
  for(const next of corners){
   if(next!==corner&&(next[0]===corner[0]||next[1]===corner[1]))consider([corner,next]);
  }
 }
 return best;
}
