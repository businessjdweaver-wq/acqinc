const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, 'studio-webgl.js'), 'utf8');
const start = source.indexOf('function studioWebGLUnavailableReason(){');
assert.notEqual(start, -1);
const end = source.indexOf('\n}', start);
assert.notEqual(end, -1);
const unavailableReason = source.slice(start, end + 2);

test('WebGL startup remains on the standard renderer in Build and stays available in 3D Play', () => {
  const sandbox = {
    playing: false, topDown: false, floorEdit: false, floorSceneEditing: false,
    windowPreview: false, areas: [], webGLFloorImage: () => null,
  };
  vm.createContext(sandbox);
  vm.runInContext(unavailableReason, sandbox);
  assert.equal(sandbox.studioWebGLUnavailableReason(), 'WebGL is available in 3D Play.');

  sandbox.playing = true;
  assert.equal(sandbox.studioWebGLUnavailableReason(), '');
});
