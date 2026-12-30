/* RQ V2 card mechanics: independent, no cloud calls. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.RQCardMechanics=api;})(globalThis,function(){
'use strict';
const n=(v,d=0)=>Number.isFinite(Number(v))?Number(v):d;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const CONDITIONS=['stunned','flying','invisible','transformed'];
function actor(spec={}){
 const maxHp=Math.max(1,n(spec.maxHp,100));
 return {id:spec.id||'',base:{maxHp,damage:n(spec.damage),defense:n(spec.defense),powers:[...(spec.powers||[])]},hp:clamp(n(spec.hp,maxHp),0,maxHp),temporaryHp:0,forms:spec.forms||{},form:null,conditions:{}};
}
function stats(a){
 const b=a.base,f=a.form&&a.forms[a.form.id];if(!f)return {...b,powers:[...b.powers]};
 const m=f.modifiers||{};
 const powers=f.replacePowers?[...(f.powers||[])]:[...b.powers,...(f.powers||[])];
 return {maxHp:Math.max(1,Math.round(b.maxHp*n(m.maxHpMultiplier,1)+n(m.maxHpFlat))),damage:b.damage*n(m.damageMultiplier,1)+n(m.damageFlat),defense:b.defense*n(m.defenseMultiplier,1)+n(m.defenseFlat),powers:powers.filter(p=>!(f.disablePowers||[]).includes(p))};
}
function revert(a){
 if(!a.form)return false;
 const previous=stats(a),policy=a.form.exitHpPolicy,oldHp=a.hp;
 a.form=null;delete a.conditions.transformed;
 const normal=stats(a);
 a.hp=clamp(policy==='preserve-ratio'?Math.round(oldHp/previous.maxHp*normal.maxHp):oldHp,0,normal.maxHp);
 a.temporaryHp=0;return true;
}
function transform(a,id,options={}){
 const f=a.forms[id];if(!f)throw Error('Unknown transformation');
 if(a.form)revert(a);
 const before=stats(a),oldHp=a.hp;
 const duration=Math.max(0,Math.floor(n(options.duration,f.duration||0)));
 a.form={id,remaining:duration,exitHpPolicy:f.exitHpPolicy||'preserve-absolute'};
 const after=stats(a),policy=f.enterHpPolicy||'preserve-ratio';
 a.hp=clamp(policy==='heal-to-full'?after.maxHp:policy==='preserve-ratio'?Math.round(oldHp/before.maxHp*after.maxHp):oldHp,0,after.maxHp);
 a.temporaryHp=Math.max(0,n(f.temporaryHp));
 a.conditions.transformed={remaining:duration,label:f.label||id};
 return stats(a);
}
function damage(a,amount){
 let remaining=Math.max(0,n(amount));
 const absorbed=Math.min(remaining,a.temporaryHp);a.temporaryHp-=absorbed;remaining-=absorbed;
 const dealt=Math.min(remaining,a.hp);a.hp-=dealt;
 if(a.form&&a.forms[a.form.id].revertOnTemporaryHpExhausted&&absorbed>0&&a.temporaryHp===0)revert(a);
 return {absorbed,dealt,hp:a.hp};
}
function setCondition(a,type,duration,label){
 if(!CONDITIONS.includes(type)||type==='transformed')throw Error('Unknown standalone condition');
 a.conditions[type]={remaining:Math.max(0,Math.floor(n(duration))),label:label||type};
}
function tick(a){
 for(const type of Object.keys(a.conditions)){
  if(type==='transformed')continue;
  const status=a.conditions[type];
  if(status.remaining>0&&--status.remaining===0)delete a.conditions[type];
 }
 if(a.form&&a.form.remaining>0){
  a.form.remaining--;
  if(a.form.remaining===0)revert(a);
  else a.conditions.transformed.remaining=a.form.remaining;
 }
}
function specialTile(type,emoji,owner,strength=0){
 if(!/^[a-z][a-z0-9_-]{0,47}$/.test(type)||typeof emoji!=='string'||!emoji.trim()||emoji.length>16)throw Error('Invalid tile definition');
 return {type,emoji,owner:String(owner),strength:n(strength)};
}
function reactions(rules=[],maxEvents=100,maxFires=50){
 const queue=[],log=[],counts=new Map();let processed=0,fired=0;
 const emit=e=>{if(queue.length>=maxEvents)throw Error('Reaction queue limit');queue.push(e);};
 function drain(context={}){
  while(queue.length){
   if(++processed>maxEvents)throw Error('Reaction event limit');
   const event=queue.shift();
   for(const rule of rules){
    if(rule.trigger!==event.type||rule.predicate&&!rule.predicate(event,context))continue;
    const key=String(rule.id||rules.indexOf(rule)),count=counts.get(key)||0;
    if(count>=n(rule.maxFires,maxFires))continue;
    if(++fired>maxFires)throw Error('Reaction fire limit');
    counts.set(key,count+1);log.push({rule:key,event:event.type});
    if(typeof rule.effect==='function')rule.effect(event,{emit,context});
   }
  }
  return log.slice();
 }
 return {emit,drain,log};
}

/* Pattern coordinates are offsets from the chosen center, independent of board size. */
function pattern(cells){
 if(!Array.isArray(cells)||cells.length>225)throw Error('Pattern must have at most 225 cells');
 const seen=new Set(),out=[];
 for(const p of cells){const x=Number(p.x),y=Number(p.y);
  if(!Number.isInteger(x)||!Number.isInteger(y)||Math.abs(x)>7||Math.abs(y)>7)throw Error('Invalid pattern offset');
  const key=x+','+y;if(!seen.has(key)){seen.add(key);out.push({x,y});}
 }
 return out;
}
const PATTERNS=Object.freeze({
 ring8:pattern(Array.from({length:9},(_,i)=>({x:i%3-1,y:Math.floor(i/3)-1})).filter(p=>p.x||p.y)),
 x:pattern([{x:-2,y:-2},{x:-1,y:-1},{x:0,y:0},{x:1,y:1},{x:2,y:2},{x:-2,y:2},{x:-1,y:1},{x:1,y:-1},{x:2,y:-2}]),
 star:pattern([{x:0,y:0},{x:0,y:-2},{x:0,y:-1},{x:0,y:1},{x:0,y:2},{x:-2,y:0},{x:-1,y:0},{x:1,y:0},{x:2,y:0},{x:-1,y:-1},{x:1,y:-1},{x:-1,y:1},{x:1,y:1}])
});
function patternTargets(width,height,cells,center){
 const w=Math.floor(n(width)),h=Math.floor(n(height)),cx=center.x,cy=center.y;
 if(w<1||h<1||w*h>10000||!Number.isInteger(cx)||!Number.isInteger(cy)||cx<0||cx>=w||cy<0||cy>=h)throw Error('Invalid board/center');
 return pattern(cells).map(p=>({x:cx+p.x,y:cy+p.y})).filter(p=>p.x>=0&&p.x<w&&p.y>=0&&p.y<h);
}
function applyPattern(board,width,height,options){
 if(!Array.isArray(board)||board.length!==width*height)throw Error('Board size mismatch');
 const count=Math.max(1,Math.min(100,Math.floor(n(options.count,1))));
 const rng=options.random||Math.random, centers=[];
 for(let i=0;i<count;i++){
  let c;
  if(options.centerMode==='selected'){c=options.centers?.[i]||options.center;if(!c)throw Error('Selected center required');}
  else {c={x:Math.min(width-1,Math.floor(clamp(rng(),0,0.999999)*width)),y:Math.min(height-1,Math.floor(clamp(rng(),0,0.999999)*height))};}
  centers.push(c);
 }
 const affected=new Set(),resources={};
 for(const center of centers)for(const pos of patternTargets(width,height,options.cells,center)){
  const index=pos.y*width+pos.x;if(affected.has(index))continue;affected.add(index);
  const tile=board[index];if(!tile)continue;
  const result=options.change(tile,{index,...pos,center})||{};
  if(result.changed&&options.gainResources&&result.collectable!==false&&Number.isInteger(tile.color??tile.v)){
   resources[tile.color??tile.v]=(resources[tile.color??tile.v]||0)+Math.max(0,n(result.resourceAmount,1));
  }
 }
 return {indices:[...affected],centers,resources};
}
/* Phase 2B: validated, character-independent board selection. No UI, payment
   or combat mutation here; the combat adapter applies these plans. */
