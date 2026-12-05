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
assert.deepEqual(waves.cells({r:0,c:0},'cross'),[[0,0],[1,0],[0,1],[2,0],[0,2]]);
console.log('minion-wave catalog tests passed');

assert.equal(waves.cells({r:7,c:7},'square').length,9);
for(const f of waves.factions)for(const m of f.minions){assert.notEqual(waves.describe(m.power,['red','yellow','blue','purple','green','black','gray']),'Unknown countdown effect.');if(m.power.effect==='damage')assert.ok(m.power.amount>=24);if(m.power.effect==='damage-all')assert.equal(m.power.amount,15);}

const {story}=waves;
assert.equal(story.starRank,2);
assert.equal(story.previewOnly,true);
require('./adventure-path.js');
const previousChapter=globalThis.RQV2AdventurePath.paths[story.requiresFinale.pathId];
assert.equal(story.chapter,3);
assert.equal(previousChapter.chapter,2);
assert.equal(previousChapter.finaleId,story.requiresFinale.nodeId);
assert.deepEqual(story.nodes.map(node=>node.title),[
 'Whispers in the Wood','The Abandoned Watchpost','Servants of the Blight',
 'The Hollow Eye','The Spore Cathedral','The Withering Heart'
]);
const manifest=require('./assets/sprites/roster-manifest.json');
const approved=[...manifest.characters,...manifest.enemies];
const returningRosters=[[],['thornclaw-skirmishers','thornclaw-breaker'],['smoke-stalker','scrap-hauler']];
const playable=[];
for(const node of story.nodes){
 assert.ok(fs.existsSync(path.join(backgrounds,node.background+'.png')),node.background);
 assert.equal(waves.find(node.encounterId),null);
 if(node.pending){
  assert.equal(waves.findStory(node.encounterId),null);
  continue;
 }
 assert.equal(waves.findStory(node.encounterId),node);
 const lineup=node.waves.map((_,index)=>waves.waveFoes(node,index));
 assert.deepEqual(lineup.map(wave=>wave.length),[3,2]);
 const returning=lineup.flat().filter(foe=>foe.returningPower);
 assert.deepEqual(returning.map(foe=>foe.returningPower),returningRosters[playable.length]);
 for(const foe of returning){
  assert.ok(approved.some(entry=>entry.id===foe.returningPower&&entry.asset===foe.sandboxSprite&&entry.status==='approved-idle'));
  assert.ok(fs.existsSync(path.join(__dirname,foe.sandboxSprite)));
 }
 assert.equal(waves.passiveEnergy(lineup[0],Array(7).fill(0)).reduce((a,b)=>a+b,0),3-returning.filter(foe=>lineup[0].includes(foe)).length);
 playable.push(node);
}
assert.deepEqual(playable.map(node=>story.nodes.indexOf(node)+1),[1,3,5]);
assert.deepEqual(playable[0].minions.map(({id,hp})=>({id,hp})),waves.factions[0].minions.map(({id,hp})=>({id,hp})));
for(const node of playable){
 for(const minion of node.minions.filter(entry=>entry.power)){
  const source=waves.factions[0].minions.find(entry=>entry.id===minion.id);
  assert.equal(minion.hp,source.hp);
  assert.equal(minion.power.duration,source.power.duration);
  const damage=minion.power.effect==='damage-all'?minion.power.amount:minion.power.impactDamage;
  assert.equal(damage,minion.id==='sporeling'?24:node.smoke&&minion.id==='rotcap-spitter'?36:32);
  assert.match(waves.describe(minion.power,['red','yellow','blue','purple','green','black','gray']),new RegExp('Deals '+damage+' raw damage'));
 }
}
assert.ok(playable[2].minions.at(-1).power.count>waves.factions[0].minions.at(-1).power.count);
