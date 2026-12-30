(function(root,factory){const api=factory(typeof module==="object"?require("./content/three-star-roster"):root.RQThreeStar);if(typeof module==='object'&&module.exports)module.exports=api;else root.RQCharacterCatalog=api;})(globalThis,function(threeStar){'use strict';
const cell=[{x:0,y:0}],cross=[{x:0,y:0},{x:1,y:0},{x:-1,y:0},{x:0,y:1},{x:0,y:-1}],line=[{x:0,y:0},{x:0,y:1},{x:0,y:-1}];
const power=(name,color,cost,description,effect,cells=cell,amount=1,special=null)=>[name,color,cost,description,'card-pattern',{centerMode:'selected',count:1,cells,effect,amount,special,...(effect==='transform'?{color:6}:{} )}];
// Explicit mastery overrides belong to the power definition, not its display name.
const hline=[{x:-1,y:0},{x:0,y:0},{x:1,y:0}];
const right=[{x:0,y:0},{x:1,y:0}], corner=[...right,{x:0,y:1}];
const markerCells=[...right,{x:-1,y:0},{x:0,y:1}];
const withMastery=(p,patternLevels)=>{p[5].patternLevels=patternLevels;return p;};
const unlockMastery=(key,amounts)=>amounts.map((amount,k)=>({
 cells:k<2?cell:cross,count:k===1||k===3?2:1,unlockRepeats:k===1||k===3?2:1,
 unlockHeal:key==='unlockHeal'?amount:0,unlockDamage:key==='unlockDamage'?amount:0
}));
const characters=[
{name:'Mira · Scholar',icon:'🔎',background:'Sage',max:88,powers:[['Magnifying Glass',2,5,'Examine a dangerous trap','inspect'],['Unanswered Questions',3,7,'Turn clues blue','convert'],['Mentor’s Promise',1,6,'Heal allies','heal32',{healingProfile:{amounts:[32,40,48,56]}}]]},
{name:'Tobin · Farmer',icon:'🐄',background:'Folk Hero',max:110,powers:[['Loyal Mastiff',1,6,'Summon attack tiles','spawn-attack'],['Stubborn Stand',4,6,'Returning protection','return-shield'],['Harvest Wisdom',0,6,'Change a tile green','single-convert']]},
{name:'Lark · Entertainer',icon:'🎭',background:'Entertainer',max:92,powers:[['Traveling Lute',2,6,'Energy tiles','spawn-energy'],['Rival’s Challenge',0,5,'Remove an ordinary tile','single-remove'],['Crowd Favorite',4,6,'Defense tiles','spawn-defense']]},
{name:'Sable · Locksmith',icon:'🗝️',background:'Criminal / Guild Artisan',trait:'Methodical',bond:'Protect the workshop apprentices',flaw:'Distrusts shortcuts',feature:'Underworld contacts and fine tools',max:94,powers:[withMastery(power('Pin the Mechanism',0,5,'Lock a selected tile in place; gravity flows around it.','lock'),[cell,right,hline,cross].map(cells=>({cells}))),withMastery(power('Release the Catch',3,4,'Unlock a selected tile and nearby tiles.','unlock',cross),unlockMastery('unlockDamage',[6,8,10,12])),['Hardened Tumblers',4,0,'Passive: steal enemy energy whenever a lock is unlocked.','unlock-theft',{resourceProfile:{perLock:[3,5,7,10],extraPerAdditionalLock:[0,0,0,2]}}]]},
{name:'Bran · Veteran',icon:'🛡️',background:'Soldier',trait:'Protective',bond:'Keep the old regiment alive',flaw:'Takes every setback personally',feature:'Military rank and tactical training',max:116,powers:[withMastery(power('Raise the Bulwark',1,7,'Fortify a cross of tiles.','fortify',cross),[cell,right,corner,corner].map((cells,k)=>({cells,effect:'create',special:'defense',amount:k>=2?2:1,strength:k>=2?2:1,fortifyCreated:k>=1,bulwarkExtraFortify:k===3}))),power('Sharpen the Edge',2,6,'Amplify special tile strength by 4.','amplify',cell,4),['Rallying Cry',6,8,'Heal allies after a hard exchange.','heal32',{healingProfile:{amounts:[32,40,48,56],fortificationBonus:{cap:10,perTile:[2,3,4,5]}}}]]},
{name:'Nessa · Wayfarer',icon:'🧭',background:'Outlander',trait:'Restless explorer',bond:'Guide travelers home',flaw:'Never stays still',feature:'Wanderer and wilderness routes',max:96,powers:[power('Quiet the Trail',3,5,'Dampen a special tile by 4.','dampen',cell,4),withMastery(power('Unsnare',6,5,'Unlock tiles and heal per released lock.','unlock',cell),unlockMastery('unlockHeal',[4,5,6,8])),withMastery(power('Ambush Marker',0,6,'Create fortified attack tiles with 1 strength each.','create',cell,1,'attack'),[1,2,3,4].map(n=>({cells:markerCells.slice(0,n),amount:1,fortifyCreated:true})))]}
,{name:'Orin · Artificer',icon:'⚙️',background:'Guild Artisan',max:100,powers:[power('Deploy Turret',0,6,'Create an attack tile.','create',cell,3,'attack'),power('Overclock',2,6,'Amplify a special tile by 3.','amplify',cell,3),['Salvage Burst',1,6,'Consume a special tile or minion countdown to damage the enemy.','consume-special']]}
,{name:'Pip · Swarmkeeper',icon:'🐀',background:'Outlander',max:98,powers:[['Scurry Up',4,5,'Move a selected tile upward one row.','move-up'],['Sideways Swarm',3,6,'Shift an unlocked row one space.','shift-row'],['Granary Uprising',1,5,'Release friendly rats to scramble the board and attack enemies.','friendly-rats']]}
,{name:'Vex · Saboteur',icon:'🧨',background:'Criminal',max:94,powers:[['False Flag',0,5,'Create an enemy-owned attack tile.','spawn-enemy-attack'],['Uncanny Dodge',2,0,'Passive: evade damage based on enemy-owned attack tiles.','uncanny-dodge'],['Feed the Chaos',3,6,'Deal damage based on enemy special tiles.','enemy-special-burst']]}
,{name:'Alda · Warden',icon:'🛡️',background:'Soldier',max:112,powers:[['Shield Wall',6,6,'Create defense tiles.','spawn-defense'],withMastery(power('Reinforced Guard',4,6,'Amplify and later fortify allied defense tiles.','amplify',cell,3),[3,3,5,6].map((amount,k)=>({cells:markerCells.slice(0,Math.min(4,k+2)),amount,fortifyAmplified:k>=2,requiredSpecial:'defense'}))),['Shield Bash',1,6,'Strike and stun the front enemy using allied fortifications.','shield-bash']]}
,{name:'Iris · Chronomancer',icon:'⌛',background:'Sage',max:90,powers:[['Rewrite the Moment',3,6,'Reverse a recent move’s damage, healing and energy changes.','iris-rewrite'],['Lengthen the Hour',2,5,'Extend an enemy countdown and gain purple energy when it expires.','iris-lengthen'],power('Stop Time',6,6,'Lock a countdown tile.','lock')]}
,{name:'Elowen · Illusionist',icon:'🎭',background:'Charlatan',max:92,powers:[withMastery(['Ivory Mirage',6,6,'Turn eligible ordinary tiles purple.','card-pattern',{centerMode:'selected',count:1,cells:cell,effect:'transform',amount:1,color:3}],[cell,[...cell,{x:0,y:1}],[...cell,{x:0,y:1},{x:1,y:1}],[...cell,{x:0,y:1},{x:1,y:1}]].map((cells,k)=>({cells,ordinaryOnly:true,randomTransformTiles:k===3?3:0}))),['Turncoat',3,6,'Change ownership of a special tile.','flip-owner'],['Prismatic Veil',2,6,'Create a phantom target that absorbs and retaliates.','phantom-target']]}


,{name:'Seren · Twilight Cleric',icon:'🌙',background:'Acolyte',max:103,powers:[
 ['Moonlit Benediction',2,6,'Heal a wounded ally; at higher levels revive an unconscious ally.','twilight-heal',{healingProfile:{amounts:[24,36,44,56],revive:[0,0,20,35]}}],
 ['Sanctuary at Dusk',6,7,'Create protective defense tiles, fortified at level four.','twilight-sanctuary'],
 ['Twilight Absolution',3,5,'Purify minion countdowns, enemy spores and fungal network anchors, locks, hostile fortification and enemy special strength.','twilight-absolution']]}
,{name:'Morrow · Fungus Druid',icon:'🍄',background:'Hermit',max:95,powers:[
 ['Mycelial Network',4,6,'Grow a capped healing network; recasting strengthens existing network healing by 50% without removing tiles.','mycelial-network'],
 ['Spore of Slumber',3,6,'Plant a delayed spore that cascades stun through enemies.','spore-slumber'],
 ['Spore Bloom',1,6,'Plant a spore that releases attack tiles when matched.','spore-bloom']]}
,{name:'Tor · Juggernaut Barbarian',icon:'🔨',background:'Outlander',max:129,powers:[
 ['Unstoppable Charge',0,7,'Smash ordinary tiles and break fortification with a charging strike.','unstoppable-charge'],
 ['Rage Engine',1,0,'Passive: damage taken generates attack tiles at a rage threshold.','rage-engine'],
 ['Immovable Object',4,6,'Lock grip tiles to grapple the frontline enemy and redirect incoming damage.','immovable-object']]}
,{name:'Kael · Astral Self Monk',icon:'🪷',background:'Hermit',max:97,powers:[
 ['Arms of the Astral Self',2,6,'L1: one free adjacent swap (6 blue). L2: one swap (5 blue). L3: two swaps (7 blue). L4: two swaps (6 blue). A normal match follows.','astral-arms'],
 ['Astral Flurry',3,6,'Strike based on matches made during the current allied turn.','astral-flurry'],
 ['Stillness Beyond Form',6,6,'Reduce damage and reposition ordinary tiles.','astral-stillness']]}

,{
 name:'Rook · Battle Master Fighter',
 rosterTitle:'Battle Master Fighter',
 icon:'⛏️',
 background:'Soldier',
 starTier:2,
 max:108,
 powers:[
  ['Over the Line',3,6,'Throw a pickaxe at a rank 1, 2 or 3 enemy; frontline damage is reduced.','rook-throw',{damage:[[16,24,32],[20,28,38],[24,32,44],[28,36,50]]}],
  ['Step Into the Blow',1,0,'Intercept a knockout hit aimed at an ally ahead of Rook.','rook-intercept',{reduction:[20,30,40,50]}],
  ['Break Formation',0,6,'Damage and shove the frontline enemy back one rank.','rook-shove',{damage:[12,16,20,20],cost:[6,6,6,5]}]
 ]
},
{
 name:'Malvek · Fiend Warlock',rosterTitle:'Fiend Warlock',cardTitle:'Fiend Warlock',icon:'🔥',background:'Charlatan',starTier:2,max:100,
 powers:[
 ['Siphon Life',3,6,'Drain the frontline enemy and restore a wounded ally.','malvek-siphon',{damage:[16,22,28,36],heal:[8,12,16,22]}],
 ['Faustian Bargain',1,2,'Spend 2 yellow energy to gain red energy: half the normal reward without debt, or the full reward when invoking Patron Debt.','malvek-bargain',{energy:[4,6,8,10]}],
 ['Hellfire Covenant',0,10,'Deal damage to all enemies; accept additional fortified Patron Debt for stronger area damage.','malvek-hellfire',{base:[8,12,16,20],bonus:[4,5,6,8]}]
 ]
}
,{name:'Corvin · Whispers Bard',icon:'🎭',background:'Entertainer',max:95,powers:[
 ['Seeds of Dread',3,6,'Conceal traps that deal more damage when matched by the enemy.','spawn-trap'],
 ['Vanish from Sight',2,6,'Stay in formation and evade half of incoming enemy attacks until the blue veil tile is matched or the effect expires.','corvin-vanish'],
 ['Echo of Terror',1,7,'Stun the frontline and plant a yellow countdown that stuns and renews on expiry.','corvin-echo']
 ]}
];
{
 characters.push({name:'Merrix Duran · Wild Magic Sorcerer',rosterTitle:'Wild Magic Sorcerer',cardTitle:'Wild Magic Sorcerer',icon:'💎',background:'Sage',starTier:2,max:98,powers:[
 ['Protective Wild Magic',2,7,'Random defensive, healing or restorative effect. At level 4, choose between two distinct outcomes.','merrix-surge'],
 ['Destructive Wild Magic',0,7,'Random damage or destructive tile effect. At level 4, choose between two distinct outcomes.','merrix-overchannel'],
 ['Reality Distortion',3,5,'Random transformation or board movement. At level 4, choose between two distinct outcomes.','merrix-bend']
 ]});
 characters.push({name:'Aster · Oath of the Watchers Paladin',rosterTitle:'Oath of the Watchers Paladin',cardTitle:'Oath of the Watchers Paladin',icon:'👁️',background:'Acolyte',starTier:2,max:110,powers:[
  ['Divine Smite',0,7,'Deal radiant damage to the frontmost enemy, bypassing Defense tiles.','aster-smite',{damage:[25,32,40,50]}],
  ['Aura of the Sentinel',1,7,'Create or refresh a countdown aura that gives each newly refilled ordinary tile a chance to become blue.','aster-aura',{chance:[10,15,20,25],duration:[3,3,4,5]}],
  ['Vigilant Counterspell',2,9,'Create one persistent Watcher tile that counters the first enemy power activation each enemy turn.','aster-watcher',{cost:[9,8,7,6]}]
 ]});
 characters.push({name:'Vega · Circle of Stars Druid',rosterTitle:'Circle of Stars Druid',cardTitle:'Circle of Stars Druid',icon:'🌟',background:'Hermit',starTier:2,max:102,powers:[
  ['Dragon Constellation',3,8,'Create seven stars that weaken enemy special tiles on launch and once each enemy round while stars remain.','vega-dragon',{costs:[8,8,7,7],weaken:[2,3,4,5],reduction:[1,1,2,2],pattern:[[7,2],[8,2],[6,3],[8,3],[5,4],[3,5],[4,5]]}],
  ['Chalice Constellation',6,7,'Create seven stars that heal living allies on launch and once each enemy round while stars remain.','vega-chalice',{costs:[7,7,6,6],heal:[4,6,9,12],pattern:[[4,2],[8,2],[5,3],[6,3],[7,3],[6,4],[6,5]]}],
  ['Archer Constellation',0,7,'Create seven stars that strike one chosen enemy on launch and once each enemy round while stars remain.','vega-archer',{costs:[7,7,6,6],damage:[6,9,12,16],pattern:[[3,2],[4,2],[5,2],[6,3],[6,4],[4,5],[5,5]]}]
 ]});
 characters.push({name:'Rusk · Beast Master Ranger',rosterTitle:'Beast Master Ranger',cardTitle:'Beast Master Ranger',icon:'🐊',background:'Outlander',starTier:2,max:106,powers:[
  ['Marsh Guide',6,6,'Swap any two tiles within the mastery range.','rusk-guide',{costs:[6,6,5,5],distance:[2,3,4,5]}],
  ['Chowmp!!!',4,8,'Chomp attacks, then destroys green tiles to increase the strike.','rusk-chowmp',{costs:[8,8,7,7],damage:[12,16,20,24],greenTiles:[1,2,3,4],bonusPerTile:.25}],
  ['Venom Dart',1,7,'Stun one enemy; mastery expands target rank and duration.','rusk-venom',{costs:[7,7,6,6],targetRanks:[1,2,3,3],stunRounds:[1,1,1,2]}]
 ]});
 characters.push({name:'Kestrel · Soulknife Rogue',rosterTitle:'Soulknife Rogue',cardTitle:'Soulknife Rogue',icon:'🗡️',background:'Criminal',starTier:2,max:98,powers:[
  ['Energy Thief',2,8,'Steal enemy resources and transfer them to the party.','kestrel-thief',{costs:[8,8,7,7],colors:[2,6,3],stealPerColor:[2,2,2,3],colorCount:[1,2,3,3]}],
  ['Psychic Blade',3,9,'Cut all enemies; feedback may destroy a horizontal slash of basic tiles without cascades.','kestrel-blade',{costs:[9,9,8,8],damage:[8,12,16,20],feedbackChance:[50,40,30,20]}],
  ['Fleet Foot',6,0,'At the white energy threshold, Kestrel stays in the rear. Automatically maintains up to five temporary Attack tiles while active.','kestrel-fleet',{threshold:[10,8,6,4],strength:[1,2,2,3]}]
 ]});
 characters.push({name:'Grimm · Blood Hunter',icon:'🩸',background:'Haunted One',baseHp:205,spriteKey:'grim',powers:[
  ['Crimson Trail',0,7,'Hold the front rank and increase allied match damage for each stored allied red energy.','grimm-trail',{costs:[7,7,7,6],duration:[3,4,4,5],baseBonus:[20,25,30,40],bonus:[3,4,5,6],cap:[65,85,105,130]}],
  ['Extraction',6,6,'Sacrifice HP to heal each other living ally.','grimm-extraction',{costs:[6,6,6,5],sacrifice:24,heal:[32,40,48,56]}],
  ['Bleed Out',4,7,'Lock a hostile special tile or enemy countdown, damage its owner each round and spread red tiles. If no target is available, turn one random ordinary tile into an enemy Attack tile (strength 5/4/2/1 at levels 1–4) and immediately lock it with Bleed Out at no extra cost.','grimm-bleed',{costs:[7,7,7,6],damage:[5,7,9,12],conversions:[2,2,3,4],radius:[1,1,2,2],fallbackStrength:[5,4,2,1]}]
 ]});
 characters.push({name:'Hester · Witch (Mystic)',icon:'🦉',background:'Hermit',baseHp:182,spriteKey:'hester',powers:[
  ['Woven Life',2,8,'Reduce incoming damage and share the remainder across conscious allies.','hester-woven',{costs:[8,8,8,7],duration:[3,3,4,4],reduction:[15,20,25,30]}],
  ['Leafspeech',1,7,'Transform eligible tiles above a selected tile into green and resolve matches.','hester-leaf',{costs:[7,7,7,6],range:[4,5,6,7],percent:[50,60,70,80],cap:[2,3,4,4]}],
  ['Withering Blight',4,7,'Destroy enemy energy and damage the front enemy for each point destroyed.','hester-blight',{costs:[7,7,7,6],percent:[30,40,50,60],damage:[3,4,5,6],pools:[2,3,4,99],caps:[3,4,5,6]}]
 ]});
}
const cardTitles=['Scholar','Farmer','Entertainer','Locksmith','Veteran','Wayfarer','Artificer','Swarmkeeper','Saboteur','Warden','Chronomancer','Illusionist','Twilight Cleric','Fungus Druid','Juggernaut Barbarian','Astral Self Monk','Battle Master Fighter','Fiend Warlock','Whispers Bard','Wild Magic Sorcerer','Oath of the Watchers Paladin','Circle of Stars Druid','Beast Master Ranger','Soulknife Rogue','Blood Hunter','Witch (Mystic)'];characters.forEach((c,i)=>{c.rosterTitle=c.rosterTitle||(i===13?'Shroomkeeper':cardTitles[i]);c.cardTitle=c.cardTitle||cardTitles[i];c.starTier=i<6?1:2;if(i>=6)c.max=c.baseHp??Math.round(c.max*1.9);}); // Excess-card character levels: tier baselines are 1 and 100, respectively.
const characterBaseLevel=archetype=>characters[Number(archetype)]?.starTier===3?200:Number(archetype)>=6?100:1;
const characterLevelCap=archetype=>characters[Number(archetype)]?.starTier===3?300:Number(archetype)>=6?200:100;
const characterLevelProgress=(archetype,level)=>{
 const base=characterBaseLevel(archetype);
 const maximum=base===200?100:99;
 return Math.max(0,Math.min(maximum,Math.floor(Number(level)||base)-base));
};
// Rank sets the baseline; card mastery and character progression are independent.
// One-star adventures reward earned levels with +60% HP and match damage at Lv 100.
const oneStarGrowthPerLevel=0.60/99;
const characterDamageMultiplier=(archetype,level)=>characterBaseLevel(archetype)===200?threeStar.scale(200+characterLevelProgress(archetype,level)):1+characterLevelProgress(archetype,level)*(characterBaseLevel(archetype)===1?oneStarGrowthPerLevel:0.005);
const characterColorStrength=(archetype,level,color,isNatural,powerLevel=0)=>{
 const twoStar=Number(archetype)>=6;
 const base=isNatural?(twoStar?15:10):(twoStar?4:2);
 const mastery=isNatural&&powerLevel>0?[1,1.08,1.18,1.35][Math.max(0,Math.min(3,powerLevel-1))]:1;
 if(characterBaseLevel(archetype)===200)return threeStar.output(base,200+characterLevelProgress(archetype,level),powerLevel||1);
 return base*mastery*characterDamageMultiplier(archetype,level);
};
const characterMaxHp=(character,archetype,level)=>Math.round(character.max*(1+characterLevelProgress(archetype,level)*(characterBaseLevel(archetype)===1?oneStarGrowthPerLevel:0.0025)));
const tileColors=['#d94d57','#d8ad3c','#388bdc','#8b5fc8','#35a579','#748095','#f0e6ca'];
const tileColorNames=['red','yellow','blue','purple','green','gray','ivory'];
if(threeStar)characters.push(...threeStar.roster.map(record=>threeStar.character(record,tileColorNames)));
// Match damage historically uses 2 damage at strength 10. Keep internal strength separate from HP damage.
const tileDamageFromStrength = strength => strength / 5;
function characterCombatStrengths(character, member) {
 const powers=character.powers;
 return tileColorNames.map((_,color)=>{
  if(color===5)return 0;
  const natural=powers.some(power=>power[1]===color);
  const slot=powers.findIndex((power,index)=>power[1]===color&&(member.powers||[]).includes(index));
  const rank=slot<0?0:Math.max(1,Math.min(4,Number(member.powerLevels?.[slot])||1));
  return characterColorStrength(member.archetype,member.level,color,natural,rank);
 });
}
function characterTileDamage(character, member) {
 return characterCombatStrengths(character, member).map(tileDamageFromStrength);
}
function grimmHesterPowerDetail(power,level){
 const n=level-1,p=power?.[5];
 switch(power?.[4]){
  case 'grimm-trail':return 'Create one countdown for '+p.duration[n]+' rounds. Grimm holds the front and allied match damage gains '+p.baseBonus[n]+'% plus '+p.bonus[n]+'% per stored allied red energy, up to '+p.cap[n]+'%.';
  case 'grimm-extraction':return 'Spend '+p.sacrifice+' of Grimm’s HP to heal each other living ally for '+p.heal[n]+' HP. Cannot knock Grimm out.';
  case 'grimm-bleed':return 'Lock one hostile special tile or enemy countdown and deal '+p.damage[n]+' damage per round to its owner, or the current front enemy if team-owned. Trigger immediately and at the start of each allied turn. Convert up to '+p.conversions[n]+' ordinary tiles within '+p.radius[n]+' orthogonal steps to red, nearest first. If no target is available, turn one random ordinary tile into an enemy Attack tile of strength '+p.fallbackStrength[n]+' and immediately lock it with Bleed Out at no extra cost.';
  case 'hester-woven':return 'Create one countdown for '+p.duration[n]+' rounds. After normal mitigation, reduce the hit by '+p.reduction[n]+'% and divide the remainder evenly.';
  case 'hester-leaf':return 'Convert '+p.percent[n]+'% of eligible tiles up to '+p.range[n]+' spaces above the selection to green (maximum '+p.cap[n]+'). Includes enemy specials and locked or fortified tiles. Matches cascade without full-row or full-column clears.';
  case 'hester-blight':return 'Destroy '+p.percent[n]+'% of the enemy’s '+(p.pools[n]===99?'stored energy across all colors':p.pools[n]+' largest stored color pools')+' (rounded down per pool), up to '+p.caps[n]+' total energy, then deal '+p.damage[n]+' damage per point destroyed to the front enemy.';
  default:return null;
 }
}
function fleetFootDetail(power,level){
 return 'At '+power[5].threshold[level-1]+' or more white energy, Kestrel stays in the rear rank. Passively maintains up to five Attack tiles without spending energy. They fade when white energy drops below the threshold.';
}
return{characters,fleetFootDetail,grimmHesterPowerDetail,tileColors,tileColorNames,characterCombatStrengths,characterTileDamage,tileDamageFromStrength,characterBaseLevel,characterLevelCap,characterLevelProgress,characterDamageMultiplier,characterColorStrength,characterMaxHp,defaultSelection:[0,1,2],storageKey:'rq-v2-character-selection-v1'};
});
