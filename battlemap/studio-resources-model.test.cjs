const assert=require('node:assert/strict');
const {test}=require('node:test');
const {validateResourceCounters,addResourcePresets,resetResourceCounters}=require('./studio-resources-model.js');

const counter=(overrides={})=>({id:'focus',name:'Focus',current:1,max:3,reset:'short',visible:false,kind:'custom',...overrides});

test('validates bounded counters and rejects invalid values and duplicate IDs',()=>{
 assert.equal(validateResourceCounters([counter()])[0].current,1);
 for(const invalid of [counter({current:4}),counter({max:1.5}),counter({name:' '.repeat(1)}),counter({id:'x'.repeat(65)}),counter({reset:'daily'}),counter({visible:'yes'}),counter({kind:'spellbook'})])
  assert.throws(()=>validateResourceCounters([invalid]));
 assert.throws(()=>validateResourceCounters([counter(),counter({name:'Second'})]),/unique/);
 assert.throws(()=>validateResourceCounters(Array.from({length:41},(_,i)=>counter({id:'c'+i}))),/40/);
});

test('adds spell slots, pact magic and manual hit dice once',()=>{
 let n=0;const presets=addResourcePresets([counter()],()=>`preset-${++n}`);
 assert.equal(presets.length,12);
 assert.deepEqual(presets.filter(item=>item.kind==='spell').map(item=>item.reset),Array(9).fill('long'));
 assert.equal(presets.find(item=>item.kind==='pact').reset,'short');
 assert.equal(presets.find(item=>item.kind==='hitDice').reset,'manual');
 assert.equal(addResourcePresets(presets,()=>`extra-${++n}`).length,12);
});

test('rests reset only counters configured for that rest',()=>{
 const input=[counter(),counter({id:'spell',name:'Spell slots',current:2,max:4,reset:'long',kind:'spell'}),counter({id:'manual',name:'Arrows',current:4,max:8,reset:'manual'})];
 assert.deepEqual(resetResourceCounters(input,'short').map(item=>item.current),[3,2,4]);
 assert.deepEqual(resetResourceCounters(input,'long').map(item=>item.current),[1,4,4]);
 assert.throws(()=>resetResourceCounters(input,'daily'),/short or long/);
});
