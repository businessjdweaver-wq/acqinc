const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'combat49.html'),'utf8');
const css=fs.readFileSync(path.join(__dirname,'paper-kingdom.css'),'utf8');
const index=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
function section(a,b){const begin=source.indexOf(a),end=source.indexOf(b,begin);assert.ok(begin>=0&&end>begin);return source.slice(begin,end);}
function makeBriefing(overrides={}){
 const entries=['Harvest','Lore','Merchant','Rats','Raid'].map(title=>({title,intro:title+' intro',win:'SECRET VICTORY',loss:'loss',foes:[{name:title+' foe'}]}));
 const controls={enemyCount:{value:'2'}};
 const ctx=vm.createContext({$:id=>controls[id],encounters:entries,minionWaveDefinition:null,sandboxEnemyParty:null,sandboxEncounter:null,
  ashenMode:false,towerMode:false,groveMode:false,scavengersMode:false,sluiceMode:false,lumbermillMode:false,
  encounterInstructions:{store:['Store','Fee rules'],puzzle:['Puzzle','Clear tiles'],tower:['Tower','Signal rules']},
  encounterPowerExceptions:()=>['Specific hero exception'],RQMinionWaves:{waveFoes:()=>[{name:'First wave'}]},
  ...overrides});
 vm.runInContext(section('function selectedEncounterDefinition(){','function updateWoodlandBriefing(){'),ctx);
 return {ctx,controls,run:expr=>vm.runInContext(expr,ctx)};
}
test('briefing and combat use the same encounter definition, with no victory spoilers',()=>{
 const h=makeBriefing();const data=h.run('woodlandBriefing(selectedEncounterDefinition())');
 assert.equal(data.title,'Merchant');assert.equal(data.rules,'Fee rules');assert.equal(data.foes[0].name,'Merchant foe');
 assert.equal(data.exceptions[0],'Specific hero exception');assert.ok(!JSON.stringify(data).includes('SECRET VICTORY'));
 assert.match(section('function start(){',"$('refreshSource').onclick="),/currentEncounter=selectedEncounterDefinition\(\)/);
 assert.match(source,/\$\('start'\)\.onclick=requestAdventureAttempt/);
});
test('briefing updates for puzzle selection and encounter-specific definitions',()=>{
 const h=makeBriefing();h.controls.enemyCount.value='0';assert.match(h.run('woodlandBriefing(selectedEncounterDefinition()).objective'),/haystacks/);
 const tower=makeBriefing({towerMode:true,towerEncounter:{title:'Tower',intro:'Signal',foes:[{name:'Guard'}]}});
 assert.match(tower.run('woodlandBriefing(selectedEncounterDefinition()).objective'),/reinforcements/);
 const wave=makeBriefing({minionWaveDefinition:{title:'Wave encounter',intro:'Wave intro',waves:[[],[]]}});
 assert.equal(wave.run('woodlandBriefing(selectedEncounterDefinition()).title'),'Wave encounter · Wave 1/2');
 assert.equal(wave.run('woodlandBriefing(selectedEncounterDefinition()).foes[0].name'),'First wave');
 const monster=makeBriefing({sandboxEnemyParty:{ai:'monster',name:'Thunder Court',foes:[{name:'Monster'}]}});
 assert.equal(monster.run('woodlandBriefing(selectedEncounterDefinition()).title'),'Thunder Court');
});
test('opening pause information does not start, advance or spend a ticket; delegated actions retain handlers',()=>{
 let calls=[];const dialog={open:true,close(){calls.push('close');this.open=false;}};
 const ctx=vm.createContext({$:id=>id==='rqWoodlandPause'?dialog:{hidden:false,disabled:false,click(){calls.push(id);}},
  woodlandPauseActions:['adventureLogButton','hint','reset'],openWoodlandEncounterInfo:()=>calls.push('info')});
 vm.runInContext(section('function handleWoodlandPauseAction(key){',"$('rqCombatPauseButton').onclick="),ctx);
 vm.runInContext("handleWoodlandPauseAction('info');handleWoodlandPauseAction('adventureLogButton');handleWoodlandPauseAction('resume')",ctx);
 assert.deepEqual(calls,['close','info','adventureLogButton']);
 assert.ok(!/requestAdventureAttempt|start\(\)|advanceRound|energy\[/.test(section('function openWoodlandPause(){',"$('rqCombatPauseButton').onclick=")));
 assert.match(source,/if\(key==='settings'\)\{if\(document\.documentElement\.dataset\.rqTheme==='paper'\)/);
});
test('gold front and ready accent styles are removed and pause styling is scoped to Woodland',()=>{
 const phase2=css.slice(css.indexOf('Enchanted Woodland phase 2'));
 assert.match(phase2,/hero-card\.front\s*\{\s*background:transparent;\s*box-shadow:none;/);
 assert.match(phase2,/mini-power\.ready[^\n]*::after\s*\{\s*background:#e0eee1;filter:none;/);
 assert.match(css,/html\[data-rq-theme="paper"\] #rqWoodlandPause::backdrop/);
 assert.match(index,/data-rq-theme="paper"[^\n]*content:"Ⅱ"/);
});

test('compact HUD moves original controls between themes, retains objectives and contextual instructions',()=>{
 const mk=(textContent='')=>({textContent,children:[],hidden:false,attrs:{},dataset:{},
  append(...items){for(const item of items)this.insertBefore(item,null);},
  prepend(...items){for(const item of items.slice().reverse())this.insertBefore(item,this.children[0]);},
  insertBefore(item,ref){if(item.parentNode)item.parentNode.children.splice(item.parentNode.children.indexOf(item),1);const pos=this.children.indexOf(ref);this.children.splice(pos<0?this.children.length:pos,0,item);item.parentNode=this;},
  after(item){const p=this.parentNode;p.insertBefore(item,p.children[p.children.indexOf(this)+1]);},
  before(item){this.parentNode.insertBefore(item,this);},
  get lastElementChild(){return this.children.at(-1);},
  setAttribute(k,v){this.attrs[k]=v;},toggleAttribute(k,v){this.attrs[k]=v;}
 });
 const ids=Object.fromEntries(['rqCombatPauseButton','combatHealthRow','rqSupportSlot','rqPauseHome','supportToggle','bucketBrigade','specialStrengthSummary','rqHudSpecial','rqHudObjective','round','phase','turnsRemaining','status'].map(k=>[k,mk()]));
 const label=mk(),header=mk(),metadata=mk(),left=mk(),right=mk();
 header.append(ids.rqPauseHome,ids.rqCombatPauseButton);
 metadata.append(ids.specialStrengthSummary,ids.turnsRemaining);
 ids.combatHealthRow.append(left,right);
 label.append(ids.supportToggle,ids.bucketBrigade,ids.status);
 ids.round.textContent='Round 2';ids.phase.textContent='YOUR TURN';ids.turnsRemaining.textContent='Moves left: 7';ids.status.textContent='Choose a match';
 const root={dataset:{rqTheme:'paper'}};
 const h=vm.createContext({$:id=>ids[id],document:{documentElement:root,querySelector:()=>label}});
 vm.runInContext(section('function syncWoodlandHud(', 'function syncInlineTargetControls(){'),h);
 h.syncWoodlandHud();
 assert.deepEqual(ids.combatHealthRow.children,[left,ids.rqCombatPauseButton,right]);
 assert.deepEqual(ids.rqSupportSlot.children,[ids.supportToggle,ids.bucketBrigade]);
 assert.equal(ids.rqHudObjective.textContent,'Moves left: 7');
 assert.equal(ids.rqHudObjective.hidden,false);assert.equal(ids.status.attrs['data-context'],false);
 ids.status.textContent='Choose enemy target';h.syncWoodlandHud();assert.equal(ids.status.attrs['data-context'],true);
 delete root.dataset.rqTheme;h.syncWoodlandHud();
 assert.equal(ids.rqCombatPauseButton.parentNode,header);assert.equal(ids.supportToggle.parentNode,label);
 assert.equal(ids.specialStrengthSummary.parentNode,metadata);assert.equal(ids.rqHudObjective.hidden,true);
 assert.match(index,/data-compact-hud="true"[^\n]*rq-compact-combat-header\{display:none!important\}/);
 assert.match(source,/rq-combat-toolbar-state',active,compactHud:true/);
 assert.match(source,/rqPauseRoundSummary'\)\.textContent=\[\$\('round'\)/);
 assert.match(css,/\.boardlabel:not\(:has\(#inlineCancelTarget:not\(\.hidden\),#status\[data-context\]:not\(\.hidden\)\)\) \{display:none!important\}/);
});

test('support panel has independent close action without spending or activating support',()=>{
 const calls=[],ctx=vm.createContext({$:id=>id==='support'?{classList:{add:k=>calls.push(k)}}:{setAttribute:(k,v)=>calls.push([k,v])}});
 vm.runInContext(section('function closeSupportPanel(){','function showSupport(slot){'),ctx);
 ctx.closeSupportPanel();
 assert.deepEqual(calls,['hidden',['aria-expanded','false']]);
 assert.match(source,/id="rqSupportClose" aria-label="Close support panel"/);
 assert.match(source,/\$\('rqSupportClose'\)\.onclick=closeSupportPanel/);
});
