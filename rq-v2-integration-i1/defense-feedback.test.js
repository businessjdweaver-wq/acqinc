'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const html=require('node:fs').readFileSync(__dirname+'/combat49.html','utf8');
function part(a,b){
 const start=html.indexOf(a),end=html.indexOf(b,start);
 assert.ok(start>=0&&end>start);
 return html.slice(start,end);
}
function setup(){
 const links=[],pulses=[],labels=[];
 const party=[{name:'Rook',hp:60,powers:[[,,,, 'rook-intercept',{reduction:[25]}]]},{name:'Ally',hp:10,powers:[]}];
 const ctx=vm.createContext({party,heroOrder:[0,1],speed:.5,side:'enemy',round:5,rookInterceptRound:0,
  generation:1,monsterPowerTestParties:false,targetable:h=>h.hp>0,isEquipped:()=>true,level:()=>1,heroStunned:()=>false,
  combatSpriteTarget:(kind,i)=>({kind,i,getBoundingClientRect:()=>({left:100*i,top:0,width:40,height:60})}),
  window:{RQPowerFeedback:{link:(...args)=>links.push(args),pulse:(...args)=>pulses.push(args)}},
  waitForCombatPaint(){},say(){},saveHealth(){},float:(_,label)=>labels.push(label)});
 vm.runInContext(part('function showInterceptPaths','const merrixDodgeCharges')+
  part('function applyPartyHpLoss','function damageParty('),ctx);
 return {ctx,links,pulses,labels};
}
test('Rook paths show the actual exchange and trigger only once',async()=>{
 const {ctx,links,pulses}=setup();
 assert.equal(ctx.rookInterception(1,9,true),null);
 assert.equal(links.length,0);
 assert.equal(ctx.rookInterception(1,12,true).hit,9);
 assert.deepEqual(ctx.heroOrder,[1,0]);
 assert.deepEqual(links.map(([a,b])=>[a.x,b.x]),[[20,120],[120,20]]);
 await Promise.resolve();
 assert.equal(pulses[0][0].i,0);
 assert.equal(ctx.rookInterception(1,12,true),null);
});
test('Both Reincarnation paths restore one HP and skip stale cues',async()=>{
 const {ctx,pulses,labels}=setup();
 vm.runInContext("function cast(){switch('reincarnate'){"+part("case 'reincarnate':{const down=party","case 'restore':")+"}}",ctx);
 ctx.cast();
 assert.equal(ctx.merrixReincarnationReady,true);
 ctx.applyPartyHpLoss(1,12);
 assert.equal(ctx.party[1].hp,1);
 await Promise.resolve();
 ctx.party[0].hp=0;ctx.cast();
 assert.equal(ctx.party[0].hp,1);
 await Promise.resolve();
 ctx.cast();ctx.applyPartyHpLoss(1,2);ctx.generation++;
 await Promise.resolve();
 assert.deepEqual(pulses.map(([actor])=>actor.i),[1,0]);
 assert.deepEqual(labels,['Reincarnation · 1 HP','Reincarnation · 1 HP']);
});
test('Tor pulses intact grips only for positive redirects',()=>{
 const {ctx,links,pulses}=setup();
 const grips=[true,false].map(locked=>({el:{locked},torGrip:'a',locked}));
 Object.assign(ctx,{tiles:grips,ward:{token:'a',enemy:2,reduction:.25},damageEnemy:amount=>assert.equal(amount,3)});
 vm.runInContext('function redirect(i,hit){'+part('if(ward&&hit>0){const grips',' const woven=heroCountdown')+'return hit}',ctx);
 assert.equal(ctx.redirect(0,3),3);
 assert.equal(links.length,0);
 assert.equal(ctx.redirect(0,12),9);
 assert.deepEqual(pulses.map(([el])=>el),[grips[0].el]);
 assert.deepEqual(links.map(([a,b])=>[a.kind,a.i,b.kind,b.i]),[['hero',0,'enemy',2]]);
});
test('Woven Life only links allies receiving a positive damage share',()=>{
 const {ctx,links}=setup();
 Object.assign(ctx,{merrixReincarnationReady:false,heroCountdown:()=>({wovenLife:{reduction:0}}),
  RQGrimmHester:require('./grimm-hester.js'),modularCriticalGuard:(_,hit)=>hit,stunVulnerability:n=>n,
  emitCombatEvent(){},render(){}});
 vm.runInContext('function share(i,hit,n=hit){'+part(" const woven=heroCountdown('wovenLife')",' const interception=areaTarget')+'}',ctx);
 ctx.share(1,1);
 assert.equal(links.length,0);
 ctx.share(1,6);
 assert.deepEqual(links.map(([a,b])=>[a.i,b.i]),[[1,0]]);
});
