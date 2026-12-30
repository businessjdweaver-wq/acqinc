const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const path=require('node:path');
const lib=require('../collection-sprite'),registry=require('../content/registry');
const catalog=require('../character-catalog').characters;
const find=prefix=>catalog.find(c=>c.name.startsWith(prefix));
assert.equal(lib.displayScale(find('Pip'),registry),.70);
assert.equal(lib.displayScale(find('Hale'),registry),.70);
for(const name of ['Bramblemane','Yarrow','Latch','Grimm','Hester','Tamar','Puddlewick','Zuri'])assert.equal(lib.displayScale(find(name),registry),1,name);
assert.equal(lib.displayScale({creatureSize:'large'},registry),1.35);
function image(w,h,x,y,bw,bh){
 const p=new Uint8ClampedArray(w*h*4);
 for(let j=y;j<y+bh;j++)for(let i=x;i<x+bw;i++)p[(j*w+i)*4+3]=255;
 return p;
}
assert.deepEqual(lib.alphaBounds(image(100,80,25,20,40,50),100,80),{x:24,y:19,w:42,h:52});
assert.deepEqual(lib.alphaBounds(image(200,160,100,60,40,50),200,160),{x:99,y:59,w:42,h:52});
assert.deepEqual(lib.alphaBounds(image(5,5,0,0,5,5),5,5),{x:0,y:0,w:5,h:5});
assert.equal(lib.alphaBounds(new Uint8ClampedArray(20*20*4),20,20),null);
// Exercise the actual load path with a minimal DOM and 2D canvas double.
const sourceData=image(100,80,25,20,40,50);
const draws=[];
const doc={createElement(tag){
 const node={tag,dataset:{},style:{setProperty(k,v){this[k]=v}},listeners:{},children:[],
 addEventListener(k,fn){this.listeners[k]=fn},setAttribute(k,v){this[k]=v},
 append(child){this.children.push(child);child.parent=this},
 replaceWith(child){this.parent.children[this.parent.children.indexOf(this)]=child},
 getContext(){return {drawImage(...args){draws.push(args.slice(1))},getImageData(){return {data:sourceData}}}}};
 return node;
}};
const frame=lib.create({hero:find('Hale'),url:'mock-hale',label:'Hale'},registry,doc);
assert.equal(frame.style['--sprite-scale'],'0.7');
const sprite=frame.children[0];sprite.naturalWidth=100;sprite.naturalHeight=80;sprite.listeners.load();
assert.equal(frame.children[0].tag,'canvas');
assert.equal(frame.children[0].width,42);
assert.equal(frame.children[0].height,52);
assert.deepEqual(draws[1],[24,19,42,52,0,0,42,52]);
assert.equal(frame.children[0]['aria-label'],'Hale');
const html=fs.readFileSync(path.join(__dirname,'../cloud-collection.html'),'utf8');
for(const m of html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g))new vm.Script(m[1]);
assert.ok(html.includes('"content/registry.js","collection-sprite.js"'));
assert.ok(html.includes('stage.append(rqImage(m))'));
assert.ok(html.includes('art.append(rqImage(m,true))'));
assert.ok(html.includes("replaceChildren(rqImage(model,false))"));
assert.ok(html.includes('portrait.append(rqImage(model,true))'));
assert.doesNotMatch(html,/\.rq-card-art[^{}]*\{[^}]*height:220%/);
console.log('Creature sizes and transparent canvas normalization passed');
