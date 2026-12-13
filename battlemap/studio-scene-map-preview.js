"use strict";

// Project saved physical geometry without changing the live camera or scene.
function sceneMapPreviewPieces(map){
 const sceneAreas=map.areas??[],style=sceneAreas.find(area=>area.shape==='appearance');
 const appearance=style?.appearance;
 const grid=sceneGrid(sceneAreas);
 const theme=terrainThemes[appearance?.terrainTheme];
 const background=theme?.ground??({
  grass:'#647451',sand:'#b6a078',stone:'#8c8880',water:'#477b8b',wood:'#91724f'
 }[appearance?.ground]||'#a4977d');
 const outlines=[];
 const rectangle=(x,y,w,d)=>[[x,y],[x+w,y],[x+w,y+d],[x,y+d]];
 for(const piece of map.pieces??[]){
  if(!piece||piece.type==='ceilingArt'||!Object.hasOwn(types,piece.type)||piece.hidden||piece.deleted)continue;
  const points=piece.type==='column'?volumeRoof({...piece,form:'cylinder'}):terrainFootprint(piece);
  const color=naturalTerrainSettings(piece)?.color??piece.tint??types[piece.type][4];
  const height=dimensions(piece)[2];
  outlines.push({points:points.map(([x,y])=>[x,y]),color,z:(piece.z??0)+height,closed:true});
 }
 for(const room of sceneAreas){
  if(room.shape!=='room'||!Array.isArray(room.origin))continue;
  const [x,y,z]=room.origin;
  outlines.push({points:rectangle(x,y,room.size,room.depth),color:room.floorFinish?.color??'#ac9777',z:z??0,closed:true});
 }
 for(const wall of sceneWallPaths(sceneAreas)){
  if(!wall.nodes?.length)continue;
  outlines.push({points:flattenWallPath(wall).samples.map(sample=>sample.p.slice(0,2)),color:wall.color,
   z:(wall.z??0)+(wall.height??2),closed:!!wall.closed,stroke:wall.thickness??.15});
 }
 const floorSource=appearance?.floorImageVariants?.[appearance.floorImageVariant]||appearance?.groundImage||appearance?.floorImageVariants?.light||'';
 const floor=appearance?.ground==='image'&&typeof floorSource==='string'&&floorSource&&!style.floorImageHidden?{
  src:floorSource,
  x:(appearance.floorImage?.x??grid.width*2.5)/5,
  y:(appearance.floorImage?.y??grid.depth*2.5)/5,
  width:(appearance.floorImage?.width??grid.width*5)/5,
  depth:(appearance.floorImage?.depth??grid.depth*5)/5,
  rotation:(appearance.floorImage?.rotation??0)*Math.PI/180,
  opacity:style.floorImageOpacity??1,
  crop:appearance.floorImage?.crop,
  brightness:appearance.floorImage?.brightness??100,
  contrast:appearance.floorImage?.contrast??100,
  hue:appearance.floorImage?.hue??0
 }:null;
 return {
  outlines:outlines.filter(o=>o.points.length>=2&&o.points.every(p=>p.every(Number.isFinite))),
  floor:floor?.width>0&&floor?.depth>0?floor:null,
  background,
  fallback:rectangle(grid.floorOriginX??0,grid.floorOriginY??0,grid.width,grid.depth)
 };
}

function loadScenePreviewImage(src){
 return new Promise(resolve=>{
  const image=new Image();
  const timer=setTimeout(()=>finish(null),2500);
  function finish(result){
   clearTimeout(timer);
   image.onload=image.onerror=null;
   if(!result)image.removeAttribute('src');
   resolve(result);
  }
  image.onload=()=>finish(image);
  image.onerror=()=>finish(null);
  image.src=src;
 });
}

async function renderSceneMapPreview({outlines,floor,background,fallback},maxSize){
 let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
 function contain(x,y,margin=0){
  minX=Math.min(minX,x-margin);minY=Math.min(minY,y-margin);
  maxX=Math.max(maxX,x+margin);maxY=Math.max(maxY,y+margin);
 }
 for(const {points,stroke} of outlines)for(const [x,y] of points)contain(x,y,(stroke??0)/2);
 if(floor){
  const {width,depth,rotation,x,y}=floor,c=Math.cos(rotation),s=Math.sin(rotation);
  for(const u of [-width/2,width/2])for(const v of [-depth/2,depth/2])contain(x+u*c-v*s,y+u*s+v*c);
 }
 if(!Number.isFinite(minX))for(const [x,y] of fallback)contain(x,y);
 const width=Math.max(1,maxX-minX),height=Math.max(1,maxY-minY);
 const padding=6,scale=(maxSize-2*padding)/Math.max(width,height);
 const canvas=document.createElement('canvas');
 canvas.width=Math.min(maxSize,Math.ceil(width*scale+2*padding));
 canvas.height=Math.min(maxSize,Math.ceil(height*scale+2*padding));
 const g=canvas.getContext('2d');
 g.fillStyle=background;
 g.fillRect(0,0,canvas.width,canvas.height);
 g.translate(padding-minX*scale,padding-minY*scale);
 g.scale(scale,scale);
 let imageLoaded=false;
 if(floor){
  const image=await loadScenePreviewImage(floor.src);
  if(image){
   imageLoaded=true;
   const {x,y,width,depth,rotation,opacity,crop}=floor;
   g.save();
   g.translate(x,y);
   g.rotate(rotation);
   g.globalAlpha=opacity;
   if(validFloorCrop(crop)){
    traceFloorCrop(g,crop,width,depth,-width/2,-depth/2);
    g.clip();
   }
   g.filter=floorFilter(floor);
   g.drawImage(image,-width/2,-depth/2,width,depth);
   g.restore();
  }
 }
 const ordered=[...outlines].sort((a,b)=>a.z-b.z);
 for(const {points,color,closed,stroke} of ordered){
  g.beginPath();
  g.moveTo(...points[0]);
  for(const point of points.slice(1))g.lineTo(...point);
  if(closed)g.closePath();
  g.lineJoin='round';
  if(stroke===undefined){
   g.fillStyle=typeof color==='string'&&/^#[\da-f]{6}$/i.test(color)?color:'#b3a68f';
   g.fill();
   g.strokeStyle='#241f1a80';
   g.lineWidth=.8/scale;
  }else{
   g.strokeStyle=typeof color==='string'&&/^#[\da-f]{6}$/i.test(color)?color:'#b3a68f';
   g.lineWidth=Math.max(1/scale,stroke);
  }
  g.stroke();
 }
 return {canvas,complete:!floor||imageLoaded};
}
