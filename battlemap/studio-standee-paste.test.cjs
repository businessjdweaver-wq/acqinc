const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { test } = require('node:test');

const source = fs.readFileSync(require.resolve('./studio-interactions.js'), 'utf8');
const start = source.indexOf('function standeeCopyTemplate(');
const end = source.indexOf('let hudToken=', start);
assert.ok(start >= 0 && end > start);

function fixture(token, bases = [], fits = true) {
  const elements = new Map();
  const el = id => {
    if (!elements.has(id)) elements.set(id, {});
    return elements.get(id);
  };
  const look = { name: 'Default', front: '', back: '' };
  el('standeePasteMode').value = 'true';
  el('standeePasteDialog').close = () => {};
  const tokens = [token];
  const context = vm.createContext({
    token,
    tokens,
    pieces: [],
    el,
    structuredClone,
    crypto: { randomUUID: () => 'paste-id' },
    standeeBaseWithSharedOverride: (standee, fallback, index) => structuredClone(bases[index] ?? fallback),
    defaultStandeeLook: () => ({ ...look }),
    candidate: (x, y, template) => ({ ...template, x: x / 10, y: y / 10, z: .5 }),
    valid: () => fits,
    supported: () => true,
    miniatureAssignmentKey: () => null,
    initiativeEntries: new Map(),
    remember() {},
    message() {},
    refresh() {},
  });
  const template = vm.runInContext(source.slice(start, end) + '\nstandeeCopyTemplate(token);', context);
  context.standeeClipboard = { source: token, template };
  context.standeePastePoint = [120, 80];
  return { tokens, template, submit: el('standeePasteForm').onsubmit, hint: el('standeePasteHint'), mode: el('standeePasteMode'), description: el('standeePasteDescription') };
}

test('paste retains shared bases on each look and the placement surface elevation', async () => {
  const sourceToken = {
    type: 'standee',
    roomId: 'source',
    looks: [{ name: 'First' }, { name: 'Second' }],
    activeLook: 1,
  };
  const bases = [{ shape: 'round', size: 1.4 }, { shape: 'square', size: 1.1 }];
  const { submit, tokens } = fixture(sourceToken, bases);

  await submit({ preventDefault() {} });

  const [, copy] = tokens;
  assert.equal(copy.roomId, 'paste-id');
  assert.equal(copy.activeLook, 1);
  assert.equal(copy.x, 12);
  assert.equal(copy.y, 8);
  assert.equal(copy.z, .5);
  assert.deepEqual(copy.looks.map(look => look.base), bases);
  assert.ok(sourceToken.looks.every(look => look.base === undefined));
});

test('clipboard retains a shared base from a legacy standee without looks', async () => {
  const { submit, tokens, template } = fixture({ type: 'standee', roomId: 'source' }, [{ shape: 'square' }]);
  tokens.pop();

  await submit({ preventDefault() {} });

  assert.equal(template.activeLook, 0);
  assert.equal(tokens[0].looks[0].name, 'Default');
  assert.equal(tokens[0].looks[0].base.shape, 'square');
});

test('paste still rejects a position that fails normal placement validation', async () => {
  const { submit, tokens, hint } = fixture({ type: 'standee', roomId: 'source' }, [], false);

  await submit({ preventDefault() {} });

  assert.equal(tokens.length, 1);
  assert.match(hint.textContent, /footprint overlaps/i);
});


test('paste mode descriptions explain each mode and clear stale validation messages', () => {
  const { mode, description, hint } = fixture({ type: 'standee', roomId: 'source' });
  const expectations = {
    individual: /full HP.*own initiative roll.*independent HP/i,
    shared: /full HP.*shares the original’s initiative.*own HP/i,
    split: /current HP.*rounded-down half.*HP separately.*share initiative/i,
    life: /one HP pool.*shared initiative.*Damage and healing/i,
    true: /current HP.*separate entry.*HP is not linked/i,
  };
  for (const [value, expected] of Object.entries(expectations)) {
    mode.value = value;
    hint.textContent = 'Previous validation error';
    mode.onchange();
    assert.match(description.textContent, expected);
    assert.equal(hint.textContent, '');
  }
});
