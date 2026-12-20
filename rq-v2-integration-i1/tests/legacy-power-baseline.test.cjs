'use strict';
// Static characterization of actual legacy catalog/engine definitions; not a battle simulation.
// Run: node --test rq-v2-integration-i1/tests/legacy-power-baseline.test.cjs
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const fixture = path.join(__dirname, 'fixtures', 'legacy-power-baseline.json');
const catalog = require(path.join(root, 'character-catalog.js'));
const battle = fs.readFileSync(path.join(root, 'combat49.html'), 'utf8');
function between(start, end) {
  const a = battle.indexOf(start), b = battle.indexOf(end, a + start.length);
  assert.ok(a >= 0 && b > a, 'Missing characterization source: ' + start);
  return battle.slice(a, b);
}
function capture() {
  const characters = catalog.characters.filter(c => c.starTier === 1 || c.starTier === 2);
  const context = vm.createContext({party: characters, mastery: 1, level: () => context.mastery});
  vm.runInContext(
    between('function isPassivePower(i,j)', 'function enforceFleetFoot()') +
    between('function progressedPattern(i,j,wide=false)', 'function chooseProgressedPattern(i,j)') +
    between('const merrixTables=', 'function merrixTileEffect(') +
    '\nthis.wildMagic = merrixTables;', context);
  const powers = characters.flatMap((c,i) => c.powers.map((power,j) => {
    const levels = [1,2,3,4].map(mastery => {
      context.mastery = mastery;
      const entry = {mastery, cost: context.cost(i,j), passive: context.isPassivePower(i,j)};
      if (power[4] === 'card-pattern') {
        entry.pattern = context.progressedPattern(i,j,false);
        if (mastery === 4) entry.widePattern = context.progressedPattern(i,j,true);
      }
      return entry;
    });
    // Strip only the newly explicit mastery metadata from the legacy definition
    // snapshot; the effective output above must still match all baseline levels.
    const legacyPower = JSON.parse(JSON.stringify(power));
    if (legacyPower[5]) {
      delete legacyPower[5].patternLevels;
      delete legacyPower[5].healingProfile;
      delete legacyPower[5].resourceProfile;
      if (!Object.keys(legacyPower[5]).length && (power[5].healingProfile || power[5].resourceProfile)) legacyPower.pop();
    }
    return {archetype: i, character: c.name, slot: j, power: legacyPower, levels};
  }));
  return JSON.parse(JSON.stringify({powers, wildMagic: context.wildMagic}));
}
if (process.argv.includes('--record')) {
  // Deliberate review operation only; never run as part of routine tests.
  fs.writeFileSync(fixture, JSON.stringify(capture(), null, 2) + '\n');
} else {
  test('legacy catalog, costs, passive flags, patterns and Wild Magic tables match approved baseline', () => {
    const actual = capture();
    assert.equal(actual.powers.length, 78);
    assert.equal(actual.powers.flatMap(p => p.levels).length, 312);
    assert.equal(Object.values(actual.wildMagic).flat().length, 20);
    assert.deepEqual(actual, JSON.parse(fs.readFileSync(fixture, 'utf8')));
  });
  test('all legacy costs and passive flags are coherent at all mastery levels', () => {
    for (const p of capture().powers) for (const l of p.levels) {
      assert.ok(Number.isInteger(l.cost) && l.cost >= 0, p.power[0]);
      assert.equal(l.cost === 0, l.passive, p.power[0]);
    }
  });
}
