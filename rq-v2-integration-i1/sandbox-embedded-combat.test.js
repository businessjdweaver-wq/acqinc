const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const read=f=>fs.readFileSync(path.join(__dirname,f),'utf8');
const sandbox=read('two-star-sandbox.html'),combat=read('combat49.html');
test('both tiers launch through a same-origin embedded combat host',()=>{
 assert.match(sandbox,/id="battleDialog"[^>]*data-sandbox-combat-host/);
 assert.match(sandbox,/id="embeddedCombatTools"/);
 assert.match(sandbox,/frame.id='combatFrame'/);
 assert.match(sandbox,/frame.contentWindow.location.replace\(url\)/);
 assert.match(sandbox,/launchSandboxCombat\(p\);/);
 assert.match(sandbox,/p.set\('sandboxTier','3'\)/);
 assert.doesNotMatch(sandbox,/location.href='\.\/combat49\.html\?'/);
});
test('host locks outer scrolling and cleans up when returning to setup',()=>{
 assert.match(sandbox,/html\.sandbox-combat-open[^\n]*overflow:hidden!important/);
 assert.match(sandbox,/if\(frame\)frame.remove\(\)/);
 assert.match(sandbox,/classList.remove\('sandbox-combat-open'\)/);
 assert.match(sandbox,/window.scrollTo\(0,sandboxScrollY\)/);
 assert.match(sandbox,/event.origin!==location.origin\|\|event.source!==combatFrame.contentWindow/);
 assert.match(sandbox,/closeSandboxCombat\(data.completed===true\)/);
});
test('sandbox reuses child compact HUD with independent exit and no settlement',()=>{
 assert.match(combat,/if\(combatSandbox&&window.parent.document.getElementById\('battleDialog'\)\?\.hasAttribute\('data-sandbox-combat-host'\)\)/);
 assert.match(combat,/type:'rq-combat-exit',completed:true/);
 assert.match(combat,/if\(!combatSandbox&&window.parent!==window\)window.parent.postMessage\(\{type:'rq-v2-combat-completed'/);
 assert.match(combat,/html:has\(body.embedded-sandbox-combat\),body.embedded-sandbox-combat\{overscroll-behavior-y:contain\}/);
 assert.match(combat,/if\(window.parent!==window&&!document.body.classList.contains\('embedded-sandbox-combat'\)\)/);
});
