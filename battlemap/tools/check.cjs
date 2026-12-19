#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const repo = path.dirname(root);
const suites = {
  camera: ['studio-held-grid', 'studio-player-tools', 'studio-player-standee-drag'],
  movement: ['tests/hover-altitude.test.cjs', 'studio-player-standee-drag', 'studio-ceiling-movement', 'studio-movement-preview', 'studio-vertical-environment'],
  terrain: ['studio-natural-terrain', 'studio-door-aperture', 'studio-door-webgl', 'studio-wall-chain', 'studio-wall-cylinder', 'studio-wall-pattern-render', 'studio-wall-pattern', 'studio-boulder', 'studio-floor-variant-sync'],
  lighting: ['studio-vision-height', 'studio-vertical-environment', 'studio-room-revision', 'studio-invisible-outline'],
  standees: ['studio-folded-art', 'studio-standee-paste', 'studio-miniature-scene', 'studio-miniature-glb', 'studio-miniature-finishes', 'studio-miniature-unity', 'studio-miniature-zip'],
  targeting: ['studio-area-spell', 'studio-object-target', 'studio-player-tools', 'studio-room-revision'],
  sync: ['studio-room-revision', 'studio-movement-preview', 'studio-scene-autosave', 'studio-floor-variant-sync'],
  scenes: ['studio-scene-autosave', 'studio-scene-import.test.js', 'studio-scene-panel', 'studio-scene-map-preview'],
  dungeon: ['dungeon-manifest', 'studio-dungeon-flowchart-unpublish', 'studio-encounter-import'],
  resources: ['studio-resources-model', 'studio-journal-audience', 'studio-player-tools'],
  scatter: ['studio-biological', 'studio-tunnels-mines.test.js', 'studio-tunnels-mines.integration.test.js'],
  composer: ['map-composer'],
  rendering: ['studio-webgl-priority.test.js', 'studio-webgl-recovery', 'studio-door-webgl', 'studio-wall-pattern-render', 'studio-invisible-outline'],
  tooling: ['tools/check.test.cjs', 'tools/release.test.cjs', 'tools/context.test.cjs', 'tests/shared-geometry.test.cjs'],
};
const testName = name => name.includes('.test.') ? name : name + '.test.cjs';
const testPattern = /\.test\.(?:cjs|js|mjs)$/;
const shared = new Set(['studio-engine.js', 'studio-interactions.js', 'studio-bootstrap.js',
  'studio-room-sync.js', 'studio-webgl.js', 'studio-movement-geometry.js', 'studio-wall-geometry.js',
  'studio.css', 'index.html', 'popout.html']);

const routes = [
  [/^studio-(?:ceiling-movement|movement-preview|path-benchmark)\.js$/, ['movement', 'sync']],
  [/^studio-(?:vision-height|fog-worker|invisible-outline)\.js$/, ['lighting', 'rendering']],
  [/^studio-(?:miniature[-\w]*|miniatures|artwork)\.js$/, ['standees', 'rendering']],
  [/^studio-(?:dungeon[-\w]*|encounter-import[-\w]*)\.js$/, ['dungeon', 'scenes']],
  [/^studio-scene-(?:panel|map-preview)\.js$/, ['scenes']],
  [/^studio-resources(?:-model)?\.js$/, ['resources', 'targeting']],
  [/^studio-player-tools\.js$/, ['camera', 'targeting', 'movement', 'resources']],
  [/^studio-(?:biological|tunnels-mines)\.js$|^art\/(?:biological|tunnels-mines)\//, ['scatter']],
  [/^map-composer(?:-[\w-]+)?\.js$/, ['composer']],
  [/^grid-calibration\.js$/, ['camera', 'movement']],
  [/^tools\/validate-dungeon-manifest\.cjs$/, ['dungeon']],
];

function listTests(dir, prefix) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true })
    .flatMap(entry => {
      const name = prefix + '/' + entry.name;
      return entry.isFile() && testPattern.test(entry.name) ? [name] :
        entry.isDirectory() && !entry.name.startsWith('.') && entry.name !== 'node_modules' ?
          listTests(path.join(dir, entry.name), name) : [];
    }).sort();
}

