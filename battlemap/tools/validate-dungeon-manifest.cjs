const {readFileSync} = require('node:fs');

const {validateManifest} = require('../studio-dungeon-manifest.js');

if (require.main === module) {
  try {
    const [manifestFile, catalogFile] = process.argv.slice(2);
    if (!manifestFile) throw new Error('Usage: node validate-dungeon-manifest.cjs MANIFEST.json [SCENE_IDS.json]');
    const catalog = catalogFile ? JSON.parse(readFileSync(catalogFile, 'utf8')) : [];
    if (!Array.isArray(catalog) || !catalog.every(id => typeof id === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,127}$/.test(id))) {
      throw new Error('Scene catalog: expected an array of scene IDs');
    }
    validateManifest(JSON.parse(readFileSync(manifestFile, 'utf8')), new Map(catalog.map(id => [id, true])));
    console.log('Dungeon manifest structure is valid.');
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

module.exports = {validateManifest};
