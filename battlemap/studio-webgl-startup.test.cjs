const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, 'studio-webgl.js'), 'utf8');
const helper = source.match(/function studioWebGLDrawEnabled\(\)\{[^{}]*\}/)?.[0];

assert.match(source, /let studioWebGLEnabled=true,studioWebGLBuildOptIn=false/);
assert.ok(helper, 'the renderer gating helper must exist');

test('Build startup stays Standard by default while Build opt-in and Play WebGL remain available', () => {
  const sandbox = { studioWebGLEnabled: true, studioWebGLBuildOptIn: false, playing: false };
  vm.createContext(sandbox);
  vm.runInContext(helper, sandbox);
  assert.equal(sandbox.studioWebGLDrawEnabled(), false);

  sandbox.studioWebGLBuildOptIn = true;
  assert.equal(sandbox.studioWebGLDrawEnabled(), true);

  sandbox.playing = true;
  sandbox.studioWebGLBuildOptIn = false;
  assert.equal(sandbox.studioWebGLDrawEnabled(), true);

  sandbox.studioWebGLEnabled = false;
  assert.equal(sandbox.studioWebGLDrawEnabled(), false);
});
