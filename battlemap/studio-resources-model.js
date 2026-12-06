"use strict";

function validateResourceCounters(value){
 if(!Array.isArray(value)||value.length>40)throw Error('Use up to 40 resource counters.');
 const ids=new Set();
 return value.map(item=>{
  if(!item||typeof item!=='object'||! /^[A-Za-z0-9_-]{1,64}$/.test(item.id)||ids.has(item.id))throw Error('Resource IDs must be unique.');
  ids.add(item.id);
  const name=typeof item.name==='string'?item.name.trim():'';
  if(!name||name.length>40)throw Error('Resource names must be 1–40 characters.');
  if(!Number.isInteger(item.current)||!Number.isInteger(item.max)||item.current<0||item.max<0||item.current>item.max||item.max>99999)throw Error('Resource values must be whole numbers from 0 to 99,999, with current at or below maximum.');
  if(!['manual','short','long'].includes(item.reset)||typeof item.visible!=='boolean'||!['custom','spell','pact','hitDice'].includes(item.kind))throw Error('Choose a valid resource type, visibility, and reset rule.');
  return {...item,name};
 });
}

function addResourcePresets(resources,idFactory){
 const next=validateResourceCounters(resources);
 const names=new Set(next.map(item=>item.name));
 const add=(name,kind,reset)=>{if(!names.has(name)){names.add(name);next.push({id:idFactory(),name,current:0,max:0,reset,visible:false,kind})}};
 for(let level=1;level<=9;level++)add('Level '+level+' spell slots','spell','long');
 add('Pact magic','pact','short');
 add('Hit dice','hitDice','manual');
 return validateResourceCounters(next);
}

const dndResourcePresetGroups=[
 {name:'Common resources',resources:[
  ...Array.from({length:9},(_,index)=>({id:'spell-slot-'+(index+1),name:'Level '+(index+1)+' spell slots',reset:'long',kind:'spell'})),
  {id:'hit-dice',name:'Hit dice',reset:'manual',kind:'hitDice'}
 ]},
 {name:'Artificer',resources:[
  {id:'artificer-flash-of-genius',name:'Flash of Genius uses',reset:'long'},
  {id:'artificer-arcane-jolt',name:'Arcane Jolt uses',reset:'long'},
  {id:'artificer-spell-storing-item',name:'Spell-Storing Item charges',reset:'long'}
 ]},
 {name:'Barbarian',resources:[
  {id:'barbarian-rage',name:'Rage uses',reset:'long'}
 ]},
 {name:'Bard',resources:[
  {id:'bard-inspiration',name:'Bardic Inspiration',reset:'long'}
 ]},
 {name:'Cleric',resources:[
  {id:'cleric-channel-divinity',name:'Channel Divinity uses (Cleric)',reset:'short'},
  {id:'cleric-divine-intervention',name:'Divine Intervention uses',reset:'long'}
 ]},
 {name:'Druid',resources:[
  {id:'druid-wild-shape',name:'Wild Shape uses',reset:'short'},
  {id:'druid-wild-companion',name:'Wild Companion uses',reset:'long'}
 ]},
 {name:'Fighter',resources:[
  {id:'fighter-second-wind',name:'Second Wind uses',reset:'short'},
  {id:'fighter-action-surge',name:'Action Surge uses',reset:'short'},
  {id:'fighter-indomitable',name:'Indomitable uses',reset:'long'},
  {id:'fighter-superiority-dice',name:'Superiority dice',reset:'short'},
  {id:'fighter-arcane-shot',name:'Arcane Shot uses',reset:'short'},
  {id:'fighter-psionic-dice',name:'Psionic Energy dice (Fighter)',reset:'long'},
  {id:'fighter-rune-charges',name:'Rune charges',reset:'short'},
  {id:'fighter-unleash-incarnation',name:'Unleash Incarnation uses',reset:'long'}
 ]},
 {name:'Monk',resources:[
  {id:'monk-focus-points',name:'Ki / Focus points',reset:'short'}
 ]},
 {name:'Paladin',resources:[
  {id:'paladin-lay-on-hands',name:'Lay on Hands points',reset:'long'},
  {id:'paladin-divine-sense',name:'Divine Sense uses',reset:'long'},
  {id:'paladin-channel-divinity',name:'Channel Divinity uses (Paladin)',reset:'short'}
 ]},
 {name:'Ranger',resources:[
  {id:'ranger-favored-foe',name:'Favored Foe uses',reset:'long'},
  {id:'ranger-natures-veil',name:'Nature’s Veil uses',reset:'long'},
  {id:'ranger-ethereal-step',name:'Ethereal Step uses',reset:'long'}
 ]},
 {name:'Rogue',resources:[
  {id:'rogue-stroke-of-luck',name:'Stroke of Luck uses',reset:'short'},
  {id:'rogue-psionic-dice',name:'Psionic Energy dice (Rogue)',reset:'long'}
 ]},
 {name:'Sorcerer',resources:[
  {id:'sorcerer-sorcery-points',name:'Sorcery points',reset:'long'},
  {id:'sorcerer-innate-sorcery',name:'Innate Sorcery uses',reset:'long'}
 ]},
 {name:'Warlock',resources:[
  {id:'warlock-pact-magic',name:'Pact magic',reset:'short',kind:'pact'},
  ...[6,7,8,9].map(level=>({id:'warlock-mystic-arcanum-'+level,name:'Mystic Arcanum ('+level+'th level)',reset:'long'})),
  {id:'warlock-eldritch-master',name:'Eldritch Master uses',reset:'long'}
 ]},
 {name:'Wizard',resources:[
  {id:'wizard-arcane-recovery',name:'Arcane Recovery uses',reset:'long'},
  {id:'wizard-arcane-ward',name:'Arcane Ward hit points',reset:'manual'},
  {id:'wizard-signature-spells',name:'Signature Spells uses',reset:'short'}
 ]}
];

function addSelectedResourcePresets(resources,selectedIds,idFactory){
 const next=validateResourceCounters(resources);
 const selected=new Set(selectedIds),names=new Set(next.map(item=>item.name));
 for(const group of dndResourcePresetGroups)for(const preset of group.resources){
  if(!selected.has(preset.id)||names.has(preset.name))continue;
  names.add(preset.name);
  next.push({id:idFactory(),name:preset.name,current:0,max:0,reset:preset.reset,visible:false,kind:preset.kind||'custom'});
 }
 return validateResourceCounters(next);
}

function resetResourceCounters(resources,kind){
 if(!['short','long'].includes(kind))throw Error('Choose a short or long rest.');
 return validateResourceCounters(resources).map(item=>item.reset===kind?{...item,current:item.max}:item);
}

if(typeof module!=='undefined'&&module.exports)module.exports={validateResourceCounters,addResourcePresets,addSelectedResourcePresets,dndResourcePresetGroups,resetResourceCounters};
