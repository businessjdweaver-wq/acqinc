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
function standeeVisibilityTargets(token,base,scale=1){
 const [x,y,z]=base,size=Math.max(.25,Number(token?.size)||1);
 if(token?.conditions?.includes('dead'))return [[x,y,z+.08]];
 const height=standeeVisibilityHeight(token,scale);
 const fractions=size>=2?[.12,.42,.72,.95]:[.10,.55,.90];
 const samples=fractions.map(f=>[x,y,z+height*f]);
 const width=size*.30,torso=z+height*.55;
 samples.push([x-width,y,torso],[x+width,y,torso],
  [x,y-width,torso],[x,y+width,torso]);
 return samples;
}
if(typeof module!=='undefined'&&module.exports)
 module.exports={standeeVisibilityHeight,standeeVisionEyeOffset,standeeVisibilityTargets};
