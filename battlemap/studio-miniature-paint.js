// Lossless, deterministic triangle paint asset codec.
(function(root){
 'use strict';
 const limit=8388608, header=4, stride=7;
 function encode(paint){
  if(!paint||typeof paint!=='object'||Array.isArray(paint))throw new TypeError('Invalid paint dictionary');
  const entries=Object.entries(paint);
  if(header+entries.length*stride>limit)throw new RangeError('Paint exceeds 8 MiB');
  for(const [key,color] of entries){
   const index=Number(key);
   if(!Number.isInteger(index)||index<0||index>0xffffffff||String(index)!==key||typeof color!=='string'||!/^#[0-9a-f]{6}$/i.test(color))throw new TypeError('Invalid triangle paint');
  }
  entries.sort((a,b)=>Number(a[0])-Number(b[0]));
  const bytes=new Uint8Array(header+entries.length*stride),view=new DataView(bytes.buffer);
  bytes.set([66,77,80,49]);
  let offset=header;
  for(const [key,color] of entries){
   view.setUint32(offset,Number(key),true);
   const rgb=parseInt(color.slice(1),16);
   bytes[offset+4]=rgb>>>16;bytes[offset+5]=rgb>>>8;bytes[offset+6]=rgb;
   offset+=stride;
  }
  return bytes;
 }
 function decode(bytes){
  if(!(bytes instanceof Uint8Array)||bytes.length<header||bytes.length>limit||(bytes.length-header)%stride||bytes[0]!==66||bytes[1]!==77||bytes[2]!==80||bytes[3]!==49)throw new TypeError('Invalid paint asset');
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),paint={};
  let previous=-1;
  for(let offset=header;offset<bytes.length;offset+=stride){
   const index=view.getUint32(offset,true);
   if(index<=previous)throw new TypeError('Unsorted or duplicate triangle index');
   previous=index;
   paint[index]='#'+((bytes[offset+4]<<16)|(bytes[offset+5]<<8)|bytes[offset+6]).toString(16).padStart(6,'0');
  }
  return paint;
 }
 root.StudioMiniaturePaint=Object.freeze({encode,decode});
 if(typeof module==='object'&&module.exports)module.exports=root.StudioMiniaturePaint;
})(typeof globalThis==='object'?globalThis:this);
