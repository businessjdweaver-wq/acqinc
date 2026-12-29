const test=require('node:test');
const assert=require('node:assert/strict');
const r=require('../encounter-randomizer');
const catalog=require('../character-catalog');
const member=archetype=>({archetype,level:catalog.characterBaseLevel(archetype),powers:[0,2],powerLevels:[2,1,3]});
test('prefer missing guests and fall back to full roster',()=>{
 const all=catalog.characters.map((_,i)=>member(i));
 assert.equal(r.guest(all.filter(m=>m.archetype!==32)),32);
 assert.equal(r.guest(all,()=>0),26);
 assert.equal(r.guest(all,()=>.999),all.length-1);
});
test('temporary mastery and mixed tiers survive transport without altering ownership',()=>{
 for(const ids of [[0,1],[6,9],[0,9],[1,28],[29,30]]){
  const pair=ids.map(member),snapshot=structuredClone(pair);
  const team=r.build(26,pair),p=r.params(team);
  assert.deepEqual(team[0].powerLevels,[4,4,4]);
  assert.deepEqual(team[1].powers,[0,2]);
  assert.deepEqual(team[2].powerLevels,[2,1,3]);
  assert.deepEqual(r.build(Number(p.get('party').split(',')[0]),JSON.parse(p.get('guestRun'))),team);
  assert.deepEqual(pair,snapshot);
 }
 assert.throws(()=>r.build(26,[member(26),member(8)]));
 assert.throws(()=>r.build(26,[member(8),member(8)]));
 assert.ok(r.rating(r.build(26,[member(28),member(29)]))>r.rating(r.build(26,[member(1),member(2)])));
});
test('mixed enemy rolls match budget and vary background',()=>{
 const window={RQContentRegistry:{}};
 require('node:vm').runInNewContext(require('node:fs').readFileSync(require.resolve('../content/sandbox-characters'),'utf8'),{window});
 const record=require('../content/enemy-parties/sandbox-iron-brood.json');
 const foes=record.combatants.map(f=>({name:f.name,max:f.hp,sandboxPowers:f.powers}));
 const registry={enemyParties:new Map([[record.id,{...record,foes}]])};
 let seed=1;
 const rng=()=>((seed=seed*16807%2147483647)/2147483647);
 const scenes=new Set(),types=new Set();
 for(let i=0;i<300;i++){
  const team=r.build(26+i%20,[member(i%6),member(6+i%20)]);
  const e=r.encounter(team,registry,window.RQSandboxCharacters,rng);
  assert.equal(new Set(e.foes.map(f=>f.name)).size,3);
  for(const f of e.foes){
   assert.ok(f.max>0&&f.hp===f.max);
   types.add(f.minionPower?'minion':f.returningPower?'story':'monster');
  }
  assert.equal(e.foes.reduce((n,f)=>n+f.hp,0)+18*e.matchDamage+e.abilityCost,r.rating(team));
  scenes.add(e.background);
 }
 assert.equal(types.size,3);
 assert.equal(scenes.size,10);
});

const coverageCounts=team=>Object.fromEntries(r.colorCoverage(team).map(({color,count})=>[catalog.tileColorNames[color],count]));
test('coverage counts characters rather than powers and excludes passive, locked and support colors',()=>{
 const guest=r.build(26,[member(0),member(1)])[0];
 assert.deepEqual(coverageCounts([guest,undefined,undefined]),{red:1,yellow:1,blue:1,purple:0,green:0,ivory:0});
 // Sable has a green passive, Mira has an unowned purple power.
 const sable={...member(3),powers:[0,0,2]},mira=member(0);
 const team=[guest,sable,mira],snapshot=structuredClone(team);
 assert.deepEqual(coverageCounts(team),{red:2,yellow:2,blue:2,purple:0,green:0,ivory:0});
 assert.deepEqual(team,snapshot);
 // A repeated selection or duplicate unlocked slot cannot inflate coverage.
 assert.deepEqual(coverageCounts([guest,sable,sable]),{red:2,yellow:1,blue:1,purple:0,green:0,ivory:0});
 const allPowers=archetype=>({...member(archetype),powers:[0,1,2]});
 assert.deepEqual(coverageCounts(r.build(26,[allPowers(5),allPowers(14)])),
  {red:3,yellow:1,blue:1,purple:1,green:1,ivory:1});
});

