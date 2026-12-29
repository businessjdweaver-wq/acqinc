(function(root){
 'use strict';
 const catalog=root.RQCharacterCatalog||require('./character-catalog.js');
 const stars=root.RQThreeStar||require('./content/three-star-roster.js');
 const waves=root.RQMinionWaves||require('./minion-waves.js');
 const heroes=catalog.characters;
 // Match the combat HUD's resource glyphs and catalog palette; gray is support-only.
 const resourceGlyphs=['◆','✦','●','⬟','▲','■','◇'];
 const resourceColors=[0,1,2,3,4,6];
 const guestMember=id=>({archetype:id,level:200,powers:[0,1,2],powerLevels:[4,4,4]});
 function colorCoverage(team){
  const counts=resourceColors.map(()=>0),seen=new Set();
  for(const m of team){
   if(!m)continue;
   const id=Number(m.archetype),hero=heroes[id];
   if(!hero||seen.has(id))continue;
   seen.add(id);
   const spendable=new Set();
   for(const slot of m.powers||[]){
    if(!Number.isInteger(slot))continue;
    const p=hero.powers[slot];
    if(!p||p[2]<=0)continue; // Passive powers do not spend energy.
    const rank=Math.max(1,Math.min(4,Math.floor(m.powerLevels?.[slot])||1));
    const cost=p[5]?.costs?.[rank-1]??p[5]?.cost?.[rank-1]??p[2];
    if(cost>0)spendable.add(p[1]);
   }
   resourceColors.forEach((color,i)=>{if(spendable.has(color))counts[i]++;});
  }
  return resourceColors.map((color,i)=>({color,count:counts[i]}));
 }
 function renderCoverage(host,team){
  const coverage=colorCoverage(team);
  const covered=coverage.filter(({count})=>count>0).length;
  host.innerHTML='<b>Party color coverage · '+covered+'/6</b>'+
   '<div style="display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:4px;text-align:center">'+
   coverage.map(({color,count})=>{
    const label=catalog.tileColorNames[color],people=count===1?'character':'characters';
    return '<div title="'+label+': '+count+' selected '+people+' can spend this resource" aria-label="'+label+': '+count+' '+people+'" style="min-width:0;padding:5px 0;border:1px solid #647c94;border-radius:7px;opacity:'+(count?1:0.48)+'">'+
     '<div style="font-size:20px;font-weight:bold;color:'+catalog.tileColors[color]+'">'+resourceGlyphs[color]+' <span style="color:inherit">'+count+'</span></div>'+
     '<small style="font-size:11px;text-transform:capitalize">'+label+'</small></div>';
   }).join('')+'</div>';
 }
 const scenes=['bring-in-the-harvest','research-forgotten-lore','bargain-at-the-general-store',
  'clear-the-granary-rats','the-thornclaw-raid','scavengers-in-the-smoke','the-signal-tower',
  'the-ashen-grove','the-broken-sluice','the-burning-lumbermill'];
 const pick=(pool,rng)=>pool[Math.floor(rng()*pool.length)];
 function guest(roster,rng=Math.random){
  const owned=new Set(roster.map(m=>Number(m.archetype)));
  const all=heroes.flatMap((h,i)=>h.starTier===3?[i]:[]);
  const missing=all.filter(i=>!owned.has(i));
  return pick(missing.length?missing:all,rng);
 }
 function build(id,companions){
  const team=[guestMember(id),...companions];
  if(heroes[id]?.starTier!==3||team.length!==3||new Set(team.map(m=>Number(m.archetype))).size!==3)
   throw Error('Select two different companions.');
  return team.map(m=>{
   const archetype=Number(m.archetype),h=heroes[archetype];
   if(!Number.isInteger(archetype)||!h)throw Error('Unknown character.');
   const level=Math.max(catalog.characterBaseLevel(archetype),Math.min(catalog.characterLevelCap(archetype),Math.floor(m.level)||0));
   const powers=[...new Set(m.powers||[])].filter(j=>Number.isInteger(j)&&h.powers[j]).slice(0,3);
   const powerLevels=h.powers.map((_,j)=>Math.max(1,Math.min(4,Math.floor(m.powerLevels?.[j])||1)));
   const max=h.starTier===3?stars.hpAt(h.max,level):catalog.characterMaxHp(h,archetype,level);
   return {archetype,level,powers,powerLevels,max};
  });
 }
 // HP-equivalent budget: six turns of three-tile matches and a mastery allowance.
 function rating(team){
  const strengths=team.map(m=>catalog.characterCombatStrengths(heroes[m.archetype],m));
  const colors=catalog.tileColorNames.map((_,i)=>Math.max(...strengths.map(s=>s[i])));
  const match=Math.round(colors.reduce((a,b)=>a+b,0)/6);
  return 18*match+team.reduce((sum,m)=>sum+m.max+m.powers.reduce((a,j)=>a+8*m.powerLevels[j],0),0);
 }
 function encounter(team,registry,engine,rng=Math.random){
  const score=rating(team);
  const mastery=Math.max(1,Math.min(4,Math.round((score-400)/250)));
  const matchDamage=Math.max(3,Math.round(score/190));
  const pool=new Map();
  for(const record of registry.enemyParties.values()){
   if(record.ai!=='monster')continue;
   for(const foe of engine.resolveMonsterParty(record,mastery).foes)pool.set(foe.name,foe);
  }
  for(const f of [...waves.factions,...waves.story.nodes.filter(n=>n.waves)]){
   f.waves.forEach((_,i)=>waves.waveFoes(f,i).forEach(foe=>pool.set(foe.name,foe)));
  }
  const options=[...pool.values()],chosen=[];
  while(chosen.length<3)chosen.push(options.splice(Math.floor(rng()*options.length),1)[0]);
  const abilityCost=chosen.reduce((n,f)=>n+8*(f.sandboxPowers?.length?mastery*f.sandboxPowers.length:1),0);
  const hpBudget=score-18*matchDamage-abilityCost;
  const weight=chosen.reduce((n,f)=>n+f.max,0);
  let remaining=hpBudget;
  const foes=chosen.map((f,i)=>{
   const max=i===2?remaining:Math.round(hpBudget*f.max/weight);
   remaining-=max;
   return {...f,max,hp:max};
  });
  return {id:'random',ai:'monster',name:'Random encounter · '+score+' vs '+score,
   foes,matchDamage,abilityCost,background:pick(scenes,rng)};
 }
 function params(team){
  return new URLSearchParams({sandbox:'1',sandboxTier:'3',adventureNode:'merchant',
   party:team.map(m=>m.archetype).join(','),characterLevels:team.map(m=>m.level).join(','),
   guestRun:JSON.stringify(team.slice(1).map(({archetype,level,powers,powerLevels})=>({archetype,level,powers,powerLevels})))});
 }
 function show(host,roster,launch,back){
  const id=guest(roster),hero=heroes[id];
  host.innerHTML='<div style="display:grid;gap:12px;padding:14px;border:1px solid #647c94;border-radius:12px"><strong></strong><img style="height:132px;max-width:100%;margin:auto;image-rendering:pixelated"><div></div><select aria-label="First companion"></select><select aria-label="Second companion"></select><section class="rq-party-color-coverage" aria-live="polite" style="display:grid;gap:5px"></section><output></output><button disabled>Start encounter</button><button class="secondary">Roll another guest</button><button class="secondary">Back to map</button></div>';
  host.querySelector('strong').textContent='Guest ★★★ · '+hero.name;
  const img=host.querySelector('img');
  img.src=RQRelease.url(hero.sandboxSprite);img.alt=hero.name;
  host.querySelector('img + div').textContent=hero.powers.map(p=>p[0]+' L4').join(' · ');
  const choices=roster.filter(m=>heroes[Number(m.archetype)]&&Number(m.archetype)!==id);
  const [start,roll,cancel]=host.querySelectorAll('button');
  const selects=[...host.querySelectorAll('select')],output=host.querySelector('output');
  const coverage=host.querySelector('.rq-party-color-coverage');
  const selected=()=>selects.map(s=>choices[s.value]);
  function update(){
   selects.forEach((s,i)=>{
    const other=selected()[1-i];
    [...s.options].slice(1).forEach((o,j)=>o.disabled=!!other&&Number(other.archetype)===Number(choices[j].archetype));
   });
   renderCoverage(coverage,[guestMember(id),...selected()]);
   start.disabled=true;
   output.textContent=new Set(choices.map(m=>Number(m.archetype))).size<2?'Two different recruits are required.':'Choose two recruits of any rank.';
   if(selected().every(Boolean)){
    const team=build(id,selected());
    output.textContent='Party challenge '+rating(team)+' · Enemies will match this score.';
    start.disabled=false;
   }
  }
  selects.forEach((s,i)=>{
   s.style.cssText='width:100%;min-width:0;padding:10px;font-size:16px';
   s.add(new Option('Companion '+(i+1),''));
   choices.forEach((m,j)=>{
    const h=heroes[m.archetype];
    s.add(new Option('★'.repeat(h.starTier)+' '+(m.name||h.name)+' · Lv '+m.level,j));
   });
   s.onchange=update;
  });
  update();
  start.onclick=()=>launch(params(build(id,selected())));
  roll.onclick=()=>show(host,roster,launch,back);
  cancel.onclick=back;
 }
 const api={guest,build,rating,encounter,params,show,colorCoverage};
 if(typeof module!=='undefined')module.exports=api;
 else root.RQRandomizer=api;
})(globalThis);
