const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, 'studio-interactions.js'), 'utf8');

test('wall panel chaining is limited to Force and Stone panel presets', () => {
  assert.match(source, /const chainable=\['force-panel','stone-panel','stone-long'\]\.includes\(key\)/);
  assert.match(source, /const max=key==='fire-wall'\?1:chainable\?10:Infinity/);
  assert.match(source, /chain\.count>=chain\.max/);
});

test('default wall placement snaps to grid corners and cardinal directions; Alt preserves free aim', () => {
  const start = source.indexOf('function wallAnchor(');
  const end = source.indexOf('// Area origins', start);
  const build = new Function('el', 'worldToGrid', 'gridToWorld',
    source.slice(start, end) + 'return {wallAnchor,wallPlacementAngle};');
  const { wallAnchor, wallPlacementAngle } = build(() => ({checked:true}), (x,y) => [x,y], (x,y) => [x,y]);
  assert.deepEqual(wallAnchor([1.12,2.14,3]), [1,2,3]);
  assert.deepEqual(wallAnchor([1.4,2.1,3]), [1.4,2,3]);
  assert.deepEqual(wallAnchor([1.4,2.1,3],true), [1.4,2.1,3]);
  assert.equal(wallPlacementAngle(1,3,false), Math.PI/2);
  assert.equal(wallPlacementAngle(1,1,true), Math.PI/4);
});

test('wall chain submits each segment independently and leaves a failed save available to retry', () => {
  assert.match(source, /const saved=addPlacedArea\(placed,false\)/);
  assert.match(source, /if\(ok===false\)\{message\('Panel was not saved\./);
  assert.match(source, /if\(wallChainBusy\)return/);
});

test('wall rings and cylinders stay on the existing one-placement path', () => {
  assert.match(source, /if\(placed\.shape==='wall'\)\{/);
  assert.match(source, /addPlacedArea\(placed\);\s*if\(roomProfile\?\.gm!==false&&coneCaster/);
});
