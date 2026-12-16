'use strict';
// Scene ceilings are fixed elevations. Coordinates and standee heights use
// five-foot grid units, while the scene setting is stored in feet.
function ceilingHeadroomFt(environment, floorZ=0){
 const ceiling=environment?.ceilingHeightFt;
 return Number.isFinite(ceiling)?Math.max(0,ceiling-5*floorZ):null;
}
function ceilingFlightFits(environment, baseZ, height){
 const ceiling=environment?.ceilingHeightFt;
 return !environment?.constrainMovement||!Number.isFinite(ceiling)||
  (baseZ>=-1e-7&&(baseZ+height)*5<=ceiling+1e-7);
}
function ceilingCreatureTooTall(environment, floorZ, height){
 const clearance=ceilingHeadroomFt(environment,floorZ);
 return clearance!==null&&height*5>clearance+1e-7;
}
function ceilingAltitudeLimitFt(environment, floorZ, height, maximum){
 if(!environment?.constrainMovement||!Number.isFinite(environment.ceilingHeightFt))return maximum;
 return Math.max(0,Math.min(maximum,environment.ceilingHeightFt-5*(floorZ+height)));
}
function ceilingFeetLabel(feet){return Number(feet.toFixed(2))+' ft'}
function ceilingCombatReminder(environment, floorZ=0){
 const headroom=ceilingHeadroomFt(environment,floorZ);
 return !!environment?.combatReminder&&headroom!==null&&headroom<=10;
}
// The scene badge contains only the published scene height. Creature-specific
// warnings are visible to the DM and never expose other standees to players.
function updateSceneCeilingIndicator(){
 const environment=sceneVerticalEnvironment(),player=roomProfile?.gm===false;
 const map=el('map');
 if(!map?.parentElement)return;
 let badge=el('sceneCeilingIndicator');
 if(!badge){
  badge=document.createElement('div');badge.id='sceneCeilingIndicator';
  badge.setAttribute('role','status');
  badge.style.cssText='position:absolute;top:10px;left:50%;transform:translateX(-50%);z-index:12;pointer-events:none;background:#302a23;color:#fff1d8;border:1px solid #887158;border-radius:6px;padding:4px 9px;font:600 12px system-ui;white-space:nowrap';
  map.parentElement.append(badge);
 }
 const ceiling=environment.ceilingHeightFt;
 badge.hidden=ceiling===null||player&&!environment.showCeilingToPlayers;
 if(badge.hidden)return;
 let label='Ceiling · '+ceilingFeetLabel(ceiling);
 const token=!player&&(carry?.piece?.type==='standee'?carry.piece:selected?.type==='standee'?selected:null);
 if(token){
  const floor=token.flying?standeeLocalFloor(token):token.z;
  if(ceilingCreatureTooTall(environment,floor,standeeVisibilityHeight(token,standeeScale(token))))
   label+=' · Creature exceeds headroom';
 }
 if(badge.textContent!==label)badge.textContent=label;
}
if(typeof module!=='undefined'&&module.exports)
 module.exports={ceilingHeadroomFt,ceilingFlightFits,ceilingCreatureTooTall,ceilingAltitudeLimitFt,ceilingCombatReminder};
