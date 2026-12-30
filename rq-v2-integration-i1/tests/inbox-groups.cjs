const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync(__dirname+'/../cloud-collection.html','utf8');
for(const m of html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g))new vm.Script(m[1]);
const group=vm.runInNewContext(html.slice(html.indexOf('function rqInboxGroups'),html.indexOf('function rqInboxRow'))+';rqInboxGroups');
const catalog={0:{powers:[['a',0],['b',2]]},1:{powers:[['c',6]]}};
const cards=[
 {id:1,character:0,slot:0,created_at:'2026-12-01'},
 {id:2,character:1,slot:0,createdAt:'2026-12-04'},
 {id:3,character:0,slot:1,created_at:'2026-12-03'},
 {id:4,character:0,slot:0,created_at:'2026-12-05'},
 {id:5,character:1,slot:0,created_at:'2026-12-06'}];
const rows=group(cards,'5',catalog);
assert.equal(rows.length,2);
assert.equal(rows[0].cards.map(c=>c.id).join(), '4,3,1');
assert.equal(rows[0].colors.get(0),2);
assert.equal(rows[0].colors.get(2),1);
assert.equal(rows[1].colors.get(6),1);
assert.equal(group(cards,null,catalog)[0].key,'1');
const after=group(cards.slice(0,3),null,catalog);
assert.equal(after[0].key,'1');
assert.equal(after[1].colors.get(0),1);
assert.equal(group([],null,catalog).length,0);
assert.equal(cards.map(c=>c.id).join(),'1,2,3,4,5');
assert.ok(html.includes('row.append(compact)')&&html.includes('compact.dataset.cardId=c.id'));
console.log('Inbox grouping, mixed timestamps, pending reveal, consumption and source order passed');
