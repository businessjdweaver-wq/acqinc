'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const source=fs.readFileSync(require.resolve('../combat49.html'),'utf8');
const code=source.slice(source.indexOf('function enemyDefeatPresentation('),source.indexOf('// Front-to-rear visual ranks'));
test('normal enemies and minions use an original red flash and smooth fade',()=>{
 const ctx={};vm.createContext(ctx);vm.runInContext(code,ctx);
 const p=ctx.enemyDefeatPresentation({name:'Shard Harrier'});
 assert.equal(p.duration,920);assert.equal(p.sound,true);
 assert.equal(p.frames[0].opacity,1);assert.equal(p.frames.at(-1).opacity,0);
 assert.match(p.frames[1].filter,/hue-rotate/);
 assert.equal(ctx.enemyDefeatPresentation({name:'Rat',minionPower:{}}).sound,true);
});
test('instant defeat skips the standard flash and echo; reduced motion avoids flash',()=>{
 const ctx={};vm.createContext(ctx);vm.runInContext(code,ctx);
 const p=ctx.enemyDefeatPresentation({},true);
 assert.equal(p.duration,240);assert.equal(p.sound,false);assert.equal(p.frames.length,2);
 assert.equal(p.frames[0].filter,p.frames[1].filter);
 assert.equal(p.frames[1].opacity,0);
 assert.ok(ctx.enemyDefeatPresentation({},false,true).frames.every(x=>!x.filter));
 assert.equal(ctx.enemyDefeatPresentation({boss:true}).sound,false);
});
test('death presentation only runs for actual lethal damage and hides the original held sprite',()=>{
 assert.match(source,/presentation=defeated\?enemyDefeatPresentation\(e,instantDeath/);
 assert.match(source,/if\(defeated\)\{holdEnemyVisualFormation\(i,presentation.duration\);if\(presentation.sound\)playEnemyDefeatCue\(\);\}/);
 assert.match(source,/target.style.visibility='hidden'/);
 assert.match(source,/enemy.hp<=0\?'visibility:hidden;'/);
 assert.match(source,/Math.max\(Date.now\(\)\+duration\+30,defeatedEnemyVisualHold\?\.until\|\|0\)/);
});
