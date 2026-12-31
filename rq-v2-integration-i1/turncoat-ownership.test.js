const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'combat49.html'),'utf8');
const start=source.indexOf("}else if(type==='flip-owner'){if(lv>=4");
const end=source.indexOf("}else if(type==='single-remove'){",start);
const capture=source.slice(start+"}else if(type==='flip-owner'){".length,end);
const markerStart=source.indexOf(" if((t.special==='attack'&&specialGlyph==='➤')");
const markerEnd=source.indexOf(" if(enemyDefense){",markerStart);
const mark=source.slice(markerStart,markerEnd);
test('Turncoat changes ownership without removing fortification and repaints',async()=>{
 assert.ok(start>=0&&end>start);
 for(const special of ['attack','defense'])for(const effectFortified of [true,false]){
  const t={special,specialOwner:'enemy',specialStrength:2,effectFortified};
  let paints=0;
  await vm.runInNewContext('(async()=>{'+capture+'})()', {window:{},t,lv:4,x:{resolveMatches:true},say(){},paint(tile){assert.equal(tile,t);assert.equal(tile.specialOwner,'player');paints++;}});
  assert.equal(t.special,special);assert.equal(t.specialStrength,5);assert.equal(t.effectFortified,effectFortified);assert.equal(paints,1);
 }
});
test('only displayed attack and defense glyphs receive ownership-specific styling',()=>{
 assert.ok(markerStart>=0&&markerEnd>markerStart);
 for(const [special,specialGlyph,expected] of [['attack','➤',true],['defense','🛡',true],['attack','🔥',false],['energy','✦',false]]){
  const classes=new Set();vm.runInNewContext(mark,{t:{special},specialGlyph,icon:{classList:{add:c=>classes.add(c)}}});
  assert.equal(classes.has('rq-owned-combat-glyph'),expected);
 }
});
test('ownership filters override arrow and fortified filters in both themes',()=>{
 assert.match(source,/\.tile \.tile-character-icon\.rq-owned-combat-glyph\.hero-glyph\{[^}]*filter:brightness\(0\) invert\(1\)[^}]*!important/);
 assert.match(source,/\.tile \.tile-character-icon\.rq-owned-combat-glyph\.enemy-glyph\{[^}]*filter:brightness\(0\)!important/);
 assert.match(source,/if\(t\.special\)\{[^}]*t\.specialOwner==='enemy'\?'enemy-glyph':'hero-glyph'/);
});
