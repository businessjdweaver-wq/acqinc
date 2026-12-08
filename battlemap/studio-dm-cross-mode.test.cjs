const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const engine = fs.readFileSync(path.join(__dirname, 'studio-engine.js'), 'utf8');
const interactions = fs.readFileSync(path.join(__dirname, 'studio-interactions.js'), 'utf8');

test('DM standee selection and grouped movement are available in Build and Play', () => {
 assert.match(engine, /roomProfile\?\.gm!==false&&e\.shiftKey&&f\?\.p\?\.type==='standee'/);
 assert.match(engine, /if\(!e\.shiftKey&&!playStandeeGroup\.has\(f\?\.p\)&&!carry\)playStandeeGroup\.clear\(\)/);
 assert.match(engine, /carry\.members=selectedStandees\(\)/);
 assert.match(engine, /if\(piece\.x!==ghost\.x\|\|piece\.y!==ghost\.y\|\|piece\.z!==ghost\.z\)\{\s+const moves=carriedMembers\(\)/);
});

test('standee position cut, copy, and paste preserve group offsets', () => {
 assert.match(engine, /standeePositionClipboard=\{cut,items:selection\.map\(token=>\(\{token:structuredClone\(token\),offset:\[token\.x-x,token\.y-y,token\.z-z\]\}\)\)\}/);
 assert.match(engine, /const pasted=\{\.\.\.structuredClone\(token\),x:origin\[0\]\+offset\[0\],y:origin\[1\]\+offset\[1\],z:origin\[2\]\+offset\[2\]\}/);
 assert.match(engine, /if\(key==='x'&&selectedTokens\.length\).*copyStandeePositions\(true\)/);
 assert.match(engine, /if\(key==='v'&&standeePositionClipboard\).*pasteStandeePositions\(\)/);
});

test('DM can delete selected standees in either mode', () => {
 const remove = engine.match(/el\('remove'\)\.onclick=\(\)=>\{([\s\S]*?)\n\};/)?.[1];
 assert.ok(remove);
 assert.match(remove, /selectedTokens\.length\).*tokens=tokens\.filter/);
 assert.match(remove, /if\(playing\|\|terrainLocked\)return/);
});

test('door handles open and lock in either mode, and D hides GM object handles', () => {
 assert.match(engine, /function togglePathOpening\(wall,opening,key\)\{\s+if\(roomProfile\?\.gm===false\|\|!sceneWallPaths\(\)\.includes\(wall\)\|\|opening\.locked&&key==='open'\)return/);
 assert.match(engine, /togglePathOpening\(wall,opening,'locked'\)/);
 assert.match(engine, /function openVisionActions\(object,button,admin\)\{\s+admin=admin\|\|roomProfile\?\.gm===true\|\|!roomProfile/);
 assert.match(engine, /e\.key\.toLowerCase\(\)==='d'.*?gmHandlesEnabled=!gmHandlesEnabled/s);
});

test('journal planner nodes expose every field for deliberate Cmd/Ctrl+B chat sharing', () => {
 assert.match(interactions, /for\(const \[key,value\] of Object\.entries\(node\.fields\)\)entries\.push/);
 assert.match(interactions, /field==='summary'\?node\.summary:node\.fields\?\.\[field\.slice\(6\)\]/);
 assert.match(interactions, /postChat\('Session Planner · '\+\(node\.title\|\|'Journal flag'\).*?'public'\)/s);
 assert.match(interactions, /revealed:v\.revealed===true/);
});