const BOARD_COMPONENTS=Object.freeze({
 destroyTiles:['collectResources','resolveMatches'],transformTiles:['color','resolveMatches'],
 lockTiles:[],unlockTiles:[],fortifyTiles:[],amplifySpecials:['amount'],dampenSpecials:['amount'],
 createSpecials:['special','owner','strength','fortified'],flipSpecials:['owner']
});
const BOARD_COLORS=['red','yellow','blue','purple','green','ivory'];
const BOARD_SPECIALS=['attack','defense','energy'];
function validateBoardComponent(effect){
 const require=(ok,message)=>{if(!ok)throw Error(message);};
 const exact=(value,keys)=>value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===keys.length&&keys.every(k=>Object.prototype.hasOwnProperty.call(value,k));
 const int=(v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max;
 const enumOf=(v,values)=>values.includes(v);
 const bool=v=>typeof v==='boolean';
 if(effect?.component==='lockSelectedTiles'){
  require(exact(effect,['component','count',...('lockStyle' in effect?['lockStyle']:[])])&&int(effect.count,1,8)&&(!('lockStyle' in effect)||enumOf(effect.lockStyle,['default','stone','chains','stasis'])),'Invalid selected lock count or style');return effect;
 }
 if(effect?.component==='seedColor'){
  require(exact(effect,['component','color','count'])&&enumOf(effect.color,BOARD_COLORS)&&int(effect.count,1,16),'Invalid match-safe color seed');
  return effect;
 }
 require(effect&&Object.prototype.hasOwnProperty.call(BOARD_COMPONENTS,effect.component),'Unsupported board component');
 require(exact(effect,['component','pattern','filter',...BOARD_COMPONENTS[effect.component],...(effect.component==='unlockTiles'&&'energyReward' in effect?['energyReward']:[]),...(['dampenSpecials','lockTiles','destroyTiles','flipSpecials'].includes(effect.component)&&'includeLinked' in effect?['includeLinked']:[]),...(['destroyTiles','lockTiles'].includes(effect.component)&&'includeEnemyCountdown' in effect?['includeEnemyCountdown']:[]),...(effect.component==='lockTiles'&&'lockStyle' in effect?['lockStyle']:[]),...(effect.component==='destroyTiles'&&'includeEnemyInvisibility' in effect?['includeEnemyInvisibility']:[]),...(effect.component==='flipSpecials'&&'create' in effect?['create']:[]),...(effect.component==='amplifySpecials'&&'charm' in effect?['charm']:[])]),'Invalid board component fields');
 if('lockStyle' in effect)require(enumOf(effect.lockStyle,['default','stone','chains','stasis']),'Invalid lock style');
 if('energyReward' in effect){const r=effect.energyReward;require(exact(r,['color','perTile'])&&enumOf(r.color,BOARD_COLORS)&&int(r.perTile,1,5),'Invalid unlock energy reward');}
 const p=effect.pattern,f=effect.filter;
 require(exact(p,['center','offsets','centers'])&&enumOf(p.center,['selected','random'])&&int(p.centers,1,8)&&Array.isArray(p.offsets)&&int(p.offsets.length,1,81),'Invalid pattern');
 require(p.offsets.every(o=>exact(o,['x','y'])&&int(o.x,-4,4)&&int(o.y,-4,4))&&new Set(p.offsets.map(o=>o.x+','+o.y)).size===p.offsets.length,'Invalid or duplicate pattern offset');
 require(exact(f,['tileKind','owner','special','includeLocked','includeFortified'])&&enumOf(f.tileKind,['ordinary','special','anyEligible'])&&enumOf(f.owner,['ally','enemy','any'])&&enumOf(f.special,[...BOARD_SPECIALS,'attackOrDefense','any'])&&bool(f.includeLocked)&&bool(f.includeFortified),'Invalid tile filter');
 require(f.tileKind!=='ordinary'||(f.owner==='any'&&f.special==='any'),'Ordinary tiles have no owner or special type');
 if('color' in effect)require(enumOf(effect.color,BOARD_COLORS),'Unsupported color');
 if('special' in effect)require(enumOf(effect.special,BOARD_SPECIALS),'Unsupported special');
 if('owner' in effect)require(enumOf(effect.owner,['ally','enemy']),'Invalid owner');
 for(const k of ['collectResources','resolveMatches','fortified','includeLinked','includeEnemyInvisibility','includeEnemyCountdown'])if(k in effect)require(bool(effect[k]),'Invalid '+k);
 for(const k of ['strength','amount'])if(k in effect)require(int(effect[k],1,100),'Invalid '+k);
 if('create' in effect){const c=effect.create;require(exact(c,['count','strength'])&&int(c.count,1,16)&&int(c.strength,1,100)&&effect.owner==='ally'&&f.owner==='enemy'&&['attack','defense'].includes(f.special),'Invalid optional claim creation');}
 if('charm' in effect)require(exact(effect.charm,['count'])&&int(effect.charm.count,1,16)&&f.owner==='ally'&&['attack','defense'].includes(f.special)&&!f.includeLocked,'Invalid charm option');
 if(effect.component==='createSpecials')require(f.tileKind!=='special'&&f.owner==='any'&&f.special==='any','Creation requires ordinary targets');
 if(['amplifySpecials','dampenSpecials','flipSpecials'].includes(effect.component))require(f.tileKind!=='ordinary','Special effect requires special targets');
 return effect;
}
// Evaluate a projected copy of the entire board; the caller supplies the same
// match detector used in combat (wilds and encounter-specific exclusions).
function seedColorIndices(board,width,height,color,count,eligible,hasMatches){
 if(!Array.isArray(board)||board.length!==width*height||!Number.isInteger(color)||!Number.isInteger(count)||count<1||count>16)throw Error('Invalid color seed board');
 const projected=board.slice(),chosen=[];
 if(hasMatches(projected))return chosen;
 const windows=Array.from({length:board.length},()=>[]);
 for(let r=0;r<height;r++)for(let c=0;c<width;c++)for(const [dx,dy] of [[1,0],[0,1]]){
  if(c+2*dx>=width||r+2*dy>=height)continue;
  const line=[0,1,2].map(n=>(r+n*dy)*width+c+n*dx);
  for(const i of line)windows[i].push(line);
 }
 while(chosen.length<count){
  let best=-1,bestScore=-1;
  for(let i=0;i<board.length;i++){
   const t=projected[i];
   if(!t||t.v===color||!eligible(board[i]))continue;
   projected[i]={...t,v:color};
   // Two target-colored/wild tiles in a three-cell window are a future
   // opportunity, not a guaranteed legal swap. Prefer them to isolated seeds.
   if(!hasMatches(projected)){
    const score=windows[i].filter(line=>line.every(k=>projected[k])&&line.filter(k=>projected[k].v===color||projected[k].special==='wild').length===2).length;
    if(score>bestScore){best=i;bestScore=score;}
   }
   projected[i]=t;
  }
  if(best<0)break;
  projected[best]={...projected[best],v:color};chosen.push(best);
 }
 return chosen;
}
function boardComponentIndices(width,height,effect,{centers=[],random=Math.random}={}){
 validateBoardComponent(effect);
 const p=effect.pattern;
 if(p.center==='selected'&&(!Array.isArray(centers)||centers.length!==p.centers))throw Error('Exactly '+p.centers+' selected centers required');
 if(p.center==='random'&&centers.length)throw Error('Random pattern cannot accept selected centers');
 if(p.center==='random')centers=Array.from({length:p.centers},()=>({x:Math.floor(clamp(random(),0,0.999999)*width),y:Math.floor(clamp(random(),0,0.999999)*height)}));
 return [...new Set(centers.flatMap(c=>patternTargets(width,height,p.offsets,c).map(pos=>pos.y*width+pos.x)))];
}
function boardComponentFilter(effect,tile,team='player'){
 if(!tile||!['player','enemy'].includes(team))return false;
 const f=effect.filter,other=team==='player'?'enemy':'player';
 if(tile.locked&&!f.includeLocked||tile.effectFortified&&!f.includeFortified)return false;
 if(f.tileKind==='ordinary'&&tile.special||f.tileKind==='special'&&!tile.special)return false;
 if(f.owner!=='any'&&tile.specialOwner!==(f.owner==='ally'?team:other))return false;
 return f.special==='any'||tile.special===f.special||(f.special==='attackOrDefense'&&['attack','defense'].includes(tile.special));
}
/* Phase 2C: direct impact definitions. Values are explicit per mastery,
   not automatically scaled by this low-level component layer. */
function validateImpactComponent(e){
 const require=(ok,message)=>{if(!ok)throw Error(message);};
 const exact=(keys)=>e&&typeof e==='object'&&!Array.isArray(e)&&Object.keys(e).length===keys.length&&keys.every(k=>Object.prototype.hasOwnProperty.call(e,k));
 const int=(v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max;
 const amount=v=>int(v,1,1000);
 switch(e?.component){
  case 'damage':
   require(exact(['component','target','amount','bypassDefense',...(e.target==='rankEnemy'?['rank']:[])])&&['frontEnemy','selectedEnemy','rankEnemy','allEnemies'].includes(e.target)&&amount(e.amount)&&typeof e.bypassDefense==='boolean','Invalid damage component');
   if(e.target==='rankEnemy')require(int(e.rank,1,3),'Invalid enemy rank');break;
  case 'rearDamage':
   require(exact(['component','amounts','bypassDefense'])&&Array.isArray(e.amounts)&&e.amounts.length===3&&Array.from(e.amounts).every(amount)&&typeof e.bypassDefense==='boolean','Invalid rear damage component');break;
  case 'rankedDamage':
   require(exact(['component','amounts','bypassDefense'])&&Array.isArray(e.amounts)&&int(e.amounts.length,1,3)&&Array.from(e.amounts).every(amount)&&typeof e.bypassDefense==='boolean','Invalid ranked damage component');break;
  case 'heal':
   require(exact(['component','target','amount',...(e.target==='mostWoundedAllies'?['count']:[]),...(Object.prototype.hasOwnProperty.call(e,'retribution')?['retribution']:[])])&&['self','selectedAlly','mostWoundedAlly','mostWoundedAllies','allLivingAllies'].includes(e.target)&&amount(e.amount),'Invalid heal component');
   if(e.target==='mostWoundedAllies')require(int(e.count,1,3),'Invalid wounded ally count');
   if(Object.prototype.hasOwnProperty.call(e,'retribution')){const r=e.retribution;require(r&&typeof r==='object'&&!Array.isArray(r)&&Object.keys(r).length===3&&r.target==='selectedEnemy'&&int(r.percent,1,100)&&typeof r.bypassDefense==='boolean','Invalid healing retribution');}break;
  case 'revive':
   require(exact(['component','target','amount'])&&['selectedAlly','firstFallenAlly'].includes(e.target)&&amount(e.amount),'Invalid revive component');break;
  default:throw Error('Unsupported impact component');
 }
 return e;
}
function impactTargets(e,{allies=[],enemies=[],enemyLineup=[],actorIndex,selectedAlly,selectedEnemy}={}){
 validateImpactComponent(e);
 const living=a=>!!a&&a.hp>0, present=a=>living(a)&&!a.away;
 if(!present(allies[actorIndex]))return [];
 const lineup=[...new Set(enemyLineup)].filter(id=>Number.isInteger(id)&&present(enemies[id]));
 const validAlly=id=>Number.isInteger(id)&&living(allies[id])&&allies[id].hp<allies[id].max;
 const wounded=()=>allies.map((_,id)=>id).filter(validAlly).sort((a,b)=>allies[a].hp/allies[a].max-allies[b].hp/allies[b].max||a-b);
 const fallen=id=>Number.isInteger(id)&&!!allies[id]&&allies[id].hp<=0;
 let ids=[];
 if(e.component==='rearDamage'){const rank=Math.min(lineup.length,3);return rank?[{id:lineup[lineup.length-1],amount:e.amounts[rank-1]}]:[];}
 if(e.component==='rankedDamage')return lineup.slice(0,e.amounts.length).map((id,i)=>({id,amount:e.amounts[i]}));
 if(e.component==='damage'){
  if(e.target==='frontEnemy')ids=lineup.slice(0,1);
  else if(e.target==='rankEnemy')ids=lineup.slice(e.rank-1,e.rank);
  else if(e.target==='allEnemies')ids=lineup;
  else if(lineup.includes(selectedEnemy))ids=[selectedEnemy];
 }else if(e.component==='heal'){
  if(e.target==='self')ids=validAlly(actorIndex)?[actorIndex]:[];
  else if(e.target==='selectedAlly')ids=validAlly(selectedAlly)?[selectedAlly]:[];
  else if(e.target==='mostWoundedAlly')ids=wounded().slice(0,1);
  else if(e.target==='mostWoundedAllies')ids=wounded().slice(0,e.count);
  else ids=allies.map((_,id)=>id).filter(validAlly);
 }else if(e.target==='selectedAlly')ids=fallen(selectedAlly)?[selectedAlly]:[];
 else ids=allies.map((_,id)=>id).filter(fallen).slice(0,1);
 return ids.map(id=>({id,amount:e.amount}));
}
/* Legacy healing curve: preserve existing fixed amount and capped fortification
   bonus, while permitting independent mastery values in the power data. */
function masteryHealing(profile,level,fortifications=0){
 if(!Number.isInteger(level)||level<1||level>4)throw Error('Invalid mastery level');
 const base=profile.amounts[level-1],bonus=profile.fortificationBonus;
 return base+(bonus?Math.min(bonus.cap,Math.max(0,fortifications))*bonus.perTile[level-1]:0);
}
/* Resource colors are numeric keys; ties break by ascending color ID. */
function rankResourceColor(resources,mode='best',eligible=null){
 const ids=(eligible||Object.keys(resources).map(Number)).map(Number).filter(Number.isInteger).sort((a,b)=>a-b);
 if(!ids.length)return null;
 if(mode!=='best'&&mode!=='worst')throw Error('Invalid ranking');
 return ids.reduce((best,id)=>best===null||(mode==='best'?n(resources[id])>n(resources[best]):n(resources[id])<n(resources[best]))?id:best,null);
}
function changeResource(resources,color,delta,{maximum=Infinity}={}){
 const before=Math.max(0,n(resources[color]));
 const after=clamp(before+n(delta),0,maximum);
 resources[color]=after;return {before,after,delta:after-before};
}
function chooseTeamColor(teams,side,mode='best',eligible=null){
 if(side!=='ally'&&side!=='enemy')throw Error('Invalid team');
 if(!teams[side])throw Error('Missing team resources');
 return rankResourceColor(teams[side],mode,eligible);
}
/* Phase 2D — resource definitions and deterministic planning. The gray
   support pool is excluded from new definitions, not from legacy ranking. */
const ENERGY_COLOR_IDS=Object.freeze({red:0,yellow:1,blue:2,purple:3,green:4,ivory:6});
function rankResourcePools(resources,eligible,selection='fullest',{positiveOnly=false}={}){
 const ids=[...new Set(eligible)].filter(id=>Number.isInteger(id)&&id>=0&&id<resources.length&&Number.isFinite(resources[id])&&resources[id]>=0&&(!positiveOnly||resources[id]>0));
 if(selection==='specified')return ids;
 if(!['fullest','emptiest'].includes(selection))throw Error('Invalid resource selection');
 return ids.sort((a,b)=>(selection==='fullest'?resources[b]-resources[a]:resources[a]-resources[b])||a-b);
}
function unlockTheftAmount(profile,level,count){
 if(!Number.isInteger(level)||level<1||level>4||!Number.isInteger(count)||count<0)throw Error('Invalid unlock event');
 return count*profile.perLock[level-1]+Math.max(0,count-1)*profile.extraPerAdditionalLock[level-1];
}
function validateResourceComponent(e){
 const require=(ok,message)=>{if(!ok)throw Error(message);};
 const exact=(obj,keys)=>obj&&typeof obj==='object'&&!Array.isArray(obj)&&Object.keys(obj).length===keys.length&&keys.every(k=>Object.prototype.hasOwnProperty.call(obj,k));
 const int=(v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max;
 const color=v=>typeof v==='string'&&Object.prototype.hasOwnProperty.call(ENERGY_COLOR_IDS,v);
 const common=['component','selection','colors','poolCount'];
 function reward(r){
  if(r?.kind==='createSpecials'){require(e.component==='resourceImpact'&&exact(r,['kind','special','pointsPerTile','maxTiles','strength'])&&BOARD_SPECIALS.includes(r.special)&&int(r.pointsPerTile,1,30)&&int(r.maxTiles,1,8)&&int(r.strength,1,100),'Invalid resource creation reward');return;}
  require(exact(r,['kind','target','perPoint','cap',...(r?.kind==='damage'?['bypassDefense']:[]),...(e.component==='resourceDrain'&&r?.kind==='heal'&&'baseAmount' in r?['baseAmount']:[])])&&['damage','heal'].includes(r.kind)&&int(r.perPoint,1,30)&&int(r.cap,1,1000)&&(!('baseAmount' in r)||int(r.baseAmount,1,r.cap)),'Invalid resource impact');
  if(r.kind==='damage')require(['frontEnemy','selectedEnemy','allEnemies'].includes(r.target)&&typeof r.bypassDefense==='boolean','Invalid resource damage target');
  else require(['self','selectedAlly','mostWoundedAlly','allLivingAllies'].includes(r.target),'Invalid resource heal target');
 }
 switch(e?.component){
  case 'convertEnergy':
   require(exact(e,['component','fromColor','toColor','spend','gain'])&&color(e.fromColor)&&color(e.toColor)&&e.fromColor!==e.toColor&&int(e.spend,1,30)&&int(e.gain,1,30),'Invalid energy conversion');
   return e;
  case 'transferEnergy':
   require(exact(e,[...common,'percent'])&&int(e.percent,1,100)||exact(e,[...common,'perPool'])&&int(e.perPool,1,30),'Invalid theft amount');break;
  case 'generateEnergy':
   require(exact(e,[...common,'perPool'])&&int(e.perPool,1,30),'Invalid energy per pool');break;
  case 'resourceDrain':
   require(exact(e,[...common,'mode','amount','cap',...(Object.prototype.hasOwnProperty.call(e,'reward')?['reward']:[]),...('minPerPool' in e?['minPerPool']:[]),...('roundUp' in e?['roundUp']:[])])&&['fixed','percent'].includes(e.mode)&&(!('roundUp' in e)||e.mode==='percent'&&e.roundUp===true)&&(!('minPerPool' in e)||e.mode==='percent'&&int(e.minPerPool,1,30))&&int(e.amount,1,e.mode==='percent'?100:30)&&int(e.cap,1,180),'Invalid resource drain');
   if(Object.prototype.hasOwnProperty.call(e,'reward'))reward(e.reward);break;
  case 'resourceImpact':
   require(exact(e,[...common,'poolOwner','reward'])&&['ally','enemy'].includes(e.poolOwner),'Invalid resource owner');
   reward(e.reward);break;
  default:throw Error('Unsupported resource component');
 }
 require(['fullest','emptiest','specified'].includes(e.selection)&&Array.isArray(e.colors)&&e.colors.length>=1&&e.colors.length<=6&&Array.from(e.colors).every(color)&&new Set(e.colors).size===e.colors.length&&int(e.poolCount,1,e.colors.length),'Invalid resource pool selection');
 return e;
}
function planResourceComponent(e,ally,enemy){
 validateResourceComponent(e);
 const validPool=pool=>Array.isArray(pool)&&Object.values(ENERGY_COLOR_IDS).every(i=>Number.isFinite(pool[i])&&pool[i]>=0);
 if(!validPool(ally)||!validPool(enemy))throw Error('Invalid live energy pools');
 if(e.component==='convertEnergy'){
  const from=ENERGY_COLOR_IDS[e.fromColor],to=ENERGY_COLOR_IDS[e.toColor];
  return ally[from]>=e.spend?{debits:[{team:'ally',color:from,amount:e.spend}],credits:[{color:to,amount:e.gain}],points:0}:{debits:[],credits:[],points:0};
 }
 const source=e.component==='generateEnergy'||e.component==='resourceImpact'&&e.poolOwner==='ally'?ally:enemy;
 const positiveOnly=e.component!=='generateEnergy';
 let ids=rankResourcePools(source,e.colors.map(c=>ENERGY_COLOR_IDS[c]),e.selection,{positiveOnly});
 const roundPercent=e.roundUp?Math.ceil:Math.floor;
 if(e.component==='resourceDrain'&&e.mode==='percent'||e.component==='transferEnergy'&&e.percent!==undefined)ids=ids.filter(i=>Math.max(e.minPerPool??0,roundPercent(source[i]*(e.percent??e.amount)/100))>0);
 ids=ids.slice(0,e.poolCount);
 const plan={debits:[],credits:[],points:0};
 let remaining=e.component==='resourceDrain'?e.cap:Infinity;
 for(const color of ids){
  if(e.component==='generateEnergy'){plan.credits.push({color,amount:e.perPool});continue;}
  if(e.component==='resourceImpact'){plan.points+=source[color];continue;}
  const asked=e.component==='transferEnergy'?(e.percent===undefined?e.perPool:Math.floor(source[color]*e.percent/100)):e.mode==='percent'?Math.max(e.minPerPool??0,roundPercent(source[color]*e.amount/100)):e.amount;
  const amount=Math.min(source[color],asked,remaining);
  if(amount<=0)continue;
  plan.debits.push({team:'enemy',color,amount});plan.points+=amount;remaining-=amount;
  if(e.component==='transferEnergy')plan.credits.push({color,amount});
 }
 return plan;
}
function resourceReward(reward,points){
 if(reward.kind==='createSpecials'){const count=Math.min(reward.maxTiles,Math.floor(points/reward.pointsPerTile));return count>0?{component:'createSpecials',pattern:{center:'random',offsets:[{x:0,y:0}],centers:count},filter:{tileKind:'ordinary',owner:'any',special:'any',includeLocked:false,includeFortified:false},special:reward.special,owner:'ally',strength:reward.strength,fortified:false}:null;}
 const amount=Math.min(reward.cap,(reward.baseAmount??0)+Math.floor(points*reward.perPoint));
 if(amount<=0)return null;
 return {component:reward.kind,target:reward.target,amount,...(reward.kind==='damage'?{bypassDefense:reward.bypassDefense}:{})};
}
/* Phase 2E1: bounded status and formation definitions. */
function validateStatusComponent(e){
 const require=(ok,message)=>{if(!ok)throw Error(message);};
 const exact=(obj,keys)=>obj&&typeof obj==='object'&&!Array.isArray(obj)&&Object.keys(obj).length===keys.length&&keys.every(k=>Object.prototype.hasOwnProperty.call(obj,k));
 const int=(v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max;
 const color=v=>typeof v==='string'&&Object.prototype.hasOwnProperty.call(ENERGY_COLOR_IDS,v);
 const placement=v=>['selected','random'].includes(v);
 switch(e?.component){
  case 'swapTiles':require(exact(e,['component','maxDistance','geometry',...('hop' in e?['hop']:[]),...('swaps' in e?['swaps']:[])])&&(!('swaps' in e)||e.swaps===2&&!('hop' in e))&&(!('hop' in e)||e.hop===true)&&int(e.maxDistance,e.hop?2:1,7)&&['any','orthogonal'].includes(e.geometry),'Invalid tile swap');break;
  case 'matchStrike':require(exact(e,['component','perMatch','cap'])&&int(e.perMatch,1,100)&&int(e.cap,e.perMatch,300),'Invalid match strike');break;
  case 'flight':require(exact(e,['component','duration'])&&int(e.duration,1,5),'Invalid flight duration');break;
  case 'stun':require(exact(e,['component','target','rounds','maxRank'])&&['frontEnemy','selectedEnemy'].includes(e.target)&&int(e.rounds,1,5)&&int(e.maxRank,1,3),'Invalid stun component');break;
  case 'formationMove':{
   const fallback=Object.prototype.hasOwnProperty.call(e,'fallbackStunRounds');
   require(exact(e,['component','target','rank',...(fallback?['fallbackStunRounds']:[]),...(e.healAmount!==undefined?['healAmount']:[]),...(e.sustainIvory!==undefined?['sustainIvory']:[]),...('ambush' in e?['ambush']:[])])&&(!('ambush' in e)||e.target==='selectedEnemy'&&e.rank===1&&!fallback&&!('healAmount' in e)&&!('sustainIvory' in e)&&exact(e.ambush,['damage','stunRounds','energyColor','energy'])&&int(e.ambush.damage,1,1000)&&int(e.ambush.stunRounds,1,5)&&color(e.ambush.energyColor)&&int(e.ambush.energy,1,10))&& (e.sustainIvory===undefined||(['frontEnemy','selectedEnemy'].includes(e.target)&&int(e.sustainIvory,1,10)))&&['self','selectedAlly','frontEnemy','selectedEnemy'].includes(e.target)&&(int(e.rank,1,3)||e.rank==='chosen'&&e.target==='selectedAlly'&&!fallback)&&(e.healAmount===undefined||e.target==='selectedAlly'&&int(e.healAmount,1,999))&&(!fallback||(['frontEnemy','selectedEnemy'].includes(e.target)&&int(e.fallbackStunRounds,1,5))),'Invalid formation move');break;
  }
  case 'extendCountdown':require(exact(e,['component','ticks','maxRemaining'])&&int(e.ticks,1,4)&&int(e.maxRemaining,1,8),'Invalid countdown extension');break;
  case 'counterspell':require(exact(e,['component','placement','color','fortified'])&&placement(e.placement)&&color(e.color)&&typeof e.fortified==='boolean','Invalid counterspell component');break;
  case 'trap':{
   const hasCount=Object.prototype.hasOwnProperty.call(e,'count');
   require(exact(e,['component','placement','duration','maxActive','effect',...(hasCount?['count']:[])])&&placement(e.placement)&&(e.duration===null||int(e.duration,1,6))&&int(e.maxActive,1,3)&&(!hasCount||int(e.count,1,e.maxActive)),'Invalid trap component');
   const t=e.effect;
   if(t?.kind==='damageAndDrain')require(exact(t,['kind','damage','drain',...('playerMatchDamage' in t?['playerMatchDamage']:[])])&&int(t.damage,1,100)&&int(t.drain,1,30)&&(!('playerMatchDamage' in t)||int(t.playerMatchDamage,1,t.damage-1)),'Invalid compound trap effect');
   else {require(exact(t,['kind','amount',...(t?.kind==='drain'?['color']:[])])&&['damage','drain'].includes(t.kind)&&int(t.amount,1,t.kind==='damage'?100:30),'Invalid trap effect');
   if(t.kind==='drain')require(color(t.color),'Invalid trap color');}break;
  }
  default:throw Error('Unsupported status component');
 }
 return e;
}
function formationTarget(lineup,target,selection,actorIndex){
 if(target==='frontEnemy')return lineup[0];
 const id=target==='self'?actorIndex:selection;
 return Number.isInteger(id)&&lineup.includes(id)?id:undefined;
}
function countdownAddition(remaining,ticks,maxRemaining){
 if(!Number.isInteger(remaining)||remaining<=0)return 0;
 return Math.max(0,Math.min(ticks,maxRemaining-remaining));
}
/* Phase 2E2: portable, tile-anchored persistent definitions. */
function validatePersistentComponent(e){
 const require=(ok,msg)=>{if(!ok)throw Error(msg);};
 const exact=(obj,keys)=>obj&&typeof obj==='object'&&!Array.isArray(obj)&&Object.keys(obj).length===keys.length&&keys.every(k=>Object.prototype.hasOwnProperty.call(obj,k));
 const integer=(v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max;
 const common=['component','placement','duration'];
 const target=v=>['self','selectedAlly'].includes(v);
 const color=v=>typeof v==='string'&&Object.prototype.hasOwnProperty.call(ENERGY_COLOR_IDS,v);
 const reward=r=>exact(r,['kind','target','amount'])&&integer(r.amount,1,100)&&
  (r.kind==='damage'&&['frontEnemy','allEnemies'].includes(r.target)||r.kind==='heal'&&['self','mostWoundedAlly','allLivingAllies'].includes(r.target));
 if(e?.component==='deepTentacles'){require(exact(e,['component','count','maxRows','damagePerTile'])&&integer(e.count,1,8)&&integer(e.maxRows,1,5)&&integer(e.damagePerTile,1,5),'Invalid deep tentacles');return e;}
 require(e&&['selected','random'].includes(e.placement)&&integer(e.duration,1,5),'Invalid persistent placement/duration');
 switch(e.component){
  case 'mitigate':require(exact(e,[...common,'target','amount','hits','singleOnly'])&&target(e.target)&&integer(e.amount,1,100)&&integer(e.hits,1,3)&&typeof e.singleOnly==='boolean','Invalid ward');break;
  case 'intercept':require(exact(e,[...common,'amount'])&&integer(e.amount,0,100),'Invalid interception');break;
  case 'invisibility':require(exact(e,[...common,'target','chance'])&&target(e.target)&&integer(e.chance,1,100),'Invalid invisibility');break;
  case 'evasion':require(exact(e,[...common,'target',...('healAmount' in e?['healAmount']:[])])&&target(e.target)&&(!('healAmount' in e)||integer(e.healAmount,1,100)),'Invalid evasion');break;
  case 'summon':require(exact(e,[...common,'hp','retaliate',...('appearance' in e?['appearance']:[]),...('fortified' in e?['fortified']:[])])&&integer(e.hp,1,300)&&integer(e.retaliate,0,100)&&(!('appearance' in e)||['phantom','construct'].includes(e.appearance))&&(!('fortified' in e)||typeof e.fortified==='boolean'),'Invalid phantom summon');break;
  case 'shareDamage':require(exact(e,[...common,'reduction'])&&integer(e.reduction,0,50),'Invalid damage sharing');break;
  case 'countdown':require(exact(e,[...common,'timing','reward'])&&['expiry','eachTurn'].includes(e.timing)&&reward(e.reward),'Invalid timed effect');break;
  case 'tileNetwork':require(exact(e,[...common,'count','reward'])&&integer(e.count,2,5)&&reward(e.reward),'Invalid network');break;
  case 'transformation':require(exact(e,[...common,'color','damagePercent','scalePercent'])&&color(e.color)&&integer(e.damagePercent,1,100)&&integer(e.scalePercent,50,200),'Invalid transformation');break;
  case 'refillBias':require(exact(e,[...common,'color','chance'])&&color(e.color)&&integer(e.chance,1,50),'Invalid refill bias');break;
  default:throw Error('Unsupported persistent component');
 }
 return e;
}
function persistentRewardAmount(base,live,total){
 return live>0&&total>0?Math.floor(base*live/total):0;
}
/* Hidden traps are overlays, not replacement match colors. */
function makeTrap({id,owner,triggerTeam,trigger='matched',effect,charges=1,emoji='⚠️'}){
 if(!id||!owner||!triggerTeam||typeof effect!=='object'||effect===null)throw Error('Invalid trap');
 return {kind:'trap',id:String(id),owner:String(owner),triggerTeam:String(triggerTeam),trigger,emoji,charges:Math.max(1,Math.floor(n(charges,1))),effect:{...effect}};
}
function visibleTile(tile,viewerTeam){
 if(!tile)return tile;
 const copy={...tile};
 if(copy.hiddenTrap&&copy.hiddenTrap.owner!==viewerTeam)delete copy.hiddenTrap;
 return copy;
}
function triggerTraps(matchedTiles,actingTeam){
 const fired=[];
 for(const tile of matchedTiles){
  const trap=tile?.hiddenTrap;
  if(!trap||(trap.triggerTeam!==actingTeam&&trap.triggerTeam!=='either')||trap.trigger!=='matched'||trap.charges<=0)continue;
  trap.charges--;
  fired.push({trapId:trap.id,owner:trap.owner,targetTeam:actingTeam,effect:{...trap.effect}});
  if(!trap.charges)delete tile.hiddenTrap;
 }
 return fired;
}

return Object.freeze({CONDITIONS,actor,stats,transform,revert,damage,setCondition,tick,specialTile,reactions,pattern,PATTERNS,patternTargets,applyPattern,validateBoardComponent,boardComponentIndices,boardComponentFilter,seedColorIndices,validateImpactComponent,impactTargets,masteryHealing,rankResourceColor,changeResource,chooseTeamColor,rankResourcePools,unlockTheftAmount,validateResourceComponent,planResourceComponent,resourceReward,validateStatusComponent,formationTarget,countdownAddition,validatePersistentComponent,persistentRewardAmount,makeTrap,visibleTile,triggerTraps});
});
