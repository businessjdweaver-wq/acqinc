const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, 'studio-interactions.js'), 'utf8');
const begin = source.indexOf('function currentCombatSheetStandee(');
const end = source.indexOf('function combatPanelOverlaps(', begin);
assert.ok(begin >= 0 && end > begin, 'combat sheet lifecycle functions must be present');
const lifecycle = source.slice(begin, end);

function harness({old, current, scene = 'scene-a', sheetScene = 'scene-a', player = true, popout = false} = {}) {
 const closed = [];
 const updates = [];
 const dialog = {
  open: true, close() { this.open = false; closed.push('closed'); },
  getBoundingClientRect() {return {left: 10, right: 100, top: 10, bottom: 100};}
 };
 const currentTokens = current ? [current] : [];
 const context = {
  tokens: currentTokens, playCombatStandee: old, selected: old,
  playCombatSheetSceneId: sheetScene,
  playing: true, roomState: {sceneId: scene}, roomProfile: {gm: !player},
  playCombatStats: null, spellbookHost: popout ? {} : null,
  el(id) {assert.equal(id, 'playCombatDialog'); return dialog;},
  standeeHidden() {return false;},
  canUsePlayerRolls(token) {return currentTokens.includes(token);},
  ddbCharacterIdFromUrl(url) {return url ? url.split('/').pop() : null;},
  openOwnedStandeeCombat(token) {updates.push(['player', token]);},
  openPlayCombat(token) {updates.push(['gm', token]);},
  playCombatTokenBounds() {return {left: 20, right: 30, top: 20, bottom: 30};},
  combatPanelOverlaps() {return true;},
  positionPlayCombat() {return false;}
 };
 vm.createContext(context);
 vm.runInContext(lifecycle, context);
 return {context, dialog, closed, updates, draw: () => vm.runInContext('updatePlayCombatStats()', context)};
}

test('HP snapshot rebinds to current standee without closing an embedded sheet', () => {
 const old = {type: 'standee', roomId: 'hero-a', hp: 20};
 const current = {...old, hp: 15};
 const app = harness({old, current});
 app.draw();
 assert.equal(app.context.playCombatStandee, current);
 assert.equal(app.context.selected, current);
 assert.equal(app.dialog.open, true);
 assert.deepEqual(app.closed, []);
});

test('pop-out sheet survives standee replacement', () => {
 const old = {type: 'standee', roomId: 'hero-a'};
 const app = harness({old, current: {...old}, popout: true});
 app.draw();
 assert.equal(app.dialog.open, true);
 assert.deepEqual(app.closed, []);
});

test('scene transfer relinks by shared character identity and reloads its profile once', () => {
 const old = {type: 'standee', roomId: 'old-placement', characterRoomId: 'hero-a'};
 const current = {type: 'standee', roomId: 'new-placement', characterRoomId: 'hero-a'};
 const app = harness({old, current, scene: 'scene-b'});
 app.draw();
 app.draw();
 assert.equal(app.context.playCombatStandee, current);
 assert.equal(app.dialog.open, true);
 assert.deepEqual(app.updates, [['player', current]]);
});

test('removed or no-longer-accessible character closes the sheet', () => {
 const app = harness({old: {type: 'standee', roomId: 'hero-a'}, current: {type: 'standee', roomId: 'hero-b'}});
 app.draw();
 assert.equal(app.dialog.open, false);
 assert.equal(app.context.playCombatStandee, null);
 assert.deepEqual(app.closed, ['closed']);
});

test('a crowded viewport must not close the embedded sheet', () => {
 const token = {type: 'standee', roomId: 'hero-a'};
 const app = harness({old: token, current: token});
 app.draw();
 assert.equal(app.dialog.open, true);
 assert.deepEqual(app.closed, []);
});
