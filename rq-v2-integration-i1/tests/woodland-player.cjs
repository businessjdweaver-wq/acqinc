const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = name => fs.readFileSync(path.join(__dirname,'..',name),'utf8');
const css = read('retro-fantasy.css').split('/* Woodland player surfaces.')[1];
assert.ok(css);
assert.doesNotMatch(css,/battleDialog|combat49|sandbox|\\.gem\\b/);
assert.equal(css.split('{').length,css.split('}').length);
for (const rule of css.slice(css.indexOf('*/')+2).split('}')) {
 const selectors = rule.split('{').at(-2);
 if (!selectors) continue;
 for (const selector of selectors.trim().split(/,\s*(?=html)/)) {
   assert.match(selector,/^html\[data-rq-retro="(index|cloud-collection)"\] /);
 }
}
for (const page of ['index.html','cloud-collection.html']) {
 const html = read(page);
 assert.ok(html.includes("RQRelease.url('retro-fantasy.css')"));
 assert.match(html,/data-rq-build/);
}
for (const id of ['playMatch3','adventureMapOpen','focusTab','manageTab','playTab']) {
 assert.ok(read('index.html').includes('id="'+id+'"'));
 assert.ok(css.includes('#'+id));
}
const banner = css.match(/url\("(assets\/woodland-trail-\d+\.jpg)"\)/)[1];
assert.equal(fs.readFileSync(path.join(__dirname,'..',banner)).readUInt16BE(),0xffd8);
console.log('Woodland scopes, links, build hooks and banner passed.');
