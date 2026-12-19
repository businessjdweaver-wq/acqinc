// GPU terrain for the opt-in 3D play view. Studio still supplies the
// authoritative, visibility-filtered surfaces and owns the interactive canvas.
let studioWebGLContextSequence=0;
const studioWebGLContextIds=new WeakMap();
function createStudioWebGL(onContextLost,onContextRestored,layer=document.createElement('canvas')) {
 layer.id='studioWebGL';
 layer.hidden=true;
 layer.setAttribute('aria-hidden','true');
 const gl=layer.getContext('webgl2',{antialias:true,alpha:false,stencil:true});
 if(!gl)throw new Error('WebGL 2 is unavailable.');
 if(!studioWebGLContextIds.has(gl))studioWebGLContextIds.set(gl,'studio-webgl-'+(++studioWebGLContextSequence));
 const contextId=studioWebGLContextIds.get(gl);
 function shader(type,source){
  const result=gl.createShader(type);
  gl.shaderSource(result,source);
  gl.compileShader(result);
  if(!gl.getShaderParameter(result,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(result));
  return result;
 }
 const program=gl.createProgram();
 const vertex=shader(gl.VERTEX_SHADER,`#version 300 es
 layout(location=0) in vec3 position;
 layout(location=1) in vec3 color;
 layout(location=2) in vec3 previousColor;
 layout(location=3) in float grid;
 layout(location=4) in float floorSurface;
 layout(location=5) in vec4 material;
 layout(location=6) in float overview;
 layout(location=7) in vec2 gridPosition;
 layout(location=8) in vec3 textureLight;
 layout(location=9) in vec3 previousTextureLight;
 uniform mat3 floorMapping;
 uniform mat3 heldGridMapping;
 uniform bool heldGrid;
 uniform mat4 camera;
 uniform float transition;
 out vec3 tint;
 out vec3 textureTint;
 out vec2 tile;
 out vec2 floorUV;
 out vec2 materialUV;
 flat out float materialIndex;
 flat out float materialCutout;
 flat out float drawFloor;
 flat out float ghostTerrain;
 flat out float drawGrid;
 void main(){
  gl_Position=camera*vec4(position,1.);
  tint=mix(previousColor,color,transition);
  textureTint=mix(previousTextureLight,textureLight,transition);
  tile=heldGrid?(heldGridMapping*vec3(position.xy,1.)).xy:gridPosition;
  drawGrid=grid;
  drawFloor=floorSurface;
  ghostTerrain=overview;
  floorUV=(floorMapping*vec3(position.xy,1.)).xy;
  materialUV=material.xy;
  materialIndex=material.z;
  materialCutout=material.w;
 }`);
 const fragment=shader(gl.FRAGMENT_SHADER,`#version 300 es
 precision highp float;
 in vec3 tint;
 in vec3 textureTint;
 in vec2 tile;
 in vec2 floorUV;
 in vec2 materialUV;
 flat in float materialIndex;
 flat in float materialCutout;
 flat in float drawFloor;
 flat in float ghostTerrain;
 uniform sampler2D floorTexture;
 uniform float floorOpacity;
 uniform vec3 floorBase;
 uniform highp sampler2DArray terrainTextures;
 uniform bool skipCustomWallPattern;
 uniform float terrainOpacity;
 uniform vec3 gridColor;
 flat in float drawGrid;
 out vec4 pixel;
 void main(){
  // Differentiate the continuous coordinates before wrapping; derivatives of
  // wrapped coordinates would vary at cell boundaries.
  vec2 cell=abs(tile-round(tile))/max(fwidth(tile),vec2(.0001));
  float line=drawGrid*(1.-smoothstep(.08,.85,min(cell.x,cell.y)));
  vec3 surface=tint;
  if(materialIndex>=0.&&(!skipCustomWallPattern||materialCutout<=2.5)){
   vec4 art=texture(terrainTextures,vec3(materialUV,materialIndex));
   if(materialCutout>.5&&materialCutout<1.5&&art.a<.15)discard;
   vec3 materialColor=art.rgb*textureTint;
   if(materialCutout>1.5&&materialCutout<2.5){
    float luminance=dot(art.rgb,vec3(.2126,.7152,.0722));
    materialColor=clamp(tint*(.45+.85*luminance),0.,1.);
   }
   float materialAlpha=materialCutout>2.5?art.a*clamp(materialCutout-3.,0.,1.):art.a;
   surface=mix(surface,materialColor,materialAlpha);
  }
  if(drawFloor>.5&&floorOpacity>0.&&all(greaterThanEqual(floorUV,vec2(0.)))&&all(lessThanEqual(floorUV,vec2(1.)))){
   vec4 art=texture(floorTexture,floorUV);
   surface=mix(surface,art.rgb*clamp(tint/max(floorBase,vec3(.05)),vec3(0.),vec3(1.5)),art.a*floorOpacity);
  }
  if(ghostTerrain>.5){
   float gray=dot(surface,vec3(.2126,.7152,.0722));
   surface=vec3((gray*.58+.21)*.87);
  }
  surface=mix(surface,gridColor,clamp(line,0.,1.));
  pixel=vec4(surface,terrainOpacity);
 }`);
 gl.attachShader(program,vertex);
 gl.attachShader(program,fragment);
 gl.linkProgram(program);
 gl.deleteShader(vertex);gl.deleteShader(fragment);
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(program));
 const camera=gl.getUniformLocation(program,'camera');
 const transition=gl.getUniformLocation(program,'transition');
 const floorMapping=gl.getUniformLocation(program,'floorMapping');
 const heldGridMapping=gl.getUniformLocation(program,'heldGridMapping');
 const heldGrid=gl.getUniformLocation(program,'heldGrid');
 const floorOpacity=gl.getUniformLocation(program,'floorOpacity');
 const floorBase=gl.getUniformLocation(program,'floorBase');
 const terrainOpacity=gl.getUniformLocation(program,'terrainOpacity');
 const gridColor=gl.getUniformLocation(program,'gridColor');
 const skipCustomWallPattern=gl.getUniformLocation(program,'skipCustomWallPattern');
 const terrainTextures=gl.getUniformLocation(program,'terrainTextures');
 const miniaturePass=createStudioMiniaturePass(gl,shader,redrawStudioMiniatureGeometry);
 const standeePass=gl.getContextAttributes().stencil?createStudioWebGLStandeePass(gl,shader):null;
 const floorTexture=gl.createTexture();
 gl.bindTexture(gl.TEXTURE_2D,floorTexture);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4));
 const atlas=gl.createTexture(),tileSize=128;
 const maxTiles=Math.min(256,gl.getParameter(gl.MAX_ARRAY_TEXTURE_LAYERS));
 const tiles=new Map();
 const wallUploadFailures=new WeakMap(),wallUploadRetryImages=new Set();
 let wallUploadRetryTimer=null,wallUploadReadbackFbo=null;
 let wallProbeArmed=false,wallProbeUploadErrors=[];
 function probeErrors(){
  const errors=[];
  for(let error=gl.getError();error!==gl.NO_ERROR&&errors.length<16;error=gl.getError())errors.push(error);
  return errors;
 }
 function readAtlasLayer(index){
  const previous=gl.getParameter(gl.READ_FRAMEBUFFER_BINDING);
  wallUploadReadbackFbo??=gl.createFramebuffer();
  try{
   gl.bindFramebuffer(gl.READ_FRAMEBUFFER,wallUploadReadbackFbo);
   gl.framebufferTextureLayer(gl.READ_FRAMEBUFFER,gl.COLOR_ATTACHMENT0,atlas,0,index);
   const status=gl.checkFramebufferStatus(gl.READ_FRAMEBUFFER);
   if(status!==gl.FRAMEBUFFER_COMPLETE)return {status,errors:probeErrors()};
   const bytes=new Uint8Array(tileSize*tileSize*4);
   gl.readPixels(0,0,tileSize,tileSize,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
   return {bytes,errors:probeErrors()};
  }finally{gl.bindFramebuffer(gl.READ_FRAMEBUFFER,previous);}
 }
 function uploadWallPattern(image,index,expected,retrying){
  const attempts=retrying?1:2;
  // A blank staging canvas and an empty atlas layer compare equal. A wall
  // pattern must contain visible alpha before its atlas slot can be published.
  const visible=expected.some((byte,i)=>i%4===3&&byte!==0);
  let result={ok:false,emptyStaging:!visible};
  for(let attempt=0;visible&&attempt<attempts;attempt++){
   if(gl.isContextLost()){result={ok:false,contextLost:true};break;}
   probeErrors();
   gl.activeTexture(gl.TEXTURE1);
   gl.bindTexture(gl.TEXTURE_2D_ARRAY,atlas);
   try{gl.texSubImage3D(gl.TEXTURE_2D_ARRAY,0,0,0,index,tileSize,tileSize,1,gl.RGBA,gl.UNSIGNED_BYTE,expected);}
   catch(error){result={ok:false,error:error.name||String(error)};break;}
   finally{gl.activeTexture(gl.TEXTURE0);}
   const uploadErrors=probeErrors();
   if(wallProbeArmed&&uploadErrors.length)wallProbeUploadErrors.push({index,errors:uploadErrors});
   const {bytes,status,errors:readErrors}=readAtlasLayer(index);
   // WebGL can leave the candidate layer empty or retain old bytes without
   // throwing. Compare the layer before publishing its index to any face.
   const matches=bytes?.every((byte,i)=>byte===expected[i]);
   if(!uploadErrors.length&&!readErrors.length&&matches){
    tiles.set(image,index);
    wallUploadFailures.delete(image);
    return index;
   }
   result={status,uploadErrors,readErrors,contentMismatch:matches===false};
  }
  if(!retrying&&!result.contextLost&&result.error!=='SecurityError'){
   wallUploadFailures.set(image,'waiting');
   wallUploadRetryImages.add(image);
   if(!wallUploadRetryTimer)wallUploadRetryTimer=setTimeout(()=>{
    wallUploadRetryTimer=null;
    for(const pending of wallUploadRetryImages)wallUploadFailures.set(pending,'retry');
    wallUploadRetryImages.clear();
    if(studioWebGL?.contextId===contextId&&!gl.isContextLost()){
     if(!layer.hidden&&studioWebGLEnabled)redrawStudioWallPattern('Wall pattern upload retry');
     else studioWebGLFrame=null;
    }
   },250);
  }else{
   wallUploadFailures.set(image,'failed');
   console.warn('[Battlemap WebGL] Custom wall atlas layer verification failed',image.currentSrc||image.src||image,{index,...result});
  }
  return -1;
 }
 function probeAtlas(){
  const layers=[];
  for(const [image,index] of tiles){
   const url=image.src;
   if(!validWallPatternUrl(url))continue;
   const {bytes,status,errors}=readAtlasLayer(index);
   if(!bytes){layers.push({index,url,status,errors});continue;}
   let hash=2166136261;
   let nonzeroBytes=0,nonzeroAlpha=0;
   for(let i=0;i<bytes.length;i++){
    const byte=bytes[i];
    hash=Math.imul(hash^byte,16777619);
    if(byte)nonzeroBytes++;
    if(i%4===3&&byte)nonzeroAlpha++;
   }
   layers.push({index,url,fingerprint:(hash>>>0).toString(16).padStart(8,'0'),nonzeroBytes,nonzeroAlpha,errors});
  }
  return layers;
 }
 function probeSampler(){
  const unit=gl.getUniform(program,terrainTextures),previous=gl.getParameter(gl.ACTIVE_TEXTURE);
  gl.activeTexture(gl.TEXTURE0+unit);
  const atlasBound=gl.getParameter(gl.TEXTURE_BINDING_2D_ARRAY)===atlas;
  gl.activeTexture(previous);
  return {unit,atlasBound};
 }
 function captureWallProbe(point,event){
  // Read a small patch so a click through one transparent root texel can
  // still detect pattern contribution in the surrounding pixels.
  const left=Math.max(0,point.x-4),bottom=Math.max(0,point.y-4);
  const width=Math.min(layer.width,point.x+5)-left,height=Math.min(layer.height,point.y+5)-bottom;
  const center=((point.y-bottom)*width+point.x-left)*4;
  const read=()=>{
   const pixels=new Uint8Array(width*height*4);
   gl.readPixels(left,bottom,width,height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
   return {pixels,errors:probeErrors()};
  };
  const weight=blendWeight(performance.now());
  const sampler=probeSampler();
  const withPattern=paintScene(weight,read);
  let withoutPattern;
  try{
   withoutPattern=paintScene(weight,read,true);
  }finally{
   paintScene(weight,null,false);
  }
  const stages={};
  for(const [stage,{pixels,errors}] of Object.entries(withPattern)){
   const bypass=withoutPattern[stage];
   let changedPixels=0;
   for(let i=0;i<pixels.length;i+=4){
    if(pixels[i]!==bypass.pixels[i]||pixels[i+1]!==bypass.pixels[i+1]||pixels[i+2]!==bypass.pixels[i+2])changedPixels++;
   }
   stages[stage]={rgba:[...pixels.subarray(center,center+4)],withoutPattern:[...bypass.pixels.subarray(center,center+4)],
    changedPixels,errors,withoutPatternErrors:bypass.errors};
  }
  let overlay;
  try{
   const rect=canvas.getBoundingClientRect();
   const x=Math.floor((event.clientX-rect.left)*canvas.width/rect.width);
   const y=Math.floor((event.clientY-rect.top)*canvas.height/rect.height);
   overlay=[...ctx.getImageData(x,y,1,1).data];
  }catch(error){overlay={unavailable:error.name||String(error)};}
  console.info('Battlemap WebGL Wall Probe',JSON.stringify({
   capture:'forced redraw at clicked point',contextId,point,samplePixels:width*height,stages,overlay,sampler,
   uploadErrorsSinceArming:wallProbeUploadErrors,atlas:probeAtlas()
  }));
  wallProbeUploadErrors=[];
 }
 function onProbePointerDown(event){
  if(event.button!==0||!lastView||layer.hidden||!layer.width||!layer.height)return;
  const rect=layer.getBoundingClientRect();
  if(event.clientX<rect.left||event.clientX>=rect.right||event.clientY<rect.top||event.clientY>=rect.bottom)return;
  event.preventDefault();event.stopImmediatePropagation();
  stopWallProbe();
  const point={x:Math.floor((event.clientX-rect.left)*layer.width/rect.width),
   y:layer.height-1-Math.floor((event.clientY-rect.top)*layer.height/rect.height)};
  try{captureWallProbe(point,event)}catch(error){console.warn('Battlemap WebGL Wall Probe failed',error);}
 }
 function stopWallProbe(){
  if(!wallProbeArmed)return;
  window.removeEventListener('pointerdown',onProbePointerDown,true);
  wallProbeArmed=false;
 }
 const tile=document.createElement('canvas');
 tile.width=tile.height=tileSize;
 const tileBrush=tile.getContext('2d');
 gl.activeTexture(gl.TEXTURE1);
 gl.bindTexture(gl.TEXTURE_2D_ARRAY,atlas);
 gl.texStorage3D(gl.TEXTURE_2D_ARRAY,1,gl.RGBA8,tileSize,tileSize,maxTiles);
 gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
 gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
 gl.activeTexture(gl.TEXTURE0);
 gl.useProgram(program);
 gl.uniform1i(terrainTextures,1);
 function tileIndex(image){
  if(!image)return -1;
  const resident=tiles.get(image);
  if(resident!==undefined)return resident;
  const failure=wallUploadFailures.get(image);
  if(failure==='failed'||failure==='waiting')return -1;
  if(tiles.size>=maxTiles){console.warn('[Battlemap WebGL] Terrain texture atlas full',image.src||image);return -1;}
  const index=tiles.size;
  if(validWallPatternUrl(image.src)){
   let bytes;
   try{
    // Use a fresh, readback-oriented canvas for each attempt. Do not reuse
    // the terrain staging canvas, whose contents may be GPU-backed.
    const staging=document.createElement('canvas');
    staging.width=staging.height=tileSize;
    const brush=staging.getContext('2d',{willReadFrequently:true});
    brush.drawImage(image,0,0,tileSize,tileSize);
    const pixels=brush.getImageData(0,0,tileSize,tileSize).data;
    bytes=new Uint8Array(pixels.buffer,pixels.byteOffset,pixels.byteLength);
   }catch(error){
    wallUploadFailures.set(image,'failed');
    console.warn('[Battlemap WebGL] Custom wall staging readback failed',image.src,error);
    return -1;
   }
   return uploadWallPattern(image,index,bytes,failure==='retry');
  }
  tileBrush.clearRect(0,0,tileSize,tileSize);
  tileBrush.drawImage(image,0,0,tileSize,tileSize);
  gl.activeTexture(gl.TEXTURE1);
  try{
   gl.bindTexture(gl.TEXTURE_2D_ARRAY,atlas);
   if(wallProbeArmed)probeErrors();
   gl.texSubImage3D(gl.TEXTURE_2D_ARRAY,0,0,0,index,tileSize,tileSize,1,gl.RGBA,gl.UNSIGNED_BYTE,tile);
   if(wallProbeArmed){const errors=probeErrors();if(errors.length)wallProbeUploadErrors.push({index,errors});}
  }
  catch(error){
   if(error.name!=='SecurityError')throw error;
   console.warn('[Battlemap WebGL] Terrain texture upload rejected',image.src||image,error);
   tile.width=tileSize;
   return -1;
  }
  finally{gl.activeTexture(gl.TEXTURE0)}
  tiles.set(image,index);
  return index;
 }
 const positionBuffer=gl.createBuffer(),styleBuffer=gl.createBuffer(),cutawayBuffer=gl.createBuffer(),visibleBuffer=gl.createBuffer();
 gl.bindBuffer(gl.ARRAY_BUFFER,positionBuffer);
 gl.enableVertexAttribArray(0);
 gl.vertexAttribPointer(0,3,gl.FLOAT,false,12,0);
 gl.bindBuffer(gl.ARRAY_BUFFER,styleBuffer);
 for(const [index,size,offset] of [[1,3,0],[2,3,12],[3,1,24],[4,1,28],[5,4,32],[6,1,48],[7,2,52],[8,3,60],[9,3,72]]){
  gl.enableVertexAttribArray(index);
  gl.vertexAttribPointer(index,size,gl.FLOAT,false,84,offset);
 }
 gl.enable(gl.DEPTH_TEST);
 gl.depthFunc(gl.LEQUAL);
 let count=0,colors=new Map(),blendAt=-Infinity,frame=0;
 let ranges=[],cutawayKey=null,opaqueCount=0,fadeCount=0;
 let lastView=null,trianglesBySurface=new Map(),floor=null,floorLayer=null;
 let residentScene=null,residentVertices=0,residentSlots=new Map();
 let residentPositions=new Float32Array(0),residentStyles=new Float32Array(0);
 const residentVertexLimit=196608;
 const blendWeight=now=>blendAt===null?0:Math.min(1,Math.max(0,(now-blendAt)/130));
 function paintScene(weight,read,skipCustom){
  const {matrix,background,gridColor:lineColor,miniatures,standees}=lastView;
  gl.viewport(0,0,layer.width,layer.height);
  gl.clearColor(...background,1);
  gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT|(standees.length?gl.STENCIL_BUFFER_BIT:0));
  gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,floorTexture);
  gl.useProgram(program);
  if(skipCustom!==undefined)gl.uniform1i(skipCustomWallPattern,Number(skipCustom));
  gl.uniformMatrix4fv(camera,false,matrix);
  gl.uniform1i(heldGrid,Number(!!lastView.heldGrid));
  gl.uniformMatrix3fv(heldGridMapping,false,lastView.heldGridMapping||[1,0,0,0,1,0,0,0,1]);
  gl.uniform1f(transition,weight);
  gl.uniform1f(floorOpacity,floor?.opacity??0);
  if(floor){
   gl.uniformMatrix3fv(floorMapping,false,floor.mapping);
   gl.uniform3fv(floorBase,floor.base);
  }
  gl.uniform1f(terrainOpacity,1);
  gl.uniform3fv(gridColor,lineColor||[.3,.3,.3]);
  if(cutawayKey){
   gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,cutawayBuffer);
   gl.drawElements(gl.TRIANGLES,opaqueCount,gl.UNSIGNED_INT,0);
  }else{
   gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,visibleBuffer);
   gl.drawElements(gl.TRIANGLES,count,gl.UNSIGNED_INT,0);
  }
  const stages=read?{terrain:read()}:null;
  miniaturePass.draw(matrix,miniatures,standees.length>0);
  if(stages)stages.afterMiniatures=read();
  if(cutawayKey&&fadeCount){
   gl.useProgram(program);
   gl.enable(gl.BLEND);
   gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
   gl.depthMask(false);
   gl.uniform1f(terrainOpacity,.17);
   gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,cutawayBuffer);
   gl.drawElements(gl.TRIANGLES,fadeCount,gl.UNSIGNED_INT,opaqueCount*4);
   gl.depthMask(true);
   gl.disable(gl.BLEND);
  }
  if(stages)stages.afterCutaway=read();
  if(standees.length)standeePass.draw(standees,layer.width,layer.height);
  if(stages)stages.final=read();
  return stages;
 }
 function render(now){
  frame=0;
  if(layer.hidden||!lastView)return;
  const weight=blendWeight(now);
  paintScene(weight);
  if(weight<1)frame=requestAnimationFrame(time=>{
   blendAt??=time;
   render(time);
  });
 }
 function setFloor(next){
  if(next&&floorLayer!==next.layer){
   let source=next.layer;
   const cap=Math.min(4096,gl.getParameter(gl.MAX_TEXTURE_SIZE));
   const scale=Math.min(1,cap/Math.max(source.width,source.height));
   if(scale<1){
    const reduced=document.createElement('canvas');
    reduced.width=Math.max(1,Math.round(source.width*scale));
    reduced.height=Math.max(1,Math.round(source.height*scale));
    reduced.getContext('2d').drawImage(source,0,0,reduced.width,reduced.height);
    source=reduced;
   }
   gl.bindTexture(gl.TEXTURE_2D,floorTexture);
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source);
   floorLayer=next.layer;
  }
  floor=next;
 }
 function upload(surfaces,blend,sceneKey){
  const styles=[],nextColors=new Map(),records=[],occurrences=new Map();
  let tessellationHits=0,texturedFaces=0;
  const now=performance.now();
  const weight=blendWeight(now);
  const needed=new Set(surfaces.map(surface=>surface.material?.image).filter(image=>{
   const status=wallUploadFailures.get(image);
   return image&&!tiles.has(image)&&status!=='failed'&&status!=='waiting';
  }));
  if(needed.size&&tiles.size+needed.size>maxTiles)tiles.clear();
  ranges=[];
  for(const {world,color,textureLight=[1,1,1],grid,key,floorSurface=false,material,face,ghostTerrain=false} of surfaces){
   const old=blend&&colors.get(key);
   const previous=old?old.color.map((value,i)=>old.previous[i]+(value-old.previous[i])*weight):color;
   const previousTexture=old?.textureLight?old.textureLight.map((value,i)=>old.previousTexture[i]+(value-old.previousTexture[i])*weight):textureLight;
   if(key)nextColors.set(key,{color,previous,textureLight,previousTexture});
   const positionKey=JSON.stringify(world);
   let mesh=trianglesBySurface.get(positionKey);
   if(mesh)tessellationHits++;
   else{
    mesh=studioWebGLTriangles(world);
    if(trianglesBySurface.size>=12000)trianglesBySurface.delete(trianglesBySurface.keys().next().value);
    trianglesBySurface.set(positionKey,mesh);
   }
   if(!mesh.length)continue;
   // Coincident surfaces can have different styles. Give each visible
   // occurrence its own slot while keeping exact geometry keys stable.
   const occurrence=occurrences.get(positionKey)??0;
   occurrences.set(positionKey,occurrence+1);
   records.push({slotKey:positionKey+':'+occurrence,mesh,face,styleStart:styles.length});
   const slot=tileIndex(material?.image);
   if(slot>=0&&mesh.length)texturedFaces++;
   for(const point of mesh){
    const [u,v]=slot>=0?material.uv(point):[0,0];
    const gridCoordinates=face&&(!face.p||localGridOverride)?worldToGrid(point[0],point[1]):point;
    const materialMode=material?.opacity!==undefined?3+Math.max(0,Math.min(1,material.opacity)):
     material?.tintLuminance?2:Number(!!material?.cutout);
    styles.push(...color,...previous,grid,Number(floorSurface),u,v,slot,materialMode,Number(ghostTerrain),gridCoordinates[0],gridCoordinates[1],...textureLight,...previousTexture);
   }
  }
  let newVertices=records.reduce((total,record)=>total+(residentSlots.has(record.slotKey)?0:record.mesh.length),0);
  const reset=residentScene!==sceneKey||residentVertices+newVertices>residentVertexLimit&&newVertices>0;
  if(reset){
   residentScene=sceneKey;residentSlots.clear();residentVertices=0;
   newVertices=styles.length/21;
  }
  const previousVertices=residentVertices;
  const required=residentVertices+newVertices;
  const grow=!residentPositions.length||required>residentPositions.length/3;
  if(grow){
   const capacity=2**Math.ceil(Math.log2(Math.max(1024,required)));
   const positions=new Float32Array(capacity*3);
   positions.set(residentPositions.subarray(0,residentVertices*3));
   residentPositions=positions;
   residentStyles=new Float32Array(capacity*21);
  }
  const packedStyles=new Float32Array(styles);
  const active=new Uint32Array(styles.length/21);
  let cursor=0;
  for(const {slotKey,mesh,face,styleStart} of records){
   let start=residentSlots.get(slotKey);
   if(start===undefined){
    start=residentVertices;
    residentSlots.set(slotKey,start);
    for(const point of mesh){residentPositions.set(point,residentVertices*3);residentVertices++}
   }
   ranges.push({start,count:mesh.length,face});
   for(let i=0;i<mesh.length;i++)active[cursor++]=start+i;
   residentStyles.set(packedStyles.subarray(styleStart,styleStart+mesh.length*21),start*21);
  }
  let positionUploadVertices=0;
  if(grow||newVertices){
   gl.bindBuffer(gl.ARRAY_BUFFER,positionBuffer);
   if(grow)gl.bufferData(gl.ARRAY_BUFFER,residentPositions.byteLength,gl.STATIC_DRAW);
   const first=grow?0:previousVertices;
   if(residentVertices>first){
    gl.bufferSubData(gl.ARRAY_BUFFER,first*12,residentPositions.subarray(first*3,residentVertices*3));
    positionUploadVertices=residentVertices-first;
   }
  }
  gl.bindBuffer(gl.ARRAY_BUFFER,styleBuffer);
  if(grow)gl.bufferData(gl.ARRAY_BUFFER,residentStyles.byteLength,gl.DYNAMIC_DRAW);
  const spans=[];
  for(const {start,count} of ranges.slice().sort((a,b)=>a.start-b.start)){
   const previous=spans.at(-1),end=start+count;
   if(previous&&start-previous[1]<=64)previous[1]=Math.max(previous[1],end);
   else spans.push([start,end]);
  }
  // Upload visible styles in a few contiguous writes. Fall back to one
  // write when the active addresses are too fragmented.
  const styleSpans=spans.length>16?[[0,residentVertices]]:spans;
  let styleUploadBytes=0;
  for(const [first,end] of styleSpans){
   const values=residentStyles.subarray(first*21,end*21);
   gl.bufferSubData(gl.ARRAY_BUFFER,first*84,values);
   styleUploadBytes+=values.byteLength;
  }
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,visibleBuffer);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,active,gl.DYNAMIC_DRAW);
  count=active.length;
  const positionsReused=positionUploadVertices===0;
  cutawayKey=null;
  colors=nextColors;
  blendAt=blend?null:-Infinity;
  return {positionsReused,tessellationHits,texturedFaces,positionUploadVertices,
   residentVertices,reusedVertices:count-newVertices,visibleVertices:count,residentReset:reset,
   styleUploadBytes,visibilityIndexBytes:active.byteLength};
 }
 function setCutaway(modes){
  const key=modes.size?[...modes].map(([index,mode])=>index+mode).join(','):'';
  if(cutawayKey===key)return;
  cutawayKey=key;
  if(!key)return;
  const opaque=[],faded=[];
  ranges.forEach(({start,count,face})=>{
   const mode=modes.get(face?.terrainIndex);
   if(mode==='hide')return;
   const target=mode==='fade'?faded:opaque;
   for(let i=0;i<count;i++)target.push(start+i);
  });
  opaqueCount=opaque.length;fadeCount=faded.length;
  const elements=new Uint32Array(opaqueCount+fadeCount);
  elements.set(opaque);elements.set(faded,opaqueCount);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,cutawayBuffer);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,elements,gl.DYNAMIC_DRAW);
 }
 function draw(view){
  if(layer.width!==view.width)layer.width=view.width;
  if(layer.height!==view.height)layer.height=view.height;
  lastView=view;
  standeePass?.trim(view.standees.length);
  layer.hidden=false;
  cancelAnimationFrame(frame);
  render(performance.now());
 }
 function resetTerrainCache(){residentScene=null}
 function hide(){
  stopWallProbe();
  layer.hidden=true;
  cancelAnimationFrame(frame);
  frame=0;
  lastView=null;
  standeePass?.trim(0);
  miniaturePass.retain(new Set());
 }
 function destroy(){
  clearTimeout(wallUploadRetryTimer);wallUploadRetryTimer=null;wallUploadRetryImages.clear();
  layer.removeEventListener('webglcontextlost',contextLost);
  layer.removeEventListener('webglcontextrestored',onContextRestored);
  hide();
  layer.remove();
  miniaturePass.destroy();
  standeePass?.destroy();
  if(wallUploadReadbackFbo)gl.deleteFramebuffer(wallUploadReadbackFbo);
  gl.deleteTexture(floorTexture);gl.deleteTexture(atlas);gl.deleteBuffer(cutawayBuffer);
  gl.deleteBuffer(positionBuffer);gl.deleteBuffer(styleBuffer);gl.deleteBuffer(visibleBuffer);gl.deleteProgram(program);
 }
 function contextLost(event){
  event.preventDefault();
  onContextLost();
 }
 layer.addEventListener('webglcontextlost',contextLost);
 layer.addEventListener('webglcontextrestored',onContextRestored);
 return {layer,contextId,isLost:()=>gl.isContextLost(),setFloor,setCutaway,upload,draw,hide,destroy,resetTerrainCache,miniaturePass,standeePass,
  armWallProbe(){
   wallProbeUploadErrors=[];wallProbeArmed=true;
   window.addEventListener('pointerdown',onProbePointerDown,true);
   console.info('WebGL wall probe armed; click a wall in the 3D canvas.');
  },
  diagnostics:()=>{
   const ext=gl.getExtension('WEBGL_debug_renderer_info');
   return {contextId,lost:gl.isContextLost(),vendor:gl.getParameter(ext?ext.UNMASKED_VENDOR_WEBGL:gl.VENDOR),
    renderer:gl.getParameter(ext?ext.UNMASKED_RENDERER_WEBGL:gl.RENDERER),
    maxTextureSize:gl.getParameter(gl.MAX_TEXTURE_SIZE),maxArrayLayers:gl.getParameter(gl.MAX_ARRAY_TEXTURE_LAYERS),
    simulationAvailable:!!gl.getExtension('WEBGL_lose_context')};
  },
  simulateLoss:()=>{
   const ext=gl.getExtension('WEBGL_lose_context');
   if(!ext)throw Error('Context-loss simulation unavailable');
   ext.loseContext();
   return ()=>ext.restoreContext();
  }
 };
}
function createStudioWebGLStandeePass(gl,shader){
 const vertex=shader(gl.VERTEX_SHADER,`#version 300 es
 uniform vec4 bounds;
 uniform float depth;
 out vec2 uv;
 void main(){
  uv=vec2(gl_VertexID&1,gl_VertexID>>1);
  gl_Position=vec4(mix(bounds.xy,bounds.zw,uv),depth,1.);
 }`);
 const fragment=shader(gl.FRAGMENT_SHADER,`#version 300 es
 precision highp float;
 uniform sampler2D art;
 in vec2 uv;
 out vec4 pixel;
 void main(){
  pixel=texture(art,uv);
 }`);
 const program=gl.createProgram();
 gl.attachShader(program,vertex);gl.attachShader(program,fragment);gl.linkProgram(program);
 gl.deleteShader(vertex);gl.deleteShader(fragment);
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(program));
 const bounds=gl.getUniformLocation(program,'bounds'),depth=gl.getUniformLocation(program,'depth');
 const vao=gl.createVertexArray(),textures=[];
 function trim(count){
  while(textures.length>count)gl.deleteTexture(textures.pop());
 }
 function upload(source,index){
  let texture=textures[index];
  gl.activeTexture(gl.TEXTURE0);
  if(!texture){
   texture=textures[index]=gl.createTexture();
   gl.bindTexture(gl.TEXTURE_2D,texture);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  }else gl.bindTexture(gl.TEXTURE_2D,texture);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
  try{
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source);
   return texture;
  }catch(error){
   if(error.name!=='SecurityError')throw error;
   return null;
  }finally{
   gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
  }
 }
 function draw(standees,width,height){
  // Preserve the existing Canvas2D terrain clipping. Only pixels occupied by
  // an opaque 3D standee or base need a new depth comparison.
  gl.useProgram(program);gl.bindVertexArray(vao);
  gl.activeTexture(gl.TEXTURE0);
  gl.enable(gl.STENCIL_TEST);gl.stencilMask(0);
  gl.stencilOp(gl.KEEP,gl.KEEP,gl.KEEP);
  gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);
  for(const {texture,left,top,right,bottom,depth:standeeDepth} of standees){
   gl.bindTexture(gl.TEXTURE_2D,texture);
   gl.uniform4f(bounds,2*left/width-1,1-2*top/height,2*right/width-1,1-2*bottom/height);
   gl.uniform1f(depth,-standeeDepth/512);
   gl.stencilFunc(gl.EQUAL,0,1);gl.depthFunc(gl.ALWAYS);
   gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
   gl.stencilFunc(gl.EQUAL,1,1);gl.depthFunc(gl.LEQUAL);
   gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
  }
  gl.depthMask(true);gl.disable(gl.BLEND);
  gl.disable(gl.STENCIL_TEST);gl.stencilMask(1);
  gl.bindVertexArray(null);
 }
 return {upload,draw,trim,destroy(){trim(0);gl.deleteVertexArray(vao);gl.deleteProgram(program)}};
}