function inventory() {
  const top = fs.readdirSync(root, { withFileTypes: true })
    .filter(entry => entry.isFile() && testPattern.test(entry.name))
    .map(entry => 'battlemap/' + entry.name);
  return [...top, ...listTests(path.join(root, 'tests'), 'battlemap/tests'),
    ...listTests(path.join(root, 'tools'), 'battlemap/tools')].sort();
}

function changedPlan(files) {
  const groups = new Set(), explicit = new Set(), reasons = new Set();
  let all = false, database = false;
  for (const file of files) {
    // SQL changes can affect permissions and live state even if client code is unchanged.
    if (/^supabase\/(?:migrations|tests)\//.test(file) || /^battlemap\/.*\.sql$/.test(file)) {
      all = database = true; reasons.add('database change: ' + file); continue;
    }
    if (file === '.github/workflows/battlemap-ci.yml' || file === 'AGENTS.md') {
      all = true; reasons.add('shared verification: ' + file); continue;
    }
    if (!file.startsWith('battlemap/')) continue;
    const rel = file.slice('battlemap/'.length);
    if (/\.md$/i.test(rel)) continue;
    if (testPattern.test(rel)) {
      explicit.add(file); continue;
    }
    if (shared.has(rel)) {
      all = true; reasons.add('shared runtime: ' + rel); continue;
    }
    if (/^tools\/(?:check|release|context)\.cjs$/.test(rel)) {
      groups.add('tooling'); continue;
    }
    const route = routes.find(([regex]) => regex.test(rel));
    if (route) route[1].forEach(group => groups.add(group));
    else {
      all = true; reasons.add('unmapped change: ' + rel);
    }
  }
  return { groups: [...groups].sort(), explicit: [...explicit].sort(), all, database, reasons: [...reasons].sort() };
}

function select(plan, available, databaseFiles = []) {
  const files = new Set(plan.all ? available : []);
  if (plan.all && !available.length) throw new Error('No Battlemap tests found in checkout');
  for (const group of plan.all ? Object.keys(suites) : plan.groups) {
    if (!suites[group]) throw new Error('Unknown subsystem: ' + group);
    for (const name of suites[group]) {
      const file = 'battlemap/' + testName(name);
      if (!available.includes(file)) throw new Error('Mapped test missing: ' + file);
      files.add(file);
    }
  }
  // Deleted/renamed tests require broader validation; never silently report zero.
  for (const file of plan.explicit) {
    if (available.includes(file)) files.add(file);
    else available.forEach(name => files.add(name));
  }
  if (plan.database) {
    if (!databaseFiles.length) throw new Error('Database tests unavailable in checkout');
    databaseFiles.forEach(file => files.add(file));
  }
  return [...files].sort();
}

function changedFiles(base) {
  const git = args => execFileSync('git', args, { cwd: repo, encoding: 'utf8' });
  const sha = git(['rev-parse', '--verify', base + '^{commit}']).trim();
  // Include committed branch changes, index/worktree changes and untracked files.
  const committed = git(['diff', '--name-only', '-z', '--no-renames', sha + '...HEAD', '--']);
  const local = git(['diff', '--name-only', '-z', '--no-renames', 'HEAD', '--']);
  const newFiles = git(['ls-files', '--others', '--exclude-standard', '-z']);
  return [...new Set((committed + local + newFiles).split('\0').filter(Boolean))].sort();
}

