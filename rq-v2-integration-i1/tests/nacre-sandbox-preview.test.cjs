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
const newPreviews = [["soma","assets/sprites/three-star/rqv2-soma-compact-88-preview-idle.png",488,492],["latch","assets/sprites/three-star/rqv2-latch-compact-88-preview-idle.png",440,440],["hale","assets/sprites/three-star/rqv2-hale-compact-56-preview-idle.png",336,332],["juniper","assets/sprites/three-star/rqv2-juniper-compact-88-preview-idle.png",472,476],["yarrow","assets/sprites/three-star/rqv2-yarrow-compact-88-preview-idle.png",544,500],["vesper","assets/sprites/three-star/rqv2-vesper-compact-88-preview-idle.png",512,476],["ossa","assets/sprites/three-star/rqv2-ossa-compact-88-preview-idle.png",544,516],["bramblemane","assets/sprites/three-star/rqv2-bramblemane-compact-88-preview-idle.png",568,520],["kesh","assets/sprites/three-star/rqv2-kesh-compact-60-preview-idle.png",360,368],["gannet","assets/sprites/three-star/rqv2-gannet-compact-88-preview-idle.png",520,460],["wren","assets/sprites/three-star/rqv2-wren-compact-61-preview-idle.png",368,336],["umber","assets/sprites/three-star/rqv2-umber-compact-88-preview-idle.png",544,532],["tamar","assets/sprites/three-star/rqv2-tamar-compact-89-preview-idle.png",504,508],["dorrin","assets/sprites/three-star/rqv2-dorrin-compact-87-preview-idle.png",472,468],["zuri","assets/sprites/three-star/rqv2-zuri-compact-91-preview-idle.png",504,504],["rell","assets/sprites/three-star/rqv2-rell-compact-90-preview-idle.png",488,496],["puddlewick","assets/sprites/three-star/rqv2-puddlewick-compact-86-preview-idle.png",480,472],["fen","assets/sprites/three-star/rqv2-fen-compact-100-preview-idle.png",536,532]];
const previews = new Map([['nacre-of-reeds',preview],['cress',cressPreview],...newPreviews.map(([id,path])=>[id,path])]);
const root = join(__dirname, '..');
const source = readFileSync(join(root, 'content/sandbox-characters.js'), 'utf8');
const published = JSON.parse(readFileSync(join(root, 'content/three-star-redesign-drafts.json'), 'utf8'));
const allowed = new Set(roster.roster.map(record => roster.character(record,catalog.tileColorNames).sandboxSprite).concat([...previews.values()]));

function fixture(localRows=[]) {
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
    localStorage: {getItem: () => localRows.length?JSON.stringify(localRows):null}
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

test('Twenty previews preserve canonical artwork and small-creature sizing is sandbox-only', async () => {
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
    assert.equal(current.creatureSize,id==='kesh'?'small':hero.creatureSize);
    assert.equal(JSON.stringify({...current,sandboxSprite:hero.sandboxSprite,creatureSize:hero.creatureSize}),JSON.stringify(hero));
  }
  for (const row of published) {
    const hero = sandbox.publishedDrafts.get(row.id);
    assert.equal(hero.spriteKey,row.spriteKey);
    assert.equal(hero.sandboxSprite, previews.get(row.spriteKey)||standard.heroes.get(row.spriteKey).sandboxSprite);
    assert.equal(hero.max,row.baseHp);
    assert.equal(hero.creatureSize,sandbox.heroes.get(row.spriteKey).creatureSize);
  }
  for (const [id,path,width,height] of newPreviews) {
    const original = standard.heroes.get(id).sandboxSprite;
    assert.notEqual(original,path);
    assert.equal(api.threeStarHeroes().get(id).sandboxSprite,original);
    assert.equal(api.threeStarHeroes({previewNacre:true}).get(id).sandboxSprite,original);
    assert.equal(sandbox.heroes.get(id).sandboxSprite,path);
    assert.equal(sandbox.publishedDrafts.get('sandbox-redesign-'+id).sandboxSprite,path);
    assert.ok(heads.includes(path));
    assert.ok(!heads.includes(original));
    const image=readFileSync(join(root,path));
    assert.deepEqual([...image.subarray(0,8)],[137,80,78,71,13,10,26,10]);
    assert.equal(image.readUInt32BE(16),width);
    assert.equal(image.readUInt32BE(20),height);
    assert.equal(image[25],6,'RGBA PNG');
  }
  assert.equal(previews.size,roster.roster.length,'every three-star hero has a sandbox preview');
  const png=readFileSync(join(root,preview));
  assert.deepEqual([...png.subarray(0,8)],[137,80,78,71,13,10,26,10]);
  assert.equal(png.readUInt32BE(16),520);
  assert.equal(png.readUInt32BE(20),524);
  const cressPng=readFileSync(join(root,cressPreview));
  assert.deepEqual([...cressPng.subarray(0,8)],[137,80,78,71,13,10,26,10]);
  assert.equal(cressPng.readUInt32BE(16),496);
  assert.equal(cressPng.readUInt32BE(20),532);
});

test('Hale, Kesh and Wren match medium pixel pitch in normal and redesigned sandbox templates', async () => {
  const ids=['hale','kesh','wren'];
  const locals=published.filter(row=>ids.includes(row.spriteKey)).map(row=>({...row,id:'local-size-'+row.spriteKey}));
  const {api}=fixture(locals);
  const sandbox=await api.load({includeModular:true});
  assert.equal(sandbox.draftError,'');
  assert.equal(api.threeStarHeroes().get('kesh').creatureSize,'medium','canonical metadata unchanged');
  for(const id of ids){
  const hale=sandbox.heroes.get(id);
  assert.equal(hale.creatureSize,'small');
  assert.equal(sandbox.publishedDrafts.get('sandbox-redesign-'+id).creatureSize,'small');
  assert.equal(sandbox.drafts.get('local-size-'+id).creatureSize,'small');
  const registryScope={};
  runInNewContext(readFileSync(join(root,'content/registry.js'),'utf8'),registryScope);
  const scale=registryScope.RQContentRegistry.creatureSizeMultiplier(hale);
  assert.equal(scale,.70);
  const png=readFileSync(join(root,hale.sandboxSprite));
  const width=png.readUInt32BE(16),height=png.readUInt32BE(20);
  const idat=[];
  for (let off=8;off+12<=png.length;) {
    const length=png.readUInt32BE(off);
    if (png.toString('ascii',off+4,off+8)==='IDAT') idat.push(png.subarray(off+8,off+8+length));
    off+=length+12;
  }
  const raw=require('node:zlib').inflateSync(Buffer.concat(idat));
  const stride=width*4+1;
  let first=height,last=-1;
  for(let y=0;y<height;y++){
    assert.equal(raw[y*stride],0,'deterministic exporter uses unfiltered RGBA rows');
    for(let x=0;x<width;x++) if(raw[y*stride+1+x*4+3]>=128){
      first=Math.min(first,y);last=Math.max(last,y);break;
    }
  }
  const visibleLogicalHeight=(last-first+1)/4;
  assert.equal(visibleLogicalHeight,73);
  // Median alpha-bounds height of the seventeen medium 4x sandbox previews (Kesh now small).
  const mediumLogicalHeight=104;
  const relativePixelPitch=scale*mediumLogicalHeight/visibleLogicalHeight;
  assert.ok(Math.abs(relativePixelPitch-1)<.03);
  }
});
