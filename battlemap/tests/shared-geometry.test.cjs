'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { readSource, bootstrapParts, readEngineSources } = require('./source-loader.cjs');

test('both shared geometry sources load exactly once after the engine', () => {
  const parts = bootstrapParts();
  const engine = parts.indexOf('./studio-engine.js');
  assert.ok(engine >= 0);
  assert.deepEqual(parts.slice(engine + 1, engine + 3), [
    './studio-movement-geometry.js', './studio-wall-geometry.js',
  ]);
  assert.equal(new Set(parts).size, parts.length);
});

test('combined browser bootstrap parses as a single shared lexical scope', () => {
  // Mirror the actual loader concatenation, without executing DOM or network code.
  const combined = '(function () {\n' + bootstrapParts().map(readSource).join('\n;\n') + '\n})();\n';
  assert.doesNotThrow(() => new vm.Script(combined, { filename: 'battlemap-combined.js' }));
});

test('representative moved declarations are owned by the new files and available to source tests', () => {
  const engine = readSource('studio-engine.js'), combined = readEngineSources();
  for (const [file, names] of [
    ['studio-movement-geometry.js', ['standeeLocalFloor', 'movementSegment', 'flightTerrainBlocker', 'openPathDoorBlocksMover', 'standeeDetour']],
    ['studio-wall-geometry.js', ['flattenWallPath', 'wallOpeningFit', 'compileWallPath', 'sceneWallPaths']],
  ]) {
    const source = readSource(file);
    for (const name of names) {
      const marker = new RegExp('^function ' + name + '\\(', 'gm');
      assert.equal([...source.matchAll(marker)].length, 1, name + ' in ' + file);
      assert.equal([...engine.matchAll(marker)].length, 0, name + ' removed from engine');
      assert.equal([...combined.matchAll(marker)].length, 1, name + ' in source-test view');
    }
  }
});
