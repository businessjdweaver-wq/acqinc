/* Collection-only display scale. Original sprite art remains unchanged. */
(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;else root.RQCollectionSprite=api;
})(globalThis,function(){
 'use strict';
 const boundsCache=new Map();
 function creatureSize(hero={}){
  return hero.creatureSize || (String(hero.name||'').split(' · ')[0]==='Pip'?'small':'medium');
 }
 function displayScale(hero,registry){
  return registry.creatureSizeMultiplier({creatureSize:creatureSize(hero),visualScale:hero?.visualScale??1});
 }
 function alphaBounds(data,width,height,cutoff=32){
  let left=width,top=height,right=-1,bottom=-1;
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
   if(data[(y*width+x)*4+3]<cutoff)continue;
   left=Math.min(left,x);right=Math.max(right,x);
   top=Math.min(top,y);bottom=Math.max(bottom,y);
  }
  if(right<left||bottom<top)return null;
  // Keep one pixel of padding for faint antialiasing; never leave the image.
  left=Math.max(0,left-1);top=Math.max(0,top-1);
  right=Math.min(width-1,right+1);bottom=Math.min(height-1,bottom+1);
  return {x:left,y:top,w:right-left+1,h:bottom-top+1};
 }
 function spriteBounds(img,doc){
  const key=img.currentSrc||img.src;
  if(boundsCache.has(key))return boundsCache.get(key);
  const width=img.naturalWidth,height=img.naturalHeight;
  if(!width||!height)return null;
  const canvas=doc.createElement('canvas');
  canvas.width=width;canvas.height=height;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  if(!ctx)return null;
  ctx.drawImage(img,0,0);
  const bounds=alphaBounds(ctx.getImageData(0,0,width,height).data,width,height);
  boundsCache.set(key,bounds);
  return bounds;
 }
 function create({hero={},url,label,icon},registry,doc=document){
  const frame=doc.createElement('span');
  frame.className='rq-sprite-frame';
  frame.dataset.creatureSize=creatureSize(hero);
  frame.style.setProperty('--sprite-scale',String(displayScale(hero,registry)));
  const img=doc.createElement('img');
  img.alt=label;
  img.className='rq-scaled-sprite';
  img.addEventListener('load',()=>{
   try{
    const box=spriteBounds(img,doc);
    if(!box)return;
    const canvas=doc.createElement('canvas');
    canvas.width=box.w;canvas.height=box.h;
    canvas.className='rq-scaled-sprite';
    canvas.setAttribute('role','img');
    canvas.setAttribute('aria-label',label);
    const ctx=canvas.getContext('2d');
    if(!ctx)return;
    ctx.imageSmoothingEnabled=false;
    ctx.drawImage(img,box.x,box.y,box.w,box.h,0,0,box.w,box.h);
    img.replaceWith(canvas);
   }catch(error){/* Same-size centered image remains available if canvas is unavailable. */}
  },{once:true});
  img.addEventListener('error',()=>{
   const fallback=doc.createElement('span');fallback.className='rq-fallback';
   fallback.textContent=icon||'⚔️';fallback.setAttribute('aria-label',label);
   img.replaceWith(fallback);
  },{once:true});
  frame.append(img);
  img.src=url;
  return frame;
 }
 return {creatureSize,displayScale,alphaBounds,create};
});