// Project planar faces to their dominant plane before triangulating. Path
// walls, stairs, and shaped volumes can have concave caps.
function studioWebGLTriangles(points){
 if(points.length<3)return [];
 if(points.length===3)return points;
 const normal=[0,0,0];
 for(let i=0;i<points.length;i++){
  const a=points[i],b=points[(i+1)%points.length];
  for(let k=0;k<3;k++)normal[k]+=(a[(k+1)%3]-b[(k+1)%3])*(a[(k+2)%3]+b[(k+2)%3]);
 }
 const dominant=normal.reduce((best,value,i)=>Math.abs(value)>Math.abs(normal[best])?i:best,0);
 const u=(dominant+1)%3,v=(dominant+2)%3,sign=Math.sign(normal[dominant]);
 if(!sign)return [];
 const indices=points.map((_,i)=>i),result=[];
 const turn=(a,b,c)=>sign*((b[u]-a[u])*(c[v]-a[v])-(b[v]-a[v])*(c[u]-a[u]));
 while(indices.length>3){
  let clipped=false;
  for(let i=0;i<indices.length;i++){
   const previous=(i+indices.length-1)%indices.length,next=(i+1)%indices.length;
   const a=points[indices[previous]],b=points[indices[i]],c=points[indices[next]];
   const bend=turn(a,b,c);
   if(Math.abs(bend)<=1e-9){
    indices.splice(i,1);clipped=true;break;
   }
   if(bend<0||indices.some((index,j)=>j!==i&&j!==previous&&j!==next&&
    turn(a,b,points[index])>=-1e-9&&turn(b,c,points[index])>=-1e-9&&turn(c,a,points[index])>=-1e-9))continue;
   result.push(a,b,c);
   indices.splice(i,1);clipped=true;break;
  }
  if(!clipped)return [];
 }
 result.push(...indices.map(i=>points[i]));
 return result;
}

