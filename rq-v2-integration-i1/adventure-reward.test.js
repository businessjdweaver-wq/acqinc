const test=require('node:test');
const assert=require('node:assert/strict');
const {findToken,redeem}=require('./adventure-reward');
function mock({lost=false,used=false,missing=false,fail=false}={}){
 const calls=[],card={id:'card-a',character:4,slot:1,level:1,encounterAdmission:'a'};
 let redeemed=used;
 const cloud={schema(schema){return {
  from(table){assert.equal(schema,'rq_v2');assert.equal(table,'encounter_power_pull_tokens');return {
   select(){return this;},eq(k,v){calls.push([k,v]);return this;},
   async maybeSingle(){return {data:missing?null:{id:'exact-token',rarity:'common',redeemed_at:redeemed?'now':null}};}
  };},
  async rpc(name,args){calls.push([schema,name,args]);
   if(name==='redeem_encounter_power_pull'){
    assert.equal(schema,'rq_v2');assert.deepEqual(args,{p_token_id:'exact-token'});
    if(fail)return {error:{message:'offline'}};
    assert.equal(redeemed,false);redeemed=true;
    if(lost)throw Error('connection lost');
    return {data:{card}};
   }
   assert.equal(schema,'public');assert.equal(name,'rq_v2_initialize');
   return {data:{inbox:[{id:'old-card',encounterAdmission:'older'},...(redeemed?[card]:[])]}};
  }
 };}};
 return {cloud,calls,card};
}
test('lookup is scoped to the current admission and authenticated user, and never opens the reward',async()=>{
 const {cloud,calls}=mock();
 assert.equal((await findToken(cloud,'a','user')).id,'exact-token');
 assert.deepEqual(calls,[['admission_id','a'],['user_id','user']]);
});
test('missing token is not replaced by an older reward',async()=>{
 const {cloud,calls}=mock({missing:true});
 assert.equal(await findToken(cloud,'a','user'),null);
 assert.equal(calls.length,2);
 await assert.rejects(redeem(cloud,'a','user',null),/No encounter pull token/);
});
test('immediate pull returns the actual credited inbox card',async()=>{
 const {cloud,card}=mock();
 const result=await redeem(cloud,'a','user',await findToken(cloud,'a','user'));
 assert.deepEqual(result.card,card);assert.ok(result.state.inbox.includes(card));
});
test('lost response recovers the encounter card without a second redemption',async()=>{
 const {cloud,calls,card}=mock({lost:true});
 const result=await redeem(cloud,'a','user',await findToken(cloud,'a','user'));
 assert.deepEqual(result.card,card);
 assert.equal(calls.filter(c=>c[1]==='redeem_encounter_power_pull').length,1);
});
test('already-redeemed token retrieves only its own card',async()=>{
 const {cloud,calls,card}=mock({used:true});
 assert.deepEqual((await redeem(cloud,'a','user',await findToken(cloud,'a','user'))).card,card);
 assert.equal(calls.filter(c=>c[1]==='redeem_encounter_power_pull').length,0);
});
test('failed redemption without server credit surfaces an error for retry',async()=>{
 const {cloud,calls}=mock({fail:true});
 await assert.rejects(redeem(cloud,'a','user',await findToken(cloud,'a','user')),/offline/);
 assert.equal(calls.filter(c=>c[1]==='redeem_encounter_power_pull').length,1);
});
