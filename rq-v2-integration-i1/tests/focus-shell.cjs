const assert = require('node:assert/strict');
const vm = require('node:vm');
const read = name=>require('node:fs').readFileSync(require('node:path').join(__dirname,'..',name),'utf8');
const html = read('index.html');
for(const script of html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)) new vm.Script(script[1]);
assert.match(html,/RQRelease.loadScripts\('focus-shell.js'\)<\/script><\/body><\/html>/);
assert.ok(html.includes("RQRelease.url('focus-shell.css')"));
assert.match(html,/time.onclick=.*large-clock/);
assert.match(html,/redeem.onclick=.*redeemTaskFocus/);
assert.match(html,/if\(mode==='focus'&&m!=='focus'&&timerActive\)/);
const css=read('focus-shell.css');
assert.equal(css.split('{').length,css.split('}').length);
assert.doesNotMatch(css,/battleDialog|combat49/);
const nodes=new Map();
function node(id){
 const classes=new Set();
 return {id,style:{},dataset:{},children:[],hidden:id==='manage'||id==='play',
 classList:{toggle:(k,v)=>v?classes.add(k):classes.delete(k),add:k=>classes.add(k),remove:k=>classes.delete(k)},
 setAttribute(k,v){this[k]=v},querySelector(){return null},replaceChildren(){},matches(){return false},
 append(...children){this.children.push(...children)},prepend(){},insertAdjacentHTML(){},addEventListener(){},
 setPointerCapture(){},click(){this.onclick?.()},focus(){},
 getBoundingClientRect(){return {left:parseInt(this.style.left)-26,top:-parseInt(this.style.bottom)-26,width:52,height:52}}};
}
const get=id=>{assert.ok(html.includes('id="'+id+'"'),id);if(!nodes.has(id))nodes.set(id,node(id));return nodes.get(id)};
const document={body:node('body'),getElementById:get,createElement:node,querySelector:()=>node('title'),addEventListener(){}};
document.body.children.push(get('focus'));
let refreshScene;
const primary=get('primary');
let taskId='task-0';
primary.querySelector=()=>taskId?{dataset:{id:taskId}}:null;
vm.runInNewContext(read('focus-shell.js'),{document,window:{addEventListener(){}},setInterval(){},MutationObserver:class{constructor(callback){this.callback=callback}observe(target){if(target===primary)refreshScene=this.callback}}});
const plus=get('quickToggle'),fan=get('quickActions');
const event=(x=0,y=0)=>({clientX:x,clientY:y,pointerId:1,isPrimary:true,button:0,preventDefault(){}});
const tap=()=>{plus.onpointerdown(event());plus.onpointerup(event())};
tap();assert.ok(!fan.hidden && get('focus').inert);
tap();assert.ok(fan.hidden && !get('focus').inert);
const targets=['stashOpen','cameraQuick','textQuick','dayplannerQuick','kudosRail'].map(get);
for(const button of targets){
 const x=parseInt(button.style.left),y=-parseInt(button.style.bottom);
 assert.ok(Math.hypot(x,y)<150);
 for(const other of targets) if(button!==other)assert.ok(Math.hypot(x-parseInt(other.style.left),y+parseInt(other.style.bottom))>=52);
 let clicks=0;button.onclick=()=>clicks++;
 plus.onpointerdown(event());plus.onpointermove(event(x,y));plus.onpointerup(event(x,y));
 assert.equal(clicks,1);plus.onpointerdown(event());plus.onpointercancel(event());assert.ok(fan.hidden);
}
const marker={dataset:{}};
document.addEventListener=(_,cb)=>cb();
document.querySelectorAll=q=>q==='[data-rq-build]'?[marker]:[];
document.baseURI='https://local.test/';
const window={};
vm.runInNewContext(read('release.js'),{document,window,URL,location:{origin:'https://local.test'}});
assert.equal(marker.textContent,window.RQRelease.version);
assert.ok(window.RQRelease.url('focus-shell.css').endsWith('build='+marker.textContent));
console.log('Focus shell, pointer targets and build marker passed',marker.textContent);

