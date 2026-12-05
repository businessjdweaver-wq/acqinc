// A presentation-only indicator for invisible standees. Geometry is never
// written to an encounter or exposed before the existing visibility checks.
const invisibleStandeeDash=[9,6];
const invisibleStandeeContourCache=new WeakMap();

// Trace the alpha silhouette once per image. All subsequent camera frames
// reuse the sampled contours and a small cache of screen-sized Path2Ds.
function invisibleStandeeSilhouette(image,width,height){
 let entry=invisibleStandeeContourCache.get(image);
 if(!entry){
  const naturalWidth=image.naturalWidth||image.width,naturalHeight=image.naturalHeight||image.height;
  if(!naturalWidth||!naturalHeight)return null;
  const scale=Math.min(1,192/Math.max(naturalWidth,naturalHeight));
  const w=Math.max(1,Math.round(naturalWidth*scale));
  const h=Math.max(1,Math.round(naturalHeight*scale));
  const canvas=document.createElement('canvas');
  canvas.width=w;canvas.height=h;
  const brush=canvas.getContext('2d',{willReadFrequently:true});
  let pixels;
  try{
   brush.drawImage(image,0,0,w,h);
   pixels=brush.getImageData(0,0,w,h).data;
  }catch(error){
   // CORS-protected images cannot be sampled. Use the normal image bounds.
   invisibleStandeeContourCache.set(image,{unreadable:true});
   return null;
  }
  const filled=(x,y)=>x>=0&&x<w&&y>=0&&y<h&&pixels[(y*w+x)*4+3]>=48;
  const edges=new Map();
  const edge=(ax,ay,bx,by)=>{
   const key=ay*(w+1)+ax;
   if(!edges.has(key))edges.set(key,[]);
   edges.get(key).push([bx,by]);
  };
  for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(filled(x,y)){
   if(!filled(x,y-1))edge(x,y,x+1,y);
   if(!filled(x+1,y))edge(x+1,y,x+1,y+1);
   if(!filled(x,y+1))edge(x+1,y+1,x,y+1);
   if(!filled(x-1,y))edge(x,y+1,x,y);
  }
  const contours=[];
  while(edges.size){
   const start=edges.keys().next().value;
   let x=start%(w+1),y=Math.floor(start/(w+1));
   const contour=[[x,y]],startX=x,startY=y;
   let steps=w*h*4;
   while(steps-->0){
    const key=y*(w+1)+x,next=edges.get(key);
    if(!next?.length)break;
    [x,y]=next.pop();
    if(!next.length)edges.delete(key);
    contour.push([x,y]);
    if(x===startX&&y===startY)break;
   }
   if(contour.length>=4)contours.push(contour);
  }
  entry={w,h,contours,paths:new Map()};
  invisibleStandeeContourCache.set(image,entry);
 }
 if(entry.unreadable)return null;
 const renderWidth=Math.max(1,Math.round(width*10)/10);
 const renderHeight=Math.max(1,Math.round(height*10)/10);
 const key=renderWidth+':'+renderHeight;
 if(entry.paths.has(key))return entry.paths.get(key);
 const path=new Path2D();
 for(const contour of entry.contours){
  contour.forEach(([x,y],i)=>{
   if(i)path.lineTo(x*renderWidth/entry.w,y*renderHeight/entry.h);
   else path.moveTo(x*renderWidth/entry.w,y*renderHeight/entry.h);
  });
  path.closePath();
 }
 if(entry.paths.size>=6)entry.paths.delete(entry.paths.keys().next().value);
 entry.paths.set(key,path);
 return path;
}

function paintInvisibleStandeeOutline(face){
 if(!face.p.conditions?.includes('invisible')||standeeObscured(face.p)||face.dead)return;
 ctx.save();
 ctx.filter='none';
 ctx.strokeStyle='rgba(255,255,255,0.48)';
 ctx.lineWidth=1.75;
 ctx.lineJoin='round';
 ctx.lineCap='round';
 ctx.setLineDash(invisibleStandeeDash);
 const base=face.invisibleBase;
 if(base){
  ctx.beginPath();
  if(base.shape==='square'){
   if(face.flat)ctx.rect(base.x-base.rx,base.y-base.ry,base.rx*2,base.ry*2);
   else{
    ctx.moveTo(base.x-base.rx,base.y);
    ctx.lineTo(base.x,base.y-base.ry);
    ctx.lineTo(base.x+base.rx,base.y);
    ctx.lineTo(base.x,base.y+base.ry);
    ctx.closePath();
   }
  }else ctx.ellipse(base.x,base.y,base.rx,base.ry,0,0,Math.PI*2);
  ctx.stroke();
 }
 const art=face.invisibleArt;
 if(art?.image){
  const path=invisibleStandeeSilhouette(art.image,art.w,art.h);
  ctx.save();
  ctx.translate(art.x-art.w/2,art.y-art.h);
  if(art.mirrored){ctx.translate(art.w,0);ctx.scale(-1,1);}
  if(path)ctx.stroke(path);
  else ctx.strokeRect(0,0,art.w,art.h);
  ctx.restore();
 }else if(art?.rect){
  ctx.beginPath();ctx.rect(...art.rect);ctx.stroke();
 }else if(face.flat){
  const [x,y]=face.flat;
  ctx.beginPath();ctx.arc(x,y,face.invisibleArtRadius??face.flat[2],0,Math.PI*2);
  ctx.stroke();
 }
 ctx.restore();
}
