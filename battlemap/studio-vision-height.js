'use strict';
// Optical samples use five-foot tabletop squares and the same size scaling as
// standee artwork. This is independent of screen projection and camera angle.
function standeeVisibilityHeight(token,scale=1){
 const size=Math.max(.25,Number(token?.size)||1);
 return size*(size>1?1.4:1.25)*Math.max(.1,Number(scale)||1);
}
function standeeVisionEyeOffset(token,scale=1){
 // Eyes sit below the artwork's top but near the upper face/head.
 return standeeVisibilityHeight(token,scale)*.84;
}
// World elevations use five-foot units. A quarter foot leaves optical samples
// below the fixed scene ceiling without changing the miniature's artwork.
function visionCeilingUnits(environment){
 return environment?.constrainVision!==false&&Number.isFinite(environment?.ceilingHeightFt)
  ?environment.ceilingHeightFt/5:null;
}
function constrainedVisionPoint(point,floor,ceiling){
 if(ceiling===null)return point;
 const limit=ceiling-.05;
 if(!Number.isFinite(floor)||floor>=limit)return null;
 return [point[0],point[1],Math.min(point[2],limit)];
}
function standeeVisibilityTargets(token,base,scale=1,ceiling=null){
 const [x,y,z]=base,size=Math.max(.25,Number(token?.size)||1);
 if(ceiling!==null&&z>=ceiling-.05)return [];
 if(token?.conditions?.includes('dead'))return [constrainedVisionPoint([x,y,z+.08],z,ceiling)];
 const height=standeeVisibilityHeight(token,scale);
 const fractions=size>=2?[.12,.42,.72,.95]:[.10,.55,.90];
 const samples=fractions.map(f=>[x,y,z+height*f]);
 const width=size*.30,torso=z+height*.55;
 samples.push([x-width,y,torso],[x+width,y,torso],
  [x,y-width,torso],[x,y+width,torso]);
 return ceiling===null?samples:samples.map(point=>constrainedVisionPoint(point,z,ceiling));
}
if(typeof module!=='undefined'&&module.exports)
 module.exports={standeeVisibilityHeight,standeeVisionEyeOffset,standeeVisibilityTargets,visionCeilingUnits,constrainedVisionPoint};