test('selector events refresh coverage without changing launch eligibility or party budget',()=>{
 // Small DOM contract stub: exercise the real show/update callbacks without a browser.
 const originalRandom=Math.random,originalOption=global.Option,originalRelease=global.RQRelease;
 Math.random=()=>0;
 global.Option=class{constructor(text,value){this.text=text;this.value=String(value);this.disabled=false;}};
 global.RQRelease={url:p=>p};
 let nodes,launchParams;
 const host={
  set innerHTML(markup){
   assert.match(markup,/Second companion"><\/select><section class="rq-party-color-coverage" aria-live="polite"/);
   const select=()=>({value:'',options:[],style:{},add(o){this.options.push(o);}});
   nodes={strong:{},img:{},'img + div':{},output:{},'.rq-party-color-coverage':{},selects:[select(),select()],buttons:[{},{},{}]};
  },
  querySelector(key){return nodes[key];},
  querySelectorAll(key){return key==='select'?nodes.selects:nodes.buttons;}
 };
 const allPowers=archetype=>({...member(archetype),powers:[0,1,2]});
 const roster=[allPowers(5),allPowers(14),member(3)];
 try{
  r.show(host,roster,p=>{launchParams=p;},()=>{});
  const read=()=>nodes['.rq-party-color-coverage'].innerHTML;
  assert.match(read(),/Party color coverage · 3\/6/);
  assert.match(read(),/green: 0 characters"[^>]*opacity:0.48/);
  assert.ok(nodes.buttons[0].disabled);
  nodes.selects[0].value='0';nodes.selects[0].onchange();
  assert.match(read(),/Party color coverage · 5\/6/);
  assert.ok(nodes.buttons[0].disabled);
  assert.equal(nodes.selects[1].options[1].disabled,true);
  nodes.selects[1].value='1';nodes.selects[1].onchange();
  assert.match(read(),/Party color coverage · 6\/6/);
  assert.match(read(),/red: 3 characters"[^>]*opacity:1/);
  assert.equal(nodes.buttons[0].disabled,false);
  assert.equal(nodes.output.textContent,'Party challenge '+r.rating(r.build(26,roster.slice(0,2)))+' · Enemies will match this score.');
  nodes.buttons[0].onclick();
  assert.equal(launchParams.toString(),r.params(r.build(26,roster.slice(0,2))).toString());
  nodes.selects[1].value='2';nodes.selects[1].onchange();
  assert.match(read(),/Party color coverage · 5\/6/);
  assert.equal(nodes.buttons[0].disabled,false,'incomplete color coverage never blocks a valid party');
  nodes.selects[0].value='';nodes.selects[0].onchange();
  assert.match(read(),/Party color coverage · 3\/6/);
  assert.ok(nodes.buttons[0].disabled);
  Math.random=()=>.999;
  nodes.buttons[1].onclick();
  assert.match(nodes.strong.textContent,/Fen Hollowglass/);
  assert.match(read(),/Party color coverage · 3\/6/);
  assert.match(read(),/red: 0 characters"[^>]*opacity:0.48/);
  assert.match(read(),/ivory: 1 character"[^>]*opacity:1/);
  assert.ok(nodes.buttons[0].disabled);
 }finally{
  Math.random=originalRandom;
  global.Option=originalOption;
  global.RQRelease=originalRelease;
 }
});

test('published redesigns drive guest and owned three-star companions without changing roster IDs',()=>{
 const published=require('../content/three-star-redesign-drafts.json');
 const templates=r.publishedTemplates(published);
 const umber=catalog.characters.findIndex(h=>h.spriteKey==='umber');
 assert.equal(templates.filter(h=>h.starTier===3&&h.powers.every(p=>p[4]==='modular-three-star')).length,20);
 assert.deepEqual(templates[umber].powers.map(p=>p[0]),['Soul Extraction','Whispering Snare','Between Worlds']);
 assert.equal(templates[umber].powers[0][5].modularLevels[3].effects[0].poolCount,6);
 assert.deepEqual(templates[umber].powers.map(p=>p[5].costs[3]),[7,5,6]);
 assert.equal(catalog.characters[umber].powers[0][0],'Borrowed Voice');
 const other=catalog.characters.findIndex(h=>h.spriteKey==='yarrow');
 const team=r.build(umber,[member(other),member(0)],templates);
 assert.deepEqual(team[0].powerLevels,[4,4,4]);
 assert.deepEqual(team[1].powerLevels,[2,1,3]);
 assert.deepEqual(team[1].powers,[0,2]);
 assert.equal(team[0].archetype,umber);
 assert.deepEqual(r.build(umber,JSON.parse(r.params(team).get('guestRun')),templates),team);
 assert.deepEqual(r.colorCoverage([team[0]],templates).filter(c=>c.count).map(c=>catalog.tileColorNames[c.color]),['red','green','ivory']);
 assert.throws(()=>r.publishedTemplates(published.filter(p=>p.spriteKey!=='umber')),/Missing published redesign/);
 const combat=require('node:fs').readFileSync(require.resolve('../combat49.html'),'utf8');
 assert.match(combat,/guestTemplates=await RQRandomizer.loadPublishedTemplates\(\)/);
 assert.match(combat,/const template=guestRun\?guestTemplates\[i\]/);
 const index=require('node:fs').readFileSync(require.resolve('../index.html'),'utf8');
 assert.match(index,/RQRandomizer.loadPublishedTemplates\(\)/);
});
