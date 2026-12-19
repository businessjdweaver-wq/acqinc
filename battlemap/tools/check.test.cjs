'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { suites, changedPlan, select, parseArgs, summarize, failures, inventory, listTests } = require('./check.cjs');
const path = require('node:path');

const available = inventory();
const database = listTests(path.resolve(__dirname, '../../supabase/tests'), 'supabase/tests');

test('each named subsystem resolves real test files, and full includes all targets', () => {
  for (const group of Object.keys(suites)) {
    const chosen = select({ groups: [group], explicit: [], all: false, database: false }, available);
    assert.ok(chosen.length, group);
    assert.ok(chosen.every(file => available.includes(file)));
  }
  const all = select({ groups: [], explicit: [], all: true, database: false }, available);
  assert.deepEqual(all, available);
  assert.ok(all.includes('battlemap/tests/hover-altitude.test.cjs'));
  assert.ok(all.includes('battlemap/tools/release.test.cjs'));
  assert.ok(all.includes('battlemap/tools/context.test.cjs'));
  assert.ok(all.includes('battlemap/tests/shared-geometry.test.cjs'));
  assert.ok(!all.some(file => file.startsWith('supabase/')));
});

test('isolated movement and explicit test changes select a focused union', () => {
  const plan = changedPlan(['battlemap/studio-ceiling-movement.js', 'battlemap/studio-area-spell.test.cjs']);
  assert.equal(plan.all, false);
  assert.deepEqual(plan.groups, ['movement', 'sync']);
  const files = select(plan, available);
  assert.ok(files.includes('battlemap/tests/hover-altitude.test.cjs'));
  assert.ok(files.includes('battlemap/studio-area-spell.test.cjs'));
  assert.ok(files.length < available.length);
});

test('shared or unmapped runtime changes expand to full suite', () => {
  for (const file of ['battlemap/studio-engine.js', 'battlemap/studio-movement-geometry.js', 'battlemap/studio-wall-geometry.js', 'battlemap/index.html', 'battlemap/new-module.js']) {
    const plan = changedPlan([file]);
    assert.equal(plan.all, true);
    assert.deepEqual(select(plan, available), available);
  }
});

test('database changes expand to full client and database suites', () => {
  const plan = changedPlan(['supabase/migrations/new.sql']);
  assert.ok(plan.all && plan.database);
  const chosen = select(plan, available, database);
  assert.ok(database.length > 0);
  assert.equal(chosen.length, available.length + database.length);
  assert.throws(() => select(plan, available, []), /Database tests unavailable/);
});

test('docs and unrelated project files do not run gameplay tests', () => {
  assert.deepEqual(select(changedPlan(['battlemap/docs/development/INDEX.md', 'rq-v2-integration-i1/combat49.html']), available), []);
  assert.deepEqual(changedPlan(['battlemap/tools/release.cjs']).groups, ['tooling']);
  assert.deepEqual(changedPlan(['battlemap/tools/context.cjs']).groups, ['tooling']);
});

test('missing mapped tests fail; deleted test paths expand to all available tests', () => {
  assert.throws(() => select({ all: false, groups: ['movement'], explicit: [], database: false }, []), /Mapped test missing/);
  const plan = changedPlan(['battlemap/deleted.test.cjs']);
  assert.deepEqual(select(plan, available), available);
});

test('argument validation and output summaries', () => {
  assert.equal(parseArgs(['--changed', '--base-ref', 'HEAD']).base, 'HEAD');
  assert.throws(() => parseArgs(['--base-ref', 'HEAD', 'movement']), /requires --changed/);
  assert.throws(() => parseArgs(['typo']), /Unknown/);
  assert.throws(() => parseArgs(['--dry-run']), /Select/);
  const tap = 'ok 1 - pass\nnot ok 2 - failure\n  ---\n  error: expected\n  ...\n# tests 2\n# pass 1\n# fail 1\n# skipped 0\n# todo 0\n';
  assert.deepEqual(summarize(tap), { tests: 2, pass: 1, fail: 1, skipped: 0, todo: 0 });
  assert.match(failures(tap), /error: expected/);
  assert.doesNotMatch(failures(tap), /^ok 1/m);
});
