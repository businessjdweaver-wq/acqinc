// Only live effects block placement. Strength, linkage and timers may outlive them.
(function(root){
  'use strict';
  const markers = Object.freeze([
    'special','deepTentacle','monsterCountdownName','threeStarStatus','power','locked','effectFortified','fortifyLayers','fortified','monsterTemporaryLock','torGrip',
    'trap','hiddenTrap','minionCountdown','returnShield','patronDebt','bleedOut','grimmTrail','wovenLife',
    'corvinEcho','vegaConstellation','sporeSlumber','sporeBloom','auraSentinel',
    'merrixProtection','merrixFlavor','merrixPlantEcho','enemyMycelium','enemyButterfly',
    'rat','friendlyRat','lore','loreFortified','hay','supply','smoke','towerBrazier',
    'groveRoot','groveVillager','grovePetrified','sluiceGear','sluiceWaterlock',
    'lumberFire','ashenStationaryFire','ashenMobileFire'
  ]);
  const owners = Object.freeze(['fleetFootOwner','monsterFleetFootOwner','corvinVeilOwner','enemyVeilOwner','mycelialNetwork']);
  function ordinary(tile, colors=7){
    return !!tile && Number.isInteger(tile.v) && tile.v>=0 && tile.v<colors &&
      !markers.some(key=>tile[key]) && !owners.some(key=>Number.isInteger(tile[key]));
  }
  Object.assign(ordinary,{markers,owners});
  if(typeof module==='object' && module.exports) module.exports=ordinary;
  else root.RQOrdinaryTile=ordinary;
})(globalThis);
