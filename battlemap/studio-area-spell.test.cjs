const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const engine = fs.readFileSync(path.join(__dirname, 'studio-engine.js'), 'utf8');
const interactions = fs.readFileSync(path.join(__dirname, 'studio-interactions.js'), 'utf8');
const index = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');

function extract(source, declaration, nextDeclaration) {
  const start = source.indexOf(declaration);
  const end = source.indexOf(nextDeclaration, start);
  assert.ok(start >= 0 && end > start, `expected ${declaration}`);
  return source.slice(start, end);
}

function identityContext(tokens, scene = 'scene-one') {
  const context = {
    currentSceneId: scene,
    tokens,
    crypto: { randomUUID: () => 'generated-tracking-id' },
    encodeURIComponent,
    decodeURIComponent,
    String,
  };
  vm.runInNewContext(extract(interactions, 'function areaSpellTargetId(', 'function captureAreaSpell('), context);
  return context;
}

test('AoE references are scene-scoped and preserve room and tracking namespaces', () => {
  const roomToken = { roomId: 'same', trackingId: 'tracking-room' };
  const trackingToken = { trackingId: 'same' };
  const context = identityContext([roomToken, trackingToken]);
  const roomRef = context.areaSpellTargetId(roomToken);
  const trackingRef = context.areaSpellTargetId(trackingToken);

  assert.equal(roomRef, 'scene:scene-one|room:same');
  assert.equal(trackingRef, 'scene:scene-one|tracking:same');
  assert.equal(context.resolveAreaSpellTarget(roomRef, 'scene-one'), roomToken);
  assert.equal(context.resolveAreaSpellTarget(trackingRef, 'scene-one'), trackingToken);
  assert.equal(context.resolveAreaSpellTarget(roomRef, 'scene-two'), undefined);
});

test('area coverage keeps the greater-than-half footprint rule for large creatures and vertical templates', () => {
  const context = {
    Object,
    Math,
    areaSizes: { circle: 20, cylinder: 10, wall: 10, wallRing: 10 },
    tokens: [],
    resolveAreaSpellTarget: () => undefined,
    basePoint: token => [token.x + token.size / 2, token.y + token.size / 2, token.z],
  };
  vm.runInNewContext(extract(engine, 'function effectiveArea(', 'function wallFireFloorRange('), context);
  const circle = { shape: 'circle', size: 1, origin: [0, 0, 0], angle: 0 };
  assert.equal(context.areaCoversStandee(circle, { x: 0, y: 0, z: 0, size: 1 }), true);
  assert.equal(context.areaCoversStandee(circle, { x: 0.6, y: 0.6, z: 0, size: 2 }), false);
  assert.equal(context.areaCoversStandee(circle, { x: -1, y: -1, z: 0, size: 2 }), true);

  const cylinder = { shape: 'cylinder', size: 5, height: 1, origin: [0, 0, 0], angle: 0 };
  assert.equal(context.areaCoversStandee(cylinder, { x: 0, y: 0, z: 0.5, size: 1 }), false);
  assert.equal(context.areaCoversStandee(cylinder, { x: 0, y: 0, z: 0.49, size: 1 }), true);
});

test('anchored templates resolve a unique scene-scoped caster and ignore an ambiguous replacement', () => {
  const caster = { roomId: 'caster-room', x: 2, y: 3, z: 0, size: 1 };
  let resolved = caster;
  const context = {
    Object,
    Math,
    currentSceneId: 'scene-one',
    areaSizes: { circle: 20 },
    tokens: [caster],
    resolveAreaSpellTarget: (id, scene) => id === 'scene:scene-one|room:caster-room' && scene === 'scene-one' ? resolved : undefined,
    basePoint: token => [token.x + token.size / 2, token.y + token.size / 2, token.z],
  };
  vm.runInNewContext(extract(engine, 'function effectiveArea(', 'function wallFireFloorRange('), context);
  const anchored = { shape: 'circle', size: 1, origin: [20, 20, 0], angle: 0,
    anchorId: 'scene:scene-one|room:caster-room', anchorOffset: [1, 2, 0] };
  assert.deepEqual(Array.from(context.effectiveArea(anchored).origin), [3.5, 5.5, 0]);
  resolved = undefined;
  assert.deepEqual(Array.from(context.effectiveArea(anchored).origin), [20, 20, 0]);
});

