'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {standeeVisibilityHeight,standeeVisionEyeOffset,standeeVisibilityTargets}=require('./studio-vision-height.js');

test('medium observers see from head height, above a one-square platform',()=>{
 const medium={size:1};
 assert.ok(standeeVisionEyeOffset(medium,1)>1);
 assert.ok(standeeVisionEyeOffset(medium,1)<standeeVisibilityHeight(medium));
});

test('gargantuan standees have upper-body targets above raised cover',()=>{
 const large={size:4,sizeCategory:'gargantuan'};
 const samples=standeeVisibilityTargets(large,[10,10,1],1);
 assert.ok(samples.some(([,,z])=>z>5),'upper body exceeds a four-square obstruction');
 assert.ok(samples.some(([,,z])=>z<2),'lower body remains sampled');
 assert.ok(samples.some(([x])=>x!==10),'lateral sampling remains available');
});

test('smaller creatures and defeated standees retain bounded samples',()=>{
 const small={size:1};
 const samples=standeeVisibilityTargets(small,[2,3,0],.73);
 assert.equal(samples.length,7);
 assert.ok(samples.every(([x,y,z])=>Number.isFinite(x+y+z)));
 assert.deepEqual(standeeVisibilityTargets({size:4,conditions:['dead']},[3,5,2]),[[3,5,2.08]]);
});

test('engine wires height-aware optical origin into visibility and fog',()=>{
 const engine=fs.readFileSync(path.join(__dirname,'studio-engine.js'),'utf8');
 const bootstrap=fs.readFileSync(path.join(__dirname,'studio-bootstrap.js'),'utf8');
 assert.ok(bootstrap.includes('./studio-vision-height.js'));
 assert.ok(engine.includes('standeeVisibilityTargets(token,standeeVisionBase(token),standeeScale(token))'));
 assert.ok(engine.includes('function standeeEyePoint(p)'));
 assert.ok(engine.includes('const eye=standeeEyePoint(token)'));
 assert.ok(engine.includes('sightlineClear(standeeEyePoint(token),target,blockers)'));
 assert.ok(engine.includes('position[2]+standeeVisionEyeOffset(token,standeeScale(token))'));
});
