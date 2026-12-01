// Shared, JSON-safe miniature appearance. Model bytes stay in private asset
// storage; scenes carry only a content hash and presentation settings.
(function(root){
 'use strict';
 const appearanceKeys=[
  'enabled','scale','scaleMode','facing','rotation','base','paint','paintRef','stlTarget',
  'edgeStyle','edgeSmoothing','edgeSensitivity','edgeWidth','edgeColor',
  'sculptShade','doubleSided','forceOpaque','finishes'
 ];
 function clone(value){
  if(value===undefined)return undefined;
  return typeof structuredClone==='function'?structuredClone(value):JSON.parse(JSON.stringify(value));
 }
 function serialize(assignment,assetRef){
  if(assignment==null)return null;
  const ref=assetRef??assignment.assetRef??assignment.id;
  const appearance={version:1,assetRef:typeof ref==='string'?ref:null};
  for(const key of appearanceKeys)if(Object.hasOwn(assignment,key))appearance[key]=clone(assignment[key]);
  return appearance;
 }
 function fromToken(token){
  const value=token?.miniature;
  return value&&typeof value==='object'?clone(value):null;
 }
 function apply(token,assignment,assetRef){
  if(!token||typeof token!=='object')throw new TypeError('A standee is required.');
  const appearance=serialize(assignment,assetRef);
  if(appearance===null)delete token.miniature;
  else token.miniature=appearance;
  return token;
 }
 function copy(token){return clone(token);}
 root.StudioMiniatureScene=Object.freeze({serialize,fromToken,apply,copy});
 if(typeof module==='object'&&module.exports)module.exports=root.StudioMiniatureScene;
})(typeof globalThis==='object'?globalThis:this);