let studioWebGLEnabled=true,studioWebGL=null,studioWebGLFrame=null,studioWebGLCapture=false;
let studioWebGLOverlayTokens=null;
const studioWebGLWallPatternLoads=new WeakSet();
function redrawStudioWallPattern(action){
 studioWebGLFrame=null;
 draw(action);
}
const studioGraphicsMaxAttempts=3;
let studioGraphicsLastFailure=null,studioGraphicsFailures=0;
let studioGraphicsRecovery={state:'idle',attempts:0};
let studioGraphicsTimer=null,studioGraphicsSimulation=null;
function studioGraphicsRecoveryEvent(state,detail={}){
 studioGraphicsRecovery={...studioGraphicsRecovery,...detail,state};
 if(detail.message)message(detail.message);
 window.dispatchEvent(new CustomEvent('studio:graphics-recovery',{detail:{...studioGraphicsRecovery}}));
}
function studioGraphicsStopTimer(){
 clearTimeout(studioGraphicsTimer);
 studioGraphicsTimer=null;
}
function studioGraphicsCanRetry(){
 return !studioWebGLEnabled&&studioGraphicsRecovery.state!=='attempting'&&!studioWebGLUnavailableReason();
}
function studioGraphicsRetry(){
 if(!studioGraphicsCanRetry())return;
 studioGraphicsStopTimer();
 if(studioGraphicsRecovery.state!=='waiting'){
  studioGraphicsRecovery={state:'waiting',attempts:0,startedAt:Date.now(),scene:currentSceneId,simulated:false};
 }
 studioGraphicsAttempt();
}
function studioGraphicsSimulateLoss(){
 if(!studioWebGL||!studioWebGLEnabled||studioGraphicsSimulation)return;
 studioGraphicsSimulation={renderer:studioWebGL,restore:studioWebGL.simulateLoss(),timer:null};
 studioGraphicsRecoveryEvent('simulating',{message:'Testing WebGL context recovery.'});
}
function studioGraphicsReport(){
 let device=null;
 try{device=studioWebGL?.diagnostics()??null}catch(error){}
 const renderer=canvas.classList.contains('studioWebGLActive')?'WebGL':'Standard';
 return {build:document.getElementById('battlemapBuild')?.textContent,renderer,webglEnabled:studioWebGLEnabled,device,
  activeContextId:renderer==='WebGL'?studioWebGL?.contextId??null:null,quality:preferences.graphicsQuality,
  browser:navigator.userAgent,pixelRatio:devicePixelRatio,viewport:[canvas.width,canvas.height],
  biologicalFaces:studioWebGLFrame?.terrain?.filter(f=>f.biologicalMaterial).length??null,lastFailure:studioGraphicsLastFailure,
  failures:studioGraphicsFailures,recovery:{...studioGraphicsRecovery,maxAttempts:studioGraphicsMaxAttempts},
  canRetry:studioGraphicsCanRetry(),canSimulate:renderer==='WebGL'&&!studioGraphicsSimulation&&!!device?.simulationAvailable};
}
function openStudioGraphicsDiagnostics(){
 const dialog=document.createElement('dialog');dialog.style.cssText='max-width:min(90vw,640px);max-height:85vh;overflow:auto;background:#20242c;color:white;padding:20px;border:1px solid #999;z-index:99999';
 const heading=document.createElement('h2');heading.textContent='Graphics diagnostics';dialog.append(heading);
 dialog.setAttribute('aria-label','Graphics diagnostics');
 const pre=document.createElement('pre');pre.style.cssText='white-space:pre-wrap;overflow-wrap:anywhere;user-select:text';dialog.append(pre);
 const status=document.createElement('p');status.setAttribute('role','status');dialog.append(status);
 const refresh=()=>{
  const report=studioGraphicsReport();
  pre.textContent=JSON.stringify(report,null,2);
  simulate.disabled=!report.canSimulate;
  retry.disabled=!report.canRetry;
 };
 const button=(label,fn)=>{const b=document.createElement('button');b.type='button';b.textContent=label;b.style.margin='4px';b.onclick=fn;dialog.append(b);return b};
 const run=action=>{
  status.textContent='';
  try{action()}catch(error){status.textContent=error.message}
  refresh();
 };
 button('Refresh report',refresh);button('Copy report',async()=>{refresh();try{await navigator.clipboard.writeText(pre.textContent);status.textContent='Graphics report copied.'}catch(error){status.textContent='Copy unavailable. Select the report text manually.'}});
 const simulate=button('Test WebGL context loss',()=>run(studioGraphicsSimulateLoss));
 const retry=button('Retry WebGL',()=>run(studioGraphicsRetry));
 const onRecovery=event=>{
  if(event.detail?.message)status.textContent=event.detail.message;
  refresh();
 };
 button('Close',()=>dialog.close());
 window.addEventListener('studio:graphics-recovery',onRecovery);
 dialog.addEventListener('close',()=>{
  window.removeEventListener('studio:graphics-recovery',onRecovery);
  dialog.remove();
 },{once:true});
 document.body.append(dialog);dialog.showModal();refresh();
}

