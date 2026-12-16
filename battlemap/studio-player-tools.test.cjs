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

function keydown({playing, carry = null, target = {closest: () => null}, key = 'r', modal = false, shiftKey = false}) {
  const event = {
    key, code: 'Key'+key.toUpperCase(), repeat: false,
    ctrlKey: false, metaKey: false, altKey: false, shiftKey,
    target,
    prevented: false, stopped: false,
    preventDefault() { this.prevented = true; },
    stopImmediatePropagation() { this.stopped = true; },
  };
  const context = {
    keys: () => ({flags: 'f', grid: 'g', select: 's', area: 'a', target: 't', measure: 'r'}),
    document: {querySelector: () => modal ? {} : null}, playing, carry,
    el: id => id === 'roomLobby' ? {hidden: true} : {open: false},
    mapShortcutEditing: target => target.isContentEditable,
    pathKey: 'w', wallDrag: null, floorSceneEditing: false,
    measuring: false, held: null, marqueeMode: false, route: null,
    areaMode: false, areaOrigin: null, areaPreview: null, facingTarget: null, panMode: false,
    currentSceneId: 'test', message() {}, refresh() {}, key: () => 'r',
    roomProfile: {gm: true}, drag: null,
    spellPlacement: null, pendingPolymorph: null, visionTool: null,
    journalPlacing: false, playerNoteMoveDraft: null,
  };
  vm.runInNewContext(`(function(e){${handlerSource}\n})`, context)(event);
  return event;
}

test('Build mode R measures and Shift+R remains available for terrain rotation', () => {
  assert.equal(keydown({playing: false}).stopped, true);
  assert.equal(keydown({playing: false, shiftKey: true}).stopped, false);
  assert.match(engineSource, /e\.shiftKey[^\n]*==='r'\)el\('rotate'\)\.click\(\);/);
});

test('Shortcuts respect editable targets and dialogs', () => {
  assert.equal(keydown({playing: false, target: {isContentEditable: true}}).stopped, false);
  assert.equal(keydown({playing: true, modal: true}).stopped, false);
});

test('Play mode consumes R even when another action blocks measuring', () => {
  const event = keydown({playing: true, carry: {piece: {type: 'terrain'}}});
  assert.equal(event.prevented, true);
  assert.equal(event.stopped, true);
});
