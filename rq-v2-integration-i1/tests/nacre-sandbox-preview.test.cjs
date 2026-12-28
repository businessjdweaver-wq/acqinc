'use strict';

const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { runInNewContext } = require('node:vm');
const test = require('node:test');
const catalog = require('../character-catalog.js');
const roster = require('../content/three-star-roster.js');
const drafts = require('../content/modular-drafts.js');

const canonical = 'assets/sprites/three-star/rqv2-nacre-of-reeds-idle.png';
const preview = 'assets/sprites/three-star/rqv2-nacre-of-reeds-compact-88-preview-idle.png';
const cressCanonical = 'assets/sprites/three-star/rqv2-cress-idle.png';
const cressPreview = 'assets/sprites/three-star/rqv2-cress-compact-88-preview-idle.png';
const previews = new Map([['nacre-of-reeds',preview],['cress',cressPreview]]);
const root = join(__dirname, '..');
const source = readFileSync(join(root, 'content/sandbox-characters.js'), 'utf8');
const published = JSON.parse(readFileSync(join(root, 'content/three-star-redesign-drafts.json'), 'utf8'));
const allowed = new Set(roster.roster.map(record => roster.character(record,catalog.tileColorNames).sandboxSprite).concat(preview,cressPreview));

function fixture() {
  const heads = [];
  const window = {
    RQCharacterCatalog: catalog,
    RQThreeStar: roster,
    RQModularDrafts: drafts,
    RQContentRegistry: {
      planRegistry: () => [],
      loadRegistry: () => new Map(),
      approvedSpritePaths: () => new Map(),
      creatureSizeMetadata: () => ({})
    },
    RQRelease: {url: path => path},
    localStorage: {getItem: () => null}
  };
  const fetch = async (path, opts) => {
    if (opts?.method === 'HEAD') {
      heads.push(path);
      return {ok: allowed.has(path), headers: {get: () => 'image/png'}};
    }
    const files = {
      'content/registry.json': {},
      'content/legacy-character-ids.json': [],
      'assets/sprites/roster-manifest.json': {},
      'content/three-star-redesign-drafts.json': published
    };
    assert.ok(Object.hasOwn(files,path), 'unexpected fixture path '+path);
    return {ok:true,json:async()=>files[path]};
  };
  runInNewContext(source,{window,fetch});
  return {api:window.RQSandboxCharacters,heads};
}

test('Nacre and Cress previews only change the sandbox sprite path for the three-star test mode', async () => {
  const {api,heads} = fixture();
  const standard = await api.load({includeModular:false});
  const sandbox = await api.load({includeModular:true});
  assert.equal(standard.heroes.get('nacre-of-reeds').sandboxSprite, canonical);
  assert.equal(api.threeStarHeroes().get('nacre-of-reeds').sandboxSprite, canonical);
  assert.equal(sandbox.heroes.get('nacre-of-reeds').sandboxSprite, preview);
  assert.equal(standard.heroes.get('cress').sandboxSprite, cressCanonical);
  assert.equal(api.threeStarHeroes().get('cress').sandboxSprite, cressCanonical);
  assert.equal(api.threeStarHeroes({previewNacre:true}).get('cress').sandboxSprite, cressCanonical);
  assert.equal(api.threeStarHeroes({previewNacre:true}).get('nacre-of-reeds').sandboxSprite, preview);
  assert.equal(sandbox.heroes.get('cress').sandboxSprite, cressPreview);
  assert.equal(sandbox.publishedDrafts.get('sandbox-redesign-cress').sandboxSprite, cressPreview);
  assert.ok(heads.includes(cressPreview));
  assert.ok(!heads.includes(cressCanonical));
  assert.equal(sandbox.publishedDraftError,'');
  assert.equal(sandbox.publishedDrafts.get('sandbox-redesign-nacre-of-reeds').sandboxSprite, preview);
  assert.ok(heads.includes(preview));
  assert.ok(!heads.includes(canonical));
  assert.equal(standard.publishedDrafts.size,0);
  for (const [id,hero] of standard.heroes) {
    const current = sandbox.heroes.get(id);
    assert.equal(current.sandboxSprite, previews.get(id)||hero.sandboxSprite);
    assert.equal(JSON.stringify({...current,sandboxSprite:hero.sandboxSprite}),JSON.stringify(hero));
  }
  for (const row of published) {
    const hero = sandbox.publishedDrafts.get(row.id);
    assert.equal(hero.spriteKey,row.spriteKey);
    assert.equal(hero.sandboxSprite, previews.get(row.spriteKey)||standard.heroes.get(row.spriteKey).sandboxSprite);
    assert.equal(hero.max,row.baseHp);
  }
  const png=readFileSync(join(root,preview));
  assert.deepEqual([...png.subarray(0,8)],[137,80,78,71,13,10,26,10]);
  assert.equal(png.readUInt32BE(16),520);
  assert.equal(png.readUInt32BE(20),524);
  const cressPng=readFileSync(join(root,cressPreview));
  assert.deepEqual([...cressPng.subarray(0,8)],[137,80,78,71,13,10,26,10]);
  assert.equal(cressPng.readUInt32BE(16),496);
  assert.equal(cressPng.readUInt32BE(20),532);
});
