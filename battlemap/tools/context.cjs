#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const repo = path.dirname(root);
const fnTypes = new Set(['FunctionDeclaration', 'FunctionExpression', 'ArrowFunctionExpression']);
const identifier = /^[A-Za-z_$][\w$]*$/;
const guides = {
  camera: 'camera', movement: 'movement', terrain: 'terrain', lighting: 'lighting',
  standees: 'standees', combat: 'combat', targeting: 'combat', sync: 'sync',
  scenes: 'scenes', dungeon: 'dungeon', resources: 'resources-journal',
  'resources-journal': 'resources-journal', scatter: 'scatter', composer: 'composer', rendering: 'lighting',
};

function loadParser() {
  // Prefer a public Acorn installation if the environment already supplies it.
  // Node 24 bundles Acorn; this fallback avoids a network/package-install step.
  try { return require('acorn'); } catch {}
  try { return require('internal/deps/acorn/acorn/dist/acorn'); } catch {}
  return null;
}

function parseSource(parser, text, file) {
  try { return parser.parse(text, { ecmaVersion: 'latest', locations: true, sourceType: 'script' }); }
  catch (scriptError) {
    try { return parser.parse(text, { ecmaVersion: 'latest', locations: true, sourceType: 'module' }); }
    catch { throw new Error(file + ': could not parse JavaScript: ' + scriptError.message); }
  }
}

function walk(node, visit, parent = null, owner = null) {
  if (!node || typeof node.type !== 'string') return;
  const childOwner = visit(node, parent, owner) ?? owner;
  for (const [key, value] of Object.entries(node)) {
    if (key === 'loc') continue;
    if (Array.isArray(value)) for (const item of value) walk(item, visit, node, childOwner);
    else if (value && typeof value === 'object') walk(value, visit, node, childOwner);
  }
}

function staticName(node, computed = false) {
  if (!node) return null;
  if (node.type === 'Identifier' && !computed) return node.name;
  if (node.type === 'Literal' && typeof node.value === 'string') return node.value;
  if (node.type === 'MemberExpression') return staticName(node.property, node.computed);
  return null;
}

function binding(node, parent) {
  if (node.type === 'FunctionDeclaration') return { name: node.id?.name, range: node, kind: 'function' };
  if (parent?.type === 'VariableDeclarator' && parent.init === node && parent.id.type === 'Identifier')
    return { name: parent.id.name, range: parent, kind: 'variable function' };
  if (parent?.type === 'AssignmentExpression' && parent.right === node)
    return { name: staticName(parent.left), range: parent, kind: 'assignment' };
  if (['Property', 'MethodDefinition'].includes(parent?.type) && parent.value === node)
    return { name: staticName(parent.key, parent.computed), range: parent, kind: 'member' };
  if (node.id) return { name: node.id.name, range: node, kind: 'named expression' };
  return null;
}

function indexSource(parser, text, file) {
  const tree = parseSource(parser, text, file);
  const definitions = [], calls = [], references = [];
  walk(tree, (node, parent, owner) => {
    if (fnTypes.has(node.type)) {
      const found = binding(node, parent);
      if (found?.name) {
        const range = found.range;
        const def = { name: found.name, kind: found.kind, file, start: range.start, end: range.end,
          line: range.loc.start.line, lastLine: range.loc.end.line, column: range.loc.start.column + 1,
          enclosing: owner?.name || null };
        definitions.push(def);
        return def;
      }
    }
    if (node.type === 'CallExpression' || node.type === 'NewExpression') {
      const name = staticName(node.callee);
      if (name) calls.push({ name, file, offset: node.start, line: node.loc.start.line,
        column: node.loc.start.column + 1, owner: owner?.name ?? '<top-level>', ownerLine: owner?.line ?? null,
        member: node.callee.type === 'MemberExpression' });
    }
    if (node.type === 'Identifier') references.push({ name: node.name, file, line: node.loc.start.line,
      column: node.loc.start.column + 1, owner: owner?.name ?? '<top-level>' });
    return owner;
  });
  return { file, text, definitions, calls, references };
}

