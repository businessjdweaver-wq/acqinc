/* RQV2 two-star minion-wave encounters. Sandbox-only; no production reward/admission writes. */
(function(root,factory){
 'use strict';
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.RQMinionWaves=api;
})(globalThis,function(){
 'use strict';
 const path={
  "id": "minion_tide_01",
  "title": "The Fractured Front",
  "starRank": 2,
  "startingRank": "class",
  "sandboxOnly": true,
  "nodes": [
    {
      "id": "rotting-grove",
      "encounterId": "wave-rotting-grove",
      "requiresAny": [],
      "x": 0.5,
      "y": 0.08
    },
    {
      "id": "ashen-covenant",
      "encounterId": "wave-ashen-covenant",
      "requiresAny": [
        "rotting-grove"
      ],
      "x": 0.25,
      "y": 0.25
    },
    {
      "id": "shattered-laboratory",
      "encounterId": "wave-shattered-laboratory",
      "requiresAny": [
        "rotting-grove"
      ],
      "x": 0.75,
      "y": 0.25
    },
    {
      "id": "iron-brood",
      "encounterId": "wave-iron-brood",
      "requiresAny": [
        "ashen-covenant",
        "shattered-laboratory"
      ],
      "x": 0.5,
      "y": 0.47
    },
    {
      "id": "drowned-hunt",
      "encounterId": "wave-drowned-hunt",
      "requiresAny": [
        "iron-brood"
      ],
      "x": 0.3,
      "y": 0.67
    },
    {
      "id": "fallen-constellation",
      "encounterId": "wave-fallen-constellation",
      "requiresAny": [
        "drowned-hunt"
      ],
      "x": 0.7,
      "y": 0.86
    }
  ]
};
 const factions=[
  {
    "id": "rotting-grove",
    "title": "The Rotting Grove",
    "background": "the-ashen-grove",
    "intro": "A blighted forest stirs. Hold the line while roots and spores spread through the battle grid.",
    "win": "The Rotting Grove minion waves have been scattered.",
    "loss": "The party retreats before the second wave is defeated.",
    "waves": [
      [
        0,
        1,
        2
      ],
      [
        3,
        4
      ]
    ],
    "minions": [
      {
        "id": "rootling",
        "name": "Rootling",
        "sprite": "assets/sprites/clean/rotting_grove_rootling.png",
        "hp": 61,
        "creatureSize": "small",
        "power": {
          "name": "Tangle Bloom",
          "color": 4,
          "cost": 4,
          "duration": 3,
          "effect": "convert",
          "amount": 0,
          "count": 7,
          "colorTo": 4,
          "shape": "cross"
        }
      },
      {
        "id": "sporeling",
        "name": "Sporeling",
        "sprite": "assets/sprites/clean/rotting_grove_sporeling.png",
        "hp": 54,
        "creatureSize": "small",
        "power": {
          "name": "Spore Cough",
          "color": 3,
          "cost": 5,
          "duration": 2,
          "effect": "damage-all",
          "amount": 15,
          "count": 0,
          "colorTo": 0,
          "shape": ""
        }
      },
      {
        "id": "thorncrawler",
        "name": "Thorncrawler",
        "sprite": "assets/sprites/clean/rotting_grove_thorncrawler.png",
        "hp": 83,
        "creatureSize": "medium",
        "power": {
          "name": "Briar Cross",
          "color": 0,
          "cost": 4,
          "duration": 2,
          "effect": "destroy",
          "amount": 0,
          "count": 0,
          "colorTo": 0,
          "shape": "cross"
        }
      },
      {
        "id": "briar-moth",
        "name": "Briar Moth",
        "sprite": "assets/sprites/clean/rotting_grove_briar_moth.png",
        "hp": 48,
        "creatureSize": "small",
        "power": {
          "name": "Flutter Shift",
          "color": 2,
          "cost": 5,
          "duration": 3,
          "effect": "swap",
          "amount": 0,
          "count": 0,
          "colorTo": 0,
          "shape": "cross"
        }
      },
      {
        "id": "rotcap-spitter",
        "name": "Rotcap Spitter",
        "sprite": "assets/sprites/clean/rotting_grove_rotcap_spitter.png",
        "hp": 69,
        "creatureSize": "medium",
        "power": {
          "name": "Rotcap Spores",
          "color": 4,
          "cost": 4,
          "duration": 2,
          "effect": "fortify",
          "amount": 0,
          "count": 3,
          "colorTo": 0,
          "shape": "square"
        }
      }
    ]
  },
  {
    "id": "ashen-covenant",
    "title": "The Ashen Covenant",
    "background": "the-burning-lumbermill",
    "intro": "The burning outposts send skirmishers in two waves. Escape their embers and falling ash.",
    "win": "The Ashen Covenant minion waves have been scattered.",
    "loss": "The party retreats before the second wave is defeated.",
    "waves": [
      [
        0,
        1,
        2
      ],
      [
        3,
        4
      ]
    ],
    "minions": [
      {
        "id": "cinderling",
        "name": "Cinderling",
        "sprite": "assets/sprites/clean/ashen_covenant_cinderling.png",
        "hp": 56,
        "creatureSize": "small",
        "power": {
          "name": "Cinder Pop",
          "color": 0,
          "cost": 4,
          "duration": 3,
          "effect": "damage",
          "amount": 24,
          "count": 0,
          "colorTo": 0,
          "shape": ""
        }
      },
      {
        "id": "ash-hound",
        "name": "Ash Hound",
        "sprite": "assets/sprites/clean/ashen_covenant_ash_hound.png",
        "hp": 77,
        "creatureSize": "medium",
        "power": {
          "name": "Ashen Swipe",
          "color": 0,
          "cost": 5,
          "duration": 2,
          "effect": "destroy",
          "amount": 0,
          "count": 0,
          "colorTo": 0,
          "shape": "row"
        }
      },
      {
        "id": "flame-leech",
        "name": "Flame Leech",
        "sprite": "assets/sprites/clean/ashen_covenant_flame_leech.png",
        "hp": 53,
        "creatureSize": "small",
        "power": {
          "name": "Ember Drain",
          "color": 3,
          "cost": 4,
          "duration": 2,
          "effect": "drain",
          "amount": 9,
          "count": 0,
          "colorTo": 0,
          "shape": ""
        }
      },
      {
        "id": "sootblade",
        "name": "Sootblade",
        "sprite": "assets/sprites/clean/ashen_covenant_sootblade.png",
        "hp": 69,
        "creatureSize": "medium",
        "power": {
          "name": "Smoke Feint",
          "color": 2,
          "cost": 5,
          "duration": 3,
          "effect": "swap",
          "amount": 0,
          "count": 0,
          "colorTo": 0,
          "shape": "cross"
        }
      },
      {
        "id": "coalback",
        "name": "Coalback",
        "sprite": "assets/sprites/clean/ashen_covenant_coalback.png",
        "hp": 88,
        "creatureSize": "medium",
        "power": {
          "name": "Coal Armor",
          "color": 4,
          "cost": 4,
          "duration": 2,
          "effect": "fortify",
          "amount": 0,
          "count": 5,
          "colorTo": 0,
          "shape": "square"
        }
      }
    ]
  },
  {
    "id": "shattered-laboratory",
    "title": "The Shattered Laboratory",
    "background": "research-forgotten-lore",
    "intro": "Loose alchemy and fractured time distort the puzzle board. Survive the living experiments.",
    "win": "The Shattered Laboratory minion waves have been scattered.",
    "loss": "The party retreats before the second wave is defeated.",
    "waves": [
      [
        0,
        1,
        2
      ],
      [
        3,
        4
      ]
    ],
    "minions": [
      {
        "id": "flaskling",
        "name": "Flaskling",
        "sprite": "assets/sprites/clean/shattered_laboratory_flaskling.png",
        "hp": 54,
        "creatureSize": "small",
        "power": {
          "name": "Unstable Reagent",
          "color": 3,
          "cost": 4,
          "duration": 3,
          "effect": "convert",
          "amount": 0,
          "count": 7,
          "colorTo": 3,
          "shape": "square"
        }
      },
      {
        "id": "glitch-mite",
        "name": "Glitch Mite",
        "sprite": "assets/sprites/clean/shattered_laboratory_glitch_mite.png",
        "hp": 51,
        "creatureSize": "small",
        "power": {
          "name": "Reality Skip",
          "color": 2,
          "cost": 5,
          "duration": 2,
          "effect": "rotate",
          "amount": 0,
          "count": 0,
          "colorTo": 0,
          "shape": "square"
        }
      },
      {
        "id": "glassjaw",
        "name": "Glassjaw",
        "sprite": "assets/sprites/clean/shattered_laboratory_glassjaw.png",
        "hp": 70,
        "creatureSize": "medium",
        "power": {
          "name": "Glass Cascade",
          "color": 0,
          "cost": 4,
          "duration": 2,
          "effect": "destroy",
          "amount": 0,
          "count": 0,
          "colorTo": 0,
          "shape": "diagonal"
        }
      },
      {
        "id": "mutagen-slug",
        "name": "Mutagen Slug",
        "sprite": "assets/sprites/clean/shattered_laboratory_mutagen_slug.png",
        "hp": 77,
        "creatureSize": "medium",
        "power": {
          "name": "Mutagen Seep",
          "color": 4,
          "cost": 5,
          "duration": 3,
          "effect": "convert",
          "amount": 0,
          "count": 7,
          "colorTo": 4,
          "shape": "cross"
        }
      },
      {
        "id": "fractureling",
        "name": "Fractureling",
        "sprite": "assets/sprites/clean/shattered_laboratory_fractureling.png",
        "hp": 74,
        "creatureSize": "medium",
        "power": {
          "name": "Fracture Line",
          "color": 6,
          "cost": 4,
          "duration": 2,
          "effect": "destroy",
          "amount": 0,
          "count": 0,
          "colorTo": 0,
          "shape": "column"
        }
      }
    ]
  },
  {
    "id": "iron-brood",
    "title": "The Iron Brood",
    "background": "the-signal-tower",
    "intro": "Clockwork scouts descend from the watchtower. Their gears turn the board against you.",
    "win": "The Iron Brood minion waves have been scattered.",
    "loss": "The party retreats before the second wave is defeated.",
    "waves": [
      [
        0,
        1,
        2
      ],
      [
        3,
        4
      ]
    ],
    "minions": [
      {
        "id": "gearling",
        "name": "Gearling",
        "sprite": "assets/sprites/clean/iron_brood_gearling.png",
        "hp": 61,
        "creatureSize": "small",
        "power": {
          "name": "Gear Rotation",
          "color": 1,
          "cost": 4,
          "duration": 3,
          "effect": "rotate",
          "amount": 0,
          "count": 0,
          "colorTo": 0,
          "shape": "square"
        }
      },
      {
        "id": "rivet-beetle",
        "name": "Rivet Beetle",
        "sprite": "assets/sprites/clean/iron_brood_rivet_beetle.png",
        "hp": 72,
        "creatureSize": "medium",
        "power": {
          "name": "Rivet Plating",
          "color": 4,
          "cost": 5,
          "duration": 2,
          "effect": "fortify",
          "amount": 0,
          "count": 5,
          "colorTo": 0,
          "shape": "cross"
        }
      },
      {
        "id": "scrap-crawler",
        "name": "Scrap Crawler",
        "sprite": "assets/sprites/clean/iron_brood_scrap_crawler.png",
        "hp": 77,
        "creatureSize": "medium",
        "power": {
          "name": "Scrap Collapse",
          "color": 0,
          "cost": 4,
          "duration": 2,
          "effect": "destroy",
          "amount": 0,
          "count": 0,
          "colorTo": 0,
          "shape": "square"
        }
      },
      {
        "id": "needle-wasp",
        "name": "Needle Wasp",
        "sprite": "assets/sprites/clean/iron_brood_needle_wasp.png",
        "hp": 54,
        "creatureSize": "small",
        "power": {
          "name": "Needle Volley",
          "color": 2,
          "cost": 5,
          "duration": 3,
          "effect": "damage-all",
          "amount": 15,
          "count": 0,
          "colorTo": 0,
          "shape": ""
        }
      },
      {
        "id": "sentry-orb",
        "name": "Sentry Orb",
        "sprite": "assets/sprites/clean/iron_brood_sentry_orb.png",
        "hp": 66,
        "creatureSize": "medium",
        "power": {
          "name": "Sentry Suppression",
          "color": 6,
          "cost": 4,
          "duration": 2,
          "effect": "drain",
          "amount": 12,
          "count": 0,
          "colorTo": 0,
          "shape": ""
        }
      }
    ]
  },
  {
    "id": "drowned-hunt",
    "title": "The Drowned Hunt",
    "background": "the-broken-sluice",
    "intro": "The flooded road is haunted by the drowned. Break their grip before the waters close.",
    "win": "The Drowned Hunt minion waves have been scattered.",
    "loss": "The party retreats before the second wave is defeated.",
    "waves": [
      [
        0,
        1,
        2
      ],
      [
        3,
        4
      ]
    ],
    "minions": [
      {
        "id": "mireling",
        "name": "Mireling",
        "sprite": "assets/sprites/clean/drowned_hunt_mireling.png",
        "hp": 64,
        "creatureSize": "medium",
        "power": {
          "name": "Mire Flood",
          "color": 2,
          "cost": 4,
          "duration": 3,
          "effect": "convert",
          "amount": 0,
          "count": 7,
          "colorTo": 2,
          "shape": "cross"
        }
      },
      {
        "id": "drowned-thrall",
        "name": "Drowned Thrall",
        "sprite": "assets/sprites/clean/drowned_hunt_drowned_thrall.png",
        "hp": 82,
        "creatureSize": "medium",
        "power": {
          "name": "Sodden Blow",
          "color": 0,
          "cost": 5,
          "duration": 2,
          "effect": "damage",
          "amount": 27,
          "count": 0,
          "colorTo": 0,
          "shape": ""
        }
      },
      {
        "id": "silt-crawler",
        "name": "Silt Crawler",
        "sprite": "assets/sprites/clean/drowned_hunt_silt_crawler.png",
        "hp": 69,
        "creatureSize": "medium",
        "power": {
          "name": "Silt Shift",
          "color": 1,
          "cost": 4,
          "duration": 2,
          "effect": "shift",
          "amount": 0,
          "count": 0,
          "colorTo": 0,
          "shape": "row"
        }
      },
      {
        "id": "lantern-toad",
        "name": "Lantern Toad",
        "sprite": "assets/sprites/clean/drowned_hunt_lantern_toad.png",
        "hp": 59,
        "creatureSize": "small",
        "power": {
          "name": "Bog-Hop",
          "color": 4,
          "cost": 5,
          "duration": 3,
          "effect": "swap",
          "amount": 0,
          "count": 0,
          "colorTo": 0,
          "shape": "cross"
        }
      },
      {
        "id": "gloom-eel",
        "name": "Gloom Eel",
        "sprite": "assets/sprites/clean/drowned_hunt_gloom_eel.png",
        "hp": 58,
        "creatureSize": "small",
        "power": {
          "name": "Gloom Siphon",
          "color": 3,
          "cost": 4,
          "duration": 2,
          "effect": "drain",
          "amount": 12,
          "count": 0,
          "colorTo": 0,
          "shape": ""
        }
      }
    ]
  },
  {
    "id": "fallen-constellation",
    "title": "The Fallen Constellation",
    "background": "the-signal-tower",
    "intro": "Fragments of a fallen star awaken. Weather two assaults of shifting cosmic creatures.",
    "win": "The Fallen Constellation minion waves have been scattered.",
    "loss": "The party retreats before the second wave is defeated.",
    "waves": [
      [
        0,
        1,
        2
      ],
      [
        3,
        4
      ]
    ],
    "minions": [
      {
        "id": "stardustling",
        "name": "Stardustling",
        "sprite": "assets/sprites/clean/fallen_constellation_stardustling.png",
        "hp": 54,
        "creatureSize": "small",
        "power": {
          "name": "Stardust Fall",
          "color": 6,
          "cost": 4,
          "duration": 3,
          "effect": "convert",
          "amount": 0,
          "count": 7,
          "colorTo": 6,
          "shape": "square"
        }
      },
      {
        "id": "orbit-mite",
        "name": "Orbit Mite",
        "sprite": "assets/sprites/clean/fallen_constellation_orbit_mite.png",
        "hp": 59,
        "creatureSize": "small",
        "power": {
          "name": "Orbital Shuffle",
          "color": 2,
          "cost": 5,
          "duration": 2,
          "effect": "rotate",
          "amount": 0,
          "count": 0,
          "colorTo": 0,
          "shape": "square"
        }
      },
      {
        "id": "eclipse-bat",
        "name": "Eclipse Bat",
        "sprite": "assets/sprites/clean/fallen_constellation_eclipse_bat.png",
        "hp": 64,
        "creatureSize": "medium",
        "power": {
          "name": "Eclipse Pulse",
          "color": 3,
          "cost": 4,
          "duration": 2,
          "effect": "damage-all",
          "amount": 15,
          "count": 0,
          "colorTo": 0,
          "shape": ""
        }
      },
      {
        "id": "comet-hound",
        "name": "Comet Hound",
        "sprite": "assets/sprites/clean/fallen_constellation_comet_hound.png",
        "hp": 83,
        "creatureSize": "medium",
        "power": {
          "name": "Comet Trail",
          "color": 0,
          "cost": 5,
          "duration": 3,
          "effect": "destroy",
          "amount": 0,
          "count": 0,
          "colorTo": 0,
          "shape": "diagonal"
        }
      },
      {
        "id": "void-shard",
        "name": "Void Shard",
        "sprite": "assets/sprites/clean/fallen_constellation_void_shard.png",
        "hp": 69,
        "creatureSize": "medium",
        "power": {
          "name": "Void Hunger",
          "color": 6,
          "cost": 4,
          "duration": 2,
          "effect": "drain",
          "amount": 12,
          "count": 0,
          "colorTo": 0,
          "shape": ""
        }
      }
    ]
  }
];
 const grove=factions[0];
 const storyMinions=grove.minions.map(minion=>({
  ...minion,
  hp:Math.round(minion.hp*0.8),
  power:minion.power.effect==='damage-all'
   ? {...minion.power,amount:24}
   : {...minion.power,impactDamage:32}
 }));
 const [rootling,sporeling,thorncrawler,briarMoth,rotcap]=storyMinions;
 const returning=(id,name,hp,creatureSize,sprite)=>({id,name,hp,creatureSize,sprite:'assets/sprites/clean/'+sprite+'.png',returningPower:id});
 const skirmishers=returning('thornclaw-skirmishers','Thornclaw Skirmishers',110,'small','village_crisis_thornclaw_skirmishers');
 const breaker=returning('thornclaw-breaker','Thornclaw Breaker',170,'medium','village_crisis_thornclaw_breaker');
 const stalker=returning('smoke-stalker','Smoke Stalker',115,'small','scavengers_in_the_smoke_smoke_stalker');
 const hauler=returning('scrap-hauler','Scrap Hauler',160,'small','scavengers_in_the_smoke_scrap_hauler');
 const story={
  title:'The Withering Heart',
  starRank:2,
  previewOnly:true,
  pathId:'withering_heart_01',
  chapter:3,
  requiresFinale:{pathId:'ashes_01',nodeId:'captain'},
  intro:'The Ashen Captain’s fires awakened an ancient fungal corruption. Its roots connect the blighted grove to a heart deep beneath the forest.',
  nodes:[
   {id:'whispers-in-the-wood',title:'Whispers in the Wood',background:'a_wide_panoramic_pixel_art_fantasy_forest_clearin',
    intro:'Follow the first signs of corruption into the woods. Five creatures of the Rotting Grove guard the trail.',
    win:'The minions fall, revealing roots that lead toward an abandoned watchpost.',
    minions:storyMinions,waves:grove.waves},
   {id:'abandoned-watchpost',title:'The Abandoned Watchpost',background:'a_wide_detailed_pixel_art_fantasy_forest_battlegr',pending:'Rootbound Recovery puzzle'},
   {id:'servants-of-the-blight',title:'Servants of the Blight',background:'a_richly_detailed_pixel_art_fantasy_forest_battleg',
    intro:'Thornclaw soldiers guard the fungal network. Watch for burning countdowns and fortified attack tiles.',
    win:'The Thornclaw line breaks, exposing a trail deeper into the fungal network.',
    minions:[rootling,skirmishers,thorncrawler,briarMoth,breaker],waves:[[0,1,2],[3,4]]},
   {id:'hollow-eye',title:'The Hollow Eye',background:'a_richly_detailed_fantasy_pixel_art_style_battlefi',pending:'Sever the Network puzzle'},
   {id:'spore-cathedral',title:'The Spore Cathedral',background:'a_wide_detailed_pixel_art_fantasy_landscape_a_mo',
    intro:'Scavengers shelter under the fungal canopy. Smoke obscures the board, and the second wave brings denser Rotcap spores.',
    win:'The canopy clears, revealing the passage to the Withering Heart.',
    minions:[rootling,stalker,sporeling,hauler,{...rotcap,power:{...rotcap.power,count:6,cost:3,impactDamage:36}}],waves:[[0,1,2],[3,4]],smoke:true},
   {id:'withering-heart',title:'The Withering Heart',background:'a_wide_detailed_pixel_art_fantasy_environment_a',pending:'Germination, Growth, Bloom and Dormancy capstone'}
  ].map(node=>({...node,encounterId:'wave-'+node.id,loss:'The party retreats from the spreading blight.'}))
 };
 const byId=new Map(factions.map(node=>[node.id,node]));
 function findStory(node){return story.nodes.find(entry=>entry.waves&&entry.encounterId===node)||null;}
 function find(node){return typeof node==='string'&&node.startsWith('wave-')?byId.get(node.slice(5))||null:null;}
 function waveFoes(faction,index){
  if(!faction||!Number.isInteger(index)||index<0||index>=faction.waves.length)throw Error('Unknown minion wave');
  return faction.waves[index].map(i=>{
   const m=faction.minions[i];
   return {name:m.name,icon:'⚔️',max:m.hp,hp:m.hp,sandboxSprite:m.sprite,creatureSize:m.creatureSize,...(m.power?{minionPower:m.power}:{returningPower:m.returningPower})};
  });
 }
 function cells(origin,shape){
  const {r,c}=origin;const positions=[];
  if(shape==='row')for(let i=0;i<8;i++)positions.push([r,i]);
  else if(shape==='column')for(let i=0;i<8;i++)positions.push([i,c]);
  else if(shape==='diagonal')for(let d=-3;d<=3;d++)positions.push([r+d,c+d]);
  else if(shape==='square'){const top=Math.max(0,Math.min(5,r-1)),left=Math.max(0,Math.min(5,c-1));for(let y=0;y<3;y++)for(let x=0;x<3;x++)positions.push([top+y,left+x]);}
  else {positions.push([r,c]);for(let d=1;d<=2;d++)positions.push([r-d,c],[r+d,c],[r,c-d],[r,c+d]);}
  return positions.filter(([row,col])=>row>=0&&row<8&&col>=0&&col<8);
 }
 function passiveEnergy(foes,energy,cap=20){
  const added=Array(7).fill(0);
  for(const foe of foes)if(foe.hp>0&&foe.minionPower){
   const color=foe.minionPower.color;
   if(energy[color]<cap){energy[color]++;added[color]++;}
  }
  return added;
 }
 function matchScore(foes,energy,matched){
 const colors=new Set(foes.filter(f=>f.hp>0&&f.minionPower&&energy[f.minionPower.color]<f.minionPower.cost).map(f=>f.minionPower.color));
 return matched.reduce((score,t)=>score+(colors.has(t.v)?8:0)-(t.minionCountdown?12:0),0);
 }
 function describe(power,labels){
 const effect=describeEffect(power,labels);
 return power.impactDamage?'Deals '+power.impactDamage+' raw damage to the frontline hero. '+effect:effect;
 }
 function describeEffect(power,labels){
 const shape=power.shape==='square'?'3×3 square':power.shape==='cross'?'radius-two cross':power.shape==='diagonal'?'seven-cell diagonal':power.shape;
 switch(power.effect){
 case 'damage':return 'Deals '+power.amount+' raw damage to the frontline hero.';
 case 'damage-all':return 'Deals '+power.amount+' raw damage to each targetable hero.';
 case 'drain':return 'Removes up to '+power.amount+' energy from your fullest resource pool.';
 case 'destroy':return 'Destroys eligible ordinary tiles in a '+shape+'; resulting matches benefit the enemy.';
 case 'convert':return 'Changes up to '+power.count+' ordinary tiles in a '+shape+' to '+labels[power.colorTo]+'; resulting matches benefit the enemy.';
 case 'fortify':return 'Fortifies up to '+power.count+' ordinary tiles in a '+shape+'.';
 case 'rotate':return 'Rotates eligible ordinary tiles in a 3×3 square clockwise; resulting matches benefit the enemy.';
 case 'swap':return 'Swaps up to three adjacent pairs in a radius-two cross; resulting matches benefit the enemy.';
 case 'shift':return 'Shifts eligible ordinary tiles in the row one position right; resulting matches benefit the enemy.';
 default:return 'Unknown countdown effect.';
 }
 }
 return Object.freeze({path,factions,story,find,findStory,waveFoes,cells,passiveEnergy,matchScore,describe});
});
