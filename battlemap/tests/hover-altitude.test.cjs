/* Run with node battlemap/tests/hover-altitude.test.cjs from the repository root.
 * Extract the production functions; stub unrelated renderer and network globals.
 */
const fs=require('node:fs');
const assert=require('node:assert/strict');
const path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../studio-engine.js'),'utf8');
function extract(name){
 const start=source.indexOf('function '+name+'(');
 assert.ok(start>=0,name+' missing');
 const end=source.indexOf('\n}',start);
 assert.ok(end>=0,name+' has no closing brace');
 return source.slice(start,end+2);
}
const names=['candidate','shadowLevel','flightBridgeHeight','flightTriangleHeight','flightSurfaceAt','standeeLocalFloor','floorContainsStandeeCenter','pointInPolygon','bridgeSurfaceHeight','cylinderContainsPoint','movementInterval','flightPrismInterval','flightTerrainBlocker','movementSegment','movementTerrainBlock','carriedPosition','carrySegment','basePoint','terrainFootprint','turnTerrainPoints','volumeRoof'];
// basePoint is a single-line function.
const extracted=names.map(name=>name==='basePoint'?source.match(/function basePoint\(p\)\{[^\n]+\}/)[0]:extract(name)).join('\n');
const run=new Function('assert',`
let pieces=[],tokens=[],areas=[],carry=null,ghost=null,f=null,roomProfile={gm:false},drag=null,playing=true,visionTool=null,visionSelection=null,formationDraft=null;
const types={volume:[],column:[],stone:[],terrace:[],ropeBridge:[]},unitCorners=[[0,0],[1,0],[1,1],[0,1]],tunnelsMinesReadyKinds=new Set();
const hit=()=>f,el=()=>({value:'surface'}),inverse=(x,y,z)=>[x,y],snapStandeeToGrid=(p,x,y)=>({x:Math.floor(x),y:Math.floor(y)}),sceneryPiece=()=>false,isFurniture=p=>p?.furniture===true,furniturePlacementSurface=()=>f;
const dimensions=p=>p.extents??[p.size,p.size,1],terrainBounds=p=>[p.x,p.y,p.x+dimensions(p)[0],p.y+dimensions(p)[1],p.z,p.z+dimensions(p)[2]],isSizedBoulder=()=>false;
const sceneVerticalEnvironment=()=>({}),ceilingFlightFits=()=>true,standeeVisibilityHeight=()=>1,standeeScale=()=>1,pathWallSolids=()=>[],openPathDoorBlocksMover=()=>null,visionObjects=()=>[],windowApertureTerrain=()=>pieces,windowWallSections=()=>[],movementPlatformSupports=()=>false,resolveGroundedSlab=p=>p,carriedMembers=()=>carry.members??[carry.piece];
`+extracted+`
let passed=0;
const equal=(actual,expected,label)=>{assert.equal(actual,expected,label);passed++};
const near=(actual,expected,label)=>{assert.ok(Math.abs(actual-expected)<1e-7,label+': '+actual+' != '+expected);passed++};
const token={type:'standee',x:0,y:0,z:4,size:1,flying:true};
const low={type:'volume',x:0,y:0,z:0,extents:[3,3,1],groundSurface:true};
const high={type:'volume',x:4,y:0,z:0,extents:[3,3,2.2]};
pieces=[low,high];carry={piece:token,grabPlane:token.z};
for(const [x,terrain,expected] of [[1,low,3],[5,high,1.8],[8,null,4]]){
 f=terrain?{p:terrain,z:terrain.z+dimensions(terrain)[2]}:null;
 const next=candidate(x,1,token,0,0,true);
 equal(next.z,4,'Absolute altitude unchanged');
 near(next.z-shadowLevel(next),expected,'Expected terrain clearance');
 near(shadowLevel(next),standeeLocalFloor(next),'HUD and shadow agree');
}
const bridge={type:'ropeBridge',start:[4,1,2],end:[8,1,3],width:1,sag:.25,z:1.75,x:3.5,y:.5,extents:[5,1,.08],handrails:false};
pieces=[bridge];f={p:bridge,z:2};
const fractional={...token,z:4.2};carry.piece=fractional;
near(candidate(5,1,fractional,0,0,true).z,4.2,'Bridge does not round absolute altitude');
near(flightSurfaceAt(bridge,6,1),2.25,'Bridge slope and sag');
equal(flightSurfaceAt(bridge,10,1),null,'Beyond endpoint is not deck');
roomProfile={gm:true};carry.gmMovementOverride=true;f={p:{type:'column',furniture:true},z:2};
near(candidate(5,1,fractional,0,0,false,true).z,4.2,'DM Alt does not snap flying to furniture');
const round={type:'volume',form:'cylinder',x:0,y:0,z:0,extents:[4,4,2],treeHoleRadius:.5};
equal(flightSurfaceAt(round,.1,.1),null,'Outside cylinder');equal(flightSurfaceAt(round,2,2),null,'Cylinder hole');near(flightSurfaceAt(round,2,3),2,'Cylinder surface');
const rotated={type:'volume',x:0,y:0,z:0,extents:[4,1,2],terrainYaw:90};
equal(flightSurfaceAt(rotated,.5,.5),null,'Rotated footprint does not use old box');near(flightSurfaceAt(rotated,2,1.5),2,'Rotated terrain surface');
carry=null;
for(const [h,blocked] of [[1,false],[2.2,false],[4,false],[5,true]]){
 pieces=[{type:'volume',x:3,y:0,z:0,extents:[1,2,h]}];
 equal(movementSegment([1,1,4],[6,1,4],token).blocked,blocked,'Solid terrain at '+h);
}
pieces=[{type:'volume',x:3,y:0,z:4.5,extents:[1,2,.25],openingCut:true}];
equal(movementSegment([1,1,4],[6,1,4],token).blocked,true,'Thin overhead masonry blocks');
pieces=[{type:'volume',x:3,y:0,z:5,extents:[1,2,.25]}];
equal(movementSegment([1,1,4],[6,1,4],token).blocked,false,'Touching overhead terrain is not penetration');
pieces=[bridge];
equal(movementSegment([3,1,4],[9,1,4],token).blocked,false,'Flight above bridge');
equal(movementSegment([3,1,2.1],[9,1,2.1],token).blocked,true,'Flight through bridge deck');
pieces=[];const leader={...token,flying:false,z:1},member={...token,x:2,z:4};carry={piece:leader,members:[leader,member]};ghost={...leader,x:5,z:2};
equal(carriedPosition(member).z,4,'Mixed group flying member preserves z');
equal(carriedPosition(leader).z,2,'Walking leader retains new elevation');
return passed;
`);
console.log('Hover regression assertions passed:',run(assert));
