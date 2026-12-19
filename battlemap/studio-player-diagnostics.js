// Local, bounded session timeline. No chat, roll contents, credentials, or scene data are collected.
(function(){
 const key='battlemap.playerDiagnostics.v1',limit=300;
 let events=[],context=()=>({});
 try{const saved=JSON.parse(sessionStorage.getItem(key)||'[]');if(Array.isArray(saved))events=saved.slice(-limit)}catch{}
 let previousRole=[...events].reverse().find(event=>event.role==='dm'||event.role==='player')?.role||null;
 function record(type,details={}){
  try{
   let state={};try{state=context()||{}}catch{}
   // Do not carry a DM's timeline into a player's export after switching roles.
   if(state.role==='dm'||state.role==='player'){
    if(previousRole&&previousRole!==state.role)events=[];
    previousRole=state.role;
   }
   events.push({at:new Date().toISOString(),type,...state,...details});
   if(events.length>limit)events.splice(0,events.length-limit);
   try{sessionStorage.setItem(key,JSON.stringify(events))}catch{}
  }catch{}
 }
 function setContext(provider){context=provider}
 function download(){
  record('diagnostic_download');
  let state={};try{state=context()||{}}catch{}
  const role=state.role==='dm'?'dm':'player';
  const report={format:'battlemap-session-diagnostics',version:2,generatedAt:new Date().toISOString(),role,
   build:document.getElementById('battlemapBuild')?.textContent.trim()||'unknown',
   browser:navigator.userAgent,online:navigator.onLine,events};
  const url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}));
  const link=document.createElement('a');link.href=url;link.download='battlemap-'+role+'-diagnostics.json';link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
 }
 // Capture only standard error classes and source positions, never arbitrary messages or URLs.
 function errorInfo(error){
  const names=['Error','TypeError','ReferenceError','RangeError','SyntaxError','AbortError','TimeoutError','NetworkError'];
  const name=names.includes(error?.name)?error.name:'OtherError';
  const frames=typeof error?.stack==='string'?error.stack.split('\n').slice(1,9).map(line=>{
   const match=line.match(/(?:\/|\b)([a-z0-9_-]+\.(?:js|html))(?::(\d+))(?::(\d+))/i);
   return match?{file:match[1],line:Number(match[2]),column:Number(match[3])}:null;
  }).filter(Boolean):[];
  return {name,frames};
 }
 function watch(win,location){
  win.addEventListener('error',event=>record('window_error',{
   location,...errorInfo(event.error),line:Number(event.lineno)||0,column:Number(event.colno)||0
  }));
  win.addEventListener('unhandledrejection',event=>record('unhandled_rejection',{location,...errorInfo(event.reason)}));
 }
 window.battlemapPlayerDiagnostics={record,download,setContext,watch};
 watch(window,'map');
 record('page_started');
 document.getElementById('playerDiagnosticsDownload')?.addEventListener('click',download);
})();
