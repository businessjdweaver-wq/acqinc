(function (root) {
  'use strict';

  const catalog = root.RQCharacterCatalog;
  const { planRegistry, loadRegistry, approvedSpritePaths, creatureSizeMetadata } = root.RQContentRegistry;

  const threeStarPresets = ['three-star-siege','three-star-hunt','three-star-storm'];
  const presetSources = ['sandbox-iron-brood','sandbox-drowned-hunt','sandbox-fallen-constellation'];
  const presetTitles = ['Three-star · Siege Line','Three-star · Veiled Hunt','Three-star · Thunder Court'];

  // Temporary, sandbox-only artwork previews. Leave canonical roster and assets intact.
  const artworkPreviews = new Map([
    ['nacre-of-reeds','assets/sprites/three-star/rqv2-nacre-of-reeds-compact-88-preview-idle.png'],
    ['cress','assets/sprites/three-star/rqv2-cress-compact-88-preview-idle.png'],
    ['soma','assets/sprites/three-star/rqv2-soma-compact-88-preview-idle.png'],
    ['latch','assets/sprites/three-star/rqv2-latch-compact-88-preview-idle.png'],
    ['hale','assets/sprites/three-star/rqv2-hale-compact-56-preview-idle.png'],
    ['juniper','assets/sprites/three-star/rqv2-juniper-compact-88-preview-idle.png'],
    ['yarrow','assets/sprites/three-star/rqv2-yarrow-compact-88-preview-idle.png'],
    ['vesper','assets/sprites/three-star/rqv2-vesper-compact-88-preview-idle.png'],
    ['ossa','assets/sprites/three-star/rqv2-ossa-compact-88-preview-idle.png'],
    ['bramblemane','assets/sprites/three-star/rqv2-bramblemane-compact-88-preview-idle.png'],
    ['kesh','assets/sprites/three-star/rqv2-kesh-compact-60-preview-idle.png'],
    ['gannet','assets/sprites/three-star/rqv2-gannet-compact-88-preview-idle.png'],
    ['wren','assets/sprites/three-star/rqv2-wren-compact-61-preview-idle.png'],
    ['umber','assets/sprites/three-star/rqv2-umber-compact-88-preview-idle.png'],
    ['tamar','assets/sprites/three-star/rqv2-tamar-compact-89-preview-idle.png'],
    ['dorrin','assets/sprites/three-star/rqv2-dorrin-compact-87-preview-idle.png'],
    ['zuri','assets/sprites/three-star/rqv2-zuri-compact-91-preview-idle.png'],
    ['rell','assets/sprites/three-star/rqv2-rell-compact-90-preview-idle.png'],
    ['puddlewick','assets/sprites/three-star/rqv2-puddlewick-compact-86-preview-idle.png'],
    ['fen','assets/sprites/three-star/rqv2-fen-compact-100-preview-idle.png']
  ]);
  function threeStarHeroes({previewArtwork=false,previewNacre=false}={}) {
    return new Map(root.RQThreeStar.roster.map(record => {
      const hero = root.RQThreeStar.character(record,catalog.tileColorNames);
      if ((previewArtwork || (previewNacre && record.id === 'nacre-of-reeds')) && artworkPreviews.has(record.id)) hero.sandboxSprite = artworkPreviews.get(record.id);
      // The sandbox is evaluating Kesh as small alongside Hale and Wren.
      if (previewArtwork && record.id === 'kesh') hero.creatureSize = 'small';
      return [record.id,hero];
    }));
  }

  function describeThreeStar(power,level,mastery) {
    if(power[4]==='modular-three-star')return describeModular(power,mastery);
    const numeric = power[5].effects.find(([kind,base]) =>
      typeof base === 'number' && ['hit','splash','split','heal','phantom','ward','intercept','mark','dazzle','ash','defense','repair'].includes(kind));
    if (power[5].effects[0][0] === 'phantom') {
      const hp = root.RQThreeStar.output(power[5].effects[0][1],level,mastery);
      const counter = root.RQThreeStar.output([0,10,20,30][mastery-1],level,1);
      return 'Summon a shared Steel Badger barrier with ' + hp + ' HP. ' +
        (counter ? 'Retaliates for ' + counter + ' damage each time it absorbs damage.' : 'Retaliation unlocks at mastery 2.');
    }
    return power[3] + (numeric ? ' Scaled primary value: ' + root.RQThreeStar.output(numeric[1],level,mastery) + '.' : '');
  }

  function threeStarEnemyPower(power) {
    if (!power) return power;
    const damageKeys = ['damage','impactDamage','retaliation','heal','baseDamage','bonusDamage','finish','startDamage'];
    const correction = value => Math.round(value * 1.875);
    const copy = { ...power };
    for (const key of damageKeys) if (typeof copy[key] === 'number') copy[key] = correction(copy[key]);
    if (['damage','heal','damage-all','heal-all','countdown','ranked-strike','shove-strike','radiant-strike','psychic-blade','siphon','salvage-special','corvin-traps','chowmp','constellation'].includes(copy.effect) &&
        typeof copy.amount === 'number') copy.amount = correction(copy.amount);
    if (copy.effects) copy.effects = copy.effects.map(threeStarEnemyPower);
    if (copy.levels) copy.levels = copy.levels.map(level => threeStarEnemyPower({ ...level, effect: copy.effect }));
    return copy;
  }

  async function readJson(path) {
    const response = await fetch(root.RQRelease.url(path), { redirect: 'error' });
    if (!response.ok) throw new Error(path + ' returned HTTP ' + response.status);
    return response.json();
  }

  async function load({includeModular=false}={}) {
    const [manifest, legacyIds, roster] = await Promise.all([
      readJson('content/registry.json'),
      readJson('content/legacy-character-ids.json'),
      readJson('assets/sprites/roster-manifest.json')
    ]);
    const paths = planRegistry(manifest, legacyIds);
    const data = new Map(await Promise.all(paths.map(async ({ path }) =>
      [path, await readJson('content/' + path)])));
    const sprites = approvedSpritePaths(roster, legacyIds);
    const records = loadRegistry(manifest, path => data.get(path), sprites, legacyIds);
    const heroes = new Map();
    const enemyParties = new Map();
    const encounters = new Map();
    const magicItems = new Map();
    for (const record of records.values()) {
      if (record.kind === 'character' && record.rarity === 2) {
        heroes.set(record.id, combatTemplate(record, sprites.get(record.spriteId)));
      }
      if (record.kind === 'encounter') encounters.set(record.id, record);
      if (record.kind === 'magic-item') magicItems.set(record.id, record);
      if (record.kind === 'enemy-party') {
        enemyParties.set(record.id, {
          ...record,
          foes: record.combatants.map(enemy => ({
            ...creatureSizeMetadata(enemy),
            name: enemy.name, max: enemy.hp, icon: record.ai === 'monster' ? '⚔️' : '🪙',
            sandboxSprite: sprites.get(enemy.spriteId), sandboxPower: enemy.power, sandboxPowers: enemy.powers || (record.ai === 'monster' ? [enemy.power] : undefined)
          }))
        });
      }
    }
    if (root.RQThreeStar) {
      for (const [id,hero] of threeStarHeroes({previewArtwork:includeModular})) heroes.set(id,hero);
      for (const [index,id] of threeStarPresets.entries()) {
        const source = enemyParties.get(presetSources[index]);
        if (!source) continue;
        enemyParties.set(id, {
          ...source,id,name:presetTitles[index],foes:source.foes.map(foe => ({
            ...foe,max:Math.round(foe.max*2.5),sandboxPower:threeStarEnemyPower(foe.sandboxPower),
            sandboxPowers:[...foe.sandboxPowers?.map(threeStarEnemyPower)||[],
              ...(index===0&&foe===source.foes[0]?[{name:'Siege Charge',effect:'countdown',color:4,cost:6,duration:2,amount:69}]:[]),
              ...(index===2&&foe===source.foes[1]?[{name:'Thunderclap',effect:'damage-all',color:1,cost:6,amount:34}]:[])]
          }))
        });
      }
    }
    let draftContext=null,draftError='',drafts=new Map(),publishedDrafts=new Map(),publishedDraftError='';
    if(includeModular){
      draftContext=root.RQModularDrafts.context(heroes,legacyIds,records);
      try{
        const rows=root.RQModularDrafts.validate(await readJson('content/three-star-redesign-drafts.json'),draftContext);
        await root.RQModularDrafts.verifySprites(rows,draftContext,checkDraftSprite);
        publishedDrafts=root.RQModularDrafts.templates(rows,draftContext,catalog.tileColorNames);
        for(const [id,hero] of publishedDrafts){
          hero.name=hero.name.replace(/^Draft · /,'Redesign · ');
          hero.creatureSize=heroes.get(hero.spriteKey)?.creatureSize??hero.creatureSize;
          heroes.set(id,hero);
          draftContext.reserved.add(id);
        }
      }catch(error){publishedDraftError=error.message;}
      try{
        const rows=root.RQModularDrafts.read(root.localStorage,draftContext);
        await root.RQModularDrafts.verifySprites(rows,draftContext,checkDraftSprite);
        drafts=root.RQModularDrafts.templates(rows,draftContext,catalog.tileColorNames);
        for(const [id,hero] of drafts){
          hero.creatureSize=heroes.get(hero.spriteKey)?.creatureSize??hero.creatureSize;
          heroes.set(id,hero);
        }
      }catch(error){draftError=error.message;}
    }
    return { heroes, enemyParties, encounters, magicItems, draftContext, draftError, drafts, publishedDrafts, publishedDraftError };

  }

  async function checkDraftSprite(path){
    try{
      const response=await fetch(root.RQRelease.url(path),{method:'HEAD',redirect:'error'});
      return response.ok&&/^image\/png(?:;|$)/i.test(response.headers.get('Content-Type')||'');
    }catch{return false;}
  }
  // Shared, mastery-specific player-facing descriptions for every registered
  // modular component. Never expose authoring JSON in combat or the picker.
  function describeModularEffect(e){
    const targets={self:'yourself',selectedAlly:'a chosen ally',mostWoundedAlly:'the most wounded ally',
      mostWoundedAllies:'the '+e.count+' most wounded allies',allLivingAllies:'each living ally',
      frontEnemy:'the front enemy',selectedEnemy:'a chosen enemy',allEnemies:'each living enemy',
      rankEnemy:'the enemy in rank '+e.rank,firstFallenAlly:'the first fallen ally'};
    const target=t=>targets[t];
    const defense=b=>b?' (bypasses Defense tiles)':'';
    const owner=o=>o==='ally'?'friendly':'enemy';
    const plural=(n,s)=>n+' '+s+(n===1?'':'s');
    const reward=(r,variable)=>{
      if(r.kind==='createSpecials')return 'create 1 friendly '+r.special+' tile per '+r.pointsPerTile+' energy (up to '+r.maxTiles+', strength '+r.strength+') on random eligible ordinary tiles';
      const unit=r.kind==='damage'?' damage':' HP';
      const value=variable?(r.baseAmount?r.baseAmount+unit+' plus ':'')+r.perPoint+unit+' per energy point (maximum '+r.cap+')':r.amount+unit;
      return (r.kind==='damage'?'deal ':'restore ')+value+' to '+target(r.target)+defense(r.bypassDefense);
    };
    const pools=()=>{
      const n=e.poolCount;
      if(e.selection==='specified')return e.colors.slice(0,n).join(', ')+' energy '+(n===1?'pool':'pools');
      const limit=e.colors.length===6?'':' among '+e.colors.join(', ');
      return 'the '+(n===1?e.selection+' pool':n+' '+e.selection+' pools')+limit;
    };
    const place=e.placement==='random'?'a random ordinary tile':'a chosen ordinary tile';
    const duration=' for '+plural(e.duration,'enemy turn');
    const tile=()=>{
      const f=e.filter;
      let description=f.tileKind==='ordinary'?'ordinary tiles':f.special!=='any'?(f.special==='attackOrDefense'?'Attack and Defense':f.special)+' tiles':f.tileKind==='special'||f.owner!=='any'?'special tiles':'tiles';
      if(f.owner!=='any')description=owner(f.owner)+' '+description;
      const flags=[];
      if(!f.includeLocked)flags.push('unlocked');
      if(!f.includeFortified)flags.push('unfortified');
      return 'eligible '+(flags.length?flags.join(', ')+' ':'')+description;
    };
    const footprint=()=> ' in a '+e.pattern.offsets.length+'-tile pattern around '+plural(e.pattern.centers,e.pattern.center==='selected'?'chosen center':'random center');
    const board=(verb,detail='')=>verb+' '+tile()+footprint()+detail+'.';
    switch(e.component){
      case 'destroyTiles':return board('Destroy',(e.includeEnemyInvisibility?', including enemy invisibility anchors':'')+(e.includeEnemyCountdown?', including eligible enemy countdowns':'')+(e.includeLinked?', including linked enemy Attack and Defense tiles':'')+(e.collectResources?', collecting resources':', without collecting resources from the destroyed tiles')+(e.resolveMatches?'; resolve resulting matches':'; no match cascades'));
      case 'seedColor':return 'Automatically turn up to '+e.count+' eligible ordinary tiles '+e.color+' without forming any matches. Favors future matching opportunities; no immediate energy or damage.';
      case 'transformTiles':return board('Turn',' '+e.color+(e.filter.includeLocked||e.filter.includeFortified?'; conversion preserves existing locks and fortifications':'')+(e.resolveMatches?'; resolve resulting matches':'; no match cascades'));
      case 'lockSelectedTiles':return 'Bind up to '+e.count+' chosen ordinary tiles with '+(e.lockStyle==='chains'?'sacred chains':'locks')+'. A match or destruction breaks the lock and leaves the tile in play.';
      case 'lockTiles':return board(e.lockStyle==='stone'?'Seal in stone':'Lock',(e.includeLinked?' including linked enemy Attack and Defense tiles':'')+(e.includeEnemyCountdown?' and enemy countdowns':'')+'. Locked tiles stay in place and their effects pause until unlocked or hit');
      case 'unlockTiles':return board('Unlock',e.energyReward?'; gain '+e.energyReward.perTile+' '+e.energyReward.color+' energy per tile actually unlocked':'');
      case 'fortifyTiles':return board('Fortify');
      case 'amplifySpecials':return board('Strengthen',' by '+e.amount)+(e.charm?' Also charm up to '+e.charm.count+' eligible unlocked, unfortified enemy '+e.filter.special+' tiles in the same pattern into friendly ownership at their original strength. Either effect suffices.':'');
      case 'dampenSpecials':return board('Weaken',' by '+e.amount+(e.includeLinked?' (including enemy-linked tiles)':''));
      case 'createSpecials':return board('Convert',' into '+owner(e.owner)+' '+(e.fortified?'fortified ':'')+e.special+' tiles '+(e.special==='energy'?'(3 energy per match)':'(strength '+e.strength+')'));
      case 'flipSpecials':return board('Convert',' to '+owner(e.owner)+' ownership (Attack and Defense only'+(e.includeLinked?'; includes enemy-linked tiles, retaining strength and removing the link':'')+')')+(e.create?' Also create up to '+e.create.count+' friendly '+e.filter.special+' tiles (strength '+e.create.strength+') on eligible ordinary tiles in the same pattern, even if no enemy specials are present.':'');
      case 'damage':return 'Deal '+e.amount+' damage to '+target(e.target)+defense(e.bypassDefense)+'.';
      case 'rearDamage':return 'Strike the rearmost living enemy for '+e.amounts.map((amount,i)=>amount+' at rank '+(i+1)).join(', ')+' damage'+defense(e.bypassDefense)+'.';
      case 'rankedDamage':return 'Deal '+e.amounts.map((amount,i)=>amount+' to enemy rank '+(i+1)).join(', ')+' in damage'+defense(e.bypassDefense)+'.';
      case 'heal':return 'Restore up to '+e.amount+' HP to '+target(e.target)+'.'+(e.retribution?' Deal '+e.retribution.percent+'% of actual HP restored (rounded down) as damage to a chosen enemy'+defense(e.retribution.bypassDefense)+'.':'');
      case 'revive':return 'Revive '+(e.target==='selectedAlly'?'a chosen fallen ally':target(e.target))+' with up to '+e.amount+' HP.';
      case 'swapTiles':if(e.hop)return 'Hop any movable combat tile, even locked or fortified, to an eligible unlocked tile 2–'+e.maxDistance+' spaces away. If the moved tile matches, destroy it outright; otherwise its lock remains. Does not consume the normal move.';return 'Choose two eligible unlocked, unfortified tiles '+(e.geometry==='orthogonal'?'in the same row or column ':'')+'up to '+e.maxDistance+' spaces apart. Exchange them and resolve matches without consuming the normal move.';
      case 'matchStrike':return 'Prepare radiant damage: on your next successful regular move, deal '+e.perMatch+' damage per match group, including cascades, to the front enemy (maximum '+e.cap+' before defense). Power-generated matches do not count.';
      case 'flight':return 'Take flight for '+plural(e.duration,'enemy turn')+'. Ordinary enemy match attacks bypass this hero; powers, projectiles, traps and area damage still hit.';
      case 'stun':return 'Stun '+target(e.target)+(e.target==='selectedEnemy'?' (rank 1–'+e.maxRank+')':'')+' for '+plural(e.rounds,'enemy turn')+'.';
      case 'generateEnergy':return 'Gain '+e.perPool+' energy in '+pools()+(e.poolCount>1?' (each)':'')+'.';
      case 'transferEnergy':return 'Steal '+(e.percent!==undefined?e.percent+'% of the energy':'up to '+e.perPool+' energy')+' from each of the enemy’s '+pools().replace(/^the /,'')+' into matching friendly pools.';
      case 'convertEnergy':return 'Spend an additional '+e.spend+' '+e.fromColor+' energy to gain '+e.gain+' '+e.toColor+' energy.';
      case 'resourceDrain':return 'Drain '+(e.mode==='percent'?e.amount+'%': 'up to '+e.amount+' energy')+' from each of the enemy’s '+pools().replace(/^the /,'')+' (maximum '+e.cap+' total'+(e.minPerPool?', minimum '+e.minPerPool+' per nonempty pool':'')+(e.roundUp?', rounded up per nonempty pool':'')+').'+(e.reward?' Based on actual energy drained, '+reward(e.reward,true)+'.':'');
      case 'resourceImpact':return 'Count energy in '+(e.poolOwner==='ally'?'your ':'the enemy’s ')+pools().replace(/^the /,'')+(e.reward.kind==='createSpecials'?' after paying the activation cost, without spending any further energy. Then ':' without spending it. Then ')+reward(e.reward,true)+'.';
      case 'formationMove':return 'Swap '+target(e.target)+' with the living character in '+(e.rank==='chosen'?'a chosen rank':'rank '+e.rank)+'.'+(e.healAmount?' Restore up to '+e.healAmount+' HP to the moved ally.':'')+(e.sustainIvory?' Hold the enemy at that rank for '+e.sustainIvory+' white energy per additional round; release if unpaid or Ossa is knocked out.':'')+(e.fallbackStunRounds?' If no legal swap exists, stun the intended enemy for '+e.fallbackStunRounds+' enemy turn(s) instead.':'');
      case 'extendCountdown':return 'Extend a hostile countdown by up to '+plural(e.ticks,'tick')+' (maximum '+e.maxRemaining+' remaining).';
      case 'counterspell':return 'Place a '+e.color+' '+(e.fortified?'fortified ':'')+'Watcher on '+place+'. Cancels the first enemy power each enemy turn while it survives.';
      case 'trap':return 'Set up to '+plural(e.count||1,'concealed trap')+' on '+(e.placement==='selected'?'chosen eligible tiles':'random eligible tiles')+ (e.duration===null?' (persists until triggered or removed)':duration)+'. When each is matched by an enemy, '+(e.effect.kind==='damageAndDrain'?'deal '+e.effect.damage+' damage and drain up to '+e.effect.drain+' energy from its fullest color pool':e.effect.kind==='damage'?'deal '+e.effect.amount+' damage':'drain up to '+e.effect.amount+' '+e.effect.color+' enemy energy')+'. '+(e.effect.playerMatchDamage?'When you match it, deal '+e.effect.playerMatchDamage+' damage to the front enemy, without draining energy. ':'')+'Maximum '+plural(e.maxActive,'active trap')+'.';
      case 'mitigate':return 'Place a ward on '+place+duration+'. Absorb up to '+e.amount+' damage per '+(e.singleOnly?'single-target ':'')+'hit on '+target(e.target)+' for '+plural(e.hits,'hit')+'.';
      case 'intercept':return 'Place an interception anchor on '+place+duration+'. Redirect the next single-target hit on a chosen other ally to yourself, blocking up to '+e.amount+' damage.';
      case 'invisibility':return 'Place a spectral veil on '+place+duration+'. '+target(e.target)+' has a '+e.chance+'% chance to evade each incoming non-fixed enemy attack without changing rank. Matching or removing the veil ends invisibility.';
      case 'evasion':return (e.healAmount?'Restore up to '+e.healAmount+' HP to '+target(e.target)+'. ':'')+'Place an evasion anchor on '+place+duration+'. Redirect one single-target hit on '+target(e.target)+' to another eligible ally.';
      case 'summon':return 'Place a '+(e.fortified?'fortified ':'')+(e.appearance==='construct'?'construct defender':'phantom barrier')+' on '+place+' with '+e.hp+' HP'+duration+'. Absorbs incoming damage'+(e.retaliate?' and retaliates for '+e.retaliate+' damage when hit':'')+'.';
      case 'shareDamage':return 'Place a link on '+place+duration+'. Reduce incoming damage by '+e.reduction+'% and distribute the rest among conscious allies.';
      case 'countdown':return 'Place a countdown on '+place+'. '+(e.timing==='expiry'?'After '+plural(e.duration,'enemy turn'):'Each enemy turn for '+plural(e.duration,'turn'))+', '+reward(e.reward)+'.';
      case 'deepTentacles':return 'Collect 1 matching-color energy on contact with each energy tile, replacing its energy icon without destroying the tile. Create '+e.count+' black tentacles along the bottom row. Each round deal '+e.damagePerTile+' crushing damage per surviving segment to the front enemy, then spread upward one row (maximum '+e.maxRows+' rows, '+(e.count*e.maxRows*e.damagePerTile)+' damage per round). Lock hostile Attack, Defense and countdown tiles on contact, even through fortification. Matching a segment stops that column growing. Recasting replaces the field; knockout clears it.';
      case 'tileNetwork':return 'Place '+e.count+' '+(e.placement==='selected'?'chosen':'random')+' ordinary-tile anchors'+duration+'. Each enemy turn, '+reward(e.reward)+' at full strength, reduced in proportion to surviving unlocked anchors.';
      case 'transformation':return 'Choose '+e.color+' ordinary tile as a transformation anchor for '+plural(e.duration,'enemy turn')+'. Grow to '+e.scalePercent+'% size and increase personal match damage by '+e.damagePercent+'%. Matching or removing the anchor ends the form; locks suppress it.';
      case 'refillBias':return 'Place an anchor on '+place+duration+'. New tiles have a '+e.chance+'% chance to refill as '+e.color+'.';
      default:throw Error('Unsupported modular power preview: '+e.component);
    }
  }
  function describeModular(power,mastery,airborne=null){
    const level=power[5].modularLevels[mastery-1];
    const passives=(level.passives||[]).map(p=>{
      if(p.component==='criticalGuard')return 'Passive · While this hero is conscious and equipped with this power, living allies below '+p.thresholdPercent+'% HP take up to '+p.amount+' less damage from each enemy hit. Strongest guard applies; no energy spent.';
      throw Error('Unsupported modular passive: '+p.component);
    });
    const alternate=level.airborneEffects;
    if(alternate&&airborne===true)return ['Airborne bonus active:',...alternate.map(describeModularEffect),...passives].join(' ');
    return [...level.effects.map(describeModularEffect),...(level.transformedPower?['While transformed: '+level.transformedPower.name+' · '+level.transformedPower.cost+' energy.',...level.transformedPower.effects.map(describeModularEffect)]:[]),...(alternate?['While airborne:',...alternate.map(describeModularEffect)]:[]),...passives].join(' ');
  }
  function modularPatternPreview(power,mastery){
    const patterns=power[5].modularLevels[mastery-1].effects.filter(e=>e.pattern);
    return patterns.map(e=>{
      const p=e.pattern,offsets=p.offsets;
      const xs=offsets.map(t=>t.x),ys=offsets.map(t=>t.y),left=Math.min(0,...xs),right=Math.max(0,...xs),top=Math.min(0,...ys),bottom=Math.max(0,...ys);
      const affected=new Set(offsets.map(t=>t.x+','+t.y));
      let cells='';
      for(let y=top;y<=bottom;y++)for(let x=left;x<=right;x++){
        const hit=affected.has(x+','+y),center=x===0&&y===0;
        cells+='<span class="rq-modular-pattern-cell'+(hit?' hit':'')+(center?' center':'')+'">'+(center?'•':'')+'</span>';
      }
      const label=p.centers+' '+(p.center==='selected'?'chosen':'random')+' center'+(p.centers===1?'':'s')+' · '+offsets.length+' tiles per pattern';
      return '<span class="rq-modular-pattern" role="img" aria-label="'+label+'"><small>'+label+'</small><span class="rq-modular-pattern-grid" style="grid-template-columns:repeat('+(right-left+1)+',minmax(0,1fr));width:'+((right-left+1)*18)+'px">'+cells+'</span></span>';
    }).join('');
  }

  function combatTemplate(record, spritePath) {
    return {
      ...creatureSizeMetadata(record),
      name: record.name,
      icon: '🧪',
      background: record.background,
      feature: record.subclass,
      max: record.baseHp,
      level: 100,
      starTier: record.rarity,
      archetype: 6, // Existing class progression profile, never a persisted archetype.
      sandboxSprite: spritePath,
      powers: record.powers.map(power => [
        power.name, catalog.tileColorNames.indexOf(power.color), power.levels[0].cost,
        power.description, 'card-pattern',
        { costs: power.levels.map(level => level.cost), sandboxLevels: power.levels }
      ])
    };
  }

  function pattern(power, level) {
    const { effect } = power[5].sandboxLevels[level - 1];
    return {
      centerMode: 'selected', count: 1, cells: [{ x: 0, y: 0 }],
      effect: effect.type, sandboxOrdinary: true, amount: 1,
      ...(effect.type === 'transform'
        ? { color: catalog.tileColorNames.indexOf(effect.value) }
        : { special: effect.value })
    };
  }

  function describe(power, level) {
    const { effect } = power[5].sandboxLevels[level - 1];
    return effect.type === 'transform'
      ? 'Turn one selected ordinary tile ' + effect.value + '.'
      : 'Create one ' + effect.value + ' tile on a selected ordinary tile.';
  }

  function seededRandom(seed) {
    let state = seed;
    return limit => {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      return Math.floor(state / 4294967296 * limit);
    };
  }

  function resolveMonsterPower(power, level = 1) {
    if (!Number.isInteger(level) || level < 1 || level > 4) throw new RangeError('Monster power level must be 1–4');
    const { levels, ...base } = power;
    return JSON.parse(JSON.stringify({ ...base, ...(level > 1 ? levels?.[level - 2] : undefined) }));
  }

  function resolveMonsterParty(record, level = 1) {
    if (!Number.isInteger(level) || level < 1 || level > 4) throw new RangeError('Monster power level must be 1–4');
    if (record.ai !== 'monster') return record;
    return { ...record, monsterPowerLevel: level, foes: record.foes.map(foe => {
      const powers = (foe.sandboxPowers || [foe.sandboxPower]).filter(Boolean).map(power => resolveMonsterPower(power, level));
      return { ...foe, sandboxPower: powers[0], sandboxPowers: powers, monsterPowerLevel: level };
    }) };
  }

  root.RQSandboxCharacters = Object.freeze({ load, pattern, describe, seededRandom, resolveMonsterPower, resolveMonsterParty, threeStarHeroes, describeThreeStar, describeModular, modularPatternPreview, checkDraftSprite, threeStarPresets });
})(window);
