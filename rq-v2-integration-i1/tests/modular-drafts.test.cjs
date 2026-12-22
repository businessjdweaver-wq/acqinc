'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const D=require('../content/modular-drafts.js'),C=require('../modular-cast.js'),roster=require('../content/three-star-roster.js'),sample=require('../examples/instant-characters/modular-smoke.draft.json');
const colors=['red','yellow','blue','purple','green','gray','ivory'];
const native=new Map(roster.roster.map(r=>[r.id,roster.character(r,colors)]));
const ctx=D.context(native,['mira','soma'],new Map([['fixture-hero',{}]]));
function memory(){const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)};}
const clone=()=>structuredClone(sample),good=async()=>true;
test('draft context accepts only current three-star roster sprites; validated smoke example has actual mastery costs',()=>{
 assert.equal(ctx.sprites.size,20);assert.equal(ctx.sprites.get('soma'),'assets/sprites/three-star/rqv2-soma-idle.png');
 C.validateCharacter(clone());D.validate([clone()],ctx);
 const hero=D.templates([clone()],ctx,colors).get(sample.id);
 assert.equal(hero.starTier,3);assert.match(hero.name,/^Draft · /);
 assert.equal(hero.powers[0][4],'modular-three-star');assert.deepEqual(hero.powers[0][5].costs,[6,6,5,5]);assert.equal(hero.powers[0][5].modularLevels[3].effects.length,2);
 hero.powers[0][5].modularLevels[0].cost=99;assert.equal(sample.powers[0].levels[0].cost,6);
});
test('reject existing IDs, repeated IDs, unsupported assets, invalid effects, XSS labels and non-three-star records',()=>{
 for(const change of [r=>r.id='mira',r=>r.id='soma',r=>r.id='fixture-hero',r=>r.spriteKey='mira',r=>r.spriteKey='../soma',r=>r.starTier=2,r=>r.name='x" onclick="oops',r=>r.powers[0].name='<script>',r=>r.powers[0].levels[0].effects[0].component='rewind']){
  const row=clone();change(row);assert.throws(()=>D.validate([row],ctx),/Character 1/);
 }
 assert.throws(()=>D.validate([clone(),clone()],ctx),/Character 2/);
});
test('atomic batch import, image check, repeat load, duplicate refusal and clearing',async()=>{
 const storage=memory(),a=clone(),b={...clone(),id:'second-draft'};let checks=0;
 const result=await D.stage(JSON.stringify([a,b]),storage,ctx,async path=>{checks++;return path.endsWith('/rqv2-soma-idle.png');});
 assert.equal(result.length,2);assert.equal(checks,1);assert.deepEqual(D.read(storage,ctx),[a,b]);
 const original=storage.getItem(D.KEY);
 await assert.rejects(D.stage(JSON.stringify(a),storage,ctx,good),/already exists/);
 await assert.rejects(D.stage(JSON.stringify({...clone(),id:'third-draft'}),storage,ctx,async()=>false),/Sprite could not be loaded/);
 await assert.rejects(D.stage('[{broken]',storage,ctx,good),/Invalid JSON/);
 assert.equal(storage.getItem(D.KEY),original);
 D.clear(storage);assert.deepEqual(D.read(storage,ctx),[]);
});
test('stored definitions are revalidated; malformed or oversized JSON fails closed',()=>{
 const storage=memory();storage.setItem(D.KEY,JSON.stringify([{...clone(),id:'soma'}]));
 assert.throws(()=>D.read(storage,ctx),/already exists/);
 assert.throws(()=>D.parse(' '.repeat(512001)),/limit/);
 assert.throws(()=>D.parse('[]'),/1–40/);
});
test('sandbox routes load modular modules in order and combat explicitly excludes adventure entry',()=>{
 const picker=fs.readFileSync(require.resolve('../two-star-sandbox.html'),'utf8');
 const combat=fs.readFileSync(require.resolve('../combat49.html'),'utf8');
 for(const page of [picker,combat]){
  assert.ok(page.indexOf('card-mechanics.js')<page.indexOf('modular-cast.js'));
  assert.ok(page.indexOf('modular-cast.js')<page.indexOf('content/modular-drafts.js'));
  assert.ok(page.indexOf('content/modular-drafts.js')<page.indexOf('content/sandbox-characters.js'));
 }
 assert.match(picker,/load\(\{includeModular:true\}\)/);
 assert.match(combat,/const allowDrafts=threeStarSandbox&&sandboxParams.get\('sandbox'\)==='1'&&!adventurePreview/);
 assert.match(combat,/load\(\{includeModular:allowDrafts\}\)/);
});
test('real sandbox loader injects validated drafts only on explicit opt-in, with actual mastery preview',async()=>{
 const storage=memory();await D.stage(JSON.stringify(clone()),storage,ctx,good);
 const calls=[];
 const shared=require('../content/three-star-redesign-drafts.json');let failShared=false;
 const window={RQCharacterCatalog:{tileColorNames:colors},RQThreeStar:roster,RQModularDrafts:D,localStorage:storage,
  RQRelease:{url:p=>p},RQContentRegistry:{planRegistry:()=>[],approvedSpritePaths:()=>new Map(),loadRegistry:()=>new Map(),creatureSizeMetadata:()=>({})}};
 const response=async(path,options)=>{
  calls.push([path,options?.method||'GET']);
  if(failShared&&path.includes('three-star-redesign-drafts'))return {ok:false,status:503};
  return {ok:true,headers:{get:()=>path.endsWith('.png')?'image/png':'application/json'},json:async()=>path.includes('legacy-character-ids')?['mira','soma']:path.includes('three-star-redesign-drafts')?shared:{}};
 };
 vm.runInNewContext(fs.readFileSync(require.resolve('../content/sandbox-characters.js'),'utf8'),{window,fetch:response});
 const ordinary=await window.RQSandboxCharacters.load();
 assert.equal(ordinary.heroes.has(sample.id),false);assert.equal(ordinary.publishedDrafts.size,0);assert.equal(calls.some(c=>c[0].includes('three-star-redesign-drafts')),false);assert.equal(calls.some(c=>c[1]==='HEAD'),false);
 const imported=await window.RQSandboxCharacters.load({includeModular:true});
 const hero=imported.heroes.get(sample.id);
 assert.equal(imported.publishedDrafts.size,20);
 for(const row of shared){C.validateCharacter(row);const redesign=imported.heroes.get(row.id);assert.ok(redesign);assert.match(redesign.name,/^Redesign · /);assert.equal(redesign.spriteKey,row.spriteKey);assert.equal(redesign.max,row.baseHp);assert.equal(redesign.powers.length,3);assert.ok(imported.draftContext.reserved.has(row.id));}
 assert.throws(()=>D.validate([shared[0]],imported.draftContext),/already exists/);
 assert.equal(imported.drafts.size,1);assert.ok(hero);assert.equal(hero.powers[0][5].costs[3],5);
 assert.match(window.RQSandboxCharacters.describeThreeStar(hero.powers[0],200,4),/damage.*Gain .*energy/);
 assert.ok(calls.some(c=>c[1]==='HEAD'&&c[0].endsWith('rqv2-soma-idle.png')));
 storage.setItem(D.KEY,'invalid JSON');
 const malformed=await window.RQSandboxCharacters.load({includeModular:true});
 assert.equal(malformed.heroes.size,40);assert.equal(malformed.publishedDrafts.size,20);assert.equal(malformed.drafts.size,0);assert.match(malformed.draftError,/Invalid JSON/);
 D.clear(storage);const cleared=await window.RQSandboxCharacters.load({includeModular:true});assert.equal(cleared.publishedDrafts.size,20);assert.equal(cleared.drafts.size,0);
 await D.stage(JSON.stringify(clone()),storage,ctx,good);failShared=true;
 const unavailable=await window.RQSandboxCharacters.load({includeModular:true});assert.equal(unavailable.publishedDrafts.size,0);assert.equal(unavailable.drafts.size,1);assert.match(unavailable.publishedDraftError,/503/);
});

