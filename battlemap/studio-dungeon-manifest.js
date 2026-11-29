(function () {
  'use strict';

  const ID = /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,127}$/;
  const CONNECTION_KINDS = new Set(['door', 'stairs', 'path', 'portal', 'control']);

  function requireValue(condition, path, message) {
    if (!condition) throw new Error(path + ': ' + message);
  }

  function record(value, path, keys) {
    requireValue(value && typeof value === 'object' && !Array.isArray(value), path, 'expected an object');
    for (const key of Object.keys(value)) {
      requireValue(keys.includes(key), path + '.' + key, 'unknown field');
    }
  }

  function indexRecords(items, path, validate) {
    requireValue(Array.isArray(items), path, 'expected an array');
    const records = new Map();
    for (const [index, item] of items.entries()) {
      const itemPath = path + '[' + index + ']';
      requireValue(typeof item?.id === 'string' && ID.test(item.id), itemPath + '.id', 'invalid ID');
      requireValue(!records.has(item.id), itemPath + '.id', 'duplicate ID');
      records.set(item.id, validate(item, itemPath));
    }
    return records;
  }

  function name(value, path) {
    requireValue(typeof value === 'string' && value.trim().length > 0 && value.length <= 120, path, 'expected a name of up to 120 characters');
  }

  function validateMap(map, path) {
    requireValue(map?.version === 2, path + '.version', 'expected a version 2 Battlemap');
    for (const field of ['pieces', 'tokens', 'areas']) {
      requireValue(Array.isArray(map[field]), path + '.' + field, 'expected an array');
    }
  }

  function validateManifest(manifest, sceneCatalog = new Map()) {
    record(manifest, '$', ['format', 'version', 'name', 'maps', 'start', 'connections']);
    requireValue(manifest.format === 'battlemap-dungeon', '$.format', 'expected battlemap-dungeon');
    requireValue(manifest.version === 1, '$.version', 'unsupported version');
    name(manifest.name, '$.name');

    const maps = indexRecords(manifest.maps, '$.maps', (entry, path) => {
      record(entry, path, ['id', 'name', 'sceneId', 'map', 'entries']);
      name(entry.name, path + '.name');
      requireValue(Object.hasOwn(entry, 'sceneId') !== Object.hasOwn(entry, 'map'), path, 'provide exactly one of sceneId or map');
      if (Object.hasOwn(entry, 'sceneId')) {
        requireValue(typeof entry.sceneId === 'string' && ID.test(entry.sceneId), path + '.sceneId', 'invalid scene ID');
        requireValue(sceneCatalog.has(entry.sceneId), path + '.sceneId', 'scene was not found in the supplied catalog');
      } else {
        validateMap(entry.map, path + '.map');
      }
      return indexRecords(entry.entries, path + '.entries', (point, pointPath) => {
        record(point, pointPath, ['id', 'name', 'x', 'y', 'z']);
        name(point.name, pointPath + '.name');
        for (const axis of ['x', 'y', 'z']) {
          requireValue(Number.isFinite(point[axis]), pointPath + '.' + axis, 'expected a finite world coordinate');
        }
        return point;
      });
    });

    function endpoint(value, path) {
      record(value, path, ['mapId', 'entryId']);
      const entries = maps.get(value.mapId);
      requireValue(entries, path + '.mapId', 'unknown map');
      requireValue(entries.has(value.entryId), path + '.entryId', 'unknown entry point');
    }

    endpoint(manifest.start, '$.start');
    indexRecords(manifest.connections, '$.connections', (link, path) => {
      record(link, path, ['id', 'name', 'from', 'to', 'kind', 'bidirectional', 'gmOnly', 'locked']);
      name(link.name, path + '.name');
      endpoint(link.from, path + '.from');
      endpoint(link.to, path + '.to');
      requireValue(link.from.mapId !== link.to.mapId, path, 'connection must join different maps');
      requireValue(CONNECTION_KINDS.has(link.kind), path + '.kind', 'unknown connection kind');
      for (const flag of ['bidirectional', 'gmOnly', 'locked']) {
        requireValue(typeof link[flag] === 'boolean', path + '.' + flag, 'expected a boolean');
      }
    });
  }

  function routesFromMap(manifest, mapId, sceneIds) {
    return manifest.connections.flatMap(link => {
      const destination = link.from.mapId === mapId ? link.to :
        link.bidirectional && link.to.mapId === mapId ? link.from : null;
      if (!destination) return [];
      const map = manifest.maps.find(entry => entry.id === destination.mapId);
      const point = map.entries.find(entry => entry.id === destination.entryId);
      return [{
        id: link.id, name: link.name, kind: link.kind, sceneId: sceneIds.get(map.id),
        entry: {name: point.name, x: point.x, y: point.y, z: point.z},
        locked: link.locked, gmOnly: link.gmOnly
      }];
    });
  }

  function nextDungeonFolder(base, folders) {
    let candidate = base;
    for (let run = 2; folders.some(folder => folder === candidate || folder.startsWith(candidate + '/')); run++) {
      const suffix = ' · Run ' + run;
      candidate = base.slice(0, 100 - suffix.length).trimEnd() + suffix;
    }
    return candidate;
  }

  function listDungeonRuns(scenes) {
    const imports = new Map();
    const legacy = new Map();
    for (const scene of scenes) {
      if (scene.dungeonRunId) {
        if (!imports.has(scene.dungeonRunId)) imports.set(scene.dungeonRunId, []);
        imports.get(scene.dungeonRunId).push(scene);
      } else if (Array.isArray(scene.dungeonRoutes)) {
        legacy.set(scene.id, {scene, neighbors: new Set()});
      }
    }
    for (const node of legacy.values()) {
      for (const route of node.scene.dungeonRoutes) {
        const target = legacy.get(route.sceneId);
        if (!target || target.scene.folder !== node.scene.folder) continue;
        node.neighbors.add(target.scene.id);
        target.neighbors.add(node.scene.id);
      }
    }
    const runs = [...imports].map(([id, maps]) => ({id: 'run:' + id, label: maps[0].folder || maps[0].name, maps}));
    const visited = new Set();
    const counts = new Map();
    for (const [id, node] of legacy) {
      if (visited.has(id)) continue;
      const reachable = new Set([id]);
      const maps = [];
      for (const member of reachable) {
        visited.add(member);
        const entry = legacy.get(member);
        maps.push(entry.scene);
        for (const neighbor of entry.neighbors) reachable.add(neighbor);
      }
      const folder = node.scene.folder || node.scene.name;
      const number = (counts.get(folder) || 0) + 1;
      counts.set(folder, number);
      runs.push({id: 'legacy:' + [...reachable].sort()[0], label: folder + ' · Earlier import ' + number, maps});
    }
    return runs;
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = {validateManifest, routesFromMap, nextDungeonFolder, listDungeonRuns};
  else window.BattlemapDungeonManifest = {validateManifest, routesFromMap, nextDungeonFolder, listDungeonRuns};
})();
