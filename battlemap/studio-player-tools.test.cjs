const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const toolsSource = fs.readFileSync(path.join(__dirname, 'studio-player-tools.js'), 'utf8');
const engineSource = fs.readFileSync(path.join(__dirname, 'studio-engine.js'), 'utf8');
const start = toolsSource.indexOf("window.addEventListener('keydown',e=>{");
const end = toolsSource.indexOf('\n },true);', start);
assert.ok(start >= 0 && end > start, 'expected player tools keydown handler');
const bodyStart = start + "window.addEventListener('keydown',e=>{".length;
const handlerSource = toolsSource.slice(bodyStart, end);

function keydown({playing, carry = null}) {
  const event = {
    key: 'r', code: 'KeyR', repeat: false,
    ctrlKey: false, metaKey: false, altKey: false, shiftKey: false,
    target: {closest: () => null},
    prevented: false, stopped: false,
    preventDefault() { this.prevented = true; },
    stopImmediatePropagation() { this.stopped = true; },
  };
  const context = {
    keys: () => ({flags: 'f', grid: 'g', select: 's', area: 'a', target: 't', measure: 'r'}),
    document: {querySelector: () => null}, playing, carry,
    roomProfile: {gm: true}, drag: null,
    spellPlacement: null, pendingPolymorph: null, visionTool: null,
    journalPlacing: false, playerNoteMoveDraft: null,
  };
  vm.runInNewContext(`(function(e){${handlerSource}\n})`, context)(event);
  return event;
}

test('Build mode R remains available to the GM terrain rotate shortcut', () => {
  const event = keydown({playing: false});
  assert.equal(event.prevented, false);
  assert.equal(event.stopped, false);
  assert.match(engineSource, /if\(e\.key\.toLowerCase\(\)==='r'\)el\('rotate'\)\.click\(\);/);
});

test('Play mode consumes R even when another action blocks measuring', () => {
  const event = keydown({playing: true, carry: {piece: {type: 'terrain'}}});
  assert.equal(event.prevented, true);
  assert.equal(event.stopped, true);
});
