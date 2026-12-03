const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const interactions = fs.readFileSync(require.resolve('./studio-interactions.js'), 'utf8');

function extractFunction(name) {
 const start = interactions.indexOf(`function ${name}(`);
 assert.notEqual(start, -1, `missing ${name}`);
 const open = interactions.indexOf('{', start);
 let depth = 0, quote = null, lineComment = false, blockComment = false, escape = false;
 for (let i = open; i < interactions.length; i++) {
  const char = interactions[i], next = interactions[i + 1];
  if (lineComment) { if (char === '\n') lineComment = false; continue; }
  if (blockComment) { if (char === '*' && next === '/') { blockComment = false; i++; } continue; }
  if (quote) {
   if (escape) { escape = false; continue; }
   if (char === '\\') { escape = true; continue; }
   if (char === quote) quote = null;
   continue;
  }
  if (char === '/' && next === '/') { lineComment = true; i++; continue; }
  if (char === '/' && next === '*') { blockComment = true; i++; continue; }
  if (char === '"' || char === "'" || char === '`') { quote = char; continue; }
  if (char === '{') depth++;
  if (char === '}' && --depth === 0) return interactions.slice(start, i + 1);
 }
 throw new Error(`unterminated ${name}`);
}

function loadHelpers(names, initial = {}) {
 const context = vm.createContext(initial);
 vm.runInContext(names.map(extractFunction).join('\n'), context);
 return context;
}

test('player journal pins merge public reveals and granted discoveries by stable flag id', () => {
 const context = loadHelpers(['currentPlayerJournalPins'], {
  areas: [
   { roomId: 'revealed', shape: 'journal_public', title: 'Public flag' },
   { roomId: 'granted', shape: 'journal_public', presentationOnly: true, presentation: { id: 'show', image: 'https://image.test/a.png' } },
   { roomId: 'unrelated', shape: 'journal_public', presentationOnly: true }
  ],
  journalAudienceState: { scene: 'scene-a', data: { pins: [
   { roomId: 'granted', shape: 'journal_public', title: 'Private discovery' },
   { roomId: 'another', shape: 'journal_public', title: 'Second discovery' }
  ] } },
  roomState: { sceneId: 'scene-a' }
 });

 const pins = Array.from(context.currentPlayerJournalPins());
 assert.deepEqual(pins.map(pin => pin.roomId), ['revealed', 'unrelated', 'granted', 'another']);
 assert.equal(pins.find(pin => pin.roomId === 'granted').title, 'Private discovery');
 assert.equal(pins.find(pin => pin.roomId === 'granted').presentation.image, 'https://image.test/a.png');
});

test('stale journal audience data from another scene is never merged into the current scene', () => {
 const context = loadHelpers(['currentPlayerJournalPins'], {
  areas: [{ roomId: 'public', shape: 'journal_public', title: 'Public' }],
  journalAudienceState: { scene: 'old-scene', data: { pins: [{ roomId: 'secret', shape: 'journal_public', title: 'Old discovery' }] } },
  roomState: { sceneId: 'new-scene' }
 });
 assert.deepEqual(Array.from(context.currentPlayerJournalPins(), pin => pin.roomId), ['public']);
});

test('only an active GM scene can own journal audience state', () => {
 const context = loadHelpers(['journalAudienceScene'], {
  roomProfile: { gm: true }, roomDraftAttached: true,
  roomState: { active: true, sceneId: 'scene-a', activeSceneId: 'scene-a' }, currentSceneId: 'scene-a'
 });
 assert.equal(context.journalAudienceScene(), 'scene-a');
 context.currentSceneId = 'scene-b';
 assert.equal(context.journalAudienceScene(), null);
 context.currentSceneId = 'scene-a'; context.roomProfile = { gm: false };
 assert.equal(context.journalAudienceScene(), null);
});

test('roll identity accepts local stable IDs and only server-verified remote IDs', () => {
 const context = loadHelpers(['journalCharacterOptions', 'journalCharacterIdForToken', 'journalResolveRollCharacter'], {
  journalAudienceCharacters: () => [
   { id: 'char-1', name: 'Ari', standeeIds: ['standee-1'] },
   { id: 'char-2', name: 'Bo', standeeIds: ['standee-2'] }
  ],
  tokens: [
   { roomId: 'standee-1', displayName: 'Ari' },
   { roomId: 'standee-2', displayName: 'Bo' }
  ],
  ddbCharacterIdFromUrl: () => null
 });
 assert.equal(context.journalCharacterIdForToken({ roomId: 'standee-1' }), 'char-1');
 assert.equal(context.journalResolveRollCharacter({ dataset: { journalCharacterId: 'char-2' } }), 'char-2');
 assert.equal(context.journalResolveRollCharacter({ dataset: {
  chatId: 'remote-1', journalCharacterId: 'char-2', journalVerifiedCharacterId: 'char-1'
 } }), 'char-1');
 assert.equal(context.journalResolveRollCharacter({ dataset: {
  chatId: 'remote-spoof', journalCharacterId: 'char-2'
 } }), '');
 assert.equal(context.journalResolveRollCharacter({ dataset: { chatId: 'remote-unlinked' } }), '');
});
