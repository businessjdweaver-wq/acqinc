'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { inspect, prepare } = require('./release.cjs');

function fixture(v = '1.882') {
  return '<!-- historic v1.406 -->\n<link rel="stylesheet" href="./studio.css?build=' + v +
    '">\n<span id="battlemapBuild">v' + v + '</span>\n<script src="./studio-bootstrap.js?build=' +
    v + '"></script>\n<p>Other text v1.882</p>\n';
}

test('reads the three current markers, ignoring unrelated text', () => {
  assert.equal(inspect(fixture()), '1.882');
});

test('prepares precisely the visible and two cache markers', () => {
  const result = prepare(fixture(), '1.882');
  assert.equal(result.next, '1.883');
  assert.equal(result.updated, fixture('1.883'));
});

test('advances the integer serial with padding, not a decimal version', () => {
  assert.equal(prepare(fixture('1.999'), '1.999').next, '1.1000');
  assert.equal(prepare(fixture('1.009'), '1.009').next, '1.010');
});

test('rejects mismatched, missing, duplicate, commented and extra markers', () => {
  const source = fixture();
  assert.throws(() => inspect(source.replace('studio.css?build=1.882', 'studio.css?build=1.881')), /Version mismatch/);
  assert.throws(() => inspect(source.replace('id="battlemapBuild"', 'id="other"')), /expected exactly one/i);
  assert.throws(() => inspect(source + '<span id="battlemapBuild">v1.882</span>'), /expected exactly one/i);
  assert.throws(() => inspect(source + '<link href="./studio.css">'), /stylesheet reference/);
  assert.throws(() => inspect(source.replace('<span id="battlemapBuild">v1.882</span>', '<!-- <span id="battlemapBuild">v1.882</span> -->')), /commented-out/);
  assert.throws(() => inspect(source + '<script src="new.js?build=1.882"></script>'), /two build query/);
});

test('refuses to increment an already prepared or stale build', () => {
  assert.throws(() => prepare(fixture('1.883'), '1.882'), /differs from base/);
  assert.throws(() => prepare(fixture('1.881'), '1.882'), /differs from base/);
});
