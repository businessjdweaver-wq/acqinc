'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const flow=require('./planner-workflow');
const periods=[{start:'07:00',end:'11:00'},{start:'11:00',end:'17:00'},{start:'17:00',end:'22:00'}];
const time=s=>new Date('2026-12-30T'+s+':00').getTime();
const task=(id,date='2026-12-30',period='07:00')=>({id,title:id,dayplannerSlots:[{id:id+'slot',date,period}]});
test('ended sections, previous dates, completed tasks and removed sections',()=>{
 const tasks=[task('old','2026-12-29','17:00'),task('morning'),task('current','2026-12-30','11:00'),task('future','2026-12-31'),{...task('done'),done:true},task('removed','2026-12-30','08:00')];
 assert.deepEqual(flow.overdue(tasks,periods,time('11:00')).map(t=>t.taskId),['old','morning','removed']);
 assert.equal(flow.overdue([task('morning')],periods,time('10:59')).length,0);
});
test('destination covers before day, current section, gaps, and next day',()=>{
 assert.deepEqual(flow.destination(periods,time('06:00')),{date:'2026-12-30',period:'07:00'});
 assert.equal(flow.destination(periods,time('11:00')).period,'11:00');
 assert.deepEqual(flow.destination(periods,time('22:00')),{date:'2026-12-31',period:'07:00'});
 assert.equal(flow.destination([{start:'07:00',end:'09:00'},{start:'11:00',end:'12:00'}],time('10:00')).period,'11:00');
});
test('launch prioritizes unfinished work then today even if future plans exist',()=>{
 assert.equal(flow.stage([task('old','2026-12-29'),task('today')],periods,time('08:00')),'overdue');
 assert.equal(flow.stage([task('future','2026-12-31')],periods,time('08:00')),'empty');
 assert.equal(flow.stage([task('today')],periods,time('08:00')),'ready');
 assert.equal(flow.stage([{...task('today'),done:true}],periods,time('08:00')),'empty');
});
test('suggestions exclude completed and actively snoozed tasks and use age before order',()=>{
 const tasks=[{id:'new',createdAt:'2026-12-30',order:0},{id:'older',createdAt:'2026-01-01',order:9},{id:'legacy2',order:2},{id:'legacy1',order:1},{id:'snoozed',passiveUntil:time('13:00')},{id:'done',done:true}];
 assert.deepEqual(flow.suggestions(tasks,time('12:00')).map(t=>t.id),['legacy1','legacy2','older','new']);
 assert.equal(tasks[0].id,'new');
 assert.equal(flow.suggestions([{id:'elapsed',passiveUntil:time('11:00')}],time('12:00')).length,1);
});
test('shift removes only elapsed occurrences, keeps future plans and does not grant completion',()=>{
 const t=task('old','2026-12-29');t.dayplannerCreated=true;
 t.dayplannerSlots.push({id:'future',date:'2026-12-31',period:'17:00'},{id:'duplicate',date:'2026-12-30',period:'11:00'});
 flow.shiftForward(t,periods,flow.destination(periods,time('12:00')),'new',time('12:00'));
 assert.deepEqual(t.dayplannerSlots.map(s=>s.id),['future','duplicate']);
 assert.equal(t.bucket,'inbox');assert.equal(t.done,undefined);
 assert.equal(flow.overdue([t],periods,time('12:00')).length,0);
});
test('shift before the first section schedules the release and leaves completed tasks intact',()=>{
 const t=task('old','2026-12-29');t.dayplannerCreated=true;
 flow.shiftForward(t,periods,flow.destination(periods,time('06:00')),'new',time('06:00'));
 assert.equal(t.bucket,'waiting');assert.equal(t.dayplannerReleaseAt,time('07:00'));
 t.done=true;const before=JSON.stringify(t);flow.shiftForward(t,periods,{date:'2027-01-01',period:'07:00'},'another',time('12:00'));assert.equal(JSON.stringify(t),before);
});
test('capture probability uses a strict ten-percent boundary',()=>{
 assert.equal(flow.offerCapture(0),true);assert.equal(flow.offerCapture(.09999),true);assert.equal(flow.offerCapture(.1),false);assert.equal(flow.offerCapture(.999),false);
});
test('batch write failure publishes no tasks; retries keep IDs and backup follows verification',async()=>{
 const items=[{id:'a',title:' First ',blob:'a'},{id:'b',title:'',blob:'b'}],saved=new Map(),events=[];
 let fail=true;const deps={savePhoto:async(id,blob)=>{if(id==='b'&&fail)throw Error('disk full');saved.set(id,blob)},makeTask:(title,id)=>({id,title}),publish:tasks=>events.push(['publish',tasks]),verify:()=>events.push(['verify']),backup:(id)=>events.push(['backup',id])};
 await assert.rejects(flow.saveBatch(items,deps),/disk full/);assert.deepEqual(events,[]);assert.equal(items.length,2);
 fail=false;const result=await flow.saveBatch(items,deps);
 assert.deepEqual(result,[{id:'a',title:'First'},{id:'b',title:'Photographic reminder'}]);assert.equal(saved.size,2);
 assert.deepEqual(events.map(e=>e[0]),['publish','verify','backup','backup']);
});
test('task cache failure prevents backup and reports failure; backup failure preserves saved batch',async()=>{
 const items=[{id:'a',title:'note',blob:'photo'}];let backup=false;
 const deps={savePhoto:async()=>{},makeTask:(title,id)=>({id,title}),publish:()=>{},verify:()=>{throw Error('quota')},backup:()=>{backup=true}};
 await assert.rejects(flow.saveBatch(items,deps),/quota/);assert.equal(backup,false);
 deps.verify=()=>{};deps.backup=()=>{throw Error('offline')};assert.equal((await flow.saveBatch(items,deps)).length,1);
});
test('all inline application scripts compile and launch integration is present',()=>{
 const html=fs.readFileSync(__dirname+'/index.html','utf8');let count=0;
 for(const match of html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)){if(match[1].trim()){new vm.Script(match[1]);count++}}
 assert.ok(count>5);
 assert.match(html,/const initialCloudReady=refreshCloudAuth\(\)/);
 assert.match(html,/RQRelease.loadScripts\("planner-workflow.js"\)/);
 assert.match(html,/setMode\('manage'\);dpOpen\(\)/);
 assert.match(html,/view.onclick=\(\)=>plannerShowTask\(entry\)/);
 assert.match(html,/Complete with credit[\s\S]*?complete\(current\)/);
});

