// A small, local-only timeline for investigating intermittent player sheet closures.
(function(){
 const key='battlemap.playerDiagnostics.v1',limit=150;
 let events=[];
 try{const saved=JSON.parse(sessionStorage.getItem(key)||'[]');if(Array.isArray(saved))events=saved.slice(-limit)}catch{}
 function record(type,details={}){
  try{
   events.push({at:new Date().toISOString(),type,...details});
   if(events.length>limit)events.splice(0,events.length-limit);
   try{sessionStorage.setItem(key,JSON.stringify(events))}catch{}
  }catch{}
 }
 function download(){
  record('diagnostic_download');
  const report={format:'battlemap-player-diagnostics',version:1,generatedAt:new Date().toISOString(),
   build:document.getElementById('battlemapBuild')?.textContent.trim()||'unknown',
   browser:navigator.userAgent,online:navigator.onLine,events};
  const url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}));
  const link=document.createElement('a');link.href=url;link.download='battlemap-player-diagnostics.json';link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
 }
 window.battlemapPlayerDiagnostics={record,download};
 window.addEventListener('error',event=>record('window_error',{
  source:typeof event.filename==='string'?event.filename.split('/').pop().split('?')[0].slice(0,100):'',
  line:Number(event.lineno)||0,column:Number(event.colno)||0,name:event.error?.name||'Error'
 }));
 window.addEventListener('unhandledrejection',event=>record('unhandled_rejection',{
  name:typeof event.reason?.name==='string'?event.reason.name.slice(0,60):'unknown'
 }));
 record('page_started');
 document.getElementById('playerDiagnosticsDownload')?.addEventListener('click',download);
})();
