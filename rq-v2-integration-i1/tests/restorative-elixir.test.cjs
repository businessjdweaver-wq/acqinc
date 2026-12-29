'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const source=fs.readFileSync(require.resolve('../combat49.html'),'utf8');
const choices=source.slice(source.indexOf('function elixirReviveTargets('),source.indexOf('function cancelTarget('));
const activation=source.slice(source.indexOf('async function useSupport('),source.indexOf('// Alchemist Fire burns board coordinates.'));
function scenario(){
 const party=[{name:'Alda',hp:0,max:100},{name:'Merrix',hp:30,max:100},{name:'Umber',hp:0,max:100}];
 const logs=[],potion={id:'potion',effect:'heal',name:'Restorative Elixir',cost:4},calls=[];
 const ctx={party,puzzleMode:false,busy:false,ended:false,side:'player',supportSlotUsed:[false],load:['potion'],inventory:{potion:2},energy:[0,0,0,0,0,4],combatSandbox:true,
  spendCombatSupport:async id=>{calls.push(id);return {data:{potion:1},error:null};},saveSupportInventory:()=>{},saveHealth:()=>{},render:()=>{},say:s=>logs.push(s),
  wait:async()=>{},float:()=>{},combatSpriteTarget:()=>null,heal:(n,all)=>{assert.equal(all,true);for(const hero of party)if(hero.hp>0)hero.hp=Math.min(hero.hp+n,hero.max);},finish:()=>{ctx.ended=true;}};
 vm.createContext(ctx);vm.runInContext(choices+activation,ctx);return {ctx,party,potion,logs,calls};
}
test('one selected unconscious ally receives 10 HP instead of party healing',async()=>{
 const {ctx,party,potion,logs,calls}=scenario();
 assert.deepEqual(Array.from(ctx.elixirReviveTargets(potion),x=>x.index),[0,2]);
 await ctx.useSupport(potion,0,null,2);
 assert.deepEqual(party.map(p=>p.hp),[0,30,10]);
 assert.equal(ctx.energy[5],0);assert.equal(ctx.inventory.potion,1);assert.equal(ctx.supportSlotUsed[0],true);
 assert.deepEqual(calls,['potion']);assert.ok(logs.some(s=>s.includes('Umber revived with 10 HP')));
 await ctx.useSupport(potion,0,null,0);assert.deepEqual(calls,['potion']);
});
test('standard heal remains 20 HP per living ally and never revives',async()=>{
 const {ctx,party,potion,calls}=scenario();
 party[2].hp=95;
 await ctx.useSupport(potion,0);
 assert.deepEqual(party.map(p=>p.hp),[0,50,100]);assert.deepEqual(calls,['potion']);
});
test('stale or invalid revival and a rejected charge never change HP or resources',async()=>{
 const {ctx,party,potion,calls}=scenario();
 await ctx.useSupport(potion,0,null,1);
 assert.equal(calls.length,0);assert.equal(ctx.energy[5],4);assert.equal(ctx.inventory.potion,2);
 ctx.spendCombatSupport=async()=>({error:{message:'denied'}});
 await ctx.useSupport(potion,0,null,0);
 assert.deepEqual(party.map(p=>p.hp),[0,30,0]);assert.equal(ctx.energy[5],4);assert.equal(ctx.supportSlotUsed[0],false);
});
test('revival is not offered for other items, puzzle encounters, or a defeated party',()=>{
 const {ctx,party,potion}=scenario();
 assert.equal(ctx.elixirReviveTargets({id:'item-test'}).length,0);
 ctx.puzzleMode=true;assert.equal(ctx.elixirReviveTargets(potion).length,0);
 ctx.puzzleMode=false;party[1].hp=0;assert.equal(ctx.elixirReviveTargets(potion).length,0);
});
test('support modal offers named fallen allies while keeping ordinary heal primary',()=>{
 const {ctx,potion}=scenario();
 const button=()=>({style:{},children:[],append(x){this.children.push(x);}});
 const nodes={modalActivate:button(),modalDesc:{appendChild(x){this.choices=x;}},modal:{classList:{add(){}}}};
 ctx.$=id=>nodes[id];ctx.document={createElement:button};ctx.supports=[potion];ctx.closeSupportPanel=()=>{};ctx.openModal=()=>{};
 ctx.showSupport(0);
 assert.match(nodes.modalActivate.textContent,/Heal living allies/);
 assert.equal(nodes.modalDesc.choices.children.length,2);
 assert.match(nodes.modalDesc.choices.children[0].textContent,/Revive Alda · 0 → 10 HP/);
 assert.equal(nodes.modalDesc.choices.children[0].disabled,false);
 ctx.energy[5]=3;ctx.showSupport(0);assert.equal(nodes.modalDesc.choices.children[0].disabled,true);
});
