'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {readFileSync}=require('node:fs'),vm=require('node:vm'),{join}=require('node:path');
const source=readFileSync(join(__dirname,'studio-dungeon-flowchart.js'),'utf8');

function fixture({confirm=true,reject=false}={}){
 const requests=[],doc={defaultView:{confirm:()=>confirm}};
 function node(tag='div'){
  return {tag,ownerDocument:doc,dataset:{},children:[],textContent:'',hidden:false,disabled:false,inert:false,
   append(...kids){this.children.push(...kids)},replaceChildren(...kids){this.children=[...kids]},
   querySelector(selector){
    const match=child=>selector==='small'?child.tag==='small':Object.hasOwn(child.dataset,selector.slice(6,-1));
    return this.children.find(match);
   },
   showModal(){this.open=true}
  };
 }
 doc.createElement=node;
 const ids=new Map(),el=id=>{if(!ids.has(id))ids.set(id,node());return ids.get(id)};
 const initial=[
  {id:'published',name:'Published cave',published:true,map:{tokens:[]}},
  {id:'draft',name:'Draft cave',published:false,map:{tokens:[]}},
  {id:'live',name:'Live cave',published:true,map:{tokens:[]}}
 ];
 const ctx={document:doc,el,roomProfile:{gm:true,token:'gm'},roomState:{activeSceneId:'live',profiles:[]},
  scenes:structuredClone(initial),currentSceneId:null,roomDraftAttached:false,tokens:[],workspaceLoad:Promise.resolve(),workspaceQueue:Promise.resolve(),
  savingScenes:false,sceneAutosaveBusy:false,startingRoomScene:false,workspaceVersions:new Map([['catalog',7]]),scenesKey:'catalog',
  refreshSceneCatalog:async()=>true,renderScenes:()=>{},ResizeObserver:class{observe(){} disconnect(){}},
  combatText:(tag,text)=>Object.assign(node(tag),{textContent:text}),
  catalogButton:(text,action)=>Object.assign(node('button'),{textContent:text,onclick:action}),
  roomRpc:async(name,args)=>{
   requests.push({name,args:JSON.parse(JSON.stringify(args))});
   if(reject)throw Error('Scene catalog changed. Reopen the flowchart.');
   ctx.scenes=ctx.scenes.map(s=>s.id===args.requested_scene?{...s,published:false}:s);
   ctx.workspaceVersions.set('catalog',8);
   return {published:false,catalogVersion:8,changed:true};
  }};
 vm.createContext(ctx);vm.runInContext(source,ctx);
 ctx.showDungeonFlowchart({id:'run:test',label:'Test dungeon',maps:initial,catalog:initial});
 const cards=el('dungeonFlowchartGraph').children.slice(1).flatMap(row=>row.children);
 const card=name=>cards.find(c=>c.children[0].textContent===name);
 return {requests,card,el};
}

test('flowchart exposes Unpublish for published scenes, disables it for live maps, and updates the card after save',async()=>{
 const {requests,card,el}=fixture();
 const pub=card('Published cave'),draft=card('Draft cave'),live=card('Live cave');
 assert.equal(pub.querySelector('[data-unpublish]').hidden,false);
 assert.equal(pub.querySelector('[data-unpublish]').disabled,false);
 assert.equal(draft.querySelector('[data-unpublish]').hidden,true);
 assert.equal(live.querySelector('[data-unpublish]').disabled,true);
 await pub.querySelector('[data-unpublish]').onclick();
 assert.deepEqual(requests,[{name:'scene_unpublish',args:{ticket:'gm',requested_scene:'published',expected_version:7}}]);
 assert.equal(pub.querySelector('small').textContent,'Unpublished');
 assert.equal(pub.querySelector('[data-activate]').textContent,'Publish & activate');
 assert.equal(pub.querySelector('[data-unpublish]').hidden,true);
 assert.match(el('dungeonFlowchartStatus').textContent,/is unpublished/);
});

test('cancel and failed publication changes leave the card unchanged',async()=>{
 const cancelled=fixture({confirm:false}),pub=cancelled.card('Published cave');
 await pub.querySelector('[data-unpublish]').onclick();
 assert.equal(cancelled.requests.length,0);
 assert.equal(pub.querySelector('small').textContent,'Published');
 const failed=fixture({reject:true}),other=failed.card('Published cave');
 await other.querySelector('[data-unpublish]').onclick();
 assert.equal(other.querySelector('small').textContent,'Published');
 assert.match(failed.el('dungeonFlowchartStatus').textContent,/catalog changed/);
});
