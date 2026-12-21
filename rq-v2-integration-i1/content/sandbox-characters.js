(function (root) {
  'use strict';

  const catalog = root.RQCharacterCatalog;
  const { planRegistry, loadRegistry, approvedSpritePaths, creatureSizeMetadata } = root.RQContentRegistry;

  const threeStarPresets = ['three-star-siege','three-star-hunt','three-star-storm'];
  const presetSources = ['sandbox-iron-brood','sandbox-drowned-hunt','sandbox-fallen-constellation'];
  const presetTitles = ['Three-star · Siege Line','Three-star · Veiled Hunt','Three-star · Thunder Court'];

  function threeStarHeroes() {
    return new Map(root.RQThreeStar.roster.map(record =>
      [record.id, root.RQThreeStar.character(record,catalog.tileColorNames)]));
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
    const correction = value => Math.round(value * 1.5);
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
      for (const [id,hero] of threeStarHeroes()) heroes.set(id,hero);
      for (const [index,id] of threeStarPresets.entries()) {
        const source = enemyParties.get(presetSources[index]);
        if (!source) continue;
        enemyParties.set(id, {
          ...source,id,name:presetTitles[index],foes:source.foes.map(foe => ({
            ...foe,max:Math.round(foe.max*1.45),sandboxPower:threeStarEnemyPower(foe.sandboxPower),
            sandboxPowers:[...foe.sandboxPowers?.map(threeStarEnemyPower)||[],
              ...(index===0&&foe===source.foes[0]?[{name:'Siege Charge',effect:'countdown',color:4,cost:6,duration:2,amount:55}]:[]),
              ...(index===2&&foe===source.foes[1]?[{name:'Thunderclap',effect:'damage-all',color:1,cost:6,amount:27}]:[])]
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
          heroes.set(id,hero);
          draftContext.reserved.add(id);
        }
      }catch(error){publishedDraftError=error.message;}
      try{
        const rows=root.RQModularDrafts.read(root.localStorage,draftContext);
        await root.RQModularDrafts.verifySprites(rows,draftContext,checkDraftSprite);
        drafts=root.RQModularDrafts.templates(rows,draftContext,catalog.tileColorNames);
        for(const [id,hero] of drafts)heroes.set(id,hero);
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
  function describeModular(power,mastery){
    return power[5].modularLevels[mastery-1].effects.map(effect=>
      effect.component.replace(/([A-Z])/g,' $1')+' · '+Object.entries(effect).filter(([key])=>key!=='component')
        .map(([key,value])=>key+': '+(typeof value==='object'?JSON.stringify(value):String(value))).join(', ')).join(' | ');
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

  root.RQSandboxCharacters = Object.freeze({ load, pattern, describe, seededRandom, resolveMonsterPower, resolveMonsterParty, threeStarHeroes, describeThreeStar, describeModular, checkDraftSprite, threeStarPresets });
})(window);

