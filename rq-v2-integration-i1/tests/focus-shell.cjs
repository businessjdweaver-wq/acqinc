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
vm.runInNewContext(read('focus-shell.js'),{document,window:{addEventListener(){}},setInterval(){},MutationObserver:class{observe(){}}});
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
