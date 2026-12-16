const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const engine = fs.readFileSync(path.join(__dirname, 'studio-engine.js'), 'utf8');
const roomSync = fs.readFileSync(path.join(__dirname, 'studio-room-sync.js'), 'utf8');

function sourceBetween(source, start, end) {
  const startOffset = source.indexOf(start);
  const endOffset = source.indexOf(end, startOffset + start.length);
  assert.ok(startOffset >= 0 && endOffset > startOffset, 'expected production handler source');
  return source.slice(startOffset, endOffset);
}

const source = [
  sourceBetween(roomSync, 'function ownsRoomStandee(', 'function syncAccountControllers('),
  sourceBetween(engine, 'function unoccupiedCameraSpace(', "canvas.addEventListener('pointercancel'"),
  engine.match(/^function playerScenePaused\(\).*$/m)[0],
  sourceBetween(engine, 'canvas.onpointerdown=e=>{\n if(moveConfirmPending)', 'const phoneLayout=matchMedia('),
].join('\n');

const standee = {type: 'standee', roomId: 'hero', z: 0, controllerNames: ['owner']};
const floorFace = {z: 0};
const standeeFace = {standee: true, p: standee};
const noop = () => {};

function pointerDown({profile = 'owner', paused = false, zoomPreview = false, terrainOnly = false} = {}) {
  const state = {
    canvas: {setPointerCapture: noop},
    window: {},
    playStandeeGroup: new Set(),
    roomProfile: {gm: false, name: profile},
    roomState: {active: true, paused},
    playing: true,
    phoneLayout: {matches: false},
    linkingInitiative: null,
    marqueeMode: false,
    cameraDetailTimer: null,
    zoomTransformActive: zoomPreview,
    panSettleTimer: null,
    preferences: {terrainLeft: 0},
    visionMarkers: {querySelector: () => null},
    coords: () => [10, 10],
    cameraOrbitPoint: () => [0, 0, 0],
    angle: 0,
    tilt: 0.7,
    clearTimeout: noop,
    draw(action) {
      assert.equal(action, 'Camera settled');
      state.zoomTransformActive = false;
    },
    hit(x, y, exclude, surfaceOnly, accept) {
      if (!accept) return floorFace;
      return !state.zoomTransformActive && !terrainOnly && accept(standeeFace) ? standeeFace : null;
    },
    hitArea: () => null,
    hitPlayerTemplateControl: () => null,
    canEditDifficultTerrain: () => false,
    statusAt: () => null,
    startVolumeResize: () => false,
    hitAreaOrigin: () => null,
    composerPointerDown: () => false,
    dismissStatus: noop,
    armBoardPing: noop,
    closeStandeeHud: noop,
    drawStandeeNames: noop,
    recordStandeeInput: noop,
    refresh: noop,
  };
  for (const name of [
    'moveConfirmPending', 'playerNoteMoveDraft', 'carry', 'drag', 'panMode', 'cameraFocusHeld',
    'measuring', 'facingTarget', 'spellPlacement', 'pendingPolymorph', 'visionTool', 'areaOrigin',
    'floorEdit', 'repeatSource', 'cutter', 'areaMode', 'journalPlacing', 'tool', 'tokenTool',
    'brush', 'topDown', 'selectedPlayerTemplateId', 'terrainLocked', 'gmVisionArmed', 'selected',
  ]) state[name] = null;

  vm.runInNewContext(source, state);
  state.canvas.onpointerdown({button: 0, pointerId: 1, pointerType: 'mouse', preventDefault: noop});
  return state;
}

test('starts a standee drag when owned art overlaps the terrain hit', () => {
  assert.equal(pointerDown().drag.standee, standee);
});

test('settles the zoom preview before picking the owned standee', () => {
  const state = pointerDown({zoomPreview: true});
  assert.equal(state.zoomTransformActive, false);
  assert.equal(state.drag.standee, standee);
});

test('preserves camera gestures on empty terrain, paused scenes, and unowned standees', () => {
  for (const options of [{terrainOnly: true}, {paused: true}, {profile: 'another-player'}]) {
    assert.equal(pointerDown(options).drag.orbit, true);
  }
});
