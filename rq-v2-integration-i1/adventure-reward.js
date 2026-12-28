/* Encounter-specific reward redemption shared by the Adventure Path result UI. */
(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.RQAdventureReward=api;
})(typeof globalThis==='object'?globalThis:this,function(){
 'use strict';
 async function findToken(api,admission,userId){
  if(!admission||!userId)throw Error('Missing encounter reward identity');
  const {data,error}=await api.schema('rq_v2').from('encounter_power_pull_tokens')
   .select('id,rarity,redeemed_at').eq('admission_id',admission).eq('user_id',userId).maybeSingle();
  if(error)throw Error(error.message);
  return data;
 }
 async function collection(api){
  const {data,error}=await api.schema('public').rpc('rq_v2_initialize');
  if(error)throw Error(error.message);
  return data;
 }
 async function recoverCard(api,admission){
  const state=await collection(api);
  return {card:(state?.inbox||[]).find(c=>c.encounterAdmission===admission)||null,state};
 }
 async function redeem(api,admission,userId,token){
  if(!token?.id)throw Error('No encounter pull token');
  try{
   if(token.redeemed_at)return await recoverCard(api,admission);
   const {data,error}=await api.schema('rq_v2').rpc('redeem_encounter_power_pull',{p_token_id:token.id});
   if(error)throw Error(error.message);
   if(data?.card?.encounterAdmission!==admission)throw Error('Unexpected encounter card response');
   return {card:data.card,state:await collection(api).catch(()=>null)};
  }catch(error){
   // If the request completed on the server but its response was lost, recover
   // only the inbox card created by this encounter, never redeem another token.
   const current=await findToken(api,admission,userId).catch(()=>null);
   if(current?.id===token.id&&current.redeemed_at)return recoverCard(api,admission);
   throw error;
  }
 }
 return Object.freeze({findToken,redeem});
});
