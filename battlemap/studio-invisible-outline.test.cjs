const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {test}=require('node:test');

const source=fs.readFileSync(require.resolve('./studio-invisible-outline.js'),'utf8');
function setup(){
 let samples=0,strokes=0;
 const paths=[];
 class Path2D {
  constructor(){this.steps=[];paths.push(this);}
  moveTo(x,y){this.steps.push(['M',x,y]);}
  lineTo(x,y){this.steps.push(['L',x,y]);}
  closePath(){this.steps.push(['Z']);}
 }
 const document={createElement(name){
  assert.equal(name,'canvas');
  const canvas={width:0,height:0};
  canvas.getContext=()=>({
   drawImage(){},
   getImageData(){
    samples++;
    const pixels=new Uint8Array(canvas.width*canvas.height*4);
    for(let y=0;y<canvas.height;y++)for(let x=0;x<canvas.width;x++){
     // Cross silhouette with transparent corners.
     if(Math.abs(x-canvas.width/2)<canvas.width/5||
        Math.abs(y-canvas.height/2)<canvas.height/5)
      pixels[(y*canvas.width+x)*4+3]=255;
    }
    return {data:pixels};
   }
  });
  return canvas;
 }};
 const contexts=[];
 const ctx={
  save(){},restore(){},setLineDash(value){this.dashes=value;},
  beginPath(){},ellipse(...values){contexts.push(['ellipse',...values]);},
  rect(...values){contexts.push(['rect',...values]);},
  arc(...values){contexts.push(['arc',...values]);},
  moveTo(){},lineTo(){},closePath(){},
  stroke(path){strokes++;contexts.push(['stroke',path]);},
  translate(){},scale(){},strokeRect(){strokes++;}
 };
 const sandbox={document,Path2D,ctx,standeeObscured:()=>false};
 vm.createContext(sandbox);
 vm.runInContext(source+';this.api={invisibleStandeeSilhouette,paintInvisibleStandeeOutline}',sandbox);
 return {api:sandbox.api,ctx,paths,contexts,get samples(){return samples;},get strokes(){return strokes;}};
}

test('silhouette tracing follows image alpha and reuses its cached path',()=>{
 const h=setup(),image={naturalWidth:80,naturalHeight:80};
 const first=h.api.invisibleStandeeSilhouette(image,60,60);
 const second=h.api.invisibleStandeeSilhouette(image,60,60);
 assert.equal(first,second);
 assert.equal(h.samples,1);
 assert.ok(first.steps.length>20);
 assert.ok(first.steps.some(step=>step[0]==='L'));
});

test('invisible art and round base receive the same white dashed stroke',()=>{
 const h=setup(),image={naturalWidth:80,naturalHeight:80};
 h.api.paintInvisibleStandeeOutline({
  p:{conditions:['invisible']},
  invisibleBase:{shape:'round',x:40,y:60,rx:28,ry:12},
  invisibleArt:{image,x:40,y:60,w:40,h:60}
 });
 assert.equal(h.strokes,2);
 assert.equal(h.ctx.strokeStyle,'rgba(255,255,255,0.48)');
 assert.equal(h.ctx.lineWidth,1.75);
 assert.deepEqual(Array.from(h.ctx.dashes),[9,6]);
 assert.ok(h.contexts.some(item=>item[0]==='ellipse'));
});

test('flat and 3D-style square bases use distinct geometries',()=>{
 const h=setup();
 for(const flat of [true,false])h.api.paintInvisibleStandeeOutline({
  p:{conditions:['invisible']},
  flat:flat?[40,60,20]:null,
  invisibleBase:{shape:'square',x:40,y:60,rx:25,ry:15},
  invisibleArt:{rect:[20,10,40,50]}
 });
 assert.equal(h.strokes,4);
 assert.equal(h.contexts.filter(item=>item[0]==='rect').length,3);
});

test('non-invisible standees never receive the dashed indicator',()=>{
 const h=setup();
 h.api.paintInvisibleStandeeOutline({
  p:{conditions:['poisoned']},invisibleBase:{shape:'round',x:0,y:0,rx:10,ry:5}
 });
 assert.equal(h.strokes,0);
});

test('3D pipeline marks miniature and base instances for dashed silhouette',()=>{
 const webgl=fs.readFileSync(require.resolve('./studio-webgl.js'),'utf8');
 const miniature=fs.readFileSync(require.resolve('./studio-miniatures.js'),'utf8');
 assert.ok(webgl.includes('invisibleOutline:opacity<1'));
 assert.ok(webgl.includes('invisibleOutline:invisible'));
 assert.ok(miniature.includes('uniform bool dashedSilhouette;'));
 assert.ok(miniature.includes('if(dashedSilhouette||farN.a<.5)continue;'));
});
