const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');

const engine=fs.readFileSync(require.resolve('./studio-engine.js'),'utf8');
const sync=fs.readFileSync(require.resolve('./studio-room-sync.js'),'utf8');
const sql=fs.readFileSync(require.resolve('../supabase/migrations/20261208021321_allow_portcullis_door_openings.sql'),'utf8');
function extractFunction(source,name){
 const start=source.indexOf(`function ${name}(`);
 assert.notEqual(start,-1,`${name} is present`);
 const end=source.indexOf('\n}',start);
 assert.notEqual(end,-1,`${name} ends`);
 return source.slice(start,end+2);
}

test('a 0.75 ft opening fits on a narrow straight wall and is configurable before painting',()=>{
 const sandbox={
  wallDistance:(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]),
  sampleWall:(path,s)=>{
   const a=path.samples[0],b=path.samples.at(-1);
   return a.p.map((v,i)=>v+(b.p[i]-v)*s/path.length);
  }
 };
 vm.createContext(sandbox);
 vm.runInContext(extractFunction(engine,'wallOpeningFit'),sandbox);
 const fit=sandbox.wallOpeningFit({height:3},{
  length:.2,samples:[{p:[0,0],s:0},{p:[.2,0],s:.2}]
 },{kind:'Door',at:.5,width:.15,height:1.4,sill:0});
 assert.ok(fit);
 assert.ok(Math.abs(fit.end-fit.start-.15)<1e-8);
 assert.match(engine,/id="wallDoorWidth"[^>]*min="0\.75"/);
 assert.match(engine,/widthFeet\/5/);
});

test('portcullis is accepted by wall editing, rendering, remote opening, and room sync',()=>{
 assert.match(engine,/\['Door','Window','Portcullis'\]/);
 assert.match(engine,/if\(opening\.kind==='Portcullis'\)/);
 assert.match(engine,/value="Portcullis"/);
 assert.match(sync,/\['Door','Portcullis'\]/);
 assert.match(sql,/opening->>'kind'.*'Door','Portcullis'/);
});

test('Escape cancels Bezier handles before removing the anchor, and Command/Ctrl+Enter works with panel focus',()=>{
 const node={p:[1,1],in:[.8,1],out:[1.2,1]},status=[];
 const sandbox={
  wallTool:{mode:'trace',nodes:[node]},wallDrag:null,wallPreview:null,
  wallStatus:message=>status.push(message),draw:()=>{},
  wallTraceUndo(){sandbox.wallTool.nodes.pop()}
 };
 vm.createContext(sandbox);
 vm.runInContext(extractFunction(engine,'wallTraceCancelCurve'),sandbox);
 sandbox.wallTraceCancelCurve();
 assert.deepEqual(Object.keys(node),['p']);
 assert.equal(sandbox.wallTool.nodes.length,1);
 sandbox.wallTraceCancelCurve();
 assert.equal(sandbox.wallTool.nodes.length,0);
 const finish=engine.indexOf('const traceFinish=');
 const focusGuard=engine.indexOf("if(event.target.closest('input,select,textarea,dialog,button,[contenteditable]'))return",finish);
 assert.ok(finish>=0&&focusGuard>finish,'Command/Ctrl+Enter is checked before the focus guard');
});