let studioWebGLBoundedCapture=false;
function studioWebGLCoverageContains(coverage,view){
 if(!coverage)return true;
 return coverage.topDown===view.topDown&&coverage.angle===view.angle&&coverage.tilt===view.tilt&&coverage.zoom===view.zoom&&
  coverage.width===view.width&&coverage.height===view.height&&
  Math.abs(coverage.panX-view.panX)<=coverage.margin&&Math.abs(coverage.panY-view.panY)<=coverage.margin;
}
function studioWebGLCaptureMargin(){
 // A bounded frame should cover at least one bitmap pan before it needs to be recentered.
 return studioWebGLBoundedCapture==='post move'?Math.ceil(Math.min(W,H)*.2):Math.ceil(Math.max(W,H)*.25);
}
function studioWebGLView(){
 return {angle,tilt,zoom,panX,panY,topDown,width:canvas.clientWidth,height:canvas.clientHeight};
}
const studioWebGLCameraAction=/^(Camera (pan|rotation|zoom|settled|focus|elevation focus)|Compass rotation|Test: (Orbit|Pan|Zoom)( .*)?)$/;
const studioWebGLColors=new Map();
let studioWebGLColorContext;
function prepareStudioWebGL(layer){
 if(!studioWebGL){
  const renderer=createStudioWebGL(()=>studioGraphicsContextLost(renderer),()=>studioGraphicsContextRestored(renderer),layer);
  studioWebGL=renderer;
 }
 if(!studioWebGL.layer.isConnected)canvas.before(studioWebGL.layer);
}
function discardStudioWebGL(){
 clearTimeout(studioGraphicsSimulation?.timer);
 studioGraphicsSimulation=null;
 studioWebGL?.destroy();
 studioWebGL=null;
 studioWebGLFrame=null;
 studioWebGLHadMiniatures=false;
 canvas.classList.remove('studioWebGLActive');
}
function studioWebGLProbe(){
 if(studioWebGL&&!studioWebGL.layer.hidden&&!studioWebGL.isLost()){
  studioWebGL.armWallProbe();
  return;
 }
 const {build,renderer,webglEnabled,lastFailure,recovery,canRetry}=studioGraphicsReport();
 const reason=studioWebGLUnavailableReason()||
  (recovery.state==='waiting'||recovery.state==='attempting'?'WebGL recovery is in progress.':null)||
  (!webglEnabled&&lastFailure&&recovery.state==='failed'?lastFailure.reason:null)||
  (!webglEnabled?'The Standard renderer is selected.':'WebGL has no visible frame yet.');
 const report={capture:'renderer unavailable',build,renderer,playing,webglEnabled,
  canSwitchRenderer:roomProfile?.gm!==false,reason,canRetry,lastFailure,
  recovery:{state:recovery.state,outcome:recovery.outcome??null}};
 console.info('Battlemap WebGL Wall Probe',JSON.stringify(report));
 return report;
}
window.studioWebGLProbe=studioWebGLProbe;
function studioGraphicsContextLost(renderer){
 if(studioWebGL!==renderer||!studioWebGLEnabled)return;
 studioGraphicsStopTimer();
 const simulated=studioGraphicsSimulation?.renderer===renderer;
 studioGraphicsFailures++;
 studioGraphicsLastFailure={time:new Date().toISOString(),reason:'WebGL context lost',simulated,contextId:renderer.contextId};
 studioGraphicsRecovery={state:'waiting',attempts:0,startedAt:Date.now(),scene:currentSceneId,simulated,lostContextId:renderer.contextId};
 studioWebGLEnabled=false;
 studioWebGLFrame=null;
 renderer.hide();
 canvas.classList.remove('studioWebGLActive');
 studioGraphicsRecoveryEvent('waiting',{outcome:'context-lost',message:'WebGL context lost. Using Standard while recovery runs.'});
 if(simulated){
  const simulation=studioGraphicsSimulation;
  simulation.timer=setTimeout(()=>{
   if(studioGraphicsSimulation===simulation)simulation.restore();
  },250);
 }
 studioGraphicsTimer=setTimeout(studioGraphicsAttempt,1000);
 draw('WebGL fallback');
}
function studioGraphicsContextRestored(renderer){
 if(studioWebGL!==renderer||studioGraphicsRecovery.state!=='waiting')return;
 studioGraphicsRecovery.restoredAt=Date.now();
 studioGraphicsAttempt(renderer.layer);
}
function studioGraphicsAttempt(restoredLayer){
 studioGraphicsStopTimer();
 const recovery=studioGraphicsRecovery;
 const reason=studioWebGLUnavailableReason();
 if(reason){
  discardStudioWebGL();
  // An eligible scene can initialize on its next normal draw.
  studioWebGLEnabled=true;
  studioGraphicsRecoveryEvent('deferred',{outcome:'ineligible',durationMs:Date.now()-recovery.startedAt,message:reason});
  return;
 }
 try{
  discardStudioWebGL();
  studioGraphicsRecoveryEvent('attempting',{attempts:recovery.attempts+1,outcome:null,nextRetryAt:null,message:'Rebuilding WebGL graphics.'});
  prepareStudioWebGL(restoredLayer);
  studioWebGLEnabled=true;
  draw('WebGL recovery');
  if(studioWebGL.isLost()||!canvas.classList.contains('studioWebGLActive'))throw Error('WebGL did not finish drawing.');
  studioGraphicsRecoveryEvent('recovered',{outcome:'success',contextId:studioWebGL.contextId,
   durationMs:Date.now()-recovery.startedAt,message:'WebGL graphics restored.'});
 }catch(error){
  studioWebGLEnabled=false;
  discardStudioWebGL();
  draw('WebGL fallback');
  const attempts=studioGraphicsRecovery.attempts;
  if(attempts<studioGraphicsMaxAttempts){
   const delay=500*2**(attempts-1);
   studioGraphicsRecoveryEvent('waiting',{outcome:error.message,nextRetryAt:Date.now()+delay,message:'WebGL retry failed. Using Standard while recovery continues.'});
   studioGraphicsTimer=setTimeout(studioGraphicsAttempt,delay);
  }else{
   studioGraphicsRecoveryEvent('failed',{outcome:error.message,nextRetryAt:null,
    durationMs:Date.now()-recovery.startedAt,message:'WebGL could not recover. Using Standard.'});
  }
 }
}
function toggleStudioWebGL(){
 if(roomProfile?.gm===false)return;
 if(studioGraphicsRecovery.state==='waiting'){
  studioGraphicsStopTimer();
  discardStudioWebGL();
  studioGraphicsRecoveryEvent('cancelled',{outcome:'standard-selected',message:'Standard renderer selected.'});
  draw('WebGL toggle');
  return;
 }
 const unavailable=studioWebGLUnavailableReason();
 if(!playing||unavailable){
  // Build and non-WebGL views can choose which renderer to use when the DM
  // enters an eligible 3D Play view. Do not start a renderer in these modes.
  studioWebGLEnabled=!studioWebGLEnabled;
  studioWebGLFrame=null;
  draw('WebGL target');
  return;
 }
 if(!studioWebGLEnabled){
  studioGraphicsRetry();
  return;
 }
 studioWebGLEnabled=false;
 studioWebGLFrame=null;
 draw('WebGL toggle');
}
function disableStudioWebGL(text,error){
 studioGraphicsLastFailure={time:new Date().toISOString(),reason:String(text),simulated:false,contextId:studioWebGL?.contextId??null};
 if(error)studioGraphicsLastFailure.detail=error.message||String(error);
 studioGraphicsFailures++;
 studioWebGLEnabled=false;
 studioGraphicsStopTimer();
 discardStudioWebGL();
 studioGraphicsRecoveryEvent('failed',{message:String(text),outcome:'render-failure'});
}
function studioWebGLUnavailableReason(){
 if(!playing)return 'WebGL is available in Play.';
 if(floorEdit||floorSceneEditing||windowPreview)return 'Finish the current edit to switch renderers.';
 const appearance=areas.find(area=>area.shape==='appearance')?.appearance;
 if(appearance?.mapComposerPieces?.length)
  return 'This scene uses the standard renderer because it contains Map Composer pieces.';
 const image=webGLFloorImage(appearance);
 if(image?.complete&&!image.naturalWidth)
  return 'The floor image could not be loaded for WebGL. Try re-uploading the artwork or hiding the floor image for the comparison.';
 return '';
}
function studioWebGLKey(){
 // A camera-only draw can reuse only the last authoritative scene inputs.
 return [currentSceneId,roomProfile,roomRevision,pieces,areas,tokens,gmVisionObserver(),topDown,
  gmIgnoreLighting,playerFogOverview(),preferences.fogMemory,showThroughTerrain,playerShowAllies,focusCutaway,cutawayHeight,preferences.graphicsQuality,enhancedMiniatureFinishesEnabled(),localGridOverride,portcullisViewKey()];
}
function studioWebGLColor(value){
 if(studioWebGLColors.has(value))return studioWebGLColors.get(value);
 studioWebGLColorContext??=document.createElement('canvas').getContext('2d',{willReadFrequently:true});
 const color=studioWebGLColorContext;
 color.clearRect(0,0,1,1);
 color.fillStyle='#746853';
 color.fillStyle=value||'#746853';
 color.fillRect(0,0,1,1);
 const rgba=Array.from(color.getImageData(0,0,1,1).data,n=>n/255);
 if(studioWebGLColors.size<4096)studioWebGLColors.set(value,rgba);
 return rgba;
}
function studioWebGLProjector(){
 const origin=point(0,0,0);
 const axes=[[1,0,0],[0,1,0],[0,0,1]].map(input=>point(...input).map((value,i)=>value-origin[i]));
 return {origin,axes,project:([x,y,z])=>[
  origin[0]+x*axes[0][0]+y*axes[1][0]+z*axes[2][0],
  origin[1]+x*axes[0][1]+y*axes[1][1]+z*axes[2][1],
  origin[2]+x*axes[0][2]+y*axes[1][2]+z*axes[2][2]
 ]};
}
function studioWebGLBackgroundColor(appearance){
 if(mapFogEnabled()&&!playerFogOverview())return '#23272a';
 return /^#[\da-f]{6}$/i.test(appearance?.outsideColor||'')?appearance.outsideColor:'#c4b99f';
}
function studioWebGLDrawTerrain(appearance,{origin,axes},miniatures,standees){
 const matrix=[];
 for(const [x,y,d] of axes)matrix.push(2*x/W,-2*y/H,-d/512,0);
 matrix.push(2*origin[0]/W-1,1-2*origin[1]/H,-origin[2]/512,1);
 const g0=worldToGrid(0,0),gx=worldToGrid(1,0),gy=worldToGrid(0,1);
 const heldGridMapping=new Float32Array([gx[0]-g0[0],gx[1]-g0[1],0,gy[0]-g0[0],gy[1]-g0[1],0,g0[0],g0[1],1]);
 studioWebGL.draw({heldGrid:localGridOverride,heldGridMapping,matrix:new Float32Array(matrix),width:canvas.width,height:canvas.height,
  background:studioWebGLColor(studioWebGLBackgroundColor(appearance)).slice(0,3),
  gridColor:studioWebGLColor(gridColor()).slice(0,3),miniatures,standees});
 canvas.classList.add('studioWebGLActive');
}
let studioWebGLFloorSource=null;
function webGLFloorImage(appearance){
 const src=appearance?.floorImageVariants?.[appearance.floorImageVariant]||appearance?.groundImage||appearance?.floorImageVariants?.light||'';
 if(appearance?.ground!=='image')return null;
 if(!src||areas.find(a=>a.shape==='appearance')?.floorImageHidden)return null;
 if(studioWebGLFloorSource?.src!==src){
  const image=new Image();
  image.crossOrigin='anonymous';
  image.onload=()=>{if(studioWebGLFloorSource?.image===image&&studioWebGLEnabled)draw('WebGL floor image ready')};
  image.onerror=()=>{if(studioWebGLFloorSource?.image===image&&studioWebGLEnabled)draw('WebGL floor image unavailable')};
  studioWebGLFloorSource={src,image};
  image.src=src;
 }
 return studioWebGLFloorSource.image;
}
function studioWebGLFloorMapping([origin,right,,bottom]){
 const ux=right[0]-origin[0],uy=right[1]-origin[1];
 const vx=bottom[0]-origin[0],vy=bottom[1]-origin[1];
 const determinant=ux*vy-uy*vx;
 if(Math.abs(determinant)<1e-9)return null;
 const uv=(x,y)=>{
  const dx=x-origin[0],dy=y-origin[1];
  return [(dx*vy-dy*vx)/determinant,(ux*dy-uy*dx)/determinant];
 };
 const p=uv(0,0),q=uv(1,0),r=uv(0,1);
 return new Float32Array([q[0]-p[0],q[1]-p[1],0,r[0]-p[0],r[1]-p[1],0,...p,1]);
}
const studioWebGLPatternTiles=new Map();
const studioWebGLPatternLayer=({kind,seed})=>Object.hasOwn(biologicalPatterns,kind)?biologicalPatternCanvas(kind,seed):scenePattern(kind,seed);
function studioWebGLPatternTile(...patterns){
 const layers=patterns.flatMap(patternLayers).filter(({kind})=>kind&&kind!=='plain');
 if(!layers.length)return null;
 if(layers.length===1&&!Object.hasOwn(biologicalPatterns,layers[0].kind))return studioWebGLPatternLayer(layers[0]);
 const key=JSON.stringify(layers);
 if(studioWebGLPatternTiles.has(key))return studioWebGLPatternTiles.get(key);
 const tile=document.createElement('canvas');
 tile.width=tile.height=128;
 const brush=tile.getContext('2d');
 const rendered=layers.map(studioWebGLPatternLayer);
 const composite=()=>{brush.clearRect(0,0,128,128);for(const layer of rendered)brush.drawImage(layer,0,0);};
 composite();
 if(studioWebGLPatternTiles.size>=128)studioWebGLPatternTiles.delete(studioWebGLPatternTiles.keys().next().value);
 studioWebGLPatternTiles.set(key,tile);
 return tile;
}
// Render the authoritative Standard door decorations onto a reusable atlas tile.
// No additional world geometry is needed, so door collision, fog and LOS remain unchanged.
const studioWebGLDoorTiles=new Map();
function studioWebGLDoorUV(world){
 if(!Array.isArray(world)||world.length!==4)return null;
 const [origin,right,,upper]=world;
 const horizontal=right.map((v,i)=>v-origin[i]),vertical=upper.map((v,i)=>v-origin[i]);
 const dot=(a,b)=>a.reduce((sum,value,i)=>sum+value*b[i],0);
 const hh=dot(horizontal,horizontal),hv=dot(horizontal,vertical),vv=dot(vertical,vertical);
 const determinant=hh*vv-hv*hv;
 if(determinant<1e-10)return null;
 return point=>{
  const delta=point.map((v,i)=>v-origin[i]),dh=dot(delta,horizontal),dv=dot(delta,vertical);
  // Keep the edge texels in the same tile (the terrain atlas repeats other patterns).
  const bound=v=>Math.max(.002,Math.min(.998,v));
  return [bound((dh*vv-dv*hv)/determinant),bound((dv*hh-dh*hv)/determinant)];
 };
}
function studioWebGLDoorTile(face){
 if(!face.doorFace||face.windowPane||face.doorDetailReverse===undefined||!face.p?.details)return null;
 const key=JSON.stringify([face.p.details,!!face.pathOpening,!!face.doorDetailReverse]);
 if(studioWebGLDoorTiles.has(key))return studioWebGLDoorTiles.get(key);
 const tile=document.createElement('canvas');
 tile.width=tile.height=128;
 const brush=tile.getContext('2d');
 brush.save();
 brush.scale(128,128);
 brush.lineWidth=1.3/128;
 // Both paths use paintDoorDetails(), including its hinge marks, panel layouts,
 // metalwork, optional glazing and the reverse-side orientation.
 const previousContext=ctx;
 try{
  ctx=brush;
  paintDoorDetails({...face,projected:[[0,0],[1,0],[1,1],[0,1]]});
 }finally{
  ctx=previousContext;
  brush.restore();
 }
 if(studioWebGLDoorTiles.size>=96)studioWebGLDoorTiles.delete(studioWebGLDoorTiles.keys().next().value);
 studioWebGLDoorTiles.set(key,tile);
 return tile;
}