test('duplicate or stale AoE references fail closed, while unique legacy references remain readable', () => {
  const roomToken = { roomId: 'collision', trackingId: 'tracking-room' };
  const trackingToken = { roomId: 'other-room', trackingId: 'collision' };
  const context = identityContext([roomToken, trackingToken]);

  assert.equal(context.resolveAreaSpellTarget('collision'), undefined);
  assert.equal(context.resolveAreaSpellTarget('room:collision'), roomToken);
  assert.equal(context.resolveAreaSpellTarget('tracking:collision'), trackingToken);
  assert.equal(context.resolveAreaSpellTarget('room:missing'), undefined);

  const staleRef = context.areaSpellTargetId(roomToken);
  context.tokens.splice(0, 1, { roomId: 'replacement-room', trackingId: 'replacement-tracking' });
  assert.equal(context.resolveAreaSpellTarget(staleRef), undefined);
});

test('legacy target IDs are rejected when either namespace is ambiguous', () => {
  const context = identityContext([
    { roomId: 'duplicate-room', trackingId: 'first-tracking' },
    { roomId: 'duplicate-room', trackingId: 'second-tracking' },
    { roomId: 'third-room', trackingId: 'duplicate-tracking' },
    { roomId: 'fourth-room', trackingId: 'duplicate-tracking' },
  ]);
  assert.equal(context.resolveAreaSpellTarget('room:duplicate-room'), undefined);
  assert.equal(context.resolveAreaSpellTarget('tracking:duplicate-tracking'), undefined);
});

