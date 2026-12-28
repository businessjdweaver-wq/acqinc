(function (root) {
  "use strict";
  const icons = Object.freeze({
    yarrow: "🪗", hale: "🐇", vesper: "⚒️", ossa: "🐚", bramblemane: "🦁",
    kesh: "🐲", gannet: "🪽", soma: "🪨", wren: "🦋", umber: "🪶",
    tamar: "🔥", cress: "🪭", "nacre-of-reeds": "✉️", juniper: "🏹", dorrin: "🔔",
    zuri: "☀️", rell: "⚡", puddlewick: "🧪", latch: "🛡️", fen: "💠"
  });
  const smallSpecies = new Set(["Fairy", "Harengon", "Kobold"]);
  const roster = [
    ["Yarrow Shellback","Tortle","Creation Bard",246,"01-yarrow-shellback",[
      ["Set the Stage","red",5,"Convert up to two adjacent ordinary tiles to a chosen non-red color.",["convert",2]],
      ["Work Song","yellow",6,"Heal the most wounded ally and unlock one allied tile.",["heal",22,1],["unlock",1]],
      ["Grand Finale","blue",7,"Hit any enemy harder after a cascade this turn.",["hit",24,"any",8,"cascade"]]]],
    ["Hale Rainstitch","Harengon","Mercy Monk",237,"02-tavi-rainstitch",[
      ["Hand of Mercy","red",6,"Heal and cleanse a chosen ally.",["heal",24,"ally"],["cleanse"]],
      ["Nerve Tap","yellow",6,"Hit and stun the front enemy for their next turn.",["hit",12,"front"],["stun","front"]],
      ["Low Step","purple",6,"Swap adjacent ordinary tiles and shield Hale.",["swap",1],["ward",12,"self"]]]],
    ["Vesper Ironpetal","Tiefling","Battle Smith",255,"03-vexa-ironpetal",[
      ["Brace the Frame","red",6,"Summon a Steel Badger barrier. It absorbs hits until its HP runs out and retaliates from mastery 2.",["phantom",24,"badger"]],
      ["Iron Rush","yellow",7,"Hit any enemy harder if they own a special tile.",["hit",28,"any",8,"special"]],
      ["Field Repair","green",5,"Restore allied Defense strength or create a Defense tile.",["repair",4,3]]]],
    ["Ossa Brinewake","Triton","Fathomless Warlock",241,"04-ossa-brinewake",[
      ["Undertow","red",6,"Hit the frontline enemy and push them back one rank.",["hit",14,"front"],["shove","front",1]],
      ["Drown the Fuse","yellow",5,"Extend one enemy countdown by one turn once.",["delay"]],
      ["Deep Claim","ivory",8,"Hit any enemy; weaken one of their specials if they own a countdown.",["hit",36,"any"],["weaken",3,1,"countdown"]]]],
    ["Bramblemane","Leonin","Ancestral Guardian",278,"05-bramblemane",[
      ["Ancestral Stand","red",6,"Take front rank and reduce the next two single-target hits.",["advance","self"],["ward",10,"self",2]],
      ["Mane Breaker","blue",7,"Hit the frontline and strip fortification from one of their tiles.",["hit",30,"front"],["strip","owner"]],
      ["Ancestor’s Rebuke","purple",6,"Mark an enemy. Retaliate the next time they deal damage.",["mark",18]]]],
    ["Kesh Cinderstep","Kobold","Ascendant Dragon Monk",235,"06-kesh-cinderstep",[
      ["Jade Breath","red",7,"Hit the front enemy and splash the remaining foes.",["splash",16,8]],
      ["Scale Slip","blue",5,"Swap adjacent ordinary tiles and resolve matches.",["swap",1]],
      ["Hatching Heat","green",6,"Heal a chosen ally and unlock one tile.",["heal",18,"ally"],["unlock",1]]]],
    ["Gannet Drift","Aarakocra","Psi Warrior",245,"07-gannet-drift",[
      ["Slipstream","red",5,"Swap two ordinary tiles in the same row up to three columns apart.",["swap",3]],
      ["Orbit Guard","blue",6,"Give a chosen ally a barrier through the next enemy turn.",["ward",22,"ally"]],
      ["Copper Comet","ivory",7,"Hit any enemy harder if they are in the rear rank.",["hit",30,"any",8,"rear"]]]],
    ["Soma Kilnheart","Earth Genasi","Rune Knight",275,"08-soma-kilnheart",[
      ["Bridge Rune","red",7,"Create two Defense tiles. Fortify one if an ally is below half HP.",["defense",3,2,"low"]],
      ["Pin the Keystone","purple",6,"Lock an ordinary tile and weaken a neighboring hostile special.",["lock"],["weaken",3,1,"neighbor"]],
      ["Faultline","green",7,"Hit the frontline and strip one hostile fortification.",["hit",27,"front"],["strip","tile"]]]],
    ["Wren Mothveil","Fairy","Dreams Druid",230,"09-velka-mothveil",[
      ["Hearth Quilt","red",7,"Heal every living ally.",["heal",12,3]],
      ["Mothstep","purple",6,"Hide one ally from the next eligible single-target hit this enemy turn.",["hide"]],
      ["Dream Patch","ivory",6,"Convert up to two adjacent ordinary tiles to different chosen non-ivory colors.",["convert",2,true]]]],
    ["Umber Quill","Kenku","Phantom Rogue",238,"10-marrow-quill",[
      ["Borrowed Voice","red",5,"Drain energy from the enemy’s fullest pool.",["drain",3]],
      ["Grave Silence","green",6,"Hit and stun a chosen enemy for their next turn.",["hit",10,"any"],["stun","any"]],
      ["Last Word","ivory",8,"Strike any enemy harder when they begin below one-third HP.",["hit",30,"any",12,"low"]]]],
    ["Tamar Nine-Reeds","Lizardfolk","Wildfire Druid",251,"11-tamar-nine-reeds",[
      ["Cinder Sweep","yellow",7,"Hit the two frontmost enemies.",["split",16,12]],
      ["Ash Bed","blue",6,"Place a two-turn countdown that heals the most wounded ally.",["ash",26]],
      ["Firebreak","purple",5,"Remove one unfortified Attack tile, or weaken a hostile Defense tile.",["firebreak",3]]]],
    ["Cress Softstep","Minotaur","Glamour Bard",260,"12-cress-softstep",[
      ["Curtain Call","yellow",5,"Bring a chosen ally forward and shield them against the next hit.",["advance","ally"],["ward",14,"ally"]],
      ["Standing Ovation","blue",7,"Hit any enemy harder after changing allied formation this turn.",["hit",28,"any",8,"formation"]],
      ["Encore","green",7,"Heal the two most wounded allies.",["heal",14,2]]]],
    ["Nacre-of-Reeds","Thri-kreen","Mastermind Rogue",238,"13-knot-of-reeds",[
      ["Cut the Purse","yellow",6,"Remove energy from a chosen enemy color.",["drain",4,"choose"]],
      ["Dead Drop","blue",5,"Swap an allied special with an adjacent ordinary tile.",["swap",1,"special"]],
      ["Counterfeit Order","ivory",7,"Turn one unfortified enemy Attack tile into allied Defense.",["flip",4]]]],
    ["Juniper Manyroads","Centaur","Fey Wanderer",254,"14-juniper-manyroads",[
      ["Toll Road","yellow",5,"Shift the selected row one space, respecting locked tiles.",["shift"]],
      ["Briar Shot","purple",7,"Hit any enemy and pull them forward one rank.",["hit",27,"any"],["shove","any",-1]],
      ["Wayside Ward","green",6,"Create two Defense tiles in different columns.",["defense",3,2]]]],
    ["Dorrin Snowbell","Firbolg","Grave Cleric",247,"15-dorrin-snowbell",[
      ["Toll for the Living","yellow",7,"Heal the two most wounded allies.",["heal",15,2]],
      ["Still the Bell","purple",7,"Remove an enemy countdown or strip one layer of fortification.",["disarm"]],
      ["Last Rites","ivory",6,"Protect a chosen ally from the first otherwise lethal single-target hit next enemy turn.",["save"]]]],
    ["Zuri Sunthread","Tabaxi","Sun Soul Monk",239,"16-zuri-sunthread",[
      ["Solar Ring","yellow",7,"Hit any enemy; the frontline takes the stronger strike.",["hit",28,"any",4,"front"]],
      ["Warmth of the Hearth","green",5,"Heal the most wounded ally.",["heal",16,1]],
      ["Dazzling Step","ivory",6,"Hit any enemy and reduce their next damaging action.",["hit",12,"any"],["dazzle",18]]]],
    ["Rell Bellows","Dragonborn","Tempest Cleric",259,"17-ossik-bellows",[
      ["Storm Peal","blue",8,"Hit every enemy.",["splash",14,14]],
      ["Breaker Bell","purple",6,"Cancel the next single-target enemy power next enemy turn.",["counter"]],
      ["Crosswind","green",5,"Swap adjacent ordinary tiles and weaken one hostile Attack tile by the destination.",["swap",1],["weaken",2,1,"attack-neighbor"]]]],
    ["Puddlewick","Plasmoid","Alchemist",232,"18-puddlewick",[
      ["Caustic Fizz","blue",6,"Hit any enemy and weaken one of their Defense tiles.",["hit",22,"any"],["weaken",3,1,"defense"]],
      ["Citrus Tonic","purple",6,"Heal a chosen ally and unlock one selected tile.",["heal",24,"ally"],["unlock",1]],
      ["Decant","ivory",5,"Convert up to two adjacent ordinary tiles to a chosen non-ivory color.",["convert",2]]]],
    ["Latch","Warforged","Redemption Paladin",280,"19-latch",[
      ["Open Hand","blue",6,"Intercept the next single-target hit against a chosen other ally and reduce damage.",["intercept",18,"ally"]],
      ["Return to Sender","green",7,"Hit the front enemy harder after intercepting a hit.",["hit",24,"front",10,"intercept"]],
      ["Safe Passage","ivory",6,"Heal a chosen ally and put Latch in front.",["heal",16,"ally"],["advance","self"]]]],
    ["Fen Hollowglass","Shadar-kai","Abjuration Wizard",231,"20-fen-hollowglass",[
      ["Glazier’s Guard","purple",6,"Create two Defense tiles or reinforce up to two existing Defense tiles.",["repair",3,3,2]],
      ["Shatterglass","green",7,"Hit one chosen enemy.",["hit",31,"any"]],
      ["Clear the Pane","ivory",5,"Cleanse a chosen ally or unlock up to two adjacent locked tiles.",["cleanseOrUnlock"]]]]
  ].map(([name,species,subclass,hp,source,powers]) => {
    const id = name.split(" ")[0].toLowerCase();
    return {
      id, name, species, subclass, hp, source, powers, icon: icons[id],
      creatureSize: smallSpecies.has(species) ? "small" : "medium"
    };
  });
  const colors=["red","yellow","blue","purple","green","ivory"];
  const scale=level=>1.5+0.0075*(level-200);
  const hpAt=(hp,level)=>Math.round(hp*(1+0.0025*(level-200)));
  const output=(base,level,mastery)=>Math.round(base*scale(level)*(1+0.12*(mastery-1)));
  const firstArchetype=26;
  function character(record,tileColors){
    const archetype=firstArchetype+roster.indexOf(record);
    return {
      archetype,name:record.name+' · '+record.subclass,rosterTitle:record.subclass,cardTitle:record.subclass,
      icon:record.icon,background:record.species,feature:record.subclass,creatureSize:record.creatureSize,
      max:record.hp,level:200,starTier:3,spriteKey:record.id,
      sandboxSprite:'assets/sprites/three-star/rqv2-'+record.id+'-idle.png',
      powers:record.powers.map(([name,color,cost,description,...effects])=>
        [name,tileColors.indexOf(color),cost,description,'three-star',{effects}])
    };
  }
  const api={roster,colors,scale,hpAt,output,firstArchetype,character};
  if(typeof module==="object") module.exports=api;
  else root.RQThreeStar=api;
})(globalThis);
