/* Shared launch decisions: local calendar dates and configured section end times. */
(function(root){
 'use strict';
 const dateKey=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
 const stamp=(date,time)=>new Date(date+'T'+time+':00').getTime();
 const sectionRemaining=(periods,date,now)=>periods.find(p=>stamp(date,p.end)>now);
 function overdue(tasks,periods,now=Date.now()){
  return tasks.filter(t=>!t.done&&!(Number(t.passiveUntil)>now)&&!(t.waitingOn&&!t.passiveUntil)).flatMap(t=>(t.dayplannerSlots||[]).filter(slot=>{
   const period=periods.find(p=>p.start===slot.period);
   // Removed sections remain reviewable once their original start has passed.
   return stamp(slot.date,period?.end||slot.period)<=now;
  }).map(slot=>({taskId:t.id,slotId:slot.id,date:slot.date,period:slot.period})));
 }
 function destination(periods,now=Date.now()){
  const today=dateKey(new Date(now));
  const period=sectionRemaining(periods,today,now);
  if(period)return {date:today,period:period.start};
  const next=new Date(now);next.setDate(next.getDate()+1);
  return {date:dateKey(next),period:periods[0].start};
 }
 // Focus is a placement, not a snooze/move: keep all existing occurrences.
 // In a gap use the next section; after the final section remain on today.
 function focusIntoToday(task,periods,newSlotId,now=Date.now()){
  const date=dateKey(new Date(now)),slots=task.dayplannerSlots||[];
  if(task.done||!periods.length||slots.some(s=>s.date===date))return null;
  const section=sectionRemaining(periods,date,now)||periods[periods.length-1];
  task.dayplannerSlots=[...slots,{id:newSlotId,date,period:section.start,position:slots.length}];
  return section;
 }
 // A timed snooze is a planner move only if its local wake time is in today's configured section.
 function snoozeSection(periods,until,now=Date.now()){
  if(!Number.isFinite(until)||until<=now)return null;
  const date=dateKey(new Date(now));
  if(dateKey(new Date(until))!==date)return null;
  return periods.find(p=>stamp(date,p.start)<=until&&until<stamp(date,p.end))||null;
 }
 function snoozeIntoSection(task,periods,until,newSlotId,now=Date.now()){
  const section=snoozeSection(periods,until,now);
  if(task.done||!section)return null;
  const date=dateKey(new Date(now)),period=section.start,slots=task.dayplannerSlots||[];
  // Move today's occurrence(s), including any unfinished prior-day occurrence
  // being reviewed. Preserve separately planned future days and existing target identity.
  const moving=slots.filter(s=>s.date<=date);
  const existing=moving.find(s=>s.date===date&&s.period===period);
  const reusable=existing||moving.find(s=>s.date===date)||moving[0];
  const target={...reusable,id:reusable?.id||newSlotId,date,period,position:existing?.position??slots.length};
  task.dayplannerSlots=[...slots.filter(s=>s.date>date),target];
  return section;
 }
 // A planner save must not replace an active explicit snooze with a planner-created release.
 function hasExplicitHold(task,now=Date.now()){
  return !task.dayplannerReleaseAt&&(Number(task.passiveUntil)>now||!!(task.waitingOn&&!task.passiveUntil));
 }
 function suggestions(tasks,now=Date.now()){
  return tasks.filter(t=>!t.done&&!(Number(t.passiveUntil)>now)).slice().sort((a,b)=>{
   const aDate=Date.parse(a.createdAt),bDate=Date.parse(b.createdAt);
   // Undated legacy records predate newly timestamped captures.
   const age=(Number.isFinite(aDate)?aDate:0)-(Number.isFinite(bDate)?bDate:0);
   return age||(Number(a.order)||0)-(Number(b.order)||0);
  });
 }
 function hasPlan(tasks,date){return tasks.some(t=>!t.done&&(t.dayplannerSlots||[]).some(s=>s.date===date));}
 function stage(tasks,periods,now=Date.now()){
  if(overdue(tasks,periods,now).length)return 'overdue';
  return hasPlan(tasks,destination(periods,now).date)?'ready':'empty';
 }
 function shiftForward(task,periods,target,newSlotId,now=Date.now()){
  if(task.done)return;
  const ids=new Set(overdue([task],periods,now).map(s=>s.slotId));
  task.dayplannerSlots=(task.dayplannerSlots||[]).filter(s=>!ids.has(s.id));
  if(!task.dayplannerSlots.some(s=>s.date===target.date&&s.period===target.period))task.dayplannerSlots.push({id:newSlotId,...target,position:task.dayplannerSlots.length});
  if(task.dayplannerCreated){const release=stamp(target.date,target.period);task.dayplannerReleaseAt=release>now?release:0;task.bucket=release>now?'waiting':'inbox';task.passiveUntil=release;task.passiveAcknowledged=false;}
 }
 async function saveBatch(items,{savePhoto,makeTask,publish,verify,backup}){
  for(const item of items)await savePhoto(item.id,item.blob);
  const captured=items.map(item=>makeTask(item.title.trim()||'Photographic reminder',item.id));
  publish(captured);
  verify(captured);
  for(const task of captured){try{backup(task.id,task.title)}catch(error){/* Local save remains valid when the backup queue is unavailable. */}}
  return captured;
 }
 const api={focusIntoToday,snoozeSection,snoozeIntoSection,hasExplicitHold,shiftForward,saveBatch,dateKey,overdue,destination,suggestions,hasPlan,stage,offerCapture:roll=>roll<0.1};
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.RQPlannerWorkflow=Object.freeze(api);
})(typeof window==='undefined'?globalThis:window);
