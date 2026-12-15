const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const engine = fs.readFileSync(path.join(__dirname, 'studio-engine.js'), 'utf8');
const webgl = fs.readFileSync(path.join(__dirname, 'studio-webgl.js'), 'utf8');

function functionBlock(source, name, nextName) {
  const start = source.indexOf('function ' + name + '(');
  const end = source.indexOf('function ' + nextName + '(', start + 1);
  assert.ok(start >= 0 && end > start, `could not find ${name} block`);
  return source.slice(start, end);
}

function webglMaterial(image) {
  const sandbox = {
    preferences: { graphicsQuality: 0 },
    validWallPatternUrl: url => url === 'https://patterns.test/wall.webp',
    getArt: () => image,
    studioWebGLWallPatternLoads: new WeakSet(),
    studioWebGLFrame: null,
    draw() {},
    studioWebGLDoorUV: () => null,
    studioWebGLPatternTile: () => null,
    studioWebGLPatternLayer: () => null,
    biologicalPatterns: {},
    barnWall: () => false,
    texture: () => image,
    gridLimit: () => 20,
    groundStampKey: () => 'ground',
    roomFloorTile: () => image,
    wallContainsPoint: () => false,
    studioWebGLFloorSource: {},
    studioWebGLMapsFloorImage: () => false
  };
  vm.createContext(sandbox);
  vm.runInContext(functionBlock(webgl, 'studioWebGLMaterial', 'studioWebGLMapsFloorImage') +
    '\nthis.materialForTest=studioWebGLMaterial;', sandbox);
  return (face) => sandbox.materialForTest(face, null, null, null, []);
}

function canvasPainter() {
  const transforms = [], fills = [];
  const ctx = {
    save() {}, restore() {}, beginPath() {}, moveTo() {}, lineTo() {}, closePath() {}, clip() {},
    transform(...args) { transforms.push(args); },
    fillRect(...args) { fills.push(args); },
    set fillStyle(value) { this._fillStyle = value; }
  };
  const sandbox = {
    biologicalPatterns: {},
    textureTestEffect: '',
    ctx,
    point: (x, y, z) => [x * 10, (y + z) * 10],
    patternLayers: () => [],
    repeatPattern: image => image,
    scenePattern: () => null,
    measurePaint: (_name, callback) => callback(),
    drawRepeatedPatternBitmap() {}
  };
  vm.createContext(sandbox);
  vm.runInContext(functionBlock(engine, 'drawPatternLayersImpl', 'editPattern') +
    '\nthis.paintForTest=drawPatternLayersImpl;', sandbox);
  return { paint: sandbox.paintForTest, transforms, fills };
}

const sourceImage = { naturalWidth: 200, naturalHeight: 100 };
const wallFace = ({ origin = [0, 0], distance = 0, scaleX = 2, scaleY = 1, opacity = .4 } = {}) => ({
  world: [[origin[0], origin[1], 0], [origin[0] + 1, origin[1], 0],
    [origin[0] + 1, origin[1], 1], [origin[0], origin[1], 1]],
  p: { type: 'volume' },
  pathWall: { customPattern: { url: 'https://patterns.test/wall.webp', name: 'test' },
    texture: 'brick', patternScaleX: scaleX, patternScaleY: scaleY, patternOpacity: opacity },
  sidePattern: { origin, along: [1, 0], distance },
  projected: [[0, 0], [10, 0], [10, 10], [0, 10]],
  z: null
});

test('Canvas custom wall pattern uses separate aspect-aware repeat scales', () => {
  const painter = canvasPainter();
  const face = wallFace();
  painter.paint(null, face, sourceImage, { x: 2, y: .5 }, false);
  assert.equal(painter.transforms.length, 1);
  const [a, b, c, d] = painter.transforms[0];
  assert.equal(a, .1); // 10 screen pixels / (200 image pixels / 2 world units)
  assert.equal(d, -.05); // 10 screen pixels / (100 image pixels / .5 world units)
  assert.equal(b, 0);
  assert.equal(c, 0);

  painter.paint(null, wallFace({ origin: [1, 0], distance: 1 }), sourceImage, { x: 2, y: .5 }, false);
  const [firstLeft, , firstWidth] = painter.fills[0];
  const [secondLeft] = painter.fills[1];
  assert.equal(firstLeft + firstWidth, secondLeft); // adjacent segment starts at the previous segment's repeat phase

  painter.paint(null, face, sourceImage, { x: 4, y: .5 }, false);
  const [nextA, , , nextD] = painter.transforms[2];
  assert.equal(nextA, a * 2);
  assert.equal(nextD, d); // changing X does not change vertical scale

  painter.paint(null, face, sourceImage, { x: 2, y: 1 }, false);
  const [, , , tallerD] = painter.transforms[3];
  assert.equal(tallerD, d * 2);
});

