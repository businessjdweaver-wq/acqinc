// Ephemeral DM-only movement previews. The relay endpoint is deliberately
// unset by default; configure BATTLEMAP_MOVEMENT_PREVIEW_ENDPOINT to enable.
const movementPreviewInterval=125;
const movementPreviewState={socket:null,ready:false,sceneId:null,gesture:null,seq:0,retryAt:0,
 lastSentAt:0,pending:null,sendTimer:null,signature:'',lastPlan:null,renderedRoute:null,renderedDistance:0,renderedCarry:null,
 remote:new Map(),closed:new Map(),show:true,toggle:null,heartbeat:null,paintFrame:null};
try{movementPreviewState.show=localStorage.getItem('battlemap.dmMovementPreview')!=='false'}catch{}
function movementPreviewEndpoint(){
 if(movementPreviewState.endpoint!==undefined)return movementPreviewState.endpoint;
 const configured=window.BATTLEMAP_MOVEMENT_PREVIEW_ENDPOINT||
  document.querySelector('meta[name="battlemap-movement-preview-endpoint"]')?.content||'';
 if(!configured)return movementPreviewState.endpoint='';
 try{const url=new URL(configured,location.href),loopback=['localhost','127.0.0.1','[::1]'].includes(url.hostname);
  return movementPreviewState.endpoint=url.protocol==='wss:'||url.protocol==='ws:'&&loopback?url.href:''}catch{return movementPreviewState.endpoint=''}
}
function movementPreviewToggle(){
 if(movementPreviewState.toggle)return movementPreviewState.toggle;
 const button=document.createElement('button');button.type='button';button.id='dmMovementPreviewToggle';
 button.title='Show or hide live player movement previews';
 button.onclick=()=>{movementPreviewState.show=!movementPreviewState.show;try{localStorage.setItem('battlemap.dmMovementPreview',String(movementPreviewState.show))}catch{};drawRemoteMovementPreviews()};
 el('preferences').after(button);movementPreviewState.toggle=button;return button;
}
function movementPreviewSyncSession(){
 const enabled=!!movementPreviewEndpoint()&&!!roomProfile&&!!roomState.sceneId&&
  (roomProfile.gm===true||roomProfile.gm===false&&!playerScenePaused());
 const sceneId=enabled?String(roomState.sceneId):null;
 if(movementPreviewState.socket&&(!enabled||movementPreviewState.sceneId!==sceneId))movementPreviewDisconnect();
 const state=movementPreviewState;
 if(state.gesture&&!movementPreviewOwnsCarry())endMovementPreview();
 if(!enabled||state.socket||!navigator.onLine||performance.now()<state.retryAt)return;
 let socket;try{socket=new WebSocket(movementPreviewEndpoint())}catch{return}
 movementPreviewState.socket=socket;movementPreviewState.sceneId=sceneId;movementPreviewState.ready=false;
 socket.onopen=()=>{
  if(socket!==movementPreviewState.socket)return;
  socket.send(JSON.stringify({type:'join',ticket:roomProfile.token,sceneId}));
  movementPreviewState.heartbeat=setInterval(()=>{
   const state=movementPreviewState,plan=state.lastPlan;
   if(!state.ready||!state.gesture||!plan||state.socket!==socket)return;
   if(!movementPreviewOwnsCarry()){endMovementPreview();return}
   if(performance.now()-state.lastSentAt<3800)return;
   try{socket.send(JSON.stringify({type:'update',gesture:state.gesture,seq:++state.seq,
    standeeId:plan.standeeId,points:plan.points,distance:plan.distance}))}catch{}
  },4000);
 };
 socket.onmessage=event=>{
  if(socket!==movementPreviewState.socket)return;
  let message;try{message=JSON.parse(event.data)}catch{return}
  if(message?.type==='ready'){
   movementPreviewState.ready=true;
   if(carry&&movementPreviewState.renderedCarry===carry)sendMovementPreview();
   return;
  }
  if(roomProfile?.gm!==true||!['start','update','end'].includes(message?.type)||
   message.sceneId&&message.sceneId!==sceneId)return;
  receiveMovementPreview(message);
 };
 socket.onclose=()=>{if(socket===movementPreviewState.socket){const state=movementPreviewState;
  state.socket=null;state.ready=false;state.sceneId=null;state.gesture=null;state.signature='';state.pending=null;state.lastPlan=null;
  state.retryAt=performance.now()+2000;
  if(state.sendTimer!==null)clearTimeout(state.sendTimer);state.sendTimer=null;
  if(state.heartbeat!==null)clearInterval(state.heartbeat);state.heartbeat=null;clearMovementPreviewRemotes()}};
 socket.onerror=()=>{};
}
function movementPreviewDisconnect(){
 const state=movementPreviewState,socket=state.socket;
 state.socket=null;state.ready=false;state.sceneId=null;state.retryAt=0;
 if(state.sendTimer!==null)clearTimeout(state.sendTimer);state.sendTimer=null;state.pending=null;
 if(state.heartbeat!==null)clearInterval(state.heartbeat);state.heartbeat=null;
 if(state.gesture&&socket?.readyState===WebSocket.OPEN){
  try{socket.send(JSON.stringify({type:'end',gesture:state.gesture,seq:++state.seq,
   standeeId:state.lastPlan?.standeeId||'',points:[],distance:0}))}catch{}
 }
 state.gesture=null;state.signature='';state.lastPlan=null;
 state.renderedCarry=null;state.renderedRoute=null;
 clearMovementPreviewRemotes();
 if(socket&&socket.readyState<WebSocket.CLOSING)socket.close();
 drawRemoteMovementPreviews();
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
 if(!state.ready||state.socket?.readyState!==WebSocket.OPEN)return;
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
  if(!state.ready||state.socket?.readyState!==WebSocket.OPEN||!state.pending)return;
  const next=state.pending;state.pending=null;
  try{state.socket.send(JSON.stringify({type:next.type,gesture:state.gesture,seq:++state.seq,
   standeeId:next.plan.standeeId,points:next.plan.points,distance:next.plan.distance}))}catch{movementPreviewDisconnect();return}
  state.signature=next.signature;state.lastPlan=next.plan;state.lastSentAt=performance.now();
 };
 if(forceStart||performance.now()-state.lastSentAt>=movementPreviewInterval){
  if(state.sendTimer!==null)clearTimeout(state.sendTimer);
  send();
 }
 else if(state.sendTimer===null)state.sendTimer=setTimeout(send,Math.max(0,movementPreviewInterval-(performance.now()-state.lastSentAt)));
}
function endMovementPreview(){
 const state=movementPreviewState,socket=state.socket;
 if(state.sendTimer!==null)clearTimeout(state.sendTimer);state.sendTimer=null;state.pending=null;
 if(state.gesture&&state.ready&&socket?.readyState===WebSocket.OPEN){
  const plan=state.lastPlan;
  try{socket.send(JSON.stringify({type:'end',gesture:state.gesture,seq:++state.seq,
   standeeId:plan?.standeeId||'',points:[],distance:0}))}catch{}
 }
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
