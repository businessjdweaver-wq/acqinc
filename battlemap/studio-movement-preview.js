// Ephemeral DM-only movement previews through private Supabase Broadcast.
const movementPreviewInterval=125;
const movementPreviewState={socket:null,ready:false,sceneId:null,gesture:null,seq:0,retryAt:0,
 lastSentAt:0,pending:null,sendTimer:null,signature:'',lastPlan:null,renderedRoute:null,renderedDistance:0,renderedCarry:null,
 remote:new Map(),closed:new Map(),show:true,toggle:null,heartbeat:null,paintFrame:null};
try{movementPreviewState.show=localStorage.getItem('battlemap.dmMovementPreview')!=='false'}catch{}
let movementPreviewConfigured;
function movementPreviewEndpoint(){
 return movementPreviewConfigured??= document.querySelector('meta[name="battlemap-movement-preview-endpoint"]')?.content==='supabase';
}
function movementPreviewToggle(){
 if(movementPreviewState.toggle)return movementPreviewState.toggle;
 const button=document.createElement('button');button.type='button';button.id='dmMovementPreviewToggle';
 button.title='Show or hide live player movement previews';
 button.onclick=()=>{movementPreviewState.show=!movementPreviewState.show;try{localStorage.setItem('battlemap.dmMovementPreview',String(movementPreviewState.show))}catch{};drawRemoteMovementPreviews()};
 el('preferences').closest('.studio-toolbar-group').after(button);movementPreviewState.toggle=button;return button;
}
async function movementPreviewRequest(connection,action,packet,standeeId){
 const response=await fetch(roomApi.split('/rest/')[0]+'/functions/v1/battlemap-movement-preview',{
  method:'POST',headers:{apikey:roomKey,'Content-Type':'application/json'},
  body:JSON.stringify({action,ticket:connection.ticket,sceneId:connection.sceneId,packet,standeeId,lease:action==='publish'?connection.lease:undefined}),
  keepalive:packet?.type==='end',signal:AbortSignal.timeout(5000)
 });
 if(!response.ok)throw Object.assign(new Error('Preview connection unavailable'),{status:response.status});
 return response.status===204?null:response.json();
}
function movementPreviewSyncSession(){
 const state=movementPreviewState;
 const enabled=movementPreviewEndpoint()&&!!roomProfile&&!!roomState.sceneId&&
  (roomProfile.gm===true||roomProfile.gm===false&&!playerScenePaused());
 const sceneId=enabled?String(roomState.sceneId):null;
 if(state.socket&&(!enabled||state.sceneId!==sceneId||state.socket.ticket!==roomProfile.token))movementPreviewDisconnect();
 if(state.gesture&&!movementPreviewOwnsCarry())endMovementPreview();
 if(!enabled||state.socket||!navigator.onLine||performance.now()<state.retryAt)return;
 const connection={ticket:roomProfile.token,sceneId,id:crypto.randomUUID(),client:null,channel:null,outbox:[],sending:false,lease:null,leaseUntil:0,leaseStandee:null};
 state.socket=connection;state.sceneId=sceneId;state.ready=false;
 void openMovementPreview(connection,roomProfile.gm);
}
async function openMovementPreview(connection,gm){
 const state=movementPreviewState;
 try{
  if(gm){
   const grant=await movementPreviewRequest(connection,'join');
   if(state.socket!==connection)return;
   if(!grant.topic||!grant.anonKey)throw new Error('Preview subscription unavailable');
   const {createClient}=await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/+esm');
   if(state.socket!==connection)return;
   const client=connection.client=createClient(roomApi.split('/rest/')[0],grant.anonKey,
    {auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
   connection.channel=client.channel(grant.topic,{config:{private:true}});
   connection.channel.on('broadcast',{event:'preview'},({payload})=>{
    if(state.socket===connection&&roomProfile?.gm===true)receiveMovementPreview(payload);
   }).subscribe(status=>{
    if(state.socket!==connection)return;
    if(status==='SUBSCRIBED')state.ready=true;
    else if(['CHANNEL_ERROR','TIMED_OUT','CLOSED'].includes(status))movementPreviewFailed(connection);
   });
   return;
  }
  state.ready=true;
  if(carry&&state.renderedCarry===carry)sendMovementPreview();
  state.heartbeat=setInterval(()=>{
   if(!state.ready||!state.gesture||!state.lastPlan||state.socket!==connection)return;
   if(!movementPreviewOwnsCarry()){endMovementPreview();return}
   if(performance.now()-state.lastSentAt>=3800)publishMovementPreview('update',state.lastPlan);
  },4000);
 }catch{movementPreviewFailed(connection)}
}
function movementPreviewFailed(connection){
 const state=movementPreviewState;
 if(state.socket!==connection)return;
 movementPreviewDisconnect(false);
 state.retryAt=performance.now()+5000;
}
function publishMovementPreview(type,plan){
 const state=movementPreviewState,connection=state.socket;
 if(!connection||!state.ready||!state.gesture||!plan)return;
 const packet={type,gesture:state.gesture,connection:connection.id,seq:++state.seq,
  standeeId:plan.standeeId,points:type==='end'?[]:plan.points,distance:type==='end'?0:plan.distance};
 const queue=connection.outbox,last=queue.at(-1);
 if(last?.type==='update'&&last.gesture===packet.gesture)queue.pop();
 if(queue.length>=8){movementPreviewFailed(connection);return}
 queue.push(packet);
 if(!connection.sending)void drainMovementPreviews(connection);
}
async function drainMovementPreviews(connection){
 connection.sending=true;
 try{
  while(connection.outbox.length){
   const packet=connection.outbox.shift();
   if(connection.leaseStandee!==packet.standeeId||performance.now()>=connection.leaseUntil){
    await renewMovementPreviewLease(connection,packet.standeeId);
   }
   try{await movementPreviewRequest(connection,'publish',packet)}
   catch(error){
    if(error.status!==401)throw error;
    await renewMovementPreviewLease(connection,packet.standeeId);
    await movementPreviewRequest(connection,'publish',packet);
   }
  }
 }catch{
  connection.outbox.length=0;
  movementPreviewFailed(connection);
 }finally{connection.sending=false}
}
async function renewMovementPreviewLease(connection,standeeId){
 const started=performance.now();
 const grant=await movementPreviewRequest(connection,'lease',undefined,standeeId);
 if(typeof grant?.lease!=='string')throw new Error('Preview lease unavailable');
 connection.lease=grant.lease;connection.leaseStandee=standeeId;connection.leaseUntil=started+3500;
}
function movementPreviewDisconnect(sendEnd=true){
 const state=movementPreviewState,connection=state.socket;
 if(sendEnd)endMovementPreview();
 else{
  if(state.sendTimer!==null)clearTimeout(state.sendTimer);state.sendTimer=null;state.pending=null;
  state.gesture=null;state.signature='';state.lastPlan=null;
 }
 state.socket=null;state.ready=false;state.sceneId=null;state.retryAt=0;
 if(state.heartbeat!==null)clearInterval(state.heartbeat);state.heartbeat=null;
 if(connection?.channel)void connection.client.removeChannel(connection.channel);
 clearMovementPreviewRemotes();
}
function movementPreviewOwnsCarry(){
 const piece=carry?.piece;
 if(roomProfile?.gm!==false||!piece?.roomId||carry.light||carry.arcaneEye)return false;
 const current=tokens.find(token=>token.roomId===piece.roomId);
 return ownsRoomStandee(current)&&!current.incognito;
}
function sendMovementPreview(){
 const state=movementPreviewState;
 if(roomProfile?.gm!==false||!movementPreviewEndpoint())return;
 movementPreviewSyncSession();
 if(!state.ready||!state.socket)return;
 const points=state.renderedRoute,distance=state.renderedDistance;
 if(!movementPreviewOwnsCarry()||state.renderedCarry!==carry||!points?.length||points.length>64||
    !points.every(point=>point.length===3&&point.every(Number.isFinite))||!Number.isFinite(distance)){endMovementPreview();return}
 const plan={standeeId:carry.piece.roomId,points,distance};
 const forceStart=!state.gesture;
 if(forceStart){state.gesture=crypto.randomUUID();state.signature=''}
 const signature=JSON.stringify([plan.standeeId,plan.points,plan.distance]);
 if(!forceStart&&signature===state.signature){
  if(state.sendTimer!==null)clearTimeout(state.sendTimer);state.sendTimer=null;state.pending=null;return
 }
 state.pending={plan,signature,type:forceStart?'start':'update'};
 const send=()=>{
  state.sendTimer=null;
  if(!state.ready||!state.socket||!state.pending)return;
  const next=state.pending;state.pending=null;
  publishMovementPreview(next.type,next.plan);
  state.signature=next.signature;state.lastPlan=next.plan;state.lastSentAt=performance.now();
 };
 if(forceStart||performance.now()-state.lastSentAt>=movementPreviewInterval){
  if(state.sendTimer!==null)clearTimeout(state.sendTimer);
  send();
 }
 else if(state.sendTimer===null)state.sendTimer=setTimeout(send,Math.max(0,movementPreviewInterval-(performance.now()-state.lastSentAt)));
}
function endMovementPreview(){
 const state=movementPreviewState;
 if(state.sendTimer!==null)clearTimeout(state.sendTimer);state.sendTimer=null;state.pending=null;
 publishMovementPreview('end',state.lastPlan);
 state.gesture=null;state.signature='';state.lastPlan=null;state.renderedCarry=null;state.renderedRoute=null;
}
function receiveMovementPreview(message){
 const state=movementPreviewState;
 if(typeof message.sender!=='string'||typeof message.connection!=='string'||
  typeof message.gesture!=='string'||!Number.isSafeInteger(message.seq)||
  !Array.isArray(message.points)||message.points.length>64)return;
 const key=message.sender+':'+message.connection+':'+message.gesture;
 const previous=state.remote.get(key),closed=state.closed.get(key);
 if(closed)return;
 if(previous&&message.seq<=previous.seq)return;
 if(message.type==='end'){
  if(previous){clearTimeout(previous.expiry);state.remote.delete(key)}
  rememberMovementPreviewClosed(key,message.seq);queueRemoteMovementPreviews();return
 }
 if(!['start','update'].includes(message.type)||!message.standeeId||
  !Number.isFinite(message.distance)||message.distance<0||message.distance>100000)return;
 const points=message.points.filter(p=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite));
 if(!points.length||points.length!==message.points.length)return;
 const expiry=setTimeout(()=>{const active=state.remote.get(key);if(active?.seq===message.seq){state.remote.delete(key);rememberMovementPreviewClosed(key,message.seq);queueRemoteMovementPreviews()}},12000);
 if(previous)clearTimeout(previous.expiry);
 state.remote.set(key,{seq:message.seq,standeeId:String(message.standeeId),points,
  distance:message.distance,sender:message.sender,expiry});
 queueRemoteMovementPreviews();
}
function rememberMovementPreviewClosed(key,seq){
 const state=movementPreviewState,old=state.closed.get(key);if(old)clearTimeout(old.timer);
 const timer=setTimeout(()=>state.closed.delete(key),60000);state.closed.set(key,{seq,timer});
}
function clearMovementPreviewRemotes(){
 const state=movementPreviewState;
 for(const item of state.remote.values())clearTimeout(item.expiry);
 for(const item of state.closed.values())clearTimeout(item.timer);
 state.remote.clear();state.closed.clear();queueRemoteMovementPreviews();
}
function queueRemoteMovementPreviews(){
 const state=movementPreviewState;if(state.paintFrame!==null)return;
 state.paintFrame=requestAnimationFrame(()=>{state.paintFrame=null;drawRemoteMovementPreviews()});
}
function movementPreviewColors(previews){
 const palette=['#57b7e8','#f27668','#71ca81','#c08af0','#f0bc58','#56d0bd','#ed7fb1','#a8be5b'];
 const senders=[...new Set([...previews].map(preview=>preview.sender))].sort(),used=new Set(),colors=new Map();
 for(const sender of senders){
  let hash=0;for(const c of sender)hash=(Math.imul(hash,31)+c.charCodeAt(0))|0;
  let slot=Math.abs(hash)%palette.length;
  for(let i=0;i<palette.length&&used.has(slot);i++)slot=(slot+1)%palette.length;
  used.add(slot);colors.set(sender,palette[slot]);
 }
 return colors;
}
function drawRemoteMovementPreviews(){
 const state=movementPreviewState;
 if(!movementPreviewEndpoint()&&!state.remote.size)return;
 const dm=roomProfile?.gm===true,button=dm?movementPreviewToggle():state.toggle;
 if(button){
  button.hidden=!dm;
  const label='Player paths: '+(state.show?'On':'Off');
  if(button.textContent!==label){button.textContent=label;button.setAttribute('aria-pressed',String(state.show))}
 }
 if(!Number.isFinite(W)||!Number.isFinite(H)||W<=0||H<=0)return;
 const ratio=Math.min(devicePixelRatio||1,2),width=Math.round(W*ratio),height=Math.round(H*ratio);
 let layer=el('movementPreviewOverlay');
 if(!dm||!state.show||!state.remote.size||!W||!H){if(layer)layer.hidden=true;return}
 if(!layer){layer=document.createElement('canvas');layer.id='movementPreviewOverlay';layer.setAttribute('aria-hidden','true');
  layer.style.cssText='position:absolute;inset:0;pointer-events:none;background:transparent;border:0;z-index:2';canvas.parentElement.append(layer)}
 layer.hidden=false;
 if(layer.width!==width){layer.width=width;layer.style.width=W+'px'}
 if(layer.height!==height){layer.height=height;layer.style.height=H+'px'}
 const context=layer.getContext('2d');if(!context)return;
 context.setTransform(ratio,0,0,ratio,0,0);context.clearRect(0,0,W,H);
 const colors=movementPreviewColors(state.remote.values());
 context.save();context.font='600 12px system-ui';context.textAlign='left';context.textBaseline='middle';
 for(const preview of state.remote.values()){
  const token=tokens.find(item=>item.roomId===preview.standeeId);
  if(!token||standeeObscured(token))continue;
  const color=colors.get(preview.sender)||'#57b7e8',screen=preview.points.map(p=>point(...p));
  context.beginPath();screen.forEach(([x,y],i)=>i?context.lineTo(x,y):context.moveTo(x,y));
  context.setLineDash([7,5]);context.lineWidth=2.5;context.strokeStyle=color;context.stroke();context.setLineDash([]);
  for(let i=1;i<screen.length-1;i++){
   context.beginPath();context.arc(screen[i][0],screen[i][1],4,0,Math.PI*2);context.fillStyle=color;context.fill();
  }
  const [x,y,z]=preview.points.at(-1),size=token.size||1;
  const footprint=[[-size/2,-size/2],[size/2,-size/2],[size/2,size/2],[-size/2,size/2]]
   .map(([dx,dy])=>point(x+dx,y+dy,z));
  context.beginPath();footprint.forEach(([px,py],i)=>i?context.lineTo(px,py):context.moveTo(px,py));
  context.closePath();context.globalAlpha=.25;context.fillStyle=color;context.fill();context.globalAlpha=1;context.strokeStyle=color;context.lineWidth=2;context.stroke();
  const displayDistance=Math.round(preview.distance/5)*5;
  const label=(standeeName(token)||token.displayName||token.name||'Player')+' · '+displayDistance+' ft';
  const labelX=footprint.reduce((sum,p)=>sum+p[0],0)/footprint.length;
  const labelY=Math.min(...footprint.map(p=>p[1]))-12,width=context.measureText(label).width+12;
  context.fillStyle='#211b14e8';context.fillRect(labelX,labelY-10,width,20);
  context.fillStyle=color;context.fillText(label,labelX+6,labelY);
 }
 context.restore();
}
