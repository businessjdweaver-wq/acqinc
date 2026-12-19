'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { parseArgs, guideRows, bound } = require('./context.cjs');

const tool = path.join(__dirname, 'context.cjs');
const fixture = [
  '// function fake() {}',
  'const literal = "function stringFake() {}";',
  'function outer() {',
  '  const pattern = /[{}]/g;',
  '  const template = `literal } ${(() => helper())()}`;',
  '  function nested() { return helper(); }',
  '  const arrow = (n) => n + nested();',
  '  return arrow(1);',
  '}',
  'function helper() { return 1; }',
  'const obj = { method() { return outer(); }, ["quoted"]() { return helper(); } };',
  'window.openThing = () => obj.method();',
  'function another() { const arrow = () => helper(); return arrow(); }',
].join('\n');

function cli(...args) {
  return spawnSync(process.execPath, [tool, ...args], { encoding: 'utf8', maxBuffer: 1024 * 1024 });
}
function parserEval(code, input = '') {
  const program = "const fs=require('node:fs'); const context=require(" + JSON.stringify(tool) + "); " +
    "let parser; try { parser=require('acorn'); } catch { parser=require('internal/deps/acorn/acorn/dist/acorn'); } " + code;
  return spawnSync(process.execPath, ['--expose-internals', '-e', program], { input, encoding: 'utf8' });
}

test('parser uses real function boundaries with templates, regexes, comments and nested scopes', () => {
  const result = parserEval("const data=context.indexSource(parser,fs.readFileSync(0,'utf8'),'fixture.js'); console.log(JSON.stringify({definitions:data.definitions,calls:data.calls}));", fixture);
  assert.equal(result.status, 0, result.stderr);
  const { definitions, calls } = JSON.parse(result.stdout);
  const outer = definitions.find(d => d.name === 'outer');
  assert.equal(outer.line, 3);
  assert.equal(outer.lastLine, 9);
  assert.ok(!definitions.some(d => ['fake', 'stringFake'].includes(d.name)));
  assert.equal(definitions.find(d => d.name === 'nested').enclosing, 'outer');
  assert.equal(definitions.filter(d => d.name === 'arrow').length, 2);
  assert.ok(definitions.some(d => d.name === 'quoted' && d.kind === 'member'));
  assert.ok(definitions.some(d => d.name === 'openThing' && d.kind === 'assignment'));
  assert.ok(calls.some(c => c.name === 'helper' && c.owner === 'nested'));
  assert.ok(calls.some(c => c.name === 'method' && c.owner === 'openThing' && c.member));
});

test('bootstrap discovery follows loader ordering, excludes tests/old files and fails on missing parts', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'battlemap-context-'));
  try {
    for (const [file, contents] of Object.entries({
      'studio-bootstrap.js': "(()=>{const parts=['./sub/first.js','./last.js'];})();",
      'sub/first.js': 'function first() {}', 'last.js': 'function last() {}',
      'other.js': 'function other() {}', 'other.test.js': 'function test() {}',
      'grid-calibrationold.js': 'function old() {}',
    })) {
      const target = path.join(dir, file);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, contents);
    }
    const query = "console.log(JSON.stringify(context.sourcePaths(parser,fs.readFileSync(0,'utf8'))));";
    const first = parserEval(query, dir);
    assert.equal(first.status, 0, first.stderr);
    const data = JSON.parse(first.stdout);
    assert.deepEqual(data.ordered, ['sub/first.js', 'last.js']);
    assert.deepEqual(data.extras, ['other.js', 'studio-bootstrap.js']);
    fs.unlinkSync(path.join(dir, 'last.js'));
    const missing = parserEval(query, dir);
    assert.notEqual(missing.status, 0);
    assert.match(missing.stderr, /Missing bootstrap source: last.js/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('malformed JS reports exact file rather than guessing boundaries', () => {
  const result = parserEval("context.indexSource(parser,'function invalid( {','bad.js');");
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /bad.js: could not parse JavaScript/);
});

test('guide rows, argument constraints and output cap', () => {
  assert.deepEqual(guideRows('| studio-engine.js | `candidate`, `hit` |\n'), [{ file: 'studio-engine.js', symbols: ['candidate', 'hit'] }]);
  assert.equal(parseArgs(['--symbol', 'draw', '--file', 'battlemap/studio-engine.js']).file, 'studio-engine.js');
  assert.throws(() => parseArgs(['--symbol', 'draw', '--system', 'lighting']), /exactly one/);
  assert.throws(() => parseArgs(['--symbol', 'x', '--max-chars', '10']), /256/);
  assert.throws(() => parseArgs(['--find', 'draw', '--line', '1']), /require --symbol/);
  const clipped = bound('x'.repeat(9000), 1000);
  assert.ok(clipped.length <= 1000);
  assert.match(clipped, /output clipped/);
});

test('actual movement context shows guide, call sites and test mentions without a full file', () => {
  const system = cli('--system', 'movement');
  assert.equal(system.status, 0, system.stderr);
  assert.match(system.stdout, /systems\/movement\.md/);
  assert.match(system.stdout, /movementSegment: \d+-\d+/);
  assert.match(system.stdout, /Suggested check: node battlemap\/tools\/check\.cjs movement sync/);
  assert.ok(system.stdout.length < 8001);
  const symbol = cli('--symbol', 'movementSegment', '--limit', '5', '--max-lines', '6');
  assert.equal(symbol.status, 0, symbol.stderr);
  assert.match(symbol.stdout, /Symbol: movementSegment \(1 definition candidate\)/);
  assert.match(symbol.stdout, /carrySegment/);
  assert.match(symbol.stdout, /ceilingFlightFits/);
  assert.match(symbol.stdout, /hover-altitude\.test\.cjs/);
  assert.match(symbol.stdout, /Definition excerpt:/);
  assert.match(symbol.stdout, /more lines/);
});

test('actual ambiguous definitions are not silently selected; line filter disambiguates', () => {
  const finder = cli('--symbol', 'candidate');
  assert.equal(finder.status, 0, finder.stderr);
  assert.match(finder.stdout, /Ambiguous name/);
  assert.doesNotMatch(finder.stdout, /Definition excerpt:/);
  const engine = fs.readFileSync(path.resolve(__dirname, '../studio-engine.js'), 'utf8');
  const at = engine.indexOf('function candidate(');
  assert.ok(at >= 0);
  const line = engine.slice(0, at).split('\n').length;
  const exact = cli('--symbol', 'candidate', '--file', 'studio-engine.js', '--line', String(line), '--max-chars', '900');
  assert.equal(exact.status, 0, exact.stderr);
  assert.match(exact.stdout, /1 definition candidate/);
  assert.ok(exact.stdout.trimEnd().length <= 900);
  assert.match(exact.stdout, /output clipped/);
});

test('member methods are not falsely mapped to unrelated same-name declarations', () => {
  const result = cli('--symbol', 'compileWallPath', '--no-body');
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /flattenWallPath at line/);
  assert.match(result.stdout, /Unresolved member-call names/);
  assert.doesNotMatch(result.stdout, /get at line .* → /);
});

test('find and nonexistent symbol work with bounded, explicit results', () => {
  const result = cli('--find', 'ceiling', '--limit', '3', '--file', 'studio-ceiling-movement.js');
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Matches: [1-9]/);
  assert.match(result.stdout, /studio-ceiling-movement\.js/);
  const missing = cli('--symbol', 'definitelyNotABattlemapName_931');
  assert.notEqual(missing.status, 0);
  assert.match(missing.stderr, /No matching definition/);
});
