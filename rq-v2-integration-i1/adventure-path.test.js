'use strict';
const assert = require('node:assert/strict');
require('./adventure-path.js');
const path = globalThis.RQV2AdventurePath;
const sluice = 'ashes_01:sluice';
const grove = 'ashes_01:grove';

assert.equal(path.reserveFor([], {}), 0);
assert.equal(path.reserveFor([sluice], {}), 12, 'legacy sluice completion receives its fallback');
assert.equal(path.reserveFor([grove], {}), 18, 'legacy grove completion receives its fallback');
assert.equal(path.reserveFor([sluice, grove], {}), 30);
assert.equal(path.reserveFor([sluice], { sluice: { repairedGears: 4 } }), 8);
assert.equal(path.reserveFor([grove], { ashen_grove_rescue: { villagersRescued: 2 } }), 6);
assert.equal(path.reserveFor([sluice, grove], {
  sluice: { repairedGears: 6 },
  grove: { villagersRescued: 5 }
}), 27);
assert.equal(path.reserveFor([sluice], { sluice: { repairedGears: 0 } }), 0, 'a recorded quantitative zero is honored');
assert.equal(path.reserveFor([sluice], { sluice: { repairedGears: 99 } }), 12, 'counts are capped at the encounter maximum');
assert.equal(path.reserveFor([sluice], { sluice: { repairedGears: -1 } }), 12, 'invalid legacy data falls back');
assert.equal(path.puzzleResult('sluice', { sluice: { repairedGears: 3 } }).repairedGears, 3);
assert.equal(path.puzzleResult('grove', { villagersRescued: 4 }).villagersRescued, 4);
assert.equal(path.puzzleResult('captain', { repairedGears: 6 }), null);

const branch = path.status('ashes_01', ['village_01:crisis', 'ashes_01:grove']);
assert.equal(branch.find(node => node.id === 'captain').state, 'available', 'the grove branch admits the Captain without the tower branch');
console.log('adventure-path tests passed');