test('capture, confirmation, Beyond20, and roll application use the scene-scoped resolver', () => {
  assert.match(interactions, /scene:currentSceneId,[\s\S]{0,120}targets:targets\.map\(target=>areaSpellTargetId\(target,currentSceneId\)\)/);
  assert.match(interactions, /resolveAreaSpellTarget\(id,spell\.scene\)/);
  assert.match(interactions, /resolveAreaSpellTarget\(targetId,currentSceneId\)/);
  assert.match(interactions, /sendSharedChat\(item,privateRoll\|\|capture\?\.spell\.privateResults\?'gm':'public'/);
  assert.match(interactions, /spell\.scene!==currentSceneId/);
});

test('multi-target capture keeps the opaque scene identity through apply-time resolution', () => {
  const scene = 'campaign/encounter:42';
  const targets = [
    { roomId: 'shared-id', trackingId: 'first-tracking' },
    { trackingId: 'shared-id' },
    { roomId: 'last-room', trackingId: 'last-tracking' },
  ];
  const context = identityContext(targets, scene);
  const pending = { caster: null };
  context.pendingAreaSpell = pending;
  context.pendingSpellTemplate = () => ({ roomId: 'fireball-template' });
  context.areaCoversStandee = () => true;
  context.areaSpellEligible = () => true;
  context.areaSpellPrivateResults = () => false;
  vm.runInNewContext(extract(interactions, 'function captureAreaSpell(', 'function finishAreaSpellSend('), context);

  const capture = context.captureAreaSpell({ roomId: 'caster', trackingId: 'caster-tracking' }, { dc: 15 });
  assert.deepEqual(Array.from(capture.spell.targets), [
    'scene:campaign%2Fencounter%3A42|room:shared-id',
    'scene:campaign%2Fencounter%3A42|tracking:shared-id',
    'scene:campaign%2Fencounter%3A42|room:last-room',
  ]);
  assert.deepEqual(Array.from(capture.spell.targets, id => context.resolveAreaSpellTarget(id, capture.spell.scene)), targets);
});

test('capture applies the selected spell eligibility and fails closed on duplicate template IDs', () => {
  const scene = 'dev-scene/opaque';
  const template = { roomId: 'template-id' };
  const goblin = { roomId: 'goblin', role: 'enemy', hp: 12, inside: true };
  const downedEnemy = { roomId: 'downed-enemy', role: 'enemy', hp: 0, inside: true };
  const unconsciousPc = { roomId: 'unconscious-pc', role: 'pc', hp: 0, conditions: ['unconscious'], inside: true };
  const deadEnemy = { roomId: 'dead-enemy', role: 'enemy', hp: 0, conditions: ['dead'], inside: true };
  const context = identityContext([goblin, downedEnemy, unconsciousPc, deadEnemy], scene);
  context.roomProfile = { gm: true };
  context.areas = [template];
  context.pendingAreaSpell = { area: template, scene, ticket: undefined, caster: null };
  context.areaCoversStandee = (area, token) => area === template && token.inside;
  context.standeeHidden = token => !!token.hidden;
  context.baseStandeeRole = token => token.role;
  context.areaSpellPrivateResults = () => false;
  vm.runInNewContext(extract(interactions, 'function pendingSpellTemplate(', 'function areaSpellEligible('), context);
  vm.runInNewContext(extract(interactions, 'function areaSpellEligible(', 'function areaSpellPrivateResults('), context);
  vm.runInNewContext(extract(interactions, 'function captureAreaSpell(', 'function finishAreaSpellSend('), context);

  const actor = { roomId: 'caster', trackingId: 'caster-tracking' };
  const damage = context.captureAreaSpell(actor, { healing: false });
  assert.deepEqual(Array.from(damage.spell.targets, id => context.resolveAreaSpellTarget(id, scene)), [goblin, unconsciousPc]);
  const healing = context.captureAreaSpell(actor, { healing: true });
  assert.deepEqual(Array.from(healing.spell.targets, id => context.resolveAreaSpellTarget(id, scene)), [goblin, downedEnemy, unconsciousPc]);

  context.areas.push({ ...template });
  assert.equal(context.pendingSpellTemplate(), null);
  assert.equal(context.captureAreaSpell(actor, { healing: true }), null);
});

test('defeated enemies are ineligible while unconscious PCs remain eligible for healing', () => {
  const context = {
    roomProfile: { gm: false },
    standeeHidden: token => !!token.hidden,
    baseStandeeRole: token => token.role,
  };
  vm.runInNewContext(extract(interactions, 'function areaSpellEligible(', 'function isPendingAreaTarget('), context);

  assert.equal(context.areaSpellEligible({ role: 'enemy', hp: 0 }), false);
  assert.equal(context.areaSpellEligible({ role: 'enemy', hp: 0, conditions: ['dead'] }, true), false);
  assert.equal(context.areaSpellEligible({ role: 'pc', hp: 0, conditions: ['unconscious'] }, true), true);
  assert.equal(context.areaSpellEligible({ role: 'pc', hp: 0, hidden: true }, true), false);
  assert.equal(context.areaSpellEligible({ role: 'pc', conditions: ['invisible'] }, true), false);
});

test('fog scenes and concealed creatures keep target identifiers in the GM-only payload', () => {
  const context = {
    areas: [],
    standeeHidden: token => !!token.hidden,
  };
  vm.runInNewContext(extract(interactions, 'function areaSpellPrivateResults(', 'function isPendingAreaTarget('), context);
  const visible = { conditions: [] };
  assert.equal(context.areaSpellPrivateResults([visible]), false);
  assert.equal(context.areaSpellPrivateResults([{ conditions: ['invisible'] }]), true);
  assert.equal(context.areaSpellPrivateResults([{ hidden: true }]), true);
  context.areas.push({ shape: 'appearance', appearance: { fogOfWar: true } });
  assert.equal(context.areaSpellPrivateResults([visible]), true);
});

test('a shared HP pool receives one AoE HP change using the largest post-save loss', () => {
  const first = { roomId: 'first', hpPoolId: 'linked', hp: 50, tempHp: 4 };
  const second = { roomId: 'second', hpPoolId: 'linked', hp: 50, tempHp: 0 };
  const calls = [];
  const context = {
    tokens: [first, second],
    changeCombatStats(token, values) {
      calls.push({ token, values });
      Object.assign(token, values);
      if (Object.hasOwn(values, 'hp')) {
        for (const member of [first, second]) if (member.hpPoolId === token.hpPoolId) member.hp = values.hp;
      }
    },
    Object,
  };
  vm.runInNewContext(extract(interactions, 'function applyAreaSpellOutcomes(', 'function areaSpellTargetId('), context);
  const shared = context.applyAreaSpellOutcomes([
    { token: first, changes: { hp: 50, tempHp: 0 } },
    { token: second, changes: { hp: 35 } },
  ]);

  assert.equal(shared, 1);
  assert.equal(first.hp, 35);
  assert.equal(second.hp, 35);
  assert.equal(first.tempHp, 0);
  assert.equal(calls.filter(call => Object.hasOwn(call.values, 'hp')).length, 1);
});

test('independent targets retain individual HP results and healing takes the greatest shared-pool result', () => {
  const first = { roomId: 'first', hpPoolId: 'linked', hp: 20, maxHp: 50 };
  const second = { roomId: 'second', hpPoolId: 'linked', hp: 20, maxHp: 60 };
  const solo = { roomId: 'solo', hp: 30 };
  const hpChanges = [];
  const context = {
    tokens: [first, second, solo],
    changeCombatStats(token, values) {
      hpChanges.push({ token, values });
      Object.assign(token, values);
      if (Object.hasOwn(values, 'hp') && token.hpPoolId)
        for (const member of [first, second]) if (member.hpPoolId === token.hpPoolId) member.hp = values.hp;
    },
    Object,
  };
  vm.runInNewContext(extract(interactions, 'function applyAreaSpellOutcomes(', 'function areaSpellTargetId('), context);
  context.applyAreaSpellOutcomes([
    { token: first, changes: { hp: 30 } },
    { token: second, changes: { hp: 35 } },
    { token: solo, changes: { hp: 37 } },
  ], true);

  assert.equal(first.hp, 35);
  assert.equal(second.hp, 35);
  assert.equal(solo.hp, 37);
  assert.equal(hpChanges.filter(change => Object.hasOwn(change.values, 'hp')).length, 2);
});

test('area eligibility rejects defeated enemies in preview, capture and apply', () => {
  assert.match(interactions, /function isPendingAreaTarget\(token\)\{[\s\S]*?areaSpellEligible\(token,false\)/);
  assert.match(interactions, /targets=tokens\.filter\(target=>areaSpellEligible\(target,mechanics\.healing\)&&areaCoversStandee\(template,target\)\)/);
  assert.match(interactions, /filter\(\(\{token\}\)=>areaSpellEligible\(token,healing\)\)/);
  assert.match(interactions, /token=resolve\(row\.id\);return \{\.\.\.row,token:areaSpellEligible\(token,healing\)\?token:null\}/);
});

test('AoE targeting uses a separate red outline and does not tint standees as manually targeted', () => {
  const targeted = extract(engine, 'function standeeIsTargeted(', 'function shadowLevel(');
  assert.doesNotMatch(targeted, /areas\.some|areaPreview|isPendingAreaTarget/);
  assert.doesNotMatch(targeted, /manualTarget/);
  assert.match(targeted, /visibleStandeeAura\(token\)/);
  assert.match(engine, /const areaTarget=isPendingAreaTarget\(p\)/);
  assert.match(engine, /p\.manualTarget&&!p\.incognito&&!p\.conditions\?\.includes\('invisible'\)/);
  assert.match(engine, /areaTargetStationaryFaces=.*areaTargetMovingFaces/);
  assert.match(engine, /function paintAreaTargetMarks\(\)[\s\S]*?strokeStyle='#e3363f'/);
  const marks = extract(engine, 'function drawStandeeMarks(', 'const bloodArt=');
  assert.match(marks, /scheduleAreaTargetMarks\(\)/);
  assert.match(marks, /else clearAreaTargetMarks\(\)/);
  const webgl = fs.readFileSync(path.join(__dirname, 'studio-webgl.js'), 'utf8');
  assert.match(webgl, /const targeted=standeeIsTargeted\(token\)/);
});

test('GM targeting preview updates dynamically and never exposes names or counts to players', () => {
  assert.match(interactions, /function updateAreaTargetPreview\(\)/);
  assert.match(interactions, /if\(!playing\|\|roomProfile\?\.gm===false\|\|!template\)\{panel\.hidden=true/);
  assert.match(interactions, /count\.textContent=targets\.length/);
  assert.match(interactions, /drawAreaTemplates\(\)[\s\S]*updateAreaTargetPreview\(\)/);
});

test('room scene changes invalidate pending area spells before stale target resolution', () => {
  const sync = fs.readFileSync(path.join(__dirname, 'studio-room-sync.js'), 'utf8');
  assert.match(sync, /if\(sceneChanged\).*?pendingAreaSpell=null/);
});

test('ordinary clone paths clear pool IDs; linked-life duplication preserves its intentional pool', () => {
  assert.match(interactions, /delete clone\.targetId;delete clone\.initiativeKey;delete clone\.hpPoolId/);
  assert.match(engine, /delete pasted\.targetId;delete pasted\.initiativeKey;delete pasted\.hpPoolId/);
  assert.match(interactions, /if\(mode==='life'\)\{source\.hpPoolId\?\?=crypto\.randomUUID\(\);clone\.hpPoolId=source\.hpPoolId\}/);
});

test('visible build marker and cache-busting references share v1.853', () => {
  assert.match(index, /id="battlemapBuild">v1\.853<\/span>/);
  assert.match(index, /studio\.css\?build=1\.853/);
  assert.match(index, /studio-bootstrap\.js\?build=1\.853/);
  assert.doesNotMatch(index, /build=1\.851|id="battlemapBuild">v1\.851/);
});