function parseArgs(args) {
  const options = { groups: [], explicit: [], all: false, changed: false, database: false,
    dryRun: false, verbose: false, base: 'origin/main' };
  let hasBase = false;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--all') options.all = true;
    else if (arg === '--changed') options.changed = true;
    else if (arg === '--database') options.database = true;
    else if (arg === '--dry-run') options.dryRun = true;
    else if (arg === '--verbose') options.verbose = true;
    else if (arg === '--base-ref' && !hasBase && args[i + 1] && !args[i + 1].startsWith('-')) {
      options.base = args[++i]; hasBase = true;
    } else if (Object.hasOwn(suites, arg)) options.groups.push(arg);
    else throw new Error('Unknown option or subsystem: ' + arg);
  }
  if (hasBase && !options.changed) throw new Error('--base-ref requires --changed');
  if (!options.all && !options.changed && !options.database && !options.groups.length)
    throw new Error('Select a subsystem, --changed, --all or --database');
  return options;
}

function summarize(tap) {
  const counts = {};
  for (const key of ['tests', 'pass', 'fail', 'skipped', 'todo']) {
    const matches = [...tap.matchAll(new RegExp('^# ' + key + ' (\\d+)$', 'gm'))];
    if (matches.length) counts[key] = Number(matches.at(-1)[1]);
  }
  return counts;
}

function failures(tap) {
  // TAP diagnostics include the exception, location and assertion detail. Keep
  // failing blocks, dropping successful assertions and nested success output.
  return tap.split(/(?=^ *(?:not ok |ok |# Subtest:))/m)
    .filter(block => /^ *not ok /m.test(block)).join('').trim();
}

function main(args) {
  if (!args.length || args.includes('--help')) {
    console.log('Usage: node battlemap/tools/check.cjs <subsystem...> | --changed [--base-ref <ref>] | --all [--database]\nOptions: --dry-run (list files), --verbose (full TAP), --database (local PGlite suite; requires dependency).\nSubsystems: ' + Object.keys(suites).join(', '));
    return;
  }
  const options = parseArgs(args);
  const change = options.changed ? changedPlan(changedFiles(options.base)) :
    { groups: [], explicit: [], all: false, database: false, reasons: [] };
  const plan = { groups: [...new Set([...options.groups, ...change.groups])], explicit: change.explicit,
    all: options.all || change.all, database: options.database || change.database };
  const files = select(plan, inventory(), listTests(path.join(repo, 'supabase', 'tests'), 'supabase/tests'));
  if (change.reasons.length) console.log('Expanded checks: ' + change.reasons.join('; '));
  if (!files.length) {
    console.log('No Battlemap runtime or test changes selected; no tests run.');
    return;
  }
  if (options.dryRun) {
    console.log('Selected ' + files.length + ' test files:\n' + files.join('\n'));
    return;
  }
  if (plan.database) {
    try { require.resolve('@electric-sql/pglite', { paths: [path.join(repo, 'supabase', 'tests')] }); }
    catch { throw new Error('Database suites require locally installed @electric-sql/pglite; no database tests ran. See WORKFLOW.md.'); }
  }
  const start = Date.now();
  const result = spawnSync(process.execPath, ['--test', '--test-reporter=tap', ...files], {
    cwd: repo, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024,
  });
  const tap = result.stdout || '';
  if (options.verbose) process.stdout.write(tap);
  else if (result.status !== 0 || result.error) console.error(failures(tap) || tap);
  if (result.stderr) process.stderr.write(result.stderr);
  const counts = summarize(tap);
  console.log('Battlemap checks: ' + files.length + ' files; ' +
    (counts.tests === undefined ? 'no test summary' :
      counts.pass + '/' + counts.tests + ' passed, ' + counts.fail + ' failed, ' +
      (counts.skipped || 0) + ' skipped, ' + (counts.todo || 0) + ' todo') +
    '; ' + ((Date.now() - start) / 1000).toFixed(2) + 's');
  if (result.error) throw result.error;
  if (result.status !== 0 || counts.tests === undefined || !counts.tests) process.exitCode = result.status || 1;
}

if (require.main === module) {
  try { main(process.argv.slice(2)); }
  catch (error) { console.error('Check failed: ' + error.message); process.exitCode = 1; }
}
module.exports = { suites, changedPlan, select, parseArgs, summarize, failures, inventory, listTests };
