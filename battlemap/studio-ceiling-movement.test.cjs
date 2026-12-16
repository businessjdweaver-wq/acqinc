'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {ceilingHeadroomFt,ceilingFlightFits,ceilingCreatureTooTall,ceilingAltitudeLimitFt,ceilingCombatReminder}=require('./studio-ceiling-movement.js');
const low={ceilingHeightFt:5,constrainMovement:true,combatReminder:true};
test('fixed ceiling reduces headroom on raised floors',()=>{
 assert.equal(ceilingHeadroomFt(low,0.4),3);
 assert.equal(ceilingHeadroomFt(low,2),0);
 assert.equal(ceilingHeadroomFt({ceilingHeightFt:null},1),null);
});
test('flight fits only below the ceiling, unless movement is unconstrained',()=>{
 assert.equal(ceilingFlightFits(low,0.4,0.6),true);
 assert.equal(ceilingFlightFits(low,0.41,0.6),false);
 assert.equal(ceilingFlightFits({...low,constrainMovement:false},3,2),true);
 assert.equal(ceilingFlightFits({ceilingHeightFt:null,constrainMovement:true},3,2),true);
});
test('oversized creatures can be identified without changing their placement',()=>{
 assert.equal(ceilingCreatureTooTall(low,0.4,0.7),true);
 assert.equal(ceilingCreatureTooTall(low,0.4,0.6),false);
 assert.equal(ceilingAltitudeLimitFt(low,0.4,0.4,300),1);
 assert.equal(ceilingAltitudeLimitFt(low,0.4,1,300),0);
});
test('combat reminder depends on the setting and local clearance',()=>{
 assert.equal(ceilingCombatReminder(low,0),true);
 assert.equal(ceilingCombatReminder({...low,combatReminder:false},0),false);
 assert.equal(ceilingCombatReminder({...low,ceilingHeightFt:20},0),false);
 assert.equal(ceilingCombatReminder({...low,ceilingHeightFt:20},2),true);
});
