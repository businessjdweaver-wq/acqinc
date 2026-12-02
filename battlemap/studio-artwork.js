/* Independent artwork transport. Context is supplied by the room integration. */
const StudioArtwork = (() => {
 const prefix='battlemap-artwork:', limit=8388608;
 const types=new Set(['image/png','image/jpeg','image/webp','image/gif']);
 const pending=new Map();
 const validRef=ref=>/^[a-f0-9]{64}$/.test(ref);
 async function hash(blob){
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer())),b=>b.toString(16).padStart(2,'0')).join('');
 }
 function check(context){
  if(!context.ticket||!context.scene||!context.account||!context.isCurrent()||context.signal?.aborted)throw new DOMException('Artwork context changed','AbortError');
 }
 function validate(blob){
  if(!(blob instanceof Blob)||!blob.size||blob.size>limit||!types.has(blob.type))throw Error('Unsupported artwork or image exceeds 8 MiB.');
 }
 async function request(context,ref,blob){
  check(context);
  if(!validRef(ref))throw Error('Invalid artwork reference.');
  const controller=new AbortController(),cancel=()=>controller.abort();
  context.signal?.addEventListener('abort',cancel,{once:true});
  const timer=setTimeout(cancel,60000);
  try{
   const response=await fetch(new URL('/functions/v1/battlemap-artwork',context.api),{method:blob?'PUT':'GET',headers:{apikey:context.key,'x-room-ticket':context.ticket,'x-scene-id':context.scene,'x-asset-ref':ref,...(blob?{'Content-Type':blob.type}:{})},body:blob,signal:controller.signal});
   if(!response.ok)throw Object.assign(Error('Artwork request failed.'),{status:response.status});
   const result=blob?null:await response.blob();
   check(context);return result;
  }finally{clearTimeout(timer);context.signal?.removeEventListener('abort',cancel);}
 }
 async function upload(context,blob){
  check(context);validate(blob);
  const ref=await hash(blob);
  await request(context,ref,blob);
  return prefix+ref;
 }
 async function download(context,marker){
  check(context);
  const ref=typeof marker==='string'&&marker.startsWith(prefix)?marker.slice(prefix.length):'';
  if(!validRef(ref))throw Error('Invalid artwork reference.');
  const key='artwork/'+encodeURIComponent(context.account)+'/'+ref;
  const requestKey=JSON.stringify([context.account,context.scene,context.ticket,ref]);
  if(pending.has(requestKey)){const blob=await pending.get(requestKey);check(context);return blob;}
  const task=(async()=>{
   let cached;try{cached=await context.readCache(key);}catch{}
   if(cached instanceof Blob){try{validate(cached);if(await hash(cached)===ref){check(context);return cached;}}catch{}}
   const blob=await request(context,ref,null);
   validate(blob);if(await hash(blob)!==ref)throw Error('Artwork checksum mismatch.');
   check(context);
   try{await context.writeCache(key,blob);}catch{}
   check(context);return blob;
  })();
  pending.set(requestKey,task);
  try{return await task;}finally{if(pending.get(requestKey)===task)pending.delete(requestKey);}
 }
 return Object.freeze({prefix,upload,download,isReference:value=>typeof value==='string'&&value.startsWith(prefix)&&validRef(value.slice(prefix.length))});
})();
if(typeof module!=='undefined')module.exports=StudioArtwork;
