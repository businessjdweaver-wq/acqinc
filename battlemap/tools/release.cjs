#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const repo = path.dirname(root);
const versionShape = '\\d+\\.\\d+';
const markers = [
  ['visible build', new RegExp('(<[^>]+\\bid=["\']battlemapBuild["\'][^>]*>\\s*v)(' + versionShape + ')(\\s*</[^>]+>)', 'g')],
  ['stylesheet', new RegExp('(<link\\b[^>]*\\bhref=["\'](?:\\./)?studio\\.css\\?build=)(' + versionShape + ')(["\'])', 'g')],
  ['bootstrap', new RegExp('(<script\\b[^>]*\\bsrc=["\'](?:\\./)?studio-bootstrap\\.js\\?build=)(' + versionShape + ')(["\'])', 'g')],
];

function inspect(html) {
  // The markers must occur in active markup, not in old commented-out tags.
  const uncommented = html.replace(/<!--[\s\S]*?-->/g, '');
  if (markers.some(([, regex]) => [...html.matchAll(regex)].length !== [...uncommented.matchAll(regex)].length))
    throw new Error('Build marker found in commented-out markup');
  for (const [name, regex] of [
    ['visible build element', /\bid=["']battlemapBuild["']/g],
    ['stylesheet reference', /<link\b[^>]*\bhref=["'](?:\.\/)?studio\.css(?:[?"'])/g],
    ['bootstrap reference', /<script\b[^>]*\bsrc=["'](?:\.\/)?studio-bootstrap\.js(?:[?"'])/g],
  ]) {
    if ([...uncommented.matchAll(regex)].length !== 1) throw new Error('Expected exactly one ' + name);
  }
  const found = markers.map(([label, regex]) => {
    const matches = [...html.matchAll(regex)];
    if (matches.length !== 1) throw new Error(label + ': expected exactly one version marker, found ' + matches.length);
    return matches[0][2];
  });
  // Fail closed if additional build query references appear: the marker contract
  // must be reviewed rather than silently leaving new cache keys stale.
  const queryCount = [...html.matchAll(/[?&]build=/g)].length;
  if (queryCount !== 2) throw new Error('Expected two build query references, found ' + queryCount);
  if (new Set(found).size !== 1) throw new Error('Version mismatch: ' + markers.map(([name], i) => name + '=' + found[i]).join(', '));
  return found[0];
}

function prepare(html, baseline) {
  const current = inspect(html);
  if (current !== baseline) throw new Error('Working build ' + current + ' differs from base ' + baseline + '; already prepared or base needs review.');
  const [major, serial] = current.split('.');
  const next = major + '.' + (BigInt(serial) + 1n).toString().padStart(serial.length, '0');
  const updated = markers.reduce((s, [, regex]) => s.replace(regex, (_, prefix, version, suffix) => prefix + next + suffix), html);
  if (inspect(updated) !== next) throw new Error('Prepared marker verification failed');
  return { current, next, updated };
}

function main(args) {
  if (args.includes('--help') || args.length === 0) {
    console.log('Usage: node battlemap/tools/release.cjs --check | --next [--dry-run] [--base-ref <ref>]\nRefresh origin/main before --next. Only index.html is edited; no commit, push or deployment.');
    return;
  }
  if (args.length === 1 && args[0] === '--check') {
    console.log('Release markers consistent: v' + inspect(fs.readFileSync(path.join(root, 'index.html'), 'utf8')));
    return;
  }
  if (args[0] !== '--next') throw new Error('Expected --check or --next (see --help)');
  let base = 'origin/main', dryRun = false, seenBase = false;
  for (let i = 1; i < args.length; i++) {
    if (args[i] === '--dry-run' && !dryRun) dryRun = true;
    else if (args[i] === '--base-ref' && !seenBase && args[i + 1] && !args[i + 1].startsWith('-')) {
      base = args[++i]; seenBase = true;
    } else throw new Error('Invalid option: ' + args[i]);
  }
  // Resolve the commit before building the git-show object spec; no shell or network calls.
  const sha = execFileSync('git', ['rev-parse', '--verify', base + '^{commit}'], { cwd: repo, encoding: 'utf8' }).trim();
  const baseline = inspect(execFileSync('git', ['show', sha + ':battlemap/index.html'], { cwd: repo, encoding: 'utf8' }));
  const file = path.join(root, 'index.html');
  const result = prepare(fs.readFileSync(file, 'utf8'), baseline);
  if (!dryRun) fs.writeFileSync(file, result.updated);
  console.log((dryRun ? 'Preview: ' : 'Prepared: ') + 'v' + result.current + ' -> v' + result.next +
    ' (base ' + sha.slice(0, 7) + '; ' + (dryRun ? 'no files changed' : 'index.html only') + ')');
}

if (require.main === module) {
  try { main(process.argv.slice(2)); }
  catch (error) { console.error('Release check failed: ' + error.message); process.exitCode = 1; }
}
module.exports = { inspect, prepare };
