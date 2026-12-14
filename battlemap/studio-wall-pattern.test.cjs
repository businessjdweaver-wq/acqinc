const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const engine = fs.readFileSync(path.join(__dirname, 'studio-engine.js'), 'utf8');
const room = fs.readFileSync(path.join(__dirname, 'studio-room-sync.js'), 'utf8');
const slice = (source, from, to) => {
  const start = source.indexOf(from);
  const end = source.indexOf(to, start + from.length);
  assert.ok(start >= 0 && end > start);
  return source.slice(start, end);
};
const url = 'https://businessjdweaver-wq.github.io/acqinc/battlemap/art/wall-patterns/' + 'a'.repeat(64) + '.webp';
const {wallPathValidationIssue, pathWallDefaults} = new Function(
  'maxHeight', 'compileWallPath',
  slice(engine, 'const pathWallDefaults=', 'const pathWallCache=') +
  slice(engine, 'function portcullisSettingsIssue(', 'let wallTool=') +
  'return {wallPathValidationIssue,pathWallDefaults};'
)(60, () => ({samples:[{},{}],length:2,invalid:[]}));
const wall = ({customPattern={url,name:'Roots'}, ...props}={}) => ({
  ...pathWallDefaults, id:'wall', nodes:[{p:[1,1]},{p:[3,1]}], openings:[], customPattern, ...props
});

test('wall validation keeps old scenes and accepts independently scaled hosted patterns', () => {
  for (const texture of ['plain','brick','roughRock','roots','interwovenRoots','vineBrick','planks','mesa']) {
    const legacy = wall({texture});
    for (const field of ['customPattern','patternScaleX','patternScaleY','patternOpacity']) delete legacy[field];
    assert.equal(wallPathValidationIssue([legacy]), null);
  }
  assert.equal(wallPathValidationIssue([wall({patternScaleX:16,patternScaleY:.125,patternOpacity:0})]), null);
  assert.equal(wallPathValidationIssue([wall({customPattern:null})]), null);
});

test('wall validation rejects external URLs, inline data, extra fields and bad scales', () => {
  for (const pattern of [
    {url:'data:image/webp;base64,FAKE',name:'Roots'},
    {url:url.replace('businessjdweaver-wq.github.io','untrusted.example'),name:'Roots'},
    {url:url+'?other=1',name:'Roots'},
    {url:url+'\n',name:'Roots'},
    {url,name:' '},
    {url,name:'Roots',binary:'FAKE'},
  ]) assert.match(wallPathValidationIssue([wall({customPattern:pattern})]), /hosted WebP/);
  for (const props of [{patternScaleX:.1},{patternScaleY:17},{patternOpacity:1.1}]) {
    assert.match(wallPathValidationIssue([wall(props)]), /field pattern/);
  }
});

test('scene delta carries the same small reference on every wall and applies replacements', () => {
  const {sceneDelta, applySceneChange} = new Function('buckets',
    slice(room, 'function canonicalSceneValue(', 'function scheduleRoomPatch(') +
    'return {sceneDelta,applySceneChange};'
  )(['areas']);
  const old = {areas:[{roomId:'appearance',wallPaths:[wall({customPattern:null}),wall({id:'other',customPattern:null})]}]};
  const next = {areas:[{roomId:'appearance',wallPaths:[wall(),wall({id:'other'})]}]};
  const changes = sceneDelta(old, next);
  assert.equal(changes.length,1);
  assert.ok(JSON.stringify(changes).length < 1600);
  const player = structuredClone(old);
  for (const change of changes) applySceneChange(player, structuredClone(change));
  assert.deepEqual(player,next);
  assert.deepEqual(sceneDelta(next,player),[]);
});