test('all 240 shared masteries render readable descriptions and exact geometry without exposing JSON',()=>{
 const window={RQCharacterCatalog:{tileColorNames:colors},RQContentRegistry:{},RQThreeStar:roster};
 vm.runInNewContext(fs.readFileSync(require.resolve('../content/sandbox-characters.js'),'utf8'),{window});
 const api=window.RQSandboxCharacters,shared=require('../content/three-star-redesign-drafts.json');
 const templates=D.templates(shared,ctx,colors),components=new Set();let count=0;
 for(const row of shared)for(const power of templates.get(row.id).powers)for(let n=1;n<=4;n++){
  const effects=power[5].modularLevels[n-1].effects;
  const prose=api.describeModular(power,n),diagram=api.modularPatternPreview(power,n);
  assert.ok(prose.length>10);assert.doesNotMatch(prose,/[{}\[\]]|undefined|\b(?:poolCount|tileKind|bypassDefense|includeLocked|selectedEnemy|modularLevels)\b/);
  assert.equal((diagram.match(/rq-modular-pattern-cell hit/g)||[]).length,effects.reduce((sum,e)=>sum+(e.pattern?.offsets.length||0),0));
  assert.equal((diagram.match(/rq-modular-pattern-cell(?: hit)? center/g)||[]).length,effects.filter(e=>e.pattern).length);
  for(const e of effects)components.add(e.component);
  count++;
 }
 assert.equal(count,240);
 const registry=require('../docs/power-components.json');
 assert.ok([...components].every(component=>Object.hasOwn(registry.components,component)));
 const dorrin=templates.get('sandbox-redesign-dorrin').powers;
 assert.match(api.describeModular(dorrin[1],4),/enemy Attack and Defense tiles/);
 assert.match(api.describeModular(dorrin[2],4),/Passive.*below 25% HP.*10 less damage/);
 const yarrow=templates.get('sandbox-redesign-yarrow').powers;
 assert.match(api.describeModular(yarrow[0],4),/9-tile pattern.*friendly energy tiles \(3 energy per match\)/);
 assert.match(api.describeModular(yarrow[1],4),/up to 7 eligible ordinary tiles yellow without forming any matches/);
 assert.match(api.describeModular(yarrow[2],4),/2 fullest pools without spending it.*4 damage per energy point \(maximum 100\).*each living enemy/);
 const combat=fs.readFileSync(require.resolve('../combat49.html'),'utf8');
 assert.match(combat,/if\(type==='modular-three-star'\)return RQSandboxCharacters\.modularPatternPreview\(p,lv\)/);
 assert.match(combat,/\.rq-launcher-description small\{[^}]*overflow-wrap:anywhere/);
});
