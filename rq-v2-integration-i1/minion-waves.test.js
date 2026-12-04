'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const waves=require('./minion-waves.js');
const backgrounds=path.join(__dirname,'assets/sprites/battlefield-backgrounds');
assert.equal(waves.path.starRank,2);
assert.equal(waves.factions.length,6);
const seen=new Set();
for(const faction of waves.factions){
 assert.equal(faction.minions.length,5);
 assert.deepEqual(faction.waves.flat().sort((a,b)=>a-b),[0,1,2,3,4]);
 assert.ok(fs.existsSync(path.join(backgrounds,faction.background+'.png')),faction.id+' background');
 assert.equal(waves.find('wave-'+faction.id),faction);
 assert.deepEqual(faction.waves.map((_,i)=>waves.waveFoes(faction,i).length),[3,2]);
 for(const minion of faction.minions){
  assert.ok(!seen.has(faction.id+'/'+minion.id));seen.add(faction.id+'/'+minion.id);
  assert.ok(fs.existsSync(path.join(__dirname,minion.sprite)),minion.sprite);
  assert.ok(minion.hp>=48&&minion.hp<=88);
  assert.ok(['damage','damage-all','destroy','convert','rotate','swap','shift','fortify','drain'].includes(minion.power.effect));
  assert.ok(minion.power.duration>=2&&minion.power.duration<=3);
 }
}
const energy=Array(7).fill(0);
const trial=waves.waveFoes(waves.factions[0],0);
assert.equal(waves.passiveEnergy(trial,energy).reduce((a,b)=>a+b,0),3);
assert.equal(waves.matchScore(trial,Array(7).fill(0),[{v:4},{v:4},{v:4}]),24);
assert.equal(waves.matchScore(trial,Array(7).fill(20),[{v:4}]),0);
trial[0].hp=0;assert.equal(waves.passiveEnergy(trial,energy).reduce((a,b)=>a+b,0),2);
assert.deepEqual(waves.cells({r:0,c:0},'cross'),[[0,0],[1,0],[0,1]]);
console.log('minion-wave catalog tests passed');
