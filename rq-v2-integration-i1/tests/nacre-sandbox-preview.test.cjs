'use strict';

const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { createHash } = require('node:crypto');
const { join } = require('node:path');
const { runInNewContext } = require('node:vm');
const test = require('node:test');
const catalog = require('../character-catalog.js');
const roster = require('../content/three-star-roster.js');
const drafts = require('../content/modular-drafts.js');

const root = join(__dirname, '..');
const source = readFileSync(join(root, 'content/sandbox-characters.js'), 'utf8');
const published = JSON.parse(readFileSync(join(root, 'content/three-star-redesign-drafts.json'), 'utf8'));
const approvedAssets = [
  [
    "nacre-of-reeds",
    "assets/sprites/three-star/rqv2-nacre-of-reeds-idle.png",
    "34dc6b4ac94965039c72313b46591985559a5f784a6ffa5262db84fba743ad45",
    520,
    524,
    108
  ],
  [
    "cress",
    "assets/sprites/three-star/rqv2-cress-idle.png",
    "4a53d1bbe1e02d437211ff4379f967e3d8fc3f9f2a4b8644f9ac4aeb0ea461c1",
    456,
    488,
    102
  ],
  [
    "soma",
    "assets/sprites/three-star/rqv2-soma-idle.png",
    "d294d5a96e77077318441ca023228abde792c1875068546b643ec5baf107577c",
    488,
    492,
    101
  ],
  [
    "latch",
    "assets/sprites/three-star/rqv2-latch-idle.png",
    "fb98f09a678148538a9f76500974541fe8ee16c0c8d3d63d0191a2695d954d37",
    424,
    420,
    101
  ],
  [
    "hale",
    "assets/sprites/three-star/rqv2-hale-idle.png",
    "c8d3cc954dbd1f9ccdc03464e51a7ed07c3f01cccae132ef7a252234103bd8b0",
    336,
    332,
    73
  ],
  [
    "juniper",
    "assets/sprites/three-star/rqv2-juniper-idle.png",
    "6f683e438131730effb64c5070515f48615aa6b9c9ca4d3a5d30d592061b2ae6",
    472,
    476,
    104
  ],
  [
    "yarrow",
    "assets/sprites/three-star/rqv2-yarrow-idle.png",
    "a8bcac93a1356095fef5b7894e4a3e44e6ceb5a079d54a241116d526b674b080",
    544,
    536,
    101
  ],
  [
    "vesper",
    "assets/sprites/three-star/rqv2-vesper-idle.png",
    "ae3000fabf7e5bf0974b5f677182aad35e2bc3a7d3d724adb757a1f35b688fd6",
    512,
    476,
    100
  ],
  [
    "ossa",
    "assets/sprites/three-star/rqv2-ossa-idle.png",
    "2246c2f5269a29647cc35dfae4ba4fb63401b5fda4dc3557765ed5faef08c132",
    528,
    544,
    101
  ],
  [
    "bramblemane",
    "assets/sprites/three-star/rqv2-bramblemane-idle.png",
    "ffe39b42814416ab1c3444daf10a6e997fb7b843d9978be23ac53e2c5f9b1bd8",
    568,
    520,
    108
  ],
  [
    "kesh",
    "assets/sprites/three-star/rqv2-kesh-idle.png",
    "0366c247c985a7b49e9fb4fa0df6edb39bce9f81e4c472647ea1af8341385ae1",
    360,
    368,
    73
  ],
  [
    "gannet",
    "assets/sprites/three-star/rqv2-gannet-idle.png",
    "9f127c16c2d64229e3528b3e917b36720c582b70d405e58348fec44f023c284c",
    520,
    460,
    106
  ],
  [
    "wren",
    "assets/sprites/three-star/rqv2-wren-idle.png",
    "77b9b4c648bef3069403871119fa41bf72f617fd5d42a17fa109ee61716f6035",
    368,
    336,
    73
  ],
  [
    "umber",
    "assets/sprites/three-star/rqv2-umber-idle.png",
    "42caaf87df520f298dcdb63a472541c1373cd5c338f9a7c1c1666142f06534df",
    544,
    532,
    112
  ],
  [
    "tamar",
    "assets/sprites/three-star/rqv2-tamar-idle.png",
    "1257de0fbdad9e7d4ac3acb691d57a9d9ad5f9b73d3896de5b28ce5909599e2d",
    504,
    508,
    104
  ],
  [
    "dorrin",
    "assets/sprites/three-star/rqv2-dorrin-idle.png",
    "f9ff4985577e628d5ff8d545c5cdd0ea556b5e82b4adfa5fd213df397318008f",
    472,
    468,
    103
  ],
  [
    "zuri",
    "assets/sprites/three-star/rqv2-zuri-idle.png",
    "d29893947841fb7d46e4fc2be21653cae3232379e3121f7857a861950862f8f8",
    504,
    504,
    104
  ],
  [
    "rell",
    "assets/sprites/three-star/rqv2-rell-idle.png",
    "ae0bc1c2505dc6e410f23105f44fa8c657b9fb8a63979324c8b0f49a8c7e8e94",
    488,
    496,
    103
  ],
  [
    "puddlewick",
    "assets/sprites/three-star/rqv2-puddlewick-idle.png",
    "02d1c396f9044371cd0d90c2aa81631ef6d0be76f2775a0ccc6c432b19bcadac",
    480,
    472,
    104
  ],
  [
    "fen",
    "assets/sprites/three-star/rqv2-fen-idle.png",
    "6adb0b434a09303a5be02fb69332da1422737271bae0b872f05b793bdbce3169",
    536,
    532,
    100
  ],
  [
    "alda",
    "assets/sprites/clean/rqv2-alda-idle.png",
    "719a7d1b6a65fc25fbb21e66afbd7351bfec1109e05f668b01ba124cd4c48a07",
    536,
    564,
    102
  ],
  [
    "malvek",
    "assets/sprites/clean/rqv2-malvek-idle.png",
    "74c8103d26e769caf1ea58851b981b752d29a376e0c2ef5b04c38bd14d060594",
    360,
    400,
    96
  ]
];
const allowed = new Set(roster.roster.map(record => roster.character(record,catalog.tileColorNames).sandboxSprite));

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


