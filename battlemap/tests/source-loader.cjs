'use strict';

const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');

function readSource(file) {
  return fs.readFileSync(path.join(root, file), 'utf8');
}

function bootstrapParts() {
  // The browser loader uses a literal JSON-compatible array. Fail clearly if
  // the contract changes rather than silently testing a stale list.
  const arrays = [...readSource('studio-bootstrap.js').matchAll(/\bconst parts\s*=\s*(\[[\s\S]*?\]);/g)];
  if (arrays.length !== 1) throw new Error('Expected exactly one bootstrap parts array');
  const parts = JSON.parse(arrays[0][1]);
  if (!Array.isArray(parts) || parts.some(file => typeof file !== 'string' || !file.startsWith('./')))
    throw new Error('Invalid bootstrap source list');
  if (new Set(parts).size !== parts.length) throw new Error('Duplicate bootstrap source');
  return parts;
}

function readEngineSources() {
  // Tests that extract shared geometry need the declarations, not the entire
  // 32-source browser runtime or its top-level initialization side effects.
  const known = new Set(['./studio-engine.js', './studio-movement-geometry.js', './studio-wall-geometry.js']);
  const parts = bootstrapParts().filter(file => known.has(file));
  if (parts.length !== known.size) throw new Error('Missing engine/geometry source in bootstrap');
  return parts.map(readSource).join('\n;\n');
}

module.exports = { readSource, bootstrapParts, readEngineSources };
