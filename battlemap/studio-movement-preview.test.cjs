const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync(`${__dirname}/studio-movement-preview.js`, 'utf8');
const context = vm.createContext({
  localStorage: { getItem: () => null },
  document: {}, window: {}, location: { href: 'https://example.test/battlemap/' },
  requestAnimationFrame: () => 1,
  setTimeout: () => 1,
  clearTimeout: () => {},
  console
});
vm.runInContext(source, context);

const snapshot = vm.runInContext(`(() => {
 const senders=['player-a','player-b','player-c','player-d'];
 senders.forEach((sender,index)=>receiveMovementPreview({type:'start',sender,
  connection:'connection-'+index,gesture:'gesture-'+index,seq:1,
  standeeId:'standee-'+index,points:[[index,0,0],[index+1,1,2]],distance:15+index}));
 const colors=[...movementPreviewColors(movementPreviewState.remote.values()).values()];
 receiveMovementPreview({type:'end',sender:'player-a',connection:'connection-0',
  gesture:'gesture-0',seq:2,standeeId:'standee-0',points:[],distance:0});
 const afterEnd=movementPreviewState.remote.size;
 receiveMovementPreview({type:'update',sender:'player-a',connection:'connection-0',
  gesture:'gesture-0',seq:3,standeeId:'standee-0',points:[[3,3,3]],distance:20});
 return {beforeEnd:4,afterEnd,afterStale:movementPreviewState.remote.size,
  uniqueColors:new Set(colors).size};
})()`, context);

assert.deepEqual(JSON.parse(JSON.stringify(snapshot)), {
  beforeEnd: 4,
  afterEnd: 3,
  afterStale: 3,
  uniqueColors: 4
});
console.log('studio movement preview lifecycle: ok');