function studioWebGLBaseColor(face,theme){
 const {p}=face;
 if(!p)return theme?.ground||face.fill||'#e2d4b5';
 const paint=p.opaquePaint?.[face.edge??4]||p.wash?.[face.edge??4];
 if(paint)return paint;
 if(face.naturalTerrain&&face.z===null)return face.fill;
 if(face.ropeBridge&&p.biological)return face.ropeNonOpaque?'#732437':'#a95767';
 if(face.doorFace||face.fixtureFace||face.pathWall||face.sceneryArt)return face.fill;
 if(face.flatColumn)return theme?.column||face.fill;
 if(face.special){
  const themedColumn=theme&&p.type==='column'&&!face.preview&&!face.biomeShape;
  // Preserve per-facet shading on column sides so they read as three-dimensional.
  return themedColumn&&!face.columnTrim&&face.z!==null?theme.column:face.fill;
 }
 const themed=theme&&!face.preview&&!['stream','waterfall','fountain'].includes(p.type);
 const groundTop=face.z!==null&&p.groundSurface&&!face.preview;
 if(groundTop)return theme?.ground||'#e2d4b5';
 if(themed){
  const siding=theme.sidePattern==='barn'&&face.z===null&&barnWall(p);
  return face.z===null?(siding?theme.wall:theme.side):theme.top;
 }
 return face.fill;
}
function studioWebGLMaterial(face,appearance,style,theme,floorRooms){
 if(face.rememberedFog||face.flatColumn)return null;
 // Door decoration is a thin transparent texture on the existing leaf faces;
 // keep it available even in the low-detail WebGL quality preset.
 const doorUV=face.doorFace&&!face.windowPane?studioWebGLDoorUV(face.world):null;
 if(doorUV){
  const image=studioWebGLDoorTile(face);
  if(image)return {image,uv:doorUV};
 }
 // Authored wall finishes are part of the scene, not optional terrain detail.
 if(preferences.graphicsQuality===3&&!face.pathWall)return null;
 const {world,p,capPattern,sidePattern}=face,edge=face.edge??4;
 const flat=world.every(point=>Math.abs(point[2]-world[0][2])<1e-6);
 const groundTop=!p||face.z!==null&&p.groundSurface;
 const siding=theme?.sidePattern==='barn'&&p&&barnWall(p);
 const basePattern=groundTop?(appearance?.ground==='image'?null:appearance?.ground||theme?.groundPattern):
  flat?theme?.topPattern:theme?.sidePattern==='barn'&&!siding?'dirt':theme?.sidePattern;
 let image,period=2,patternPeriodY,patternOpacity;
 const biologicalMaterial=face.biologicalMaterial??(face.ropeBridge&&p?.biological?'muscle':null);
 if(biologicalMaterial){
  const tile=getArt('./art/biological/'+biologicalMaterial+'.webp?build=1.618',true);
  image=studioWebGLPatternTile(p?.patterns?.[edge])??(tile.naturalWidth?tile:null);
  if(!tile.complete&&!tile.onload)tile.onload=()=>{studioWebGLFrame=null;draw('Biological texture loaded');};
 }else if(face.sceneryArt){
  const art=getArt(face.sceneryArt);
  if(art.naturalWidth)image=art;
 }else if(face.pathWall?.customPattern){
  const custom=face.pathWall.customPattern;
  if(validWallPatternUrl(custom.url)){
   const loaded=getArt(custom.url);
   if(loaded.naturalWidth){
    image=loaded;
    const sx=Number.isFinite(face.pathWall.patternScaleX)?face.pathWall.patternScaleX:1;
    const sy=Number.isFinite(face.pathWall.patternScaleY)?face.pathWall.patternScaleY:1;
    period=Math.max(.125,Math.min(16,sx));
    patternPeriodY=Math.max(.125,Math.min(16,sy))*loaded.naturalHeight/loaded.naturalWidth;
    patternOpacity=Number.isFinite(face.pathWall.patternOpacity)?face.pathWall.patternOpacity:1;
   }else if(!studioWebGLWallPatternLoads.has(loaded)){
    studioWebGLWallPatternLoads.add(loaded);
    if(loaded.complete)console.warn('[Battlemap WebGL] Wall pattern unavailable',custom.url);
    else loaded.addEventListener('error',()=>console.warn('[Battlemap WebGL] Wall pattern failed to load',custom.url),{once:true});
    loaded.addEventListener('load',()=>redrawStudioWallPattern('Wall pattern loaded'),{once:true});
   }
  }
 }else if(face.pathWall){
  const pattern=face.pathWall.texture==='mesa'?[{kind:'mesa',seed:1000+(face.pathWall.mesaStrata??58)}]:face.pathWall.texture;
  image=studioWebGLPatternTile(pattern);
  if(face.pathWall.texture==='interwovenRoots')period=8;
 }else if(face.special&&!face.doorFace&&!face.fixtureFace){
  const themedColumn=theme&&p?.type==='column'&&!face.preview&&!face.biomeShape;
  const textureId=p?.surfaceTextures?.[edge];
  const src=style?.texturePack?.[textureId];
  const imported=typeof src==='string'?getArt(src):null;
  if(imported?.naturalWidth){
   image=imported;
   const repeat=Number(style.textureRepeat);
   if(repeat>=.5&&repeat<=12)period=repeat;
  }else if(themedColumn&&face.z===null&&theme.columnPattern)image=studioWebGLPatternTile(theme.columnPattern);
 }else if(!face.doorFace&&!face.fixtureFace&&!p?.opaquePaint?.[edge]){
  const textureId=p?.surfaceTextures?.[edge]??(groundTop&&appearance?.ground!=='image'?style?.groundTexture:null);
  const src=style?.texturePack?.[textureId];
  const imported=typeof src==='string'?getArt(src):null;
  const floor=flat&&floorRooms.findLast(room=>{
   const [x,y,z]=room.origin;
   return Math.abs(z-world[0][2])<1e-6&&world.every(([u,v])=>room.wallOutline?
    wallContainsPoint(room.wallOutline,u,v):u>=x&&u<=x+room.size&&v>=y&&v<=y+room.depth);
  });
  if(floor&&(!p||groundTop||['volume','terrace','stone'].includes(p.type)))image=roomFloorTile(floor.floorFinish);
  else if(imported?.naturalWidth){
   image=imported;
   const repeat=Number(style.textureRepeat);
   if(repeat>=.5&&repeat<=12)period=repeat;
  }else if(face.naturalTerrain&&face.z===null){
   const [start,end,,upper]=world;
   const dx=end[0]-start[0],dy=end[1]-start[1],lengthSquared=dx*dx+dy*dy;
   const height=(upper?.[2]??start[2])-start[2];
   const image=texture(face.fill,'natural-'+face.naturalTerrain.material,false,face.naturalTerrain);
   return {image,uv:([x,y,z])=>[
    lengthSquared?((x-start[0])*dx+(y-start[1])*dy)/lengthSquared:0,
    height?(z-start[2])/height:0
   ]};
  }else{
   const themed=p?.plainFaces?.[edge]?null:basePattern;
   const pattern=theme?.formation==='boulder'&&p&&themed?[{kind:themed,seed:terrainThemeSeed(p)}]:themed;
   image=studioWebGLPatternTile(pattern,!p&&style?.groundStamps?.[groundStampKey(face)],p?.patterns?.[edge]);
   if(!image&&p&&!theme&&!p.plainFaces?.[edge]&&!face.special&&preferences.graphicsQuality!==0)
    image=texture(face.fill,face.material||p.type,flat);
  }
 }
 if(!image)return null;
 const basis=capPattern??sidePattern;
 const [ax,ay]=basis?.along??[1,0],[ox,oy]=basis?.origin??[0,0];
 const phase=basis?basis.distance%period:0;
 const useY=!flat&&Math.abs(world[1][1]-world[0][1])>Math.abs(world[1][0]-world[0][0]);
 const groundStamp=!p&&style?.groundStamps?.[groundStampKey(face)];
 const mapGround=groundTop&&!p&&!groundStamp&&!style?.groundTexture&&appearance?.ground!=='image';
 const groundPeriodX=mapGround?gridLimit(0)/8:period;
 const groundPeriodY=mapGround?gridLimit(1)/8:period;
 const uvPeriodY=patternPeriodY??period;
 return {image,tintLuminance:!!biologicalMaterial,opacity:patternOpacity,uv:([x,y,z])=>basis?
  [((x-ox)*ax+(y-oy)*ay+phase)/period,(sidePattern?-z:-(x-ox)*ay+(y-oy)*ax)/uvPeriodY]:
  [(useY?y/groundPeriodY:x/groundPeriodX),(flat?y/groundPeriodY:-z)/period]};
}
function studioWebGLMapsFloorImage(face){
 if(face.perimeterOnly||overviewMasksFloor(face)||!face.world?.length)return false;
 if(!face.p)return !face.rememberedFog;
 return (face.p.groundSurface||face.p.terrainNatural&&(face.volumeTop||face.edge===4))&&face.z!==null&&
  face.world.every(vertex=>Math.abs(vertex[2]-face.world[0][2])<1e-7);
}
function uploadStudioWebGLFrame(blockers,showLighting,appearance,action){
 const key=studioWebGLKey();
 const prior=studioWebGLFrame;
 const blend=!!prior&&prior.key[0]===key[0]&&action?.startsWith?.('Confirmed move')&&
  !matchMedia('(prefers-reduced-motion: reduce)').matches;
 const terrain=biologicalWebGLFaces(faces.filter(face=>!face.standee&&!face.shadow&&!face.preview&&
  !face.perimeterOnly&&(face.world?.length>=3||face.canopy!==undefined)));
 const visibleTokens=new Set(faces.filter(face=>face.standee&&!face.preview).map(face=>face.p));
 const theme=biologicalTheme(appearance?.terrainTheme)??terrainThemes[appearance?.terrainTheme];
 const art=webGLFloorImage(appearance);
 const style=areas.find(a=>a.shape==='appearance');
 const floorRooms=[...areas.filter(a=>a.shape==='room'&&a.floorFinish),...wallRooms().filter(a=>a.floorFinish)];
 const floor=art?.naturalWidth?prepareFloorImage(art,appearance.floorImage??{}):null;
 const mapping=floor&&studioWebGLFloorMapping(floor.corners);
 studioWebGL.setFloor(mapping?{layer:floor.layer,mapping,opacity:style.floorImageOpacity??1,
  base:studioWebGLColor(theme?.ground||'#e2d4b5').slice(0,3)}:null);
 const surfaces=[];
 const overviewFog=playerFogOverview();
 for(const [terrainIndex,face] of terrain.entries()){
  const f=face;
  f.terrainIndex=terrainIndex;
  const ghostTerrain=f.fogOverview==='alley';
  const base=f.fogOverview==='interior'?fogOverviewInterior:studioWebGLBaseColor(f,theme)||f.leafColor||f.fill;
  const color=studioWebGLColor(base);
  const tint=f.rememberedFog?'#222936b0':!f.fogOverview&&showLighting&&f.world&&(!overviewFog||f.overviewLit)
   ?roomLighting(surfaceLightPoint(fogFaceCenter(f.world),f.surfaceLightOffset),blockers,true):null;
  const shaded=tint?blendStudioWebGLColor(color,studioWebGLColor(tint)):color.slice(0,3);
  const textureLight=tint?blendStudioWebGLColor([1,1,1],studioWebGLColor(tint)):[1,1,1];
  const grid=!overviewMasksFloor(f)&&gridVisible()&&(!f.p||f.volumeTop&&!f.p.terrainYaw||heldGridSurface(f))?gridOpacity():0;
  if(f.world){
   const material=f.fogOverview?null:studioWebGLMaterial(f,appearance,style,theme,floorRooms);
   surfaces.push({world:f.world,color:shaded,textureLight,grid,material,face:f,
    floorSurface:studioWebGLMapsFloorImage(f),ghostTerrain,key:JSON.stringify([!!f.rememberedFog,f.fogOverview,f.world])});
  }else{
   // Match the Standard renderer's camera-facing foliage patch. Crossed
   // world-space diamonds become long spikes when viewed from above or below.
   const [x,y,z]=f.lightSample;
   const width=Math.max(1,f.projected[1][0]-f.projected[0][0])/S;
   const height=Math.max(1,f.projected[3][1]-f.projected[0][1])/S;
   const right=[C,-D,0],up=[D*Math.sin(tilt),C*Math.sin(tilt),-Math.cos(tilt)];
   const corner=(sx,sy)=>[x+right[0]*sx+up[0]*sy,y+right[1]*sx+up[1]*sy,z+right[2]*sx+up[2]*sy];
   const world=[corner(-width/2,height/2),corner(width/2,height/2),corner(width/2,-height/2),corner(-width/2,-height/2)];
   const material=preferences.graphicsQuality!==3?{image:foliageTexture(f.canopy,f.leafColor),cutout:true,
    uv:([u,v,w])=>{const dx=u-x,dy=v-y,dz=w-z;return [.5+(dx*right[0]+dy*right[1]+dz*right[2])/width,
     .5-(dx*up[0]+dy*up[1]+dz*up[2])/height]}}:null;
   const leafTint=showLighting&&!f.fogOverview?roomLighting(f.lightSample,blockers,true):null;
   const leafBase=studioWebGLColor(f.leafColor||'#52683a').slice(0,3);
   const leafColor=leafTint?blendStudioWebGLColor(leafBase,studioWebGLColor(leafTint)):leafBase;
   const leafTextureLight=leafTint?blendStudioWebGLColor([1,1,1],studioWebGLColor(leafTint)):[1,1,1];
   surfaces.push({world,material,face:f,color:leafColor,textureLight:leafTextureLight,grid:0,ghostTerrain,key:null});
  }
 }
 // All faces used by movement, occlusion and fog have already been captured.
 // Stage only GPU presentation; collision and visibility keep the full frame.
 const focal=playerCameraCutawayToken();
 const staged=!!focal&&(!prior||prior.key[0]!==key[0]||prior.key[1]!==key[1])&&surfaces.length>=128;
 const nearby=staged?surfaces.filter(surface=>{
  if(!surface.face.p||surface.floorSurface)return true;
  const point=fogFaceCenter(surface.world);
  return Math.hypot(point[0]-focal.x,point[1]-focal.y)<=12;
 }):surfaces;
 const pendingTerrain=nearby.length<surfaces.length;
 const uploadStarted=performanceDraw?performance.now():0;
 const upload=studioWebGL.upload(nearby,blend,key[0]);
 if(!prior||prior.key[0]!==key[0]||action==='Wall pattern loaded'){
  const walls=surfaces.filter(s=>s.face.pathWall);
  console.info('Battlemap WebGL Wall Audit',JSON.stringify({
   terrainFaces:terrain.length,wallFaces:walls.length,
   customFaces:walls.filter(s=>s.face.pathWall.customPattern).length,
   assignedFaces:walls.filter(s=>s.material?.image).length,
   fogFaces:walls.filter(s=>s.face.fogOverview||s.face.rememberedFog).length,
   patterns:[...new Set(walls.map(s=>JSON.stringify({texture:s.face.pathWall.texture,custom:s.face.pathWall.customPattern?.url,opacity:s.face.pathWall.patternOpacity,assigned:!!s.material?.image,imageWidth:s.material?.image?.naturalWidth??s.material?.image?.width})))].map(s=>JSON.parse(s)),
   totalTexturedFaces:upload.texturedFaces,graphicsQuality:preferences.graphicsQuality
  }));
 }
 const coverage=studioWebGLBoundedCapture?{...studioWebGLView(),margin:studioWebGLCaptureMargin()}:null;
 if(performanceDraw){
  performanceDraw.webGLFogScope=coverage?'Viewport plus margin':'Full scene';
  if(coverage)performanceDraw.webGLCoverageMargin=coverage.margin;
  performanceDraw.webGLPositionsReused=upload.positionsReused;
  performanceDraw.webGLPositionUploadVertices=upload.positionUploadVertices;
  performanceDraw.webGLResidentVertices=upload.residentVertices;
  performanceDraw.webGLReusedVertices=upload.reusedVertices;
  performanceDraw.webGLVisibleVertices=upload.visibleVertices;
  performanceDraw.webGLResidentReset=upload.residentReset;
  performanceDraw.webGLTerrainUploadMs=roundedMs(performance.now()-uploadStarted);
  performanceDraw.webGLStyleUploadBytes=upload.styleUploadBytes;
  performanceDraw.webGLVisibilityIndexBytes=upload.visibilityIndexBytes;
  performanceDraw.webGLTessellationHits=upload.tessellationHits;
  performanceDraw.webGLTexturedFaces=upload.texturedFaces;
  performanceDraw.webGLMissingTextureFaces=surfaces.filter(surface=>surface.material).length-upload.texturedFaces;
 }
 const frame=studioWebGLFrame={key,coverage,pendingTerrain,terrain:terrain.filter(f=>f.world),movement:movementSurfaces.slice(),
  visibleTokens,blockers,appearance,showLighting,texturedFaces:upload.texturedFaces,
  outlines:faces.filter(face=>(face.perimeterOnly||face.columnEdge)&&face.world?.length>=3)};
 if(pendingTerrain)requestAnimationFrame(()=>requestAnimationFrame(()=>{
  if(studioWebGLFrame!==frame||!studioWebGLEnabled)return;
  try{
   const complete=studioWebGL.upload(surfaces,false,key[0]);
   frame.pendingTerrain=false;
   frame.texturedFaces=complete.texturedFaces;
   drawStudioWebGLFrame(frame,canvas.width/W,carry?.piece?.type==='standee'&&!carry.light&&!carry.arcaneEye?ghost:null);
  }catch(error){
   console.error('Battlemap terrain upload failed:',error);
   disableStudioWebGL('Terrain upload failed. Restored the standard view.',error);
   draw('WebGL fallback');
  }
 }));
}
function studioWebGLCutaway(frame){
 const token=playerCameraCutawayToken();
 const focus=focusCutaway&&tokens.includes(focusCutaway.token)?focusCutaway:null;
 const view=[token,token?.x,token?.y,token?.z,token?.size,angle,tilt,S,focus];
 if(frame.cutawayView?.every((value,i)=>Object.is(value,view[i])))return frame.cutawayModes;
 const cutaway=buildPlayerCameraCutaway(token);
 const modes=new Map();
 for(const {p,wallId,terrainIndex,z,doorFace} of frame.terrain){
  let mode=cutaway?.terrain.get(p)||focus?.terrain.get(p);
  if(wallId&&cutaway?.cutawayWallIds.has(wallId))mode='fade';
  else if(mode==='fade'&&z!==null&&openingWall(p))mode=null;
  if(doorFace&&focus?.openings.has(p))mode='hide';
  if(mode)modes.set(terrainIndex,mode);
 }
 frame.cutawayView=view;
 return frame.cutawayModes=modes;
}
function blendStudioWebGLColor(base,tint){
 return base.slice(0,3).map((value,index)=>value*(1-tint[3])+tint[index]*tint[3]);
}
function studioWebGLStandeeOverlay(visibleTokens,focal,preview,carried){
 const matches=(token,other)=>token===other||!!other?.roomId&&token.roomId===other.roomId;
 const allowed=[...visibleTokens].filter(token=>!invisibleEnemyForPlayer(token)&&!matches(token,preview)&&
  !(preview&&!preview.roomId&&token===carried)&&!matches(token,focal));
 // Terrain capture may omit the focal actor during a carry or at the edge
 // of the viewport. Draw the current owned actor independently of that cache.
 if(focal&&!matches(focal,preview)&&!(preview&&!preview.roomId&&focal===carried))allowed.push(focal);
 return {allowed,focalOverlay:focal&&(matches(focal,preview)||preview&&!preview.roomId&&focal===carried?preview:focal)};
}
let studioWebGLStandeeSurface=null;
function captureStudioWebGLStandee(face,ratio,index,paint){
 const [x0,y0,x1,y1]=projectedBounds(face.projected);
 // Include the base, facing arrow, and selection outline around the art.
 const margin=standeeGridPixelSize()*face.p.size*.8+12;
 const left=Math.max(0,Math.floor((x0-margin)*ratio)),top=Math.max(0,Math.floor((y0-8)*ratio));
 const right=Math.min(canvas.width,Math.ceil((x1+margin)*ratio)),bottom=Math.min(canvas.height,Math.ceil((y1+margin)*ratio));
 if(right<=left||bottom<=top)return null;
 const surface=studioWebGLStandeeSurface??=document.createElement('canvas');
 if(surface.width!==right-left||surface.height!==bottom-top){
  surface.width=right-left;surface.height=bottom-top;
 }
 const brush=surface.getContext('2d'),previous=ctx;
 brush.setTransform(1,0,0,1,0,0);
 brush.clearRect(0,0,surface.width,surface.height);
 brush.setTransform(ratio,0,0,ratio,-left,-top);
 ctx=brush;
 try{paint(face)}finally{ctx=previous}
 const texture=studioWebGL.standeePass.upload(surface,index);
 // Non-CORS artwork still works on the Canvas2D overlay.
 if(!texture){surface.width=0;return null}
 return {texture,left,top,right,bottom,depth:face.depth};
}
function drawStudioWebGLFrame(frame,ratio,destination=null,retainTerrain=false){
 const {terrain,movement,visibleTokens,blockers,appearance}=frame;
 let phaseStarted=performanceDraw?performance.now():0;
 const recordPhase=name=>{
  if(!performanceDraw)return;
  const now=performance.now();
  performanceDraw[name]=roundedMs(now-phaseStarted);
  phaseStarted=now;
 };
 const projector=studioWebGLProjector();
 const cutaway=retainTerrain?frame.cutawayModes??new Map():studioWebGLCutaway(frame);
 if(!retainTerrain){
  studioWebGL.setCutaway(cutaway);
 }
 if(performanceDraw){
  performanceDraw.webGLCutawayFaces=cutaway.size;
  performanceDraw.webGLTexturedFaces=frame.texturedFaces;
 }
 recordPhase('webGLCutawayMs');
 ctx.setTransform(ratio,0,0,ratio,0,0);
 ctx.clearRect(0,0,W,H);
 const reproject=f=>{
  const projected=f.world.map(projector.project);
  return {...f,projected,depth:projected.reduce((sum,point)=>sum+point[2],0)/projected.length};
 };
 const surfaceFaces=terrain.filter(f=>cutaway.get(f.terrainIndex)!=='hide').map(reproject).filter(f=>visibleProjection(f.projected));
 const front=(a,b)=>Number(a.z!==0||a.standee)-Number(b.z!==0||b.standee)||a.depth-b.depth;
 movementSurfaces=movement.map(reproject).filter(f=>visibleProjection(f.projected)).sort(front);
 recordPhase('webGLProjectionMs');
 faces=[];
 const confirmed=playerStandeePreview?.scene===currentSceneId?playerStandeePreview.token:null;
 const preview=destination||confirmed;
 // Keep the standees that passed the last frame’s fog checks until the new
 // terrain and visibility list are ready to replace that frame together.
 const {allowed,focalOverlay}=studioWebGLStandeeOverlay(visibleTokens,playerCameraCutawayToken(),preview,carry?.piece);
 studioWebGLOverlayTokens=new Set(preview?[...allowed,preview]:allowed);
 try{
 const {instances,rendered,markAnchors,nativeBases}=frame.pendingTerrain?{instances:[],rendered:new Set(),markAnchors:new Map(),nativeBases:new Set()}:studioWebGLMiniatures(studioWebGLOverlayTokens,frame);
 recordPhase('webGLMiniatureSetupMs');
 for(const token of allowed)if(visiblePiece(token))drawStandee(token,false);
 if(preview&&visiblePiece(preview))drawStandee(preview,!confirmed);
 const standees=faces.sort((a,b)=>a.depth-b.depth);
 faces=surfaceFaces.concat(standees).sort(front);
 // Apply Canvas2D's point-by-point depth ordering to the WebGL overlay too.
 faces=orderOccludingFaces(faces);
 const indexByFace=new Map(faces.map((face,index)=>[face,index]));
 const hideBehindTerrain=face=>face.p!==focalOverlay&&!isMovingStandeePreview(face.p)&&!showThroughTerrain&&!playerAllyCameraVisible(face.p);
 const cover=surfaceFaces.filter(f=>f.p&&!f.windowPane&&!cutaway.has(f.terrainIndex)).map(f=>[indexByFace.get(f),f,projectedBounds(f.projected)]);
 recordPhase('webGLOcclusionOrderMs');
 for(const face of frame.outlines??[]){
  const outline=reproject(face);
  if(!visibleProjection(outline.projected))continue;
  const source=surfaceFaces.find(surface=>surface.world===face.world&&surface.p===face.p&&surface.terrainIndex===face.terrainIndex);
  const outlineOrder=source?indexByFace.get(source):-1;
  const [left,top,right,bottom]=projectedBounds(outline.projected);
  ctx.save();
  ctx.beginPath();ctx.rect(0,0,W,H);
  for(const [order,surface,box] of cover){
   if(order<=outlineOrder||box[2]<=left||box[0]>=right||box[3]<=top||box[1]>=bottom)continue;
   surface.projected.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
   ctx.closePath();
  }
  ctx.clip('evenodd');
  paintRaisedPlatformOutline(outline);
  ctx.restore();
 }
 const depthStandees=[];
 function paintStandeeFace(f){
  ctx.save();ctx.globalAlpha=f.preview?.72:1;
  if(hideBehindTerrain(f)){
   const [left,top,right,bottom]=projectedBounds(f.projected);
   for(const [order,surface,box] of cover){
    if(order<=indexByFace.get(f)||box[2]<=left||box[0]>=right||box[3]<=top||box[1]>=bottom)continue;
    ctx.beginPath();ctx.rect(0,0,W,H);
    surface.projected.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
    ctx.closePath();ctx.clip('evenodd');
   }
  }
  // Camera-only frames use the already accepted visibility list.
  if(rendered.has(f.p)&&f.standee){
   const anchor=markAnchors.get(f.p);
   if(anchor){f.artTop=anchor[1];f.miniatureMarkX=anchor[0];}
   if(f.p.conditions?.includes('invisible'))ctx.globalAlpha*=.48;
   drawFacingArrow(f);
  }
  else {f.nativeBase=nativeBases.has(f.p);paintBattlefieldStandee(f,frame.showLighting,blockers);}
  ctx.restore();
 }
 for(const f of standees){
  if(rendered.size&&studioWebGL.standeePass&&f.standee&&!rendered.has(f.p)){
   const sprite=captureStudioWebGLStandee(f,ratio,depthStandees.length,paintStandeeFace);
   if(sprite){depthStandees.push(sprite);continue}
  }
  paintStandeeFace(f);
 }
 recordPhase('webGLStandeePaintMs');
 if(!retainTerrain||instances.length||studioWebGLHadMiniatures){
  studioWebGLDrawTerrain(appearance,projector,instances,depthStandees);
  studioWebGLHadMiniatures=!!instances.length;
 }
 recordPhase('webGLSubmitMs');

 const overlayParts=performanceDraw?(performanceDraw.webGLOverlayParts={}):null;
 const overlay=(name,paint)=>{
  if(!overlayParts)return paint();
  const start=performance.now();
  const result=paint();
  overlayParts[name]=roundedMs(performance.now()-start);
  return result;
 };
 overlay('standee auras',()=>{
  for(const token of allowed){
   const aura=visibleStandeeAura(token);
   if(aura)drawAreaVolume(aura);
  }
 });
 overlay('area templates',drawAreaTemplates);
 overlay('route and movement controls',()=>{drawRoute();positionMoveActions()});
 overlay('standee marks',drawStandeeMarks);
 overlay('elevation labels',()=>drawFloorElevationLabels(true));
 overlay('standee tally',updateStandeeTally);
 const readouts=overlay('standee names and readouts',drawStandeeNames);
 overlay('initiative and board pings',()=>{drawInitiativePing();drawBoardPings()});
 overlay('map handles and visibility',()=>updateMapHandleLayer(blockers,readouts));
 overlay('handle hover',updateObjectHandleHover);
 overlay('arcane eyes',drawArcaneEyes);
 overlay('journal pins',drawJournalPins);
 overlay('character panel position',positionCharacterPanel);
 overlay('combat stats',updatePlayCombatStats);
 el('startup').hidden=true;
 recordPhase('webGLOverlayMs');
 }finally{studioWebGLOverlayTokens=null}
}