test('WebGL custom wall pattern keeps phase continuous and returns independent UV scales and opacity', () => {
  const materialFor = webglMaterial(sourceImage);
  const first = materialFor(wallFace({ origin: [0, 0], distance: 0 }));
  const second = materialFor(wallFace({ origin: [1, 0], distance: 1 }));
  assert.equal(first.image, sourceImage);
  assert.equal(first.opacity, .4);
  assert.equal(first.uv([1, 0, 0])[0], second.uv([1, 0, 0])[0]);
  assert.equal(first.uv([2, 0, 0])[0], 1); // X period is 2 world units
  assert.equal(first.uv([0, 0, 1])[1], -2); // Y period is .5 world units (2:1 image)

  const widerX = materialFor(wallFace({ scaleX: 4, scaleY: 1 }));
  const tallerY = materialFor(wallFace({ scaleX: 2, scaleY: 2 }));
  assert.equal(widerX.uv([0, 0, 1])[1], first.uv([0, 0, 1])[1]);
  assert.equal(tallerY.uv([2, 0, 0])[0], first.uv([2, 0, 0])[0]);
  assert.equal(tallerY.uv([0, 0, 1])[1], -1);
});

test('WebGL shader composites custom pattern alpha over the wall base with its opacity', () => {
  assert.match(webgl, /materialCutout>2\.5\?art\.a\*clamp\(materialCutout-3\.,0\.,1\.\):art\.a/);
  assert.match(webgl, /material\?\.opacity!==undefined\?3\+Math\.max\(0,Math\.min\(1,material\.opacity\)\)/);
});

test('WebGL rejects an empty wall atlas layer and retries before caching it', () => {
  const image = { src: 'https://patterns.test/wall.webp' };
  const expected = new Uint8Array([0, 0, 0, 255]);
  let layer = new Uint8Array(4);
  let dropCount = 2;
  let framebuffer = 'previous';
  const redraws = [];
  const timers = [];
  const gl = {
    FRAMEBUFFER_COMPLETE: 1,
    isContextLost: () => false,
    activeTexture() {},
    bindTexture() {},
    texSubImage3D(...args) {
      assert.equal(args.length, 11);
      if (dropCount-- <= 0) layer = args.at(-1).slice();
    },
    createFramebuffer: () => 'readback',
    getParameter: () => framebuffer,
    bindFramebuffer(_target, value) { framebuffer = value; },
    framebufferTextureLayer() { assert.equal(framebuffer, 'readback'); },
    checkFramebufferStatus: () => gl.FRAMEBUFFER_COMPLETE,
    readPixels(...args) { args.at(-1).set(layer); }
  };
  const sandbox = {
    gl, atlas: {}, tileSize: 1, tiles: new Map(), contextId: 'renderer',
    wallUploadReadbackFbo: null, wallUploadRetryTimer: null, studioWebGLFrame: {},
    wallUploadFailures: new WeakMap(), wallUploadRetryImages: new Set(),
    wallProbeArmed: false, probeErrors: () => [],
    studioWebGL: { contextId: 'renderer' }, studioWebGLEnabled: true, layer: { hidden: false },
    setTimeout(callback) { timers.push(callback); return timers.length; },
    draw(action) { redraws.push(action); }
  };
  vm.createContext(sandbox);
  vm.runInContext(functionBlock(webgl, 'readAtlasLayer', 'probeAtlas') +
    functionBlock(webgl, 'redrawStudioWallPattern', 'studioGraphicsRecoveryEvent'), sandbox);
  assert.equal(sandbox.uploadWallPattern(image, 0, expected, false), -1);
  assert.equal(sandbox.tiles.has(image), false);
  assert.equal(sandbox.wallUploadFailures.get(image), 'waiting');
  assert.equal(framebuffer, 'previous');
  assert.equal(timers.length, 1);

  timers[0]();
  assert.equal(sandbox.studioWebGLFrame, null);
  assert.deepEqual(redraws, ['Wall pattern upload retry']);
  assert.equal(sandbox.wallUploadFailures.get(image), 'retry');
  assert.equal(sandbox.uploadWallPattern(image, 0, expected, true), 0);
  assert.equal(sandbox.tiles.get(image), 0);
  assert.equal(sandbox.wallUploadFailures.has(image), false);
  assert.equal(framebuffer, 'previous');
  assert.equal(timers.length, 1);
});