function sourcePaths(parser, directory) {
  // Read the ordered loader list directly, not a hand-maintained duplicate.
  const bootstrap = 'studio-bootstrap.js';
  const tree = parseSource(parser, fs.readFileSync(path.join(directory, bootstrap), 'utf8'), bootstrap);
  const arrays = [];
  walk(tree, node => {
    if (node.type === 'VariableDeclarator' && node.id.name === 'parts' && node.init?.type === 'ArrayExpression')
      arrays.push(node.init.elements);
  });
  if (arrays.length !== 1 || arrays[0].some(x => x?.type !== 'Literal' || typeof x.value !== 'string'))
    throw new Error('Bootstrap parts is no longer one literal array; review the context source discovery contract');
  const ordered = arrays[0].map(node => node.value.replace(/^\.\//, ''));
  if (new Set(ordered).size !== ordered.length) throw new Error('Duplicate bootstrap source path');
  for (const file of ordered) {
    if (!/^[\w./-]+\.(?:js|mjs)$/.test(file) || path.isAbsolute(file) || file.split('/').includes('..'))
      throw new Error('Unsupported bootstrap source path: ' + file);
    if (!fs.existsSync(path.join(directory, file))) throw new Error('Missing bootstrap source: ' + file);
  }
  const extras = fs.readdirSync(directory, { withFileTypes: true })
    .filter(e => e.isFile() && /\.(?:js|mjs)$/.test(e.name) && !/\.test\.|old\.js$/i.test(e.name))
    .map(e => e.name).filter(file => !ordered.includes(file)).sort();
  return { ordered, extras, files: [...ordered, ...extras] };
}

function buildIndex(parser, directory = root) {
  const paths = sourcePaths(parser, directory);
  const sources = new Map(), definitions = [], calls = [], references = [], byName = new Map();
  for (const file of paths.files) {
    const result = indexSource(parser, fs.readFileSync(path.join(directory, file), 'utf8'), file);
    sources.set(file, result.text);
    definitions.push(...result.definitions);
    calls.push(...result.calls);
    references.push(...result.references);
    for (const definition of result.definitions) {
      if (!byName.has(definition.name)) byName.set(definition.name, []);
      byName.get(definition.name).push(definition);
    }
  }
  return { ...paths, sources, definitions, calls, references, byName };
}

function location(item) {
  return 'battlemap/' + item.file + ':' + item.line + ':' + item.column;
}
function definitionLabel(item) {
  return location(item) + '-' + item.lastLine + ' [' + item.kind + (item.enclosing ? ', inside ' + item.enclosing : '') + ']';
}
function limited(lines, count, label) {
  return [...lines.slice(0, count), ...(lines.length > count ? ['… ' + (lines.length - count) + ' more ' + label] : [])];
}

function excerpt(index, def, maxLines) {
  const text = index.sources.get(def.file).slice(def.start, def.end);
  const lines = text.split(/\r?\n/);
  const displayed = lines.slice(0, maxLines).map((line, i) =>
    String(def.line + i).padStart(5) + ' | ' + (line.length > 320 ? line.slice(0, 320) + ' … [line clipped]' : line));
  if (lines.length > maxLines) displayed.push('… ' + (lines.length - maxLines) + ' more lines; read the range at ' + location(def));
  return displayed;
}

function testMentions(name, limit) {
  // Text mentions are not coverage claims. Existing source-extraction tests
  // may need updating when a definition moves even if behavior is unchanged.
  const { inventory } = require('./check.cjs');
  const regex = new RegExp('(?<![\\w$])' + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![\\w$])');
  const matches = [];
  for (const file of inventory()) {
    const lines = fs.readFileSync(path.join(repo, file), 'utf8').split(/\r?\n/);
    const found = lines.findIndex(line => regex.test(line));
    if (found >= 0) matches.push(file + ':' + (found + 1));
  }
  return limited(matches, limit, 'test-file mentions');
}

function matchingDefinitions(index, options) {
  return (index.byName.get(options.query) || []).filter(def => (!options.file || def.file === options.file) &&
    (!options.line || options.line >= def.line && options.line <= def.lastLine));
}

function symbolReport(index, options) {
  const defs = matchingDefinitions(index, options);
  if (!defs.length) {
    const close = [...index.byName.keys()].filter(n => n.toLowerCase().includes(options.query.toLowerCase())).sort();
    throw new Error('No matching definition for ' + options.query + (close.length ? '; try --find ' + options.query + ': ' + close.slice(0, 8).join(', ') : ''));
  }
  let out = ['Symbol: ' + options.query + ' (' + defs.length + ' definition candidate' + (defs.length === 1 ? '' : 's') + ')',
    ...limited(defs.map(definitionLabel), options.limit, 'definitions')];
  if (defs.length !== 1) {
    out.push('Ambiguous name: use --file <path> and optionally --line <number>. No body inferred.');
    return out;
  }
  const def = defs[0];
  const callers = index.calls.filter(call => call.name === def.name &&
    !(call.file === def.file && call.offset >= def.start && call.offset < def.end))
    .sort((a, b) => Number(a.member) - Number(b.member));
  out.push('\nPossible incoming call sites (' + callers.length + '; name matches, not resolved bindings):',
    ...limited(callers.map(c => location(c) + ' in ' + c.owner + (c.member ? ' [member]' : '')), options.limit, 'call sites'));
  const inner = index.calls.filter(call => call.file === def.file && call.offset >= def.start && call.offset < def.end);
  // A receiver's method name is not a binding. Do not equate Map.get() or
  // Array.push() with an unrelated app function just because names match.
  const direct = inner.filter(call => !call.member && call.name !== def.name && index.byName.has(call.name));
  const unique = new Map();
  for (const call of direct) {
    const key = call.name;
    if (!unique.has(key)) unique.set(key, call);
  }
  const dependencies = [...unique.values()];
  out.push('\nPossible outgoing direct-name calls (' + dependencies.length + '; includes nested callbacks):',
    ...limited(dependencies.map(c => {
      const targets = [...index.byName.get(c.name)].sort((a, b) => {
        const rank = d => d.file === def.file && d.start >= def.start && d.end <= def.end ? 0 :
          d.file === def.file ? 1 : 2;
        return rank(a) - rank(b);
      });
      return c.name + ' at line ' + c.line + ' → ' + definitionLabel(targets[0]) +
        (targets.length > 1 ? ' (+' + (targets.length - 1) + ' candidates)' : '');
    }), options.limit, 'indexed calls'));
  const memberNames = [...new Set(inner.filter(call => call.member).map(call => call.name))];
  if (memberNames.length) out.push('Unresolved member-call names (' + memberNames.length +
    ', may include built-ins): ' + memberNames.slice(0, options.limit).join(', ') +
    (memberNames.length > options.limit ? ' …' : ''));
  if (options.references) {
    const refs = index.references.filter(ref => ref.name === def.name);
    out.push('\nIdentifier occurrences (including declarations/property names):',
      ...limited(refs.map(ref => location(ref) + ' in ' + ref.owner), options.limit, 'occurrences'));
  }
  const tests = testMentions(def.name, options.limit);
  out.push('\nTest mentions (text matches, not guaranteed coverage):', ...(tests.length ? tests : ['none found']));
  if (!options.noBody) out.push('\nDefinition excerpt:', ...excerpt(index, def, options.maxLines));
  return out;
}

function guideRows(markdown) {
  return markdown.split('\n').flatMap(line => {
    const match = line.match(/^\|\s*([\w/-]+\.m?js)\s*\|\s*(.*?)\s*\|/);
    if (!match) return [];
    return [{ file: match[1], symbols: [...match[2].matchAll(/`([\w$]+)`/g)].map(m => m[1]) }];
  });
}

function systemReport(index, options) {
  const guide = guides[options.query];
  if (!guide) throw new Error('Unknown subsystem: ' + options.query + '; see --help');
  const relative = 'docs/development/systems/' + guide + '.md';
  const markdown = fs.readFileSync(path.join(root, relative), 'utf8');
  const rows = guideRows(markdown);
  if (!rows.length) throw new Error('No entry-point rows found in guide: ' + relative);
  let out = ['Subsystem: ' + options.query, 'Guide: battlemap/' + relative, 'Entry points (guide references resolved against working tree):'];
  for (const row of rows) {
    out.push('  ' + row.file);
    for (const name of row.symbols) {
      const defs = (index.byName.get(name) || []).filter(def => def.file === row.file);
      out.push('    ' + name + ': ' + (defs.length ? defs.map(d => d.line + '-' + d.lastLine).join(', ') :
        'no named definition indexed; search this file for references/exports'));
    }
  }
  const check = markdown.match(/`(node battlemap\/tools\/check\.cjs [a-z -]+)`/);
  if (check) out.push('\nSuggested check: ' + check[1]);
  out.push('Use --symbol <name> --file <file> for a bounded body and call candidates.');
  return out;
}

function parseArgs(args) {
  const options = { mode: null, query: null, file: null, line: null, noBody: false, references: false,
    limit: 8, maxLines: 45, maxChars: 8000 };
  const integer = (value, min, max, flag) => {
    if (!/^\d+$/.test(value || '') || Number(value) < min || Number(value) > max) throw new Error(flag + ' must be ' + min + '–' + max);
    return Number(value);
  };
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (['--symbol', '--system', '--find'].includes(arg)) {
      if (options.mode || !args[i + 1] || args[i + 1].startsWith('--')) throw new Error('Choose exactly one mode with a query');
      options.mode = arg.slice(2); options.query = args[++i];
    } else if (arg === '--file' && args[i + 1]) options.file = args[++i].replace(/^battlemap\//, '');
    else if (arg === '--line') options.line = integer(args[++i], 1, 1000000, arg);
    else if (arg === '--limit') options.limit = integer(args[++i], 1, 100, arg);
    else if (arg === '--max-lines') options.maxLines = integer(args[++i], 1, 1000, arg);
    else if (arg === '--max-chars') options.maxChars = integer(args[++i], 256, 100000, arg);
    else if (arg === '--no-body') options.noBody = true;
    else if (arg === '--references') options.references = true;
    else throw new Error('Unknown flag: ' + arg);
  }
  if (!options.mode) throw new Error('Choose --symbol, --find or --system');
  if (options.mode === 'symbol' && !identifier.test(options.query)) throw new Error('--symbol expects a JavaScript identifier; use --find for partial names');
  if (options.mode !== 'symbol' && (options.line || options.noBody || options.references)) throw new Error('--line, --no-body, --references require --symbol');
  if (options.mode === 'system' && options.file) throw new Error('--file is only for --symbol or --find');
  return options;
}

function bound(text, maxChars) {
  if (text.length <= maxChars) return text;
  const suffix = '\n… [output clipped at --max-chars ' + maxChars + '; narrow the query or raise cap explicitly]';
  return text.slice(0, maxChars - suffix.length) + suffix;
}

function run(parser, options) {
  const index = buildIndex(parser);
  if (options.file && !index.sources.has(options.file)) throw new Error('File is not in indexed Battlemap sources: ' + options.file);
  let lines = ['Battlemap context: ' + index.ordered.length + ' loader sources, ' + index.extras.length +
    ' other JS sources; static candidates, not a resolved call graph.'];
  if (options.mode === 'symbol') lines.push(...symbolReport(index, options));
  else if (options.mode === 'system') lines.push(...systemReport(index, options));
  else {
    const matches = index.definitions.filter(def => def.name.toLowerCase().includes(options.query.toLowerCase()) &&
      (!options.file || options.file === def.file));
    lines.push('Matches: ' + matches.length, ...limited(matches.map(def => def.name + '  ' + definitionLabel(def)), options.limit, 'definitions'));
  }
  return bound(lines.join('\n'), options.maxChars);
}

function main(args) {
  if (!args.length || args.includes('--help')) {
    console.log('Usage: node battlemap/tools/context.cjs --symbol <name> | --find <substring> | --system <name>\n' +
      'Options: --file <relative JS path> --line <number> --no-body --references --limit <1–100> --max-lines <1–1000> --max-chars <256–100000>\n' +
      'Systems: ' + Object.keys(guides).join(', ') + '\nReads current source only; never executes application code or writes an index.');
    return;
  }
  const options = parseArgs(args);
  const parser = loadParser();
  if (!parser) {
    if (process.versions.node.split('.')[0] !== '24' || process.execArgv.includes('--expose-internals'))
      throw new Error('Acorn unavailable: use repository Node 24 or install public acorn locally. No heuristic parsing fallback.');
    const child = spawnSync(process.execPath, ['--expose-internals', __filename, ...args], { stdio: 'inherit' });
    if (child.error) throw child.error;
    process.exitCode = child.status ?? 1;
    return;
  }
  console.log(run(parser, options));
}

if (require.main === module) {
  try { main(process.argv.slice(2)); }
  catch (error) { console.error('Context failed: ' + error.message); process.exitCode = 1; }
}
module.exports = { indexSource, sourcePaths, buildIndex, parseArgs, guideRows, bound, run };
