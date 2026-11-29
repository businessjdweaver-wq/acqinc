/* RQV2 Adventure Path — static campaign rules, v1.
 * No network calls, ticket spending, or client-side reward claims.
 * Every new village path resets its own rank gate: background-only until
 * its finale is cleared; class-rank heroes are then eligible in that path.
 */
(function (root) {
  'use strict';
  const PATHS = Object.freeze({
    village_01: {
      id: 'village_01',
      title: 'Trouble in the Village',
      chapter: 1,
      startingRank: 'background',
      finaleId: 'crisis',
      nextPathId: 'ashes_01',
      nodes: [
        { id: 'village', type: 'story', name: 'Village Square', requiresAny: [], free: true, x: 0.5, y: 0.08 },
        { id: 'harvest', type: 'puzzle', name: 'Harvest Fields', encounterId: 'harvest', requiresAny: [], x: 0.24, y: 0.28 },
        { id: 'merchant', type: 'combat', name: "Merchant's Shop", encounterId: 'shopkeeper', requiresAny: [], x: 0.76, y: 0.28 },
        { id: 'granary', type: 'combat', name: 'Village Granary', encounterId: 'rats', requiresAny: ['harvest'], x: 0.24, y: 0.55 },
        { id: 'lore', type: 'puzzle', name: 'Old Archives', encounterId: 'lore', requiresAny: ['merchant'], x: 0.76, y: 0.55 },
        { id: 'crisis', type: 'finale', name: 'Village Crisis', encounterId: 'thornclaw_raid', requiresAny: ['granary', 'lore'], x: 0.5, y: 0.82 }
      ]
    },
    ashes_01: {
      id: 'ashes_01',
      title: 'Ashes of the Raid',
      chapter: 2,
      starRank: 2,
      startingRank: 'class',
      finaleId: 'captain',
      requiresFinale: { pathId: 'village_01', nodeId: 'crisis' },
      nextPathId: 'thornclaw_trail_01',
      // Encounter IDs are reserved for the Chapter II runtime; do not expose
      // this path in the UI until the server admission and encounter handlers exist.
      nodes: [
        { id: 'lumbermill', type: 'puzzle', name: 'The Burning Lumbermill', encounterId: 'burning_lumbermill', requiresAny: [], x: 0.5, y: 0.12 },
        { id: 'sluice', type: 'puzzle', name: 'The Broken Sluice', encounterId: 'broken_sluice', requiresAny: ['lumbermill'], x: 0.24, y: 0.34 },
        { id: 'scavengers', type: 'combat', name: 'Scavengers in the Smoke', encounterId: 'smoke_scavengers', requiresAny: ['lumbermill'], x: 0.76, y: 0.34 },
        { id: 'grove', type: 'puzzle', name: 'The Ashen Grove', encounterId: 'ashen_grove_rescue', requiresAny: ['sluice'], x: 0.24, y: 0.58 },
        { id: 'tower', type: 'combat', name: 'The Signal Tower', encounterId: 'signal_tower', requiresAny: ['scavengers'], x: 0.76, y: 0.58 },
        { id: 'captain', type: 'finale', name: 'The Ashen Captain', encounterId: 'ashen_captain', requiresAny: ['grove', 'tower'], x: 0.5, y: 0.83 }
      ]
    },
    outskirts_01: {
      id: 'outskirts_01',
      title: 'The Outskirts (legacy placeholder)',
      chapter: 2,
      requiresFinale: { pathId: 'village_01', nodeId: 'crisis' },
      nodes: []
    }
  });
  function completionKey(pathId, nodeId) { return pathId + ':' + nodeId; }
  function status(pathId, completedKeys) {
    const path = PATHS[pathId];
    if (!path) throw new Error('Unknown adventure path: ' + pathId);
    const completed = new Set(completedKeys || []);
    const chapterOpen = !path.requiresFinale ||
      completed.has(completionKey(path.requiresFinale.pathId, path.requiresFinale.nodeId));
    return path.nodes.map(node => {
      const done = completed.has(completionKey(pathId, node.id));
      const unlocked = chapterOpen && (!node.requiresAny.length ||
        node.requiresAny.some(id => completed.has(completionKey(pathId, id))));
      return { id: node.id, state: done ? 'completed' : unlocked ? 'available' : 'locked' };
    });
  }
  function eligibleParty(pathId, completedKeys, members) {
    const path = PATHS[pathId];
    if (!path) return { ok: false, reason: 'Unknown adventure path' };
    const cleared = !!path.finaleId && new Set(completedKeys || []).has(completionKey(pathId, path.finaleId));
    if (!Array.isArray(members) || members.length !== 3 || members.some(m => !m))
      return { ok: false, reason: 'Choose three party members' };
    // Background = archetype 0–5; class rank = archetype 6+.
    if (path.startingRank === 'background' && !cleared &&
        members.some(m => !Number.isInteger(Number(m.archetype)) || Number(m.archetype) >= 6))
      return { ok: false, reason: 'Village encounters require three background-rank characters until the village finale is completed' };
    return { ok: true };
  }
  const PUZZLE_REWARD = Object.freeze({ sluice: Object.freeze({ max: 6, perUnit: 2, fallback: 12 }), grove: Object.freeze({ max: 6, perUnit: 3, fallback: 18 }) });
  function nonnegativeInteger(value) {
    const number = Number(value);
    return Number.isFinite(number) && Number.isInteger(number) && number >= 0 ? number : null;
  }
  function puzzleResult(nodeId, payload) {
    if (!payload || typeof payload !== 'object') return null;
    if (nodeId === 'sluice' || nodeId === 'broken_sluice') {
      const repairedGears = nonnegativeInteger(payload.sluice?.repairedGears ?? payload.repairedGears);
      return repairedGears === null ? null : { repairedGears: Math.min(PUZZLE_REWARD.sluice.max, repairedGears) };
    }
    if (nodeId === 'grove' || nodeId === 'ashen_grove_rescue') {
      const villagersRescued = nonnegativeInteger(payload.grove?.villagersRescued ?? payload.villagersRescued);
      return villagersRescued === null ? null : { villagersRescued: Math.min(PUZZLE_REWARD.grove.max, villagersRescued) };
    }
    return null;
  }
  function reserveFor(completedKeys, results) {
    const completed = new Set(completedKeys || []);
    const data = results || {};
    let reserve = 0;
    for (const [nodeId, config, field] of [
      ['sluice', PUZZLE_REWARD.sluice, 'repairedGears'],
      ['grove', PUZZLE_REWARD.grove, 'villagersRescued']
    ]) {
      if (!completed.has(completionKey('ashes_01', nodeId))) continue;
      const encounterId = nodeId === 'sluice' ? 'broken_sluice' : 'ashen_grove_rescue';
      const normalized = puzzleResult(nodeId, data[nodeId] || data[encounterId]);
      reserve += normalized ? normalized[field] * config.perUnit : config.fallback;
    }
    return reserve;
  }
  root.RQV2AdventurePath = Object.freeze({ paths: PATHS, status, eligibleParty, completionKey, puzzleResult, reserveFor });
})(typeof window !== 'undefined' ? window : globalThis);