// Execute the actual timer lifecycle functions using isolated task and DOM stubs.
const timerSource=html.slice(html.indexOf('function stopTimer(){'),html.indexOf("$('leaveTimedFocus').onclick="));
const state=new Set(),bodyState=new Set(),sessions=[],queue={open:true},leave={hidden:true};
const classList=s=>({add:k=>s.add(k),remove:k=>s.delete(k)});
const elements={focus:{classList:classList(state)},queue,leaveTimedFocus:leave};
const task={id:'task',focus:true,difficulty:'medium'};
const context={tasks:[task],primaryId:'task',unattendedFocus:null,timerActive:null,focusSessions:sessions,
 rates:{medium:15},crypto:{randomUUID:()=> 'session'},document:{body:{classList:classList(bodyState)}},
 $:id=>elements[id],setMode:m=>assert.equal(m,'focus'),window:{scrollTo(){}},persist(){},tell(){},updateTimerDisplay(){}};
vm.createContext(context);vm.runInContext(timerSource,context);
context.toggleTimer('task');
assert.ok(state.has('large-clock'));assert.equal(queue.open,false);assert.ok(bodyState.has('timer-live'));assert.equal(leave.hidden,false);
context.timerActive.start-=2000;context.toggleTimer('task');
assert.equal(context.timerActive,null);assert.ok(!state.has('large-clock'));assert.ok(!bodyState.has('timer-live'));assert.equal(leave.hidden,true);assert.equal(sessions.length,1);assert.ok(sessions[0].ms>=2000);
queue.open=true;context.toggleTimer('task');assert.ok(state.has('large-clock'));assert.equal(queue.open,false);
context.stopTimer();assert.ok(!state.has('large-clock'));
assert.match(css,/focus\.large-clock[^{}]*::after\s*\{[^{}]*focus-forest-596\.webp/);
console.log('Start, pause, resume and stop update forest layout and preserve recorded session.');

const names=["mira","lark","sable","bran","tobin","nessa"];
let previous;
for(let cycle=0;cycle<12;cycle++){
 const seen=new Set();
 for(let i=0;i<6;i++){
   taskId='task-'+(cycle*6+i);
   refreshScene();
   const scene=primary.dataset.scene;
   assert.ok(names.includes(scene));
   assert.notEqual(scene,previous);
   assert.ok(css.includes('data-scene="'+scene+'"'));
   assert.ok(css.includes('assets/focus-'+scene+'-597.png'));
   refreshScene();
   assert.equal(primary.dataset.scene,scene);
   previous=scene;
   seen.add(scene);
 }
 assert.equal(seen.size,6);
}
taskId=null;refreshScene();assert.equal(primary.dataset.scene,previous);
console.log('All six scenes rotate once per cycle and remain stable on redraw.');

// Administrative surfaces live in Settings; ordinary combat remains in Play.
const settingsMarkup=html.match(/<dialog id="settingsDialog"[^>]*>[\s\S]*?<\/dialog>/)[0];
const playMarkup=html.match(/<section id="play"[^>]*>[\s\S]*?<\/section>/)[0];
const settingsIds=['e1Economy','e1Balances','e1Refresh','e2SyncGold','e1Adjust','e1Status','focusGoldReview','focusGoldReviewList','focusGoldReviewRefresh','fpMigrationPreview','fpPreviewRefresh','fpLegacyExport','fpServerAudit','fpExportStatus','fpPreviewBody','integrationPanel','ticketCount','grantTestTicket','integrationStatus','settingsCloud','settingsCloudStatus','cloudOpen'];
for(const id of settingsIds){
 assert.ok(settingsMarkup.includes('id="'+id+'"'),id);
 assert.equal(html.split('id="'+id+'"').length,2,id+' must exist once');
}
for(const id of ['playMatch3','resumeBattle','playBattleStatus']){
 assert.ok(playMarkup.includes('id="'+id+'"'),id);
 assert.ok(!settingsMarkup.includes('id="'+id+'"'),id);
}
assert.match(playMarkup,/<button[^>]*id="playMatch3"/);
assert.match(playMarkup,/<button[^>]*id="resumeBattle"[^>]*hidden/);
assert.match(css,/#play #resumeBattle\[hidden\]/);
assert.match(html,/\$\('cloudOpen'\)\.onclick=\(\)=>\{\$\('cloudDialog'\)\.showModal\(\)\}/);
assert.match(html,/\$\('cloudOpenTop'\)\.onclick=\(\)=>\$\('cloudOpen'\)\.click\(\)/);

// Invoke the actual admission and balance functions without a network or real currency.
async function checkSettingsIntegration(){
 const nodes=new Map(), notices=[], persisted=new Map(), calls=[];
 const get=id=>{
  if(!nodes.has(id))nodes.set(id,{id,hidden:false,disabled:false,textContent:'',dataset:{},showModal(){this.open=true}});
  return nodes.get(id);
 };
 let signedError, charged=true, active='existing-paid';
 const chain={select(){return this},eq(){return this},order(){return this},limit(){return Promise.resolve({data:active?[{encounter_id:active}]:[]})}};
 const ctx={
  $:get, tell:msg=>notices.push(msg), tickets:[],serverTicketCount:0,TICKET_KEY:'tickets',
  currentTicket:null,observedResult:false,uid:()=> 'test-ticket',crypto:{randomUUID:()=> 'new-encounter'},
  localStorage:{setItem:(k,v)=>persisted.set(k,v),getItem:k=>persisted.get(k),removeItem:k=>persisted.delete(k)},
  client:()=>({schema:()=>({from:()=>chain,rpc:async(name,args)=>{calls.push([name,args]);return {data:[{encounter_id:args.p_encounter_id,charged}]}}})}),
  signedUser:async()=>{if(signedError)throw Error(signedError);assert.ok(get('playMatch3').disabled||get('resumeBattle').disabled)},
  e1LoadBalances:async()=>{},navigateCombatWithoutHistory:(frame,url)=>frame.src=url,RQRelease:{url:x=>x}
 };
 vm.createContext(ctx);
 const slice=(start,end)=>html.slice(html.indexOf(start),html.indexOf(end,html.indexOf(start)));
 vm.runInContext(slice('function saveTickets(){','const TICKET_PENDING_KEY'),ctx);
 vm.runInContext(slice("$('grantTestTicket').onclick=","$('playMatch3').onclick="),ctx);
 vm.runInContext(slice('const cloudStatus=s=>','function cacheCloudTasks')+';globalThis.syncStatus=cloudStatus;',ctx);
 get('grantTestTicket').onclick();
 assert.equal(ctx.tickets.length,1);
 assert.equal(get('ticketCount').textContent,'1 available (1 local + 0 server)');
 assert.equal(get('economyTopTickets').textContent,'🎟️ Tickets: 1');
 assert.match(get('integrationStatus').textContent,/No server currency changed/);
 assert.equal(calls.length,0);
 await ctx.e3LaunchEncounter();
 assert.equal(ctx.currentTicket.source,'local');assert.equal(ctx.tickets[0].state,'available');
 assert.equal(get('playMatch3').disabled,false);
 assert.match(get('playBattleStatus').textContent,/local ticket/);
 ctx.serverTicketCount=4;
 await ctx.e3LaunchEncounter();
 assert.equal(ctx.currentTicket.source,'server');assert.equal(ctx.serverTicketCount,4);
 assert.match(get('playBattleStatus').textContent,/server ticket/);assert.equal(calls.length,0);
 ctx.syncStatus('✓ Record-level task merge synced · revision 1651');
 assert.match(get('settingsCloudStatus').textContent,/revision 1651/);
 assert.match(get('cloudStatus').textContent,/revision 1651/);
 assert.match(get('playBattleStatus').textContent,/server ticket/);
 ctx.tickets=[];ctx.serverTicketCount=0;
 await ctx.e3LaunchEncounter();
 assert.equal(ctx.currentTicket.source,'gold');
 assert.equal(calls[0][0],'open_gold_encounter');
 assert.equal(get('resumeBattle').hidden,false);
 charged=false;await ctx.e3LaunchEncounter(true);
 assert.equal(calls[1][1].p_encounter_id,'existing-paid');
 assert.match(get('playBattleStatus').textContent,/without a charge/);
 get('play').hidden=true;signedError='Sign in required';
 await ctx.e3LaunchEncounter();
 assert.equal(get('playMatch3').disabled,false);
 assert.match(get('playBattleStatus').textContent,/Encounter unavailable/);
 assert.equal(get('integrationStatus').textContent,get('playBattleStatus').textContent);
 assert.equal(notices.at(-1),get('playBattleStatus').textContent);
 console.log('Settings placement, local/server/paid admission, resume, cloud status and failure feedback passed.');
}
checkSettingsIntegration().catch(error=>{console.error(error);process.exitCode=1});