test('All twenty three-star characters share approved canonical artwork across roster, standard encounters and sandbox drafts', async () => {
  const {api,heads} = fixture();
  const standard = await api.load({includeModular:false});
  const sandbox = await api.load({includeModular:true});
  assert.equal(sandbox.publishedDraftError,'');
  assert.equal(standard.publishedDrafts.size,0);
  assert.equal(standard.heroes.size,20);
  assert.equal(sandbox.publishedDrafts.size,published.length);
  for (const [id,hero] of standard.heroes) {
    const path = 'assets/sprites/three-star/rqv2-'+id+'-idle.png';
    const current = sandbox.heroes.get(id);
    assert.equal(hero.sandboxSprite,path);
    assert.equal(current.sandboxSprite,path);
    assert.equal(api.threeStarHeroes({previewNacre:true}).get(id).sandboxSprite,path);
    assert.equal(JSON.stringify(current),JSON.stringify(hero));
    assert.equal(catalog.characters.find(c=>c.spriteKey===id).sandboxSprite,path);
    assert.ok(approvedAssets.some(([key,p])=>key===id&&p===path));
    assert.ok(heads.includes(path));
  }
  for (const row of published) {
    const hero = sandbox.publishedDrafts.get(row.id);
    assert.equal(hero.spriteKey,row.spriteKey);
    assert.equal(hero.sandboxSprite,standard.heroes.get(row.spriteKey).sandboxSprite);
    assert.equal(hero.max,row.baseHp);
    assert.equal(hero.creatureSize,standard.heroes.get(row.spriteKey).creatureSize);
  }
  assert.ok(heads.every(path=>!path.includes('-preview-idle')));
});

test('Promoted PNG assets exactly match the approved sprite exports', () => {
  assert.equal(approvedAssets.length,22);
  for(const [id,path,sha,width,height] of approvedAssets) {
    const image=readFileSync(join(root,path));
    assert.equal(createHash('sha256').update(image).digest('hex'),sha,id+' approved image digest');
    assert.deepEqual([...image.subarray(0,8)],[137,80,78,71,13,10,26,10]);
    assert.equal(image.readUInt32BE(16),width);
    assert.equal(image.readUInt32BE(20),height);
    assert.equal(image[25],6,'RGBA PNG');
  }
  const manifest=JSON.parse(readFileSync(join(root,'assets/sprites/roster-manifest.json'),'utf8'));
  for(const id of ['alda','malvek']) assert.ok(manifest.characters.some(c=>c.asset==='assets/sprites/clean/rqv2-'+id+'-idle.png'));
});

test('Card collection and roster portraits use the canonical dedicated sprite path when present', () => {
  const manager=readFileSync(join(root,'character-manager.html'),'utf8');
  const cards=readFileSync(join(root,'cloud-collection.html'),'utf8');
  assert.match(manager,/img\.src=RQRelease\.url\(character\?\.sandboxSprite\|\|/);
  assert.match(cards,/rqSprite=m=>C\[m\.archetype\]\?\.sandboxSprite\|\|/);
  assert.match(cards,/img\.src=RQRelease\.url\(rqSprite\(m\)\)/);
});

test('Hale, Kesh and Wren match medium pixel pitch in normal and redesigned templates', async () => {
  const ids=['hale','kesh','wren'];
  const locals=published.filter(row=>ids.includes(row.spriteKey)).map(row=>({...row,id:'local-size-'+row.spriteKey}));
  const {api}=fixture(locals);
  const sandbox=await api.load({includeModular:true});
  assert.equal(sandbox.draftError,'');
  assert.equal(api.threeStarHeroes().get('kesh').creatureSize,'small','canonical and sandbox size match');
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
