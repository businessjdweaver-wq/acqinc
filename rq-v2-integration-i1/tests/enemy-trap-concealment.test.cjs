'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const html=fs.readFileSync(require.resolve('../combat49.html'),'utf8');
const code=html.slice(html.indexOf('const paintedTileEffects=new WeakMap();'),html.indexOf('function modularStatusGlyph('));
test('concealed enemy trap placement, refresh and expiry do not animate individual tiles',()=>{
 const animations=[];
 const ctx={combatSandbox:true,modularCastCoordinator:{active:false},window:{matchMedia:()=>({matches:false})},speed:1,C:['red','yellow']};
 vm.createContext(ctx);vm.runInContext(code,ctx);
 const t={v:0,el:{firstChild:{animate:(...args)=>animations.push(args)}}};
 ctx.legacyTileMutationAnimation(t); // ordinary tile baseline
 t.hiddenTrap={owner:'enemy',duration:3};ctx.legacyTileMutationAnimation(t);
 t.hiddenTrap.duration=2;ctx.legacyTileMutationAnimation(t);
 delete t.hiddenTrap;ctx.legacyTileMutationAnimation(t);
 assert.equal(animations.length,0);
 t.hiddenTrap={owner:'player'};ctx.legacyTileMutationAnimation(t);
 assert.equal(animations.length,1,'friendly placement still animates');
 delete t.hiddenTrap;ctx.legacyTileMutationAnimation(t);
 assert.equal(animations.length,2,'friendly expiration still animates');
 t.hiddenTrap={owner:'enemy'};t.v=1;ctx.legacyTileMutationAnimation(t);
 assert.equal(animations.length,3,'a genuine color change still animates');
});
