const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const read=f=>fs.readFileSync(path.join(__dirname,f),'utf8');
const combat=read('combat49.html'),woodland=read('paper-kingdom.css');
test('shared combat board is independent of dynamic height in portrait',()=>{
 assert.doesNotMatch(combat,/\.board\{[^}]*\bdvh\b|\.board\{[^}]*\d+dvh/);
 assert.doesNotMatch(woodland,/#board\s*\{[^}]*\d+dvh/);
 assert.match(combat,/\.board\{width:min\(100%,calc\(100vw - 12px\)\)/);
 assert.match(woodland,/#board\s*\{\s*width:100%;max-width:100%/);
 assert.match(combat,/aspect-ratio:1/);
});
test('landscape limits use stable small viewport with a usable minimum',()=>{
 assert.match(combat,/@media\(max-width:900px\) and \(orientation:landscape\)\{\s*#game \.board\{max-width:min\(100%,490px,max\(240px,calc\(100svh - 345px\)\)\)/);
 assert.match(woodland,/@media \(orientation:landscape\) \{\s*html\[data-rq-theme="paper"\] #game #board \{\s*max-width:min\(100%,max\(240px,calc\(100svh - 345px\)\)\)/);
});