test('custom snoozes suppress overdue review until the exact wake time without losing slots',()=>{
 const t=task('later','2026-12-29');t.passiveUntil=time('15:27');const before=JSON.stringify(t.dayplannerSlots);
 assert.equal(flow.overdue([t],periods,time('15:26')).length,0);
 assert.equal(flow.overdue([t],periods,time('15:27')).length,1);
 assert.equal(JSON.stringify(t.dayplannerSlots),before);
 t.passiveUntil=null;assert.equal(flow.overdue([t],periods,time('12:00')).length,1);
 t.waitingOn='Delivery';assert.equal(flow.overdue([t],periods,time('12:00')).length,0);
 t.passiveUntil=time('11:00');assert.equal(flow.overdue([t],periods,time('12:00')).length,1);
});
test('existing snooze action preserves credit flow, clears obsolete planner release, and resumes review',()=>{
 const html=fs.readFileSync(__dirname+'/index.html','utf8');
 const source=html.match(/function snoozeApply\(t,until,waiting\)\{.*?\}\n/)[0];
 const t={...task('snooze'),dayplannerReleaseAt:time('07:00'),focus:true};let closed=false,claim;
 const clock=class extends Date{static now(){return time('08:00')}};
 const context={Date:clock,plannerFlow:flow,dpPeriods:periods,uid:()=> 'new-slot',primaryId:t.id,change:fn=>fn(),ticketQueue:(task,kind)=>claim=kind,$:()=>({close:()=>closed=true})};
 vm.createContext(context);vm.runInContext(source,context);context.snoozeApply(t,time('16:15'),'');
 assert.equal(t.passiveUntil,time('16:15'));assert.equal(t.dayplannerSlots[0].period,'11:00');assert.equal(t.dayplannerReleaseAt,0);assert.equal(t.focus,false);assert.equal(context.primaryId,null);assert.equal(claim,'snooze');assert.equal(closed,true);
 assert.match(html,/Custom snooze…[\s\S]*?passiveStart\(current\)/);
 assert.match(html,/\['afterPhotoDialog','editor','continueDialog','snoozeDialog'\].*addEventListener\('close'/);
});

test('same-day snooze inserts a reference on an unplanned task without changing task metadata',()=>{
 const t={id:'a',frequency:'daily',priority:'high',progress:3};
 assert.equal(flow.snoozeIntoSection(t,periods,time('11:00'),'slot',time('08:00')),periods[1]);
 assert.deepEqual(t,{id:'a',frequency:'daily',priority:'high',progress:3,dayplannerSlots:[{id:'slot',date:'2026-12-30',period:'11:00',position:0}]});
});
test('snooze moves old and same-day occurrences, removes duplicates and preserves future plans',()=>{
 const t=task('a','2026-12-29');
 t.dayplannerSlots.push({id:'morning',date:'2026-12-30',period:'07:00'},
  {id:'target',date:'2026-12-30',period:'11:00',position:2},
  {id:'duplicate',date:'2026-12-30',period:'11:00'},
  {id:'future',date:'2026-12-31',period:'17:00',position:7});
 flow.snoozeIntoSection(t,periods,time('11:00'),'unused',time('08:00'));
 assert.deepEqual(t.dayplannerSlots,[{id:'future',date:'2026-12-31',period:'17:00',position:7},{id:'target',date:'2026-12-30',period:'11:00',position:2}]);
 flow.snoozeIntoSection(t,periods,time('17:00'),'unused',time('09:00'));
 assert.equal(t.dayplannerSlots.length,2);
 assert.equal(t.dayplannerSlots[1].id,'target');assert.equal(t.dayplannerSlots[1].period,'17:00');
 assert.equal(flow.overdue([t],periods,time('17:00')).length,0);
});
test('custom section boundaries, gaps, future dates and prerequisite holds preserve existing behavior',()=>{
 const custom=[{start:'08:30',end:'10:30'},{start:'14:15',end:'18:45'}];
 const now=time('07:00'),t=task('a'),before=JSON.stringify(t);
 for(const wake of [time('06:00'),time('10:30'),time('12:00'),time('18:45'),new Date('2026-12-31T14:15:00').getTime(),null]){
  assert.equal(flow.snoozeIntoSection(t,custom,wake,'new',now),null);assert.equal(JSON.stringify(t),before);
 }
 assert.equal(flow.snoozeSection(custom,time('14:15'),now),custom[1]);
 assert.equal(flow.snoozeSection(custom,time('18:44'),now),custom[1]);
 t.done=true;assert.equal(flow.snoozeIntoSection(t,custom,time('14:15'),'new',now),null);
});
test('explicit snooze remains authoritative when a planner-created task is saved later',()=>{
 const t={dayplannerCreated:true,dayplannerReleaseAt:0,passiveUntil:time('16:15')};
 assert.equal(flow.hasExplicitHold(t,time('12:00')),true);
 assert.equal(flow.hasExplicitHold(t,time('16:15')),false);
 t.dayplannerReleaseAt=time('17:00');
 assert.equal(flow.hasExplicitHold(t,time('12:00')),false);
 t.dayplannerReleaseAt=0;t.passiveUntil=null;t.waitingOn='Delivery';
 assert.equal(flow.hasExplicitHold(t,time('12:00')),true);
 const html=fs.readFileSync(__dirname+'/index.html','utf8');
 assert.match(html,/if\(t.dayplannerCreated&&!plannerFlow.hasExplicitHold\(t,now\)\)/);
 assert.match(html,/for\(const period of dpPeriods\)\{\s*const wakeAt=dpStamp\(sectionDate,period.start\)/);
});
