const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const tools = fs.readFileSync(path.join(__dirname, 'studio-player-tools.js'), 'utf8');
const engine = fs.readFileSync(path.join(__dirname, 'studio-engine.js'), 'utf8');
const webgl = fs.readFileSync(path.join(__dirname, 'studio-webgl.js'), 'utf8');
const interactions = fs.readFileSync(path.join(__dirname, 'studio-interactions.js'), 'utf8');

test('DM tool shortcuts use the shared S/R/A/T/M defaults in Build and Play', () => {
  assert.match(tools, /defaults=\{select:'s',area:'a',target:'t',measure:'r',marquee:'m'\}/);
  assert.match(tools, /const dm=roomProfile\?\.gm!==false,player=roomProfile\?\.gm===false&&playing/);
  assert.match(tools, /if\(!dm&&!player\)return/);
  assert.match(tools, /if\(action==='marquee'\)/);
  assert.match(tools, /if\(action==='area'\)areaButton\.click\(\)/);
});

test('typing and open dialogs keep shortcuts from firing', () => {
  assert.match(tools, /e\.target\?\.closest\?\.\('input,textarea,select,\[contenteditable\]'\)\|\|document\.querySelector\('dialog\[open\]'\)/);
});

test('grid hold releases on keyup, blur, and hidden document', () => {
  assert.ok(tools.includes("window.addEventListener('keyup',e=>{if(gridHeldCode&&e.code===gridHeldCode){releaseGrid()"));
  assert.ok(tools.includes("window.addEventListener('blur',()=>{releaseGrid();release()}"));
  assert.ok(tools.includes("document.addEventListener('visibilitychange',()=>{if(document.hidden){releaseGrid();release()"));
});

test('Build and Play mode changes leave renderer and panel arrangement alone', () => {
  const modeChange = engine.match(/el\('mode'\)\.onchange=\(\)=>\{([\s\S]*?)\n\};/)?.[1];
  assert.ok(modeChange);
  assert.doesNotMatch(modeChange, /studioWebGL|detachPanel|closeLaptopPanels|showRolls|showInitiative|showCamera|restorePanelView/);
  assert.match(webgl, /let studioWebGLEnabled=true/);
});

test('WebGL is available in 3D Build and Play, retaining the top-down limitation', () => {
  const availability = webgl.match(/function studioWebGLUnavailableReason\(\)\{([\s\S]*?)\n\}/)?.[1];
  assert.ok(availability);
  assert.match(availability, /if\(topDown\)/);
  assert.doesNotMatch(availability, /!playing/);
});

test('panel placements default docked and saved detached layouts restore', () => {
  assert.match(interactions, /const panelPlacement=\{rolls:\{detached:false\},initiative:\{detached:false\},resources:\{detached:false\}\}/);
  assert.match(interactions, /const placement=\{detached:saved\.detached===true\}/);
  assert.match(interactions, /showRolls\(true\);\s*$/);
});
