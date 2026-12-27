const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'combat49.html'),'utf8');
const css=fs.readFileSync(path.join(__dirname,'paper-kingdom.css'),'utf8');
const release=fs.readFileSync(path.join(__dirname,'release.js'),'utf8');
function extracted(name,next,ctx){
 const body=html.slice(html.indexOf('function '+name+'('),html.indexOf('function '+next+'('));
 return new Function(...Object.keys(ctx),body+';return '+name+';')(...Object.values(ctx));
}
const actor={name:'Merrix',hp:100}, empty=()=>[], none=()=>null;
const w={expires:4,reduction:.4};
const context={round:2,side:'player',druidStuns:new Map(),enemyStunTarget:-1,enemyStunRounds:0,merrixPlantTurns:new Map(),monsterStatusLedger:{active:()=>[{remaining:2}]},druidStunLastTurn:new Set(),merrixPlantLastTurn:new Set(),heroStunned:()=>false,merrixProtection:()=>w,modularPersistentTiles:empty,tiles:[],merrixConfusion:null,enemyMerrixConfusion:null,frontHero:()=>0,modularWardLabel:()=>'',flightTurns:()=>0,modularMatchStrike:new Map(),activeTransformation:none,threeStarStatusTile:none,guard:null,modularPersistentDescription:()=>''};
let conditions=extracted('combatConditions','showCombatCondition',context);
assert.deepEqual(conditions(actor,false,0).map(c=>c.key),['stunned','invisible','resistance']);
assert.match(conditions(actor,false,0)[2].detail,/40%/);
assert.deepEqual(conditions({hp:0},false,0),[]);
conditions=extracted('combatConditions','showCombatCondition',{...context,merrixProtection:none,monsterStatusLedger:{active:empty},flightTurns:()=>2});
assert.deepEqual(conditions(actor,false,0).map(c=>c.key),['flight']);
const tiles=[{mycelialNetwork:0}];
const inspect=extracted('merrixTileInfo','isInspectableSpecial',{round:2,side:'player',party:[actor],enemies:[],mycelialNetworks:new Map([[0,{level:4,strengthMultiplier:1.5}]]),tiles,labels:['Red'],tileDisplayStrength:()=>3});
assert.equal(inspect({v:0}),null);
assert.match(inspect({merrixProtection:{team:'player',kind:'resistance',owner:0,expires:4,reduction:.4}}).detail,/40%/);
assert.match(inspect({merrixProtection:{team:'player',kind:'invisibility',owner:0,expires:4},locked:true}).detail,/paused/);
assert.match(inspect({merrixPlantEcho:true,corvinEcho:2}).detail,/2 enemy turn/);
assert.match(inspect({merrixFlavor:'butterflies',friendlyRat:{damage:3,finish:24}}).detail,/24 raw finishing/);
assert.match(inspect({merrixFlavor:'flumphs',mycelialNetwork:0}).detail,/14 HP/);
assert.match(inspect({merrixFlavor:'grease',special:'attack',specialOwner:'player',effectFortified:true}).detail,/Fortified/);
assert.match(inspect({merrixFlavor:'plant',v:0}).title,/Modron March/);
assert.match(html,/merrixGrease:true/);
assert.match(html,/if\(merrix\)\{title.textContent=merrix.title/);
assert.match(html,/showCombatCondition\(actor,condition\)/);
assert.match(css,/\.rq-condition-float/);
assert.match(release,/I1\.16\.562/);
assert.match(html,/RQRelease\.url\('paper-kingdom\.css'\)/);
let parsed=0;for(const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)){if(!m[1].includes('src=')&&!m[1].includes('module')&&m[2].trim()){new Function(m[2]);parsed++;}}
console.log('Condition and Merrix tile inspection checks passed; parsed '+parsed+' inline scripts.');
