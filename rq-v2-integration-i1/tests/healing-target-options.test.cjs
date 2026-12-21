const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const html=fs.readFileSync(require('node:path').join(__dirname,'../combat49.html'),'utf8');
const start=html.indexOf('function allyTargetChoices('),end=html.indexOf('function malvekChoice(',start);
assert.ok(start>=0&&end>start);
const c=vm.createContext({});vm.runInContext(html.slice(start,end),c);
const party=[{name:'Yarrow',hp:225,max:246},{name:'Hale',hp:237,max:237},{name:'Vesper',hp:255,max:255}];
const eligible=a=>a.hp>0;
test('healing options show current and maximum HP, recommend injured ally regardless of absolute current HP',()=>{
 const {options,best}=c.allyTargetChoices(party,eligible,true);
 assert.equal(options[0].label,'Yarrow · 225 / 246 HP');assert.equal(options[1].label,'Hale · 237 / 237 HP');assert.equal(best,options[0]);assert.equal(best.missing,21);
});
test('recommend greatest missing HP, ignore ineligible allies and use stable roster tie break',()=>{
 const roster=[{name:'Fallen',hp:0,max:300},{name:'Low max',hp:30,max:50},{name:'Tank',hp:200,max:270},{name:'Tie',hp:210,max:280}];
 const {options,best}=c.allyTargetChoices(roster,eligible,true);
 assert.equal(options.length,3);assert.equal(best.value,'2');assert.equal(best.missing,70);
});
test('no recommendation for full health or non-healing choices; choices stay selectable',()=>{
 const full=party.map(a=>({...a,hp:a.max}));
 assert.equal(c.allyTargetChoices(full,eligible,true).best,null);
 const result=c.allyTargetChoices(party,eligible,false);
 assert.equal(result.best,null);assert.equal(result.options.length,3);
});
test('both selected-ally power routes use the shared recommendation and healing prompt',()=>{
 const modular=html.slice(html.indexOf('async function prepareModularCastEffect('),html.indexOf('async function runModularThreeStarPower('));
 const legacy=html.slice(html.indexOf('async function runThreeStarPower('),html.indexOf('async function usePower('));
 assert.match(modular,/allyTargetChoices\(roster,eligible,healing\)/);assert.match(modular,/effect\.component==='heal'\?'Choose an ally to heal\.'/);assert.match(legacy,/allyTargetChoices\(party,/);assert.match(legacy,/bestLabel:'Most damaged'/);
});
