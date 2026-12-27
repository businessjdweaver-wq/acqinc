const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const read=f=>fs.readFileSync(path.join(__dirname,f),'utf8');
const index=read('index.html'),setup=read('two-star-sandbox.html'),combat=read('combat49.html');
test('sandbox setup launches through the actual Adventure Path combat frame',()=>{
 assert.match(index,/id="sandboxSetupFrame"/);
 assert.match(index,/event.source!==sandboxSetupFrame.contentWindow/);
 assert.match(index,/const frame=\$\('combatFrame'\);frame.hidden=false;frame.style.display='block';\s*navigateCombatWithoutHistory\(frame,RQRelease.url\('combat49.html\?'\+params.toString\(\)\)\);\s*\$\('battleDialog'\).showModal\(\)/);
 assert.match(index,/navigateCombatWithoutHistory\(frame,RQRelease.url\('combat49.html'\)\+'&adventureAdmission='/);
 assert.match(setup,/window.parent.postMessage\(\{type:'rq-sandbox-launch',params:params.toString\(\)\}/);
 assert.match(setup,/index.html\?openSandbox=1#play/);
 assert.doesNotMatch(setup,/id="battleDialog"|sandbox-combat-open/);
 assert.doesNotMatch(combat,/embedded-sandbox-combat/);
});
test('sandbox parameters are allowlisted and never settle a live encounter',()=>{
 assert.match(index,/const params=new URLSearchParams\(\{sandbox:'1'\}\)/);
 assert.match(index,/\['party','levels','adventureNode','sandboxTier','characterLevels','firefightingReserve','enemyMastery','sandboxEncounter','sandboxItem','fullResources','enemyParty','monsterPowerTest'\]/);
 assert.match(index,/if\(sandboxBattleActive\|\|new URL\(d.location.href\).searchParams.get\('sandbox'\)==='1'\)return/);
 assert.match(index,/if\(sandboxBattleActive&&event.data\?\.type!=='rq-v2-encounter-suggestions'\)return/);
 assert.match(index,/\|\|sandboxBattleActive\|\|event.data\?\.type!=='rq-v2-rest-request'/);
 assert.match(combat,/if\(!combatSandbox&&window.parent!==window\)window.parent.postMessage\(\{type:'rq-v2-combat-completed'/);
});
test('closing sandbox battle returns to preserved setup and uses standard HUD',()=>{
 assert.match(index,/sandboxBattleActive=false;window.rqCheckBattleResult=null;\s*if\(!sandboxSetupDialog.open\)sandboxSetupDialog.showModal\(\)/);
 assert.match(combat,/if\(combatSandbox&&sandboxParams.get\('sandbox'\)==='1'\)\{\s*\$\('closeSandboxEncounter'\).addEventListener/);
 assert.match(combat,/document.body.classList.add\('embedded-compact-combat'\)/);
});