function redrawStudioMiniatureGeometry(){draw('Miniature finish geometry ready')}
let studioWebGLHadMiniatures=false;
function studioWebGLMiniatures(candidates,{showLighting,blockers}){
 const assets=new Set(),keys=new Set(),rendered=new Set(),instances=[],markAnchors=new Map(),nativeBases=new Set();
 const pass=studioWebGL.miniaturePass;
 const enhancedFinishes=enhancedMiniatureFinishesEnabled();
 const baseAssets=new Set();
 let bytes=0;
 if(!preferences.miniatures3d){
  pass.retain(new Set());
  collectStudioMiniatures(miniatureEditor?.id?new Set([miniatureAssetKey(miniatureEditor.id,miniatureEditor)]):new Set());
  return {instances,rendered,markAnchors,nativeBases};
 }
 // Start local model reads in a useful order. The canvas standee is already
 // drawn as the immediate fallback; these reads upgrade it without holding
 // up movement or the authoritative fog/collision frame. Put the controlled
 // actor first, then actors nearest its projected position (or the viewport
 // center when no actor is controlled), so the first async upgrade is local.
 const focal=playerCameraCutawayToken()||
  (playing&&tokens.includes(selected)&&selected?.type==='standee'?selected:null);
 const ordered=orderStudioWebGLMiniatureCandidates(candidates,focal,token=>point(...basePoint(token)),[W/2,H/2]);
 for(const token of ordered){
  if(token.incognito||invisibleEnemyForPlayer(token)||token.conditions?.includes('dead')||
   !visiblePiece(token)||standeeObscured(token)||dimensionDoorHidden.has(token.roomId))continue;
  const settings=sceneMiniatureSettings(token);
  if(!settings){
   if(topDown)continue;
   const look=activeStandeeLook(token);
   const legacyBase=look?.base?miniatureBaseSettings({base:look.base}):null;
   const base=standeeBaseWithSharedOverride(token,legacyBase);
   if(!base)continue;
   if(base.shape==='off')continue;
   const position=basePoint(token);
   const ambient=showLighting?ambientAt(position,blockers):{level:5};
   const intensity=ambient?.level==null?.35:.35+.13*ambient.level;
   const heading=defaultFacingHeading-(trackingFacing(token)??0)*Math.PI/180;
   const baseAsset=studioMiniatureBaseAsset(base.shape,base.pattern,base.ringCount,base.ringWidth);
   baseAssets.add(baseAsset);
   const invisible=token.conditions?.includes('invisible');
    instances.push({...studioMiniatureBaseInstance(pass,baseAsset,base,position,token.size,heading,[intensity,intensity,intensity],0),
     opacity:invisible?.48:1,invisibleOutline:invisible,edgeStyle:invisible?'cel':'off',
     edgeWidth:invisible?1.75:0,edgeColor:'#ffffff'});
   nativeBases.add(token);
   continue;
  }
  const key=miniatureAssetKey(settings.id,settings);
  if(!keys.has(key)&&keys.size>=6)continue;
  keys.add(key);
  const asset=sceneMiniatureAsset(settings.id,key,settings,token);
  if(!asset)continue;
  if(!assets.has(asset)&&bytes+asset.byteCost>80*1024*1024)continue;
  let resource;
  try{resource=pass.prepare(asset)}
  catch(error){console.warn('Miniature could not be drawn.',error);continue}
  if(!assets.has(asset))bytes+=asset.byteCost;
  assets.add(asset);rendered.add(token);
  const position=basePoint(token);
  const illumination=standeeDisplayIllumination(token,position,blockers,showLighting);
  const light=Array(3).fill(illumination.brightness);
  const height=studioMiniatureSizedHeight(asset,settings.rotation,standeeArtHeight(token)/S,token.size,settings.scale,settings.scaleMode);
  const heading=defaultFacingHeading-((trackingFacing(token)??0)+settings.facing)*Math.PI/180;
  const desaturate=1-illumination.saturation;
  const base=miniatureBaseSettings(settings);
  const opacity=token.conditions?.includes('invisible')?.48:1;
  const targeted=standeeIsTargeted(token);
  const combatTint=targeted?[220/255,50/255,45/255,.5]:[[0,0,0,0],[190/255,22/255,28/255,.17],[170/255,9/255,19/255,.32],[135/255,0,10/255,.47]][standeeBloodLevel(token)];
  if(base.shape!=='off'){
   const baseAsset=studioMiniatureBaseAsset(base.shape,base.pattern,base.ringCount,base.ringWidth);
   baseAssets.add(baseAsset);
   instances.push({...studioMiniatureBaseInstance(pass,baseAsset,base,position,token.size,heading,[1,1,1],0),
     opacity,combatTint:targeted?combatTint:undefined,invisibleOutline:opacity<1,
     edgeStyle:opacity<1?'cel':'off',edgeWidth:opacity<1?1.75:0,edgeColor:'#ffffff'});
   position[2]+=studioMiniatureBaseHeight(token.size);
  }
  markAnchors.set(token,point(position[0],position[1],position[2]+height+.002));
  instances.push({resource,light,desaturate,combatTint,opacity,paint:settings.paint,sculptShade:enhancedFinishes?(settings.sculptShade??.65):0,
   edgeStyle:opacity<1?'cel':settings.edgeStyle,edgeSmoothing:settings.edgeSmoothing,edgeSensitivity:settings.edgeSensitivity,
   edgeWidth:opacity<1?1.75:enhancedFinishes?settings.edgeWidth:0,
   edgeColor:opacity<1?'#ffffff':settings.edgeColor,invisibleOutline:opacity<1,doubleSided:settings.doubleSided!==false,forceOpaque:settings.forceOpaque!==false,
   finishes:enhancedFinishes&&asset.sourceTriangles?studioMiniatureFinishSettings(settings.finishes):null,
   transform:studioMiniatureTransform(asset,position,height,heading+Math.PI/2,base.shape!=='off',settings.rotation)});
 }
 pass.retain(new Set([...assets,...baseAssets]));
 if(miniatureEditor?.id)keys.add(miniatureAssetKey(miniatureEditor.id,miniatureEditor));
 collectStudioMiniatures(keys);
 if(performanceDraw){
  performanceDraw.webGLMiniatureInstances=rendered.size;
  performanceDraw.webGLMiniatureAssets=assets.size;
  performanceDraw.webGLMiniatureBytes=bytes;
 }
 return {instances,rendered,markAnchors,nativeBases};
}
function orderStudioWebGLMiniatureCandidates(candidates,focal,project,center){
 const focalPoint=focal?project(focal):null;
 return [...candidates].map((token,index)=>{
  const projected=project(token);
  return {token,index,priority:token===focal?-1:Math.hypot(projected[0]-(focalPoint?.[0]??center[0]),projected[1]-(focalPoint?.[1]??center[1]))};
 }).sort((a,b)=>a.priority-b.priority||a.index-b.index).map(({token})=>token);
}
