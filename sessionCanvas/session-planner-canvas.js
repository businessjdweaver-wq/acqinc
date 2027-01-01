// Session load safety: validate before replacing, block failed-render autosaves, recover offscreen view.
// v1.3.114 — Add Beyond20 initiative rolls to encounter monsters.
// v1.3.113 — Make the Focus button toggle Focus Mode.
// v1.3.112 — Run Session sections with linked canvas cards and combat handoff.
// v1.3.108 — area note tiles and descriptive creature types
// v1.3.107 — Google OAuth login and callback handling.
// v1.3.106 — Reorder encounter groups and display/edit creature stat-block types
// v1.3.105 — Dynamic creature references and reviewed legacy name conversion.
// v1.3.103 — Encounter instance rename and rider/mount linking.
// v1.3.102 — Inline Encounter Builder action categories with compact separators.
// v1.3.101 — Encounter informational actions, creature duplication, and guarded cloud reconnection.
// v1.3.99 — ChatGPT encounter JSON import and full-screen table.

// v1.3.98 — Remove conflicting capture-phase HP Enter handler; use single clone-safe commit path.
// v1.3.89 — Offline Autosave Performance: IndexedDB snapshots, no quota retry churn, single canvas serialization;
// v1.3.88 — Encounter Focus Performance: true canvas detachment, lightweight HP refresh, idle autosave;
// v1.3.86 — cache-bust and direct login-control fallback;
// v1.3.85 — local-only authentication rescue: local JSON backups/import and Supabase-failure fallback.
// v1.3.83 — session PDF export for readable offline backups.
// v1.3.42 — safe NPC HP state badge helper.
function rqNpcHpStateBadge(currentHp, maxHp) {
  try {
    const hp = Number(currentHp);
    const max = Number(maxHp);
    if (!Number.isFinite(hp) || !Number.isFinite(max) || max <= 0) return '';
    let label = '';
    const pct = hp / max;
    if (pct <= 0.25) label = 'Rough';
    else if (pct <= 0.5) label = 'Bloodied';
    else if (hp <= 5 && max <= 20) label = 'Last Leg';
    if (!label) return '';
    const cls = label === 'Last Leg' ? 'last-leg' : label === 'Rough' ? 'rough' : 'bloodied';
    return `<span class="mon-hp-state-badge ${cls}" title="HP state">${label}</span>`;
  } catch (_) {
    return '';
  }
}
window.rqNpcHpStateBadge = rqNpcHpStateBadge;


// v1.3.41 — defensive mechanic-chip helper for NPC skin action buttons.
function rqNpcMechanicChip(action) {
  try {
    const parts = [];
    const type = action?.type || action?.mode || '';
    const dc = action?.saveDc || action?.saveDC || action?.save_dc || '';
    const save = action?.saveAbility || action?.save_ability || action?.ability || '';
    const dmg = action?.damage || action?.formula || '';
    const dmgType = action?.dmgType || action?.damageType || action?.typeDamage || '';
    if (type && type !== 'attack') parts.push(String(type));
    if (dc) parts.push(`DC ${dc}${save ? ' ' + save : ''}`);
    if (dmg) parts.push(`${dmg}${dmgType ? ' ' + dmgType : ''}`);
    return parts.length ? `<span class="npc-action-mech-chip">${parts.join(' · ')}</span>` : '';
  } catch (_) {
    return '';
  }
}
window.rqNpcMechanicChip = rqNpcMechanicChip;


// v1.3.40 — NPC skin face save/close fix.
// renderNpcActionButton expects displayActionName(); keep it global and defensive.
function displayActionName(action, override) {
  try {
    if (override && typeof override === 'string' && override.trim()) return override.trim();
    if (override && typeof override === 'object') {
      const oName = override.displayName || override.name || override.title || override.actionName;
      if (oName && String(oName).trim()) return String(oName).trim();
    }
    if (action && typeof action === 'object') {
      const aName = action.displayName || action.name || action.title || action.actionName || action.label;
      if (aName && String(aName).trim()) return String(aName).trim();
    }
    if (typeof action === 'string' && action.trim()) return action.trim();
  } catch (_) {}
  return 'Action';
}
window.displayActionName = displayActionName;


// v1.3.39 — HP-state badges are computed from the visible HP input/readout.
// Bands: <=25% Rough, <=50% Bloodied. Last Leg is only used when max HP is small enough
// that an absolute <=5 HP state is meaningful without hiding the percentage state.
function rqHpStateFromValues(hp, max) {
  hp = Number(hp);
  max = Number(max);
  if (!Number.isFinite(hp) || !Number.isFinite(max) || max <= 0) return '';
  const pct = hp / max;
  if (pct <= 0.25) return 'Rough';
  if (pct <= 0.5) return 'Bloodied';
  if (hp <= 5 && max <= 20) return 'Last Leg';
  return '';
}
function rqMonsterHpStateLabel(mon) {
  try {
    const hpRaw = mon?.currentHP ?? mon?.currentHp ?? mon?.hpCurrent ?? mon?.current_hp ?? mon?.hp;
    const maxRaw = mon?.maxHP ?? mon?.maxHp ?? mon?.hpMax ?? mon?.max_hp ?? mon?.hp;
    return rqHpStateFromValues(hpRaw, maxRaw);
  } catch (_) { return ''; }
}
function rqMonsterHpStateClass(label) {
  if (label === 'Last Leg') return 'last-leg';
  if (label === 'Rough') return 'rough';
  if (label === 'Bloodied') return 'bloodied';
  return '';
}
function rqMonsterHpStateBadge(mon) {
  const label = rqMonsterHpStateLabel(mon);
  if (!label) return '';
  return `<span class="mon-hp-state-badge ${rqMonsterHpStateClass(label)}" title="HP state">${label}</span>`;
}

// v1.3.39 — visible-header HP badge refresher. Reads the displayed HP input and max text.
// This intentionally avoids deep peek/horde controls while still handling expanded monster cards.
(function(){
  function readNum(v){
    const n = Number(String(v ?? '').replace(/[^\d.-]/g,''));
    return Number.isFinite(n) ? n : NaN;
  }
  function isBadArea(el){
    return !!el?.closest?.('.rsb-overlay, .rsb-modal, .override, .roll-panel, .save-panel');
  }
  function classFor(label){
    return label === 'Last Leg' ? 'last-leg' : label === 'Rough' ? 'rough' : label === 'Bloodied' ? 'bloodied' : '';
  }
  function candidateRows(){
    return [...document.querySelectorAll('.enc-monster-row, .node-monster-row, .encounter-monster, .node-mon')]
      .filter(r => !isBadArea(r) && /HP/i.test(r.textContent || ''));
  }
  function findHpInput(row){
    const inputs = [...row.querySelectorAll('input[type="number"], input')]
      .filter(i => !isBadArea(i));
    // HP input is usually the first numeric input immediately after an "HP" label.
    let best = inputs.find(i => {
      const wrap = i.closest('label, div, span') || i.parentElement;
      const txt = (wrap?.textContent || '') + ' ' + (wrap?.previousElementSibling?.textContent || '') + ' ' + (i.className || '') + ' ' + (i.id || '');
      return /(^|\s)HP(\s|$)|\/\s*\d+/.test(txt);
    });
    if (!best) {
      // In encounter monster rows, the visible current HP input is usually before the / max readout.
      best = inputs.find(i => /\d+\s*\/\s*\d+/.test((i.parentElement?.textContent || '') + ' ' + (i.parentElement?.nextElementSibling?.textContent || ''))) || inputs[0];
    }
    return best || null;
  }
  function findAnchor(input, row){
    if (!input) return null;
    // Anchor beside the compact current/max line, not in the expanded save/roll controls.
    return input.closest('.hp-control, .hp-wrap, .mon-hp, .node-mon-hp, .monster-hp, .hp-row, label, div') || input.parentElement || row;
  }
  function getMax(row, anchor){
    const text = (anchor?.textContent || '') + ' ' + (anchor?.nextElementSibling?.textContent || '') + ' ' + (row.textContent || '');
    const slash = text.match(/\/\s*(\d+)/);
    if (slash) return Number(slash[1]);
    const explicit = row.querySelector('.mon-hp-max, [data-hp-max], input[data-hp-max]');
    if (explicit) return readNum(explicit.dataset.hpMax ?? explicit.value ?? explicit.textContent);
    return NaN;
  }
  window.rqRefreshHpStateBadges = function rqRefreshHpStateBadges(){
    document.querySelectorAll('.mon-hp-state-badge').forEach(b => b.remove());
    for (const row of candidateRows()) {
      const input = findHpInput(row);
      if (!input) continue;
      const anchor = findAnchor(input, row);
      const hp = readNum(input.value ?? input.textContent);
      const max = getMax(row, anchor);
      const label = rqHpStateFromValues(hp, max);
      if (!label) continue;
      const badge = document.createElement('span');
      badge.className = 'mon-hp-state-badge ' + classFor(label);
      badge.title = 'HP state';
      badge.textContent = label;
      anchor.appendChild(badge);
    }
  };
  document.addEventListener('input', e => {
    if (e.target && (e.target.matches('input[type="number"], input') || /hp/i.test((e.target.className || '') + ' ' + (e.target.id || '')))) {
      setTimeout(window.rqRefreshHpStateBadges, 10);
    }
  }, true);
  document.addEventListener('change', e => {
    if (e.target && e.target.matches('input[type="number"], input')) setTimeout(window.rqRefreshHpStateBadges, 10);
  }, true);
  const mo = new MutationObserver(() => {
    clearTimeout(window.__rqHpStateBadgeT);
    window.__rqHpStateBadgeT = setTimeout(window.rqRefreshHpStateBadges, 80);
  });
  if (document.body) mo.observe(document.body, {childList:true, subtree:true, characterData:true});
  setTimeout(window.rqRefreshHpStateBadges, 100);
  setTimeout(window.rqRefreshHpStateBadges, 500);
})();







// v1.3.35 — action override bloodied persistence fix.
// v1.3.34 — corrected package cache refs; full wizard UI rebase retained.
// ── SUPABASE CONFIG ──
const SB_URL  = 'https://burtvenqfzextswpjziw.supabase.co';
const SB_KEY  = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJ1cnR2ZW5xZnpleHRzd3Bqeml3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzUyNTkxMzEsImV4cCI6MjA5MDgzNTEzMX0.M9krIdktkO1wMeKYMm_HoR_tEykewbRUVHdjerg1XIo';

// ── AUTH ──
// Shared across all RQ tools: single `rq_auth` key, written to both
// sessionStorage (per-tab; primary read) and localStorage (cross-tab; fallback).
// Sign in once on any tool, navigate to another, the new page picks up the
// existing session without re-prompting. Per-tool isolated keys are gone.
const RQ_AUTH_KEY     = 'rq_auth';                  // shared across tools
const RQ_AUTH_KEY_OLD = 'rq_sp_canvas_auth';        // legacy per-tool key for migration

function rqGetAuth() {
  // Try sessionStorage first (per-tab freshness), then localStorage (cross-tab),
  // then the legacy per-tool key (one-time migration).
  try {
    let raw = sessionStorage.getItem(RQ_AUTH_KEY);
    if (!raw) raw = localStorage.getItem(RQ_AUTH_KEY);
    if (!raw) raw = sessionStorage.getItem(RQ_AUTH_KEY_OLD);
    if (!raw) raw = localStorage.getItem(RQ_AUTH_KEY_OLD);
    return raw ? JSON.parse(raw) : null;
  } catch (e) { return null; }
}
function rqSetAuth(o) {
  const j = JSON.stringify(o);
  try { sessionStorage.setItem(RQ_AUTH_KEY, j); } catch (e) {}
  try { localStorage.setItem(RQ_AUTH_KEY, j); }   catch (e) {}
  // Also clear any legacy per-tool key so we don't have two sources of truth.
  try { sessionStorage.removeItem(RQ_AUTH_KEY_OLD); } catch (e) {}
  try { localStorage.removeItem(RQ_AUTH_KEY_OLD); }   catch (e) {}
}
function rqClearAuth() {
  try { sessionStorage.removeItem(RQ_AUTH_KEY); } catch (e) {}
  try { localStorage.removeItem(RQ_AUTH_KEY); }   catch (e) {}
  try { sessionStorage.removeItem(RQ_AUTH_KEY_OLD); } catch (e) {}
  try { localStorage.removeItem(RQ_AUTH_KEY_OLD); }   catch (e) {}
}

async function rqRefreshToken() {
  const auth = rqGetAuth();
  if (!auth || !auth.refresh_token) return false;
  const res = await fetch(SB_URL + '/auth/v1/token?grant_type=refresh_token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'apikey': SB_KEY },
    body: JSON.stringify({ refresh_token: auth.refresh_token })
  });
  if (!res.ok) { rqClearAuth(); return false; }
  const data = await res.json();
  rqSetAuth({
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    expires_at: Math.floor(Date.now() / 1000) + (data.expires_in || 3600),
    user: data.user || (auth.user || null)
  });
  return true;
}

// Cloud guard: offline-first by default for existing local-only installations.
// Explicit opt-in is required before any REST traffic; a hard per-page cap
// stops runaway loops and preserves local data after failure.
const spcCloudGuard = { requests: 0, bytes: 0, blocked: false, maxRequests: 90, maxBytes: 8 * 1024 * 1024 };
function spcCloudEnabled(){
  try { return !window.SPC_LOCAL_ONLY && localStorage.getItem('spc_cloud_paused') !== '1'; }
  catch (_) { return !window.SPC_LOCAL_ONLY; }
}
const SPC_GUARD_RESUME_KEY = 'spc_guard_backup_key';
let spcGuardBackupKey = null;
function spcUseLocalAutosave() {
  return !!window.SPC_LOCAL_ONLY || spcCloudGuard.blocked;
}
function spcBlockCloud() {
  spcCloudGuard.blocked = true;
  spcCloudStatus();
  if (typeof saveTimer4c !== 'undefined') {
    if (saveTimer4c != null) clearTimeout(saveTimer4c);
    if (encounterFocusIdleSave != null) {
      if (typeof cancelIdleCallback === 'function') cancelIdleCallback(encounterFocusIdleSave);
      else clearTimeout(encounterFocusIdleSave);
      encounterFocusIdleSave = null;
    }
    for (const key of ['arcSaveTimer', 'campaignSaveTimer']) {
      if (sessionState[key] != null) clearTimeout(sessionState[key]);
      sessionState[key] = null;
    }
    spcScheduleLocalSnapshot();
  }
}
function spcCloudStatus(){
  const el=document.getElementById('spc-cloud-status');
  if(el) el.textContent = spcCloudGuard.blocked ? 'Cloud: safety limit reached' : spcCloudEnabled() ? 'Cloud: enabled (guarded)' : 'Cloud: paused';
  const btn=document.getElementById('spc-cloud-toggle');
  if(btn) btn.textContent=spcCloudEnabled()&&!spcCloudGuard.blocked?'Pause cloud':'Reconnect cloud';
}
async function spcToggleCloud(){
  if (spcCloudGuard.blocked && sessionState.currentSessionId) {
    const sessionId = String(sessionState.currentSessionId);
    if (!(await spcWriteLocalSnapshot())) {
      alert('Local save failed. Export Offline JSON from the current tab before reconnecting.');
      return;
    }
    // A successful write may only have saved an earlier generation. Keep the
    // recovery pointer and the current canvas until all visible edits are durable.
    if (loadingSession || String(sessionState.currentSessionId) !== sessionId ||
        spcLocalSavedStamp !== spcLocalStamp()) {
      alert('The canvas changed while saving. Stay on this tab and try reconnecting once the latest changes are saved locally.');
      return;
    }
  }
  if(spcCloudEnabled()&&!spcCloudGuard.blocked){
    try{localStorage.setItem('spc_cloud_paused','1');}catch(_){}
    window.SPC_SUPABASE_OFFLINE=true;
    // Reload into local-only mode, preserving offline backups; no silent upload.
    try{localStorage.setItem('spc_local_only_enabled','1');}catch(_){}
    location.reload();
    return;
  }
  if(!confirm('Reconnect to Supabase? Export an offline JSON backup first. This will reload the app and allow bounded cloud requests. Local changes are NOT automatically merged into cloud data.'))return;
  try{localStorage.removeItem('spc_cloud_paused');localStorage.removeItem('spc_local_only_enabled');}catch(_){}
  try { sessionStorage.removeItem(SPC_GUARD_RESUME_KEY); } catch (_) {}
  window.SPC_LOCAL_ONLY=false;spcCloudGuard.blocked=false;spcCloudGuard.requests=0;spcCloudGuard.bytes=0;
  location.reload();
}
window.spcToggleCloud=spcToggleCloud;
window.addEventListener('DOMContentLoaded',spcCloudStatus);
async function sbFetch(path, opts = {}) {
  if(!spcCloudEnabled() || spcCloudGuard.blocked) throw new Error('Cloud paused by safety switch');
  if(++spcCloudGuard.requests > spcCloudGuard.maxRequests){spcBlockCloud();throw new Error('Cloud request safety limit reached');}
  const auth = rqGetAuth();
  const token = auth && auth.access_token ? auth.access_token : SB_KEY;
  // v1.3.29: preserve Supabase auth headers even when callers pass opts.headers
  // for cache-control. Previously `...opts` came after `headers`, so a call such
  // as sbFetch(path, { headers: { 'Cache-Control': 'no-cache' } }) replaced the
  // entire header object and dropped `apikey`, causing 401 errors.
  const { headers: extraHeaders = {}, prefer, ...fetchOpts } = opts || {};
  const doFetch = (tok) => fetch(SB_URL + '/rest/v1/' + path, {
    ...fetchOpts,
    headers: {
      'apikey': SB_KEY,
      'Authorization': 'Bearer ' + tok,
      'Content-Type': 'application/json',
      'Prefer': prefer || 'return=representation',
      ...extraHeaders
    }
  });
  let res = await doFetch(token);
  if (res.status === 401 && auth && auth.refresh_token) {
    if (spcCloudGuard.blocked) throw new Error('Cloud paused by safety switch');
    const ok = await rqRefreshToken();
    if (ok) {
      if (spcCloudGuard.blocked) throw new Error('Cloud paused by safety switch');
      const fresh = rqGetAuth();
      res = await doFetch(fresh.access_token);
    }
  }
  if (!res.ok) {
    const txt = await res.text();
    try { window.SPC_SUPABASE_OFFLINE = true; window.SPC_LAST_SUPABASE_ERROR = res.status + ': ' + txt; } catch (_) {}
    if (res.status === 401) {
      rqClearAuth();
      rqShowLogin();
    }
    throw new Error(res.status + ': ' + txt);
  }
  try { window.SPC_SUPABASE_OFFLINE = false; } catch (_) {}
  if (res.status === 204) return null;
  const raw=await res.text();
  spcCloudGuard.bytes += raw.length * 2; // conservative UTF-16 estimate
  if(spcCloudGuard.bytes>spcCloudGuard.maxBytes){spcBlockCloud();throw new Error('Cloud download safety limit reached');}
  return raw ? JSON.parse(raw) : null;
}


// ── SESSION IMAGE STORAGE (v1.3.82) ─────────────────────
// Images must not live as base64 inside sessions.blocks. Store bytes once
// in Supabase Storage, keep only compact references on image nodes, and let
// carry-forward/copy duplicate the reference instead of the payload.
const SESSION_IMAGE_BUCKET = 'session-images';

function _spAuthTokenForStorage() {
  const auth = rqGetAuth();
  return auth && auth.access_token ? auth.access_token : SB_KEY;
}
function _spSafePathPart(v) {
  return String(v || 'file').trim().replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80) || 'file';
}
function _spEncodeStoragePath(path) {
  return String(path || '').split('/').map(encodeURIComponent).join('/');
}
function sessionImagePublicUrl(storagePath) {
  if (!storagePath) return '';
  return SB_URL + '/storage/v1/object/public/' + SESSION_IMAGE_BUCKET + '/' + _spEncodeStoragePath(storagePath);
}
function imagePayloadDisplaySrc(img) {
  if (!img || typeof img !== 'object') return '';
  return String(img.url || img.publicUrl || img.public_url || img.dataUrl || (img.storage_path ? sessionImagePublicUrl(img.storage_path) : '') || '');
}
function compactImagePayload(src, idMap) {
  src = (src && typeof src === 'object') ? src : {};
  const dataUrl = String(src.dataUrl || '');
  const storagePath = String(src.storage_path || src.storagePath || '');
  const remoteUrl = String(src.url || src.publicUrl || src.public_url || '');
  const hasDurableSource = !!storagePath || /^https?:\/\//i.test(remoteUrl);
  const keepLegacyDataUrl = dataUrl && (!hasDurableSource || !(dataUrl.startsWith('data:image') && dataUrl.length > 100000));
  return {
    image_id: String(src.image_id || src.imageId || ''),
    storage_path: String(src.storage_path || src.storagePath || ''),
    url: String(src.url || src.publicUrl || src.public_url || (src.storage_path ? sessionImagePublicUrl(src.storage_path) : '') || ''),
    dataUrl: keepLegacyDataUrl ? dataUrl : '',
    name: String(src.name || ''),
    mime_type: String(src.mime_type || src.mimeType || ''),
    byte_size: Number(src.byte_size || src.byteSize || 0) || 0,
    disabled: !!src.disabled,
    pins: Array.isArray(src.pins) ? src.pins.map(pin => ({
      id: String(pin.id || ('pin_' + Date.now() + Math.random().toString(36).slice(2, 6))),
      x: Number(pin.x) || 0,
      y: Number(pin.y) || 0,
      icon: String(pin.icon || '•'),
      label: String(pin.label || ''),
      nodeId: idMap && idMap.has(String(pin.nodeId || '')) ? idMap.get(String(pin.nodeId || '')) : String(pin.nodeId || ''),
    })) : [],
  };
}
async function uploadSessionImageFile(file, node) {
  if (!file || !file.type || !file.type.startsWith('image/')) throw new Error('Please choose an image file.');
  const auth = rqGetAuth();
  const uid = auth && auth.user && auth.user.id ? String(auth.user.id) : 'anonymous';
  const sid = sessionState.currentSessionId ? String(sessionState.currentSessionId) : 'unsaved';
  const ext = (file.name && file.name.includes('.')) ? file.name.split('.').pop() : (file.type.split('/')[1] || 'img');
  const base = _spSafePathPart((node && node.title) || file.name || 'image');
  const path = [uid, sid, (node && node.id ? node.id : ('node-' + Date.now())) + '-' + Date.now() + '-' + base + '.' + _spSafePathPart(ext)].join('/');
  const token = _spAuthTokenForStorage();
  const res = await fetch(SB_URL + '/storage/v1/object/' + SESSION_IMAGE_BUCKET + '/' + _spEncodeStoragePath(path), {
    method: 'POST',
    headers: {
      'apikey': SB_KEY,
      'Authorization': 'Bearer ' + token,
      'Content-Type': file.type || 'application/octet-stream',
      'x-upsert': 'true',
      'Cache-Control': '3600'
    },
    body: file
  });
  if (!res.ok) throw new Error('Storage upload failed: ' + res.status + ': ' + (await res.text()));
  const publicUrl = sessionImagePublicUrl(path);
  let imageId = '';
  try {
    const row = await sbFetch('session_images', {
      method: 'POST',
      prefer: 'return=representation',
      body: JSON.stringify({
        title: (node && node.title) || file.name || 'Image',
        storage_path: path,
        mime_type: file.type || '',
        byte_size: file.size || 0
      })
    });
    const rec = Array.isArray(row) ? row[0] : row;
    imageId = rec && rec.id ? String(rec.id) : '';
  } catch (e) {
    console.warn('Image uploaded, but session_images metadata insert failed:', e.message);
  }
  return { image_id: imageId, storage_path: path, url: publicUrl, dataUrl: '', name: file.name || 'uploaded image', mime_type: file.type || '', byte_size: file.size || 0 };
}

// ── SPELL COMPENDIUM CACHE (Stage 46) ─────────────────────
// Lazy in-memory cache of the user's rq_spells library, used for
// rendering spell buttons on monster cards and for resolving the
// {spell_id, usage} references stored on monster snapshots.
//
// Loading is triggered by the first card render that has a non-empty
// `spells` array. Single-flight via _spellCacheLoading so concurrent
// renders share one fetch.
let _spellCache = null;          // array of compendium rows when loaded
let _spellCacheById = null;       // Map<id, row> for O(1) lookup
let _spellCacheLoading = null;    // in-flight Promise

function _spellCacheReindex() {
  _spellCacheById = new Map((_spellCache || []).map(s => [String(s.id), s]));
}

async function fetchSpellCompendiumCached(force) {
  if (!force && _spellCache) return _spellCache;
  if (_spellCacheLoading) return _spellCacheLoading;
  _spellCacheLoading = (async () => {
    try {
      const rows = await sbFetch(
        'rq_spells?select=id,name,level,school,casting_time,range,components,duration,concentration,ritual,description,higher_levels,damage,damage_type,extra,extra_type,save_ability,attack_type,scaling' +
        '&order=level.asc,name.asc&limit=2000'
      );
      _spellCache = Array.isArray(rows) ? rows : [];
      _spellCacheReindex();
      return _spellCache;
    } catch (e) {
      // Swallow 404 cleanly — user may not have run the spell schema yet.
      // Surface other errors via console; UI shows a placeholder.
      console.warn('[spell cache] fetch failed:', e.message);
      _spellCache = [];
      _spellCacheById = new Map();
      return _spellCache;
    } finally {
      _spellCacheLoading = null;
    }
  })();
  return _spellCacheLoading;
}

// Resolve a spell-ref (the `{spell_id, usage}` shape stored on
// monster.spells) against the cache. Returns the spell row or null
// if cache hasn't loaded or the id isn't found.
function _spellByRef(ref) {
  if (!ref || !_spellCacheById) return null;
  return _spellCacheById.get(String(ref.spell_id)) || null;
}

// Convenience: kick off the cache load if a snapshot has spells but the
// cache is cold. The render call site falls back to "loading…" placeholders
// and re-renders the affected node when the cache resolves.
function ensureSpellCacheForSnapshot(snapshot, onReady) {
  if (!snapshot || !Array.isArray(snapshot.spells) || !snapshot.spells.length) return;
  if (_spellCache) return;   // already loaded
  if (_spellCacheLoading) {
    _spellCacheLoading.then(() => onReady && onReady());
    return;
  }
  fetchSpellCompendiumCached().then(() => onReady && onReady());
}

// ── LOGIN OVERLAY CONTROL ──

function rqShowLogin() {
  const ov = document.getElementById('rqAuthOverlay');
  if (ov) ov.style.display = 'flex';
  const lb = document.getElementById('btnLogout');
  if (lb) lb.style.display = 'none';
}
function rqHideLogin() {
  const ov = document.getElementById('rqAuthOverlay');
  if (ov) ov.style.display = 'none';
  const lb = document.getElementById('btnLogout');
  if (lb) lb.style.display = '';
}
function rqShowAuthError(msg) {
  const e = document.getElementById('rqAuthErr');
  if (!e) return;
  e.textContent = msg;
  e.classList.add('visible');
}
function rqClearAuthError() {
  const e = document.getElementById('rqAuthErr');
  if (e) { e.textContent = ''; e.classList.remove('visible'); }
}

// Google OAuth uses the existing Supabase Auth identity; no new application account is created here.
// Supabase returns an implicit-flow token fragment to this same page.
function rqSignInWithGoogle() {
  rqClearAuthError();
  try {
    const redirectTo = location.origin + location.pathname;
    const url = SB_URL + '/auth/v1/authorize?provider=google&redirect_to=' + encodeURIComponent(redirectTo);
    location.assign(url);
  } catch (e) { rqShowAuthError('Unable to start Google sign-in: ' + e.message); }
}
window.rqSignInWithGoogle = rqSignInWithGoogle;
const rqGoogleBtn = document.getElementById('rqGoogleAuthBtn');
if (rqGoogleBtn) rqGoogleBtn.addEventListener('click', rqSignInWithGoogle);

function rqConsumeOAuthCallback() {
  const hash = location.hash || '';
  if (!/(?:^#|&)access_token=/.test(hash) && !/(?:^#|&)error=/.test(hash)) return false;
  const p = new URLSearchParams(hash.slice(1));
  const token = p.get('access_token'), refresh = p.get('refresh_token');
  // Remove credentials from address bar and browser history immediately.
  history.replaceState(null, '', location.pathname + location.search);
  if (!token || !refresh) {
    rqShowAuthError(p.get('error_description') || p.get('error') || 'Google sign-in did not return a session.');
    return false;
  }
  rqSetAuth({
    access_token: token,
    refresh_token: refresh,
    expires_at: Math.floor(Date.now() / 1000) + (Number(p.get('expires_in')) || 3600),
    user: null
  });
  // A successful OAuth return must not silently switch to an offline session.
  try { localStorage.removeItem('spc_local_only_enabled'); localStorage.removeItem('spc_cloud_paused'); } catch (_) {}
  window.SPC_LOCAL_ONLY = false;
  window.SPC_SUPABASE_OFFLINE = false;
  return true;
}

async function rqDoLogin() {
  rqClearAuthError();
  const emailEl = document.getElementById('rqAuthEmail');
  const passEl  = document.getElementById('rqAuthPass');
  const btn     = document.getElementById('rqAuthBtn');
  const email   = (emailEl && emailEl.value || '').trim();
  const pass    = passEl && passEl.value || '';
  if (!email || !pass) {
    rqShowAuthError('Email and password are required.');
    return;
  }
  if (btn) { btn.disabled = true; btn.textContent = 'Signing in…'; }
  try {
    const res = await fetch(SB_URL + '/auth/v1/token?grant_type=password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'apikey': SB_KEY },
      body: JSON.stringify({ email, password: pass })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = data.error_description || data.msg || data.message || ('Login failed (' + res.status + ')');
      rqShowAuthError(msg);
      if (btn) { btn.disabled = false; btn.textContent = 'Sign In'; }
      return;
    }
    rqSetAuth({
      access_token: data.access_token,
      refresh_token: data.refresh_token,
      expires_at: Math.floor(Date.now() / 1000) + (data.expires_in || 3600),
      user: data.user || null
    });
    if (passEl) passEl.value = '';
    rqHideLogin();
    if (btn) { btn.disabled = false; btn.textContent = 'Sign In'; }
    // Now that we're authed, kick off the normal page bootstrap.
    rqBootstrapAfterAuth();
  } catch (e) {
    rqShowAuthError('Network error: ' + e.message);
    if (btn) { btn.disabled = false; btn.textContent = 'Sign In'; }
  }
}

async function rqLogout() {
  // If there are unsaved changes, try to flush before signing out.
  // (This best-effort save still goes through the user's current token.)
  if (sessionState.currentSessionId && saveGen > lastSavedGen) {
    try { await flushSaveNow(); } catch (e) { /* token may already be expired */ }
  }
  rqClearAuth();
  // Clear loaded session and canvas state
  sessionState.currentSessionId = null;
  document.getElementById('topbarSession').textContent = 'No session loaded';
  state.edges.slice().forEach(removeEdge);
  state.nodes.forEach(n => { if (n.el && n.el.parentNode) n.el.parentNode.removeChild(n.el); });
  state.nodes.clear();
  state.selectedNodes.clear();
  saveGen = lastSavedGen = 0;
  updateEmptyHint && updateEmptyHint();
  setCanvasSavedState('idle');
  rqShowLogin();
}

// Stage 57.1: Login Handler Hotfix
// Explicitly expose auth handlers for inline onclick attributes and bind
// a normal listener as a fallback. The missing frameSelection brace in v1.1
// prevented the script from parsing, which made rqDoLogin undefined.
try {
  window.rqDoLogin = rqDoLogin;
  window.rqLogout = rqLogout;
  window.rqShowLogin = rqShowLogin;
  window.rqHideLogin = rqHideLogin;
  const rqBtn = document.getElementById('rqAuthBtn');
  if (rqBtn && !rqBtn.dataset.rqLoginBound) {
    rqBtn.dataset.rqLoginBound = '1';
    rqBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      rqDoLogin();
    });
  }
} catch (e) {
  console.warn('[auth] global handler export failed:', e);
}

// Submit-on-Enter inside the auth fields

['nf-mode','nf-culture','nf-style','nf-type','nf-tone','nf-count','nf-pasted'].forEach(id => {
  const el = document.getElementById(id);
  if (!el) return;
  const evt = (id === 'nf-pasted' || id === 'nf-count') ? 'input' : 'change';
  el.addEventListener(evt, () => {
    if (id === 'nf-mode') updateNameForgeModeUi();
    if (id === 'nf-style') {
      nameForgeFetchedRoots = [];
      nameForgePinnedRoots = new Set();
      renderNameForgeRootChips();
      const status = document.getElementById('name-forge-root-status');
      if (status) { status.className = ''; status.textContent = 'Style changed. Fetch translations again for this language/style.'; }
    }
    generateNameForgeResults();
  });
});

var nfCollectionSelect = document.getElementById('nf-collection-select');
if (nfCollectionSelect) nfCollectionSelect.addEventListener('change', () => renderNameForgeCollections(nfCollectionSelect.value));

document.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter') return;
  const ov = document.getElementById('rqAuthOverlay');
  if (!ov || ov.style.display === 'none') return;
  const t = e.target;
  if (t && (t.id === 'rqAuthEmail' || t.id === 'rqAuthPass')) {
    e.preventDefault();
    rqDoLogin();
  }
});

// ── CANVAS SAVED INDICATOR (topbar) ──
// Stage 4a wires the visual; 4c will drive it from continuous autosaves.
function setCanvasSavedState(s) {
  const el = document.getElementById('canvas-saved-status');
  if (!el) return;
  el.classList.remove('idle','dirty','saving','saved','error');
  el.classList.add(s === 'local' || s === 'local-pending' ? 'saved' : s === 'local-error' ? 'error' : s);
  el.textContent = ({ idle:'Idle', dirty:'Unsaved', saving:'Saving…', saved:spcUseLocalAutosave() ? 'Saved locally' : 'Saved', error:'Error', local:'Saved locally', 'local-pending':'Saved locally · cloud pending', 'local-error':'Local save failed · export JSON' })[s] || s;
}

// ── BEYOND20 DISPATCH FOUNDATION ──
// Beyond20 is a browser extension that listens for `Beyond20_SendMessage`
// CustomEvents on `document` and routes them to your VTT (Roll20, FoundryVTT,
// etc.). Detection works by listening for the extension's `Beyond20_Loaded`
// announcement event on page load. The status badge in the topbar shows
// whether the extension has been detected and pulses gold each time we
// fire a roll, so DMs get a visual confirmation.
let beyond20Loaded = false;

function b20Send(request) {
  document.dispatchEvent(new CustomEvent('Beyond20_SendMessage', { detail: [request] }));
  // Visual feedback: pulse the topbar badge so the DM sees the dispatch went out.
  const ind = document.getElementById('b20-status');
  if (ind) {
    ind.classList.add('flash');
    setTimeout(() => ind.classList.remove('flash'), 250);
  }
}

// ── BROADCAST FIELD CONTENT (Stage 33) ───────────────────
// Cmd/Ctrl+B from inside a focused field broadcasts the selected text
// (or the entire field content if nothing is selected) to the VTT as a
// chat-message card. Useful for quickly sharing an NPC name, a clue
// snippet, a quest hook line — anything the DM has typed and wants the
// table to see right now without copy-paste-paste.
//
// Card shape:
//   character: { name: <node title>, type: 'Note' }
//   name:      <field label>           (e.g. "Full Name", "Backstory")
//   message:   <selected text or full field value>
//
// Selecting text first lets you broadcast just one paragraph from a
// long Backstory; with no selection, the whole field goes through.
function b20BroadcastField(text, fieldLabel, sourceName) {
  const trimmed = String(text || '').trim();
  if (!trimmed) return false;
  b20Send({
    action: 'roll',
    type: 'chat-message',
    character: {
      name: sourceName || 'Director',
      type: 'Note',
      url: window.location.href,
    },
    roll: 0,
    advantage: 0,
    whisper: 0,
    name: fieldLabel || 'Note',
    message: trimmed,
  });
  return true;
}

// Determine the source-name (sender) for a broadcast originating from a
// given field element. Walks up through the DOM and known scope hints.
function _broadcastSourceName(el) {
  // Mobile single-node view: the node id is in mobileState
  if (typeof mobileState !== 'undefined'
      && document.body.classList.contains('mobile-mode')
      && mobileState.screen === 'node') {
    const id = mobileState.nodeOrder[mobileState.nodeIndex];
    const n = id && state.nodes.get(id);
    if (n && n.title) return n.title;
  }
  // Side-panel context: openNodeId is set when panel is open
  if (typeof openNodeId !== 'undefined' && openNodeId) {
    // Frame nodes have a special prefixed openNodeId
    if (typeof openNodeId === 'string' && openNodeId.startsWith('__frame__')) {
      // Frame-tier node — use the captured frame node's title
      if (typeof spOpenFrameNode !== 'undefined' && spOpenFrameNode && spOpenFrameNode.title) {
        return spOpenFrameNode.title;
      }
    } else {
      const n = state.nodes.get(openNodeId);
      if (n && n.title) return n.title;
    }
  }
  // Canvas card: walk up to find data-node-id
  let cur = el;
  while (cur && cur !== document.body) {
    const nid = cur.dataset && cur.dataset.nodeId;
    if (nid) {
      const n = state.nodes.get(nid);
      if (n && n.title) return n.title;
      break;
    }
    cur = cur.parentElement;
  }
  return 'Director';
}

// Determine the field label for a broadcast originating from el.
function _broadcastFieldLabel(el) {
  if (!el) return 'Note';
  // Title inputs (desktop side-panel + mobile)
  if (el.id === 'spTitle' || el.classList.contains('mob-node-view-title')) return 'Title';
  // Stage 34: table cells — the column header is the most useful label.
  // data-table-cell encodes either "<nodeId>|h|<ci>" (header row) or
  // "<nodeId>|r|<ri>|<ci>" (body row). For body rows we look up the
  // matching column header from the table's data; if the header is
  // empty we fall back to "Column N".
  if (el.dataset && el.dataset.tableCell) {
    const parts = String(el.dataset.tableCell).split('|');
    if (parts[1] === 'h') return 'Column Header';
    if (parts[1] === 'r' && parts.length >= 4) {
      const ci = parseInt(parts[3], 10);
      const nodeId = parts[0];
      const node = state.nodes.get(nodeId);
      const headers = (node && node.table && node.table.headers) || [];
      const h = headers[ci];
      if (h && String(h).trim()) return String(h).trim();
      return 'Column ' + (Number.isFinite(ci) ? (ci + 1) : '?');
    }
    return 'Cell';
  }
  // Form fields with paired <label>
  const wrap = el.closest('.sp-field');
  if (wrap) {
    const lbl = wrap.querySelector('label');
    if (lbl && lbl.textContent) return lbl.textContent.trim();
  }
  // Fallback to the data-field-key (capitalized) if no label found
  if (el.dataset && el.dataset.fieldKey) {
    return el.dataset.fieldKey
      .replace(/_/g, ' ')
      .replace(/\b\w/g, c => c.toUpperCase());
  }
  return 'Note';
}

// Brief gold flash on the broadcast source element so the DM sees
// confirmation that Cmd+B fired (paired with the existing Beyond20
// badge pulse from b20Send).
function _broadcastFlash(el) {
  if (!el) return;
  const prevBg = el.style.backgroundColor;
  const prevTransition = el.style.transition;
  el.style.transition = 'background-color 0.15s';
  el.style.backgroundColor = 'rgba(184,134,11,0.35)';
  setTimeout(() => {
    el.style.backgroundColor = prevBg;
    setTimeout(() => { el.style.transition = prevTransition; }, 200);
  }, 200);
}

// Decide whether `el` is a broadcast-eligible target. We deliberately
// scope this narrowly so unrelated inputs (search box, login form,
// session-picker filters, etc.) don't accidentally broadcast on Cmd+B.
function _broadcastEligible(el) {
  if (!el || el === document.body) return false;
  if (el.dataset && el.dataset.fieldKey) return true;
  // Stage 34: table cells (body and header) broadcast their cell content
  // with the column header as the broadcast label.
  if (el.dataset && el.dataset.tableCell) return true;
  if (el.id === 'spTitle') return true;
  if (el.classList && el.classList.contains('mob-node-view-title')) return true;
  return false;
}


['nf-mode','nf-culture','nf-style','nf-type','nf-tone','nf-count','nf-pasted'].forEach(id => {
  const el = document.getElementById(id);
  if (!el) return;
  const evt = (id === 'nf-pasted' || id === 'nf-count') ? 'input' : 'change';
  el.addEventListener(evt, () => {
    if (id === 'nf-mode') updateNameForgeModeUi();
    if (id === 'nf-style') {
      nameForgeFetchedRoots = [];
      nameForgePinnedRoots = new Set();
      renderNameForgeRootChips();
      const status = document.getElementById('name-forge-root-status');
      if (status) { status.className = ''; status.textContent = 'Style changed. Fetch translations again for this language/style.'; }
    }
    generateNameForgeResults();
  });
});

var nfCollectionSelect = document.getElementById('nf-collection-select');
if (nfCollectionSelect) nfCollectionSelect.addEventListener('change', () => renderNameForgeCollections(nfCollectionSelect.value));

document.addEventListener('keydown', (e) => {
  // Cmd+B (mac) or Ctrl+B (other) — but NOT when other modifiers like
  // Alt/Shift are held (those combos belong to OS / browser shortcuts).
  if (e.key !== 'b' && e.key !== 'B') return;
  if (!(e.metaKey || e.ctrlKey)) return;
  if (e.altKey) return;
  const el = document.activeElement;
  if (!_broadcastEligible(el)) return;
  // Pull either the selected text (for inputs/textareas) or the whole value
  let text = '';
  if (typeof el.selectionStart === 'number'
      && typeof el.selectionEnd === 'number'
      && el.selectionStart !== el.selectionEnd) {
    text = String(el.value || '').slice(el.selectionStart, el.selectionEnd);
  } else {
    text = String(el.value || '');
  }
  if (!text.trim()) return;   // empty field → no-op
  e.preventDefault();
  e.stopPropagation();
  const sent = b20BroadcastField(
    text,
    _broadcastFieldLabel(el),
    _broadcastSourceName(el)
  );
  if (sent) _broadcastFlash(el);
});

// Modifier-key helper: maps a click MouseEvent to the Beyond20 RollType value.
// Beyond20's `RollType` enum (src/common/settings.js):
//   NORMAL              = 0
//   DOUBLE              = 1   (always roll twice — NOT advantage)
//   QUERY               = 2   (pop a dialog — NOT disadvantage)
//   ADVANTAGE           = 3   ← what we want for Shift
//   DISADVANTAGE        = 4   ← what we want for Alt
//   THRICE              = 5
//   SUPER_ADVANTAGE     = 6
//   SUPER_DISADVANTAGE  = 7
//
// Earlier versions of this helper used 1/2 (which the classic planner had);
// 1 happened to render visually similar to advantage on most VTTs because
// "roll twice" overlaps with what advantage looks like, but it's not
// mechanically "take the higher" — and 2 was actually QUERY, which would
// silently expect a dialog answer.
//
// If both Shift and Alt are held, advantage wins (matches most VTT conventions).
function _advFromEvent(e) {
  if (!e) return 0;
  if (e.shiftKey) return 3;   // RollType.ADVANTAGE
  if (e.altKey)   return 4;   // RollType.DISADVANTAGE
  return 0;                   // RollType.NORMAL
}
function setB20Status(active) {
  const ind = document.getElementById('b20-status');
  if (!ind) return;
  ind.classList.toggle('active', !!active);
  const lbl = ind.querySelector('.b20-label');
  if (lbl) lbl.textContent = active ? 'Beyond20 ✓' : 'Beyond20?';
}
document.addEventListener('Beyond20_Loaded', () => {
  beyond20Loaded = true;
  setB20Status(true);
});

// ── ROLL TYPE BUILDERS ──
// Wrappers that assemble the Beyond20 request shape for each roll category.
// Ported from classic v0.4.0 with no semantic changes — Beyond20's request
// schema is what it is and matching it bit-for-bit is the safest path.

// Build a minimal "monster character" envelope. Beyond20 needs this for its
// chat-card formatting; the abilities array can be flat 10s if we don't
// know the real stats — Beyond20 uses it for tooltip data, not for math.
function b20MakeMonsterChar(name, cr, ac, hp) {
  return {
    name: name,
    type: 'Monster',
    url: window.location.href,
    cr: cr || '',
    ac: ac || '',
    hp: hp || '',
    abilities: [
      ['Strength','STR','10','+0'],['Dexterity','DEX','10','+0'],
      ['Constitution','CON','10','+0'],['Intelligence','INT','10','+0'],
      ['Wisdom','WIS','10','+0'],['Charisma','CHA','10','+0']
    ],
    saves: {}, skills: {}
  };
}

// Monster melee/ranged attack (to-hit + damage in one card).
//   atk = { name, toHit, damages:['1d6+3'], damageTypes:['slashing'],
//           critDamages?, critDamageTypes?, attackType?, reach?, range? }
//   advantage = 0 | 1 | 2 (passed to Beyond20)
function b20RollMonsterAttack(monsterName, cr, ac, hp, atk, advantage) {
  const toHitNum = typeof atk.toHit === 'string'
    ? parseFloat(atk.toHit.replace('+','')) || 0
    : (atk.toHit || 0);
  const toHitStr = (toHitNum >= 0 ? '+' : '') + toHitNum;

  b20Send({
    action: 'roll',
    type: 'attack',
    character: b20MakeMonsterChar(monsterName, cr, ac, hp),
    roll: '1d20' + toHitStr,
    advantage: advantage || 0,
    whisper: 0,
    name: atk.name,
    description: atk.description || '',
    'to-hit': toHitStr,
    damages: atk.damages || ['1d6'],
    'damage-types': atk.damageTypes || ['damage'],
    'critical-damages': atk.critDamages || atk.damages || ['1d6'],
    'critical-damage-types': atk.critDamageTypes || atk.damageTypes || ['damage'],
    rollAttack: true,
    rollDamage: true,
    rollCritical: false,
    'critical-limit': 20,
    'attack-source': 'action',
    'attack-type': atk.attackType || 'Melee',
    reach: atk.reach || '',
    range: atk.range || ''
  });
}

// Strip the standard 5e save-or-damage boilerplate sentence(s) from an
// action's prose, leaving only the imagery/geometry. Beyond20's damage
// card already shows `Save: DEX DC 11` and the rolled damage in its
// native banner — when the prose also restates "Each creature must make
// a DC 11 Dex saving throw, taking 10 (1d6) acid damage on a failed save…"
// it's pure duplication.
//
// Heuristic: a sentence is "save mechanics" if it matches any of these:
//   1. Contains both a DC reference AND a save mention
//      (the canonical "Each creature must make a DC X save" sentence)
//   2. Contains "on a failed save" or "on a successful save"
//      (the followup "takes Xd6 on a failed save" sentence)
//   3. Contains both a dice formula (NdN) AND any save mention
//      (rare fallback for unusual phrasings)
// Everything else (imagery, geometry, prerequisites) is kept.
//
// If stripping leaves <12 chars, returns the original (defensive: don't
// drop everything for unusual prose where the WHOLE description was
// mechanical, e.g. some bare-bones SRD entries — better to send the
// duplication than nothing).
function stripSaveBoilerplate(text) {
  if (!text) return '';
  const sentences = String(text).match(/[^.!?]+[.!?]+|[^.!?]+$/g) || [text];
  const isMechanicsSentence = (s) => {
    const lower = s.toLowerCase();
    const hasDC = /\bdc\s*\d+\b/i.test(s);
    const hasSave = /(saving throw|\bsave\b)/i.test(lower);
    const hasFailedSucceeded = /\bon a (failed|successful) save\b/i.test(lower);
    const hasDice = /\b\d+d\d+\b/i.test(s);
    return (hasDC && hasSave) || hasFailedSucceeded || (hasDice && hasSave);
  };
  const kept = sentences
    .filter(s => !isMechanicsSentence(s))
    .map(s => s.trim())
    .filter(Boolean);
  const stripped = kept.join(' ').trim();
  if (stripped.length < 12) return String(text).trim();
  return stripped;
}

// Substitute the source monster's name in action prose with the displayed
// (overridden) name. Stage 38: when a DM has skinned an Ankheg group as
// "Null Maw", the action's `desc` field still contains the literal source
// text "The ankheg spits acid in a line that is 30 feet long…" — that
// reads wrong on the VTT card alongside the renamed action button. This
// helper rewrites whole-word matches (case-insensitive) so the prose
// also reads "The Null Maw spits…".
//
// Behavior:
//   • Whole-word match only (\b…\b) so "ankheg" doesn't match within
//     other words. Catches plurals/possessives ("ankhegs", "ankheg's").
//   • Override name substituted verbatim — keeps DM's chosen casing.
//     A sentence-start "The ankheg…" becomes "The Null Maw…" which
//     reads correctly because the leading cap is on "The".
//   • If source/display names match (no override), returns the prose
//     untouched. Same if either is missing.
//   • Multi-word source names work via regex escaping ("Adult Red
//     Dragon" → "Old Wyrm").
function _substituteMonsterName(prose, sourceName, displayName) {
  if (!prose) return '';
  if (!sourceName || !displayName) return prose;
  // Strip any flavor prefix from displayName ("D Drum-bellied — Null Maw"
  // → "Null Maw") so prose reads cleanly without the per-instance
  // descriptor baked into every sentence.
  let cleanDisplay = String(displayName);
  const emIdx = cleanDisplay.indexOf(' — ');
  if (emIdx >= 0) cleanDisplay = cleanDisplay.slice(emIdx + 3);
  cleanDisplay = cleanDisplay.trim();
  if (!cleanDisplay) return prose;
  if (cleanDisplay.toLowerCase() === String(sourceName).trim().toLowerCase()) return prose;
  // Escape regex metacharacters in the source name (defensive — most
  // monster names are plain words but "Demon Lord" or hypothetical
  // names with parentheses could break a naive RegExp constructor).
  const esc = String(sourceName).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // Match the source name + optional plural / possessive suffix.
  // \b at the start anchors to a word boundary (so "Ankheg" doesn't
  // match within "Ankheglet"). The suffix group is optional.
  const re = new RegExp('\\b' + esc + "(s|'s|s')?\\b", 'gi');
  return String(prose).replace(re, (match, suffix) => {
    // Re-attach plural/possessive suffix to the override name so
    // grammar still flows ("ankhegs" → "Null Maws", "ankheg's" → "Null Maw's").
    return cleanDisplay + (suffix || '');
  });
}

// renders each as its own card. Long messages get split into chunks that
// fit a single chat bubble (~250 chars) at sentence boundaries when
// possible, so chat doesn't visually clip.
//
// Returns the number of chunks queued so callers can compute timing.
function b20SendFlavor(monsterName, cr, ac, hp, abilityName, message, baseDelayMs) {
  if (!message || !String(message).trim()) return 0;
  const chunks = chunkFlavorMessage(String(message).trim(), 250);
  const delay  = (typeof baseDelayMs === 'number') ? baseDelayMs : 0;
  chunks.forEach((chunk, i) => {
    setTimeout(() => {
      b20Send({
        action: 'roll',
        type: 'chat-message',
        character: b20MakeMonsterChar(monsterName, cr, ac, hp),
        roll: 0,
        advantage: 0,
        whisper: 0,
        name: abilityName || 'Ability',
        message: chunk,
      });
    }, delay + i * 300);
  });
  return chunks.length;
}

// Split a long flavor message into chunks no longer than `softMax` chars.
// Splits on sentence boundaries first; falls back to word boundaries when a
// sentence is itself longer than the soft cap. Each chunk is trimmed.
function chunkFlavorMessage(text, softMax) {
  if (!text) return [];
  if (text.length <= softMax) return [text];
  // Split into sentence-ish units. Keep terminators with the sentence.
  const sentences = text.match(/[^.!?]+[.!?]+|[^.!?]+$/g) || [text];
  const chunks = [];
  let buf = '';
  sentences.forEach(s => {
    s = s.trim();
    if (!s) return;
    if (s.length > softMax) {
      // The sentence itself is too long; flush whatever we have, then
      // word-split this sentence.
      if (buf) { chunks.push(buf.trim()); buf = ''; }
      const words = s.split(/\s+/);
      let part = '';
      words.forEach(w => {
        if ((part + ' ' + w).trim().length > softMax) {
          if (part) chunks.push(part.trim());
          part = w;
        } else {
          part = (part ? part + ' ' : '') + w;
        }
      });
      if (part) buf = part;     // carry the tail into the next iteration
      return;
    }
    if ((buf + ' ' + s).trim().length > softMax) {
      chunks.push(buf.trim());
      buf = s;
    } else {
      buf = (buf ? buf + ' ' : '') + s;
    }
  });
  if (buf) chunks.push(buf.trim());
  return chunks;
}

// Monster save-or-damage ability (breath weapon, AoE blast, etc.).
// Beyond20's `attack` card with `save-ability` + `save-dc` already renders
// a native banner showing `Save: DEX DC 11` plus the rolled damage and a
// collapsible expansion. We used to also emit a separate `chat-message`
// card announcing "DC X DEX saving throw or take Yd6 …" before this — but
// that card was purely redundant with the damage card's native save
// banner, producing visual clutter in the VTT. Stage 27: removed. Now
// just one card per save-or-damage ability.
function b20RollMonsterSave(monsterName, cr, ac, hp, abilityName, saveAbility, saveDC, damageFormula, damageType) {
  // Accept both the original scalar form and the newer multi-damage array
  // form used by NPC overrides. Beyond20 expects flat arrays for damages
  // and damage-types; passing arrays into the old scalar wrapper produced
  // nested arrays like damages:[['8d8']], which can make the mechanical
  // card fail while the later flavor card still appears.
  const damages = Array.isArray(damageFormula)
    ? damageFormula.filter(Boolean)
    : [damageFormula || '2d6'];

  const damageTypes = Array.isArray(damageType)
    ? damageType.filter(Boolean)
    : [damageType || 'damage'];

  while (damageTypes.length < damages.length) {
    damageTypes.push('damage');
  }

  b20Send({
    action: 'roll',
    type: 'attack',
    character: b20MakeMonsterChar(monsterName, cr, ac, hp),
    roll: damages[0] || '2d6',
    advantage: 0,
    whisper: 0,
    name: abilityName + ' Damage',
    description: 'DC ' + saveDC + ' ' + saveAbility + ' save for half',
    'to-hit': '0',
    damages: damages,
    'damage-types': damageTypes,
    'critical-damages': [],
    'critical-damage-types': [],
    rollAttack: false,
    rollDamage: true,
    rollCritical: false,
    'attack-source': 'action',
    'attack-type': 'Melee',
    'save-ability': saveAbility,
    'save-dc': saveDC
  });
}

// Stage 46: Cast a spell from a monster card. Picks a B20 card shape
// based on the spell's mechanics:
//   - attack-roll spell (msak / rsak)             → attack card with prose folded in
//   - save-or-damage spell (save_ability + damage) → save-damage card + flavor card
//   - damage-only spell    (damage, no attack/save) → damage card with prose folded in
//   - save-only spell      (save, no damage)        → chat-message card (DC + prose)
//   - utility spell        (no mechanics)           → chat-message card (prose)
//
// Stage 46 (revised): folds the spell metadata + prose INTO the
// mechanical card's `description` instead of firing a separate preamble
// chat-message. Mirrors the action-attack pattern and avoids the
// "two cards per cast" visual chatter that the first cut produced.
function b20RollMonsterSpell(monsterName, cr, ac, hp, spell, attachRef, spellSaveDc, spellAttackBonus, advantage) {
  if (!spell) return;

  // ── Build the prose body shared across card shapes ──────────────
  // Header line: usage + level/school + casting-time/range/duration/components,
  // followed by description and (if present) higher-levels rider.
  const lvlLabel = spell.level === 0 ? 'Cantrip'
                  : 'Level ' + spell.level + (spell.ritual ? ' · Ritual' : '');
  const metaParts = [];
  if (spell.school)        metaParts.push(spell.school[0].toUpperCase() + spell.school.slice(1));
  if (spell.casting_time)  metaParts.push('CT: ' + spell.casting_time);
  if (spell.range)         metaParts.push('Range: ' + spell.range);
  if (spell.duration)      metaParts.push(spell.duration);
  if (spell.components)    metaParts.push(spell.components);
  const headerLine = '*' + lvlLabel
                   + (metaParts.length ? ' — ' + metaParts.join(' · ') : '')
                   + '*';
  const proseBody = (spell.description || '').trim();
  const higher = spell.higher_levels
    ? '\n\n**At Higher Levels:** ' + spell.higher_levels
    : '';
  const usage = (attachRef && attachRef.usage)
    ? '*Usage: ' + attachRef.usage + '* · ' : '';
  // The full prose used as the `description` field on attack/damage cards.
  // For save-or-damage we use the cleaner "stripped" form (strip standard
  // 5e save boilerplate sentences) so the save card body doesn't restate
  // what the save banner is already showing.
  const fullProse = usage + headerLine + (proseBody ? '\n\n' + proseBody : '') + higher;
  const strippedProse = (() => {
    const stripped = stripSaveBoilerplate(proseBody || '');
    if (stripped.length < 12) return ''; // too little left to justify the card
    return usage + headerLine + (stripped ? '\n\n' + stripped : '') + higher;
  })();

  // ── Branch on mechanics ────────────────────────────────────────
  const actionType = (spell.attack_type || '').toLowerCase();
  const hasAttack  = actionType === 'msak' || actionType === 'rsak'
                  || actionType === 'mwak' || actionType === 'rwak';
  const hasDamage  = !!spell.damage;
  const hasSave    = !!spell.save_ability;
  const isMelee    = actionType === 'msak' || actionType === 'mwak';

  if (hasAttack) {
    // Spell attack: ONE attack card with prose in the body. If there's no
    // damage component, suppress the damage roll entirely (B20 will skip
    // the damage row when damages is empty AND rollDamage is false).
    const bonusStr = spellAttackBonus
      ? (String(spellAttackBonus).startsWith('+') || String(spellAttackBonus).startsWith('-')
          ? String(spellAttackBonus)
          : '+' + spellAttackBonus)
      : '+0';
    const damages = [];
    const dmgTypes = [];
    if (hasDamage) {
      damages.push(spell.damage);
      dmgTypes.push(spell.damage_type || 'damage');
    }
    if (spell.extra) {
      damages.push(spell.extra);
      dmgTypes.push(spell.extra_type || 'damage');
    }
    b20Send({
      action: 'roll',
      type: 'attack',
      character: b20MakeMonsterChar(monsterName, cr, ac, hp),
      roll: '1d20' + bonusStr,
      advantage: advantage || 0,
      whisper: 0,
      name: spell.name,
      description: fullProse,
      'to-hit': bonusStr,
      damages: damages,
      'damage-types': dmgTypes,
      'critical-damages': damages,
      'critical-damage-types': dmgTypes,
      rollAttack: true,
      rollDamage: damages.length > 0,
      rollCritical: false,
      'critical-limit': 20,
      'attack-source': 'spell',
      'attack-type': isMelee ? 'Melee' : 'Ranged',
      reach: isMelee ? '5 ft.' : '',
      range: !isMelee ? (spell.range || '') : '',
    });
    return;
  }

  if (hasSave && hasDamage && spellSaveDc) {
    // Save-or-damage spell. Emits the save-damage card + a separate
    // flavor card (matching the action save-or-damage pattern). The
    // save card body is small, so the flavor card carries the prose.
    b20RollMonsterSave(
      monsterName, cr, ac, hp,
      spell.name,
      spell.save_ability,
      spellSaveDc,
      spell.damage,
      spell.damage_type || 'damage'
    );
    // Flavor card with prose. Skip if stripping cleared everything.
    if (strippedProse) {
      setTimeout(() => {
        b20Send({
          action: 'roll',
          type: 'chat-message',
          character: { name: monsterName, type: 'Monster', url: window.location.href },
          roll: 0,
          advantage: 0,
          whisper: 0,
          name: '🪄 ' + spell.name,
          message: strippedProse,
        });
      }, 300);
    }
    // Extra damage rider (rare — Acid Arrow's split damage etc.)
    if (spell.extra) {
      setTimeout(() => {
        b20Send({
          action: 'roll',
          type: 'custom',
          character: b20MakeMonsterChar(monsterName, cr, ac, hp),
          roll: spell.extra,
          advantage: 0,
          whisper: 0,
          name: spell.name + ' (extra)',
          description: spell.extra_type || '',
          modifier: spell.extra,
        });
      }, 600);
    }
    return;
  }

  if (hasDamage && !hasSave) {
    // Damage-only spell (eg Magic Missile, which auto-hits). Single
    // damage card with the prose in the description.
    b20Send({
      action: 'roll',
      type: 'attack',
      character: b20MakeMonsterChar(monsterName, cr, ac, hp),
      roll: spell.damage,
      advantage: 0,
      whisper: 0,
      name: spell.name,
      description: fullProse,
      'to-hit': '0',
      damages: [spell.damage],
      'damage-types': [spell.damage_type || 'damage'],
      'critical-damages': [],
      'critical-damage-types': [],
      rollAttack: false,
      rollDamage: true,
      rollCritical: false,
      'attack-source': 'spell',
      'attack-type': isMelee ? 'Melee' : 'Ranged',
    });
    return;
  }

  if (hasSave && !hasDamage && spellSaveDc) {
    // Save only (eg Hold Person, Sleep). Single chat-message card with
    // the save call-out prepended to the prose.
    const saveLine = '🎯 **DC ' + spellSaveDc + ' ' + spell.save_ability + ' saving throw**';
    b20Send({
      action: 'roll',
      type: 'chat-message',
      character: { name: monsterName, type: 'Monster', url: window.location.href },
      roll: 0,
      advantage: 0,
      whisper: 0,
      name: '🪄 ' + spell.name,
      message: saveLine + '\n\n' + fullProse,
    });
    return;
  }

  // Utility spell with no mechanics (Detect Magic, Light, Mage Hand…) —
  // single chat-message card with the prose.
  b20Send({
    action: 'roll',
    type: 'chat-message',
    character: { name: monsterName, type: 'Monster', url: window.location.href },
    roll: 0,
    advantage: 0,
    whisper: 0,
    name: '🪄 ' + spell.name,
    message: fullProse,
  });
}

// Trap damage roll — simpler shape, no character envelope needed.
function b20RollTrapDamage(trapName, formula, damageType) {
  b20Send({
    action: 'roll',
    type: 'custom',
    character: { name: trapName, type: 'Trap', url: window.location.href },
    roll: formula,
    advantage: 0,
    whisper: 0,
    name: trapName + ' Damage',
    description: (damageType || '') + ' damage',
    modifier: formula
  });
}

// Generic labeled roll — used by roll tables. The 1d20/d6/etc. result
// is dispatched as a custom roll so it shows in Beyond20 alongside the
// usual chat traffic. `advantage` is one of 'normal'/'advantage'/
// 'disadvantage' from _advFromEvent; we map to Beyond20's 0/1/2.
function b20RollGeneric(sourceName, formula, descriptor, advantage) {
  const advNum = advantage === 'advantage' ? 1 : advantage === 'disadvantage' ? 2 : 0;
  b20Send({
    action: 'roll',
    type: 'custom',
    character: { name: sourceName, type: 'Roll', url: window.location.href },
    roll: formula,
    advantage: advNum,
    whisper: 0,
    name: sourceName + (descriptor ? ' — ' + descriptor : ''),
    description: descriptor || 'Roll table',
    modifier: formula
  });
}

// Player-facing saving throw prompt (env hazards, magical surges).
// Beyond20 routes this as "the GM is asking the players to roll a save".
function b20RollSavingThrow(sourceName, ability, dc) {
  b20Send({
    action: 'roll',
    type: 'saving-throw',
    character: { name: sourceName, type: 'Hazard', url: window.location.href },
    roll: '1d20',
    advantage: 0,
    whisper: 0,
    name: ability + ' Saving Throw',
    description: dc != null ? ('DC ' + dc) : '',
    ability: ability,
    modifier: 0,
    proficiency: 'None',
    'save-ability': ability,
    'save-dc': dc != null ? dc : ''
  });
}

// Player-facing skill check prompt (perception, investigation, etc.).
// `skillName` is the human label that shows in chat ("Perception",
// "Investigation"); `ability` is the SCORE abbreviation (WIS, INT, ...)
// — Beyond20 maps that to the right modifier on the player's sheet.
function b20RollSkillCheck(sourceName, skillName, ability, dc) {
  b20Send({
    action: 'roll',
    type: 'skill',
    character: { name: sourceName, type: 'Hazard', url: window.location.href },
    roll: '1d20',
    advantage: 0,
    whisper: 0,
    name: skillName + (dc != null ? ' DC ' + dc : ''),
    description: dc != null ? ('DC ' + dc) : '',
    skill: skillName,
    ability: ability,
    modifier: 0,
    proficiency: 'None'
  });
}

// Free-form custom roll — for ad-hoc dice formulas (e.g. surge tables).
function b20RollCustom(sourceName, label, formula, description) {
  b20Send({
    action: 'roll',
    type: 'custom',
    character: { name: sourceName, type: 'Effect', url: window.location.href },
    roll: formula,
    advantage: 0,
    whisper: 0,
    name: label,
    description: description || '',
    modifier: formula
  });
}

// Monster ability check (clicking an ability score — e.g. Athletics, Stealth).
// Beyond20 has an "ability" type for these.
function b20RollMonsterAbility(monsterName, cr, ac, hp, ability, modifier, advantage) {
  const modStr = (modifier >= 0 ? '+' : '') + modifier;
  b20Send({
    action: 'roll',
    type: 'ability',
    character: b20MakeMonsterChar(monsterName, cr, ac, hp),
    roll: '1d20' + modStr,
    advantage: advantage || 0,
    whisper: 0,
    name: ability + ' Check',
    description: '',
    ability: ability,
    modifier: modifier
  });
}

// Monster saving throw (clicking a save row on the monster's mini-statblock).
function b20RollMonsterSavingThrow(monsterName, cr, ac, hp, ability, modifier, proficient, advantage) {
  const modStr = (modifier >= 0 ? '+' : '') + modifier;
  b20Send({
    action: 'roll',
    type: 'saving-throw',
    character: b20MakeMonsterChar(monsterName, cr, ac, hp),
    roll: '1d20' + modStr,
    advantage: advantage || 0,
    whisper: 0,
    name: ability + ' Saving Throw',
    description: '',
    ability: ability,
    modifier: modifier,
    proficiency: proficient ? 'Proficient' : 'None',
    'save-ability': ability
  });
}

// Roll N saves at once (horde save — the ×N multiplier on the peek card).
// Beyond20 doesn't have a native "horde" mode, so we send N independent
// save dispatches, slightly staggered so Beyond20 / VTT can render each
// one as its own chat card.
function b20RollHordeSaves(monsterName, cr, ac, hp, ability, modifier, proficient, n, dc, advantage) {
  const modStr = (modifier >= 0 ? '+' : '') + modifier;
  for (let i = 0; i < n; i++) {
    setTimeout(() => {
      b20Send({
        action: 'roll',
        type: 'saving-throw',
        character: b20MakeMonsterChar(monsterName + ' #' + (i + 1), cr, ac, hp),
        roll: '1d20' + modStr,
        advantage: advantage || 0,
        whisper: 0,
        name: ability + ' Save vs DC ' + (dc != null ? dc : '?') + ' (' + (i+1) + '/' + n + ')',
        description: dc != null ? ('DC ' + dc) : '',
        ability: ability,
        modifier: modifier,
        proficiency: proficient ? 'Proficient' : 'None',
        'save-ability': ability,
        'save-dc': dc != null ? dc : ''
      });
    }, i * 220);   // 220ms stagger so cards arrive in order
  }
}

// ── AUTOSAVE STATE MACHINE ──
// Generation counters protect against stale-response races. Every dirty event
// bumps `saveGen`. When a save kicks off, it captures the current saveGen as
// `inFlightGen`. On success, `lastSavedGen = inFlightGen`; we only flip the
// status to 'saved' if no further changes happened in the meantime.
let saveGen        = 0;
let inFlightGen    = 0;
let lastSavedGen   = 0;
let saveTimer4c    = null;     // debounce timer
let savePending    = false;    // true if a save fired while one was in flight
let sessionLoadFailed = false;
let loadingSession = false;    // suppress markDirty during deserialization
const AUTOSAVE_DEBOUNCE_MS = 600;
let spcLocalSavedStamp = null;
let spcLocalSavePromise = null;

function spcLocalStamp() {
  return String(sessionState.currentSessionId) + ':' +
    [saveGen, sessionState.arcSaveGen, sessionState.campaignSaveGen].join(':');
}
function spcLocalSaveLabel() {
  return spcCloudGuard.blocked ? 'local-pending' : 'local';
}
function spcScheduleLocalSnapshot() {
  if (loadingSession || sessionLoadFailed || !sessionState.currentSessionId) return;
  if (saveTimer4c != null) clearTimeout(saveTimer4c);
  saveTimer4c = setTimeout(attemptAutosave, AUTOSAVE_DEBOUNCE_MS);
}
async function spcWriteLocalSnapshot(serialized, serializedGen) {
  if (loadingSession || sessionLoadFailed || !sessionState.currentSessionId) return false;
  if (spcLocalSavePromise) {
    if (!(await spcLocalSavePromise)) return false;
    return spcWriteLocalSnapshot(serialized, serializedGen);
  }
  if (spcLocalSavedStamp === spcLocalStamp()) {
    setCanvasSavedState(spcLocalSaveLabel());
    return true;
  }
  const sid = String(sessionState.currentSessionId);
  setCanvasSavedState('saving');
  spcLocalSavePromise = (async () => {
    try {
      const blocks = serialized && serializedGen === saveGen ? serialized : serializeCanvas();
      const stamp = spcLocalStamp();
      let backupKey;
      if (spcCloudGuard.blocked) {
        if (!spcGuardBackupKey || !spcGuardBackupKey.startsWith(SPC_OFFLINE_BACKUP_PREFIX + 'guard:' + sid + ':')) {
          spcGuardBackupKey = SPC_OFFLINE_BACKUP_PREFIX + 'guard:' + sid + ':' +
            (window.crypto?.randomUUID?.() || Date.now() + '-' + Math.random().toString(36).slice(2));
        }
        backupKey = spcGuardBackupKey;
      }
      if (!(await saveOfflineSessionSnapshot(spcCloudGuard.blocked ? 'cloud_guard' : 'local_only_autosave', blocks, backupKey))) {
        throw new Error('No session snapshot was saved.');
      }
      if (backupKey) {
        try { sessionStorage.setItem(SPC_GUARD_RESUME_KEY, backupKey); } catch (_) {}
      }
      spcLocalSavedStamp = stamp;
      const row = sessionState.sessions.find(s => String(s.id) === sid);
      if (row) row.blocks = blocks;
      if (String(sessionState.currentSessionId) === sid) {
        setCanvasSavedState(stamp === spcLocalStamp() ? spcLocalSaveLabel() : 'dirty');
      }
      return true;
    } catch (e) {
      if (saveTimer4c != null) { clearTimeout(saveTimer4c); saveTimer4c = null; }
      window.SPC_OFFLINE_SAVE_BLOCKED = true;
      setCanvasSavedState('local-error');
      console.warn('Local snapshot failed:', e && e.message ? e.message : e);
      return false;
    }
  })();
  try { return await spcLocalSavePromise; }
  finally { spcLocalSavePromise = null; }
}

let encounterFocusIdleSave = null;
function _scheduleEncounterFocusAutosave() {
  // Combat interaction must stay responsive. serializeCanvas() can be costly on
  // very large sessions, so while Encounter Focus is active we only serialize
  // when the browser reports idle time. Exiting focus forces a normal save.
  if (encounterFocusIdleSave != null) {
    if (typeof cancelIdleCallback === 'function') cancelIdleCallback(encounterFocusIdleSave);
    else clearTimeout(encounterFocusIdleSave);
    encounterFocusIdleSave = null;
  }
  const run = () => {
    encounterFocusIdleSave = null;
    if (!inEncounterFocusMode) return;
    attemptAutosave();
  };
  if (typeof requestIdleCallback === 'function') {
    // No timeout on purpose: sustained scrolling/clicking stays smooth; the
    // forced flush on focus exit guarantees persistence before canvas resumes.
    encounterFocusIdleSave = requestIdleCallback(run);
  } else {
    // Safari fallback: use a deliberately long quiet-period debounce.
    encounterFocusIdleSave = setTimeout(run, 8000);
  }
}

function markDirty() {
  if (loadingSession || sessionLoadFailed) return;
  if (!sessionState.currentSessionId) return;   // nothing to save into
  saveGen++;
  setCanvasSavedState('dirty');
  if (saveTimer4c) clearTimeout(saveTimer4c);
  saveTimer4c = null;
  if (spcUseLocalAutosave()) { spcScheduleLocalSnapshot(); return; }
  if (inEncounterFocusMode) {
    _scheduleEncounterFocusAutosave();
    return;
  }
  saveTimer4c = setTimeout(attemptAutosave, AUTOSAVE_DEBOUNCE_MS);
}

async function attemptAutosave() {
  saveTimer4c = null;
  if (loadingSession || sessionLoadFailed) return;
  if (!sessionState.currentSessionId) return;
  if (spcUseLocalAutosave()) return spcWriteLocalSnapshot();
  if (saveGen === lastSavedGen) return;        // nothing to do

  // Only one save in flight at a time. Anything that comes in during a
  // save will bump saveGen; when this save returns we'll see the gap and
  // schedule another.
  if (inFlightGen !== 0) {
    savePending = true;
    return;
  }

  inFlightGen = saveGen;
  setCanvasSavedState('saving');
  let payload;
  const generation = inFlightGen;
  try {
    payload = serializeCanvas();
    await sbFetch('sessions?id=eq.' + sessionState.currentSessionId, {
      method: 'PATCH',
      prefer: 'return=minimal',
      body: JSON.stringify({ blocks: payload }),
    });
    // Success: cache the saved row data
    const row = sessionState.sessions.find(s => String(s.id) === String(sessionState.currentSessionId));
    if (row) row.blocks = payload;
    lastSavedGen = inFlightGen;
    inFlightGen = 0;
    if (spcUseLocalAutosave()) return spcWriteLocalSnapshot(payload, generation);
    if (saveGen === lastSavedGen) {
      setCanvasSavedState('saved');
    } else {
      // More changes arrived while we were saving — we'll flush them next.
      setCanvasSavedState('dirty');
    }
  } catch (e) {
    inFlightGen = 0;
    setCanvasSavedState('error');
    console.warn('Autosave failed:', e && e.message ? e.message : e);

    if (spcUseLocalAutosave()) {
      savePending = false;
      if (saveTimer4c != null) { clearTimeout(saveTimer4c); saveTimer4c = null; }
      return spcWriteLocalSnapshot(payload, generation);
    }
    // Online mode: retain a browser-local rescue copy if possible, but await
    // the async operation so a rejected backup cannot become an uncaught
    // promise. Reuse the payload already serialized for this save attempt.
    try {
      const rescuePayload = payload || null;
      await saveOfflineSessionSnapshot('autosave_failed', rescuePayload);
    } catch (backupErr) {
      console.warn('Offline rescue snapshot failed:', backupErr && backupErr.message ? backupErr.message : backupErr);
    }

    if (!spcCloudEnabled() || spcCloudGuard.blocked) { savePending=false; return; }
    // Remote failures may be transient, so preserve the existing slow retry.
    const retryMs = window.SPC_SUPABASE_OFFLINE ? 30000 : 2500;
    setTimeout(() => {
      if (saveGen > lastSavedGen && !saveTimer4c) {
        saveTimer4c = setTimeout(attemptAutosave, AUTOSAVE_DEBOUNCE_MS);
      }
    }, retryMs);
    savePending = false;
    return;
  }
  // If a save got queued while we were running, fire it now.
  if (savePending) {
    savePending = false;
    setTimeout(attemptAutosave, 50);
  }
}

// Synchronous flush — used by Save button and Save & Close. Cancels any
// pending debounce, fires immediately. Returns the awaitable.
async function flushSaveNow() {
  if (saveTimer4c) { clearTimeout(saveTimer4c); saveTimer4c = null; }
  if (spcUseLocalAutosave()) return spcWriteLocalSnapshot();
  // If something is already in-flight, wait briefly and try again.
  if (inFlightGen !== 0) {
    await new Promise(r => setTimeout(r, 100));
  }
  return attemptAutosave();
}

// beforeunload — warn if there's unsaved work.
window.addEventListener('beforeunload', (e) => {
  if (sessionState.currentSessionId && saveGen > lastSavedGen) {
    e.preventDefault();
    e.returnValue = '';   // Modern browsers ignore the message but require a truthy returnValue
    return '';
  }
});

// ── SESSION STATE ──
const sessionState = {
  campaigns: [],   // [{id,name,system,blocks}]
  arcs: [],        // [{id,campaign_id,title}]
  sessions: [],    // [{id,arc_id,campaign_id,title,session_date,blocks,...}]
  currentSessionId: null,
  canvasGroups: [],       // Stage 58: per-session named groups of canvas node ids
  activeCanvasGroupId: '',
  runSections: [],
  // Campaign-scope tracking. The current session belongs to one campaign;
  // we cache that campaign's full blocks JSONB here so the left frame can
  // render across sessions without re-fetching. Edits write back via PATCH
  // through saveCampaignBlocksDirty().
  currentCampaignId: null,
  campaignBlocks: { nodes: [], collections: [], edges: [] },
  // Per-session view-state for the campaign frame. Sets of IDs so toggling
  // is O(1). Repopulated from sessions.blocks.frame_view on session load,
  // serialized back on save.
  diminishedNodeIds:       new Set(),
  diminishedCollectionIds: new Set(),
  // ── ARC TIER (Stage 6b) ────────────────────────────────
  // Same shape as the campaign tier but scoped to the session's arc.
  // sessions.arc_id ties one session to one arc; that arc's `blocks`
  // JSONB holds these nodes/collections.
  currentArcId: null,
  arcBlocks: { nodes: [], collections: [], edges: [] },
  arcSaveGen: 0,
  arcLastSavedGen: 0,
  arcSaveTimer: null,
  arcSaveInFlight: false,
  // Diminish state for arc tier — separate from campaign so a node can be
  // diminished in one tier and prominent in the other (rare but possible
  // if a campaign-figure is also referenced via an arc-figure shadow).
  diminishedArcNodeIds:       new Set(),
  diminishedArcCollectionIds: new Set(),
  campaignSaveGen: 0,
  campaignLastSavedGen: 0,
  campaignSaveTimer: null,
  campaignSaveInFlight: false,
};

// ── PICKER FETCH ──
async function loadCampaignsAndArcsAndSessions() {
  const [campsR, arcsR, sessR] = await Promise.allSettled([
    sbFetch('campaigns?select=id,name,system,blocks&order=name.asc'),
    sbFetch('arcs?select=id,campaign_id,name,parent_arc_id,sort_order,blocks&order=campaign_id.asc,parent_arc_id.asc,sort_order.asc'),
    sbFetch('sessions?select=id,campaign_id,arc_id,title,session_date,status,sort_order&order=campaign_id.asc,sort_order.asc'),
  ]);
  const errors = [];
  if (campsR.status === 'fulfilled') sessionState.campaigns = campsR.value || [];
  else { sessionState.campaigns = []; errors.push('campaigns: ' + campsR.reason.message); }
  if (arcsR.status  === 'fulfilled') sessionState.arcs = arcsR.value || [];
  else { sessionState.arcs = []; errors.push('arcs: ' + arcsR.reason.message); }
  if (sessR.status  === 'fulfilled') sessionState.sessions = sessR.value || [];
  else { sessionState.sessions = []; errors.push('sessions: ' + sessR.reason.message); }
  sessionState._errors = errors;
  // Stage 31: if mobile mode is active and the picker screen is showing
  // (likely a freshly-authenticated mobile user staring at "No campaigns
  // yet"), trigger a re-render now that data has loaded. Guarded so we
  // don't crash on early calls before the mobile module is defined.
  if (document.body.classList.contains('mobile-mode')
      && typeof mobileState !== 'undefined'
      && mobileState.screen === 'sessions'
      && typeof renderMobileScreen === 'function') {
    renderMobileScreen();
  }
}

// ── PICKER UI ──
const sessionPicker = document.getElementById('session-picker');
const pickerBody    = document.getElementById('spPickerBody');

async function openSessionPicker() {
  // If no session is loaded yet, hide the close button — user must pick.
  const closeBtn = document.getElementById('spCloseBtn');
  if (closeBtn) closeBtn.style.display = sessionState.currentSessionId ? '' : 'none';
  sessionPicker.classList.add('open');
  pickerBody.innerHTML = '<div class="sp-empty">Loading…</div>';
  await loadCampaignsAndArcsAndSessions();
  renderSessionPicker();
}
function closeSessionPicker() {
  sessionPicker.classList.remove('open');
}

// ── WRAP-SESSION MODAL ────────────────────────────────────
// Wrap Session now assumes continuity: every session-scope node currently
// on the canvas is carried forward into the next session. Campaign/arc nodes
// are not duplicated because their tier already makes them visible beyond
// this session. The DM's post-session notes are saved separately for calendar
// display and also materialized as a node on the session being wrapped.
function openWrapSessionModal() {
  if (!sessionState.currentSessionId) {
    alert('Open a session first.');
    return;
  }
  renderWrapModalList();
  const notes = document.getElementById('wrapSessionNotes');
  if (notes) notes.value = '';
  document.getElementById('wrap-modal').classList.add('open');
}

function closeWrapSessionModal() {
  document.getElementById('wrap-modal').classList.remove('open');
}

function _wrapSuggestNextSessionTitle() {
  const cur = (sessionState.sessions || []).find(s => String(s.id) === String(sessionState.currentSessionId));
  const curTitle = (cur && cur.title) ? String(cur.title) : 'Next Session';
  const m = curTitle.match(/^(.*?)(\d+)(.*)$/);
  if (m) return (m[1] || '') + (parseInt(m[2], 10) + 1) + (m[3] || '');
  return curTitle.replace(/\s*$/,'') + ' — Next';
}

function renderWrapModalList() {
  const list = document.getElementById('wrap-modal-list');
  if (!list) return;
  const sessionNodes = Array.from(state.nodes.values()).filter(n => !n.scope || n.scope === 'session');
  const persistentNodes = Array.from(state.nodes.values()).filter(n => n.scope === 'campaign' || n.scope === 'arc');
  const suggestedTitle = _wrapSuggestNextSessionTitle();
  const today = new Date().toISOString().slice(0, 10);
  list.innerHTML = `
    <div class="wrap-summary-card">
      <div class="wrap-summary-line"><b>${sessionNodes.length}</b> session node${sessionNodes.length === 1 ? '' : 's'} will be copied forward into a <b>new session</b>.</div>
      <div class="wrap-summary-line muted"><b>${persistentNodes.length}</b> campaign/arc node${persistentNodes.length === 1 ? '' : 's'} already persist beyond this session and will not be duplicated.</div>
    </div>
    <label class="wrap-notes-label" for="wrapNextSessionTitle">Create Next Session</label>
    <div class="wrap-next-session-grid">
      <input id="wrapNextSessionTitle" class="wrap-next-session-input" type="text" value="${escAttr(suggestedTitle)}" placeholder="Next session title">
      <input id="wrapNextSessionDate" class="wrap-next-session-input" type="date" value="${escAttr(today)}">
    </div>
    <div class="wrap-summary-card muted small">Wrap Session now creates a fresh next-session row instead of guessing from older existing sessions. Nodes are copied into the new row after it is created.</div>
    <label class="wrap-notes-label" for="wrapSessionNotes">DM Post-Session Narrative / Notes</label>
    <textarea id="wrapSessionNotes" class="wrap-notes-box" rows="8" placeholder="What happened, what changed, unresolved hooks, table context, reminders for next time…"></textarea>
    <div class="wrap-summary-card muted small">
      These notes will be saved to dedicated post-session note fields, rendered as a node on this session, and displayed in the Campaign Calendar after the Supabase columns below are added.
    </div>`;
}

function findWrapNextSessionRow() {
  const cur = (sessionState.sessions || []).find(s => String(s.id) === String(sessionState.currentSessionId));
  if (!cur) return null;
  const sameCampaign = (sessionState.sessions || [])
    .filter(s => String(s.campaign_id) === String(cur.campaign_id) && String(s.id) !== String(cur.id));
  const curSort = Number.isFinite(Number(cur.sort_order)) ? Number(cur.sort_order) : null;
  const after = sameCampaign.filter(s => {
    if (curSort !== null && Number.isFinite(Number(s.sort_order))) return Number(s.sort_order) > curSort;
    if (cur.session_date && s.session_date && s.session_date !== cur.session_date) return s.session_date > cur.session_date;
    return Number(s.id) > Number(cur.id);
  });
  after.sort((a,b) => {
    const as = Number.isFinite(Number(a.sort_order)) ? Number(a.sort_order) : 999999;
    const bs = Number.isFinite(Number(b.sort_order)) ? Number(b.sort_order) : 999999;
    if (as !== bs) return as - bs;
    const ad = a.session_date || '', bd = b.session_date || '';
    if (ad !== bd) return ad.localeCompare(bd);
    return Number(a.id) - Number(b.id);
  });
  return after[0] || null;
}

async function createWrapNextSessionRow(opts = {}) {
  const cur = (sessionState.sessions || []).find(s => String(s.id) === String(sessionState.currentSessionId));
  if (!cur || !cur.campaign_id) throw new Error('Current session is missing campaign_id.');
  const sameCampaign = (sessionState.sessions || []).filter(s => String(s.campaign_id) === String(cur.campaign_id));
  const maxSort = sameCampaign.reduce((max, s) => {
    const n = Number(s.sort_order);
    return Number.isFinite(n) ? Math.max(max, n) : max;
  }, 0);
  const title = String(opts.title || '').trim() || _wrapSuggestNextSessionTitle();
  const sessionDate = String(opts.session_date || '').trim() || new Date().toISOString().slice(0, 10);
  const result = await sbFetch('sessions', {
    method: 'POST',
    prefer: 'return=representation',
    body: JSON.stringify({
      campaign_id: cur.campaign_id,
      arc_id: cur.arc_id || null,
      title,
      session_date: sessionDate,
      status: 'Planning',
      blocks: { format: 'canvas', version: 1, nodes: [], edges: [], view: { x: 0, y: 0, zoom: 1 } },
      sort_order: maxSort + 1,
    }),
  });
  const row = Array.isArray(result) ? result[0] : result;
  if (!row || row.id == null) throw new Error('Server returned no next-session row.');
  sessionState.sessions.push(row);
  return row;
}

function makeWrapNodeSnapshot(n, idMap) {
  const fields = n.fields ? JSON.parse(JSON.stringify(n.fields)) : {};
  if (Array.isArray(fields.monsters)) {
    fields.monsters = fields.monsters.map(m => {
      if (m && m._editingAction) { const clean = { ...m }; delete clean._editingAction; return clean; }
      return m;
    });
  }
  if (fields.skin && fields.skin._editingAction) {
    fields.skin = { ...fields.skin };
    delete fields.skin._editingAction;
  }
  const rec = {
    id: idMap.get(n.id),
    type: n.type,
    x: n.x,
    y: n.y,
    title: n.title,
    summary: n.summary || '',
    fields,
    collapsed: !!n.collapsed,
  };
  if (n.table) rec.table = { headers: Array.isArray(n.table.headers) ? [...n.table.headers] : [], rows: Array.isArray(n.table.rows) ? n.table.rows.map(r => Array.isArray(r) ? [...r] : []) : [] };
  if (n.brainstorm) rec.brainstorm = { items: Array.isArray(n.brainstorm.items) ? n.brainstorm.items.map(s => String(s || '')) : [] }; if (n.brainstorm && n.brainstorm.group_id) rec.brainstorm.group_id = n.brainstorm.group_id;
  if (n.image) rec.image = cloneImagePayloadForSessionCopy(n, idMap);
  return rec;
}

function buildWrapCarryForwardPayload() {
  const nodesToCopy = Array.from(state.nodes.values()).filter(n => !n.scope || n.scope === 'session');
  const sourceIds = new Set(nodesToCopy.map(n => n.id));
  const idMap = new Map();
  nodesToCopy.forEach(n => idMap.set(n.id, 'n' + (nodeIdSeq++)));
  const nodes = nodesToCopy.map(n => {
    const snap = makeWrapNodeSnapshot(n, idMap);
    if (snap && snap.type === 'image' && snap.image && typeof snap.image.dataUrl === 'string' && snap.image.dataUrl.length > 100000) {
      snap.image = { ...snap.image, dataUrl: '' };
    }
    return snap;
  });
  const edges = state.edges.filter(e => edgeIsCopyableSessionInterior(e, sourceIds)).map(e => ({
    id: 'e' + Date.now() + Math.random().toString(36).slice(2, 8),
    from_node: remapCopiedEndpointForSessionCopy(e.from, sourceIds, idMap),
    to_node: remapCopiedEndpointForSessionCopy(e.to, sourceIds, idMap),
    from_anchor: (e.from && e.from.anchor) || 'pin',
    to_anchor: (e.to && e.to.anchor) || 'pin',
    dir: e.dir || 'forward',
    label: e.label || '',
  })).filter(e => e.from_node && e.to_node);

  // v1.3.64: Name Forge collection tab visual refresh; saved-name edits now use an in-app modal.
  // v1.3.66: Session picker nested arcs open when they contain sessions; opening child arcs also opens ancestors for mobile tap safety.
  // v1.3.60: Canvas Groups are saved in session.blocks.canvas_groups and
  // reference node ids. Since Wrap Session gives copied nodes new ids, group
  // membership must be carried forward through the same source→destination
  // idMap used for nodes and edges. Groups with no copied session nodes are
  // dropped; mixed groups keep the copied session-node members only.
  const canvas_groups = (Array.isArray(sessionState.canvasGroups) ? sessionState.canvasGroups : [])
    .map(g => {
      const mappedIds = (Array.isArray(g.node_ids) ? g.node_ids : [])
        .map(id => idMap.get(String(id)) || idMap.get(id))
        .filter(Boolean);
      return {
        id: 'grp_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8),
        name: String(g.name || 'Untitled Group'),
        node_ids: [...new Set(mappedIds.map(String))],
        created_at: new Date().toISOString(),
      };
    })
    .filter(g => g.node_ids.length);

  const active_canvas_group_id = (() => {
    const oldActive = String(sessionState.activeCanvasGroupId || '');
    if (!oldActive) return '';
    const old = (sessionState.canvasGroups || []).find(g => String(g.id) === oldActive);
    if (!old) return '';
    const found = canvas_groups.find(g => g.name === String(old.name || 'Untitled Group'));
    return found ? found.id : '';
  })();

  return { nodes, edges, canvas_groups, active_canvas_group_id, idMap,
    run_sections: copyRunSections(idMap),
  };
}

function _rqNodeRepairSignature(n) {
  if (!n || typeof n !== 'object') return '';
  return [n.type || '', n.title || '', n.summary || '', Math.round(Number(n.x) || 0), Math.round(Number(n.y) || 0)].join('¦');
}

async function _rqFindSessionForGroupRepair(ref) {
  const raw = String(ref == null ? '' : ref).trim();
  if (!raw) return null;
  const select = 'id,campaign_id,arc_id,title,session_date,status,blocks,sort_order';

  // First try exact database id.
  let rows = await sbFetch('sessions?id=eq.' + encodeURIComponent(raw) + '&select=' + select).catch(() => []);
  if (Array.isArray(rows) && rows[0]) return rows[0];

  // Then try common visible-label/title patterns: 129, Session 129, session 129.
  const candidates = [raw];
  if (/^\d+$/.test(raw)) {
    candidates.push('Session ' + raw, 'session ' + raw, 'Session #' + raw, '#' + raw);
  }
  for (const c of candidates) {
    rows = await sbFetch('sessions?title=eq.' + encodeURIComponent(c) + '&select=' + select + '&limit=1').catch(() => []);
    if (Array.isArray(rows) && rows[0]) return rows[0];
  }

  // Finally, allow a broad title search for visible session numbers.
  if (/^\d+$/.test(raw)) {
    rows = await sbFetch('sessions?title=ilike.' + encodeURIComponent('%' + raw + '%') + '&select=' + select + '&order=created_at.desc&limit=10').catch(() => []);
    if (Array.isArray(rows) && rows.length) {
      const exactish = rows.find(r => new RegExp('(^|\\D)' + raw + '($|\\D)').test(String(r.title || '')));
      return exactish || rows[0];
    }
  }
  return null;
}

function _rqRepairGroupNodeIds(group) {
  if (!group || typeof group !== 'object') return [];
  const raw = Array.isArray(group.node_ids) ? group.node_ids
    : Array.isArray(group.nodeIds) ? group.nodeIds
    : Array.isArray(group.nodes) ? group.nodes
    : [];
  return raw.map(v => typeof v === 'object' ? (v.id || v.node_id || v.nodeId) : v).filter(v => v != null && v !== '').map(String);
}

function _rqSessionBlocksFromRow(row) {
  return row && row.blocks && typeof row.blocks === 'object' ? row.blocks : {};
}

async function rqRepairCanvasGroupsBetweenSessions(sourceSessionRef, destSessionRef) {
  const src = await _rqFindSessionForGroupRepair(sourceSessionRef);
  const dst = await _rqFindSessionForGroupRepair(destSessionRef);
  if (!src || !dst) {
    throw new Error('Could not find both source and destination sessions. Tried database id first, then visible title patterns like "Session 129". Source found: ' + !!src + '; destination found: ' + !!dst + '.');
  }

  const srcBlocks = _rqSessionBlocksFromRow(src);
  const dstBlocks = _rqSessionBlocksFromRow(dst);
  const srcNodes = Array.isArray(srcBlocks.nodes) ? srcBlocks.nodes : [];
  const dstNodes = Array.isArray(dstBlocks.nodes) ? dstBlocks.nodes : [];
  const srcGroups = Array.isArray(srcBlocks.canvas_groups) ? srcBlocks.canvas_groups : [];
  if (!srcGroups.length) {
    throw new Error('Source session "' + (src.title || src.id) + '" has no canvas_groups in blocks.canvas_groups.');
  }

  const dstBySig = new Map();
  dstNodes.forEach(n => {
    const sig = _rqNodeRepairSignature(n);
    if (sig && !dstBySig.has(sig)) dstBySig.set(sig, n.id);
  });

  // Also index by title/type as a forgiving fallback when copied nodes were nudged or re-laid out.
  const dstByLooseSig = new Map();
  dstNodes.forEach(n => {
    const sig = [n.type || '', n.title || '', n.summary || ''].join('¦');
    if (sig && !dstByLooseSig.has(sig)) dstByLooseSig.set(sig, n.id);
  });

  const srcToDst = new Map();
  srcNodes.forEach(n => {
    const strictSig = _rqNodeRepairSignature(n);
    const looseSig = [n.type || '', n.title || '', n.summary || ''].join('¦');
    const match = (strictSig && dstBySig.get(strictSig)) || (looseSig && dstByLooseSig.get(looseSig));
    if (match) srcToDst.set(String(n.id), String(match));
  });

  const repairedGroups = srcGroups.map(g => {
    const ids = _rqRepairGroupNodeIds(g)
      .map(id => srcToDst.get(String(id)))
      .filter(Boolean);
    return {
      ...g,
      id: 'grp_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8),
      node_ids: [...new Set(ids)],
      created_at: new Date().toISOString(),
      repaired_from_group_id: g.id || null,
      repaired_from_session_id: src.id,
    };
  }).filter(g => Array.isArray(g.node_ids) && g.node_ids.length);

  if (!repairedGroups.length) {
    throw new Error('Found source groups, but could not match any source grouped nodes to copied destination nodes. Matched nodes: ' + srcToDst.size + '.');
  }

  const patched = {
    ...dstBlocks,
    canvas_groups: repairedGroups,
    active_canvas_group_id: repairedGroups[0]?.id || ''
  };
  await sbFetch('sessions?id=eq.' + encodeURIComponent(dst.id), {
    method: 'PATCH', prefer: 'return=minimal',
    body: JSON.stringify({ blocks: patched }),
  });
  return {
    source: src.title || src.id,
    source_id: src.id,
    destination: dst.title || dst.id,
    destination_id: dst.id,
    groups: repairedGroups.length,
    matchedNodes: srcToDst.size
  };
}
window.rqRepairCanvasGroupsBetweenSessions = rqRepairCanvasGroupsBetweenSessions;
window.repairCanvasGroupsBetweenSessions = rqRepairCanvasGroupsBetweenSessions;
window.rqRepairGroups = rqRepairCanvasGroupsBetweenSessions;
console.info('[RQ] Canvas group repair helper loaded. Try: rqRepairCanvasGroupsBetweenSessions(128, 129). It now accepts database ids or visible session numbers/titles.');

function addWrapNotesNode(notes) {
  const clean = String(notes || '').trim();
  if (!clean) return null;
  const centerX = Math.round((-VIEW.x + (window.innerWidth * 0.5)) / (VIEW.zoom || 1));
  const centerY = Math.round((-VIEW.y + (window.innerHeight * 0.5)) / (VIEW.zoom || 1));
  const node = createNode({
    x: centerX - 160,
    y: centerY - 120,
    type: 'scene',
    title: 'Post-Session Notes',
    summary: clean.slice(0, 220),
  });
  node.fields = {
    ...(node.fields || {}),
    location: 'Session Wrap',
    description: clean,
    notes: clean,
  };
  if (node.el) node.el.innerHTML = (typeof rqSafeRenderNodeFace === 'function' ? rqSafeRenderNodeFace(node) : renderNodeFace(node));
  return node;
}

async function saveWrapPostSessionNotes(notes) {
  const clean = String(notes || '').trim();
  if (!clean) return;
  const cid = sessionState.currentSessionId;
  const cur = (sessionState.sessions || []).find(s => String(s.id) === String(cid));
  const nowIso = new Date().toISOString();

  // Dedicated session columns. Requires SQL below.
  try {
    await sbFetch('sessions?id=eq.' + encodeURIComponent(cid), {
      method: 'PATCH', prefer: 'return=minimal',
      body: JSON.stringify({ post_session_notes: clean, wrapped_at: nowIso }),
    });
    if (cur) { cur.post_session_notes = clean; cur.wrapped_at = nowIso; }
  } catch (e) {
    console.warn('Post-session note save to sessions failed:', e.message);
  }

  // Dedicated calendar row columns. Requires SQL below. Non-fatal because
  // older databases will not have rq_session_times.session_id yet.
  try {
    const existing = await sbFetch('rq_session_times?session_id=eq.' + encodeURIComponent(cid) + '&select=id&limit=1');
    if (existing && existing.length) {
      await sbFetch('rq_session_times?id=eq.' + encodeURIComponent(existing[0].id), {
        method: 'PATCH', prefer: 'return=minimal',
        body: JSON.stringify({ post_session_notes: clean, session_id: cid }),
      });
    } else if (cur) {
      await sbFetch('rq_session_times', {
        method: 'POST', prefer: 'return=minimal',
        body: JSON.stringify({
          session_id: cid,
          arc_id: cur.arc_id || null,
          title: cur.title || 'Session',
          post_session_notes: clean,
          tags: [],
          time_breakdown: {},
        }),
      });
    }
  } catch (e) {
    console.warn('Post-session note save to campaign calendar failed:', e.message);
  }
}

async function applyWrapSessionPromotions() {
  const cid = sessionState.currentSessionId;
  if (!cid) return;
  const btn = document.querySelector('#wrap-modal-foot button.primary');
  if (btn) { btn.disabled = true; btn.textContent = 'Wrapping…'; }
  try {
    const notesEl = document.getElementById('wrapSessionNotes');
    const notes = notesEl ? notesEl.value : '';

    // Add notes to the session being wrapped before cloning forward, so the
    // note remains historical and does not automatically appear next session.
    addWrapNotesNode(notes);
    markDirty();
    await flushSaveNow();
    await saveWrapPostSessionNotes(notes);

    const nextTitleEl = document.getElementById('wrapNextSessionTitle');
    const nextDateEl = document.getElementById('wrapNextSessionDate');
    const next = await createWrapNextSessionRow({
      title: nextTitleEl ? nextTitleEl.value : '',
      session_date: nextDateEl ? nextDateEl.value : '',
    });

    const carry = buildWrapCarryForwardPayload();
    const rows = await sbFetch('sessions?id=eq.' + encodeURIComponent(next.id) + '&select=*');
    if (!rows || !rows.length) throw new Error('Next session not found in database.');
    const destRow = rows[0];
    const destBlocks = (destRow.blocks && typeof destRow.blocks === 'object') ? destRow.blocks : {};
    const nextBlocks = {
      ...destBlocks,
      format: 'canvas',
      version: 1,
      nodes: [...(Array.isArray(destBlocks.nodes) ? destBlocks.nodes : []), ...carry.nodes],
      edges: [...(Array.isArray(destBlocks.edges) ? destBlocks.edges : []), ...carry.edges],
      canvas_groups: [...(Array.isArray(destBlocks.canvas_groups) ? destBlocks.canvas_groups : []), ...carry.canvas_groups],
      active_canvas_group_id: carry.active_canvas_group_id || destBlocks.active_canvas_group_id || '',
      run_sections: [...readRunSections(destBlocks.run_sections), ...carry.run_sections],
    };
    await sbFetch('sessions?id=eq.' + encodeURIComponent(next.id), {
      method: 'PATCH', prefer: 'return=minimal',
      body: JSON.stringify({ blocks: nextBlocks }),
    });
    next.blocks = nextBlocks;

    closeWrapSessionModal();
    if (typeof showToast === 'function') {
      showToast('🎁 Wrapped session: carried ' + carry.nodes.length + ' node' + (carry.nodes.length === 1 ? '' : 's') + ' into "' + (next.title || 'Next Session') + '".');
    }
  } catch (err) {
    alert('Wrap Session failed: ' + (err && err.message ? err.message : String(err)));
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = 'Wrap Session'; }
  }
}

// ── COLLECTION MANAGER MODAL ─────────────────────────────
// In-progress UI state: which collection is awaiting delete confirmation,
// and which member's move-to popover is currently open.
let cmConfirmingDeleteId = null;
let cmMovePopoverNodeId  = null;
// Which tier is the modal currently editing? 'campaign' or 'arc'. Set
// before opening the modal; consulted by every render/wire function.
let cmActiveTier = 'campaign';

// Tier-aware accessors — return the right blocks struct + meta based on
// cmActiveTier. The rest of the manager code reads from these so the same
// implementation handles both campaign and arc.
function cmTierBlocks() {
  return cmActiveTier === 'arc' ? sessionState.arcBlocks : sessionState.campaignBlocks;
}
function cmTierMarkDirty() {
  if (cmActiveTier === 'arc') markArcDirty();
  else                        markCampaignDirty();
}
function cmTierRenderFrame() {
  if (cmActiveTier === 'arc') renderArcFrame();
  else                        renderCampaignFrame();
}
function cmTierSetCollection(nodeId, collId) {
  if (cmActiveTier === 'arc') setArcNodeCollection(nodeId, collId);
  else                        setNodeCollection(nodeId, collId);
}
function cmTierRemoveFromCollections(nodeId) {
  if (cmActiveTier === 'arc') removeArcNodeFromAllCollections(nodeId);
  else                        removeNodeFromAllCollections(nodeId);
}
function cmTierEdgePrefix() {
  return cmActiveTier === 'arc' ? 'arccol:' : 'col:';
}
function cmTierTitle() {
  return cmActiveTier === 'arc' ? 'Manage Arc Collections' : 'Manage Collections';
}
function cmTierBlurb() {
  return cmActiveTier === 'arc'
    ? 'Rename, delete, or shuffle members between arc collections. Deleted collections release their members back to the uncollected pool.'
    : 'Rename, delete, or shuffle members between collections. Deleted collections release their members back to the uncollected pool.';
}

function openCollectionManagerModal() {
  if (!sessionState.currentCampaignId) {
    alert('Open a session first.');
    return;
  }
  cmActiveTier = 'campaign';
  cmConfirmingDeleteId = null;
  cmMovePopoverNodeId  = null;
  // Refresh the modal head/blurb in case the tier just changed
  const head = document.querySelector('#cm-modal-head h3');
  if (head) head.textContent = cmTierTitle();
  const blurb = document.getElementById('cm-modal-blurb');
  if (blurb) blurb.textContent = cmTierBlurb();
  renderCollectionManagerList();
  document.getElementById('cm-modal').classList.add('open');
}

function openArcCollectionManagerModal() {
  if (!sessionState.currentArcId) {
    alert('This session is not assigned to an arc, so there are no arc collections to manage.');
    return;
  }
  cmActiveTier = 'arc';
  cmConfirmingDeleteId = null;
  cmMovePopoverNodeId  = null;
  const head = document.querySelector('#cm-modal-head h3');
  if (head) head.textContent = cmTierTitle();
  const blurb = document.getElementById('cm-modal-blurb');
  if (blurb) blurb.textContent = cmTierBlurb();
  renderCollectionManagerList();
  document.getElementById('cm-modal').classList.add('open');
}

function closeCollectionManagerModal() {
  document.getElementById('cm-modal').classList.remove('open');
}

// Build the modal contents from whichever tier is active (cmActiveTier).
function renderCollectionManagerList() {
  const list = document.getElementById('cm-modal-list');
  if (!list) return;

  const blocks = cmTierBlocks();
  const cols = blocks.collections || [];
  const allNodes = blocks.nodes || [];
  // Map node id → owning collection for quick lookup of "uncollected" nodes
  const inCollectionByNode = {};
  cols.forEach(c => {
    (c.member_node_ids || []).forEach(id => { inCollectionByNode[id] = c.id; });
  });
  const uncollected = allNodes.filter(n => !inCollectionByNode[n.id]);

  // Render each collection panel + a final "Uncollected" panel.
  let html = '';
  cols.forEach(c => {
    const members = (c.member_node_ids || [])
      .map(id => allNodes.find(n => n.id === id))
      .filter(Boolean);
    const confirming = cmConfirmingDeleteId === c.id;
    html += `
      <div class="cm-coll-panel" data-cm-coll="${c.id}">
        <div class="cm-coll-header">
          <span class="cm-coll-title" data-cm-rename="${c.id}">${escHtml(c.title || 'Untitled')}</span>
          <span class="cm-coll-meta">${members.length} item${members.length === 1 ? '' : 's'}</span>
          <button class="cm-coll-action-btn" data-cm-action="rename" data-cm-coll="${c.id}" title="Rename collection (or click the title)">✎ Rename</button>
          <button class="cm-coll-action-btn danger" data-cm-action="delete" data-cm-coll="${c.id}" title="Delete collection (members become uncollected)">✕ Delete</button>
        </div>
        ${confirming ? `
          <div class="cm-confirm-banner">
            Delete <b style="color:var(--gold-pale);">${escHtml(c.title || 'Untitled')}</b>? Members will fall back to uncollected.
            <span class="spacer"></span>
            <button class="cancel" data-cm-action="cancel-delete" data-cm-coll="${c.id}">Cancel</button>
            <button data-cm-action="confirm-delete" data-cm-coll="${c.id}">Delete</button>
          </div>` : ''}
        ${members.length ? `
          <div class="cm-coll-members">
            ${members.map(n => renderCmMemberRow(n, c.id)).join('')}
          </div>
        ` : '<div class="cm-coll-members empty">No members yet — promote nodes via Wrap Session, or use the Move To button on uncollected nodes below.</div>'}
      </div>`;
  });

  // Uncollected panel (always shown for clarity, even if empty)
  html += `
    <div class="cm-coll-panel" id="cm-uncollected-section">
      <div class="cm-coll-header">
        <span class="cm-coll-title">Uncollected</span>
        <span class="cm-coll-meta">${uncollected.length} item${uncollected.length === 1 ? '' : 's'}</span>
      </div>
      ${uncollected.length ? `
        <div class="cm-coll-members">
          ${uncollected.map(n => renderCmMemberRow(n, null)).join('')}
        </div>
      ` : '<div class="cm-coll-members empty">No uncollected nodes — every promoted node belongs to a collection.</div>'}
    </div>`;

  list.innerHTML = html;
  wireCollectionManagerInteractions();
}

function renderCmMemberRow(node, parentCollId) {
  const def = BLOCK_TYPES[node.type] || BLOCK_TYPES.scene;
  // The "remove from collection" × button is only meaningful for nodes that
  // ARE in a collection (parentCollId != null).
  const removeBtn = parentCollId
    ? `<button class="cm-member-btn danger" data-cm-action="remove-from-coll" data-cm-node="${node.id}" data-cm-coll="${parentCollId}" title="Remove from this collection (becomes uncollected)">×</button>`
    : '';
  const popoverOpen = cmMovePopoverNodeId === node.id;
  return `
    <div class="cm-member-row" data-cm-member="${node.id}">
      <span class="cm-member-icon">${def.icon}</span>
      <div>
        <div class="cm-member-title">${escHtml(node.title || def.defaultTitle || 'Node')}</div>
        <div class="cm-member-type">${escHtml(def.label)}</div>
      </div>
      <div class="cm-member-actions">
        <button class="cm-member-btn" data-cm-action="move-to" data-cm-node="${node.id}" title="Move to a different collection">⇪ Move</button>
        ${removeBtn}
        ${popoverOpen ? renderCmMovePopover(node.id, parentCollId) : ''}
      </div>
    </div>`;
}

function renderCmMovePopover(nodeId, currentCollId) {
  const cols = (cmTierBlocks().collections) || [];
  const opts = [];
  opts.push(currentCollId === null
    ? `<button class="cm-move-option current">— Uncollected —</button>`
    : `<button class="cm-move-option" data-cm-move-target="" data-cm-node="${nodeId}">— Uncollected —</button>`);
  cols.forEach(c => {
    if (c.id === currentCollId) {
      opts.push(`<button class="cm-move-option current">${escHtml(c.title || 'Untitled')}</button>`);
    } else {
      opts.push(`<button class="cm-move-option" data-cm-move-target="${c.id}" data-cm-node="${nodeId}">${escHtml(c.title || 'Untitled')}</button>`);
    }
  });
  return `<div class="cm-move-popover">${opts.join('')}</div>`;
}

// Wire all event handlers for the manager modal contents. Called every time
// the list re-renders, since innerHTML rewrites detach the old listeners.
function wireCollectionManagerInteractions() {
  const list = document.getElementById('cm-modal-list');
  if (!list) return;

  // Position any open move-to popover. If the popover would overflow the
  // bottom of the scrolling modal list, flip it to drop UP from the button
  // instead. Run after the DOM is in the layout tree so getBoundingClientRect
  // returns real numbers.
  const popover = list.querySelector('.cm-move-popover');
  if (popover) {
    requestAnimationFrame(() => {
      const popRect  = popover.getBoundingClientRect();
      const listRect = list.getBoundingClientRect();
      // If the popover bottom hangs below the list's visible bottom, flip up.
      // Add a 6px slop for visual breathing room.
      if (popRect.bottom > listRect.bottom - 6) {
        popover.classList.add('flip-up');
      }
    });
  }

  // Inline rename: click on title or the ✎ button
  list.querySelectorAll('[data-cm-rename]').forEach(el => {
    el.addEventListener('click', (e) => { e.stopPropagation(); startRenameInline(el); });
  });

  // Action buttons (rename / delete / cancel-delete / confirm-delete /
  // remove-from-coll / move-to). Reads data-cm-action.
  list.querySelectorAll('button[data-cm-action]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const action = btn.dataset.cmAction;
      const collId = btn.dataset.cmColl;
      const nodeId = btn.dataset.cmNode;

      if (action === 'rename') {
        const titleEl = list.querySelector(`[data-cm-rename="${collId}"]`);
        if (titleEl) startRenameInline(titleEl);
      } else if (action === 'delete') {
        cmConfirmingDeleteId = collId;
        renderCollectionManagerList();
      } else if (action === 'cancel-delete') {
        cmConfirmingDeleteId = null;
        renderCollectionManagerList();
      } else if (action === 'confirm-delete') {
        deleteCollection(collId);
        cmConfirmingDeleteId = null;
        renderCollectionManagerList();
        cmTierRenderFrame();
        redrawEdges();
      } else if (action === 'remove-from-coll') {
        cmTierRemoveFromCollections(nodeId);
        cmTierMarkDirty();
        renderCollectionManagerList();
        cmTierRenderFrame();
        redrawEdges();
      } else if (action === 'move-to') {
        cmMovePopoverNodeId = (cmMovePopoverNodeId === nodeId) ? null : nodeId;
        renderCollectionManagerList();
      }
    });
  });

  // Move-to popover option selection
  list.querySelectorAll('button[data-cm-move-target]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const nodeId = btn.dataset.cmNode;
      const target = btn.dataset.cmMoveTarget;
      cmTierSetCollection(nodeId, target || null);
      cmMovePopoverNodeId = null;
      cmTierMarkDirty();
      renderCollectionManagerList();
      cmTierRenderFrame();
      redrawEdges();
    });
  });

  // Click anywhere else in the list closes the popover (without disrupting
  // other clicks since the action buttons stop propagation).
  list.addEventListener('click', () => {
    if (cmMovePopoverNodeId !== null) {
      cmMovePopoverNodeId = null;
      renderCollectionManagerList();
    }
  });
}

// Inline rename for a collection title — same dblclick-pattern as the
// frame, but invoked on single click here (since the manager modal is
// edit-focused, not browse-focused).
function startRenameInline(titleEl) {
  const collId = titleEl.dataset.cmRename;
  if (!collId) return;
  if (titleEl.contentEditable === 'true') return;
  titleEl.contentEditable = 'true';
  titleEl.focus();
  const range = document.createRange();
  range.selectNodeContents(titleEl);
  const sel = window.getSelection();
  sel.removeAllRanges();
  sel.addRange(range);

  const finish = (commit) => {
    titleEl.contentEditable = 'false';
    titleEl.removeEventListener('blur', onBlur);
    titleEl.removeEventListener('keydown', onKey);
    const c = (cmTierBlocks().collections || []).find(c => c.id === collId);
    if (!c) return;
    if (commit) {
      const newTitle = titleEl.textContent.trim() || 'Untitled';
      if (newTitle !== c.title) {
        c.title = newTitle;
        cmTierMarkDirty();
        renderCollectionManagerList();
        cmTierRenderFrame();
      }
    } else {
      titleEl.textContent = c.title || 'Untitled';
    }
  };
  const onBlur = () => finish(true);
  const onKey = (ev) => {
    if (ev.key === 'Enter')  { ev.preventDefault(); titleEl.blur(); }
    if (ev.key === 'Escape') { ev.preventDefault(); finish(false); titleEl.blur(); }
  };
  titleEl.addEventListener('blur', onBlur);
  titleEl.addEventListener('keydown', onKey);
}

// Delete a collection in the currently-active tier. Members fall back to
// uncollected. Synthetic edges targeting `<prefix>:<id>` are swept.
function deleteCollection(collectionId) {
  if (!collectionId) return;
  const blocks = cmTierBlocks();
  const cols = blocks.collections || [];
  const idx = cols.findIndex(c => c.id === collectionId);
  if (idx < 0) return;
  cols.splice(idx, 1);
  const danglingId = cmTierEdgePrefix() + collectionId;
  const before = state.edges.length;
  state.edges.slice().forEach(e => {
    if (e.from.nodeId === danglingId || e.to.nodeId === danglingId) {
      removeEdge(e);
    }
  });
  if (state.edges.length !== before) markDirty();
  cmTierMarkDirty();
}

function legacyRenderWrapModalList() {
  const list = document.getElementById('wrap-modal-list');
  if (!list) return;

  const rows = [];
  state.nodes.forEach(n => {
    const def = BLOCK_TYPES[n.type] || BLOCK_TYPES.scene;
    rows.push({
      id: n.id, title: n.title, type: n.type, def,
      currentScope: n.scope === 'campaign' ? 'campaign' : n.scope === 'arc' ? 'arc' : 'session',
      location: 'canvas',
    });
  });
  (sessionState.campaignBlocks.nodes || []).forEach(n => {
    if (n.home_session_id === sessionState.currentSessionId) return;
    const def = BLOCK_TYPES[n.type] || BLOCK_TYPES.scene;
    rows.push({
      id: n.id, title: n.title || def.defaultTitle, type: n.type, def,
      currentScope: 'campaign', location: 'frame', home_session_id: n.home_session_id,
    });
  });
  (sessionState.arcBlocks.nodes || []).forEach(n => {
    if (n.home_session_id === sessionState.currentSessionId) return;
    const def = BLOCK_TYPES[n.type] || BLOCK_TYPES.scene;
    rows.push({
      id: n.id, title: n.title || def.defaultTitle, type: n.type, def,
      currentScope: 'arc', location: 'arc-frame', home_session_id: n.home_session_id,
    });
  });

  if (!rows.length) {
    list.innerHTML = '<div id="wrap-modal-empty">No nodes yet — add some scenes, NPCs, or items to the canvas first.</div>';
    return;
  }

  // Campaign collection options
  const campCols = sessionState.campaignBlocks.collections || [];
  const campCollOptions = (selected, enabled) => {
    const opts = [`<option value="" ${selected === '' ? 'selected' : ''}>(no coll.)</option>`];
    campCols.forEach(c => {
      opts.push(`<option value="${c.id}" ${selected === c.id ? 'selected' : ''}>${escHtml(c.title || 'Untitled')}</option>`);
    });
    opts.push(`<option value="__new__">+ New…</option>`);
    return `<select class="wrap-row-coll wrap-row-camp-coll" ${enabled ? '' : 'disabled'}>${opts.join('')}</select>`;
  };
  // Arc collection options
  const arcCols = sessionState.arcBlocks.collections || [];
  const arcAvailable = !!sessionState.currentArcId;
  const arcCollOptions = (selected, enabled) => {
    const opts = [`<option value="" ${selected === '' ? 'selected' : ''}>(no coll.)</option>`];
    arcCols.forEach(c => {
      opts.push(`<option value="${c.id}" ${selected === c.id ? 'selected' : ''}>${escHtml(c.title || 'Untitled')}</option>`);
    });
    opts.push(`<option value="__new__">+ New…</option>`);
    return `<select class="wrap-row-coll wrap-row-arc-coll" ${enabled ? '' : 'disabled'}>${opts.join('')}</select>`;
  };

  list.innerHTML = rows.map(r => {
    const choice     = wrapModalChoices[r.id] || r.currentScope;
    const collChoice = wrapModalCollections[r.id] || '';
    const arcChoice  = wrapModalArcCollections[r.id] || '';
    const homeNote =
      r.location === 'frame'     ? `<span style="font-size:0.65rem;color:var(--steel-pale);margin-left:8px;opacity:0.7;">(in campaign frame)</span>` :
      r.location === 'arc-frame' ? `<span style="font-size:0.65rem;color:var(--steel-pale);margin-left:8px;opacity:0.7;">(in arc frame)</span>` :
      '';
    const campSelEnabled = choice === 'campaign';
    const arcSelEnabled  = choice === 'arc' && arcAvailable;
    const arcLabelDisabled = !arcAvailable;
    return `
      <div class="wrap-row" data-row-id="${r.id}">
        <span class="wrap-row-icon">${r.def.icon}</span>
        <div>
          <span class="wrap-row-title">${escHtml(r.title || r.def.defaultTitle)}</span>
          ${homeNote}
          <div class="wrap-row-type">${escHtml(r.def.label)}</div>
        </div>
        <label class="${choice === 'session' ? 'checked' : ''}">
          <input type="radio" name="wrap-${r.id}" value="session" ${choice === 'session' ? 'checked' : ''}>
          Session
        </label>
        <label class="${choice === 'campaign' ? 'checked' : ''}">
          <input type="radio" name="wrap-${r.id}" value="campaign" ${choice === 'campaign' ? 'checked' : ''}>
          Campaign
        </label>
        ${campCollOptions(collChoice, campSelEnabled)}
        <label class="${choice === 'arc' ? 'checked' : ''}" ${arcLabelDisabled ? 'style="opacity:0.4;cursor:not-allowed;"' : ''}
               title="${arcLabelDisabled ? 'This session is not assigned to an arc' : 'Promote to arc scope'}">
          <input type="radio" name="wrap-${r.id}" value="arc" ${choice === 'arc' ? 'checked' : ''} ${arcLabelDisabled ? 'disabled' : ''}>
          Arc
        </label>
        ${arcCollOptions(arcChoice, arcSelEnabled)}
      </div>`;
  }).join('');

  // Wire radios — also disable opposite-tier select on scope switch
  list.querySelectorAll('input[type="radio"]').forEach(input => {
    input.addEventListener('change', () => {
      const row = input.closest('.wrap-row');
      if (!row) return;
      const id = row.dataset.rowId;
      wrapModalChoices[id] = input.value;
      row.querySelectorAll('label').forEach(l => l.classList.remove('checked'));
      input.closest('label').classList.add('checked');
      const campSel = row.querySelector('select.wrap-row-camp-coll');
      const arcSel  = row.querySelector('select.wrap-row-arc-coll');
      if (campSel) campSel.disabled = input.value !== 'campaign';
      if (arcSel)  arcSel.disabled  = input.value !== 'arc' || !arcAvailable;
    });
  });

  // Campaign-collection dropdown handlers
  list.querySelectorAll('select.wrap-row-camp-coll').forEach(sel => {
    sel.addEventListener('change', () => {
      const row = sel.closest('.wrap-row');
      if (!row) return;
      const id = row.dataset.rowId;
      if (sel.value === '__new__') {
        const title = prompt('New campaign collection name:');
        if (!title || !title.trim()) {
          sel.value = wrapModalCollections[id] || '';
          return;
        }
        const newId = 'col_' + Math.random().toString(36).slice(2, 10);
        sessionState.campaignBlocks.collections = sessionState.campaignBlocks.collections || [];
        sessionState.campaignBlocks.collections.push({
          id: newId, title: title.trim(), member_node_ids: [], collapsed: false,
        });
        wrapModalCollections[id] = newId;
        markCampaignDirty();
        renderWrapModalList();
        return;
      }
      wrapModalCollections[id] = sel.value;
    });
  });

  // Arc-collection dropdown handlers
  list.querySelectorAll('select.wrap-row-arc-coll').forEach(sel => {
    sel.addEventListener('change', () => {
      const row = sel.closest('.wrap-row');
      if (!row) return;
      const id = row.dataset.rowId;
      if (sel.value === '__new__') {
        const title = prompt('New arc collection name:');
        if (!title || !title.trim()) {
          sel.value = wrapModalArcCollections[id] || '';
          return;
        }
        const newId = 'arccol_' + Math.random().toString(36).slice(2, 10);
        sessionState.arcBlocks.collections = sessionState.arcBlocks.collections || [];
        sessionState.arcBlocks.collections.push({
          id: newId, title: title.trim(), member_node_ids: [], collapsed: false,
        });
        wrapModalArcCollections[id] = newId;
        markArcDirty();
        renderWrapModalList();
        return;
      }
      wrapModalArcCollections[id] = sel.value;
    });
  });
}

// Apply the user's promotion choices. For each node:
//   • If new scope === 'campaign' AND not currently in campaignBlocks
//     → promote (move from session.blocks to campaign.blocks; keep
//       home_session_id as currentSessionId)
//   • If new scope === 'session' AND currently in campaignBlocks
//     → demote (remove from campaignBlocks; if it was home-native to this
//       session, restore to canvas; otherwise it returns to the home
//       session's canvas next time that session is opened)
//   • Otherwise no change
function legacyApplyWrapSessionPromotions() {
  const cid = sessionState.currentSessionId;
  if (!cid) return;

  // For each entry in wrapModalChoices we need to figure out the current
  // tier (where the node is now) and the desired tier (newScope), then
  // perform the transition. There are 3×3 = 9 transition combinations,
  // but most reduce to "remove from old tier" + "add to new tier".
  const promotedNow = (id) => {
    // Determine current tier of a node from its presence in state/blocks.
    if (state.nodes.has(id)) {
      const n = state.nodes.get(id);
      return n.scope === 'campaign' ? 'campaign' :
             n.scope === 'arc'      ? 'arc'      : 'session';
    }
    if ((sessionState.campaignBlocks.nodes || []).find(n => n.id === id)) return 'campaign';
    if ((sessionState.arcBlocks.nodes      || []).find(n => n.id === id)) return 'arc';
    return null;
  };

  let changes = 0;

  // Helper: pull a node's data record from wherever it currently is, returning
  // a clean record that can be re-stored into another tier.
  const snapshot = (id) => {
    const cn = state.nodes.get(id);
    if (cn) return {
      id: cn.id, type: cn.type, x: cn.x, y: cn.y,
      title: cn.title, summary: cn.summary || '',
      fields: cn.fields || {},
    };
    const fc = (sessionState.campaignBlocks.nodes || []).find(n => n.id === id);
    if (fc) return {
      id: fc.id, type: fc.type, x: fc.x, y: fc.y,
      title: fc.title, summary: fc.summary || '',
      fields: fc.fields || {},
    };
    const fa = (sessionState.arcBlocks.nodes || []).find(n => n.id === id);
    if (fa) return {
      id: fa.id, type: fa.type, x: fa.x, y: fa.y,
      title: fa.title, summary: fa.summary || '',
      fields: fa.fields || {},
    };
    return null;
  };

  // Helper: home_session_id for a node currently in a frame tier (so we
  // can demote-back-to-home properly).
  const homeOf = (id) => {
    const fc = (sessionState.campaignBlocks.nodes || []).find(n => n.id === id);
    if (fc) return fc.home_session_id;
    const fa = (sessionState.arcBlocks.nodes || []).find(n => n.id === id);
    if (fa) return fa.home_session_id;
    return null;
  };

  // Helper: PATCH another session's blocks to push a demoted record back
  // into its home (only fires for non-home demotes).
  const pushBackToHomeSession = (homeId, record) => {
    if (!homeId || homeId === cid) return;     // home is current — handled by canvas update
    const homeRow = sessionState.sessions.find(s => String(s.id) === String(homeId));
    if (!homeRow) return;
    const blocks = (homeRow.blocks && typeof homeRow.blocks === 'object') ? homeRow.blocks : { nodes: [], edges: [] };
    blocks.nodes = Array.isArray(blocks.nodes) ? blocks.nodes : [];
    blocks.nodes.push(record);
    homeRow.blocks = blocks;
    sbFetch('sessions?id=eq.' + homeId, {
      method: 'PATCH', prefer: 'return=minimal',
      body: JSON.stringify({ blocks }),
    }).catch(e => console.warn('Failed to demote into home session:', e.message));
  };

  Object.entries(wrapModalChoices).forEach(([nodeId, newScope]) => {
    const oldScope = promotedNow(nodeId);
    if (!oldScope) return;
    if (oldScope === newScope) return;     // no-op
    changes++;
    const snap = snapshot(nodeId);
    if (!snap) return;
    const canvasNode = state.nodes.get(nodeId);

    // Remove from current tier
    if (oldScope === 'campaign') {
      sessionState.campaignBlocks.nodes = (sessionState.campaignBlocks.nodes || [])
        .filter(n => n.id !== nodeId);
      removeNodeFromAllCollections(nodeId);
      // If canvas had it as scope=campaign (i.e. home session), demote canvas-side
      if (canvasNode && canvasNode.scope === 'campaign') {
        // We'll re-add to the new tier below; for now, peel off the campaign markers
        delete canvasNode.home_session_id;
        delete canvasNode.promoted_at;
        canvasNode.scope = 'session';
        if (canvasNode.el) canvasNode.el.dataset.scope = 'session';
      }
    } else if (oldScope === 'arc') {
      sessionState.arcBlocks.nodes = (sessionState.arcBlocks.nodes || [])
        .filter(n => n.id !== nodeId);
      removeArcNodeFromAllCollections(nodeId);
      if (canvasNode && canvasNode.scope === 'arc') {
        delete canvasNode.home_session_id;
        delete canvasNode.promoted_at;
        canvasNode.scope = 'session';
        if (canvasNode.el) canvasNode.el.dataset.scope = 'session';
      }
    }

    // Add to destination tier
    const nowIso = new Date().toISOString();
    if (newScope === 'campaign') {
      const record = {
        ...snap, scope: 'campaign',
        home_session_id: oldScope === 'session' ? cid : (homeOf(nodeId) || cid),
        promoted_at: nowIso,
      };
      sessionState.campaignBlocks.nodes.push(record);
      if (canvasNode) {
        canvasNode.scope = 'campaign';
        canvasNode.home_session_id = record.home_session_id;
        canvasNode.promoted_at = record.promoted_at;
        if (canvasNode.el) canvasNode.el.dataset.scope = 'campaign';
      }
    } else if (newScope === 'arc') {
      if (!sessionState.currentArcId) {
        // Disallowed (the radio is disabled when no arc) — defensive
        return;
      }
      const record = {
        ...snap, scope: 'arc',
        home_session_id: oldScope === 'session' ? cid : (homeOf(nodeId) || cid),
        promoted_at: nowIso,
      };
      sessionState.arcBlocks.nodes.push(record);
      if (canvasNode) {
        canvasNode.scope = 'arc';
        canvasNode.home_session_id = record.home_session_id;
        canvasNode.promoted_at = record.promoted_at;
        if (canvasNode.el) canvasNode.el.dataset.scope = 'arc';
      }
    } else if (newScope === 'session') {
      // Demoted all the way back to session-only.
      if (canvasNode) {
        // Already on canvas — scope is now 'session' from the peel-off above
        // (or unchanged if it was session already, but oldScope !== newScope so not).
      } else {
        // Was a non-home frame entry. Push back to its home session.
        pushBackToHomeSession(homeOf(nodeId), snap);
      }
    }
  });

  // Apply collection memberships per tier (only meaningful for promoted-to-tier nodes).
  Object.entries(wrapModalChoices).forEach(([nodeId, newScope]) => {
    if (newScope === 'campaign') {
      const collId = wrapModalCollections[nodeId] || '';
      const valid = collId && (sessionState.campaignBlocks.collections || []).some(c => c.id === collId);
      setNodeCollection(nodeId, valid ? collId : null);
      // Be sure no arc-collection membership lingers
      removeArcNodeFromAllCollections(nodeId);
    } else if (newScope === 'arc') {
      const collId = wrapModalArcCollections[nodeId] || '';
      const valid = collId && (sessionState.arcBlocks.collections || []).some(c => c.id === collId);
      setArcNodeCollection(nodeId, valid ? collId : null);
      removeNodeFromAllCollections(nodeId);
    } else {
      // session — clean out from both tier collection lists
      removeNodeFromAllCollections(nodeId);
      removeArcNodeFromAllCollections(nodeId);
    }
  });

  // Always assume changes affected something (collections may shift even if scopes don't)
  markDirty();
  markCampaignDirty();
  markArcDirty();
  renderCampaignFrame();
  renderArcFrame();
  redrawEdges();
  closeWrapSessionModal();
}

// ── NODE-GROUP TEMPLATES ──────────────────────────────────
// Saved as `campaign.blocks.node_templates` — an array of
//   { id, name, created_at, nodes: [...node payload], edges: [...edge payload] }
// where each saved node has its position normalized so the centroid of
// the group is at (0, 0). On stamp, we offset by viewport center and
// generate fresh IDs for every node and edge.
//
// Cross-scope edges (where one endpoint is in the campaign or arc frame)
// are dropped at save time. Stamping never touches frame nodes.

function _getCampaignTemplates() {
  const cid = sessionState.currentCampaignId;
  if (!cid) return [];
  const camp = (sessionState.campaigns || []).find(c => String(c.id) === String(cid));
  if (!camp || !camp.blocks) return [];
  if (!Array.isArray(camp.blocks.node_templates)) camp.blocks.node_templates = [];
  return camp.blocks.node_templates;
}

function _persistCampaignTemplates(templates) {
  const cid = sessionState.currentCampaignId;
  if (!cid) return;
  const camp = (sessionState.campaigns || []).find(c => String(c.id) === String(cid));
  if (!camp) return;
  camp.blocks = camp.blocks || {};
  camp.blocks.node_templates = templates;
  // Routes through campaign autosave (which now preserves all blocks keys
  // — see Stage 25 fix). No direct PATCH needed.
  markCampaignDirty();
}

function openTemplateModal() {
  if (!sessionState.currentCampaignId) {
    alert('Open a session first — templates are stored per-campaign.');
    return;
  }
  renderTemplateModalList();
  // Surface the "Save current selection" button only when the user has a
  // workable selection of session-scope nodes (>=1, ideally >=2).
  const btn = document.getElementById('tpl-save-current-btn');
  if (btn) {
    const selectable = Array.from(state.selectedNodes).filter(id => {
      const n = state.nodes.get(id);
      return n && (!n.scope || n.scope === 'session');
    });
    btn.style.display = selectable.length >= 1 ? '' : 'none';
    btn.textContent = selectable.length === 1
      ? '+ Save 1 selected node as template'
      : `+ Save ${selectable.length} selected nodes as template`;
  }
  const m = document.getElementById('tpl-modal');
  if (m) m.classList.add('open');
}

function closeTemplateModal() {
  const m = document.getElementById('tpl-modal');
  if (m) m.classList.remove('open');
}

function renderTemplateModalList() {
  const list = document.getElementById('tpl-modal-list');
  if (!list) return;
  const templates = _getCampaignTemplates();
  if (!templates.length) {
    list.innerHTML = `<div id="tpl-modal-empty">
      No templates saved yet.<br>
      Select nodes on the canvas, then use the button below to save them as a reusable group.
    </div>`;
    return;
  }
  list.innerHTML = templates.map(tpl => {
    const nodeCount = (tpl.nodes || []).length;
    const edgeCount = (tpl.edges || []).length;
    const created = tpl.created_at ? new Date(tpl.created_at).toLocaleDateString() : '';
    return `
      <div class="tpl-row" data-tpl-id="${escAttr(tpl.id)}">
        <div>
          <div class="tpl-row-name">
            <input type="text" data-tpl-rename="${escAttr(tpl.id)}"
                   value="${escAttr(tpl.name || '(untitled)')}"
                   placeholder="Template name">
          </div>
          <div class="tpl-row-meta">${nodeCount} node${nodeCount === 1 ? '' : 's'} · ${edgeCount} edge${edgeCount === 1 ? '' : 's'}${created ? ' · ' + created : ''}</div>
        </div>
        <button class="tpl-stamp" data-tpl-stamp="${escAttr(tpl.id)}" title="Place this template on the current canvas">Stamp</button>
        <button class="tpl-del" data-tpl-del="${escAttr(tpl.id)}" title="Delete this template">✕</button>
        <span></span>
      </div>`;
  }).join('');
  // Wire row buttons
  list.querySelectorAll('button[data-tpl-stamp]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      stampTemplate(btn.dataset.tplStamp);
      closeTemplateModal();
    });
  });
  list.querySelectorAll('button[data-tpl-del]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = btn.dataset.tplDel;
      const tpl = _getCampaignTemplates().find(t => t.id === id);
      if (!tpl) return;
      if (!confirm(`Delete template "${tpl.name || '(untitled)'}"? This can't be undone.`)) return;
      const all = _getCampaignTemplates().filter(t => t.id !== id);
      _persistCampaignTemplates(all);
      renderTemplateModalList();
    });
  });
  // Wire rename inputs (commit on blur or Enter)
  list.querySelectorAll('input[data-tpl-rename]').forEach(inp => {
    const commit = () => {
      const id = inp.dataset.tplRename;
      const all = _getCampaignTemplates();
      const tpl = all.find(t => t.id === id);
      if (!tpl) return;
      const newName = inp.value.trim() || '(untitled)';
      if (newName !== tpl.name) {
        tpl.name = newName;
        _persistCampaignTemplates(all);
      }
    };
    inp.addEventListener('blur', commit);
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); inp.blur(); } });
  });
}

// Save the current selection as a new template. Called from the modal
// (where the "+ Save selection" button shows up when nodes are selected)
// and also from Anywhere we want to add a Save-as-template hotkey later.
function saveSelectionAsTemplate() {
  const ids = Array.from(state.selectedNodes).filter(id => {
    const n = state.nodes.get(id);
    return n && (!n.scope || n.scope === 'session');
  });
  if (!ids.length) {
    alert('Select at least one session-scope node on the canvas first.');
    return;
  }
  const name = prompt(`Save ${ids.length} node${ids.length === 1 ? '' : 's'} as a template.\n\nName for this group:`, '');
  if (name === null) return;       // cancelled
  const trimmed = (name || '').trim();
  if (!trimmed) { alert('Template name can\'t be empty.'); return; }

  // Snapshot nodes (deep clone, anchored at centroid). Mirrors
  // serializeCanvas's per-node shape so deserialization on stamp can reuse
  // the same pathway.
  const idSet = new Set(ids);
  const nodeRecords = ids.map(id => {
    const n = state.nodes.get(id);
    const rec = {
      id: n.id,                                       // original id used for edge mapping below
      type: n.type,
      x: n.x, y: n.y,
      title: n.title,
      summary: n.summary || '',
      fields: JSON.parse(JSON.stringify(n.fields || {})),
      collapsed: !!n.collapsed,
    };
    if (n.table)      rec.table      = JSON.parse(JSON.stringify(n.table));
    if (n.brainstorm) rec.brainstorm = JSON.parse(JSON.stringify(n.brainstorm));
    return rec;
  });

  // Normalize positions to centroid → (0, 0), so stamping later re-applies
  // a viewport-relative offset cleanly.
  const cx = nodeRecords.reduce((s, r) => s + r.x, 0) / nodeRecords.length;
  const cy = nodeRecords.reduce((s, r) => s + r.y, 0) / nodeRecords.length;
  nodeRecords.forEach(r => { r.x -= cx; r.y -= cy; });

  // Capture interior edges only — both endpoints must be inside idSet.
  const edgeRecords = state.edges
    .filter(e => idSet.has(e.from.nodeId) && idSet.has(e.to.nodeId))
    .map(e => ({
      from_node: e.from.nodeId,
      to_node:   e.to.nodeId,
      dir:       e.dir,
      label:     e.label || '',
    }));

  const tpl = {
    id: 'tpl_' + Date.now() + '_' + Math.floor(Math.random() * 100000).toString(36),
    name: trimmed,
    created_at: new Date().toISOString(),
    nodes: nodeRecords,
    edges: edgeRecords,
  };
  const all = _getCampaignTemplates();
  all.push(tpl);
  _persistCampaignTemplates(all);
  if (typeof showToast === 'function') {
    showToast('📋 Saved template "' + trimmed + '" · ' + nodeRecords.length + ' node' + (nodeRecords.length === 1 ? '' : 's'));
  }
  renderTemplateModalList();
  // Hide the "save current" button after a successful save (user can
  // re-select to save again if they want).
  const saveBtn = document.getElementById('tpl-save-current-btn');
  if (saveBtn) saveBtn.style.display = 'none';
}

// Stamp a saved template onto the current canvas. Brand-new IDs for every
// node/edge; positions offset to viewport center; selection updates to
// just the new nodes so the user can immediately drag the bundle.
function stampTemplate(templateId) {
  if (!sessionState.currentSessionId) {
    alert('Open a session first.');
    return;
  }
  const tpl = _getCampaignTemplates().find(t => t.id === templateId);
  if (!tpl) { alert('Template not found.'); return; }
  if (!Array.isArray(tpl.nodes) || !tpl.nodes.length) { alert('Template is empty.'); return; }

  // Compute viewport center in canvas coordinates.
  // wrap.clientWidth / 2 corresponds to canvas point (clientWidth/2 - VIEW.x) / VIEW.zoom
  const cx = (wrap.clientWidth  / 2 - VIEW.x) / VIEW.zoom;
  const cy = (wrap.clientHeight / 2 - VIEW.y) / VIEW.zoom;

  // Build an oldId → newId map so we can rebind edges
  const idMap = new Map();
  tpl.nodes.forEach(rec => {
    idMap.set(rec.id, 'n' + (nodeIdSeq++));
  });

  // Clear selection so the new stamp becomes the new selection
  state.selectedNodes.forEach(id => {
    const n = state.nodes.get(id);
    if (n && n.el) n.el.classList.remove('selected');
  });
  state.selectedNodes.clear();
  state.selectedFrameNodes.clear();
  state.selectedArcFrameNodes.clear();

  // Materialize each node — same pathway as deserializeCanvas's
  // buildAndAttach, but inline and using the new ids.
  tpl.nodes.forEach(rec => {
    const newId = idMap.get(rec.id);
    const def = BLOCK_TYPES[rec.type] || BLOCK_TYPES.scene;
    const node = {
      id: newId,
      x: cx + rec.x,
      y: cy + rec.y,
      type: rec.type,
      title: rec.title || def.defaultTitle,
      icon: def.icon,
      summary: rec.summary || '',
      fields: JSON.parse(JSON.stringify(rec.fields || {})),
      scope: 'session',
      home_session_id: null,
      collapsed: !!rec.collapsed,
    };
    if (def.isTable && rec.table) {
      node.table = JSON.parse(JSON.stringify(rec.table));
    }
    if (def.isBrainstorm && rec.brainstorm) {
      node.brainstorm = JSON.parse(JSON.stringify(rec.brainstorm));
      updateBrainstormSummary(node);
    }
    const el = document.createElement('div');
    el.className = 'node selected';
    el.dataset.nodeId = newId;
    el.dataset.type   = rec.type;
    el.dataset.size   = def.size;
    el.dataset.scope  = 'session';
    el.style.left = node.x + 'px';
    el.style.top  = node.y + 'px';
    el.innerHTML = (typeof rqSafeRenderNodeFace === 'function' ? rqSafeRenderNodeFace(node) : renderNodeFace(node));
    if (node.collapsed) el.classList.add('collapsed');
    content.appendChild(el);
    node.el = el;
    state.nodes.set(newId, node);
    state.selectedNodes.add(newId);
    attachNodeDrag(el, node);
    attachAnchorClicks(el, node);
    wireNodeBodyClickToOpenPanel(el, node);
    wireMonsterRollClicks(el, node); wireTrapRollClicks(el, node); wireSceneHazardClicks(el, node); wireNpcPeekClicks(el, node);
    wireTableNode(el, node);
    wireBrainstormNode(el, node);
    wireImageNode(el, node);
    wireNodeCollapseToggle(el, node);
    wireMagnifyBtn(el, node);
  });

  // Recreate interior edges with the rebound endpoints.
  let edgeCount = 0;
  (tpl.edges || []).forEach(er => {
    const fromNew = idMap.get(er.from_node);
    const toNew   = idMap.get(er.to_node);
    if (!fromNew || !toNew) return;
    createEdge(fromNew, toNew, er.dir || 'forward', er.label || '');
    edgeCount++;
  });

  updateEmptyHint();
  redrawEdges();
  updateFocusBtnState();
  markDirty();
  if (typeof showToast === 'function') {
    showToast('📋 Stamped "' + tpl.name + '" · ' + tpl.nodes.length + ' node' + (tpl.nodes.length === 1 ? '' : 's') + (edgeCount ? ' + ' + edgeCount + ' edge' + (edgeCount === 1 ? '' : 's') : ''));
  }
}

// ── COPY NODES TO ANOTHER SESSION (Stage 39) ─────────────
// User flow:
//   1. Open via overflow menu → 📤 Copy Nodes to Session…
//   2. Modal lists every other session (current excluded), grouped by
//      campaign with the current campaign first.
//   3. Click a row to select; "Copy →" enables.
//   4. Optional checkbox: replace destination's existing nodes (default
//      is append). Confirm → fetch dest, merge/replace, PATCH back.
//
// Implementation notes:
//   • Source data: build from live state.nodes / state.edges so any
//     unsaved edits flow through. We intentionally do NOT call
//     attemptCanvasAutosave first — copy is a separate transaction
//     against the destination row, autosave handles the source.
//   • Filter: session-scope nodes only. Campaign / arc nodes that
//     home-render here are higher-tier and shouldn't be duplicated.
//   • Edges: only those whose BOTH endpoints are session-scope nodes
//     in the copy set survive. Cross-scope edges are dropped.
//   • IDs: every cloned node and edge gets a fresh id from the global
//     sequence (nodeIdSeq / new Date timestamp for edges) so future
//     edits to dest don't touch source. Edge endpoints remap via idMap.
//   • Position: preserved as-is. The user laid this out for a reason.

let _copyModalSelectedSessionId = null;

function openCopyToSessionModal() {
  if (!sessionState.currentSessionId) {
    alert('Open a session first.');
    return;
  }
  const m = document.getElementById('copy-modal');
  if (!m) return;
  _copyModalSelectedSessionId = null;
  // Build the source-summary line — shows what will be copied
  const sessionScopeNodes = Array.from(state.nodes.values()).filter(n => !n.scope || n.scope === 'session');
  const sessionScopeIds   = new Set(sessionScopeNodes.map(n => n.id));
  const interiorEdges = state.edges.filter(e => sessionScopeIds.has(e.from.nodeId) && sessionScopeIds.has(e.to.nodeId));
  const droppedEdges  = state.edges.length - interiorEdges.length;
  const srcLine = document.getElementById('copy-modal-source');
  if (srcLine) {
    const cur = sessionState.sessions.find(s => String(s.id) === String(sessionState.currentSessionId));
    const fromTitle = cur ? (cur.title || 'Untitled') : 'this session';
    srcLine.innerHTML = 'Copying from <b>' + escHtml(fromTitle) + '</b>: '
      + sessionScopeNodes.length + ' node' + (sessionScopeNodes.length === 1 ? '' : 's')
      + ' + ' + interiorEdges.length + ' edge' + (interiorEdges.length === 1 ? '' : 's')
      + (droppedEdges > 0 ? ' (' + droppedEdges + ' cross-scope edge' + (droppedEdges === 1 ? '' : 's') + ' will be dropped)' : '');
  }
  const cb = document.getElementById('copy-modal-replace');
  if (cb) cb.checked = false;
  // Stage 42: collapse the inline new-session form (in case the user
  // opened it last time, then closed the modal mid-typing). Wire its
  // handlers once, idempotently.
  _copyModalResetNewRow();
  _copyModalWireNewRow();
  renderCopyToSessionList();
  m.classList.add('open');
}

// Stage 42: collapse the inline-create form back to the toggle button.
// Called on modal open and after a successful create.
function _copyModalResetNewRow() {
  const toggle = document.getElementById('copyModalNewToggle');
  const form   = document.getElementById('copyModalNewForm');
  const input  = document.getElementById('copyModalNewTitle');
  if (form)   form.hidden = true;
  if (toggle) toggle.style.display = '';
  if (input)  input.value = '';
}

// Stage 42: bind handlers for the new-session row. Idempotent — the
// _wired flag prevents accumulating duplicate listeners on repeated
// modal opens.
let _copyModalNewRowWired = false;
function _copyModalWireNewRow() {
  if (_copyModalNewRowWired) return;
  _copyModalNewRowWired = true;
  const toggle = document.getElementById('copyModalNewToggle');
  const form   = document.getElementById('copyModalNewForm');
  const input  = document.getElementById('copyModalNewTitle');
  const cancel = document.getElementById('copyModalNewCancel');
  const create = document.getElementById('copyModalNewCreate');
  if (!toggle || !form || !input || !cancel || !create) return;
  // Click the toggle → expand form, focus input
  toggle.addEventListener('click', (e) => {
    e.stopPropagation();
    form.hidden = false;
    toggle.style.display = 'none';
    setTimeout(() => input.focus(), 0);
  });
  // Cancel → collapse without creating
  cancel.addEventListener('click', (e) => {
    e.stopPropagation();
    _copyModalResetNewRow();
  });
  // Create → call the helper
  create.addEventListener('click', (e) => {
    e.stopPropagation();
    _copyModalCreateNewSession();
  });
  // Disable create while title is empty (matches the disabled-when-empty
  // pattern of the main Copy button)
  const refreshCreateBtn = () => {
    create.disabled = !input.value.trim();
  };
  input.addEventListener('input', refreshCreateBtn);
  // Enter inside title input → fire create. Escape → collapse the form
  // (and don't bubble up to close the whole modal, which would be jarring
  // if the user just wanted to back out of a typo).
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      if (input.value.trim()) _copyModalCreateNewSession();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      _copyModalResetNewRow();
    }
  });
  refreshCreateBtn();
}

// Stage 42: POST a new session row and immediately auto-select it as
// the copy target. Does NOT call loadSessionData (the user is staying
// in the source session — the new one is just the destination of the
// pending copy).
async function _copyModalCreateNewSession() {
  const input  = document.getElementById('copyModalNewTitle');
  const create = document.getElementById('copyModalNewCreate');
  if (!input || !create) return;
  const title = (input.value || '').trim();
  if (!title) return;
  if (!sessionState.currentCampaignId) {
    alert('No active campaign — cannot create a session.');
    return;
  }
  create.disabled = true;
  create.textContent = 'Creating…';
  try {
    const today = new Date().toISOString().slice(0, 10);
    const result = await sbFetch('sessions', {
      method: 'POST',
      prefer: 'return=representation',
      body: JSON.stringify({
        campaign_id: parseInt(sessionState.currentCampaignId),
        arc_id: null,
        title,
        session_date: today,
        status: 'Planning',
        blocks: { format: 'canvas', version: 1, nodes: [], edges: [], view: { x: 0, y: 0, zoom: 1 } },
        sort_order: 0,
      })
    });
    const row = Array.isArray(result) ? result[0] : result;
    if (!row || row.id == null) throw new Error('Server returned no row.');
    sessionState.sessions.push(row);
    // Auto-select the new session as the copy destination, then re-render
    // the list so it appears AND is highlighted.
    _copyModalSelectedSessionId = row.id;
    _copyModalResetNewRow();
    renderCopyToSessionList();
    // Re-renders wipe the .selected class — re-mark the new row.
    const listEl = document.getElementById('copy-modal-list');
    if (listEl) {
      const newRow = listEl.querySelector('.copy-session-row[data-csr-id="' + escAttr(row.id) + '"]');
      if (newRow) {
        listEl.querySelectorAll('.copy-session-row.selected').forEach(r => r.classList.remove('selected'));
        newRow.classList.add('selected');
        // Scroll the new row into view in case the list was long
        newRow.scrollIntoView({ block: 'nearest' });
      }
    }
    _refreshCopyConfirmBtn();
  } catch (err) {
    alert('Could not create session: ' + (err && err.message ? err.message : String(err)));
    create.disabled = false;
    create.textContent = 'Create';
  }
}

function closeCopyToSessionModal() {
  const m = document.getElementById('copy-modal');
  if (m) m.classList.remove('open');
  _copyModalSelectedSessionId = null;
}

function renderCopyToSessionList() {
  const modal = document.getElementById('copy-modal');
  if (!modal) return;
  const listEl = document.getElementById('copy-modal-list');
  if (!listEl) return;
  const all = sessionState.sessions || [];
  const others = all.filter(s => String(s.id) !== String(sessionState.currentSessionId));
  if (!others.length) {
    listEl.innerHTML = '<div id="copy-modal-empty">No other sessions exist yet. Create one above ↑ to use it as the destination.</div>';
    _refreshCopyConfirmBtn();
    return;
  }
  // Sort: current campaign's sessions first (most recent first by date),
  // then other campaigns alphabetically. The current session is excluded.
  const cur = all.find(s => String(s.id) === String(sessionState.currentSessionId));
  const curCampId = cur ? String(cur.campaign_id) : '';
  const sorted = others.slice().sort((a, b) => {
    const aCur = String(a.campaign_id) === curCampId ? 0 : 1;
    const bCur = String(b.campaign_id) === curCampId ? 0 : 1;
    if (aCur !== bCur) return aCur - bCur;
    // Within a campaign, most recent first by session_date, then by id desc
    const da = a.session_date || '', db = b.session_date || '';
    if (da !== db) return db.localeCompare(da);
    return String(b.id).localeCompare(String(a.id));
  });
  // Build a quick campaign-name lookup
  const campName = {};
  (sessionState.campaigns || []).forEach(c => { campName[String(c.id)] = c.name || 'Campaign'; });
  listEl.innerHTML = sorted.map(s => {
    const isCurCamp = String(s.campaign_id) === curCampId;
    const dateStr = s.session_date ? escHtml(s.session_date) : '';
    return `
      <div class="copy-session-row" data-csr-id="${escAttr(s.id)}">
        ${!isCurCamp ? `<span class="csr-camp">${escHtml(campName[String(s.campaign_id)] || 'Campaign')}</span>` : ''}
        <span class="csr-title">${escHtml(s.title || 'Untitled')}</span>
        <span class="csr-meta">${dateStr}${s.status ? ' · ' + escHtml(s.status) : ''}</span>
      </div>`;
  }).join('');
  // Wire row clicks
  listEl.querySelectorAll('.copy-session-row').forEach(row => {
    row.addEventListener('click', () => {
      listEl.querySelectorAll('.copy-session-row.selected').forEach(r => r.classList.remove('selected'));
      row.classList.add('selected');
      _copyModalSelectedSessionId = row.dataset.csrId;
      _refreshCopyConfirmBtn();
    });
  });
  _refreshCopyConfirmBtn();
}

function _refreshCopyConfirmBtn() {
  const btn = document.getElementById('copy-modal-confirm');
  if (!btn) return;
  // Disable when no selection or when source has no nodes to copy
  const sessionScopeNodes = Array.from(state.nodes.values()).filter(n => !n.scope || n.scope === 'session');
  const canCopy = !!_copyModalSelectedSessionId && sessionScopeNodes.length > 0;
  btn.disabled = !canCopy;
  btn.textContent = sessionScopeNodes.length > 0
    ? ('Copy ' + sessionScopeNodes.length + ' node' + (sessionScopeNodes.length === 1 ? '' : 's') + ' →')
    : 'No nodes to copy';
}


// Stage 43 / Image Pins v0.9: copy-to-session needs the same deep-copy
// handling as serializeCanvas for image nodes, plus endpoint rebinding for
// synthetic image-pin edge ids (`pin:<imageNodeId>:<pinId>`).
function cloneImagePayloadForSessionCopy(node, idMap) {
  const src = node && node.image && typeof node.image === 'object' ? node.image : {};
  return compactImagePayload(src, idMap);
}

function remapCopiedEndpointForSessionCopy(endpoint, sessionScopeIds, idMap) {
  const endpointId = (endpoint && endpoint.nodeId) || endpoint || '';
  const pinRef = parseImagePinEndpointId(endpointId);
  if (pinRef) {
    // A pin endpoint belongs to a copied edge only when its parent image node
    // is part of the copied session scope. Rebuild the synthetic endpoint id
    // with the new image-node id while preserving the pin id.
    if (!sessionScopeIds.has(pinRef.imageNodeId)) return null;
    const newImageNodeId = idMap.get(pinRef.imageNodeId);
    return newImageNodeId ? makeImagePinEndpointId(newImageNodeId, pinRef.pinId) : null;
  }
  return sessionScopeIds.has(endpointId) ? idMap.get(endpointId) : null;
}

function edgeIsCopyableSessionInterior(edge, sessionScopeIds) {
  return !!(
    remapCopiedEndpointForSessionCopy(edge && edge.from, sessionScopeIds, new Map([...sessionScopeIds].map(id => [id, id]))) &&
    remapCopiedEndpointForSessionCopy(edge && edge.to,   sessionScopeIds, new Map([...sessionScopeIds].map(id => [id, id])))
  );
}

async function confirmCopyToSession() {
  const targetId = _copyModalSelectedSessionId;
  if (!targetId) return;
  const replace = !!(document.getElementById('copy-modal-replace') || {}).checked;
  const target = (sessionState.sessions || []).find(s => String(s.id) === String(targetId));
  if (!target) { alert('Target session not found.'); return; }
  const targetTitle = target.title || 'Untitled';
  if (!confirm(
    (replace ? 'REPLACE all nodes in "' : 'Append copied nodes to "')
    + targetTitle + '"?\n\n'
    + (replace ? 'Existing nodes in the destination will be lost. ' : '')
    + 'This action affects only the destination session.'
  )) return;

  const btn = document.getElementById('copy-modal-confirm');
  if (btn) { btn.disabled = true; btn.textContent = 'Copying…'; }

  try {
    // 1. Build the cloned node + edge payload from current canvas state.
    const sessionScopeNodes = Array.from(state.nodes.values()).filter(n => !n.scope || n.scope === 'session');
    const sessionScopeIds   = new Set(sessionScopeNodes.map(n => n.id));
    const interiorEdges     = state.edges.filter(e => edgeIsCopyableSessionInterior(e, sessionScopeIds));

    const idMap = new Map();
    sessionScopeNodes.forEach(n => idMap.set(n.id, 'n' + (nodeIdSeq++)));

    const clonedNodes = sessionScopeNodes.map(n => {
      // Use serializeCanvas's clean shape so we get the same JSON the
      // autosave path produces — including monster/skin _editingAction
      // pruning, table/brainstorm payloads, etc. Inline that logic here
      // since serializeCanvas is whole-canvas.
      const fields = n.fields ? JSON.parse(JSON.stringify(n.fields)) : {};
      if (Array.isArray(fields.monsters)) {
        fields.monsters = fields.monsters.map(m => {
          if (m && m._editingAction) {
            const clean = { ...m };
            delete clean._editingAction;
            return clean;
          }
          return m;
        });
      }
      if (fields.skin && fields.skin._editingAction) {
        fields.skin = { ...fields.skin };
        delete fields.skin._editingAction;
      }
      const rec = {
        id:        idMap.get(n.id),
        type:      n.type,
        x:         n.x,
        y:         n.y,
        title:     n.title,
        summary:   n.summary || '',
        fields,
        collapsed: !!n.collapsed,
      };
      if (n.table) {
        rec.table = {
          headers: Array.isArray(n.table.headers) ? [...n.table.headers] : [],
          rows: Array.isArray(n.table.rows) ? n.table.rows.map(r => Array.isArray(r) ? [...r] : []) : [],
        };
      }
      if (n.brainstorm) {
        rec.brainstorm = {
          items: Array.isArray(n.brainstorm.items) ? n.brainstorm.items.map(s => String(s || '')) : [],
        };
        if (n.brainstorm && n.brainstorm.group_id) rec.brainstorm.group_id = n.brainstorm.group_id;
      }
      if (n.image) {
        rec.image = cloneImagePayloadForSessionCopy(n, idMap);
      }
      return rec;
    });

    const clonedEdges = interiorEdges.map(e => ({
      id:        'e' + Date.now() + Math.random().toString(36).slice(2, 8),
      from_node: remapCopiedEndpointForSessionCopy(e.from, sessionScopeIds, idMap),
      to_node:   remapCopiedEndpointForSessionCopy(e.to,   sessionScopeIds, idMap),
      from_anchor: (e.from && e.from.anchor) || 'pin',
      to_anchor:   (e.to   && e.to.anchor)   || 'pin',
      dir:       e.dir || 'forward',
      label:     e.label || '',
    })).filter(e => e.from_node && e.to_node);

    // 2. Fetch the destination session row to get its current blocks.
    const rows = await sbFetch('sessions?id=eq.' + encodeURIComponent(targetId) + '&select=*');
    if (!rows || !rows.length) throw new Error('Destination session not found in the database.');
    const destRow = rows[0];
    const destBlocks = (destRow.blocks && typeof destRow.blocks === 'object') ? destRow.blocks : {};

    // 3. Merge or replace.
    const newNodes = replace
      ? clonedNodes
      : ([...(Array.isArray(destBlocks.nodes) ? destBlocks.nodes : []), ...clonedNodes]);
    const newEdges = replace
      ? clonedEdges
      : ([...(Array.isArray(destBlocks.edges) ? destBlocks.edges : []), ...clonedEdges]);

    const nextBlocks = {
      ...destBlocks,
      format: 'canvas',
      version: 1,
      nodes: newNodes,
      edges: newEdges,
      run_sections: [...(replace ? [] : readRunSections(destBlocks.run_sections)), ...copyRunSections(idMap)],
    };

    // 4. PATCH the destination row.
    await sbFetch('sessions?id=eq.' + encodeURIComponent(targetId), {
      method: 'PATCH',
      prefer: 'return=minimal',
      body: JSON.stringify({ blocks: nextBlocks }),
    });

    // Keep the local cache fresh so a later pickSession on the destination
    // shows the copied nodes (loadSessionData reads from sessionRow.blocks).
    target.blocks = nextBlocks;

    closeCopyToSessionModal();
    if (typeof showToast === 'function') {
      showToast('📤 Copied ' + clonedNodes.length + ' node' + (clonedNodes.length === 1 ? '' : 's')
        + (clonedEdges.length ? ' + ' + clonedEdges.length + ' edge' + (clonedEdges.length === 1 ? '' : 's') : '')
        + ' → "' + targetTitle + '"'
        + (replace ? ' (replaced)' : ''));
    }
  } catch (err) {
    if (btn) { btn.disabled = false; }
    _refreshCopyConfirmBtn();
    alert('Copy failed: ' + (err && err.message ? err.message : String(err)));
  }
}

// Esc closes the copy modal.

['nf-mode','nf-culture','nf-style','nf-type','nf-tone','nf-count','nf-pasted'].forEach(id => {
  const el = document.getElementById(id);
  if (!el) return;
  const evt = (id === 'nf-pasted' || id === 'nf-count') ? 'input' : 'change';
  el.addEventListener(evt, () => {
    if (id === 'nf-mode') updateNameForgeModeUi();
    if (id === 'nf-style') {
      nameForgeFetchedRoots = [];
      nameForgePinnedRoots = new Set();
      renderNameForgeRootChips();
      const status = document.getElementById('name-forge-root-status');
      if (status) { status.className = ''; status.textContent = 'Style changed. Fetch translations again for this language/style.'; }
    }
    generateNameForgeResults();
  });
});

var nfCollectionSelect = document.getElementById('nf-collection-select');
if (nfCollectionSelect) nfCollectionSelect.addEventListener('change', () => renderNameForgeCollections(nfCollectionSelect.value));

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    const m = document.getElementById('copy-modal');
    if (m && m.classList.contains('open')) {
      e.stopPropagation();
      closeCopyToSessionModal();
    }
  }
}, true);
// Click on backdrop dismisses too.
document.addEventListener('click', (e) => {
  const m = document.getElementById('copy-modal');
  if (!m || !m.classList.contains('open')) return;
  if (e.target === m) closeCopyToSessionModal();
}, true);

function renderSessionPicker() {
  const pickerVersionHtml = '<div class="sp-version-line">Session Planner Canvas v1.3.83 · Flavor VTT Exact Output</div>';
  const camps = sessionState.campaigns;
  const errs  = sessionState._errors || [];
  const errBanner = errs.length ? `
    <div style="margin-bottom:14px; padding:10px 12px; border:1px solid rgba(217,112,112,0.5);
                background:rgba(217,112,112,0.08); color:#d97070; border-radius:3px;
                font-family:'JetBrains Mono',monospace; font-size:0.7rem; line-height:1.5;">
      <b style="color:#e08585;">Some data could not be loaded:</b><br>
      ${errs.map(e => '• ' + escHtml(e)).join('<br>')}
    </div>` : '';

  if (!camps.length) {
    pickerBody.innerHTML = pickerVersionHtml + errBanner + `
      <div class="sp-empty">
        ${errs.length
          ? 'Campaigns failed to load. See the error above.'
          : 'No campaigns yet.<br>Create or organize campaign arcs in Arc Builder, then come back here.'}
        <div style="margin-top:18px;">
          <a href="arc-builder.html"      style="color:var(--gold-pale); margin-right: 16px;">↗ Arc Builder</a>
          <a href="campaign-calendar.html" style="color:var(--gold-pale); margin-right: 16px;">↗ Campaign Calendar</a>
          <a href="monster-workshop.html" style="color:var(--gold-pale); margin-right: 16px;">↗ Monster Workshop</a>
          <a href="monster-blender.html" style="color:var(--gold-pale);">↗ Monster Blender</a>
        </div>
      </div>`;
    return;
  }
  let html = pickerVersionHtml + errBanner;
  camps.forEach(c => {
    const campArcs = getChildArcs(null, c.id);
    // Sessions for this campaign with no arc go into a virtual "Loose Sessions" bucket
    const looseSessions = sessionState.sessions.filter(s =>
      String(s.campaign_id) === String(c.id) && !s.arc_id);
    const sysBadge = c.system && c.system !== 'both' ? `<span class="sp-camp-system">${escHtml(c.system.toUpperCase())}</span>` : '';
    html += `
      <div class="sp-camp open" data-camp-id="${c.id}">
        <div class="sp-camp-header" onclick="toggleCampaign('${c.id}')">
          <span class="sp-camp-caret">▶</span>
          <span class="sp-camp-name">${escHtml(c.name)}</span>
          ${sysBadge}
        </div>
        <div class="sp-camp-body">
          ${campArcs.map(a => renderArcInPicker(a)).join('')}
          <div class="sp-arc open">
            <div class="sp-arc-header"><span class="sp-arc-caret">▶</span>(no arc)</div>
            <div class="sp-arc-body">
              ${looseSessions.map(s => renderSessionInPicker(s)).join('')}
              <button class="sp-new-session-btn" onclick="createNewSession('${c.id}', null)">+ New Session</button>
            </div>
          </div>
        </div>
      </div>`;
  });

  // Footer with cross-tool links
  html += `
    <div style="margin-top: 18px; padding-top: 14px; border-top: 1px solid rgba(184,134,11,0.18);
                display: flex; gap: 18px; flex-wrap: wrap;
                font-family: 'JetBrains Mono', monospace; font-size: 0.6rem; letter-spacing: 0.1em;">
      <a href="arc-builder.html"       style="color:var(--steel-pale); text-transform: uppercase;">↗ Arc Builder</a>
      <a href="campaign-calendar.html" style="color:var(--steel-pale); text-transform: uppercase;">↗ Calendar</a>
      <a href="monster-workshop.html"  style="color:var(--steel-pale); text-transform: uppercase;">↗ Monster Workshop</a>
      <a href="monster-blender.html"   style="color:var(--steel-pale); text-transform: uppercase;">↗ Monster Blender</a>
    </div>`;

  pickerBody.innerHTML = html;
}

function getChildArcs(parentArcId, campaignId) {
  return (sessionState.arcs || [])
    .filter(a => String(a.campaign_id) === String(campaignId)
      && String(a.parent_arc_id || '') === String(parentArcId || ''))
    .sort((a,b) => (Number(a.sort_order || 0) - Number(b.sort_order || 0)) || String(a.name || '').localeCompare(String(b.name || '')));
}

function arcHasSessionsInPickerTree(arc) {
  if (!arc) return false;
  const direct = (sessionState.sessions || []).some(s => String(s.arc_id) === String(arc.id));
  if (direct) return true;
  return getChildArcs(arc.id, arc.campaign_id).some(child => arcHasSessionsInPickerTree(child));
}

function renderArcInPicker(arc, depth = 0) {
  const arcSessions = sessionState.sessions.filter(s => String(s.arc_id) === String(arc.id));
  const childArcs = getChildArcs(arc.id, arc.campaign_id);
  const pad = Math.max(0, depth) * 18;
  const shouldOpen = arcSessions.length > 0 || childArcs.some(child => arcHasSessionsInPickerTree(child));
  return `
    <div class="sp-arc${shouldOpen ? ' open' : ''}" data-arc-id="${arc.id}" style="margin-left:${pad}px;">
      <div class="sp-arc-header" onclick="toggleArc('${arc.id}')">
        <span class="sp-arc-caret">▶</span>${escHtml(arc.name || 'Untitled Arc')}
        ${childArcs.length ? `<span style="margin-left:8px;color:var(--steel-pale);font-family:'JetBrains Mono',monospace;font-size:0.52rem;">${childArcs.length} child${childArcs.length===1?'':'ren'}</span>` : ''}
      </div>
      <div class="sp-arc-body">
        ${childArcs.map(child => renderArcInPicker(child, depth + 1)).join('')}
        ${arcSessions.map(s => renderSessionInPicker(s)).join('')}
        <button class="sp-new-session-btn" onclick="createNewSession('${arc.campaign_id}', '${arc.id}')">+ New Session</button>
      </div>
    </div>`;
}

function renderSessionInPicker(s) {
  const fmt = detectSessionFormat(s);
  const dateStr = s.session_date ? new Date(s.session_date).toLocaleDateString() : '';
  return `
    <div class="sp-session" onclick="pickSession('${escAttr(s.id)}')">
      <span class="sp-session-fmt ${fmt}">${fmt}</span>
      <span class="sp-session-title">${escHtml(s.title || 'Untitled Session')}</span>
      ${dateStr ? `<span class="sp-session-meta">${escHtml(dateStr)}</span>` : ''}
      <span class="sp-session-actions">
        <button class="sp-session-action" onclick="event.stopPropagation(); renameSessionFromPicker('${escAttr(s.id)}')" title="Rename this session">Rename</button>
        <button class="sp-session-action" onclick="event.stopPropagation(); moveSessionFromPicker('${escAttr(s.id)}')" title="Move this session to another arc">Move</button>
      </span>
    </div>`;
}


// Stage 56 / Session Manager v1.0: lightweight session-row editing from
// the picker. Sessions can be renamed and reassigned between arcs in the
// same campaign without opening the classic planner.
async function renameSessionFromPicker(id) {
  const row = sessionState.sessions.find(s => String(s.id) === String(id));
  if (!row) return;
  const currentTitle = row.title || 'Untitled Session';
  const nextTitle = (prompt('Rename session:', currentTitle) || '').trim();
  if (!nextTitle || nextTitle === currentTitle) return;
  try {
    await flushSaveNow();
    setCanvasSavedState('saving');
    await sbFetch('sessions?id=eq.' + encodeURIComponent(id), {
      method: 'PATCH',
      prefer: 'return=minimal',
      body: JSON.stringify({ title: nextTitle }),
    });
    row.title = nextTitle;
    if (String(sessionState.currentSessionId) === String(id)) {
      const el = document.getElementById('topbarSession');
      if (el) el.textContent = nextTitle;
    }
    renderSessionPicker();
    setCanvasSavedState('saved');
  } catch (e) {
    setCanvasSavedState('error');
    alert('Could not rename session: ' + e.message);
  }
}

async function moveSessionFromPicker(id) {
  const row = sessionState.sessions.find(s => String(s.id) === String(id));
  if (!row) return;
  const arcs = (sessionState.arcs || []).filter(a => String(a.campaign_id) === String(row.campaign_id));
  const choices = [{ id: null, name: '(no arc / loose sessions)' }, ...arcs.map(a => ({ id: a.id, name: a.name || 'Untitled Arc' }))];
  const currentIdx = Math.max(0, choices.findIndex(c => String(c.id || '') === String(row.arc_id || '')));
  const menu = choices.map((c, i) => `${i}. ${c.name}${i === currentIdx ? '  ← current' : ''}`).join('\n');
  const raw = prompt('Move session to which arc?\n\n' + menu + '\n\nEnter a number:', String(currentIdx));
  if (raw == null) return;
  const idx = parseInt(raw, 10);
  if (!Number.isInteger(idx) || idx < 0 || idx >= choices.length) {
    alert('No session was moved. Enter one of the listed numbers.');
    return;
  }
  const nextArcId = choices[idx].id == null ? null : choices[idx].id;
  if (String(nextArcId || '') === String(row.arc_id || '')) return;
  try {
    await flushSaveNow();
    setCanvasSavedState('saving');
    await sbFetch('sessions?id=eq.' + encodeURIComponent(id), {
      method: 'PATCH',
      prefer: 'return=minimal',
      body: JSON.stringify({ arc_id: nextArcId == null ? null : parseInt(nextArcId, 10) }),
    });
    row.arc_id = nextArcId == null ? null : parseInt(nextArcId, 10);
    if (String(sessionState.currentSessionId) === String(id)) {
      sessionState.currentArcId = row.arc_id || null;
      loadArcBlocksForCurrentSession();
      renderArcFrame();
      if (typeof redrawEdges === 'function') redrawEdges();
    }
    renderSessionPicker();
    setCanvasSavedState('saved');
  } catch (e) {
    setCanvasSavedState('error');
    alert('Could not move session: ' + e.message);
  }
}

window.renameSessionFromPicker = renameSessionFromPicker;
window.moveSessionFromPicker = moveSessionFromPicker;

function detectSessionFormat(sessionRow) {
  const b = sessionRow.blocks;
  if (b && typeof b === 'object' && !Array.isArray(b) && b.format === 'canvas') return 'canvas';
  return 'classic';
}

window.toggleCampaign = function(id) {
  const el = document.querySelector(`.sp-camp[data-camp-id="${id}"]`);
  if (el) el.classList.toggle('open');
};
window.toggleArc = function(id) {
  const el = document.querySelector(`.sp-arc[data-arc-id="${id}"]`);
  if (!el) return;
  el.classList.toggle('open');
  // v1.3.66: nested picker arcs must remain reachable on mobile.
  // When a child arc is opened, make sure every ancestor arc is also open;
  // otherwise the child sessions can exist in the DOM with 0px height and cannot be tapped.
  if (el.classList.contains('open')) {
    let parent = el.parentElement;
    while (parent) {
      if (parent.classList && parent.classList.contains('sp-arc')) parent.classList.add('open');
      parent = parent.parentElement;
    }
  }
};

// ── PICKING / CREATING SESSIONS ──
async function pickSession(id) {
  if (loadingSession) return;
  // A guarded snapshot is tied to the current session and its frame contents.
  if (spcCloudGuard.blocked && sessionState.currentSessionId && String(id) !== String(sessionState.currentSessionId)) {
    alert('Cloud is paused. Export Offline JSON and reconnect before opening another session.');
    return;
  }
  // If the current session has unsaved changes, flush them before swapping.
  if (sessionState.currentSessionId && saveGen > lastSavedGen) {
    await flushSaveNow();
  }
  if (!sessionLoadFailed && (inFlightGen !== 0 || saveGen > lastSavedGen)) {
    alert('The previous session has unsaved changes. Please retry after saving.');
    return;
  }
  const row = sessionState.sessions.find(s => String(s.id) === String(id));
  if (!row) { console.warn('Session not in cached list:', id); return; }
  try {
    await loadSessionData(row);
    closeSessionPicker();
  } catch (e) {
    alert('Session could not be loaded. Autosave is blocked if rendering failed. Select the session again to retry.\n' + e.message);
  }
}

async function createNewSession(campaignId, arcId) {
  const title = prompt('Session title:', 'New Canvas Session');
  if (!title) return;
  try {
    const today = new Date().toISOString().slice(0, 10);
    const result = await sbFetch('sessions', {
      method: 'POST',
      prefer: 'return=representation',
      body: JSON.stringify({
        campaign_id: parseInt(campaignId),
        arc_id: arcId ? parseInt(arcId) : null,
        title,
        session_date: today,
        status: 'Planning',
        blocks: { format: 'canvas', version: 1, nodes: [], edges: [], view: { x: 0, y: 0, zoom: 1 } },
        sort_order: 0,
      })
    });
    const row = Array.isArray(result) ? result[0] : result;
    sessionState.sessions.push(row);
    closeSessionPicker();
    await loadSessionData(row);
  } catch (e) {
    alert('Could not create session: ' + e.message);
  }
}

// ── SERIALIZE / DESERIALIZE THE CANVAS ──
function serializeCanvas() {
  // Partition canvas nodes by scope. Session-scope nodes go into the
  // session's blocks; campaign- or arc-scope nodes (which appear here
  // because this IS their home session) get sync'd back into the cached
  // campaignBlocks / arcBlocks (and then autosaved to their respective
  // tables).
  const sessionNodes = [];
  const campaignNodesUpdate = [];
  const arcNodesUpdate = [];
  state.nodes.forEach(n => {
    const fields = n.fields ? { ...n.fields } : {};
    if (Array.isArray(fields.monsters)) {
      fields.monsters = fields.monsters.map(m => {
        if (m && m._editingAction) {
          const clean = { ...m };
          delete clean._editingAction;
          return clean;
        }
        return m;
      });
    }
    if (fields.skin && fields.skin._editingAction) {
      fields.skin = { ...fields.skin };
      delete fields.skin._editingAction;
    }
    const base = {
      id:       n.id,
      type:     n.type,
      x:        n.x,
      y:        n.y,
      title:    n.title,
      summary:  n.summary || '',
      fields:   fields,
      collapsed: !!n.collapsed,            // whole-node collapse state
    };
    if (n.mobile_created || n.mobile_pending_placement || n.mobile_placement_batch_id) {
      base.mobile_created = !!n.mobile_created;
      base.mobile_created_at = n.mobile_created_at || null;
      base.mobile_pending_placement = !!n.mobile_pending_placement;
      base.mobile_placement_batch_id = n.mobile_placement_batch_id || null;
      base.mobile_placement_label = n.mobile_placement_label || '';
      base.mobile_placement_kind = n.mobile_placement_kind || '';
    }
    // Table nodes carry a `table` payload separate from `fields`. Always
    // serialized so empty tables don't decay; absent for non-table nodes.
    if (n.table) {
      base.table = {
        headers: Array.isArray(n.table.headers) ? [...n.table.headers] : [],
        rows: Array.isArray(n.table.rows) ? n.table.rows.map(r => Array.isArray(r) ? [...r] : []) : [],
      };
    }
    // Brainstorm nodes carry a `brainstorm` payload — same idea.
    if (n.brainstorm) {
      base.brainstorm = {
        items: Array.isArray(n.brainstorm.items) ? n.brainstorm.items.map(s => String(s || '')) : [],
      };
    }
    if (n.image) {
      base.image = compactImagePayload(n.image);
    }
    if (n.scope === 'campaign') {
      campaignNodesUpdate.push({
        ...base,
        scope: 'campaign',
        home_session_id: n.home_session_id || sessionState.currentSessionId,
        promoted_at: n.promoted_at || new Date().toISOString(),
      });
    } else if (n.scope === 'arc') {
      arcNodesUpdate.push({
        ...base,
        scope: 'arc',
        home_session_id: n.home_session_id || sessionState.currentSessionId,
        promoted_at: n.promoted_at || new Date().toISOString(),
      });
    } else {
      sessionNodes.push(base);
    }
  });

  const edges = state.edges.map(e => ({
    id: e.id,
    // Image pins are synthetic endpoints with ids like `pin:<imageNodeId>:<pinId>`.
    // Persist them exactly like regular node ids so node↔pin edges survive refresh.
    from_node: (e.from && e.from.nodeId) || e.from,
    to_node:   (e.to   && e.to.nodeId)   || e.to,
    from_anchor: (e.from && e.from.anchor) || 'pin',
    to_anchor:   (e.to   && e.to.anchor)   || 'pin',
    dir:       e.dir,
    label:     e.label || '',
  }));

  // Reconcile campaign-scope nodes
  if (campaignNodesUpdate.length && sessionState.campaignBlocks.nodes) {
    let mutated = false;
    campaignNodesUpdate.forEach(updated => {
      const idx = sessionState.campaignBlocks.nodes.findIndex(n => n.id === updated.id);
      if (idx >= 0) sessionState.campaignBlocks.nodes[idx] = updated;
      else sessionState.campaignBlocks.nodes.push(updated);
      mutated = true;
    });
    if (mutated) markCampaignDirty();
  }
  // Reconcile arc-scope nodes
  if (arcNodesUpdate.length && sessionState.arcBlocks.nodes) {
    let mutated = false;
    arcNodesUpdate.forEach(updated => {
      const idx = sessionState.arcBlocks.nodes.findIndex(n => n.id === updated.id);
      if (idx >= 0) sessionState.arcBlocks.nodes[idx] = updated;
      else sessionState.arcBlocks.nodes.push(updated);
      mutated = true;
    });
    if (mutated) markArcDirty();
  }

  return {
    format: 'canvas',
    version: 1,
    nodes: sessionNodes,
    edges,
    view: { x: VIEW.x, y: VIEW.y, zoom: VIEW.zoom },
    canvas_groups: Array.isArray(sessionState.canvasGroups) ? sessionState.canvasGroups.map(g => ({
      id: String(g.id || ('grp_' + Date.now())),
      name: String(g.name || 'Untitled Group'),
      node_ids: Array.isArray(g.node_ids) ? g.node_ids.map(String) : [],
      created_at: g.created_at || new Date().toISOString(),
    })) : [],
    active_canvas_group_id: sessionState.activeCanvasGroupId || '',
    run_sections: sessionState.runSections.map(section => ({
      ...section, node_ids: section.node_ids.filter(id => state.nodes.has(id)),
    })),
    frame_view: {
      diminished_node_ids:           Array.from(sessionState.diminishedNodeIds           || []),
      diminished_collection_ids:     Array.from(sessionState.diminishedCollectionIds     || []),
      diminished_arc_node_ids:       Array.from(sessionState.diminishedArcNodeIds        || []),
      diminished_arc_collection_ids: Array.from(sessionState.diminishedArcCollectionIds  || []),
    },
  };
}

// Replace current canvas with the supplied saved-state object.
function deserializeCanvas(data) {
  // Tear down existing
  state.edges.slice().forEach(removeEdge);
  state.nodes.forEach(n => {
    if (n.el && n.el.parentNode) n.el.parentNode.removeChild(n.el);
  });
  state.nodes.clear();
  state.selectedNodes.clear();
  state.selectedEdge = null;
  state.pendingAnchor = null;
  document.body.classList.remove('connecting');

  sessionState.canvasGroups = Array.isArray(data.canvas_groups) ? data.canvas_groups.map(g => ({
    id: String(g.id || ('grp_' + Date.now() + '_' + Math.random().toString(36).slice(2,6))),
    name: String(g.name || 'Untitled Group'),
    node_ids: Array.isArray(g.node_ids) ? g.node_ids.map(String) : [],
    created_at: g.created_at || new Date().toISOString(),
  })) : [];
  sessionState.activeCanvasGroupId = data.active_canvas_group_id || '';
  sessionState.runSections = readRunSections(data.run_sections);

  let maxIdSeq = 0;
  // Helper to instantiate a single node onto the canvas — used both for
  // session-scope nodes from data.nodes AND for campaign-scope nodes whose
  // home_session_id matches the current session (they live on the canvas
  // interior in their home session, in the left frame everywhere else).
  const buildAndAttach = (nd, scope) => {
    const def = BLOCK_TYPES[nd.type] || BLOCK_TYPES.scene;
    const node = {
      id: nd.id,
      x: nd.x,
      y: nd.y,
      type: nd.type,
      title: nd.title || def.defaultTitle,
      icon: def.icon,
      summary: nd.summary || '',
      fields: nd.fields || {},
      scope: scope,                            // 'session' | 'campaign'
      home_session_id: nd.home_session_id || null,
      collapsed: !!nd.collapsed,               // restore prior collapse state
    };
    if (nd.mobile_created || nd.mobile_pending_placement || nd.mobile_placement_batch_id) {
      node.mobile_created = !!nd.mobile_created;
      node.mobile_created_at = nd.mobile_created_at || null;
      node.mobile_pending_placement = !!nd.mobile_pending_placement;
      node.mobile_placement_batch_id = nd.mobile_placement_batch_id || null;
      node.mobile_placement_label = nd.mobile_placement_label || '';
      node.mobile_placement_kind = nd.mobile_placement_kind || '';
    }
    // Restore table data if present (table-type nodes only). For nodes
    // saved before tables were a thing, fall back to the type's default.
    if (def.isTable) {
      if (nd.table && Array.isArray(nd.table.headers) && Array.isArray(nd.table.rows)) {
        node.table = {
          headers: [...nd.table.headers],
          rows: nd.table.rows.map(r => Array.isArray(r) ? [...r] : []),
        };
      } else {
        node.table = JSON.parse(JSON.stringify(def.defaultTable));
        delete node.table.collapsed;     // legacy field — no longer used
      }
    }
    // Restore brainstorm data if present (brainstorm-type nodes only).
    if (def.isBrainstorm) {
      if (nd.brainstorm && Array.isArray(nd.brainstorm.items)) {
        node.brainstorm = { items: nd.brainstorm.items.map(s => String(s || '')) };
      } else {
        node.brainstorm = JSON.parse(JSON.stringify(def.defaultBrainstorm));
      }
      // Re-derive the summary on load so the face matches what's saved.
      updateBrainstormSummary(node);
    }
    // Restore image-node payload. This was being serialized, but without this
    // deserialization branch image previews/pins decayed to the default empty
    // image object after refresh.
    if (def.isImage) {
      const src = nd.image && typeof nd.image === 'object' ? nd.image : {};
      node.image = compactImagePayload(src);
    }
    const el = document.createElement('div');
    el.className = 'node';
    el.dataset.nodeId = nd.id;
    el.dataset.type   = nd.type;
    el.dataset.size   = def.size;
    el.dataset.scope  = scope;
    el.style.left = nd.x + 'px';
    el.style.top  = nd.y + 'px';
    el.innerHTML = (typeof rqSafeRenderNodeFace === 'function' ? rqSafeRenderNodeFace(node) : renderNodeFace(node));
    content.appendChild(el);
    node.el = el;
    if (node.mobile_pending_placement) {
      el.dataset.mobilePendingPlacement = '1';
      if (node.mobile_placement_batch_id) el.dataset.mobilePlacementBatchId = node.mobile_placement_batch_id;
    }
    // Sync collapsed class from data
    if (node.collapsed) el.classList.add('collapsed');
    state.nodes.set(nd.id, node);
    attachNodeDrag(el, node);
    attachAnchorClicks(el, node);
    wireNodeBodyClickToOpenPanel(el, node);
    wireMonsterRollClicks(el, node); wireTrapRollClicks(el, node); wireSceneHazardClicks(el, node); wireNpcPeekClicks(el, node);
    wireTableNode(el, node);
    wireBrainstormNode(el, node);
    wireImageNode(el, node);
    wireNodeCollapseToggle(el, node);
    wireMagnifyBtn(el, node);
    wireEdgeHoverForEndpoint(el, node.id);
    const m = String(nd.id).match(/^n(\d+)$/);
    if (m) { const n = parseInt(m[1]); if (n > maxIdSeq) maxIdSeq = n; }
  };

  (data.nodes || []).forEach(nd => buildAndAttach(nd, 'session'));

  // Merge home-native campaign-scope nodes into the canvas.
  const cid = sessionState.currentSessionId;
  (sessionState.campaignBlocks.nodes || []).forEach(nd => {
    if (cid != null && String(nd.home_session_id) === String(cid)) buildAndAttach(nd, 'campaign');
  });
  // Merge home-native arc-scope nodes into the canvas.
  (sessionState.arcBlocks.nodes || []).forEach(nd => {
    if (cid != null && String(nd.home_session_id) === String(cid)) buildAndAttach(nd, 'arc');
  });

  if (maxIdSeq >= nodeIdSeq) nodeIdSeq = maxIdSeq + 1;

  // Restore edges (regular nodes, frame nodes, collections, and synthetic image-pin endpoints).
  // Do not require both endpoints to exist in state.nodes: image pins and frame cards are valid
  // endpoints resolved by resolveAnchorEndpoint/resolveEdgeEndpoint.
  (data.edges || []).forEach(ed => {
    const fromId = ed.from_node || (ed.from && ed.from.nodeId) || ed.from;
    const toId   = ed.to_node   || (ed.to   && ed.to.nodeId)   || ed.to;
    if (!fromId || !toId) return;
    const ra = resolveAnchorEndpoint(fromId);
    const rb = resolveAnchorEndpoint(toId);
    if (!ra || !rb) return;     // dangling endpoint — silently drop
    createEdge(
      { nodeId: fromId, anchor: ed.from_anchor || (parseImagePinEndpointId(fromId) ? 'pin' : 'mr') },
      { nodeId: toId,   anchor: ed.to_anchor   || (parseImagePinEndpointId(toId)   ? 'pin' : 'ml') },
      ed.dir || 'forward',
      ed.label || ''
    );
  });

  refreshPinnedNodeStacking();
  requestAnimationFrame(refreshPinnedNodeStacking);

  // Restore view
  if (data.view) {
    VIEW.x = data.view.x || 0;
    VIEW.y = data.view.y || 0;
    VIEW.zoom = data.view.zoom || 1;
    applyTransform();
  }
  updateEmptyHint();
  const removedEmptyGroups = cleanupEmptyCanvasGroupsOnSessionLaunch();
  if (removedEmptyGroups) sessionState._emptyCanvasGroupsRemovedOnLaunch = (sessionState._emptyCanvasGroupsRemovedOnLaunch || 0) + removedEmptyGroups;
  renderCanvasGroupBar();
  requestAnimationFrame(() => redrawEdges());
}

// Helper: confirm a node ID exists in any scope (used during edge restore)
function resolveAnchorEndpoint(nodeId) {
  // 1) Canvas node — check first (most common case)
  if (state.nodes.has(nodeId)) return { nodeId, scope: 'session' };
  // 2) Synthetic collection-header IDs. These exist as DOM elements in the
  //    relevant frame strip but never as entries in any nodes array. The
  //    edge is valid as long as the matching collection record exists in
  //    its tier's blocks.
  if (typeof nodeId === 'string') {
    if (nodeId.startsWith('col:')) {
      const cid = nodeId.slice(4);
      const c = (sessionState.campaignBlocks.collections || []).find(c => c.id === cid);
      if (c) return { nodeId, scope: 'campaign-collection' };
      return null;
    }
    if (nodeId.startsWith('arccol:')) {
      const cid = nodeId.slice(7);
      const c = (sessionState.arcBlocks.collections || []).find(c => c.id === cid);
      if (c) return { nodeId, scope: 'arc-collection' };
      return null;
    }
  }
  // 3) Image pin endpoint. Pin endpoints are synthetic edge targets, so
  // they will never be found in state.nodes. Without this branch, node↔pin
  // connector lines were serialized but silently dropped during reload.
  const pinRef = parseImagePinEndpointId(nodeId);
  if (pinRef) {
    const imageNode = state.nodes.get(pinRef.imageNodeId);
    const pin = imageNode && imageNode.image && Array.isArray(imageNode.image.pins)
      ? imageNode.image.pins.find(p => p.id === pinRef.pinId)
      : null;
    if (imageNode && pin) return { nodeId, scope: 'image-pin' };
    return null;
  }

  // 4) Campaign-frame node
  const cn = (sessionState.campaignBlocks.nodes || []).find(n => n.id === nodeId);
  if (cn) return { nodeId, scope: 'campaign' };
  // 4) Arc-frame node — was missing before this fix; without it, edges
  //    pointing at arc-frame nodes were silently dropped on reload.
  const an = (sessionState.arcBlocks.nodes || []).find(n => n.id === nodeId);
  if (an) return { nodeId, scope: 'arc' };
  return null;
}



// ── SESSION PDF EXPORT (v1.3.83) ─────────────────────────────
// Creates a print/PDF backup of the currently opened session.  The export is
// intentionally client-side and dependency-free: it opens a print document that
// the browser can save as PDF.  Connected components are rendered together in
// their own printable sections so linked nodes usually stay on the same page.
function exportFocusedSessionPdf() {
  try {
    if (!sessionState.currentSessionId) { alert('Open a session first.'); return; }
    if (typeof saveOpenNode === 'function' && openNodeId) {
      try { saveOpenNode(); } catch (_) {}
    }
    const current = (sessionState.sessions || []).find(s => String(s.id) === String(sessionState.currentSessionId)) || {};
    const nodes = Array.from(state.nodes.values()).filter(n => n && n.id && n.el);
    if (!nodes.length) { alert('This session has no canvas nodes to export.'); return; }

    const nodeIds = new Set(nodes.map(n => String(n.id)));
    const cleanEndpoint = (ep) => {
      const raw = (ep && ep.nodeId) || ep || '';
      const id = String(raw);
      const pin = (typeof parseImagePinEndpointId === 'function') ? parseImagePinEndpointId(id) : null;
      return pin ? String(pin.imageNodeId) : id;
    };
    const adjacency = new Map(nodes.map(n => [String(n.id), new Set()]));
    (state.edges || []).forEach(e => {
      const a = cleanEndpoint(e.from);
      const b = cleanEndpoint(e.to);
      if (!nodeIds.has(a) || !nodeIds.has(b) || a === b) return;
      adjacency.get(a).add(b);
      adjacency.get(b).add(a);
    });

    const byId = new Map(nodes.map(n => [String(n.id), n]));
    const seen = new Set();
    const groups = [];
    nodes.slice().sort((a,b)=>(a.y-b.y)||(a.x-b.x)).forEach(n => {
      const start = String(n.id);
      if (seen.has(start)) return;
      const q = [start]; seen.add(start);
      const ids = [];
      while (q.length) {
        const id = q.shift(); ids.push(id);
        (adjacency.get(id) || []).forEach(next => { if (!seen.has(next)) { seen.add(next); q.push(next); } });
      }
      groups.push(ids.map(id => byId.get(id)).filter(Boolean).sort((a,b)=>(a.y-b.y)||(a.x-b.x)));
    });

    const esc = (v) => String(v == null ? '' : v).replace(/[&<>"]/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[ch]));
    const title = current.title || document.getElementById('topbarSession')?.textContent || 'Canvas Session';
    const dateLine = current.session_date ? ('Session date: ' + current.session_date) : '';

    function cloneNodeForPrint(n) {
      const clone = n.el.cloneNode(true);
      clone.querySelectorAll('button,input,textarea,select,.anchor,.node-anchor,.resize-handle,.collapse-toggle,.magnify-btn,.edge-hover-target').forEach(el => el.remove());
      clone.querySelectorAll('[contenteditable]').forEach(el => el.removeAttribute('contenteditable'));
      clone.querySelectorAll('[style]').forEach(el => {
        // Keep image src/background styles but drop canvas placement transforms.
        const keep = el.style && (el.style.backgroundImage || el.style.objectFit || el.style.maxHeight);
        if (!keep) el.removeAttribute('style');
      });
      clone.classList.remove('selected','dragging','collapsed');
      const label = document.createElement('div');
      label.className = 'pdf-node-meta';
      label.textContent = (BLOCK_TYPES[n.type]?.label || n.type || 'Node') + (n.scope && n.scope !== 'session' ? ' · ' + n.scope : '');
      clone.insertBefore(label, clone.firstChild);
      return clone.outerHTML;
    }

    function groupHtml(group, index) {
      const minX = Math.min(...group.map(n => Number(n.x) || 0));
      const minY = Math.min(...group.map(n => Number(n.y) || 0));
      const maxX = Math.max(...group.map(n => (Number(n.x) || 0) + (n.el.offsetWidth || 260)));
      const maxY = Math.max(...group.map(n => (Number(n.y) || 0) + (n.el.offsetHeight || 180)));
      const w = Math.max(1, maxX - minX);
      const h = Math.max(1, maxY - minY);
      const scale = Math.min(1, 720 / w, 930 / h);
      const renderedW = Math.ceil(w * scale) + 32;
      const renderedH = Math.ceil(h * scale) + 48;
      const ids = new Set(group.map(n => String(n.id)));
      const lines = (state.edges || []).map(e => {
        const a = cleanEndpoint(e.from), b = cleanEndpoint(e.to);
        if (!ids.has(a) || !ids.has(b)) return '';
        const na = byId.get(a), nb = byId.get(b);
        if (!na || !nb) return '';
        const ax = ((na.x + (na.el.offsetWidth || 260)/2) - minX) * scale + 16;
        const ay = ((na.y + (na.el.offsetHeight || 180)/2) - minY) * scale + 34;
        const bx = ((nb.x + (nb.el.offsetWidth || 260)/2) - minX) * scale + 16;
        const by = ((nb.y + (nb.el.offsetHeight || 180)/2) - minY) * scale + 34;
        return `<line x1="${ax.toFixed(1)}" y1="${ay.toFixed(1)}" x2="${bx.toFixed(1)}" y2="${by.toFixed(1)}" />`;
      }).join('');
      const cards = group.map(n => {
        const x = ((Number(n.x)||0) - minX) * scale + 16;
        const y = ((Number(n.y)||0) - minY) * scale + 34;
        return `<div class="pdf-node" style="left:${x.toFixed(1)}px;top:${y.toFixed(1)}px;transform:scale(${scale.toFixed(4)});transform-origin:top left;">${cloneNodeForPrint(n)}</div>`;
      }).join('');
      return `<section class="pdf-group"><h2>Connected group ${index + 1} <span>${group.length} node${group.length===1?'':'s'}</span></h2><div class="pdf-map" style="width:${renderedW}px;min-height:${renderedH}px"><svg class="pdf-edges" width="${renderedW}" height="${renderedH}">${lines}</svg>${cards}</div></section>`;
    }

    const html = `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)} PDF Export</title><style>
      @page{size:letter;margin:.45in}*{box-sizing:border-box}body{font-family:system-ui,-apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#1d1b17;background:white;margin:0;font-size:12px}.pdf-cover{border-bottom:2px solid #9c7a2d;margin-bottom:14px;padding-bottom:10px}h1{font-size:24px;margin:0 0 4px}h2{font-size:14px;margin:0 0 8px;color:#4a3514}h2 span{font-weight:400;color:#776b5a}.pdf-muted{color:#6b6258}.pdf-group{break-inside:avoid;page-break-inside:avoid;margin:0 0 18px;padding:10px;border:1px solid #d8cfbd;border-radius:10px;background:#fffdf8}.pdf-map{position:relative;overflow:visible;background:#fff;border-radius:8px}.pdf-edges{position:absolute;inset:0;z-index:1;overflow:visible}.pdf-edges line{stroke:#a07925;stroke-width:2;opacity:.65}.pdf-node{position:absolute;z-index:2}.node{position:relative!important;left:auto!important;top:auto!important;width:260px!important;max-width:260px!important;min-height:80px!important;border:1px solid #c9baa0!important;border-radius:10px!important;padding:8px!important;background:#fff!important;color:#1d1b17!important;box-shadow:none!important;overflow:visible!important}.node *{max-width:100%;white-space:normal!important;color:inherit!important}.node img{max-width:100%;height:auto}.pdf-node-meta{font-size:10px;text-transform:uppercase;letter-spacing:.04em;color:#80642b;margin-bottom:4px}.node-title,.title,h3,h4{font-weight:700!important}.collapsed .node-body{display:block!important}@media print{.pdf-group{break-inside:avoid;page-break-inside:avoid}a{color:inherit;text-decoration:none}}
    </style></head><body><div class="pdf-cover"><h1>${esc(title)}</h1><div class="pdf-muted">${esc(dateLine)} · Exported ${esc(new Date().toLocaleString())} · ${nodes.length} nodes · ${state.edges.length} connectors</div><div class="pdf-muted">Backup export: connected nodes are grouped together where possible. Very large connected groups may continue onto another page.</div></div>${groups.map(groupHtml).join('')}</body></html>`;

    const win = window.open('', '_blank');
    if (!win) { alert('Popup blocked. Allow popups for this site, then try Export Session PDF again.'); return; }
    win.document.open();
    win.document.write(html);
    win.document.close();
    win.focus();
    setTimeout(() => { try { win.print(); } catch (_) {} }, 350);
    if (typeof showToast === 'function') showToast('PDF export opened. Choose “Save as PDF” in the print dialog.');
  } catch (err) {
    console.error('[PDF Export] failed', err);
    alert('PDF export failed: ' + (err && err.message ? err.message : err));
  }
}

// ── LOAD A SESSION INTO THE CANVAS ──
async function loadSessionData(sessionRow) {
  if (loadingSession) throw new Error('Another session is loading');
  if (inFlightGen !== 0) throw new Error('A save is still in progress');
  loadingSession = true;
  let replacingCanvas = false;
  try {
  // v1.3.82: the session picker deliberately does not fetch blocks, because
  // image nodes can make blocks multi-megabyte. Fetch the heavy payload only
  // when the user opens a specific session.
  if (!sessionRow.blocks || typeof sessionRow.blocks !== 'object') {
    const rows = await sbFetch('sessions?id=eq.' + encodeURIComponent(sessionRow.id) + '&select=id,campaign_id,arc_id,title,session_date,status,blocks,sort_order&limit=1');
    if (!Array.isArray(rows) || !rows[0] || String(rows[0].id) !== String(sessionRow.id)) throw new Error('Session content was not returned');
    if (rows && rows[0]) {
      Object.assign(sessionRow, rows[0]);
      const cached = (sessionState.sessions || []).find(s => String(s.id) === String(sessionRow.id));
      if (cached && cached !== sessionRow) Object.assign(cached, rows[0]);
    }
  }
  const blocks = sessionRow.blocks;
  if (!blocks || blocks.format !== 'canvas' || !Array.isArray(blocks.nodes) || !Array.isArray(blocks.edges)) {
    throw new Error('Session content is missing, invalid, or in legacy format. No canvas was replaced.');
  }
  if (blocks.nodes.some(n => !n || n.id == null || !Number.isFinite(n.x) || !Number.isFinite(n.y)) || blocks.edges.some(e => !e || typeof e !== 'object')) throw new Error('Invalid saved canvas node or edge');
  replacingCanvas = true;
  sessionState.currentSessionId = sessionRow.id;
  sessionState.currentCampaignId = sessionRow.campaign_id || null;
  sessionState.currentArcId = sessionRow.arc_id || null;
  document.getElementById('topbarSession').textContent = sessionRow.title || 'Untitled Session';

  // Campaign + arc blocks need to be loaded BEFORE deserializeCanvas runs,
  // because deserialize merges home-native frame nodes into the canvas.
  loadCampaignBlocksForCurrentSession();
  loadArcBlocksForCurrentSession();

  // Pull per-session view state for both frames (diminished IDs).
  const fv = (sessionRow.blocks && sessionRow.blocks.frame_view) || {};
  sessionState.diminishedNodeIds          = new Set(Array.isArray(fv.diminished_node_ids)            ? fv.diminished_node_ids            : []);
  sessionState.diminishedCollectionIds    = new Set(Array.isArray(fv.diminished_collection_ids)      ? fv.diminished_collection_ids      : []);
  sessionState.diminishedArcNodeIds       = new Set(Array.isArray(fv.diminished_arc_node_ids)        ? fv.diminished_arc_node_ids        : []);
  sessionState.diminishedArcCollectionIds = new Set(Array.isArray(fv.diminished_arc_collection_ids)  ? fv.diminished_arc_collection_ids  : []);

  deserializeCanvas(blocks);
  if (blocks.nodes.some(n => !state.nodes.has(n.id))) throw new Error('Not all saved nodes rendered');
  if (state.nodes.size && wrap.clientWidth > 0 && wrap.clientHeight > 0) {
    const visible = Number.isFinite(VIEW.x) && Number.isFinite(VIEW.y) && Number.isFinite(VIEW.zoom) && VIEW.zoom > 0 && [...state.nodes.values()].some(n => {
      const {w,h} = nodeSize(n);
      const x = VIEW.x + n.x * VIEW.zoom, y = VIEW.y + n.y * VIEW.zoom;
      return x < wrap.clientWidth && y < wrap.clientHeight && x + w * VIEW.zoom > 0 && y + h * VIEW.zoom > 0;
    });
    if (!visible) frameSelection();
  }
  renderCampaignFrame();
  renderArcFrame();
  renderCanvasGroupBar();
  sessionLoadFailed = false;
  loadingSession = false;
  saveGen = lastSavedGen = 0;
  sessionState.campaignSaveGen = sessionState.campaignLastSavedGen = 0;
  sessionState.arcSaveGen      = sessionState.arcLastSavedGen      = 0;
  setCanvasSavedState('saved');
  updateEmptyHint();
  if (sessionState._emptyCanvasGroupsRemovedOnLaunch) {
    delete sessionState._emptyCanvasGroupsRemovedOnLaunch;
    markDirty();
  }
  scheduleMobilePlacementReviewAfterSessionLoad();
  // If we're in mobile mode, jump to the node list for the freshly loaded session.
  if (document.body.classList.contains('mobile-mode')) {
    if (typeof mobileState !== 'undefined') {
      mobileState.screen = 'nodes';
      if (typeof renderMobileScreen === 'function') renderMobileScreen();
    }
  }
  } catch (e) {
    if (replacingCanvas) {
      sessionLoadFailed = true;
      if (saveTimer4c) clearTimeout(saveTimer4c);
      saveTimer4c = null;
      delete sessionState._emptyCanvasGroupsRemovedOnLaunch;
      setCanvasSavedState('error');
    }
    console.error('Session load failed', {id: sessionRow.id, replacingCanvas, error: e.message});
    throw e;
  } finally {
    loadingSession = false;
  }
}

// Load campaign blocks for the current campaign into sessionState.
function loadCampaignBlocksForCurrentSession() {
  const cid = sessionState.currentCampaignId;
  if (!cid) {
    sessionState.campaignBlocks = { nodes: [], collections: [], edges: [] };
    return;
  }
  const camp = sessionState.campaigns.find(c => String(c.id) === String(cid));
  const blocks = (camp && camp.blocks) || { nodes: [], collections: [], edges: [] };
  sessionState.campaignBlocks = {
    nodes:       Array.isArray(blocks.nodes)       ? blocks.nodes       : [],
    collections: Array.isArray(blocks.collections) ? blocks.collections : [],
    edges:       Array.isArray(blocks.edges)       ? blocks.edges       : [],
  };
}

// Same as campaign-blocks loader, scoped to the session's arc.
function getDescendantArcIds(rootArcId) {
  const ids = [];
  const walk = (pid) => {
    (sessionState.arcs || [])
      .filter(a => String(a.parent_arc_id || '') === String(pid || ''))
      .forEach(a => { ids.push(a.id); walk(a.id); });
  };
  if (rootArcId) { ids.push(rootArcId); walk(rootArcId); }
  return ids;
}

function _tagArcBlockItems(items, arcId) {
  return (Array.isArray(items) ? items : []).map(item => ({ ...item, _origin_arc_id: item._origin_arc_id || arcId }));
}

function _stripArcBlockItem(item) {
  const { _origin_arc_id, ...clean } = item || {};
  return clean;
}

function loadArcBlocksForCurrentSession() {
  const aid = sessionState.currentArcId;
  if (!aid) {
    sessionState.arcBlocks = { nodes: [], collections: [], edges: [] };
    return;
  }
  const arcIds = getDescendantArcIds(aid);
  const nodes = [];
  const collections = [];
  const edges = [];
  arcIds.forEach(id => {
    const arc = sessionState.arcs.find(a => String(a.id) === String(id));
    const blocks = (arc && arc.blocks) || { nodes: [], collections: [], edges: [] };
    nodes.push(..._tagArcBlockItems(blocks.nodes, id));
    collections.push(..._tagArcBlockItems(blocks.collections, id));
    edges.push(..._tagArcBlockItems(blocks.edges, id));
  });
  sessionState.arcBlocks = { nodes, collections, edges };
}

// Mark arc blocks dirty so they get autosaved (independent of campaign).
function markArcDirty() {
  if (loadingSession) return;
  if (!sessionState.currentArcId) return;
  sessionState.arcSaveGen++;
  setCanvasSavedState('dirty');
  if (spcUseLocalAutosave()) { spcScheduleLocalSnapshot(); return; }
  if (sessionState.arcSaveTimer) clearTimeout(sessionState.arcSaveTimer);
  sessionState.arcSaveTimer = setTimeout(attemptArcAutosave, AUTOSAVE_DEBOUNCE_MS);
}

async function attemptArcAutosave() {
  sessionState.arcSaveTimer = null;
  if (spcUseLocalAutosave()) return spcWriteLocalSnapshot();
  const aid = sessionState.currentArcId;
  if (!aid) return;
  if (sessionState.arcSaveGen === sessionState.arcLastSavedGen) return;
  if (sessionState.arcSaveInFlight) return;
  sessionState.arcSaveInFlight = true;
  setCanvasSavedState('saving');
  try {
    // Nested arcs: the visible arc frame may include nodes/collections/edges
    // from the current arc and its descendants. Preserve each item's origin
    // so editing a child-arc frame card saves back to that child arc instead
    // of flattening everything into the parent.
    const originIds = new Set();
    (sessionState.arcBlocks.nodes || []).forEach(n => originIds.add(String(n._origin_arc_id || aid)));
    (sessionState.arcBlocks.collections || []).forEach(c => originIds.add(String(c._origin_arc_id || aid)));
    (sessionState.arcBlocks.edges || []).forEach(e => originIds.add(String(e._origin_arc_id || aid)));
    if (!originIds.size) originIds.add(String(aid));

    for (const oid of originIds) {
      const arc = sessionState.arcs.find(a => String(a.id) === String(oid));
      if (!arc) continue;
      const existingBlocks = arc.blocks || {};
      const payload = {
        ...existingBlocks,
        nodes: (sessionState.arcBlocks.nodes || [])
          .filter(n => String(n._origin_arc_id || aid) === String(oid))
          .map(_stripArcBlockItem),
        collections: (sessionState.arcBlocks.collections || [])
          .filter(c => String(c._origin_arc_id || aid) === String(oid))
          .map(_stripArcBlockItem),
        edges: (sessionState.arcBlocks.edges || [])
          .filter(e => String(e._origin_arc_id || aid) === String(oid))
          .map(_stripArcBlockItem),
      };
      await sbFetch('arcs?id=eq.' + encodeURIComponent(oid), {
        method: 'PATCH',
        prefer: 'return=minimal',
        body: JSON.stringify({ blocks: payload }),
      });
      arc.blocks = payload;
    }
    sessionState.arcLastSavedGen = sessionState.arcSaveGen;
    if (spcUseLocalAutosave()) return spcWriteLocalSnapshot();
    setCanvasSavedState('saved');
  } catch (e) {
    if (spcUseLocalAutosave()) return spcWriteLocalSnapshot();
    console.warn('Arc autosave failed:', e.message);
    setCanvasSavedState('error');
  } finally {
    sessionState.arcSaveInFlight = false;
  }
}

// Mark campaign blocks dirty so they get autosaved.
function markCampaignDirty() {
  if (loadingSession) return;
  if (!sessionState.currentCampaignId) return;
  sessionState.campaignSaveGen++;
  setCanvasSavedState('dirty');
  if (spcUseLocalAutosave()) { spcScheduleLocalSnapshot(); return; }
  if (sessionState.campaignSaveTimer) clearTimeout(sessionState.campaignSaveTimer);
  sessionState.campaignSaveTimer = setTimeout(attemptCampaignAutosave, AUTOSAVE_DEBOUNCE_MS);
}

async function attemptCampaignAutosave() {
  sessionState.campaignSaveTimer = null;
  if (spcUseLocalAutosave()) return spcWriteLocalSnapshot();
  const cid = sessionState.currentCampaignId;
  if (!cid) return;
  if (sessionState.campaignSaveGen === sessionState.campaignLastSavedGen) return;
  if (sessionState.campaignSaveInFlight) return;     // simple lock; another change will retry
  sessionState.campaignSaveInFlight = true;
  setCanvasSavedState('saving');
  try {
    // Preserve any keys we don't actively manage (e.g. party setup at
    // camp.blocks.party). Only overwrite nodes/collections/edges, which
    // this autosave path owns. Without the spread, a CR change on an
    // encounter (which can indirectly trigger campaign autosave via
    // serializeCanvas reconciling campaign-scope nodes) would wipe party.
    const camp = sessionState.campaigns.find(c => String(c.id) === String(cid));
    const existingBlocks = (camp && camp.blocks) ? camp.blocks : {};
    const payload = {
      ...existingBlocks,
      nodes:       sessionState.campaignBlocks.nodes       || [],
      collections: sessionState.campaignBlocks.collections || [],
      edges:       sessionState.campaignBlocks.edges       || [],
    };
    await sbFetch('campaigns?id=eq.' + cid, {
      method: 'PATCH',
      prefer: 'return=minimal',
      body: JSON.stringify({ blocks: payload }),
    });
    if (camp) camp.blocks = payload;
    sessionState.campaignLastSavedGen = sessionState.campaignSaveGen;
    if (spcUseLocalAutosave()) return spcWriteLocalSnapshot();
    setCanvasSavedState('saved');
  } catch (e) {
    if (spcUseLocalAutosave()) return spcWriteLocalSnapshot();
    console.warn('Campaign autosave failed:', e.message);
    setCanvasSavedState('error');
  } finally {
    sessionState.campaignSaveInFlight = false;
  }
}

// Resolve a node ID across all three scopes (session canvas, campaign
// frame). Used by edge-resolution code so cross-scope edges work.
function resolveNodeAnyScope(nodeId) {
  const sn = state.nodes.get(nodeId);
  if (sn) return { node: sn, scope: 'session', el: sn.el };
  const cn = (sessionState.campaignBlocks.nodes || []).find(n => n.id === nodeId);
  if (cn) {
    // Frame nodes don't have an `el` like canvas nodes do; the renderer
    // gives each frame card a data-frame-node-id attribute we can lookup.
    const el = document.querySelector('.frame-card[data-frame-node-id="' + nodeId + '"]');
    return { node: cn, scope: 'campaign', el };
  }
  return null;
}

// ── CAMPAIGN FRAME RENDER ────────────────────────────────
// Each campaign-scope node either:
//   • appears on the canvas interior of its home session, or
//   • appears in the left frame on every other session of this campaign.
//
// Decision rule: is this node's home_session_id === currentSessionId?
function renderCampaignFrame() {
  const list = document.getElementById('campaign-frame-list');
  if (!list) return;
  const cid  = sessionState.currentSessionId;
  const all  = sessionState.campaignBlocks.nodes || [];
  const cols = sessionState.campaignBlocks.collections || [];
  // Stage 6d: previously filtered out home-native nodes (those rendered
  // on the canvas interior of their home session). Now they appear in
  // BOTH the canvas AND the frame on the home session, so users get
  // immediate visual confirmation when promoting via the in-editor pill.
  // Edges still resolve to the canvas representation first when both
  // exist (see resolveEdgeEndpoint).
  const frameNodes = all;

  if (!frameNodes.length && !cols.length) {
    list.innerHTML = '<div style="color:var(--steel-pale);font-size:0.55rem;font-family:JetBrains Mono,monospace;letter-spacing:0.05em;text-align:center;padding:14px 4px;opacity:0.5;line-height:1.4;">No promoted nodes yet. Use the <b>Wrap Session</b> button after a session to promote recurring NPCs, items, or scenes here.</div>';
    return;
  }

  // Build the membership lookup: which collection (if any) holds each
  // frame node. Used to skip nodes from the "uncollected" top section.
  const inCollectionByNode = {};
  cols.forEach(c => {
    (c.member_node_ids || []).forEach(id => { inCollectionByNode[id] = c.id; });
  });

  // Section 1: uncollected frame nodes (flat list at top)
  const uncollected = frameNodes.filter(n => !inCollectionByNode[n.id]);
  let html = uncollected.map(renderFrameCardHtml).join('');

  // Section 2: collections
  cols.forEach(c => {
    const collapsed = !!c.collapsed;
    const dimmed = sessionState.diminishedCollectionIds.has(c.id);
    const members = (c.member_node_ids || [])
      .map(mid => frameNodes.find(n => n.id === mid))
      .filter(Boolean);
    const count = members.length;
    html += `
      <div class="frame-collection ${collapsed ? 'collapsed' : ''} ${dimmed ? 'diminished' : ''}" data-collection-id="${c.id}">
        <div class="frame-collection-header" data-collection-id="${c.id}">
          <span class="frame-collection-tri">▼</span>
          <button class="frame-collection-diminish" data-collection-diminish="${c.id}"
                  title="${dimmed ? 'Make collection prominent again' : 'Diminish (mark not relevant to this session)'}"
                  >${dimmed ? '◐' : '◉'}</button>
          <span class="frame-collection-title" data-collection-title="${c.id}">${escHtml(c.title || 'Untitled')}</span>
          <span class="frame-collection-meta">${count} item${count===1?'':'s'}</span>
          <div class="anchor" data-anchor="mr" data-collection-id="${c.id}" data-scope="campaign-collection"></div>
        </div>
        <div class="frame-collection-members">
          ${members.map(renderFrameCardHtml).join('')}
        </div>
      </div>`;
  });

  list.innerHTML = html;

  // Wire frame card body clicks (open in side panel, or shift-toggle selection)
  list.querySelectorAll('.frame-card').forEach(card => {
    card.addEventListener('click', (e) => {
      if (e.target.closest('.anchor')) return;
      if (e.target.closest('.frame-card-diminish')) return;
      const id = card.dataset.frameNodeId;
      // Shift-click toggles selection (for focus mode multi-select).
      // Plain click opens the side-panel editor.
      if (e.shiftKey) {
        toggleFrameNodeSelection(id, 'campaign');
        return;
      }
      openFrameNodeInSidePanel(id);
    });
  });

  // Wire diminish buttons on cards
  list.querySelectorAll('.frame-card-diminish').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = btn.dataset.cardDiminish;
      toggleNodeDiminished(id);
    });
  });

  // Wire collection-header collapse + diminish + rename + click
  list.querySelectorAll('.frame-collection-header').forEach(header => {
    const cid = header.dataset.collectionId;
    header.addEventListener('click', (e) => {
      // Specific controls (anchor, diminish, title-edit) handle themselves
      if (e.target.closest('.anchor')) return;
      if (e.target.closest('.frame-collection-diminish')) return;
      if (e.target.classList.contains('frame-collection-title') && e.target.isContentEditable) return;
      // Plain click on the header = toggle collapsed
      toggleCollectionCollapsed(cid);
    });
  });
  list.querySelectorAll('.frame-collection-diminish').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = btn.dataset.collectionDiminish;
      toggleCollectionDiminished(id);
    });
  });
  // Inline rename: dblclick the title to edit
  list.querySelectorAll('.frame-collection-title').forEach(el => {
    el.addEventListener('dblclick', (e) => {
      e.stopPropagation();
      const id = el.dataset.collectionTitle;
      el.contentEditable = 'true';
      el.focus();
      // Select all
      const range = document.createRange();
      range.selectNodeContents(el);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
      const finish = () => {
        el.contentEditable = 'false';
        const c = sessionState.campaignBlocks.collections.find(c => c.id === id);
        if (c) {
          c.title = el.textContent.trim() || 'Untitled';
          markCampaignDirty();
          renderCampaignFrame();
        }
        el.removeEventListener('blur', finish);
        el.removeEventListener('keydown', onKey);
      };
      const onKey = (ev) => {
        if (ev.key === 'Enter') { ev.preventDefault(); el.blur(); }
        if (ev.key === 'Escape') { el.textContent = (sessionState.campaignBlocks.collections.find(c => c.id === id) || {}).title || ''; el.blur(); }
      };
      el.addEventListener('blur', finish);
      el.addEventListener('keydown', onKey);
    });
  });

  // Anchor wiring (same path as before — covers both card and header anchors)
  list.querySelectorAll('.anchor').forEach(a => {
    a.addEventListener('mousedown', (e) => {
      if (e.button === 0) e.stopPropagation();
    });
    a.addEventListener('click', (e) => {
      e.stopPropagation();
      handleFrameAnchorClick(a);
    });
  });
  // Re-apply multi-selected classes — innerHTML rebuilds wipe them.
  reapplyFrameSelectionClasses();
}

// Render a single frame card. Used for both uncollected and collection-member
// rendering — same shape, same data attributes.
function renderFrameCardHtml(n) {
  const def = BLOCK_TYPES[n.type] || BLOCK_TYPES.scene;
  const icon = def.icon;
  const dimmed = sessionState.diminishedNodeIds.has(n.id);
  return `
    <div class="frame-card ${dimmed ? 'diminished' : ''}" data-frame-node-id="${n.id}" title="${escAttr(def.label + ': ' + (n.title || ''))}">
      <button class="frame-card-diminish" data-card-diminish="${n.id}"
              title="${dimmed ? 'Make prominent again' : 'Diminish (not relevant to this session)'}"
              >${dimmed ? '◐' : '◉'}</button>
      <span class="frame-card-icon">${icon}</span>
      <span class="frame-card-title">${escHtml(n.title || def.defaultTitle || 'Node')}</span>
      <span class="frame-card-type">${escHtml(def.label)}</span>
      <div class="anchor" data-anchor="mr" data-node-id="${n.id}" data-scope="campaign"></div>
    </div>`;
}

// Toggle whether a frame card is diminished in the current session view.
// Per-session state (saves into sessions.blocks.frame_view).
function toggleNodeDiminished(nodeId) {
  if (sessionState.diminishedNodeIds.has(nodeId)) {
    sessionState.diminishedNodeIds.delete(nodeId);
  } else {
    sessionState.diminishedNodeIds.add(nodeId);
  }
  renderCampaignFrame();
  redrawEdges();
  markDirty();
}
function toggleCollectionDiminished(collectionId) {
  if (sessionState.diminishedCollectionIds.has(collectionId)) {
    sessionState.diminishedCollectionIds.delete(collectionId);
  } else {
    sessionState.diminishedCollectionIds.add(collectionId);
  }
  renderCampaignFrame();
  redrawEdges();
  markDirty();
}
function toggleCollectionCollapsed(collectionId) {
  const c = sessionState.campaignBlocks.collections.find(c => c.id === collectionId);
  if (!c) return;
  c.collapsed = !c.collapsed;
  renderCampaignFrame();
  redrawEdges();
  markCampaignDirty();
}

// Add a new empty collection. Triggered by the "+ Collection" footer button.
function addEmptyCollection() {
  if (!sessionState.currentCampaignId) {
    alert('No campaign loaded. Open a session first.');
    return;
  }
  const id = 'col_' + Math.random().toString(36).slice(2, 10);
  sessionState.campaignBlocks.collections = sessionState.campaignBlocks.collections || [];
  sessionState.campaignBlocks.collections.push({
    id,
    title: 'Untitled',
    member_node_ids: [],
    collapsed: false,
  });
  markCampaignDirty();
  renderCampaignFrame();
  // Auto-edit the title for naming
  setTimeout(() => {
    const el = document.querySelector(`.frame-collection-title[data-collection-title="${id}"]`);
    if (el) {
      const dbl = new MouseEvent('dblclick', { bubbles: true });
      el.dispatchEvent(dbl);
    }
  }, 30);
}

// Remove a node from any collection it's in. Used when demoting and on
// hard-delete paths (so dangling references don't accumulate).
function removeNodeFromAllCollections(nodeId) {
  (sessionState.campaignBlocks.collections || []).forEach(c => {
    const idx = (c.member_node_ids || []).indexOf(nodeId);
    if (idx >= 0) c.member_node_ids.splice(idx, 1);
  });
}

// Add a node to a collection (and remove it from any other it might be in,
// since membership is single).
function setNodeCollection(nodeId, collectionId) {
  removeNodeFromAllCollections(nodeId);
  if (!collectionId) return;     // null/empty = uncollected
  const c = (sessionState.campaignBlocks.collections || []).find(c => c.id === collectionId);
  if (!c) return;
  c.member_node_ids = c.member_node_ids || [];
  if (!c.member_node_ids.includes(nodeId)) c.member_node_ids.push(nodeId);
}

// ── ARC FRAME RENDER ──────────────────────────────────────
// Mirrors renderCampaignFrame but lays the strip out horizontally and reads
// from sessionState.arcBlocks. Card / collection markup uses `arc-` class
// prefixes for tier-specific styling; data attributes use `data-arc-*` so
// click handlers don't collide with the campaign tier.
function renderArcFrame() {
  const list = document.getElementById('arc-frame-list');
  if (!list) return;

  if (!sessionState.currentArcId) {
    list.innerHTML = '<div id="arc-frame-empty">This session is not assigned to an arc — promote nodes here only after the session has an arc.</div>';
    return;
  }

  const cid  = sessionState.currentSessionId;
  const all  = sessionState.arcBlocks.nodes || [];
  const cols = sessionState.arcBlocks.collections || [];
  // Stage 6d: home-native arc nodes appear in BOTH canvas and frame
  // (see renderCampaignFrame for rationale).
  const frameNodes = all;

  if (!frameNodes.length && !cols.length) {
    list.innerHTML = '<div id="arc-frame-empty">No arc-promoted nodes yet. Use Wrap Session to promote arc-recurring NPCs / scenes / items here.</div>';
    return;
  }

  const inCollectionByNode = {};
  cols.forEach(c => {
    (c.member_node_ids || []).forEach(id => { inCollectionByNode[id] = c.id; });
  });

  const uncollected = frameNodes.filter(n => !inCollectionByNode[n.id]);
  let html = uncollected.map(renderArcCardHtml).join('');

  cols.forEach(c => {
    const collapsed = !!c.collapsed;
    const dimmed = sessionState.diminishedArcCollectionIds.has(c.id);
    const members = (c.member_node_ids || [])
      .map(mid => frameNodes.find(n => n.id === mid))
      .filter(Boolean);
    const count = members.length;
    html += `
      <div class="arc-collection ${collapsed ? 'collapsed' : ''} ${dimmed ? 'diminished' : ''}" data-arc-collection-id="${c.id}">
        <div class="arc-collection-header" data-arc-collection-id="${c.id}">
          <span class="arc-collection-tri">▶</span>
          <button class="arc-collection-diminish" data-arc-collection-diminish="${c.id}"
                  title="${dimmed ? 'Make collection prominent again' : 'Diminish (mark not relevant to this session)'}"
                  >${dimmed ? '◐' : '◉'}</button>
          <span class="arc-collection-title" data-arc-collection-title="${c.id}">${escHtml(c.title || 'Untitled')}</span>
          <span class="arc-collection-meta">${count} item${count === 1 ? '' : 's'}</span>
          <div class="anchor" data-anchor="bc" data-arc-collection-id="${c.id}" data-scope="arc-collection"></div>
        </div>
        <div class="arc-collection-members">
          ${members.map(renderArcCardHtml).join('')}
        </div>
      </div>`;
  });

  list.innerHTML = html;

  // Wire card body clicks → open in side panel (plain) or toggle selection (shift)
  list.querySelectorAll('.arc-card').forEach(card => {
    card.addEventListener('click', (e) => {
      if (e.target.closest('.anchor')) return;
      if (e.target.closest('.arc-card-diminish')) return;
      const id = card.dataset.arcNodeId;
      if (e.shiftKey) {
        toggleFrameNodeSelection(id, 'arc');
        return;
      }
      openArcFrameNodeInSidePanel(id);
    });
  });

  // Card diminish toggle
  list.querySelectorAll('.arc-card-diminish').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = btn.dataset.arcCardDiminish;
      toggleArcNodeDiminished(id);
    });
  });

  // Collection header click → toggle collapse (unless on a child control)
  list.querySelectorAll('.arc-collection-header').forEach(header => {
    const cid = header.dataset.arcCollectionId;
    header.addEventListener('click', (e) => {
      if (e.target.closest('.anchor')) return;
      if (e.target.closest('.arc-collection-diminish')) return;
      if (e.target.classList.contains('arc-collection-title') && e.target.isContentEditable) return;
      toggleArcCollectionCollapsed(cid);
    });
  });
  list.querySelectorAll('.arc-collection-diminish').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = btn.dataset.arcCollectionDiminish;
      toggleArcCollectionDiminished(id);
    });
  });
  // Inline rename on dblclick
  list.querySelectorAll('.arc-collection-title').forEach(el => {
    el.addEventListener('dblclick', (e) => {
      e.stopPropagation();
      const id = el.dataset.arcCollectionTitle;
      el.contentEditable = 'true';
      el.focus();
      const range = document.createRange();
      range.selectNodeContents(el);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
      const finish = () => {
        el.contentEditable = 'false';
        const c = sessionState.arcBlocks.collections.find(c => c.id === id);
        if (c) {
          c.title = el.textContent.trim() || 'Untitled';
          markArcDirty();
          renderArcFrame();
        }
        el.removeEventListener('blur', finish);
        el.removeEventListener('keydown', onKey);
      };
      const onKey = (ev) => {
        if (ev.key === 'Enter') { ev.preventDefault(); el.blur(); }
        if (ev.key === 'Escape') {
          el.textContent = (sessionState.arcBlocks.collections.find(c => c.id === id) || {}).title || '';
          el.blur();
        }
      };
      el.addEventListener('blur', finish);
      el.addEventListener('keydown', onKey);
    });
  });

  // Anchor clicks (cards + collection headers)
  list.querySelectorAll('.anchor').forEach(a => {
    a.addEventListener('mousedown', (e) => {
      if (e.button === 0) e.stopPropagation();
    });
    a.addEventListener('click', (e) => {
      e.stopPropagation();
      handleArcFrameAnchorClick(a);
    });
  });
  reapplyFrameSelectionClasses();
}

function renderArcCardHtml(n) {
  const def = BLOCK_TYPES[n.type] || BLOCK_TYPES.scene;
  const dimmed = sessionState.diminishedArcNodeIds.has(n.id);
  return `
    <div class="arc-card ${dimmed ? 'diminished' : ''}" data-arc-node-id="${n.id}" title="${escAttr(def.label + ': ' + (n.title || ''))}">
      <button class="arc-card-diminish" data-arc-card-diminish="${n.id}"
              title="${dimmed ? 'Make prominent again' : 'Diminish (not relevant to this session)'}"
              >${dimmed ? '◐' : '◉'}</button>
      <span class="arc-card-icon">${def.icon}</span>
      <span class="arc-card-title">${escHtml(n.title || def.defaultTitle || 'Node')}</span>
      <span class="arc-card-type">${escHtml(def.label)}</span>
      <div class="anchor" data-anchor="bc" data-arc-node-id="${n.id}" data-scope="arc"></div>
    </div>`;
}

function toggleArcNodeDiminished(nodeId) {
  if (sessionState.diminishedArcNodeIds.has(nodeId)) sessionState.diminishedArcNodeIds.delete(nodeId);
  else sessionState.diminishedArcNodeIds.add(nodeId);
  renderArcFrame();
  redrawEdges();
  markDirty();
}
function toggleArcCollectionDiminished(collectionId) {
  if (sessionState.diminishedArcCollectionIds.has(collectionId)) sessionState.diminishedArcCollectionIds.delete(collectionId);
  else sessionState.diminishedArcCollectionIds.add(collectionId);
  renderArcFrame();
  redrawEdges();
  markDirty();
}
function toggleArcCollectionCollapsed(collectionId) {
  const c = sessionState.arcBlocks.collections.find(c => c.id === collectionId);
  if (!c) return;
  c.collapsed = !c.collapsed;
  renderArcFrame();
  redrawEdges();
  markArcDirty();
}

function addEmptyArcCollection() {
  if (!sessionState.currentArcId) {
    alert('This session is not assigned to an arc, so arc-scoped collections can\'t be created here.');
    return;
  }
  const id = 'arccol_' + Math.random().toString(36).slice(2, 10);
  sessionState.arcBlocks.collections = sessionState.arcBlocks.collections || [];
  sessionState.arcBlocks.collections.push({
    id, title: 'Untitled', member_node_ids: [], collapsed: false,
  });
  markArcDirty();
  renderArcFrame();
  setTimeout(() => {
    const el = document.querySelector(`.arc-collection-title[data-arc-collection-title="${id}"]`);
    if (el) el.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
  }, 30);
}

function removeArcNodeFromAllCollections(nodeId) {
  (sessionState.arcBlocks.collections || []).forEach(c => {
    const idx = (c.member_node_ids || []).indexOf(nodeId);
    if (idx >= 0) c.member_node_ids.splice(idx, 1);
  });
}
function setArcNodeCollection(nodeId, collectionId) {
  removeArcNodeFromAllCollections(nodeId);
  if (!collectionId) return;
  const c = (sessionState.arcBlocks.collections || []).find(c => c.id === collectionId);
  if (!c) return;
  c.member_node_ids = c.member_node_ids || [];
  if (!c.member_node_ids.includes(nodeId)) c.member_node_ids.push(nodeId);
}

// Open an arc-frame node in the side panel for editing.
function openArcFrameNodeInSidePanel(nodeId) {
  const an = (sessionState.arcBlocks.nodes || []).find(n => n.id === nodeId);
  if (!an) return;
  const def = BLOCK_TYPES[an.type] || BLOCK_TYPES.scene;
  spOpenFrameNode = an;          // shared editing buffer with campaign frame
  spOpenFrameNodeTier = 'arc';   // route commits to arcBlocks
  openNodeId = '__frame__' + an.id;
  spIcon.textContent      = def.icon;
  spTypeBadge.textContent = def.label;
  spTitle.value = an.title || def.defaultTitle || 'Untitled';
  updateNameForgeTitleButton(an);
  renderSidePanelBody({ ...an, type: an.type, fields: an.fields || {} }, def);
  refreshScopePill();
  sidePanel.classList.add('open');
  document.querySelectorAll('.arc-card.selected, .frame-card.selected').forEach(el => el.classList.remove('selected'));
  const card = document.querySelector('.arc-card[data-arc-node-id="' + nodeId + '"]');
  if (card) card.classList.add('selected');
}

// Anchor click handler for arc tier. Mirrors handleFrameAnchorClick but
// the ID prefix for collection endpoints is `arccol:` (so cross-scope
// edge resolution can disambiguate arc collections from campaign
// collections — `col:` continues to mean campaign collection).
function handleArcFrameAnchorClick(anchorEl) {
  const isCol = !!anchorEl.dataset.arcCollectionId;
  const id = isCol
    ? ('arccol:' + anchorEl.dataset.arcCollectionId)
    : anchorEl.dataset.arcNodeId;
  const anchorKey = anchorEl.dataset.anchor;
  if (!state.pendingAnchor) {
    anchorEl.classList.add('active');
    state.pendingAnchor = {
      nodeId: id,
      anchor: anchorKey,
      anchorEl,
      scope: isCol ? 'arc-collection' : 'arc',
    };
    document.body.classList.add('connecting');
    showPendingFrom(anchorEl);
    return;
  }
  const p = state.pendingAnchor;
  if (p.nodeId === id && p.anchor === anchorKey) { clearPending(); return; }
  if (p.nodeId === id) { clearPending(); return; }
  createEdge(
    { nodeId: p.nodeId, anchor: p.anchor },
    { nodeId: id,        anchor: anchorKey },
    'forward'
  );
  clearPending();
  redrawEdges();
}

function handleFrameAnchorClick(anchorEl) {
  // Anchors live on either a frame card (data-node-id) or a collection
  // header (data-collection-id). Both are valid edge endpoints. We use a
  // synthetic id prefix `col:<id>` for collection endpoints so the rest
  // of the edge-rendering machinery can disambiguate.
  const isCol = !!anchorEl.dataset.collectionId;
  const id = isCol ? ('col:' + anchorEl.dataset.collectionId) : anchorEl.dataset.nodeId;
  const anchorKey = anchorEl.dataset.anchor;
  if (!state.pendingAnchor) {
    anchorEl.classList.add('active');
    state.pendingAnchor = {
      nodeId: id,
      anchor: anchorKey,
      anchorEl,
      scope: isCol ? 'campaign-collection' : 'campaign',
    };
    document.body.classList.add('connecting');
    showPendingFrom(anchorEl);
    return;
  }
  const p = state.pendingAnchor;
  if (p.nodeId === id && p.anchor === anchorKey) { clearPending(); return; }
  if (p.nodeId === id) { clearPending(); return; }
  createEdge(
    { nodeId: p.nodeId, anchor: p.anchor },
    { nodeId: id,        anchor: anchorKey },
    'forward'
  );
  clearPending();
  redrawEdges();
}

// Open a campaign-frame node in the side panel for editing.
// Edits write back to sessionState.campaignBlocks (then autosave to
// campaigns.blocks via markCampaignDirty()).
function openFrameNodeInSidePanel(nodeId) {
  const cn = (sessionState.campaignBlocks.nodes || []).find(n => n.id === nodeId);
  if (!cn) return;
  const def = BLOCK_TYPES[cn.type] || BLOCK_TYPES.scene;
  spOpenFrameNode = cn;
  spOpenFrameNodeTier = 'campaign';
  openNodeId = '__frame__' + cn.id;
  spIcon.textContent      = def.icon;
  spTypeBadge.textContent = def.label;
  spTitle.value = cn.title || def.defaultTitle || 'Untitled';
  updateNameForgeTitleButton(cn);
  renderSidePanelBody({ ...cn, type: cn.type, fields: cn.fields || {} }, def);
  refreshScopePill();
  sidePanel.classList.add('open');
  document.querySelectorAll('.frame-card.selected, .arc-card.selected').forEach(el => el.classList.remove('selected'));
  const card = document.querySelector('.frame-card[data-frame-node-id="' + nodeId + '"]');
  if (card) card.classList.add('selected');
}
let spOpenFrameNode = null;
let spOpenFrameNodeTier = null;   // 'campaign' | 'arc' — routes side-panel commits

// ── SAVE NOW (toolbar button + Save & Close) ──
async function saveCurrentSession() {
  if (!sessionState.currentSessionId) {
    alert('No session loaded — open one from the Sessions menu first.');
    return;
  }
  if (spcUseLocalAutosave()) return flushSaveNow();
  // If nothing is dirty, still feel responsive — flash 'saved' so the user gets feedback
  if (saveGen === lastSavedGen) {
    setCanvasSavedState('saved');
    return;
  }
  await flushSaveNow();
}

// ── FLAVOR WORD LISTS ────────────────────────────────────
// Curated short adjectives + descriptive nouns used to disambiguate
// per-instance monsters in encounter groups. Mix of physical features,
// clothing details, and mannerisms — alphabetic so the encounter's
// flavor letter (A, B, C, …) maps directly to a descriptor word that
// shares its first letter.
//
// Naming convention: prefer evocative single words or hyphenated short
// phrases. Avoid modern-sounding words. Each letter has 8-12 entries
// to give re-roll some variety.
const FLAVOR_WORDS = {
  A: ['Ash-streaked','Ascot-clad','Apron-bound','Arrow-scarred','Antler-helmed','Acrid','Auburn','Antlered'],
  B: ['Bristle-bearded','Bald','Bandaged','Barrel-chested','Bone-shod','Bowlegged','Bashful','Bellowing','Brindled','Buckle-laden','Black-eyed','Bone-pale'],
  C: ['Cracked-tooth','Cloaked','Crooked-nose','Cinder-burnt','Coughing','Cowled','Cantankerous','Cudgel-wielding','Carrion-stained','Clawed','Charred'],
  D: ['Drooping-eyed','Doublet-clad','Dappled','Dribbling','Dust-caked','Dour','Dagger-pierced','Drum-bellied','Dusky'],
  E: ['Ember-eyed','Eel-skinned','Ear-clipped','Eyepatched','Eldritch','Emaciated'],
  F: ['Forked-tongue','Furred','Foul-breathed','Frostbitten','Filed-tooth','Famished','Flax-haired','Fang-bared','Flat-nosed','Fettered','Furrow-browed'],
  G: ['Gristle-jawed','Gauntlet-shod','Gnarled','Grease-streaked','Glowering','Greaved','Gaunt','Greasy','Glassy-eyed','Grizzled'],
  H: ['Horned','Hooded','Hunchbacked','Hard-eyed','Hairless','Hollow-cheeked','Hawk-nosed','Hairy','Honey-skinned','Husky'],
  I: ['Iron-jawed','Iridescent','Inkstained','Imp-faced','Ichor-flecked','Iron-shod'],
  J: ['Jaw-broken','Jeweled','Jagged','Jowled','Jittery','Jet-haired','Jutting-chinned','Jangling'],
  K: ['Knot-bearded','Kerchiefed','Knife-thin','Knock-kneed','Kindly-eyed','Keen-eyed'],
  L: ['Limping','Lanky','Lopsided','Leather-bound','Long-jawed','Lurching','Lank-haired','Liver-spotted','Lice-ridden','Lupine'],
  M: ['Mangled','Mottled','Mossy','Mailed','Murky-eyed','Mumbling','Manacled','Mute','Mud-streaked'],
  N: ['Notched-ear','Net-bearer','Nail-bitten','Narrow-eyed','Notch-toothed','Necklaced','Night-clad','Noseless'],
  O: ['One-eyed','Oily','Ochre-skinned','Owl-eyed','Ochre-clad','Ornery','Oak-skinned','Onyx-eyed'],
  P: ['Pock-faced','Pale-eyed','Pelt-clad','Pugnose','Pinch-faced','Pierced','Pointy-eared','Plumed','Powdered','Pitchstained'],
  Q: ['Quaking','Quartz-eyed','Quilled','Quick-tongued','Querulous'],
  R: ['Rust-streaked','Ruddy','Ragged','Ringed','Raven-haired','Rope-belted','Rotten-toothed','Rune-marked','Reedy','Rasping','Rind-skinned'],
  S: ['Scarred','Scaled','Sallow','Sooty','Scowling','Squat','Snaggle-toothed','Spit-flecked','Sweat-soaked','Slouched','Sinewed','Sneering'],
  T: ['Tattooed','Tar-stained','Toothless','Tall-eared','Tangled','Tusked','Tongue-pierced','Thread-clad','Thunder-voiced','Thin-lipped','Trembling'],
  U: ['Unkempt','Umber-skinned','Unshorn','Underbitten','Ulcerated','Upturned-nose','Unblinking'],
  V: ['Veiled','Vulture-eyed','Velvet-cloaked','Verminous','Vapor-breathed','Violet-eyed','Vicious'],
  W: ['Warted','Wiry','Wide-eyed','Wolfish','Wattled','Wax-pale','Whip-marked','Withered'],
  X: ['Xanthous','Xeric','X-scarred'],
  Y: ['Yellow-eyed','Yawning','Yoked','Yew-bowed','Yellow-toothed'],
  Z: ['Zigzag-scarred','Zealot-marked','Zinc-pale'],
};

// Pick a random word starting with the given letter, optionally avoiding
// a previously-picked word so re-roll yields something different.
function randomFlavorWord(letter, avoid) {
  const L = String(letter).toUpperCase();
  let pool = FLAVOR_WORDS[L] || FLAVOR_WORDS.A;
  if (avoid && pool.length > 1) {
    const filtered = pool.filter(w => w !== avoid);
    if (filtered.length) pool = filtered;
  }
  return pool[Math.floor(Math.random() * pool.length)];
}

// Walk the alphabet from `startLetter`, returning the letter at offset `n`.
// Wraps past Z back to A. n=0 returns startLetter itself.
function alphabetAtOffset(startLetter, n) {
  const start = (String(startLetter).toUpperCase().charCodeAt(0) - 65 + 26) % 26;
  return String.fromCharCode(65 + ((start + n) % 26));
}


// Single source of truth for the seven node types. Each `fields` entry is
// a row in the side-panel form. `summary: true` marks the field whose value
// gets shown on the canvas face beneath the title.
const BLOCK_TYPES = {

  scene: {
    label: 'Scene', icon: '🏔️', size: 'double-tall', defaultTitle: 'New Scene',
    fields: [
      { key: 'location',    label: 'Location Name',  type: 'text',   group: 'Location', placeholder: 'e.g. The Sunken Crypt' },
      { key: 'area_type',   label: 'Area Type',      type: 'select', group: 'Location',
        options: ['Dungeon','Wilderness','Urban','Aquatic','Aerial','Planar','Cave','Ruin'] },
      { key: 'description', label: 'Description / Boxed Text', type: 'textarea', group: 'Location',
        placeholder: 'What the party sees, hears, smells on arrival…', rows: 4, fullWidth: true, summary: true },
      { key: 'lighting',    label: 'Lighting',       type: 'select', group: 'Environment',
        options: ['Darkness','Dim Light','Bright Light','Magical Darkness'] },
      { key: 'terrain',     label: 'Terrain',        type: 'select', group: 'Environment',
        options: ['Normal','Difficult','Very Difficult','Underwater','Aerial'] },
      { key: 'air',         label: 'Air / Atmosphere', type: 'select', group: 'Environment',
        options: ['Clean','Toxic / Gas','Smoky','Poisonous','Thin Air'] },
      { key: 'sound',       label: 'Sound',          type: 'select', group: 'Environment',
        options: ['Normal','Echoing','Silent','Loud','Muffled'] },
      { key: 'event_trigger', label: 'Random Event Trigger', type: 'select', group: 'Encounters & Events',
        options: ['Enter scene','End of each round','On loud noise','On failed save','Manually only'], fullWidth: true },
      { key: 'hazard',      label: 'Custom Hazard / Effect (descriptive)', type: 'textarea', group: 'Encounters & Events',
        placeholder: 'e.g. Rising water +1 ft per round after round 3…', rows: 2, fullWidth: true },

      // ── Embedded hazard mechanics. Same shape as Trap. Field keys are
      //    prefixed `haz_` so they don't collide with any future Scene field
      //    additions, and so the rollout helpers can disambiguate.
      { key: 'haz_kind',     label: 'Hazard Kind',  type: 'select', group: 'Hazard Mechanics',
        options: ['Atmospheric','Magical Effect','Environmental','Trap-like','Other'] },
      { key: 'haz_trigger',  label: 'Hazard Trigger', type: 'textarea', group: 'Hazard Mechanics',
        placeholder: 'When does the hazard fire? e.g. "Each round inside the cloud", "On crossing the threshold"', rows: 2, fullWidth: true },
      { key: 'haz_perc_dc',  label: 'Perception DC (notice)',    type: 'number', group: 'Hazard Mechanics', placeholder: '13' },
      { key: 'haz_inv_dc',   label: 'Investigation DC (analyze)', type: 'number', group: 'Hazard Mechanics', placeholder: '15' },
      { key: 'haz_disarm_dc',label: 'Disarm DC (suppress)',       type: 'number', group: 'Hazard Mechanics', placeholder: '15' },
      { key: 'haz_save_stat',label: 'Saving Throw',  type: 'select', group: 'Hazard Mechanics',
        options: ['DEX','CON','STR','WIS','INT','CHA'] },
      { key: 'haz_save_dc',  label: 'Save DC',       type: 'number', group: 'Hazard Mechanics', placeholder: '15' },
      { key: 'haz_damage',   label: 'Damage Dice',   type: 'text',   group: 'Hazard Mechanics', placeholder: '2d6' },
      { key: 'haz_dmg_type', label: 'Damage Type',   type: 'select', group: 'Hazard Mechanics',
        options: ['poison','piercing','bludgeoning','slashing','fire','cold','lightning','acid','necrotic','radiant','thunder','psychic','force'] },
      { key: 'haz_condition',label: 'Condition on Fail', type: 'text', group: 'Hazard Mechanics', placeholder: 'e.g. Poisoned, Restrained…' },
      { key: 'haz_effect',   label: 'Full Effect Description', type: 'textarea', group: 'Hazard Mechanics',
        placeholder: 'What happens on hit / fail / save…', rows: 3, fullWidth: true },

      { key: 'notes',       label: 'Director Notes', type: 'textarea', group: 'Director Notes',
        placeholder: 'Pacing, hooks, transitions…', rows: 3, fullWidth: true },
    ],
  },

  encounter: {
    label: 'Encounter', icon: '⚔️', size: 'double-square', defaultTitle: 'New Encounter',
    fields: [
      { key: 'tactics',    label: 'Tactics Notes',   type: 'textarea', group: 'Combat Setup',
        placeholder: 'Opening moves, positioning, focus targets…', rows: 3, fullWidth: true, summary: true },
      { key: 'difficulty', label: 'Difficulty',      type: 'select', group: 'Combat Setup',
        options: ['Trivial','Easy','Medium','Hard','Deadly','Extreme'] },
      { key: 'xp',         label: 'XP Award',        type: 'text',   group: 'Combat Setup', placeholder: 'e.g. 11,500' },
      { key: 'cr',         label: 'Total CR',        type: 'text',   group: 'Combat Setup', placeholder: 'e.g. 10' },
      { key: 'ev',         label: 'Encounter Budget (EV)', type: 'text', group: 'Combat Setup', placeholder: 'Draw Steel EV total' },
      { key: 'map',        label: 'Map / Location Description', type: 'textarea', group: 'Battlefield',
        placeholder: 'Layout, cover, elevation, choke points…', rows: 2, fullWidth: true },
      { key: 'terrain',    label: 'Special Terrain / Hazards',  type: 'textarea', group: 'Battlefield',
        placeholder: 'e.g. Lava pits, rotating pillars, magical fields…', rows: 2, fullWidth: true },
      { key: 'victory',    label: 'Victory Condition',  type: 'textarea', group: 'Victory & Defeat',
        placeholder: 'What counts as winning?', rows: 2 },
      { key: 'defeat',     label: 'Defeat / Complication', type: 'textarea', group: 'Victory & Defeat',
        placeholder: 'What happens if they lose or flee?', rows: 2 },
      { key: 'notes',      label: 'Director Notes',  type: 'textarea', group: 'Director Notes',
        placeholder: 'Post-combat hooks, loot narrative…', rows: 3, fullWidth: true },
    ],
  },

  trap: {
    label: 'Trap / Hazard', icon: '🪤', size: 'double-tall', defaultTitle: 'New Trap',
    fields: [
      { key: 'trigger', label: 'Trigger', type: 'select', group: 'Trap Details',
        options: ['Pressure plate','Trip wire','Magic sensor','Proximity','Weight','Sound','Ranged touch'] },
      { key: 'reset',   label: 'Reset',   type: 'select', group: 'Trap Details',
        options: ['Manual','Automatic','Once only','Magical'] },
      { key: 'trigger_desc', label: 'Trigger Description', type: 'textarea', group: 'Trap Details',
        placeholder: 'Where it is, how it\'s hidden…', rows: 2, fullWidth: true, summary: true },
      { key: 'perc_dc',    label: 'Perception DC',    type: 'number', group: 'Detection & Disarming', placeholder: '13' },
      { key: 'inv_dc',     label: 'Investigation DC', type: 'number', group: 'Detection & Disarming', placeholder: '15' },
      { key: 'disarm_dc',  label: 'Disarm DC',        type: 'number', group: 'Detection & Disarming', placeholder: '15' },
      { key: 'disarm_method', label: 'Disarm Method', type: 'textarea', group: 'Detection & Disarming',
        placeholder: 'Tools required, skill checks…', rows: 2, fullWidth: true },
      { key: 'save_stat',  label: 'Saving Throw',     type: 'select', group: 'Effect',
        options: ['DEX','CON','STR','WIS','INT','CHA'] },
      { key: 'save_dc',    label: 'Save DC',          type: 'number', group: 'Effect', placeholder: '15' },
      { key: 'damage',     label: 'Damage Dice',      type: 'text',   group: 'Effect', placeholder: '2d10' },
      { key: 'dmg_type',   label: 'Damage Type',      type: 'select', group: 'Effect',
        options: ['poison','piercing','bludgeoning','slashing','fire','cold','lightning','acid','necrotic','radiant','thunder','psychic','force'] },
      { key: 'condition',  label: 'Condition on Fail', type: 'text',  group: 'Effect', placeholder: 'e.g. Poisoned, Prone…' },
      { key: 'effect',     label: 'Full Effect Description', type: 'textarea', group: 'Effect',
        placeholder: 'What happens on hit / fail…', rows: 3, fullWidth: true },
      { key: 'notes',      label: 'Director Notes',   type: 'textarea', group: 'Director Notes',
        placeholder: 'Narrative context, loot inside…', rows: 2, fullWidth: true },
    ],
  },

  npc: {
    label: 'NPC', icon: '🧑', size: 'single', defaultTitle: 'New NPC',
    fields: [
      { key: 'name',       label: 'Full Name', type: 'text',   group: 'Identity', placeholder: 'e.g. Vrakar the Bound' },
      { key: 'role',       label: 'Role',      type: 'select', group: 'Identity',
        options: ['Ally','Neutral','Enemy','Boss','Patron','Contact','Bystander'] },
      { key: 'ancestry',   label: 'Ancestry / Race', type: 'text', group: 'Identity', placeholder: 'e.g. Human, Elf, Undead…' },
      { key: 'occupation', label: 'Occupation / Title', type: 'text', group: 'Identity', placeholder: 'e.g. Cult Leader, Merchant' },
      { key: 'appearance', label: 'Appearance / First Impression', type: 'textarea', group: 'Identity',
        placeholder: 'What the party notices first…', rows: 2, fullWidth: true, summary: true },
      { key: 'motivations', label: 'Motivations (comma-separated)', type: 'text', group: 'Psychology',
        placeholder: 'Power, Revenge, Survival…', fullWidth: true },
      { key: 'pitfalls',    label: 'Pitfalls / Weaknesses',         type: 'text', group: 'Psychology',
        placeholder: 'Pride, Fear of failure…', fullWidth: true },
      { key: 'mannerism',   label: 'Mannerism / Voice',             type: 'textarea', group: 'Psychology',
        placeholder: 'Speaks in riddles, never makes eye contact…', rows: 2, fullWidth: true },
      { key: 'patience',    label: 'Patience (rounds)', type: 'number', group: 'Interaction', placeholder: '4' },
      { key: 'attitude',    label: 'Starting Attitude', type: 'select', group: 'Interaction',
        options: ['Hostile','Unfriendly','Indifferent','Friendly','Helpful'] },
      { key: 'hook1',       label: 'Dialogue Hook 1',   type: 'text', group: 'Interaction',
        placeholder: 'Opening line or key phrase…', fullWidth: true },
      { key: 'hook2',       label: 'Dialogue Hook 2',   type: 'text', group: 'Interaction',
        placeholder: 'Information they might reveal…', fullWidth: true },
      { key: 'secret',      label: 'Secret (hidden until revealed)', type: 'textarea', group: 'Interaction',
        placeholder: 'What they\'re hiding, their true agenda…', rows: 2, fullWidth: true },
      { key: 'notes',       label: 'Director Notes',    type: 'textarea', group: 'Director Notes',
        placeholder: 'Tactics if combat, fallback plans…', rows: 2, fullWidth: true },
    ],
  },

  clue: {
    label: 'Clue', icon: '🔍', size: 'single', defaultTitle: 'New Clue',
    fields: [
      { key: 'clue_title', label: 'Clue Title / Name', type: 'text', group: 'Clue Details',
        placeholder: 'e.g. The Missing Symbol', fullWidth: true },
      { key: 'where',      label: 'Where Found', type: 'textarea', group: 'Clue Details',
        placeholder: 'Location, container, person…', rows: 2, fullWidth: true },
      { key: 'reveals',    label: 'What It Reveals', type: 'textarea', group: 'Clue Details',
        placeholder: 'The information or lead this clue provides…', rows: 3, fullWidth: true, summary: true },
      { key: 'passive_dc', label: 'Passive DC', type: 'number', group: 'Discovery', placeholder: '14' },
      { key: 'check_skill', label: 'Active Check', type: 'select', group: 'Discovery',
        options: ['Investigation','Perception','Arcana','History','Nature','Religion','Insight','Medicine'] },
      { key: 'active_dc',  label: 'Active DC',  type: 'number', group: 'Discovery', placeholder: '12' },
      { key: 'connects',   label: 'Connects To (scenes, NPCs, rewards…)', type: 'text', group: 'Connections',
        placeholder: 'e.g. Entry Hall Scene, Vrakar the Bound', fullWidth: true },
      { key: 'stakes',     label: 'Urgency / Stakes if Missed', type: 'textarea', group: 'Connections',
        placeholder: 'What happens if the party misses this clue?', rows: 2, fullWidth: true },
      { key: 'notes',      label: 'Director Notes', type: 'textarea', group: 'Director Notes',
        placeholder: 'How to surface the clue if players struggle…', rows: 2, fullWidth: true },
    ],
  },

  reward: {
    label: 'Reward', icon: '💰', size: 'single', defaultTitle: 'New Reward',
    fields: [
      { key: 'xp',        label: 'XP',           type: 'text',   group: 'Currency & Experience', placeholder: '11,500' },
      { key: 'gp',        label: 'Gold (gp)',    type: 'number', group: 'Currency & Experience', placeholder: '1200' },
      { key: 'sp',        label: 'Silver (sp)',  type: 'number', group: 'Currency & Experience', placeholder: '340' },
      { key: 'victories', label: 'Victories (DS)', type: 'number', group: 'Currency & Experience', placeholder: '2' },
      { key: 'item1',     label: 'Item 1',       type: 'text',   group: 'Magic Items',
        placeholder: 'e.g. Boots of Speed (requires attunement)', fullWidth: true, summary: true },
      { key: 'item2',     label: 'Item 2',       type: 'text',   group: 'Magic Items',
        placeholder: 'e.g. Scroll of Fireball', fullWidth: true },
      { key: 'item3',     label: 'Item 3',       type: 'text',   group: 'Magic Items',
        placeholder: 'e.g. Potion of Healing', fullWidth: true },
      { key: 'mundane',   label: 'Mundane Loot', type: 'textarea', group: 'Other',
        placeholder: 'Weapons, armor, supplies, gear…', rows: 2, fullWidth: true },
      { key: 'lore',      label: 'Lore / Story Reward', type: 'textarea', group: 'Other',
        placeholder: 'Information, contacts, favors, titles earned…', rows: 2, fullWidth: true },
      { key: 'notes',     label: 'Director Notes', type: 'textarea', group: 'Director Notes',
        placeholder: 'Distribution notes, who gets what…', rows: 2, fullWidth: true },
    ],
  },

  skillchallenge: {
    label: 'Skill Challenge', icon: '🎲', size: 'double-tall', defaultTitle: 'New Skill Challenge',
    fields: [
      { key: 'goal',       label: 'Goal / Objective', type: 'textarea', group: 'Setup',
        placeholder: 'What the party is trying to accomplish…', rows: 2, fullWidth: true, summary: true },
      { key: 'complexity', label: 'Complexity', type: 'select', group: 'Setup',
        options: ['1 (4 successes)','2 (6 successes)','3 (8 successes)','4 (10 successes)','5 (12 successes)'] },
      { key: 'failures',   label: 'Failures Allowed', type: 'number', group: 'Setup', placeholder: '3' },
      { key: 'time_limit', label: 'Time Limit',  type: 'text',   group: 'Setup', placeholder: 'e.g. 5 rounds, 1 hour, none' },
      { key: 'primary_dc', label: 'Primary DC',  type: 'number', group: 'Setup', placeholder: '15' },
      { key: 'primary_skills', label: 'Primary Skills', type: 'text', group: 'Skills',
        placeholder: 'e.g. Athletics, Acrobatics, Survival', fullWidth: true },
      { key: 'secondary_skills', label: 'Secondary Skills (one success only)', type: 'text', group: 'Skills',
        placeholder: 'e.g. Insight, Persuasion', fullWidth: true },
      { key: 'success',    label: 'On Success', type: 'textarea', group: 'Outcomes',
        placeholder: 'What the party achieves…', rows: 2 },
      { key: 'failure',    label: 'On Failure', type: 'textarea', group: 'Outcomes',
        placeholder: 'Consequence of running out of attempts…', rows: 2 },
      { key: 'twist',      label: 'Mid-Challenge Twist',  type: 'textarea', group: 'Outcomes',
        placeholder: 'Optional complication that changes the stakes…', rows: 2, fullWidth: true },
      { key: 'notes',      label: 'Director Notes', type: 'textarea', group: 'Director Notes',
        placeholder: 'Pacing, narration cues…', rows: 2, fullWidth: true },
    ],
  },

  // ── TABLE BLOCK ────────────────────────────────────────────
  // Stores tabular data: header row + body rows + collapsed flag.
  // Side-panel and canvas card both use a custom renderer rather than
  // the generic field walker (the data shape is incompatible with
  // BLOCK_TYPES.fields). Search indexing flattens cells into searchText.
  brainstorm: {
    label: 'Brainstorm', icon: '💡', size: 'double-tall', defaultTitle: 'New Brainstorm',
    isBrainstorm: true,    // sentinel — renderers branch on this
    fields: [
      // Director-notes-only "field" so the focus-mode generic walker
      // still has something to put in the editable notes section.
      { key: 'notes', label: 'Director Notes', type: 'textarea', group: 'Director Notes',
        placeholder: 'Context for these ideas, prompts that triggered them, etc…', rows: 2, fullWidth: true },
    ],
    // Default starter items when a new brainstorm block is created on the canvas.
    defaultBrainstorm: {
      items: [''],
    },
  },


  image: {
    label: 'Image', icon: '🗺️', size: 'image-wide', defaultTitle: 'New Image',
    isImage: true,
    fields: [
      { key: 'caption', label: 'Caption / Use', type: 'textarea', group: 'Image Notes',
        placeholder: 'Map key, puzzle instructions, cipher context, etc…', rows: 2, fullWidth: true, summary: true },
      { key: 'notes', label: 'Director Notes', type: 'textarea', group: 'Director Notes',
        placeholder: 'Hidden details, intended pin usage, player-facing caveats…', rows: 2, fullWidth: true },
    ],
    defaultImage: { dataUrl: '', name: '', disabled: false, pins: [] },
  },

  table: {
    label: 'Table', icon: '📊', size: 'double-square', defaultTitle: 'New Table',
    isTable: true,    // sentinel — renderers branch on this
    fields: [
      // Director-notes-only "field" so the focus-mode generic walker
      // still has something to put in the editable notes section.
      { key: 'notes', label: 'Director Notes', type: 'textarea', group: 'Director Notes',
        placeholder: 'When to use this table, sources, etc…', rows: 2, fullWidth: true },
    ],
    // Default starter table when a new table block is created on the canvas.
    // Header row is index 0; body rows start at index 1.
    defaultTable: {
      headers: ['Roll', 'Result', 'Notes', 'Tags'],
      rows: [
        ['', '', '', ''],
        ['', '', '', ''],
        ['', '', '', ''],
        ['', '', '', ''],
        ['', '', '', ''],
        ['', '', '', ''],
      ],
    },
  },
};
// Order for menus and palette
const BLOCK_TYPE_ORDER = ['scene','encounter','trap','npc','clue','reward','skillchallenge','image','brainstorm','table'];

// ── STATE ────────────────────────────────────────────────
const state = {
  // pan/zoom of the canvas
  view: { x: 0, y: 0, zoom: 1 },
  // nodes by id
  nodes: new Map(),
  // edges: { id, from:{nodeId}, to:{nodeId}, dir, groupEl, hitEl, pathEl, pillEl, pillFOEl,
  //          currentFromAnchor, currentToAnchor }
  // Anchor keys on `from`/`to` are no longer authoritative — `redrawEdge` picks
  // optimal anchors every frame so the line follows whichever sides face each other.
  // dir is one of: 'forward', 'backward', 'both'
  edges: [],
  // While selecting the second anchor of a connection, this holds the first.
  pendingAnchor: null,    // { nodeId, anchor, anchorEl }
  selectedEdge: null,
  selectedNodes: new Set(),    // Set of canvas node ids
  // Frame-side selection — used by focus mode to include frame cards in
  // the tile set. Keeping these separate from selectedNodes because
  // frame nodes don't live in state.nodes Map and can't be deleted via
  // Backspace, framed via F, etc.
  selectedFrameNodes:    new Set(),  // campaign-frame node ids
  selectedArcFrameNodes: new Set(),  // arc-frame node ids
  // Trash — undo stack for deleted nodes. Each entry holds the full node
  // record (including table data, fields, scope) plus any edges that
  // touched it. Bounded to UNDO_TRASH_MAX entries; oldest fall off when
  // exceeded. Pop from the END (LIFO) on undo.
  trash: [],
  // input modes
  isPanning: false,
  isSpaceDown: false,
  draggingNode: null,
  marquee: null,                // { startScreen:{x,y}, currentScreen:{x,y} }
};

const VIEW = state.view;
const ZOOM_MIN = 0.3;
const ZOOM_MAX = 2.5;

// ── DOM REFS ─────────────────────────────────────────────
const wrap    = document.getElementById('canvas-wrap');
const content = document.getElementById('canvas-content');
const grid    = document.getElementById('canvas-grid');
const zoomHud = document.getElementById('zoom-hud');

// ── TRANSFORM APPLICATION ────────────────────────────────
function applyTransform() {
  if (inEncounterFocusMode) return;
  content.style.transform =
    `translate(${VIEW.x}px, ${VIEW.y}px) scale(${VIEW.zoom})`;
  // Stage 45: expose the zoom level as a unitless CSS variable so
  // anchors can scale their on-screen size inversely. Without this, the
  // 12px anchor dots become unreadable / unclickable at low zoom.
  document.documentElement.style.setProperty('--zoom', String(VIEW.zoom || 1));
  drawGrid();
  zoomHud.textContent = Math.round(VIEW.zoom * 100) + '%';
  // Cross-scope edges live in the screen-fixed layer but their canvas
  // endpoints move with pan/zoom. Redraw them so they keep up.
  state.edges.forEach(e => {
    const aRes = resolveEdgeEndpoint(e.from.nodeId);
    const bRes = resolveEdgeEndpoint(e.to.nodeId);
    if (!aRes || !bRes) return;
    if (aRes.where === 'frame' || aRes.where === 'arc-frame' ||
        bRes.where === 'frame' || bRes.where === 'arc-frame') redrawEdge(e);
  });
}

// ── BACKGROUND GRID (drawn separately so it tiles correctly) ──
function drawGrid() {
  const w = wrap.clientWidth;
  const h = wrap.clientHeight;
  const step = 40 * VIEW.zoom;
  // Skip drawing at extreme zooms where the grid would be useless
  if (step < 8) { grid.innerHTML = ''; return; }

  const offX = ((VIEW.x % step) + step) % step;
  const offY = ((VIEW.y % step) + step) % step;

  let lines = '';
  for (let x = offX; x < w; x += step) {
    lines += `<line x1="${x}" y1="0" x2="${x}" y2="${h}" stroke="rgba(184,134,11,0.08)" stroke-width="1"/>`;
  }
  for (let y = offY; y < h; y += step) {
    lines += `<line x1="0" y1="${y}" x2="${w}" y2="${y}" stroke="rgba(184,134,11,0.08)" stroke-width="1"/>`;
  }
  grid.setAttribute('width',  w);
  grid.setAttribute('height', h);
  grid.innerHTML = lines;
}

window.addEventListener('resize', () => { if (!inEncounterFocusMode) drawGrid(); });

// ── MOUSE BUTTON HANDLING ────────────────────────────────
// Layout:
//   Left  (0) — node drag, anchor click, marquee select on empty canvas
//   Middle(1) — drop a Scene node at the cursor (on empty canvas)
//   Right (2) — pan the canvas (anywhere)
// Plus Space+left-drag as an alternate pan gesture.
let panStart = null;
wrap.addEventListener('mousedown', (e) => {
  if (state.draggingNode) return;

  // Right-click = pan, regardless of what's under the cursor. We swallow
  // contextmenu separately so the browser menu never appears.
  if (e.button === 2) {
    panStart = { x: e.clientX, y: e.clientY, vx: VIEW.x, vy: VIEW.y };
    state.isPanning = true;
    wrap.classList.add('panning');
    e.preventDefault();
    return;
  }

  // Middle-click on empty canvas = open the type chooser at the cursor.
  // We always preventDefault on middle-button to suppress browser autoscroll
  // / open-link-in-tab regardless of where on the canvas the click landed.
  if (e.button === 1) {
    e.preventDefault();
    const onNode = e.target.closest('.node');
    const onImageStage = e.target.closest('.image-node-stage');
    // Image nodes are a special case: middle-click over the image should still
    // create a node at that map/puzzle coordinate, then auto-link it as a pin.
    if ((!onNode || onImageStage) && !e.target.closest('.edge-group') && !e.target.closest('.image-map-pin')) {
      showTypeChooser(e.clientX, e.clientY);
    }
    return;
  }

  // Left-button branch from here on
  if (e.button !== 0) return;

  // Don't start a marquee or alt-pan if the click landed on a node/edge.
  const onNode = e.target.closest('.node');
  if (onNode && !state.isSpaceDown) return;

  // Space+left-drag = alternate pan
  if (state.isSpaceDown) {
    panStart = { x: e.clientX, y: e.clientY, vx: VIEW.x, vy: VIEW.y };
    state.isPanning = true;
    wrap.classList.add('panning');
    e.preventDefault();
    return;
  }

  // Plain left-drag on empty canvas = marquee select.
  // (A click that doesn't actually drag falls through to wrap.click which
  // clears selection.)
  marqueeStart(e.clientX, e.clientY);
  e.preventDefault();
});
window.addEventListener('mousemove', (e) => {
  if (state.isPanning && panStart) {
    VIEW.x = panStart.vx + (e.clientX - panStart.x);
    VIEW.y = panStart.vy + (e.clientY - panStart.y);
    applyTransform();
    return;
  }
  if (state.marquee) {
    marqueeUpdate(e.clientX, e.clientY);
    return;
  }
  // Pending connection: keep the dashed line trailing the cursor
  if (state.pendingAnchor) {
    updatePending(screenToCanvas(e.clientX, e.clientY));
  }
});
window.addEventListener('mouseup', (e) => {
  if (state.isPanning) { state.isPanning = false; wrap.classList.remove('panning'); panStart = null; }
  if (state.marquee)   {
    marqueeFinish(e.shiftKey);
    // The browser's click event will fire next on `wrap` because mousedown
    // and mouseup were on the same element. That handler clears selection
    // when Shift isn't held — which would wipe the selection we just made.
    // Set a one-shot flag to tell the click handler to skip clearing.
    state.suppressNextClickClear = true;
  }
});

// Click on empty canvas → cancel any pending connection and clear all selections.
// (Node/anchor/edge clicks stop propagation, so they won't trigger this.)
wrap.addEventListener('click', (e) => {
  if (e.target.closest('.node') || e.target.closest('.edge-group') || e.target.closest('.dir-pill')) return;
  if (state.pendingAnchor) clearPending();
  if (state.selectedEdge)  clearEdgeSelection();
  // Don't clear selection when we just finished a marquee — the marquee
  // populated it and the immediately-following click would otherwise wipe it.
  if (state.suppressNextClickClear) {
    state.suppressNextClickClear = false;
    return;
  }
  if (!e.shiftKey) clearNodeSelection();
});

// Esc cancels pending; Delete/Backspace removes selected edge
window.addEventListener('keydown', (e) => {
  // v1.3.88: Encounter Focus owns Esc and left/right initiative navigation.
  if (inEncounterFocusMode) {
    if (e.key === 'Escape') { exitEncounterFocusMode(); e.preventDefault(); return; }
    if (!isTypingTarget(e.target) && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      stepEncounterFocus(e.key === 'ArrowLeft' ? -1 : 1); e.preventDefault(); return;
    }
    if (runSessionReturn) return;
  }
  if (runSessionReturn && document.body.classList.contains('encounter-builder-active')) {
    if (e.key === 'Escape') {
      if (document.getElementById('ecb-detail').hidden) closeEncounterBuilder();
      else closeEncounterBuilderDetail();
      e.preventDefault();
    }
    return;
  }
  // Highest priority: Esc exits focus mode if active. (Focus mode trumps
  // every other modal because it's the most distracting visual state.)
  if (e.key === 'Escape' && inFocusMode) {
    exitFocusMode();
    e.preventDefault();
    return;
  }
  // Esc → priority order: picker > side panel > everything else.
  if (e.key === 'Escape' && sessionPicker.classList.contains('open')) {
    if (sessionState.currentSessionId) {
      closeSessionPicker();
      e.preventDefault();
    }
    return;
  }
  if (e.key === 'Escape' && sidePanel.classList.contains('open')) {
    closeSidePanel();
    e.preventDefault();
    return;
  }
  // Cmd+K / Ctrl+K — open search modal. Fires even while inputs have focus
  // so the user can summon search from anywhere.
  if ((e.metaKey || e.ctrlKey) && (e.key === 'k' || e.key === 'K')) {
    e.preventDefault();
    openSearchModal();
    return;
  }
  // Cmd+Z / Ctrl+Z — undo the last node delete. Skip if a text input has
  // focus, since the browser's own undo for text content is more useful
  // there.
  if ((e.metaKey || e.ctrlKey) && !e.shiftKey && (e.key === 'z' || e.key === 'Z')) {
    if (isTypingTarget(e.target)) return;     // let inputs handle their own undo
    e.preventDefault();
    restoreLastDeleted();
    return;
  }
  if (isTypingTarget(e.target)) return;
  if (e.key === 'Escape') {
    if (state.pendingAnchor) clearPending();
    if (state.selectedEdge)  clearEdgeSelection();
    if (state.marquee)       marqueeCancel();
    if (typeChooser.classList.contains('visible')) hideTypeChooser();
    closeNodeTypeChangeModal();
    clearNodeSelection();
  } else if (e.key === 'Delete' || e.key === 'Backspace') {
    if (state.selectedEdge) {
      removeEdge(state.selectedEdge);
      e.preventDefault();
    } else if (state.selectedNodes.size > 0) {
      [...state.selectedNodes].forEach(id => {
        const n = state.nodes.get(id);
        if (n) removeNode(n);
      });
      e.preventDefault();
    }
  } else if (e.key === 'f' || e.key === 'F') {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    frameSelection();
    e.preventDefault();
  } else if (e.key === 'z' || e.key === 'Z') {
    // Z toggles focus mode. Avoids conflict with Ctrl/Cmd+Z (undo).
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    toggleFocusMode();
    e.preventDefault();
  }
});

// Space-as-pan-modifier (so dragging a node header doesn't conflict)
window.addEventListener('keydown', (e) => {
  if (!runSessionReturn && e.code === 'Space' && !state.isSpaceDown && !isTypingTarget(e.target)) {
    state.isSpaceDown = true;
    wrap.classList.add('spacedown');
    e.preventDefault();
  }
});
window.addEventListener('keyup', (e) => {
  if (e.code === 'Space') {
    state.isSpaceDown = false;
    wrap.classList.remove('spacedown');
  }
});
function isTypingTarget(el) {
  if (!el) return false;
  const t = el.tagName;
  return t === 'INPUT' || t === 'TEXTAREA' || el.isContentEditable;
}

// ── ZOOM (wheel + trackpad pinch) ────────────────────────
wrap.addEventListener('wheel', (e) => {
  e.preventDefault();
  const rect = wrap.getBoundingClientRect();
  const mx = e.clientX - rect.left;
  const my = e.clientY - rect.top;

  // Zoom factor: pinch (ctrlKey) is finer; wheel is coarser
  const factor = e.ctrlKey ? Math.exp(-e.deltaY * 0.01) : Math.exp(-e.deltaY * 0.0015);
  const newZoom = clamp(VIEW.zoom * factor, ZOOM_MIN, ZOOM_MAX);
  if (newZoom === VIEW.zoom) return;

  // Zoom toward cursor: keep the canvas-space point under the cursor stationary.
  // canvas-space coord that's under the cursor right now:
  const cx = (mx - VIEW.x) / VIEW.zoom;
  const cy = (my - VIEW.y) / VIEW.zoom;
  VIEW.zoom = newZoom;
  VIEW.x = mx - cx * VIEW.zoom;
  VIEW.y = my - cy * VIEW.zoom;
  applyTransform();
}, { passive: false });

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

// ── RESET VIEW ───────────────────────────────────────────
function resetView() {
  VIEW.x = 0; VIEW.y = 0; VIEW.zoom = 1;
  applyTransform();
}

// ── FRAME (zoom-to-fit) ──────────────────────────────────
// Frame the selected nodes if any are selected; otherwise frame all nodes.
// Padding is in screen pixels so the frame leaves visual breathing room
// regardless of zoom level.
function frameSelection() {
  let targets;
  if (state.selectedNodes.size > 0) {
    targets = [...state.selectedNodes].map(id => state.nodes.get(id)).filter(Boolean);
  } else {
    targets = [...state.nodes.values()];
  }
  if (targets.length === 0) return;

  // Compute canvas-space bounding box
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  targets.forEach(n => {
    const { w, h } = nodeSize(n);
    if (n.x < minX) minX = n.x;
    if (n.y < minY) minY = n.y;
    if (n.x + w > maxX) maxX = n.x + w;
    if (n.y + h > maxY) maxY = n.y + h;
  });
  const boxW = Math.max(1, maxX - minX);
  const boxH = Math.max(1, maxY - minY);

  // Available viewport (in screen pixels) minus padding on each side.
  // Use generous padding so framed nodes feel comfortably nested in view.
  const PAD = 80;
  const availW = Math.max(100, wrap.clientWidth  - 2 * PAD);
  const availH = Math.max(100, wrap.clientHeight - 2 * PAD);

  // Required zoom to fit. Clamp to existing min/max so we don't blow past
  // ZOOM_MAX when framing a single small node.
  const newZoom = clamp(Math.min(availW / boxW, availH / boxH), ZOOM_MIN, ZOOM_MAX);

  // Center the bbox in the viewport at the new zoom.
  // viewport_center_screen = VIEW + bbox_center_canvas * zoom
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  VIEW.zoom = newZoom;
  VIEW.x = wrap.clientWidth  / 2 - cx * newZoom;
  VIEW.y = wrap.clientHeight / 2 - cy * newZoom;
  applyTransform();
}

function frameNodes(nodes) {
  const targets = (nodes || []).filter(Boolean);
  if (targets.length === 0) return;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  targets.forEach(n => {
    const { w, h } = nodeSize(n);
    if (n.x < minX) minX = n.x;
    if (n.y < minY) minY = n.y;
    if (n.x + w > maxX) maxX = n.x + w;
    if (n.y + h > maxY) maxY = n.y + h;
  });
  const boxW = Math.max(1, maxX - minX);
  const boxH = Math.max(1, maxY - minY);
  const PAD = 80;
  const availW = Math.max(100, wrap.clientWidth  - 2 * PAD);
  const availH = Math.max(100, wrap.clientHeight - 2 * PAD);
  const newZoom = clamp(Math.min(availW / boxW, availH / boxH), ZOOM_MIN, ZOOM_MAX);
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  VIEW.zoom = newZoom;
  VIEW.x = wrap.clientWidth  / 2 - cx * newZoom;
  VIEW.y = wrap.clientHeight / 2 - cy * newZoom;
  applyTransform();
}

function getCanvasGroupList() {
  if (!Array.isArray(sessionState.canvasGroups)) sessionState.canvasGroups = [];
  return sessionState.canvasGroups;
}

// v1.3.78: remove empty canvas groups on session launch. A group is empty
// when none of its node_ids resolves to a live canvas node after deserialize.
function cleanupEmptyCanvasGroupsOnSessionLaunch() {
  if (!Array.isArray(sessionState.canvasGroups)) {
    sessionState.canvasGroups = [];
    return 0;
  }
  const before = sessionState.canvasGroups.length;
  sessionState.canvasGroups = sessionState.canvasGroups
    .map(g => ({
      ...g,
      node_ids: _cleanGroupNodeIds(g).filter(id => state.nodes.has(id)),
    }))
    .filter(g => Array.isArray(g.node_ids) && g.node_ids.length > 0);

  const activeId = String(sessionState.activeCanvasGroupId || '');
  if (activeId && !sessionState.canvasGroups.some(g => String(g.id) === activeId)) {
    sessionState.activeCanvasGroupId = sessionState.canvasGroups[0] ? String(sessionState.canvasGroups[0].id) : '';
  }
  return before - sessionState.canvasGroups.length;
}
function getActiveCanvasGroupIndex() {
  const groups = getCanvasGroupList();
  return groups.findIndex(g => String(g.id) === String(sessionState.activeCanvasGroupId));
}
function getMarqueeNodeIds() {
  if (!state || !state.marquee) return [];
  const s = state.marquee.startScreen;
  const c = state.marquee.currentScreen;
  const sx = Math.min(s.x, c.x);
  const sy = Math.min(s.y, c.y);
  const ex = Math.max(s.x, c.x);
  const ey = Math.max(s.y, c.y);
  const csx = (sx - VIEW.x) / VIEW.zoom;
  const csy = (sy - VIEW.y) / VIEW.zoom;
  const cex = (ex - VIEW.x) / VIEW.zoom;
  const cey = (ey - VIEW.y) / VIEW.zoom;
  const ids = [];
  state.nodes.forEach(node => {
    const { w, h } = nodeSize(node);
    const overlaps =
      node.x < cex && node.x + w > csx &&
      node.y < cey && node.y + h > csy;
    if (overlaps) ids.push(node.id);
  });
  return ids;
}
function getCanvasGroupCandidateIds() {
  const set = new Set();
  Array.from(state.selectedNodes || []).forEach(id => { if (state.nodes.has(id)) set.add(id); });
  getMarqueeNodeIds().forEach(id => { if (state.nodes.has(id)) set.add(id); });
  return Array.from(set);
}
function _populateCanvasGroupSelect(select, groups) {
  if (!select) return;
  if (!groups.length) {
    select.innerHTML = '<option value="">No groups yet</option>';
    select.value = '';
    return;
  }
  select.innerHTML = groups.map(g => {
    const liveCount = (g.node_ids || []).filter(id => state.nodes.has(id)).length;
    const label = String(g.name || 'Untitled Group') + ' (' + liveCount + ')';
    return '<option value="' + escAttr(g.id) + '">' + escHtml(label) + '</option>';
  }).join('');
  select.value = sessionState.activeCanvasGroupId || '';
}
function renderCanvasGroupBar() {
  const createBtn = document.getElementById('canvas-group-create');
  const appendBtn = document.getElementById('canvas-group-append');
  const prevBtn = document.getElementById('canvas-group-prev');
  const nextBtn = document.getElementById('canvas-group-next');
  const select = document.getElementById('canvas-group-select');
  const status = document.getElementById('canvas-group-status');
  const mobNav = document.getElementById('mobile-group-nav');
  const mobPrev = document.getElementById('mob-canvas-group-prev');
  const mobNext = document.getElementById('mob-canvas-group-next');
  const mobSelect = document.getElementById('mob-canvas-group-select');
  if (!createBtn || !prevBtn || !nextBtn || !select || !status) return;
  const groups = getCanvasGroupList();
  const candidateCount = getCanvasGroupCandidateIds().length;
  const hasSession = !!sessionState.currentSessionId;
  createBtn.disabled = !hasSession || candidateCount === 0;
  if (appendBtn) appendBtn.disabled = !hasSession || candidateCount === 0 || groups.length === 0;
  select.disabled = groups.length === 0;
  prevBtn.disabled = groups.length < 2;
  nextBtn.disabled = groups.length < 2;
  if (mobNav) mobNav.classList.toggle('hidden', !hasSession || groups.length === 0);
  if (mobPrev) mobPrev.disabled = groups.length < 2;
  if (mobNext) mobNext.disabled = groups.length < 2;
  if (mobSelect) mobSelect.disabled = groups.length === 0;
  if (groups.length === 0) {
    select.innerHTML = '<option value="">No groups yet</option>';
    if (mobSelect) mobSelect.innerHTML = '<option value="">No groups yet</option>';
    status.textContent = candidateCount ? (candidateCount + ' selected/marquee — create a group.') : 'Select or marquee canvas nodes, then create a group.';
    return;
  }
  const activeExists = groups.some(g => String(g.id) === String(sessionState.activeCanvasGroupId));
  if (!activeExists) sessionState.activeCanvasGroupId = String(groups[0].id);
  _populateCanvasGroupSelect(select, groups);
  _populateCanvasGroupSelect(mobSelect, groups);
  const active = groups.find(g => String(g.id) === String(sessionState.activeCanvasGroupId));
  const idx = getActiveCanvasGroupIndex();
  const appendHint = candidateCount ? (' · ' + candidateCount + ' ready to append') : '';
  status.textContent = active ? ((idx + 1) + '/' + groups.length + ' · ' + ((active.node_ids || []).filter(id => state.nodes.has(id)).length) + ' live nodes' + appendHint) : '';
}
function createCanvasGroupFromSelection() {
  const ids = getCanvasGroupCandidateIds();
  if (!ids.length) { alert('Select or marquee one or more canvas nodes first.'); return; }
  const defaultName = ids.length === 1 ? ((state.nodes.get(ids[0]) || {}).title || 'Node Group') : (ids.length + ' Node Group');
  const name = prompt('Name this canvas group:', defaultName);
  if (name == null) return;
  const cleanName = String(name).trim() || defaultName;
  const group = {
    id: 'grp_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
    name: cleanName,
    node_ids: ids,
    created_at: new Date().toISOString(),
  };
  sessionState.canvasGroups.push(group);
  sessionState.activeCanvasGroupId = group.id;
  renderCanvasGroupBar();
  markDirty();
  frameCanvasGroup(group.id);
}
function appendSelectionToCanvasGroup() {
  const groups = getCanvasGroupList();
  if (!groups.length) { alert('Create a canvas group first.'); return; }
  const ids = getCanvasGroupCandidateIds();
  if (!ids.length) { alert('Select or marquee one or more canvas nodes to append.'); return; }
  let group = groups.find(g => String(g.id) === String(sessionState.activeCanvasGroupId));
  if (!group) group = groups[0];
  const existing = new Set(Array.isArray(group.node_ids) ? group.node_ids.map(String) : []);
  let added = 0;
  ids.forEach(id => {
    const sid = String(id);
    if (!existing.has(sid)) { existing.add(sid); added++; }
  });
  group.node_ids = Array.from(existing);
  sessionState.activeCanvasGroupId = String(group.id);
  renderCanvasGroupBar();
  markDirty();
  if (added === 0) {
    alert('Those nodes were already in the selected group.');
  } else {
    const status = document.getElementById('canvas-group-status');
    if (status) status.textContent = 'Appended ' + added + ' node' + (added === 1 ? '' : 's') + ' to “' + (group.name || 'Untitled Group') + '”.';
  }
}

function _cleanGroupNodeIds(group) {
  if (!group) return [];
  return (Array.isArray(group.node_ids) ? group.node_ids : []).map(String).filter(Boolean);
}

function ensureCanvasGroupForBrainstormNode(node, name) {
  if (!node || !node.id) return null;
  if (!Array.isArray(sessionState.canvasGroups)) sessionState.canvasGroups = [];
  const cleanName = String(name || node.title || 'Brainstorm').trim() || 'Brainstorm';
  if (!node.brainstorm || typeof node.brainstorm !== 'object') node.brainstorm = { items: [''] };
  let group = null;
  const gid = node.brainstorm.group_id || node.brainstorm.canvas_group_id;
  if (gid) group = sessionState.canvasGroups.find(g => String(g.id) === String(gid));
  if (!group) {
    group = sessionState.canvasGroups.find(g => String(g.name || '') === cleanName && _cleanGroupNodeIds(g).includes(String(node.id)));
  }
  if (!group) {
    group = {
      id: 'grp_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
      name: cleanName,
      node_ids: [String(node.id)],
      created_at: new Date().toISOString(),
    };
    sessionState.canvasGroups.push(group);
  }
  group.name = cleanName;
  const ids = new Set(_cleanGroupNodeIds(group));
  ids.add(String(node.id));
  group.node_ids = Array.from(ids);
  node.brainstorm.group_id = group.id;
  sessionState.activeCanvasGroupId = group.id;
  renderCanvasGroupBar();
  return group;
}

function addNodeToCanvasGroup(group, node) {
  if (!group || !node) return;
  const ids = new Set(_cleanGroupNodeIds(group));
  ids.add(String(node.id));
  group.node_ids = Array.from(ids);
  sessionState.activeCanvasGroupId = String(group.id);
  renderCanvasGroupBar();
}

// v1.3.78: nodes created from mobile are marked for desktop placement review.
// Batches let a mobile-created brainstorm and all of its newly connected children
// move together as a highlighted placement group when the user returns to desktop.
function isMobileInterfaceActive() {
  return document.body.classList.contains('mobile-mode') && typeof mobileState !== 'undefined';
}
function makeMobilePlacementBatchId(node) {
  return 'mob_batch_' + (node && node.id ? node.id : Date.now()) + '_' + Math.random().toString(36).slice(2, 6);
}
function markNodeForMobilePlacement(node, opts = {}) {
  if (!node || !node.id) return node;
  const batchId = opts.batchId || node.mobile_placement_batch_id || makeMobilePlacementBatchId(node);
  node.mobile_created = true;
  node.mobile_created_at = node.mobile_created_at || new Date().toISOString();
  node.mobile_pending_placement = true;
  node.mobile_placement_batch_id = batchId;
  node.mobile_placement_label = String(opts.label || node.mobile_placement_label || node.title || 'Mobile-created node');
  node.mobile_placement_kind = String(opts.kind || node.mobile_placement_kind || node.type || 'node');
  if (node.el) {
    node.el.dataset.mobilePendingPlacement = '1';
    node.el.dataset.mobilePlacementBatchId = batchId;
  }
  return node;
}
function getMobilePlacementBatches() {
  const map = new Map();
  state.nodes.forEach(node => {
    if (!node || !node.mobile_pending_placement) return;
    const batchId = node.mobile_placement_batch_id || makeMobilePlacementBatchId(node);
    node.mobile_placement_batch_id = batchId;
    const label = node.mobile_placement_label || node.title || 'Mobile-created node';
    if (!map.has(batchId)) {
      map.set(batchId, { id: batchId, label, nodes: [] });
    }
    map.get(batchId).nodes.push(node);
  });
  return Array.from(map.values()).filter(b => b.nodes.length);
}
function clearMobilePlacementFlags(nodes) {
  (nodes || []).forEach(node => {
    if (!node) return;
    delete node.mobile_pending_placement;
    delete node.mobile_placement_batch_id;
    delete node.mobile_placement_label;
    delete node.mobile_placement_kind;
    if (node.el) {
      delete node.el.dataset.mobilePendingPlacement;
      delete node.el.dataset.mobilePlacementBatchId;
    }
  });
}

let mobilePlacementReviewActive = false;
let mobilePlacementCurrentBatchId = null;
let mobilePlacementDrag = null;

function mobilePlacementEnsureOverlay() {
  let overlay = document.getElementById('mobile-placement-overlay');
  if (!overlay) {
    overlay = document.createElement('div');
    overlay.id = 'mobile-placement-overlay';
    overlay.innerHTML = `
      <div class="mpo-scrim" aria-hidden="true"></div>
      <div class="mpo-top">
        <button type="button" id="mpo-cancel">× Cancel & return later</button>
        <div class="mpo-title">
          <h2>Place your newly created content</h2>
          <p id="mpo-summary">Drag the highlighted selection to an open space on the canvas.</p>
        </div>
        <button type="button" id="mpo-help">? Need help?</button>
      </div>
      <div class="mpo-info">ⓘ All connected nodes in this placement will move together as one.</div>
      <div class="mpo-bottom">
        <div class="mpo-card mpo-legend"><b>Yellow dashed outline</b><br><span>Shows all nodes that will move together.</span></div>
        <div class="mpo-action">
          <div><b>Drag to move group</b><br><span>The entire group moves as one.</span></div>
          <button type="button" id="mpo-done">✓</button>
          <div><b>I’m done</b><br><span>Confirm placement and continue.</span></div>
        </div>
        <div class="mpo-card mpo-next"><b>What happens next?</b><br><span>We’ll move to the next group, or return to the full canvas.</span></div>
      </div>
      <div class="mpo-progress" id="mpo-progress">Placement 1 of 1</div>`;
    document.body.appendChild(overlay);
    overlay.querySelector('#mpo-cancel').addEventListener('click', cancelMobilePlacementReview);
    overlay.querySelector('#mpo-done').addEventListener('click', confirmCurrentMobilePlacementBatch);
  }
  return overlay;
}
function mobilePlacementOverlayOpen(open) {
  const overlay = mobilePlacementEnsureOverlay();
  overlay.classList.toggle('open', !!open);
  document.body.classList.toggle('mobile-placement-review-active', !!open);
}
function mobilePlacementBatchBounds(nodes) {
  const live = (nodes || []).filter(n => n && n.el && state.nodes.has(n.id));
  if (!live.length) return null;
  const rects = live.map(n => ({
    node: n,
    left: Number(n.x) || 0,
    top: Number(n.y) || 0,
    width: n.el.offsetWidth || n.el.getBoundingClientRect().width || 240,
    height: n.el.offsetHeight || n.el.getBoundingClientRect().height || 140,
  }));
  const minX = Math.min(...rects.map(r => r.left));
  const minY = Math.min(...rects.map(r => r.top));
  const maxX = Math.max(...rects.map(r => r.left + r.width));
  const maxY = Math.max(...rects.map(r => r.top + r.height));
  return { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY, rects };
}
function mobilePlacementDrawHull(batch) {
  let hull = document.getElementById('mobile-placement-hull');
  if (!batch || !batch.nodes || !batch.nodes.length) {
    if (hull) hull.remove();
    return;
  }
  const b = mobilePlacementBatchBounds(batch.nodes);
  if (!b) { if (hull) hull.remove(); return; }
  if (!hull) {
    hull = document.createElement('div');
    hull.id = 'mobile-placement-hull';
    content.appendChild(hull);
  }
  hull.style.left = Math.round(b.minX - 14) + 'px';
  hull.style.top = Math.round(b.minY - 14) + 'px';
  hull.style.width = Math.round(b.width + 28) + 'px';
  hull.style.height = Math.round(b.height + 28) + 'px';
}
function mobilePlacementSetCurrentBatch(batch, index, total) {
  mobilePlacementCurrentBatchId = batch ? batch.id : null;
  state.selectedNodes.clear();
  state.nodes.forEach(n => {
    if (n && n.el) n.el.classList.remove('mobile-placement-current');
  });
  if (!batch) {
    mobilePlacementDrawHull(null);
    return;
  }
  batch.nodes.forEach(n => {
    state.selectedNodes.add(n.id);
    if (n.el) {
      n.el.classList.add('mobile-placement-current');
      n.el.dataset.mobilePendingPlacement = '1';
      n.el.dataset.mobilePlacementBatchId = batch.id;
    }
  });
  const overlay = mobilePlacementEnsureOverlay();
  const count = batch.nodes.length;
  const summary = overlay.querySelector('#mpo-summary');
  if (summary) summary.innerHTML = 'You created <b>' + escHtml(batch.label || 'new content') + '</b> on mobile with ' + count + ' connected node' + (count === 1 ? '' : 's') + '.<br>Drag the highlighted selection to any open space on the canvas.';
  const prog = overlay.querySelector('#mpo-progress');
  if (prog) prog.textContent = 'Placement ' + index + ' of ' + total;
  mobilePlacementDrawHull(batch);
}
function moveMobilePlacementBatchBy(batch, dx, dy) {
  if (!batch || !batch.nodes) return;
  batch.nodes.forEach(node => {
    if (!node || !node.el || !state.nodes.has(node.id)) return;
    node.x = Math.round((Number(node.x) || 0) + dx);
    node.y = Math.round((Number(node.y) || 0) + dy);
    node.el.style.left = node.x + 'px';
    node.el.style.top = node.y + 'px';
  });
  mobilePlacementDrawHull(batch);
  redrawEdges();
}
function clearMobilePlacementCurrentStyles() {
  state.nodes.forEach(n => {
    if (n && n.el) n.el.classList.remove('mobile-placement-current');
  });
  const hull = document.getElementById('mobile-placement-hull');
  if (hull) hull.remove();
}
function hideMobilePlacementBanner() {
  mobilePlacementOverlayOpen(false);
  clearMobilePlacementCurrentStyles();
}
function showMobilePlacementBanner(text) {
  // Backward-compatible wrapper retained for older call sites.
  const overlay = mobilePlacementEnsureOverlay();
  const summary = overlay.querySelector('#mpo-summary');
  if (summary) summary.textContent = text || 'Drag the highlighted selection to an open space.';
  mobilePlacementOverlayOpen(true);
}
function moveMobilePlacementBatchToCanvasPoint(batch, point) {
  if (!batch || !batch.nodes || !batch.nodes.length || !point) return;
  const live = batch.nodes.filter(n => n && state.nodes.has(n.id));
  if (!live.length) return;
  const b = mobilePlacementBatchBounds(live);
  if (!b) return;
  const dx = Math.round(point.x - b.minX);
  const dy = Math.round(point.y - b.minY);
  moveMobilePlacementBatchBy(batch, dx, dy);
}
function getCurrentMobilePlacementBatch() {
  if (!mobilePlacementCurrentBatchId) return null;
  return getMobilePlacementBatches().find(b => b.id === mobilePlacementCurrentBatchId) || null;
}
function confirmCurrentMobilePlacementBatch() {
  const batch = getCurrentMobilePlacementBatch();
  if (batch) {
    clearMobilePlacementFlags(batch.nodes);
    batch.nodes.forEach(n => { if (n && n.el) n.el.classList.remove('mobile-placement-current'); });
    markDirty();
  }
  mobilePlacementCurrentBatchId = null;
  setTimeout(runMobilePlacementReviewStep, 0);
}
function cancelMobilePlacementReview() {
  mobilePlacementReviewActive = false;
  mobilePlacementCurrentBatchId = null;
  mobilePlacementOverlayOpen(false);
  clearMobilePlacementCurrentStyles();
  state.selectedNodes.clear();
  renderCanvasGroupBar();
}
function runMobilePlacementReviewStep() {
  const remaining = getMobilePlacementBatches();
  if (!remaining.length) {
    mobilePlacementReviewActive = false;
    mobilePlacementCurrentBatchId = null;
    mobilePlacementOverlayOpen(false);
    clearMobilePlacementCurrentStyles();
    state.selectedNodes.clear();
    renderCanvasGroupBar();
    redrawEdges();
    return;
  }
  mobilePlacementReviewActive = true;
  mobilePlacementOverlayOpen(true);
  mobilePlacementSetCurrentBatch(remaining[0], 1, remaining.length);
}
function beginMobilePlacementReviewIfNeeded() {
  if (mobilePlacementReviewActive || document.body.classList.contains('mobile-mode')) return;
  if (!getMobilePlacementBatches().length) { hideMobilePlacementBanner(); return; }
  runMobilePlacementReviewStep();
}

// v1.3.78: session selection should launch the desktop placement review without
// relying on a resize/focus event, DevTools opening, or another incidental render.
function scheduleMobilePlacementReviewAfterSessionLoad() {
  const tryStart = () => {
    if (!sessionState.currentSessionId) return;
    if (document.body.classList.contains('mobile-mode')) return;
    beginMobilePlacementReviewIfNeeded();
  };
  setTimeout(tryStart, 0);
  setTimeout(tryStart, 80);
  setTimeout(tryStart, 250);
  requestAnimationFrame(() => requestAnimationFrame(tryStart));
}
function handleMobilePlacementMouseDown(e) {
  if (!mobilePlacementReviewActive || !mobilePlacementCurrentBatchId) return;
  const nodeEl = e.target && e.target.closest ? e.target.closest('.node.mobile-placement-current') : null;
  if (!nodeEl) return;
  if (e.button !== 0) return;
  if (e.target.closest && e.target.closest('#mobile-placement-overlay button, .node-anchor, .node-action, input, textarea, select, button')) return;
  const batch = getCurrentMobilePlacementBatch();
  if (!batch) return;
  e.preventDefault();
  e.stopPropagation();
  mobilePlacementDrag = {
    batch,
    startX: e.clientX,
    startY: e.clientY,
    starts: batch.nodes.map(n => ({ node: n, x: Number(n.x) || 0, y: Number(n.y) || 0 }))
  };
  document.body.classList.add('mobile-placement-dragging');
  window.addEventListener('mousemove', handleMobilePlacementMouseMove, true);
  window.addEventListener('mouseup', handleMobilePlacementMouseUp, true);
}
function handleMobilePlacementMouseMove(e) {
  if (!mobilePlacementDrag) return;
  e.preventDefault();
  const dx = (e.clientX - mobilePlacementDrag.startX) / VIEW.zoom;
  const dy = (e.clientY - mobilePlacementDrag.startY) / VIEW.zoom;
  mobilePlacementDrag.starts.forEach(({ node, x, y }) => {
    if (!node || !node.el || !state.nodes.has(node.id)) return;
    node.x = Math.round(x + dx);
    node.y = Math.round(y + dy);
    node.el.style.left = node.x + 'px';
    node.el.style.top = node.y + 'px';
  });
  mobilePlacementDrawHull(mobilePlacementDrag.batch);
  redrawEdges();
}
function handleMobilePlacementMouseUp(e) {
  if (!mobilePlacementDrag) return;
  e.preventDefault();
  mobilePlacementDrag = null;
  document.body.classList.remove('mobile-placement-dragging');
  window.removeEventListener('mousemove', handleMobilePlacementMouseMove, true);
  window.removeEventListener('mouseup', handleMobilePlacementMouseUp, true);
  markDirty();
}

function handleMobilePlacementSuppressNodeEdit(e) {
  if (!mobilePlacementReviewActive) return;
  if (e.target && e.target.closest && e.target.closest('#mobile-placement-overlay')) return;
  const nodeEl = e.target && e.target.closest ? e.target.closest('.node') : null;
  if (!nodeEl) return;
  // During placement review, node clicks are for positioning only. Prevent accidental edit/open actions.
  e.preventDefault();
  e.stopPropagation();
  if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
}
document.addEventListener('click', handleMobilePlacementSuppressNodeEdit, true);
document.addEventListener('dblclick', handleMobilePlacementSuppressNodeEdit, true);
document.addEventListener('contextmenu', handleMobilePlacementSuppressNodeEdit, true);
document.addEventListener('mousedown', handleMobilePlacementMouseDown, true);

function createSessionBrainstormNode() {
  if (!sessionState.currentSessionId) { alert('Open a session first.'); return null; }
  const cx = (wrap.clientWidth / 2 - VIEW.x) / VIEW.zoom;
  const cy = (wrap.clientHeight / 2 - VIEW.y) / VIEW.zoom;
  const jitter = (state.nodes.size % 8) * 30;
  const node = createNode({ type: 'brainstorm', x: Math.round(cx + jitter), y: Math.round(cy + jitter), title: 'New Brainstorm' });
  if (isMobileInterfaceActive()) {
    markNodeForMobilePlacement(node, { batchId: makeMobilePlacementBatchId(node), label: node.title || 'New Brainstorm', kind: 'brainstorm' });
  }
  node._rqPendingBrainstormGroup = true;
  if (!node.brainstorm || typeof node.brainstorm !== 'object') node.brainstorm = { items: [''] };
  if (document.body.classList.contains('mobile-mode') && typeof mobileState !== 'undefined') {
    const ordered = _mobileGatherNodes().map(n => n.id);
    if (!ordered.includes(node.id)) ordered.push(node.id);
    mobileState.nodeOrder = ordered;
    mobileState.nodeIndex = ordered.indexOf(node.id);
    mobileState.screen = 'node';
    renderMobileScreen();
  } else {
    openSidePanel(node);
  }
  markDirty();
  return node;
}
window.createSessionBrainstormNode = createSessionBrainstormNode;

function frameCanvasGroup(groupId) {
  const groups = getCanvasGroupList();
  const group = groups.find(g => String(g.id) === String(groupId));
  if (!group) { renderCanvasGroupBar(); return; }
  sessionState.activeCanvasGroupId = String(group.id);
  const nodes = (group.node_ids || []).map(id => state.nodes.get(id)).filter(Boolean);
  renderCanvasGroupBar();
  if (!nodes.length) { alert('That group has no live canvas nodes in this session.'); markDirty(); return; }
  clearNodeSelection();
  nodes.forEach(n => { state.selectedNodes.add(n.id); if (n.el) n.el.classList.add('selected'); });
  updateFocusBtnState();
  renderCanvasGroupBar();
  frameNodes(nodes);
  if (document.body.classList.contains('mobile-mode') && typeof mobileState !== 'undefined') {
    mobileState.screen = 'nodes';
    mobileState.nodeOrder = nodes.map(n => n.id);
    mobileState.nodeIndex = 0;
    renderMobileScreen();
  }
  markDirty();
}
function stepCanvasGroup(delta) {
  const groups = getCanvasGroupList();
  if (!groups.length) return;
  let idx = getActiveCanvasGroupIndex();
  if (idx < 0) idx = 0;
  idx = (idx + delta + groups.length) % groups.length;
  frameCanvasGroup(groups[idx].id);
}
function wireCanvasGroupBar() {
  const createBtn = document.getElementById('canvas-group-create');
  const appendBtn = document.getElementById('canvas-group-append');
  const prevBtn = document.getElementById('canvas-group-prev');
  const nextBtn = document.getElementById('canvas-group-next');
  const select = document.getElementById('canvas-group-select');
  const mobPrev = document.getElementById('mob-canvas-group-prev');
  const mobNext = document.getElementById('mob-canvas-group-next');
  const mobSelect = document.getElementById('mob-canvas-group-select');
  if (createBtn) createBtn.addEventListener('click', createCanvasGroupFromSelection);
  if (appendBtn) appendBtn.addEventListener('click', appendSelectionToCanvasGroup);
  if (prevBtn) prevBtn.addEventListener('click', () => stepCanvasGroup(-1));
  if (nextBtn) nextBtn.addEventListener('click', () => stepCanvasGroup(1));
  if (select) select.addEventListener('change', () => frameCanvasGroup(select.value));
  if (mobPrev) mobPrev.addEventListener('click', () => stepCanvasGroup(-1));
  if (mobNext) mobNext.addEventListener('click', () => stepCanvasGroup(1));
  if (mobSelect) mobSelect.addEventListener('change', () => frameCanvasGroup(mobSelect.value));
  renderCanvasGroupBar();
}



// v1.3.88 — launch the dedicated encounter-running surface from a canvas card.
function wireRunEncounterBtn(host, node) {
  if (!host || !node || node.type !== 'encounter') return;
  host.querySelectorAll('button[data-encounter-builder]').forEach(btn => {
    if(btn.dataset.ecbWired)return;btn.dataset.ecbWired="1";
    btn.addEventListener("mousedown",e=>e.stopPropagation());
    btn.addEventListener("click",e=>{e.preventDefault();e.stopPropagation();openEncounterBuilder(node.id);});
  });
  host.querySelectorAll('button[data-run-encounter]').forEach(btn => {
    if (btn.dataset.encounterFocusWired === '1') return;
    btn.dataset.encounterFocusWired = '1';
    btn.addEventListener('mousedown', e => e.stopPropagation());
    btn.addEventListener('click', e => {
      e.preventDefault();
      e.stopPropagation();
      if(e.shiftKey)openEncounterBuilder(node.id);else enterEncounterFocusMode(node.id);
    });
  });
}

// ── NODE MODEL ───────────────────────────────────────────
// Stage 1: just one node type, hardcoded. Stage 3 introduces real types.
let nodeIdSeq = 1;
function createNode({ x, y, type = 'scene', title = null, summary = '' } = {}) {
  const def = BLOCK_TYPES[type] || BLOCK_TYPES.scene;
  const id = 'n' + (nodeIdSeq++);
  const data = {
    id, x, y, type,
    title: title || def.defaultTitle,
    icon: def.icon,
    summary,                       // brief read-only line shown on the face
    fields: {},                    // Stage 3b will fill this from the side panel
  };
  // Table-type nodes need an initial table structure stored under a
  // dedicated `table` key (NOT inside `fields`, which is reserved for
  // form fields). Deep-cloned from defaultTable so each node has its own.
  if (def.isTable) {
    data.table = JSON.parse(JSON.stringify(def.defaultTable));
  }
  // Brainstorm-type nodes carry their items in their own dedicated key for
  // the same reason — keeps `fields` reserved for form-style data.
  if (def.isBrainstorm) {
    data.brainstorm = JSON.parse(JSON.stringify(def.defaultBrainstorm));
  }
  if (def.isImage) {
    data.image = JSON.parse(JSON.stringify(def.defaultImage));
  }

  const el = document.createElement('div');
  el.className = 'node';
  el.dataset.nodeId = id;
  el.dataset.type   = type;
  el.dataset.size   = def.size;
  el.style.left = x + 'px';
  el.style.top  = y + 'px';
  el.innerHTML = renderNodeFace(data);
  content.appendChild(el);
  data.el = el;
  state.nodes.set(id, data);

  attachNodeDrag(el, data);
  attachAnchorClicks(el, data);
  wireNodeBodyClickToOpenPanel(el, data);
  wireMonsterRollClicks(el, data); wireTrapRollClicks(el, data); wireSceneHazardClicks(el, data); wireNpcPeekClicks(el, data);
  wireTableNode(el, data);
  wireBrainstormNode(el, data);
  wireImageNode(el, data);
  wireNodeCollapseToggle(el, data);
  wireMagnifyBtn(el, data);
  wireRunEncounterBtn(el, data);
  wireNodeTypeChangeIcon(el, data);
  wireEdgeHoverForEndpoint(el, data.id);
  updateEmptyHint();
  markDirty();
  return data;
}

function updateEmptyHint() {
  const hint = document.getElementById('empty-hint');
  if (!hint) return;
  hint.classList.toggle('hidden', state.nodes.size > 0);
}

// Renders the inner HTML of a node based on its data. Read-only — full
// editing happens in the Stage 3b side panel.
function renderNodeFace(data) {
  const def = BLOCK_TYPES[data.type] || BLOCK_TYPES.scene;
  const isTable = !!def.isTable;
  const isBrainstorm = !!def.isBrainstorm;
  const isImage = !!def.isImage;
  const collapsed = !!data.collapsed;
  // Optional title decoration. For collapsible types (currently only
  // tables) the title bar shows a ▸/▾ chevron so the affordance is
  // discoverable, plus dimensions when collapsed.
  let chevron = '';
  let dimsHint = '';
  if (isTable) {
    chevron = collapsed ? '▸' : '▾';
    if (collapsed) {
      const t = data.table || { headers: [], rows: [] };
      const rows = (t.rows || []).length;
      const cols = (t.headers || []).length;
      dimsHint = ` <span class="node-title-dim">· ${rows}×${cols}</span>`;
    }
  } else if (isBrainstorm) {
    chevron = collapsed ? '▸' : '▾';
    if (collapsed) {
      const items = (data.brainstorm && Array.isArray(data.brainstorm.items))
        ? data.brainstorm.items.filter(s => (s || '').trim())
        : [];
      dimsHint = ` <span class="node-title-dim">· ${items.length} item${items.length === 1 ? '' : 's'}</span>`;
    }
  } else if (isImage) {
    chevron = collapsed ? '▸' : '▾';
    const pins = (data.image && Array.isArray(data.image.pins)) ? data.image.pins : [];
    const disabled = data.image && data.image.disabled;
    dimsHint = ` <span class="node-title-dim">· ${disabled ? 'disabled · ' : ''}${pins.length} pin${pins.length === 1 ? '' : 's'}</span>`;
  }
  // Stage 53 / Universal Node Collapse v0.1: every node type gets the
  // same double-click header collapse affordance. Specialized nodes may
  // add a collapsed hint above; ordinary nodes just show the chevron.
  if (!chevron) chevron = collapsed ? '▸' : '▾';
  // When collapsed, omit the body entirely. Anchors stay so connections
  // still attach correctly.
  if (collapsed) {
    return `
      <div class="node-header collapsible" data-node-collapse-target="${data.id}" title="Double-click to expand">
        <span class="node-icon">${data.icon}</span>
        ${chevron ? `<span class="node-collapse-chevron">${chevron}</span>` : ''}
        <span class="node-title">${escHtml(data.title)}${dimsHint}</span>
        ${data.type === 'encounter' ? `<button class="node-run-encounter-btn" data-run-encounter="${data.id}" type="button" title="Run this encounter in a dedicated combat view">⚔ Run</button>` : ''}
        ${data.type === 'encounter' ? `<button class="node-run-encounter-btn" data-encounter-builder="${data.id}" type="button" title="Open encounter table and ChatGPT JSON import">▦ Builder</button>` : ''}
        <button class="node-magnify-btn" data-magnify="${data.id}" title="Focus this node (Z, or select multiple and use the topbar Focus button)">🔍</button>
      </div>
      <div class="node-anchors">
        ${['tl','tc','tr','ml','mr','bl','bc','br'].map(p =>
          `<div class="anchor ${p}" data-anchor="${p}" data-node-id="${data.id}"></div>`
        ).join('')}
      </div>
    `;
  }
  const summaryHtml = data.summary
    ? `<div class="node-summary">${escHtml(data.summary)}</div>`
    : (isBrainstorm
        ? ''  // Brainstorm uses the items list as its visible content; no placeholder summary
        : (isImage
          ? ''
          : `<div class="node-summary">Click to edit (side panel — Stage 3b).</div>`));
  const difficultyHtml    = data.type === 'encounter' ? renderEncounterDifficultyBar(data) : '';
  const monstersHtml      = renderMonsterCardsHtml(data);
  const trapFieldsHtml    = renderTrapFieldsHtml(data);
  const trapRollsHtml     = renderTrapRollsHtml(data);
  const npcFieldsHtml     = renderNpcFieldsHtml(data);
  const clueFieldsHtml    = renderClueFieldsHtml(data);
  const sceneFieldsHtml   = renderSceneFieldsHtml(data);
  const sceneHazardsHtml  = renderSceneHazardRollsHtml(data);
  const npcSkinHtml       = renderNpcSkinFaceHtml(data);
  const tableHtml         = isTable ? renderTableNodeBodyHtml(data) : '';
  const brainstormHtml    = isBrainstorm ? renderBrainstormNodeBodyHtml(data) : '';
  const imageHtml         = isImage ? renderImageNodeBodyHtml(data) : '';
  // Stage 53 / Universal Node Collapse v0.1: every node header can now
  // double-click collapse/expand, not just table/brainstorm/image nodes.
  const headerCollapsible = true;
  const headerExtraClass = headerCollapsible ? ' collapsible' : '';
  const headerExtraAttrs = headerCollapsible ? ` data-node-collapse-target="${data.id}" title="Double-click to collapse"` : '';
  return `
    <div class="node-header${headerExtraClass}"${headerExtraAttrs}>
      <span class="node-icon">${data.icon}</span>
      ${chevron ? `<span class="node-collapse-chevron">${chevron}</span>` : ''}
      <span class="node-title">${escHtml(data.title)}</span>
      ${data.type === 'encounter' ? `<button class="node-run-encounter-btn" data-run-encounter="${data.id}" type="button" title="Run this encounter in a dedicated combat view">⚔ Run</button>` : ''}
        ${data.type === 'encounter' ? `<button class="node-run-encounter-btn" data-encounter-builder="${data.id}" type="button" title="Open encounter table and ChatGPT JSON import">▦ Builder</button>` : ''}
        <button class="node-magnify-btn" data-magnify="${data.id}" title="Focus this node (Z, or select multiple and use the topbar Focus button)">🔍</button>
    </div>
    <div class="node-body">
      <div class="node-typebadge">${escHtml(def.label)}</div>
      ${summaryHtml}
      ${difficultyHtml}
      ${monstersHtml}
      ${trapFieldsHtml}
      ${trapRollsHtml}
      ${sceneFieldsHtml}
      ${sceneHazardsHtml}
      ${clueFieldsHtml}
      ${npcFieldsHtml}
      ${npcSkinHtml}
      ${tableHtml}
      ${brainstormHtml}
      ${imageHtml}
    </div>
    <div class="node-anchors">
      ${['tl','tc','tr','ml','mr','bl','bc','br'].map(p =>
        `<div class="anchor ${p}" data-anchor="${p}" data-node-id="${data.id}"></div>`
      ).join('')}
    </div>
  `;
}



const IMAGE_PIN_ICONS = [
  ...Array.from({ length: 21 }, (_, i) => String(i)),
  '★','⚔','☠','👑','🚪','🔒','🔑','💎','📜','🧩','❓','!','👁','🕯','🔥','💧','🌿','🕸','🪤','🌀'
];
let imageAddPinNodeId = null;
let imagePinDrag = null;
// Image Pins v0.7: after a pin drag, browsers still dispatch a click on mouseup.
// Suppress that one trailing click so the parent image node does not open its editor.
let imagePinSuppressClickUntil = 0;
let imagePinSuppressClickTarget = null;

function makeImagePinEndpointId(imageNodeId, pinId) { return 'pin:' + imageNodeId + ':' + pinId; }
function parseImagePinEndpointId(endpointId) {
  const m = String(endpointId || '').match(/^pin:([^:]+):(.+)$/);
  return m ? { imageNodeId: m[1], pinId: m[2] } : null;
}

function ensureImageNodePayload(node) {
  if (!node.image || typeof node.image !== 'object') node.image = { dataUrl: '', url: '', storage_path: '', image_id: '', name: '', disabled: false, pins: [] };
  if (!Array.isArray(node.image.pins)) node.image.pins = [];
  if (!node.image.url && node.image.publicUrl) node.image.url = node.image.publicUrl;
  if (!node.image.url && node.image.public_url) node.image.url = node.image.public_url;
  if (!node.image.url && node.image.storage_path) node.image.url = sessionImagePublicUrl(node.image.storage_path);
  return node.image;
}
function imagePinIconOptions(selected) {
  return IMAGE_PIN_ICONS.map(ic => `<option value="${escAttr(ic)}"${ic === selected ? ' selected' : ''}>${escHtml(ic)}</option>`).join('');
}
function allLinkableNodesForImage(excludeId) {
  const rows = [];
  state.nodes.forEach(n => { if (n.id !== excludeId) rows.push(n); });
  (sessionState.campaignBlocks.nodes || []).forEach(n => { if (n.id !== excludeId && !rows.some(r => r.id === n.id)) rows.push(n); });
  (sessionState.arcBlocks.nodes || []).forEach(n => { if (n.id !== excludeId && !rows.some(r => r.id === n.id)) rows.push(n); });
  return rows.sort((a,b) => String(a.title||'').localeCompare(String(b.title||'')));
}
function nodeOptionListForImage(imageNode, selectedId) {
  const opts = ['<option value="">— linked node —</option>'];
  allLinkableNodesForImage(imageNode.id).forEach(n => {
    const def = BLOCK_TYPES[n.type] || BLOCK_TYPES.scene;
    opts.push(`<option value="${escAttr(n.id)}"${n.id === selectedId ? ' selected' : ''}>${escHtml(def.icon + ' ' + (n.title || def.defaultTitle))}</option>`);
  });
  return opts.join('');
}
function resolveNodeByAnyScope(id) {
  if (!id) return null;
  if (state.nodes.has(id)) return state.nodes.get(id);
  return (sessionState.campaignBlocks.nodes || []).find(n => n.id === id)
      || (sessionState.arcBlocks.nodes || []).find(n => n.id === id)
      || null;
}
function findNodeLinkedToPin(imageNode, pin) {
  if (!imageNode || !pin) return null;
  if (pin.nodeId) {
    const direct = resolveNodeByAnyScope(pin.nodeId);
    if (direct) return direct;
  }
  const endpointId = makeImagePinEndpointId(imageNode.id, pin.id);
  for (const edge of state.edges || []) {
    if (!edge || !edge.from || !edge.to) continue;
    let otherId = null;
    if (edge.from.nodeId === endpointId) otherId = edge.to.nodeId;
    else if (edge.to.nodeId === endpointId) otherId = edge.from.nodeId;
    if (!otherId || parseImagePinEndpointId(otherId)) continue;
    const other = resolveNodeByAnyScope(otherId);
    if (other) return other;
  }
  return null;
}
function isImagePinLinked(imageNode, pin) {
  return !!findNodeLinkedToPin(imageNode, pin);
}
function pinDisplayTitle(imageNode, pin) {
  const linked = findNodeLinkedToPin(imageNode, pin);
  return (linked && linked.title) || pin.label || 'Unlinked pin';
}
function renderImageNodeBodyHtml(node) {
  const img = ensureImageNodePayload(node);
  const imgSrc = imagePayloadDisplaySrc(img);
  const pins = img.pins || [];
  const disabledClass = img.disabled ? ' image-node-disabled' : '';
  return `<div class="image-node-shell${disabledClass}" data-image-node-shell="${escAttr(node.id)}">
    <div class="image-node-toolbar">
      <button type="button" class="image-node-btn" data-image-upload="${escAttr(node.id)}">Upload</button>
      <button type="button" class="image-node-btn" data-image-add-pin="${escAttr(node.id)}" ${imgSrc ? '' : 'disabled'}>Add Pin</button>
      <button type="button" class="image-node-btn" data-image-toggle-disabled="${escAttr(node.id)}">${img.disabled ? 'Enable Preview' : 'Disable Preview'}</button>
      <span>${img.name ? escHtml(img.name) + ' · ' : ''}${pins.length} pin${pins.length === 1 ? '' : 's'}</span>
      <input type="file" accept="image/*" style="display:none" data-image-file-input="${escAttr(node.id)}">
    </div>
    <div class="image-node-stage${imageAddPinNodeId === node.id ? ' adding-pin' : ''}" data-image-stage="${escAttr(node.id)}">
      ${imgSrc && !img.disabled ? `<img class="image-node-img" src="${escAttr(imgSrc)}" alt="${escAttr(img.name || node.title || 'Image')}">` : `<div class="image-node-placeholder">${imgSrc ? 'Preview disabled to reduce active rendering.' : 'Upload a map, puzzle, cipher, diagram, or handout image.'}</div>`}
      ${imgSrc && !img.disabled ? pins.map(pin => {
        const linked = isImagePinLinked(node, pin);
        const title = pinDisplayTitle(node, pin);
        return `<button type="button" class="image-map-pin ${linked ? '' : 'unlinked'}" data-image-pin="${escAttr(pin.id)}" data-node-id="${escAttr(node.id)}" style="left:${Number(pin.x)||0}%;top:${Number(pin.y)||0}%" title="${escAttr(title)}" aria-label="${escAttr(title)}"><span class="pin-glyph">${escHtml(pin.icon || '•')}</span><span class="pin-anchor" data-anchor="pin" data-pin-endpoint="${escAttr(makeImagePinEndpointId(node.id, pin.id))}" title="Connect this pin"></span></button>`;
      }).join('') : ''}
    </div>
    <div class="image-node-toolbar-bottom">
      <button type="button" class="image-node-btn" data-image-add-pin="${escAttr(node.id)}" ${imgSrc ? '' : 'disabled'}>Add Pin</button>
      <button type="button" class="image-node-btn" data-image-toggle-disabled="${escAttr(node.id)}">${img.disabled ? 'Enable Preview' : 'Disable Preview'}</button>
    </div>
  </div>`;
}
function renderImageSidePanel(node) {
  const img = ensureImageNodePayload(node);
  const pins = img.pins || [];
  return `<div class="sp-section-title">Image & Pins</div>
    <div class="sp-row full span2">
      <div class="image-pin-panel">
        <div style="display:flex;gap:6px;align-items:center;justify-content:space-between;margin-bottom:8px;">
          <span style="font-family:'JetBrains Mono',monospace;color:var(--steel-pale);font-size:0.7rem;">${img.name ? escHtml(img.name) : 'No image uploaded'} · ${pins.length} pin${pins.length === 1 ? '' : 's'}</span>
          <span><button type="button" class="image-node-btn" data-sp-image-upload="${escAttr(node.id)}">Upload/Replace</button></span>
        </div>
        <input type="file" accept="image/*" style="display:none" data-sp-image-file-input="${escAttr(node.id)}">
        ${pins.length ? pins.map(pin => `<div class="image-pin-row" data-sp-pin-row="${escAttr(pin.id)}">
          <select data-sp-pin-icon="${escAttr(pin.id)}">${imagePinIconOptions(pin.icon || '•')}</select>
          <input type="text" data-sp-pin-label="${escAttr(pin.id)}" value="${escAttr(pin.label || '')}" placeholder="Pin label">
          <select data-sp-pin-node="${escAttr(pin.id)}">${nodeOptionListForImage(node, pin.nodeId || '')}</select>
          <button type="button" data-sp-pin-delete="${escAttr(pin.id)}">✕</button>
        </div>`).join('') : `<div style="color:var(--steel-pale);font-style:italic;font-size:0.85rem;">Use Add Pin on the image card, then click the image to place it.</div>`}
      </div>
    </div>`;
}
async function handleImageFile(node, file) {
  if (!file || !file.type || !file.type.startsWith('image/')) { alert('Please choose an image file.'); return; }
  const img = ensureImageNodePayload(node);
  const previous = { ...img };
  try {
    img.name = 'Uploading ' + (file.name || 'image') + '…';
    node.summary = img.name;
    refreshNodeFace(node);
    if (sidePanel.classList.contains('open') && openNodeId === node.id) renderSidePanelBody(node, BLOCK_TYPES.image);
    const stored = await uploadSessionImageFile(file, node);
    node.image = {
      ...compactImagePayload(previous),
      ...stored,
      disabled: false,
      pins: Array.isArray(previous.pins) ? previous.pins : []
    };
    node.summary = node.image.name || 'uploaded image';
    refreshNodeFace(node);
    if (sidePanel.classList.contains('open') && openNodeId === node.id) renderSidePanelBody(node, BLOCK_TYPES.image);
    redrawEdges();
    markDirty();
    if (typeof showToast === 'function') showToast('🖼️ Image stored in Supabase Storage.');
  } catch (e) {
    console.warn('Image storage upload failed:', e.message);
    Object.assign(img, previous);
    alert('Image upload failed. The image was not saved into session blocks.\n\n' + e.message);
    refreshNodeFace(node);
    if (sidePanel.classList.contains('open') && openNodeId === node.id) renderSidePanelBody(node, BLOCK_TYPES.image);
  }
}

function openImagePinIconModal(imageNode, pin) {
  closeImagePinPopover();
  const existing = document.getElementById('image-pin-icon-modal');
  if (existing) existing.remove();
  const modal = document.createElement('div');
  modal.className = 'image-pin-icon-modal';
  modal.id = 'image-pin-icon-modal';
  modal.innerHTML = `<div class="image-pin-icon-card">
    <div class="image-pin-icon-head"><span>Choose Pin Icon</span><span style="display:flex;gap:6px;"><button type="button" class="image-pin-icon-delete" data-pin-icon-delete>Delete Pin</button><button type="button" class="image-pin-icon-close" data-pin-icon-close>Close</button></span></div>
    <div class="image-pin-icon-grid">
      ${IMAGE_PIN_ICONS.map(ic => `<button type="button" class="image-pin-icon-choice${ic === (pin.icon || '') ? ' selected' : ''}" data-pin-icon-choice="${escAttr(ic)}">${escHtml(ic)}</button>`).join('')}
    </div>
  </div>`;
  document.body.appendChild(modal);
  modal.querySelector('[data-pin-icon-close]')?.addEventListener('click', () => modal.remove());
  modal.querySelector('[data-pin-icon-delete]')?.addEventListener('click', () => {
    if (!confirm('Delete this pin?')) return;
    removeEdgesForImagePin(imageNode.id, pin.id);
    imageNode.image.pins = (imageNode.image.pins || []).filter(p => p.id !== pin.id);
    modal.remove();
    closeImagePinPopover();
    refreshNodeFace(imageNode);
    if (sidePanel.classList.contains('open') && openNodeId === imageNode.id) renderSidePanelBody(imageNode, BLOCK_TYPES.image);
    redrawEdges();
    markDirty();
  });
  modal.addEventListener('mousedown', e => { if (e.target === modal) modal.remove(); });
  modal.querySelectorAll('[data-pin-icon-choice]').forEach(btn => {
    btn.addEventListener('click', () => {
      pin.icon = btn.dataset.pinIconChoice || pin.icon || '•';
      modal.remove();
      refreshNodeFace(imageNode);
      if (sidePanel.classList.contains('open') && openNodeId === imageNode.id) renderSidePanelBody(imageNode, BLOCK_TYPES.image);
      redrawEdges();
      markDirty();
    });
  });
}

function handleImagePinAnchorClick(anchorEl, e) {
  e.stopPropagation();
  const endpointId = anchorEl.dataset.pinEndpoint;
  if (!endpointId) return;
  if (!state.pendingAnchor) {
    anchorEl.classList.add('active');
    state.pendingAnchor = { nodeId: endpointId, anchor: 'pin', anchorEl };
    document.body.classList.add('connecting');
    showPendingFrom(anchorEl);
    const res = resolveEdgeEndpoint(endpointId);
    const p = res ? getCanvasEndpointPos(res, 'pin') : null;
    if (p) updatePending(p);
  } else {
    const p = state.pendingAnchor;
    if (p.nodeId === endpointId) { clearPending(); return; }
    const srcResolved = resolveEdgeEndpoint(p.nodeId);
    if (!srcResolved) { clearPending(); return; }
    createEdge(
      { nodeId: p.nodeId, anchor: p.anchor || 'pin' },
      { nodeId: endpointId, anchor: 'pin' },
      'forward'
    );
    clearPending();
    redrawEdges();
  }
}

function findImageNodeContainingCanvasPoint(cx, cy, excludeNodeId = null) {
  let best = null;
  state.nodes.forEach(imgNode => {
    if (best || imgNode.id === excludeNodeId || imgNode.type !== 'image' || !imgNode.el) return;
    const stage = imgNode.el.querySelector(`[data-image-stage="${CSS.escape(imgNode.id)}"]`);
    if (!stage) return;
    const r = stage.getBoundingClientRect();
    // Convert canvas-space to viewport-space using the transformed content origin.
    // VIEW.x/VIEW.y alone misses the canvas-wrap's screen offset, so hit-testing
    // could fail and leave newly-created map nodes unpinned/buried under the image.
    const cr = content.getBoundingClientRect();
    const sx = cr.left + cx * VIEW.zoom;
    const sy = cr.top  + cy * VIEW.zoom;
    if (sx >= r.left && sx <= r.right && sy >= r.top && sy <= r.bottom) {
      best = { imageNode: imgNode, stageRect: r, sx, sy };
    }
  });
  return best;
}

function autoPinNodeIfCreatedOnImage(node, centerCx, centerCy) {
  const hit = findImageNodeContainingCanvasPoint(centerCx, centerCy, node.id);
  if (!hit) return;
  const img = ensureImageNodePayload(hit.imageNode);
  if ((img.pins || []).some(p => p.nodeId === node.id)) return;
  const x = Math.max(0, Math.min(100, ((hit.sx - hit.stageRect.left) / hit.stageRect.width) * 100));
  const y = Math.max(0, Math.min(100, ((hit.sy - hit.stageRect.top) / hit.stageRect.height) * 100));
  const pins = img.pins;
  pins.push({
    id: 'pin_' + Date.now().toString(36) + Math.random().toString(36).slice(2,6),
    x, y,
    icon: String(Math.min(20, pins.length)),
    label: node.title || '',
    nodeId: node.id
  });
  // Nodes created on top of an image should remain visually above the image node.
  // The linked pin is a relationship marker, not a reason to bury the node under the map.
  node.el.classList.add('pinned-on-image');
  node.el.setAttribute('data-pinned-on-image', 'true');
  node.el.style.zIndex = '90';
  refreshPinnedNodeStacking();
  requestAnimationFrame(refreshPinnedNodeStacking);
  refreshNodeFace(hit.imageNode);
  if (sidePanel.classList.contains('open') && openNodeId === hit.imageNode.id) renderSidePanelBody(hit.imageNode, BLOCK_TYPES.image);
  redrawEdges();
  markDirty();
  if (typeof showToast === 'function') showToast('Created a linked map pin for the new node.');
}

function showImagePinTooltip(pinEl, imageNode, pin, clientX, clientY) {
  hideImagePinTooltip();
  const tip = document.createElement('div');
  tip.className = 'image-pin-tooltip';
  tip.id = 'image-pin-tooltip';
  const title = pinDisplayTitle(imageNode, pin);
  tip.innerHTML = `<span class="image-pin-tooltip-icon">${escHtml(pin.icon || '•')}</span><span class="image-pin-tooltip-title">${escHtml(title)}</span>`;
  document.body.appendChild(tip);
  moveImagePinTooltip(clientX, clientY);
}
function moveImagePinTooltip(clientX, clientY) {
  const tip = document.getElementById('image-pin-tooltip');
  if (!tip) return;
  const margin = 8;
  const r = tip.getBoundingClientRect();
  let x = clientX + 14;
  let y = clientY + 14;
  if (x + r.width > window.innerWidth - margin) x = clientX - r.width - 14;
  if (y + r.height > window.innerHeight - margin) y = clientY - r.height - 14;
  tip.style.left = Math.max(margin, x) + 'px';
  tip.style.top = Math.max(margin, y) + 'px';
}
function hideImagePinTooltip() {
  const tip = document.getElementById('image-pin-tooltip');
  if (tip) tip.remove();
}
function wireImageNode(host, node) {
  if (!node || !host) return;
  ensureImageNodePayload(node);
  const upload = host.querySelector(`[data-image-upload="${CSS.escape(node.id)}"]`);
  const fileInput = host.querySelector(`[data-image-file-input="${CSS.escape(node.id)}"]`);
  if (upload && fileInput) {
    upload.addEventListener('mousedown', e => e.stopPropagation());
    upload.addEventListener('click', e => { e.stopPropagation(); fileInput.click(); });
    fileInput.addEventListener('change', () => handleImageFile(node, fileInput.files && fileInput.files[0]));
  }
  host.querySelectorAll(`[data-image-add-pin="${CSS.escape(node.id)}"]`).forEach(addBtn => {
    addBtn.addEventListener('mousedown', e => e.stopPropagation());
    addBtn.addEventListener('click', e => {
      e.stopPropagation(); imageAddPinNodeId = (imageAddPinNodeId === node.id) ? null : node.id; refreshNodeFace(node);
      if (typeof showToast === 'function' && imageAddPinNodeId) showToast('Click the image to place the new pin.');
    });
  });
  host.querySelectorAll(`[data-image-toggle-disabled="${CSS.escape(node.id)}"]`).forEach(toggle => {
    toggle.addEventListener('mousedown', e => e.stopPropagation());
    toggle.addEventListener('click', e => { e.stopPropagation(); node.image.disabled = !node.image.disabled; closeImagePinPopover(); refreshNodeFace(node); redrawEdges(); requestAnimationFrame(redrawEdges); markDirty(); });
  });
  const stage = host.querySelector(`[data-image-stage="${CSS.escape(node.id)}"]`);
  if (stage) {
    stage.addEventListener('mousedown', e => {
      if (e.target.closest('.image-map-pin')) return;
      if (imageAddPinNodeId === node.id) e.stopPropagation();
    });
    stage.addEventListener('click', e => {
      if (e.target.closest('.image-map-pin')) return;
      if (imageAddPinNodeId !== node.id) return;
      e.stopPropagation();
      const r = stage.getBoundingClientRect();
      const x = Math.max(0, Math.min(100, ((e.clientX - r.left) / r.width) * 100));
      const y = Math.max(0, Math.min(100, ((e.clientY - r.top) / r.height) * 100));
      const pins = ensureImageNodePayload(node).pins;
      pins.push({ id: 'pin_' + Date.now().toString(36) + Math.random().toString(36).slice(2,6), x, y, icon: String(Math.min(20, pins.length)), label: '', nodeId: '' });
      imageAddPinNodeId = null;
      refreshNodeFace(node);
      if (sidePanel.classList.contains('open') && openNodeId === node.id) renderSidePanelBody(node, BLOCK_TYPES.image);
      markDirty();
    });
  }
  host.querySelectorAll('.image-map-pin').forEach(pinEl => {
    pinEl.addEventListener('mousedown', e => {
      if (e.target.closest('[data-pin-endpoint]')) return;
      e.stopPropagation();
      const pin = node.image.pins.find(p => p.id === pinEl.dataset.imagePin);
      const st = pinEl.closest('.image-node-stage');
      if (!pin || !st) return;
      imagePinDrag = { node, pin, stage: st, moved: false };
      document.addEventListener('mousemove', onImagePinDragMove, true);
      document.addEventListener('mouseup', onImagePinDragEnd, true);
    });
    const pinEndpointId = makeImagePinEndpointId(node.id, pinEl.dataset.imagePin || '');
    wireEdgeHoverForEndpoint(pinEl, pinEndpointId);
    pinEl.addEventListener('mouseenter', e => {
      const pin = node.image.pins.find(p => p.id === pinEl.dataset.imagePin);
      pinEl.classList.add('proximity');
      if (pin) showImagePinTooltip(pinEl, node, pin, e.clientX, e.clientY);
    });
    pinEl.addEventListener('mousemove', e => moveImagePinTooltip(e.clientX, e.clientY));
    pinEl.addEventListener('mouseleave', () => { pinEl.classList.remove('proximity'); hideImagePinTooltip(); });
    pinEl.querySelectorAll('[data-pin-endpoint]').forEach(anchorEl => {
      anchorEl.addEventListener('mousedown', e => { if (e.button === 0) e.stopPropagation(); });
      anchorEl.addEventListener('click', e => handleImagePinAnchorClick(anchorEl, e));
    });
    pinEl.addEventListener('contextmenu', e => {
      e.preventDefault();
      e.stopPropagation();
      const pin = node.image.pins.find(p => p.id === pinEl.dataset.imagePin);
      if (pin) openImagePinIconModal(node, pin);
    });
    pinEl.addEventListener('click', e => {
      e.stopPropagation();
      if (Date.now() < imagePinSuppressClickUntil) {
        e.preventDefault();
        e.stopImmediatePropagation();
        return;
      }
      if (e.target.closest('[data-pin-endpoint]')) return;
      if (imagePinDrag && imagePinDrag.moved) return;
      const pin = node.image.pins.find(p => p.id === pinEl.dataset.imagePin);
      if (pin) openImagePinPopover(node, pin, e.clientX, e.clientY);
    });
  });
}
function onImagePinDragMove(e) {
  if (!imagePinDrag) return;
  e.preventDefault();
  imagePinDrag.moved = true;
  const { node, pin, stage } = imagePinDrag;
  const r = stage.getBoundingClientRect();
  pin.x = Math.max(0, Math.min(100, ((e.clientX - r.left) / r.width) * 100));
  pin.y = Math.max(0, Math.min(100, ((e.clientY - r.top) / r.height) * 100));
  const el = stage.querySelector(`[data-image-pin="${CSS.escape(pin.id)}"]`);
  if (el) { el.style.left = pin.x + '%'; el.style.top = pin.y + '%'; }
  redrawEdges();
  markDirty();
}
function onImagePinDragEnd(e) {
  const was = imagePinDrag;
  document.removeEventListener('mousemove', onImagePinDragMove, true);
  document.removeEventListener('mouseup', onImagePinDragEnd, true);
  if (was && was.moved) {
    imagePinSuppressClickUntil = Date.now() + 450;
    imagePinSuppressClickTarget = was.node && was.node.id ? was.node.id : null;
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
  }
  imagePinDrag = null;
  if (was && sidePanel.classList.contains('open') && openNodeId === was.node.id) renderSidePanelBody(was.node, BLOCK_TYPES.image);
}
// Capture-phase guard for the trailing click after dragging an image pin.
// This runs before the normal node click handler, preventing the image-node editor
// slideout from opening when the user simply released a dragged pin.
document.addEventListener('click', (e) => {
  if (Date.now() >= imagePinSuppressClickUntil) return;
  const inImageNode = e.target && e.target.closest && e.target.closest('.node[data-type="image"], .image-node-stage, .image-map-pin');
  if (!inImageNode) return;
  const nodeEl = e.target.closest && e.target.closest('.node');
  if (imagePinSuppressClickTarget && nodeEl && nodeEl.dataset && nodeEl.dataset.id && nodeEl.dataset.id !== imagePinSuppressClickTarget) return;
  e.preventDefault();
  e.stopPropagation();
  e.stopImmediatePropagation();
}, true);

function wireImageSidePanel(node) {
  const upload = spBody.querySelector(`[data-sp-image-upload="${CSS.escape(node.id)}"]`);
  const fileInput = spBody.querySelector(`[data-sp-image-file-input="${CSS.escape(node.id)}"]`);
  if (upload && fileInput) {
    upload.addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', () => handleImageFile(node, fileInput.files && fileInput.files[0]));
  }
  spBody.querySelectorAll('[data-sp-pin-icon],[data-sp-pin-label],[data-sp-pin-node]').forEach(el => {
    const evt = el.tagName === 'SELECT' ? 'change' : 'input';
    el.addEventListener(evt, () => {
      const id = el.dataset.spPinIcon || el.dataset.spPinLabel || el.dataset.spPinNode;
      const pin = node.image && node.image.pins && node.image.pins.find(p => p.id === id);
      if (!pin) return;
      if (el.dataset.spPinIcon) pin.icon = el.value;
      if (el.dataset.spPinLabel) pin.label = el.value;
      if (el.dataset.spPinNode) pin.nodeId = el.value;
      refreshPinnedNodeStacking();
      refreshNodeFace(node); markDirty();
    });
  });
  spBody.querySelectorAll('[data-sp-pin-delete]').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.spPinDelete;
      removeEdgesForImagePin(node.id, id);
      node.image.pins = (node.image.pins || []).filter(p => p.id !== id);
      refreshPinnedNodeStacking();
      closeImagePinPopover();
      refreshNodeFace(node);
      renderSidePanelBody(node, BLOCK_TYPES.image);
      markDirty();
    });
  });
}
function renderPinNodeQuickRef(target) {
  if (!target) return '<div class="pin-pop-body">This pin is not linked yet. Choose a linked node in the Image & Pins section of the side panel.</div>';
  const def = BLOCK_TYPES[target.type] || BLOCK_TYPES.scene;
  const fields = target.fields || {};
  let rows = '';
  (def.fields || []).forEach(f => {
    const val = fields[f.key];
    if (val == null || String(val).trim() === '') return;
    rows += `<div class="pin-pop-field"><b>${escHtml(f.label)}:</b> ${escHtml(String(val)).replace(/\n/g,'<br>')}</div>`;
  });
  if (!rows && target.summary) rows = `<div class="pin-pop-field">${escHtml(target.summary).replace(/\n/g,'<br>')}</div>`;
  if (!rows) rows = '<div class="pin-pop-field"><i>No filled fields yet.</i></div>';
  return `<div class="pin-pop-head"><span class="pin-pop-icon">${def.icon}</span><span class="pin-pop-title">${escHtml(target.title || def.defaultTitle)}</span><span class="pin-pop-type">${escHtml(def.label)}</span></div><div class="pin-pop-body">${rows}</div>`;
}
function openImagePinPopover(imageNode, pin, clientX, clientY) {
  closeImagePinPopover();
  const target = findNodeLinkedToPin(imageNode, pin);
  const pop = document.createElement('div');
  pop.className = 'image-pin-popover';
  pop.id = 'image-pin-popover';
  pop.innerHTML = `${renderPinNodeQuickRef(target)}<div class="pin-pop-actions">${target && state.nodes.has(target.id) ? `<button class="pin-pop-btn" data-pin-open-node="${escAttr(target.id)}">Open Node</button>` : ''}<button class="pin-pop-btn" data-pin-close>Close</button></div>`;
  document.body.appendChild(pop);
  const margin = 10;
  const r = pop.getBoundingClientRect();
  let x = clientX + 12, y = clientY + 12;
  if (x + r.width > window.innerWidth - margin) x = window.innerWidth - r.width - margin;
  if (y + r.height > window.innerHeight - margin) y = window.innerHeight - r.height - margin;
  pop.style.left = Math.max(margin, x) + 'px';
  pop.style.top = Math.max(margin, y) + 'px';
  pop.querySelector('[data-pin-close]')?.addEventListener('click', closeImagePinPopover);
  pop.querySelector('[data-pin-open-node]')?.addEventListener('click', () => { if (target) openSidePanel(target); closeImagePinPopover(); });
  setTimeout(() => document.addEventListener('mousedown', imagePinOutsideClose, true), 0);
}
function imagePinOutsideClose(e) {
  const pop = document.getElementById('image-pin-popover');
  if (pop && !e.target.closest('#image-pin-popover') && !e.target.closest('.image-map-pin')) closeImagePinPopover();
}
function removeEdgesForImagePin(imageNodeId, pinId) {
  const endpointId = makeImagePinEndpointId(imageNodeId, pinId);
  (state.edges || []).slice().forEach(edge => {
    if ((edge.from && edge.from.nodeId === endpointId) || (edge.to && edge.to.nodeId === endpointId)) removeEdge(edge);
  });
}
function closeImagePinPopover() {
  document.removeEventListener('mousedown', imagePinOutsideClose, true);
  const pop = document.getElementById('image-pin-popover');
  if (pop) pop.remove();
}

// ── ROLL-TABLE DETECTION ──────────────────────────────────
// A table is a "roll table" if its FIRST body column entries look like
// die-roll references — single numbers or numeric ranges. Detection is
// best-effort; rows where the value isn't numeric are skipped (treated
// as gap rows).
//
// Returns { isRoll: boolean, die: number|null, ranges: [{lo, hi}] }
//   • die is the inferred die size (4/6/8/10/12/20/100, or rounded up)
//   • ranges[i] is the lo/hi inclusive range matching body row i (null
//     for non-matching rows)
function detectRollTable(table) {  if (!table || !Array.isArray(table.rows) || !table.rows.length) {
    return { isRoll: false, die: null, ranges: [] };
  }
  const ranges = [];
  let maxHi = 0;
  let matched = 0;
  table.rows.forEach(r => {
    const cell = (r && r[0] != null) ? String(r[0]).trim() : '';
    // Match "5", "5-10", "05–10", "1-5", "5 - 10" — any reasonable formatting
    const m = cell.match(/^(\d+)(?:\s*[-–]\s*(\d+))?$/);
    if (m) {
      const lo = parseInt(m[1]);
      const hi = m[2] != null ? parseInt(m[2]) : lo;
      if (!Number.isNaN(lo) && !Number.isNaN(hi)) {
        ranges.push({ lo: Math.min(lo, hi), hi: Math.max(lo, hi) });
        matched++;
        if (Math.max(lo, hi) > maxHi) maxHi = Math.max(lo, hi);
        return;
      }
    }
    ranges.push(null);
  });
  // Need at least 2 numeric rows to call this a roll table — protects
  // against a table that just has "Tier 1, 2, 3" as the first column.
  if (matched < 2) {
    return { isRoll: false, die: null, ranges: [] };
  }
  // Pick die size — round maxHi up to the nearest standard size
  const sizes = [4, 6, 8, 10, 12, 20, 100];
  let die = null;
  for (const s of sizes) {
    if (maxHi <= s) { die = s; break; }
  }
  if (die == null) die = maxHi;     // gigantic custom — just use maxHi
  return { isRoll: true, die, ranges };
}

// Detect a dice formula in a cell value. Returns the FIRST formula found
// or null. Reuses the same regex shape as the workshop's CR scaler so the
// behavior is consistent across products.
function detectCellDiceFormula(cellValue) {
  if (!cellValue) return null;
  const s = String(cellValue);
  const m = s.match(/(\d+)d(\d+)(\s*[+\-]\s*\d+)?/);
  if (!m) return null;
  const formula = m[0].replace(/\s+/g, '');
  return formula;
}

// ── TABLE NODE: canvas-card body renderer ─────────────────
// ── BRAINSTORM NODE: canvas-card body renderer ─────────────
// Bulleted list of free-text items. Items live at node.brainstorm.items
// (array of strings) — kept separate from `fields` so the field-form
// pipeline doesn't try to manage them.
function renderBrainstormNodeBodyHtml(data) {
  const items = (data.brainstorm && Array.isArray(data.brainstorm.items))
    ? data.brainstorm.items
    : [''];
  const rowsHtml = items.map((text, idx) => `
    <div class="node-brainstorm-row" data-brainstorm-idx="${idx}">
      <span class="node-brainstorm-bullet">•</span>
      <textarea class="node-brainstorm-input"
                data-brainstorm-cell="${data.id}|${idx}"
                rows="1"
                placeholder="Idea, prompt, what-if…">${escHtml(text || '')}</textarea>
      <button class="node-brainstorm-create"
              data-brainstorm-create-node="${data.id}|${idx}"
              title="Create a connected node from this brainstorm line"
              aria-label="Create a connected node from this brainstorm line"
              type="button">＋</button>
      <button class="node-brainstorm-rowdel"
              data-brainstorm-rowdel="${data.id}|${idx}"
              title="Remove this item"
              ${items.length <= 1 ? 'disabled' : ''}>✕</button>
    </div>
  `).join('');
  return `
    <div class="node-brainstorm-wrap">
      ${rowsHtml}
      <div class="node-brainstorm-toolbar">
        <button data-brainstorm-add="${data.id}" title="Add an item below">+ item</button>
      </div>
    </div>
  `;
}

// Brainstorm node wiring: input handlers for the items + the toolbar
// buttons. Mirrors the wireTableNode pattern. Stops propagation on click
// and mousedown so editing doesn't drag-select the node.
function wireBrainstormNode(nodeEl, node) {
  const def = BLOCK_TYPES[node.type];
  if (!def || !def.isBrainstorm) return;

  // Initialize brainstorm data if missing
  if (!node.brainstorm || !Array.isArray(node.brainstorm.items)) {
    node.brainstorm = JSON.parse(JSON.stringify(def.defaultBrainstorm));
  }

  // Stage 37: auto-grow helper. Resets the textarea height to 'auto'
  // first so subsequent measurement of scrollHeight is accurate (otherwise
  // the height would only ever grow, never shrink). Sets the inline style
  // height to scrollHeight so every line of content is visible without a
  // scrollbar or expand handle.
  const _autoGrow = (ta) => {
    if (!ta) return;
    ta.style.height = 'auto';
    // 4px fudge accounts for the 1px borders + sub-pixel layout that can
    // otherwise cause an unnecessary 1-line scrollbar at edge cases.
    ta.style.height = (ta.scrollHeight + 4) + 'px';
  };

  // Per-item textarea: edit
  nodeEl.querySelectorAll('textarea[data-brainstorm-cell]').forEach(ta => {
    // Initial sizing — runs synchronously for the common visible-on-mount
    // case, plus once on the next animation frame to catch any path
    // where the host container is hidden when wiring runs (modals, focus
    // overlay, etc.). scrollHeight returns 0 without layout, so a single
    // synchronous call would size to 4px in those cases.
    _autoGrow(ta);
    requestAnimationFrame(() => _autoGrow(ta));
    ta.addEventListener('mousedown', e => e.stopPropagation());
    ta.addEventListener('click',     e => e.stopPropagation());
    ta.addEventListener('input', (e) => {
      e.stopPropagation();
      const [, idxStr] = ta.dataset.brainstormCell.split('|');
      const idx = parseInt(idxStr);
      if (Number.isNaN(idx)) return;
      if (!node.brainstorm || !Array.isArray(node.brainstorm.items)) return;
      node.brainstorm.items[idx] = ta.value;
      _autoGrow(ta);
      updateBrainstormSummary(node);
      markDirty();
    });
    // Pressing Enter (without Shift) splits the current row into two,
    // making rapid bullet entry pleasant.
    ta.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        e.stopPropagation();
        const [, idxStr] = ta.dataset.brainstormCell.split('|');
        const idx = parseInt(idxStr);
        if (Number.isNaN(idx)) return;
        // Split at the caret: text before stays, text after becomes a new row.
        const fullText = ta.value;
        const caret = ta.selectionStart;
        const before = fullText.slice(0, caret);
        const after  = fullText.slice(caret);
        node.brainstorm.items[idx] = before;
        node.brainstorm.items.splice(idx + 1, 0, after);
        refreshNodeFace(node);
        // Focus the newly created row
        const newTa = node.el.querySelector(`textarea[data-brainstorm-cell="${node.id}|${idx + 1}"]`);
        if (newTa) {
          newTa.focus();
          newTa.setSelectionRange(0, 0);
        }
        updateBrainstormSummary(node);
        markDirty();
      }
    });
  });

  // Per-item connected-node creation
  nodeEl.querySelectorAll('button[data-brainstorm-create-node]').forEach(btn => {
    btn.addEventListener('mousedown', e => e.stopPropagation());
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const [, idxStr] = btn.dataset.brainstormCreateNode.split('|');
      const idx = parseInt(idxStr);
      if (Number.isNaN(idx)) return;
      createConnectedNodeFromBrainstormLine(node, idx);
    });
  });

  // Per-item delete
  nodeEl.querySelectorAll('button[data-brainstorm-rowdel]').forEach(btn => {
    btn.addEventListener('mousedown', e => e.stopPropagation());
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const [, idxStr] = btn.dataset.brainstormRowdel.split('|');
      const idx = parseInt(idxStr);
      if (Number.isNaN(idx)) return;
      if (!node.brainstorm || !Array.isArray(node.brainstorm.items)) return;
      if (node.brainstorm.items.length <= 1) {
        // Always keep at least one row
        node.brainstorm.items[0] = '';
      } else {
        node.brainstorm.items.splice(idx, 1);
      }
      refreshNodeFace(node);
      updateBrainstormSummary(node);
      markDirty();
    });
  });

  // Add-item button
  nodeEl.querySelectorAll('button[data-brainstorm-add]').forEach(btn => {
    btn.addEventListener('mousedown', e => e.stopPropagation());
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!node.brainstorm || !Array.isArray(node.brainstorm.items)) {
        node.brainstorm = { items: [] };
      }
      node.brainstorm.items.push('');
      refreshNodeFace(node);
      // Focus the freshly appended row
      const newIdx = node.brainstorm.items.length - 1;
      const newTa = node.el.querySelector(`textarea[data-brainstorm-cell="${node.id}|${newIdx}"]`);
      if (newTa) newTa.focus();
      updateBrainstormSummary(node);
      markDirty();
    });
  });
}

// Recompute the summary line shown on the node face from the items array.
// We use the first non-empty item, with a "(+N more)" suffix if there are
// additional items. Empty brainstorms get a generic placeholder.
function updateBrainstormSummary(node) {
  if (!node || !node.brainstorm || !Array.isArray(node.brainstorm.items)) {
    node.summary = '';
    return;
  }
  const items = node.brainstorm.items.map(s => (s || '').trim()).filter(Boolean);
  if (!items.length) {
    node.summary = '';
    return;
  }
  const first = items[0].length > 90 ? items[0].slice(0, 87) + '…' : items[0];
  node.summary = items.length === 1 ? first : `${first}  (+${items.length - 1} more)`;
}

function brainstormLineTitle(text) {
  const words = String(text || '').trim().replace(/\s+/g, ' ').split(' ').filter(Boolean);
  return (words.slice(0, 3).join(' ') || 'New Brainstorm Node').slice(0, 80);
}


function closeBrainstormNodeTypeModal() {
  const existing = document.getElementById('brainstorm-node-type-modal');
  if (existing) existing.remove();
}

function chooseBrainstormNodeType(lineText) {
  closeBrainstormNodeTypeModal();
  return new Promise(resolve => {
    const choices = Object.entries(BLOCK_TYPES || {})
      .filter(([key, def]) => def && !def.isImage)
      .map(([key, def]) => ({ key, def }));
    const modal = document.createElement('div');
    modal.className = 'brainstorm-node-type-modal';
    modal.id = 'brainstorm-node-type-modal';
    modal.innerHTML = `
      <div class="brainstorm-node-type-card" role="dialog" aria-modal="true" aria-label="Create connected node">
        <div class="brainstorm-node-type-head">
          <div>
            <div class="brainstorm-node-type-title">Create Connected Node</div>
            <div class="brainstorm-node-type-sub">Choose the type for the node created from this brainstorm line.</div>
          </div>
          <button type="button" class="brainstorm-node-type-close" data-brainstorm-type-close>×</button>
        </div>
        <div class="brainstorm-node-type-line">${escHtml(String(lineText || '').trim() || '(blank brainstorm line)')}</div>
        <div class="brainstorm-node-type-grid">
          ${choices.map(({key, def}) => `
            <button type="button" class="brainstorm-node-type-choice" data-brainstorm-type-choice="${escAttr(key)}">
              <span class="brainstorm-node-type-icon">${escHtml(def.icon || '')}</span>
              <span class="brainstorm-node-type-label">${escHtml(def.label || key)}</span>
            </button>`).join('')}
        </div>
      </div>`;
    document.body.appendChild(modal);
    const finish = (value) => { closeBrainstormNodeTypeModal(); resolve(value); };
    modal.querySelector('[data-brainstorm-type-close]')?.addEventListener('click', () => finish(null));
    modal.addEventListener('mousedown', e => { if (e.target === modal) finish(null); });
    modal.querySelectorAll('[data-brainstorm-type-choice]').forEach(btn => {
      btn.addEventListener('click', () => finish(btn.dataset.brainstormTypeChoice || null));
    });
    window.addEventListener('keydown', function escClose(e) {
      if (e.key === 'Escape' && document.getElementById('brainstorm-node-type-modal')) {
        window.removeEventListener('keydown', escClose);
        finish(null);
      }
    });
    setTimeout(() => modal.querySelector('[data-brainstorm-type-choice]')?.focus(), 0);
  });
}

async function createConnectedNodeFromBrainstormLine(brainstormNode, idx) {
  if (!brainstormNode || !brainstormNode.brainstorm || !Array.isArray(brainstormNode.brainstorm.items)) return;
  const lineText = brainstormNode.brainstorm.items[idx] || '';
  const type = await chooseBrainstormNodeType(lineText);
  if (!type) return;
  const parentSize = brainstormNode.el ? nodeSize(brainstormNode) : { w: 300, h: 180 };
  const x = Number(brainstormNode.x || 0) + Math.max(parentSize.w + 80, 420);
  const y = Number(brainstormNode.y || 0) + (idx * 42);
  const newNode = createNode({
    x,
    y,
    type,
    title: brainstormLineTitle(lineText),
    summary: String(lineText || '').trim()
  });
  if (isMobileInterfaceActive()) {
    const batchId = brainstormNode.mobile_pending_placement
      ? (brainstormNode.mobile_placement_batch_id || makeMobilePlacementBatchId(brainstormNode))
      : makeMobilePlacementBatchId(newNode);
    const label = brainstormNode.mobile_pending_placement
      ? (brainstormNode.mobile_placement_label || brainstormNode.title || 'Mobile Brainstorm')
      : (newNode.title || 'Mobile-created node');
    markNodeForMobilePlacement(newNode, { batchId, label, kind: brainstormNode.mobile_pending_placement ? 'brainstorm-child' : 'node' });
    if (brainstormNode.mobile_pending_placement) {
      markNodeForMobilePlacement(brainstormNode, { batchId, label, kind: 'brainstorm' });
    }
  }
  const group = ensureCanvasGroupForBrainstormNode(brainstormNode, brainstormNode.title || 'Brainstorm');
  addNodeToCanvasGroup(group, newNode);
  createEdge(
    { nodeId: brainstormNode.id, anchor: 'mr' },
    { nodeId: newNode.id, anchor: 'ml' },
    'forward',
    'brainstorm'
  );
  if (document.body.classList.contains('mobile-mode') && typeof mobileState !== 'undefined') {
    const ids = mobileState.nodeOrder || [];
    if (!ids.includes(newNode.id)) ids.push(newNode.id);
    mobileState.nodeOrder = ids;
    mobileState.nodeIndex = ids.indexOf(newNode.id);
    mobileState.screen = 'node';
    if (typeof renderMobileScreen === 'function') renderMobileScreen();
  } else {
    openSidePanel(newNode);
  }
  setTimeout(() => redrawEdges(), 50);
  markDirty();
}

// ── ROLL-TABLE NODE: canvas-card body renderer ─────────────
// Always-on header row (row 0), always-on cell inputs for body rows.
// The whole NODE collapses (not the table region within the body) — see
// renderNodeFace handling of node.collapsed.
function renderTableNodeBodyHtml(data) {
  const t = data.table || { headers: [], rows: [] };
  const headers = t.headers || [];
  const rows    = t.rows    || [];
  // Detect roll-table shape so we can show the 🎲 Roll button. Detection
  // is auto, no toggle — driven by content of column 0.
  const detected = detectRollTable(t);
  const headerCells = headers.map((h, ci) =>
    `<th><input class="node-table-input header" data-table-cell="${data.id}|h|${ci}" type="text" value="${escAttr(h || '')}" title="${escAttr(h || '')}" placeholder="(header)"></th>`
  ).join('');
  const rowsHtml = rows.map((row, ri) => {
    const cells = headers.map((_, ci) => {
      const v = (row && row[ci] != null) ? row[ci] : '';
      // Skip dice button on the first column when this is a roll table —
      // the first column is roll-range data, not dice formulas to roll.
      const isRollRange = detected.isRoll && ci === 0;
      const formula = isRollRange ? null : detectCellDiceFormula(v);
      const diceBtn = formula
        ? `<button class="node-table-cell-dice" data-table-cell-dice="${data.id}|${ri}|${ci}" data-formula="${escAttr(formula)}" title="Roll ${escAttr(formula)} (Shift = adv, Alt = dis)" type="button">🎲</button>`
        : '';
      return `<td class="node-table-cell ${formula ? 'has-dice' : ''}">
        <input class="node-table-input" data-table-cell="${data.id}|r|${ri}|${ci}" type="text" value="${escAttr(v)}" title="${escAttr(v)}" placeholder="">
        ${diceBtn}
      </td>`;
    }).join('');
    const rangeAttr = (detected.isRoll && detected.ranges[ri])
      ? ` data-roll-range="${detected.ranges[ri].lo}-${detected.ranges[ri].hi}"`
      : '';
    return `<tr data-table-row="${data.id}|${ri}"${rangeAttr}>
      <td class="node-table-rownum">
        <button class="node-table-rowdel" data-table-rowdel="${data.id}|${ri}" title="Delete row" type="button">✕</button>
      </td>
      ${cells}
    </tr>`;
  }).join('');
  const colDelHtml = headers.map((_, ci) =>
    `<th class="node-table-coldel-cell">
      <button class="node-table-coldel" data-table-coldel="${data.id}|${ci}" title="Delete column" type="button">✕</button>
    </th>`
  ).join('');
  // Toolbar: + row, + col, and (when this is a detected roll table) a
  // 🎲 Roll button that picks the row matching the rolled value.
  const rollBtn = detected.isRoll
    ? `<button class="node-table-rollbtn" data-table-roll="${data.id}" data-die="${detected.die}" title="Roll d${detected.die} and pick the matching row (Shift=adv, Alt=dis)" type="button">🎲 Roll d${detected.die}</button>`
    : '';
  return `
    <div class="node-table-wrap" data-node-id="${data.id}">
      <div class="node-table-scroll" data-table-scroll="${data.id}">
        <table class="node-table">
          <thead>
            <tr><th class="node-table-rownum"></th>${colDelHtml}</tr>
            <tr><th class="node-table-rownum"></th>${headerCells}</tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
      <div class="node-table-toolbar">
        ${rollBtn}
        <button class="node-table-addrow" data-table-addrow="${data.id}" title="Add row" type="button">+ row</button>
        <button class="node-table-addcol" data-table-addcol="${data.id}" title="Add column" type="button">+ col</button>
        <span class="node-table-pastehint">tip: select a Google Docs table and Ctrl/Cmd+V on this node to replace contents</span>
      </div>
    </div>`;
}

function removeNode(node) {
  // Capture a trash snapshot BEFORE we drop edges, so the saved entry
  // contains every edge that touched this node. Restoring will replay
  // both the node and its edges.
  const trashEntry = makeTrashEntryForNode(node);

  // Drop any edges that touch this node
  const doomed = state.edges.filter(e => e.from.nodeId === node.id || e.to.nodeId === node.id);
  doomed.forEach(removeEdge);
  // Remove from selection if present
  state.selectedNodes.delete(node.id);
  updateFocusBtnState();

  // Campaign-scope nodes: per the delete-policy, deletion DEMOTES rather
  // than destroys. Behavior depends on whether this is the home session:
  //   • Home session (node lives on canvas as scope=campaign):
  //       Just flip its scope back to 'session'. Stays on canvas.
  //   • Non-home session (node would be in the frame, not canvas):
  //       removeNode is reached via the frame card path. Pull from
  //       campaignBlocks and push into the home session's blocks.
  if (node.scope === 'campaign') {
    const cid = sessionState.currentSessionId;
    if (node.home_session_id === cid) {
      // Demote in place: stays on canvas, just no longer campaign-scoped
      node.scope = 'session';
      delete node.home_session_id;
      delete node.promoted_at;
      if (node.el) node.el.dataset.scope = 'session';
      // Also remove from campaignBlocks since it's no longer campaign-scoped
      sessionState.campaignBlocks.nodes = (sessionState.campaignBlocks.nodes || [])
        .filter(n => n.id !== node.id);
      markDirty();
      markCampaignDirty();
      renderCampaignFrame();
      updateEmptyHint();
      return;
    }
    // Else: this can't happen via removeNode normally because non-home
    // campaign nodes don't appear on the canvas as draggable elements.
    // Defensive fallthrough: just remove from campaignBlocks.
    sessionState.campaignBlocks.nodes = (sessionState.campaignBlocks.nodes || [])
      .filter(n => n.id !== node.id);
    if (node.el && node.el.parentNode) node.el.parentNode.removeChild(node.el);
    state.nodes.delete(node.id);
    pushToTrash(trashEntry);
    markCampaignDirty();
    renderCampaignFrame();
    updateEmptyHint();
    return;
  }

  // Session-scope: standard delete.
  if (node.el && node.el.parentNode) node.el.parentNode.removeChild(node.el);
  state.nodes.delete(node.id);
  pushToTrash(trashEntry);
  updateEmptyHint();
  markDirty();
}

// Delete a frame node (clicked on a frame card while having Del / Backspace?
// or via its own UI hook). Per the delete policy, this DEMOTES — pushes the
// node back into its home session's blocks and removes from campaignBlocks.
function demoteFrameNode(nodeId) {
  const cn = (sessionState.campaignBlocks.nodes || []).find(n => n.id === nodeId);
  if (!cn) return;
  const homeId = cn.home_session_id;
  // Remove from campaignBlocks
  sessionState.campaignBlocks.nodes = sessionState.campaignBlocks.nodes
    .filter(n => n.id !== nodeId);
  // Push back into home session's blocks (PATCH that row)
  if (homeId) {
    const homeRow = sessionState.sessions.find(s => String(s.id) === String(homeId));
    if (homeRow) {
      const blocks = homeRow.blocks && homeRow.blocks.nodes ? homeRow.blocks : { nodes: [], edges: [] };
      blocks.nodes = blocks.nodes || [];
      blocks.nodes.push({
        id: cn.id, type: cn.type, x: cn.x, y: cn.y,
        title: cn.title, summary: cn.summary || '',
        fields: cn.fields || {},
      });
      homeRow.blocks = blocks;
      sbFetch('sessions?id=eq.' + homeId, {
        method: 'PATCH',
        prefer: 'return=minimal',
        body: JSON.stringify({ blocks }),
      }).catch(e => console.warn('Demote: home-session PATCH failed:', e.message));
    }
  }
  markCampaignDirty();
  renderCampaignFrame();
}

// ── UNDO / TRASH ──────────────────────────────────────────
// When a node is deleted (Del/Backspace), we snapshot it into state.trash
// instead of just dropping it. The user can hit Cmd/Ctrl+Z or click the
// "↺ Undo Delete" button to restore the most recent one. Bounded by
// UNDO_TRASH_MAX so the trash doesn't grow unbounded across long
// sessions.
const UNDO_TRASH_MAX = 20;

function makeTrashEntryForNode(node) {
  // Deep-clone the node's content so later mutations on the (now detached)
  // node object can't corrupt the trash snapshot.
  const clone = JSON.parse(JSON.stringify({
    id: node.id,
    x: node.x,
    y: node.y,
    type: node.type,
    title: node.title,
    summary: node.summary || '',
    fields: node.fields || {},
    scope: node.scope || 'session',
    home_session_id: node.home_session_id || null,
    table: node.table || null,
    brainstorm: node.brainstorm || null,
    collapsed: !!node.collapsed,
    icon: node.icon,
  }));
  // Capture every edge that touches this node, including its label.
  const edges = state.edges
    .filter(e => e.from.nodeId === node.id || e.to.nodeId === node.id)
    .map(e => ({
      from: e.from.nodeId,
      to:   e.to.nodeId,
      dir:  e.dir,
      label: e.label || '',
    }));
  return { node: clone, edges, when: Date.now() };
}

function pushToTrash(entry) {
  if (!entry) return;
  state.trash.push(entry);
  if (state.trash.length > UNDO_TRASH_MAX) {
    state.trash.shift();   // drop oldest
  }
  updateUndoBtnState();
}

function restoreLastDeleted() {
  const entry = state.trash.pop();
  if (!entry) {
    if (typeof showToast === 'function') showToast('Nothing to undo.');
    updateUndoBtnState();
    return;
  }
  const nd = entry.node;
  // Avoid id collisions if the user has since re-used the id.
  // If a node with that id already exists, mint a new id; edges
  // referencing the old id get rewritten too.
  let restoreId = nd.id;
  if (state.nodes.has(restoreId)) {
    const newId = 'n' + (nodeIdSeq++);
    entry.edges.forEach(e => {
      if (e.from === restoreId) e.from = newId;
      if (e.to   === restoreId) e.to   = newId;
    });
    restoreId = newId;
    nd.id = newId;
  }
  // Re-instantiate via the same path deserialize uses, so all wireup
  // happens consistently. We synthesize a "row" object matching what
  // buildAndAttach expects, then call its core logic inline.
  const def = BLOCK_TYPES[nd.type] || BLOCK_TYPES.scene;
  const node = {
    id: nd.id,
    x: nd.x,
    y: nd.y,
    type: nd.type,
    title: nd.title || def.defaultTitle,
    icon: def.icon,
    summary: nd.summary || '',
    fields: nd.fields || {},
    scope: nd.scope || 'session',
    home_session_id: nd.home_session_id || null,
    collapsed: !!nd.collapsed,
  };
  if (def.isTable && nd.table) {
    node.table = {
      headers: Array.isArray(nd.table.headers) ? [...nd.table.headers] : [],
      rows: Array.isArray(nd.table.rows) ? nd.table.rows.map(r => Array.isArray(r) ? [...r] : []) : [],
    };
  }
  if (def.isBrainstorm && nd.brainstorm) {
    node.brainstorm = {
      items: Array.isArray(nd.brainstorm.items) ? nd.brainstorm.items.map(s => String(s || '')) : [],
    };
  }
  const el = document.createElement('div');
  el.className = 'node';
  el.dataset.nodeId = node.id;
  el.dataset.type   = node.type;
  el.dataset.size   = def.size;
  el.dataset.scope  = node.scope;
  el.style.left = node.x + 'px';
  el.style.top  = node.y + 'px';
  el.innerHTML = (typeof rqSafeRenderNodeFace === 'function' ? rqSafeRenderNodeFace(node) : renderNodeFace(node));
  if (node.collapsed) el.classList.add('collapsed');
  content.appendChild(el);
  node.el = el;
  state.nodes.set(node.id, node);
  attachNodeDrag(el, node);
  attachAnchorClicks(el, node);
  wireNodeBodyClickToOpenPanel(el, node);
  wireMonsterRollClicks(el, node);
  wireTrapRollClicks(el, node);
  wireSceneHazardClicks(el, node);
  wireNpcPeekClicks(el, node);
  wireTableNode(el, node);
  wireBrainstormNode(el, node);
  wireNodeCollapseToggle(el, node);
  wireMagnifyBtn(el, node);

  // Re-create edges where both endpoints exist now. Cross-scope endpoints
  // (frame nodes) are kept too — createEdge handles the resolveAnchor path.
  let edgesRestored = 0;
  let edgesDropped  = 0;
  (entry.edges || []).forEach(e => {
    // Confirm both endpoints exist somewhere reachable (canvas or frame)
    const fromOk = state.nodes.has(e.from)
      || (sessionState.campaignBlocks.nodes || []).some(n => n.id === e.from)
      || (sessionState.arcBlocks.nodes      || []).some(n => n.id === e.from);
    const toOk = state.nodes.has(e.to)
      || (sessionState.campaignBlocks.nodes || []).some(n => n.id === e.to)
      || (sessionState.arcBlocks.nodes      || []).some(n => n.id === e.to);
    if (!fromOk || !toOk) { edgesDropped++; return; }
    createEdge(
      { nodeId: e.from },
      { nodeId: e.to },
      e.dir || 'forward',
      e.label || ''
    );
    edgesRestored++;
  });

  // Restore campaign-scope reflection if needed
  if (node.scope === 'campaign') {
    const cid = sessionState.currentSessionId;
    if (node.home_session_id === cid) {
      sessionState.campaignBlocks.nodes = sessionState.campaignBlocks.nodes || [];
      // Avoid double-add — only push if not already present
      if (!sessionState.campaignBlocks.nodes.some(n => n.id === node.id)) {
        sessionState.campaignBlocks.nodes.push({
          id: node.id, type: node.type, x: node.x, y: node.y,
          title: node.title, summary: node.summary, fields: node.fields,
          home_session_id: node.home_session_id,
          promoted_at: new Date().toISOString(),
        });
      }
      markCampaignDirty();
      renderCampaignFrame();
    }
  }

  markDirty();
  updateEmptyHint();
  updateUndoBtnState();

  // Brief feedback so the user sees the restore happened
  if (typeof showToast === 'function') {
    let msg = '↺ Restored "' + (node.title || 'node') + '"';
    if (edgesRestored)  msg += ' (' + edgesRestored + ' edge' + (edgesRestored === 1 ? '' : 's') + ')';
    if (edgesDropped)   msg += ' (' + edgesDropped + ' edge' + (edgesDropped === 1 ? '' : 's') + ' lost)';
    showToast(msg);
  }
}

function updateUndoBtnState() {
  const btn = document.getElementById('btnUndo');
  if (!btn) return;
  btn.disabled = state.trash.length === 0;
  btn.title = state.trash.length === 0
    ? 'Nothing to undo'
    : 'Restore last deleted node (Cmd/Ctrl+Z) — ' + state.trash.length + ' in trash';
}

// ── Overflow menu toggle ──────────────────────────────────
function toggleOverflowMenu(e) {
  if (e) e.stopPropagation();
  const m = document.getElementById('overflow-menu');
  if (!m) return;
  m.classList.toggle('open');
}
function hideOverflowMenu() {
  const m = document.getElementById('overflow-menu');
  if (m) m.classList.remove('open');
}
// Close overflow when clicking outside it
document.addEventListener('click', (e) => {
  const m = document.getElementById('overflow-menu');
  const host = document.getElementById('topbar-overflow');
  if (!m || !host) return;
  if (!m.classList.contains('open')) return;
  if (!host.contains(e.target)) hideOverflowMenu();
});

function escHtml(s) {
  return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
                      .replace(/"/g,'&quot;').replace(/'/g,'&#39;');
}

// ── NODE DRAG ────────────────────────────────────────────
// Drag is initiated from the header. Body is reserved for future content
// interactions; in Stage 3 we may make the whole node draggable.
function attachNodeDrag(el, data) {
  const header = el.querySelector('.node-header');
  let startMouse = null;
  // For group drag: snapshot starting positions of every node we're moving
  let dragSnapshot = null;     // Array of { node, sx, sy }
  let didDrag = false;

  function onDown(e) {
    if (e.button !== 0) return;
    if (state.isSpaceDown) return;       // space-drag means pan
    // Shift+click on a header = toggle this node's selection, no drag
    if (e.shiftKey) {
      e.stopPropagation();
      e.preventDefault();
      toggleNodeSelection(data);
      return;
    }
    e.stopPropagation();
    didDrag = false;

    // Build the set of nodes to drag together. If this node is part of the
    // current selection, drag the whole selection. Otherwise drag this one.
    let group;
    if (state.selectedNodes.has(data.id)) {
      group = [...state.selectedNodes].map(id => state.nodes.get(id)).filter(Boolean);
    } else {
      group = [data];
    }
    dragSnapshot = group.map(n => ({ node: n, sx: n.x, sy: n.y }));

    startMouse = { x: e.clientX, y: e.clientY };
    el.classList.add('dragging');
    state.draggingNode = data;
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup',  onUp);
    e.preventDefault();
  }
  function onMove(e) {
    const dx = (e.clientX - startMouse.x) / VIEW.zoom;
    const dy = (e.clientY - startMouse.y) / VIEW.zoom;
    if (Math.abs(dx) + Math.abs(dy) > 1) didDrag = true;
    dragSnapshot.forEach(({ node, sx, sy }) => {
      node.x = Math.round(sx + dx);
      node.y = Math.round(sy + dy);
      node.el.style.left = node.x + 'px';
      node.el.style.top  = node.y + 'px';
    });
    redrawEdges();
  }
  function onUp() {
    el.classList.remove('dragging');
    state.draggingNode = null;
    window.removeEventListener('mousemove', onMove);
    window.removeEventListener('mouseup',  onUp);
    // Click-without-drag on a node header is treated as a selection.
    // Plain click = select only this; the selection is single-node.
    if (!didDrag) {
      selectNode(data, false);
    } else {
      markDirty();
    }
    dragSnapshot = null;
  }
  header.addEventListener('mousedown', onDown);
}

// ── ANCHOR GEOMETRY ──────────────────────────────────────
// Map an anchor key → fractional (x,y) within the node's bounding box.
const ANCHOR_FRAC = {
  tl: [0,   0  ],  tc: [0.5, 0  ],  tr: [1,   0  ],
  ml: [0,   0.5],                   mr: [1,   0.5],
  bl: [0,   1  ],  bc: [0.5, 1  ],  br: [1,   1  ],
};
// Outward normal of each anchor (used for snap-on-connect placement)
const ANCHOR_NORMAL = {
  tl: [-0.7,-0.7], tc: [ 0,-1  ],  tr: [ 0.7,-0.7],
  ml: [-1,  0  ],                  mr: [ 1,  0  ],
  bl: [-0.7, 0.7], bc: [ 0, 1  ],  br: [ 0.7, 0.7],
};

function nodeSize(node) {
  // getBoundingClientRect is in screen pixels; we want canvas-space size.
  const r = node.el.getBoundingClientRect();
  return { w: r.width / VIEW.zoom, h: r.height / VIEW.zoom };
}
function getAnchorCanvasPos(node, anchorKey) {
  const { w, h } = nodeSize(node);
  const [fx, fy] = ANCHOR_FRAC[anchorKey];
  return { x: node.x + w * fx, y: node.y + h * fy };
}
function getImagePinCanvasPos(imageNode, pin) {
  const stage = imageNode && imageNode.el ? imageNode.el.querySelector(`[data-image-stage="${CSS.escape(imageNode.id)}"]`) : null;
  const cr = content.getBoundingClientRect();
  if (stage) {
    const sr = stage.getBoundingClientRect();
    // Image Pins v0.8: when preview is disabled/re-enabled, the stage may be
    // temporarily hidden or have a zero-size rect during the same render tick.
    // Do not collapse every pin to the node fallback; use the stored percent
    // position only when the measured stage is trustworthy.
    if (sr.width > 2 && sr.height > 2) {
      return {
        x: (sr.left - cr.left) / VIEW.zoom + (sr.width / VIEW.zoom) * ((Number(pin.x) || 0) / 100),
        y: (sr.top - cr.top) / VIEW.zoom + (sr.height / VIEW.zoom) * ((Number(pin.y) || 0) / 100)
      };
    }
  }
  // Fallback: approximate against the image node's body rectangle rather than
  // one common anchor point, so connector lines stay distributed even during
  // the disabled-preview transition.
  if (imageNode && imageNode.el) {
    const body = imageNode.el.querySelector('.node-body') || imageNode.el;
    const br = body.getBoundingClientRect();
    if (br.width > 2 && br.height > 2) {
      return {
        x: (br.left - cr.left) / VIEW.zoom + (br.width / VIEW.zoom) * ((Number(pin.x) || 0) / 100),
        y: (br.top - cr.top) / VIEW.zoom + (br.height / VIEW.zoom) * ((Number(pin.y) || 0) / 100)
      };
    }
  }
  return getAnchorCanvasPos(imageNode, 'tc');
}
function getImageStageCanvasRect(imageNode) {
  const stage = imageNode && imageNode.el ? imageNode.el.querySelector(`[data-image-stage="${CSS.escape(imageNode.id)}"]`) : null;
  if (!stage) return null;
  const sr = stage.getBoundingClientRect();
  const cr = content.getBoundingClientRect();
  return {
    x: (sr.left - cr.left) / VIEW.zoom,
    y: (sr.top - cr.top) / VIEW.zoom,
    w: sr.width / VIEW.zoom,
    h: sr.height / VIEW.zoom,
  };
}
function rectsIntersect(a, b) {
  if (!a || !b) return false;
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}
function updateEdgeImageOverlap(edge) {
  if (!edge || !edge.pathEl) return;
  let box = null;
  try {
    const bb = edge.pathEl.getBBox();
    box = { x: bb.x, y: bb.y, w: bb.width, h: bb.height };
  } catch (err) { return; }
  let overlaps = false;
  state.nodes.forEach(n => {
    if (overlaps || n.type !== 'image') return;
    const r = getImageStageCanvasRect(n);
    if (rectsIntersect(box, r)) overlaps = true;
  });
  edge.pathEl.classList.toggle('image-overlap', overlaps);
}
function imagePinEndpointLinkedToNode(endpointId, nodeId) {
  const ref = parseImagePinEndpointId(endpointId);
  if (!ref) return false;
  const img = state.nodes.get(ref.imageNodeId);
  const pin = img && img.image && Array.isArray(img.image.pins) ? img.image.pins.find(p => p.id === ref.pinId) : null;
  return !!pin && pin.nodeId === nodeId;
}
function edgeTouchesHoverEndpoint(edge, endpointId) {
  if (!edge || !endpointId) return false;
  if (edge.from.nodeId === endpointId || edge.to.nodeId === endpointId) return true;
  // Hovering a regular node should also brighten any image-pin edge whose pin
  // is linked to that node.
  if (!parseImagePinEndpointId(endpointId)) {
    return imagePinEndpointLinkedToNode(edge.from.nodeId, endpointId) || imagePinEndpointLinkedToNode(edge.to.nodeId, endpointId);
  }
  return false;
}
function setEdgeHoverForEndpoint(endpointId, active) {
  state.edges.forEach(edge => {
    if (edgeTouchesHoverEndpoint(edge, endpointId)) edge.groupEl.classList.toggle('edge-hover-active', !!active);
  });
}
function wireEdgeHoverForEndpoint(el, endpointId) {
  if (!el || !endpointId || el.dataset.edgeHoverWired === endpointId) return;
  el.dataset.edgeHoverWired = endpointId;
  el.addEventListener('mouseenter', () => setEdgeHoverForEndpoint(endpointId, true));
  el.addEventListener('mouseleave', () => setEdgeHoverForEndpoint(endpointId, false));
}
function refreshPinnedNodeStacking() {
  // Nodes linked to an image pin should always float above the map surface,
  // even if the image node itself remains selected. This is a visual stacking
  // concern only; the node still behaves like an ordinary canvas node.
  state.nodes.forEach(n => {
    if (!n || !n.el || n.type === 'image') return;
    let pinned = false;
    state.nodes.forEach(img => {
      if (pinned || !img || img.type !== 'image' || !img.image || !Array.isArray(img.image.pins)) return;
      for (const pin of img.image.pins) {
        if (pin.nodeId === n.id) { pinned = true; break; }
        const endpointId = makeImagePinEndpointId(img.id, pin.id);
        if ((state.edges || []).some(e =>
          ((e.from && e.from.nodeId === endpointId && e.to && e.to.nodeId === n.id) ||
           (e.to && e.to.nodeId === endpointId && e.from && e.from.nodeId === n.id)))) {
          pinned = true; break;
        }
      }
    });
    n.el.classList.toggle('pinned-on-image', !!pinned);
    if (pinned) {
      n.el.setAttribute('data-pinned-on-image', 'true');
      n.el.style.zIndex = n.el.classList.contains('selected') ? '110' : '90';
    } else {
      n.el.removeAttribute('data-pinned-on-image');
      if (n.el.style.zIndex === '90' || n.el.style.zIndex === '110') n.el.style.zIndex = '';
    }
  });
}
function getCanvasEndpointPos(res, fallbackAnchor = 'ml') {
  if (!res) return null;
  if (res.where === 'canvas-pin') return getImagePinCanvasPos(res.imageNode, res.pin);
  if (res.where === 'canvas') return getAnchorCanvasPos(res.node, fallbackAnchor || 'ml');
  return null;
}

// ── EDGE RENDERING ───────────────────────────────────────
const svg = document.getElementById('canvas-svg');

// All eight anchor keys, in the order we prefer them: edge midpoints first
// (cleaner-looking lines), then corners as fallbacks.
const ALL_ANCHORS = ['mr','ml','tc','bc','tr','tl','br','bl'];

function nodeCenter(node) {
  const { w, h } = nodeSize(node);
  return { x: node.x + w/2, y: node.y + h/2 };
}

// Pick the anchor pair that produces the shortest connector while preferring
// edge-midpoint anchors over corners. Called every redraw — cheap (8×8=64 distance checks).
function pickBestAnchorPair(nodeA, nodeB) {
  let best = null;
  let bestScore = Infinity;
  for (const ka of ALL_ANCHORS) {
    const pa = getAnchorCanvasPos(nodeA, ka);
    for (const kb of ALL_ANCHORS) {
      const pb = getAnchorCanvasPos(nodeB, kb);
      const dx = pb.x - pa.x;
      const dy = pb.y - pa.y;
      // Distance is the base score…
      let score = Math.hypot(dx, dy);
      // …with a penalty for anchors whose outward normal points the wrong way.
      // Normal should point roughly toward the OTHER node, otherwise the line
      // goes backwards through this node first.
      const [nax, nay] = ANCHOR_NORMAL[ka];
      const [nbx, nby] = ANCHOR_NORMAL[kb];
      // Vector from A to B
      const len = score || 1;
      const ux = dx / len, uy = dy / len;
      const aDot = nax * ux + nay * uy;          // want positive (A's normal aligns with A→B)
      const bDot = nbx * (-ux) + nby * (-uy);    // want positive (B's normal aligns with B→A)
      if (aDot < 0) score += 200;                // wrong side — heavy penalty
      if (bDot < 0) score += 200;
      // Slight nudge toward edge midpoints over corners for tidier lines
      if (ka === 'mr' || ka === 'ml' || ka === 'tc' || ka === 'bc') score -= 5;
      if (kb === 'mr' || kb === 'ml' || kb === 'tc' || kb === 'bc') score -= 5;
      if (score < bestScore) { bestScore = score; best = { fromAnchor: ka, toAnchor: kb }; }
    }
  }
  return best;
}

// Cubic Bézier connector that exits each endpoint along the anchor's outward
// normal. Control-point distance scales with line length so short connections
// don't form weird loops and long ones don't go wildly arc-y.
function pathDFor(p1, p2, n1 = null, n2 = null) {
  if (!n1 || !n2) {
    // Fallback (used by the pending dashed line during a connection drag —
    // we don't yet know the second anchor). A gentle bias is fine.
    return `M ${p1.x} ${p1.y} L ${p2.x} ${p2.y}`;
  }
  const dx = p2.x - p1.x, dy = p2.y - p1.y;
  const dist = Math.hypot(dx, dy) || 1;
  // Curve handle length: a fraction of the line distance, capped.
  const k = Math.min(Math.max(dist * 0.35, 40), 220);
  const c1x = p1.x + n1[0] * k;
  const c1y = p1.y + n1[1] * k;
  const c2x = p2.x + n2[0] * k;
  const c2y = p2.y + n2[1] * k;
  return `M ${p1.x} ${p1.y} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${p2.x} ${p2.y}`;
}
function applyEdgeMarkers(edge) {
  const dir = edge.dir;
  const startHasArrow = dir === 'backward' || dir === 'both';
  const endHasArrow   = dir === 'forward'  || dir === 'both';
  // Every connector end should read as intentional: arrows where directed,
  // dots where that end has no arrowhead.
  edge.pathEl.setAttribute('marker-start', startHasArrow ? 'url(#arrow)' : 'url(#edge-dot)');
  edge.pathEl.setAttribute('marker-end',   endHasArrow   ? 'url(#arrow)' : 'url(#edge-dot)');
  // Update the pill's glyph so it reads the current direction at a glance
  if (edge.pillEl) edge.pillEl.textContent = DIR_GLYPH[dir];
}
const DIR_GLYPH = { both: '↔', forward: '→', backward: '←', none: '—' };

function edgeEndpointNodeIds(edge) {
  const ids = new Set();
  const add = (endpoint) => {
    if (!endpoint || !endpoint.nodeId) return;
    const pinRef = parseImagePinEndpointId(endpoint.nodeId);
    ids.add(pinRef ? pinRef.imageNodeId : endpoint.nodeId);
  };
  add(edge.from);
  add(edge.to);
  return ids;
}
function updateEdgeNodeOverlap(edge) {
  if (!edge || !edge.pathEl || edge.pathEl.classList.contains('cross-scope')) {
    if (edge && edge.pathEl) edge.pathEl.classList.remove('node-overlap');
    return;
  }
  let total = 0;
  try { total = edge.pathEl.getTotalLength(); } catch (err) { return; }
  if (!total) return;
  const endpointIds = edgeEndpointNodeIds(edge);
  const rects = [];
  state.nodes.forEach(n => {
    if (!n || !n.el || endpointIds.has(n.id)) return;
    const size = nodeSize(n);
    if (!size || !size.w || !size.h) return;
    rects.push({
      x: Number(n.x) || 0,
      y: Number(n.y) || 0,
      w: size.w,
      h: size.h
    });
  });
  let overlaps = false;
  const step = Math.max(8, Math.min(18, total / 48));
  for (let d = 0; d <= total && !overlaps; d += step) {
    let pt;
    try { pt = edge.pathEl.getPointAtLength(d); } catch (err) { break; }
    for (const r of rects) {
      // A small inset prevents a connector that merely grazes a border from
      // being marked as an under-node crossing.
      const inset = 4;
      if (pt.x >= r.x + inset && pt.x <= r.x + r.w - inset &&
          pt.y >= r.y + inset && pt.y <= r.y + r.h - inset) {
        overlaps = true;
        break;
      }
    }
  }
  edge.pathEl.classList.toggle('node-overlap', overlaps);
}

function redrawEdge(edge) {
  // Endpoints may be in different scopes. Resolve each to either:
  //   • a canvas node (state.nodes — has DOM .el inside #canvas-content), or
  //   • a frame card (campaignBlocks node — DOM .frame-card in #campaign-frame).
  const aRes = resolveEdgeEndpoint(edge.from.nodeId);
  const bRes = resolveEdgeEndpoint(edge.to.nodeId);
  if (!aRes || !bRes) return;

  const isFrameLike = (w) => w === 'frame' || w === 'arc-frame';
  const isCrossScope = isFrameLike(aRes.where) || isFrameLike(bRes.where);
  if (isCrossScope) {
    const csSvg = document.getElementById('cross-scope-svg');
    if (csSvg && edge.groupEl.parentNode !== csSvg) {
      csSvg.appendChild(edge.groupEl);
    }
    edge.pathEl.classList.add('edge', 'cross-scope');
    edge.hitEl.classList.add('edge-hitbox');
    // An edge is "diminished" if either endpoint is in a diminished node /
    // collection (in either tier).
    const isEndpointDimmed = (res) => {
      if (!res) return false;
      if (res.kind === 'collection') {
        if (res.tier === 'arc'      && sessionState.diminishedArcCollectionIds.has(res.collection.id)) return true;
        if (res.tier === 'campaign' && sessionState.diminishedCollectionIds.has(res.collection.id))    return true;
      }
      if (res.where === 'frame' && res.node && res.node.id) {
        if (sessionState.diminishedNodeIds.has(res.node.id)) return true;
        const owningCol = (sessionState.campaignBlocks.collections || []).find(c =>
          (c.member_node_ids || []).includes(res.node.id)
        );
        if (owningCol && sessionState.diminishedCollectionIds.has(owningCol.id)) return true;
      }
      if (res.where === 'arc-frame' && res.node && res.node.id) {
        if (sessionState.diminishedArcNodeIds.has(res.node.id)) return true;
        const owningCol = (sessionState.arcBlocks.collections || []).find(c =>
          (c.member_node_ids || []).includes(res.node.id)
        );
        if (owningCol && sessionState.diminishedArcCollectionIds.has(owningCol.id)) return true;
      }
      return false;
    };
    const dimmed = isEndpointDimmed(aRes) || isEndpointDimmed(bRes);
    edge.pathEl.classList.toggle('diminished', dimmed);

    const p1 = getAnchorScreenPos(aRes);
    const p2 = getAnchorScreenPos(bRes);
    if (!p1 || !p2) return;
    const rect = csSvg.getBoundingClientRect();
    const q1 = { x: p1.x - rect.left, y: p1.y - rect.top };
    const q2 = { x: p2.x - rect.left, y: p2.y - rect.top };
    // Pick a normal vector consistent with which side the anchor's on.
    // Campaign frame cards exit rightward; arc cards exit downward; canvas
    // nodes use whichever side is facing the relevant frame.
    const normalFor = (res) => {
      if (res.where === 'frame')     return ANCHOR_NORMAL.mr;
      if (res.where === 'arc-frame') return ANCHOR_NORMAL.bc;
      // Canvas — face the partner's general direction
      return ANCHOR_NORMAL.ml;
    };
    const n1 = normalFor(aRes);
    const n2 = normalFor(bRes);
    const d  = pathDFor(q1, q2, n1, n2);
    edge.pathEl.setAttribute('d', d);
    edge.hitEl.setAttribute('d', d);
    let mx, my;
    try {
      const total = edge.pathEl.getTotalLength();
      const pt = edge.pathEl.getPointAtLength(total / 2);
      mx = pt.x; my = pt.y;
    } catch (e) {
      mx = (q1.x + q2.x) / 2; my = (q1.y + q2.y) / 2;
    }
    edge.pillFOEl.setAttribute('x', mx - 13);
    edge.pillFOEl.setAttribute('y', my - 13);
    positionEdgeLabel(edge, mx, my);
    updateEdgeImageOverlap(edge);
    updateEdgeNodeOverlap(edge);
    return;
  }

  // Canvas pins can be connected like node anchors. They render in canvas space,
  // but their endpoint is the pin location rather than the image node's edge.
  if (aRes.where === 'canvas-pin' || bRes.where === 'canvas-pin') {
    if (edge.groupEl.parentNode !== svg) {
      svg.appendChild(edge.groupEl);
      edge.pathEl.classList.remove('cross-scope');
    }
    const otherAnchorForNode = (nodeRes, otherPos) => {
      if (!nodeRes || nodeRes.where !== 'canvas') return 'pin';
      let best = 'ml', bestScore = Infinity;
      for (const k of ALL_ANCHORS) {
        const p = getAnchorCanvasPos(nodeRes.node, k);
        const score = Math.hypot(p.x - otherPos.x, p.y - otherPos.y);
        if (score < bestScore) { bestScore = score; best = k; }
      }
      return best;
    };
    let p1, p2, aKey = edge.from.anchor || 'pin', bKey = edge.to.anchor || 'pin';
    if (aRes.where === 'canvas-pin') p1 = getImagePinCanvasPos(aRes.imageNode, aRes.pin);
    if (bRes.where === 'canvas-pin') p2 = getImagePinCanvasPos(bRes.imageNode, bRes.pin);
    if (!p1 && p2) { aKey = otherAnchorForNode(aRes, p2); p1 = getAnchorCanvasPos(aRes.node, aKey); }
    if (!p2 && p1) { bKey = otherAnchorForNode(bRes, p1); p2 = getAnchorCanvasPos(bRes.node, bKey); }
    if (!p1 || !p2) return;
    const normalFor = (res, key, from, to) => {
      if (res.where === 'canvas-pin') {
        const dx = to.x - from.x, dy = to.y - from.y;
        const len = Math.hypot(dx, dy) || 1;
        return [dx / len, dy / len];
      }
      return ANCHOR_NORMAL[key] || ANCHOR_NORMAL.ml;
    };
    const n1 = normalFor(aRes, aKey, p1, p2);
    const n2 = normalFor(bRes, bKey, p2, p1);
    const d  = pathDFor(p1, p2, n1, n2);
    edge.pathEl.setAttribute('d', d);
    edge.hitEl.setAttribute('d', d);
    let mx, my;
    try {
      const total = edge.pathEl.getTotalLength();
      const pt = edge.pathEl.getPointAtLength(total / 2);
      mx = pt.x; my = pt.y;
    } catch (e) {
      mx = (p1.x + p2.x) / 2; my = (p1.y + p2.y) / 2;
    }
    edge.pillFOEl.setAttribute('x', mx - 13);
    edge.pillFOEl.setAttribute('y', my - 13);
    positionEdgeLabel(edge, mx, my);
    updateEdgeImageOverlap(edge);
    updateEdgeNodeOverlap(edge);
    return;
  }

  // Both endpoints are canvas nodes — render in canvas space as before.
  if (edge.groupEl.parentNode !== svg) {
    svg.appendChild(edge.groupEl);
    edge.pathEl.classList.remove('cross-scope');
  }
  const a = aRes.node, b = bRes.node;
  const pair = pickBestAnchorPair(a, b);
  edge.currentFromAnchor = pair.fromAnchor;
  edge.currentToAnchor   = pair.toAnchor;
  const p1 = getAnchorCanvasPos(a, pair.fromAnchor);
  const p2 = getAnchorCanvasPos(b, pair.toAnchor);
  const n1 = ANCHOR_NORMAL[pair.fromAnchor];
  const n2 = ANCHOR_NORMAL[pair.toAnchor];
  const d  = pathDFor(p1, p2, n1, n2);
  edge.pathEl.setAttribute('d', d);
  edge.hitEl.setAttribute('d', d);
  let mx, my;
  try {
    const total = edge.pathEl.getTotalLength();
    const pt = edge.pathEl.getPointAtLength(total / 2);
    mx = pt.x; my = pt.y;
  } catch (e) {
    mx = (p1.x + p2.x) / 2; my = (p1.y + p2.y) / 2;
  }
  edge.pillFOEl.setAttribute('x', mx - 13);
  edge.pillFOEl.setAttribute('y', my - 13);
  positionEdgeLabel(edge, mx, my);
  updateEdgeImageOverlap(edge);
  updateEdgeNodeOverlap(edge);
}

// Position the label foreignObject so its caption sits above the pill,
// horizontally centered on the line midpoint. Width is approximate (label
// uses CSS auto width + max-width); we center on the foreignObject's box.
function positionEdgeLabel(edge, mx, my) {
  if (!edge.labelFOEl) return;
  // Half-width of the FO is 110 (width=220 in createEdge). Position the
  // FO so its center sits at mx; vertical placement is just above the pill.
  edge.labelFOEl.setAttribute('x', mx - 110);
  edge.labelFOEl.setAttribute('y', my - 36);
}

// Resolve an edge endpoint id → { where: 'canvas'|'frame', node, el }.
function resolveEdgeEndpoint(nodeId) {
  // Synthetic collection IDs:
  //   `col:<id>`     → campaign collection (from `data-collection-id`)
  //   `arccol:<id>`  → arc collection      (from `data-arc-collection-id`)
  if (typeof nodeId === 'string' && nodeId.startsWith('col:')) {
    const cid = nodeId.slice(4);
    const c = (sessionState.campaignBlocks.collections || []).find(c => c.id === cid);
    if (!c) return null;
    const el = document.querySelector('.frame-collection-header[data-collection-id="' + cid + '"]');
    if (el) return { where: 'frame', tier: 'campaign', node: { id: nodeId, title: c.title }, el, kind: 'collection', collection: c };
    return null;
  }
  if (typeof nodeId === 'string' && nodeId.startsWith('arccol:')) {
    const cid = nodeId.slice(7);
    const c = (sessionState.arcBlocks.collections || []).find(c => c.id === cid);
    if (!c) return null;
    const el = document.querySelector('.arc-collection-header[data-arc-collection-id="' + cid + '"]');
    if (el) return { where: 'arc-frame', tier: 'arc', node: { id: nodeId, title: c.title }, el, kind: 'collection', collection: c };
    return null;
  }

  const pinRef = parseImagePinEndpointId(nodeId);
  if (pinRef) {
    const imageNode = state.nodes.get(pinRef.imageNodeId);
    if (!imageNode || imageNode.type !== 'image') return null;
    const pin = imageNode.image && Array.isArray(imageNode.image.pins)
      ? imageNode.image.pins.find(p => p.id === pinRef.pinId)
      : null;
    if (!pin) return null;
    const el = document.querySelector(`.image-map-pin[data-node-id="${CSS.escape(pinRef.imageNodeId)}"][data-image-pin="${CSS.escape(pinRef.pinId)}"]`);
    return { where: 'canvas-pin', node: { id: nodeId, title: pin.label || 'Pin' }, imageNode, pin, el };
  }

  // Canvas node
  const sn = state.nodes.get(nodeId);
  if (sn) return { where: 'canvas', node: sn, el: sn.el };

  // Campaign frame node (vertical strip on the left)
  const cn = (sessionState.campaignBlocks.nodes || []).find(n => n.id === nodeId);
  if (cn) {
    const owningCol = (sessionState.campaignBlocks.collections || []).find(c =>
      (c.member_node_ids || []).includes(nodeId)
    );
    if (owningCol && owningCol.collapsed) {
      const el = document.querySelector('.frame-collection-header[data-collection-id="' + owningCol.id + '"]');
      if (el) return { where: 'frame', tier: 'campaign', node: cn, el, kind: 'collapsed-into-collection', collection: owningCol };
    }
    const el = document.querySelector('.frame-card[data-frame-node-id="' + nodeId + '"]');
    if (el) return { where: 'frame', tier: 'campaign', node: cn, el };
  }

  // Arc frame node (horizontal strip on top)
  const an = (sessionState.arcBlocks.nodes || []).find(n => n.id === nodeId);
  if (an) {
    const owningCol = (sessionState.arcBlocks.collections || []).find(c =>
      (c.member_node_ids || []).includes(nodeId)
    );
    if (owningCol && owningCol.collapsed) {
      const el = document.querySelector('.arc-collection-header[data-arc-collection-id="' + owningCol.id + '"]');
      if (el) return { where: 'arc-frame', tier: 'arc', node: an, el, kind: 'collapsed-into-collection', collection: owningCol };
    }
    const el = document.querySelector('.arc-card[data-arc-node-id="' + nodeId + '"]');
    if (el) return { where: 'arc-frame', tier: 'arc', node: an, el };
  }
  return null;
}

// Anchor screen position depends on which side the anchor lives on:
//   • Campaign frame cards → right edge (mr anchor)
//   • Arc frame cards     → bottom edge (bc anchor)
//   • Canvas nodes        → side closest to the connecting source
function getAnchorScreenPos(res) {
  if (!res || !res.el) return null;
  const r = res.el.getBoundingClientRect();
  if (res.where === 'frame') {
    // Right-middle anchor on campaign frame
    return { x: r.right, y: r.top + r.height / 2 };
  }
  if (res.where === 'arc-frame') {
    // Bottom-center anchor on arc frame
    return { x: r.left + r.width / 2, y: r.bottom };
  }
  // Canvas node — for now use left-middle (matches behavior with campaign tier)
  return { x: r.left, y: r.top + r.height / 2 };
}
function redrawEdges() { if (inEncounterFocusMode) return; state.edges.forEach(redrawEdge); }

let edgeIdSeq = 1;
function createEdge(from, to, dir = 'forward', label = '') {
  // <g> grouping so hitbox + path + pill move together
  const g    = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  g.setAttribute('class', 'edge-group');
  const hit  = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  hit.setAttribute('class', 'edge-hitbox');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('class', 'edge-path');
  // Direction pill — HTML inside foreignObject so it's easy to style/click
  const fo = document.createElementNS('http://www.w3.org/2000/svg', 'foreignObject');
  fo.setAttribute('width',  '26');
  fo.setAttribute('height', '26');
  fo.setAttribute('overflow', 'visible');
  const pill = document.createElement('div');
  pill.setAttribute('xmlns', 'http://www.w3.org/1999/xhtml');
  pill.className = 'dir-pill';
  pill.textContent = DIR_GLYPH[dir];
  fo.appendChild(pill);

  // Edge label — smaller foreignObject above the pill, reads as a small
  // capsule. Hidden when empty unless the edge is in label-editing mode.
  // The FO is wide (220) for centering math; the inner div centers the
  // capsule horizontally with text-align.
  const labelFO = document.createElementNS('http://www.w3.org/2000/svg', 'foreignObject');
  labelFO.setAttribute('width',  '220');
  labelFO.setAttribute('height', '24');
  labelFO.setAttribute('overflow', 'visible');
  const labelWrap = document.createElement('div');
  labelWrap.setAttribute('xmlns', 'http://www.w3.org/1999/xhtml');
  labelWrap.style.cssText = 'width:220px;text-align:center;';
  const labelEl = document.createElement('div');
  labelEl.className = 'edge-label' + (label ? '' : ' empty');
  labelEl.textContent = label || '';
  labelWrap.appendChild(labelEl);
  labelFO.appendChild(labelWrap);

  g.appendChild(hit);
  g.appendChild(path);
  g.appendChild(labelFO);
  g.appendChild(fo);
  svg.appendChild(g);

  const edge = {
    id: 'e' + (edgeIdSeq++),
    from, to, dir,
    label: label || '',
    groupEl: g, hitEl: hit, pathEl: path,
    pillEl: pill, pillFOEl: fo,
    labelEl, labelFOEl: labelFO,
    currentFromAnchor: from.anchor, currentToAnchor: to.anchor,
  };
  state.edges.push(edge);
  applyEdgeMarkers(edge);
  _syncEncounterTeamupEdgeClass(edge);
  redrawEdge(edge);

  // Hitbox click → select. Pill click → cycle direction. Both stop propagation
  // so the empty-canvas click handler doesn't swallow them.
  hit.addEventListener('click', (e) => {
    e.stopPropagation();
    selectEdge(edge);
  });
  // Double-click hitbox → start label edit. Works whether the edge has a
  // label or not (empty label is normally hidden, but the editor reveals it).
  hit.addEventListener('dblclick', (e) => {
    e.stopPropagation();
    e.preventDefault();
    startEdgeLabelEdit(edge);
  });
  pill.addEventListener('click', (e) => {
    e.stopPropagation();
    cycleEdgeDirection(edge);
  });
  // Middle-click on the hitbox = power-shortcut to cycle direction without
  // having to aim for the small pill. We fire on mousedown (not click,
  // since browsers treat middle button as auxclick), preventDefault to
  // suppress autoscroll, and stopPropagation so the wrap mousedown handler
  // doesn't ALSO open the type chooser.
  hit.addEventListener('mousedown', (e) => {
    if (e.button !== 1) return;
    e.preventDefault();
    e.stopPropagation();
    cycleEdgeDirection(edge);
  });
  // Right-click on the hitbox is reserved for canvas pan.

  // Label click — start inline edit. Empty labels reveal-on-click via the
  // .label-editing class on the group.
  labelEl.addEventListener('click', (e) => {
    e.stopPropagation();
    startEdgeLabelEdit(edge);
  });

  refreshPinnedNodeStacking();
  markDirty();
  if (_isEncounterTeamupEdge(edge)) _refreshAllEncounterDifficultyBars();
  return edge;
}
function removeEdge(edge) {
  edge.groupEl.remove();
  state.edges = state.edges.filter(e => e !== edge);
  if (state.selectedEdge === edge) state.selectedEdge = null;
  markDirty();
  if (_isEncounterTeamupEdge(edge)) _refreshAllEncounterDifficultyBars();
}
function selectEdge(edge) {
  if (state.selectedEdge && state.selectedEdge !== edge) {
    state.selectedEdge.pathEl.classList.remove('selected');
  }
  state.selectedEdge = edge;
  edge.pathEl.classList.add('selected');
}
function clearEdgeSelection() {
  if (state.selectedEdge) {
    state.selectedEdge.pathEl.classList.remove('selected');
    state.selectedEdge = null;
  }
}

// ── NODE SELECTION ───────────────────────────────────────
function selectNode(node, additive = false) {
  if (!additive) clearNodeSelection();
  state.selectedNodes.add(node.id);
  node.el.classList.add('selected');
  updateFocusBtnState();
  renderCanvasGroupBar();
}
function deselectNode(node) {
  state.selectedNodes.delete(node.id);
  node.el.classList.remove('selected');
  updateFocusBtnState();
  renderCanvasGroupBar();
}
function toggleNodeSelection(node) {
  if (state.selectedNodes.has(node.id)) deselectNode(node);
  else selectNode(node, true);
}
function clearNodeSelection() {
  state.selectedNodes.forEach(id => {
    const n = state.nodes.get(id);
    if (n) n.el.classList.remove('selected');
  });
  state.selectedNodes.clear();
  // Also clear frame-side selections — Esc / "click empty canvas" should
  // clear all selections, not just the canvas ones.
  state.selectedFrameNodes.forEach(id => {
    const card = document.querySelector(`.frame-card[data-frame-node-id="${id}"]`);
    if (card) card.classList.remove('multi-selected');
  });
  state.selectedFrameNodes.clear();
  state.selectedArcFrameNodes.forEach(id => {
    const card = document.querySelector(`.arc-card[data-arc-node-id="${id}"]`);
    if (card) card.classList.remove('multi-selected');
  });
  state.selectedArcFrameNodes.clear();
  updateFocusBtnState();
  renderCanvasGroupBar();
}

// Toggle a frame card's selection state for focus mode. tier is
// 'campaign' or 'arc'.
function toggleFrameNodeSelection(nodeId, tier) {
  const set = tier === 'arc' ? state.selectedArcFrameNodes : state.selectedFrameNodes;
  const sel = tier === 'arc'
    ? `.arc-card[data-arc-node-id="${nodeId}"]`
    : `.frame-card[data-frame-node-id="${nodeId}"]`;
  const card = document.querySelector(sel);
  if (set.has(nodeId)) {
    set.delete(nodeId);
    if (card) card.classList.remove('multi-selected');
  } else {
    set.add(nodeId);
    if (card) card.classList.add('multi-selected');
  }
  updateFocusBtnState();
}

// Re-apply multi-selected classes to frame cards after a frame re-render.
// Needed because innerHTML rebuilds wipe class state.
function reapplyFrameSelectionClasses() {
  state.selectedFrameNodes.forEach(id => {
    const card = document.querySelector(`.frame-card[data-frame-node-id="${id}"]`);
    if (card) card.classList.add('multi-selected');
  });
  state.selectedArcFrameNodes.forEach(id => {
    const card = document.querySelector(`.arc-card[data-arc-node-id="${id}"]`);
    if (card) card.classList.add('multi-selected');
  });
}

// ── MARQUEE (Shift+drag on empty canvas) ─────────────────
const marqueeEl = document.getElementById('marquee');
function marqueeStart(clientX, clientY) {
  const rect = wrap.getBoundingClientRect();
  state.marquee = {
    startScreen: { x: clientX - rect.left, y: clientY - rect.top },
    currentScreen: { x: clientX - rect.left, y: clientY - rect.top },
  };
  marqueeEl.style.display = 'block';
  marqueeUpdate(clientX, clientY);
}
function marqueeUpdate(clientX, clientY) {
  if (!state.marquee) return;
  const rect = wrap.getBoundingClientRect();
  state.marquee.currentScreen = { x: clientX - rect.left, y: clientY - rect.top };
  const s = state.marquee.startScreen;
  const c = state.marquee.currentScreen;
  const x = Math.min(s.x, c.x), y = Math.min(s.y, c.y);
  const w = Math.abs(c.x - s.x), h = Math.abs(c.y - s.y);
  marqueeEl.style.left   = x + 'px';
  marqueeEl.style.top    = y + 'px';
  marqueeEl.style.width  = w + 'px';
  marqueeEl.style.height = h + 'px';
}
function marqueeFinish(additive) {
  if (!state.marquee) return;
  // Convert marquee screen-space rect to canvas-space rect, then test each node.
  const s = state.marquee.startScreen;
  const c = state.marquee.currentScreen;
  const sx = Math.min(s.x, c.x) - 0;          // already canvas-wrap-relative
  const sy = Math.min(s.y, c.y) - 0;
  const ex = Math.max(s.x, c.x);
  const ey = Math.max(s.y, c.y);
  // Canvas-space:
  const csx = (sx - VIEW.x) / VIEW.zoom;
  const csy = (sy - VIEW.y) / VIEW.zoom;
  const cex = (ex - VIEW.x) / VIEW.zoom;
  const cey = (ey - VIEW.y) / VIEW.zoom;
  if (!additive) clearNodeSelection();
  state.nodes.forEach(node => {
    const { w, h } = nodeSize(node);
    // Intersect rather than fully-contain — feels more forgiving.
    const overlaps =
      node.x < cex && node.x + w > csx &&
      node.y < cey && node.y + h > csy;
    if (overlaps) {
      state.selectedNodes.add(node.id);
      node.el.classList.add('selected');
    }
  });
  marqueeEl.style.display = 'none';
  state.marquee = null;
  updateFocusBtnState();
  renderCanvasGroupBar();
}
function marqueeCancel() {
  marqueeEl.style.display = 'none';
  state.marquee = null;
}

const DIR_CYCLE = ['both', 'forward', 'backward', 'none'];
function cycleEdgeDirection(edge) {
  const i = DIR_CYCLE.indexOf(edge.dir);
  edge.dir = DIR_CYCLE[(i + 1) % DIR_CYCLE.length];
  applyEdgeMarkers(edge);
  markDirty();
}

// ── EDGE LABEL EDIT ───────────────────────────────────────
// Free-text label with autocomplete suggestions. Starts editing on double-
// click of the edge hitbox or click of an existing label. Saves on Enter or
// blur, cancels on Esc.

// Common edge labels — populated as autocomplete suggestions. Free-form
// is allowed; this list is merely a convenience.
const ENCOUNTER_TEAMUP_LABEL = 'encounter team-up';
const EDGE_LABEL_SUGGESTIONS = [
  'encounter team-up',
  'family', 'ally', 'enemy', 'rival', 'mentor', 'student',
  'employer', 'employee', 'patron', 'agent', 'member-of',
  'owns', 'located-in', 'precedes', 'follows', 'contains',
  'created-by', 'knows', 'hires', 'opposes', 'protects',
];

// Stage 45: per-campaign custom edge labels. The user's relationship
// vocabulary travels with their campaign (alongside node_templates).
// Persisted via the campaign autosave path (Stage 25 preserves all
// keys in campaign.blocks).
function _getCampaignEdgeLabels() {
  const cid = sessionState.currentCampaignId;
  if (!cid) return [];
  const camp = (sessionState.campaigns || []).find(c => String(c.id) === String(cid));
  if (!camp || !camp.blocks) return [];
  if (!Array.isArray(camp.blocks.edge_labels)) camp.blocks.edge_labels = [];
  return camp.blocks.edge_labels;
}

// Add `label` to the campaign's vocabulary. Idempotent — duplicates
// (case-insensitive) are silently ignored. Trims whitespace.
function _addCampaignEdgeLabel(label) {
  const cid = sessionState.currentCampaignId;
  if (!cid) return false;
  const trimmed = String(label || '').trim();
  if (!trimmed) return false;
  // Already a built-in or already custom? skip.
  const lc = trimmed.toLowerCase();
  if (EDGE_LABEL_SUGGESTIONS.some(s => s.toLowerCase() === lc)) return false;
  const list = _getCampaignEdgeLabels();
  if (list.some(s => String(s).toLowerCase() === lc)) return false;
  list.push(trimmed);
  list.sort((a, b) => String(a).localeCompare(String(b)));
  const camp = (sessionState.campaigns || []).find(c => String(c.id) === String(cid));
  if (camp && camp.blocks) {
    camp.blocks.edge_labels = list;
    markCampaignDirty();
  }
  return true;
}

// Remove a custom label. No-op for built-ins.
function _removeCampaignEdgeLabel(label) {
  const cid = sessionState.currentCampaignId;
  if (!cid) return;
  const lc = String(label || '').toLowerCase();
  const list = _getCampaignEdgeLabels();
  const idx = list.findIndex(s => String(s).toLowerCase() === lc);
  if (idx < 0) return;
  list.splice(idx, 1);
  const camp = (sessionState.campaigns || []).find(c => String(c.id) === String(cid));
  if (camp && camp.blocks) {
    camp.blocks.edge_labels = list;
    markCampaignDirty();
  }
}

// Combined suggestion list — built-ins first, then custom (sorted),
// returned as objects with a `custom` flag so the renderer can decorate
// custom entries with a delete affordance.
function _getCombinedEdgeLabelSuggestions() {
  const builtins = EDGE_LABEL_SUGGESTIONS.map(s => ({ label: s, custom: false }));
  const customs  = _getCampaignEdgeLabels().map(s => ({ label: s, custom: true }));
  return builtins.concat(customs);
}

let activeLabelEditEdge = null;
let activeLabelEditInput = null;
let activeLabelEditAcIdx = -1;

function startEdgeLabelEdit(edge) {
  if (activeLabelEditEdge) {
    finishEdgeLabelEdit(true);   // commit any in-progress edit first
  }
  activeLabelEditEdge = edge;
  activeLabelEditAcIdx = -1;
  // Reveal-on-edit: ensure label is visible even if currently empty.
  edge.groupEl.classList.add('label-editing');
  edge.labelEl.classList.add('editing');
  // Replace label text with an input
  const initial = edge.label || '';
  edge.labelEl.innerHTML = '';
  const input = document.createElement('input');
  input.type = 'text';
  input.className = 'edge-label-input';
  input.value = initial;
  input.placeholder = 'family / employer / etc.';
  input.maxLength = 60;
  edge.labelEl.appendChild(input);
  activeLabelEditInput = input;

  // Position the autocomplete dropdown beneath the input. Use viewport
  // coords (input.getBoundingClientRect) and fixed positioning.
  const ac = document.getElementById('edge-label-autocomplete');
  function repositionAndRender() {
    const rect = input.getBoundingClientRect();
    ac.style.left = rect.left + 'px';
    ac.style.top  = (rect.bottom + 2) + 'px';
    renderEdgeLabelAutocomplete(input.value);
  }
  repositionAndRender();

  input.focus();
  input.select();

  input.addEventListener('input', () => {
    activeLabelEditAcIdx = -1;
    repositionAndRender();
  });
  input.addEventListener('keydown', (e) => {
    const ac = document.getElementById('edge-label-autocomplete');
    const opts = ac.querySelectorAll('.edge-label-autocomplete-opt');
    if (e.key === 'Enter') {
      e.preventDefault();
      if (activeLabelEditAcIdx >= 0 && opts[activeLabelEditAcIdx]) {
        // Stage 45: prefer the data attribute (set by renderer) over
        // textContent so we don't pick up any stray decorations.
        input.value = opts[activeLabelEditAcIdx].dataset.edgeLabelValue
                      || opts[activeLabelEditAcIdx].textContent.trim();
      }
      finishEdgeLabelEdit(true);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      finishEdgeLabelEdit(false);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!opts.length) return;
      activeLabelEditAcIdx = Math.min(activeLabelEditAcIdx + 1, opts.length - 1);
      updateAcHighlight();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      activeLabelEditAcIdx = Math.max(activeLabelEditAcIdx - 1, -1);
      updateAcHighlight();
    } else if (e.key === 'Tab') {
      e.preventDefault();
      if (activeLabelEditAcIdx >= 0 && opts[activeLabelEditAcIdx]) {
        input.value = opts[activeLabelEditAcIdx].dataset.edgeLabelValue
                      || opts[activeLabelEditAcIdx].textContent.trim();
        activeLabelEditAcIdx = -1;
        repositionAndRender();
      }
    }
  });
  // Blur commits, but we have to be careful: clicking an autocomplete
  // option triggers blur before its click. Delay so the click can run.
  input.addEventListener('blur', () => {
    setTimeout(() => {
      if (activeLabelEditEdge === edge) finishEdgeLabelEdit(true);
    }, 150);
  });

  function updateAcHighlight() {
    const opts = ac.querySelectorAll('.edge-label-autocomplete-opt');
    opts.forEach((o, i) => o.classList.toggle('active', i === activeLabelEditAcIdx));
    if (activeLabelEditAcIdx >= 0 && opts[activeLabelEditAcIdx]) {
      opts[activeLabelEditAcIdx].scrollIntoView({ block: 'nearest' });
    }
  }
}

function renderEdgeLabelAutocomplete(query) {
  const ac = document.getElementById('edge-label-autocomplete');
  if (!ac) return;
  const q = (query || '').trim().toLowerCase();
  const all = _getCombinedEdgeLabelSuggestions();
  // Filter to matching entries. Built-ins and customs both eligible.
  const matches = q
    ? all.filter(s => s.label.toLowerCase().includes(q)).slice(0, 12)
    : all.slice(0, 12);
  // Stage 45: show a "+ Add as custom" option when the user has typed
  // something that doesn't match any existing label. Lets them grow
  // their relationship vocabulary on the fly.
  const trimmed = (query || '').trim();
  const exists = trimmed && all.some(s => s.label.toLowerCase() === trimmed.toLowerCase());
  const offerAdd = !!trimmed && !exists;
  if (!matches.length && !offerAdd) {
    ac.classList.remove('open');
    ac.innerHTML = '';
    return;
  }
  let html = matches.map(s =>
    s.custom
      ? `<div class="edge-label-autocomplete-row">
           <button type="button" class="edge-label-autocomplete-opt"
                   data-edge-label-value="${escAttr(s.label)}">${escHtml(s.label)}</button>
           <button type="button" class="edge-label-autocomplete-del"
                   data-edge-label-del="${escAttr(s.label)}"
                   tabindex="-1"
                   title="Remove from your custom vocabulary">✕</button>
         </div>`
      : `<button type="button" class="edge-label-autocomplete-opt"
                data-edge-label-value="${escAttr(s.label)}">${escHtml(s.label)}</button>`
  ).join('');
  if (offerAdd) {
    html += `<div class="edge-label-autocomplete-divider"></div>
      <button type="button" class="edge-label-autocomplete-add"
              data-edge-label-add="${escAttr(trimmed)}">
        + Add "<b>${escHtml(trimmed)}</b>" to your vocabulary
      </button>`;
  }
  ac.innerHTML = html;
  ac.classList.add('open');
  // Wire option clicks (commit the value to the input + finish edit)
  ac.querySelectorAll('.edge-label-autocomplete-opt').forEach(btn => {
    // mousedown fires before the input's blur — set the value in mousedown
    // so it survives the blur-induced commit.
    btn.addEventListener('mousedown', (e) => {
      e.preventDefault();
      if (activeLabelEditInput) {
        activeLabelEditInput.value = btn.dataset.edgeLabelValue || btn.textContent.trim();
        finishEdgeLabelEdit(true);
      }
    });
  });
  // Wire delete buttons for custom labels (don't close the autocomplete —
  // user might want to keep deleting / typing).
  ac.querySelectorAll('.edge-label-autocomplete-del').forEach(btn => {
    btn.addEventListener('mousedown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      _removeCampaignEdgeLabel(btn.dataset.edgeLabelDel || '');
      // Re-render with the same query so the row disappears immediately
      if (activeLabelEditInput) {
        renderEdgeLabelAutocomplete(activeLabelEditInput.value);
      }
    });
  });
  // Wire the "+ Add" button — adds, then keeps the autocomplete open
  // so the user can pick the now-listed item, OR auto-commits if that
  // feels nicer. Auto-commit is what most users will expect since they
  // typed the label IN the field they're editing.
  ac.querySelectorAll('.edge-label-autocomplete-add').forEach(btn => {
    btn.addEventListener('mousedown', (e) => {
      e.preventDefault();
      const newLabel = btn.dataset.edgeLabelAdd || '';
      if (newLabel && _addCampaignEdgeLabel(newLabel) && activeLabelEditInput) {
        activeLabelEditInput.value = newLabel;
        finishEdgeLabelEdit(true);
      }
    });
  });
}

function finishEdgeLabelEdit(commit) {
  const edge = activeLabelEditEdge;
  if (!edge) return;
  const input = activeLabelEditInput;
  const newLabel = commit && input ? (input.value || '').trim() : edge.label;
  // Tear down DOM bits regardless
  edge.groupEl.classList.remove('label-editing');
  edge.labelEl.classList.remove('editing');
  document.getElementById('edge-label-autocomplete').classList.remove('open');
  activeLabelEditEdge = null;
  activeLabelEditInput = null;
  activeLabelEditAcIdx = -1;
  // Apply new label
  edge.label = newLabel || '';
  edge.labelEl.textContent = edge.label;
  edge.labelEl.classList.toggle('empty', !edge.label);
  _syncEncounterTeamupEdgeClass(edge);
  if (commit) {
    markDirty();
    if (_isEncounterTeamupEdge(edge) || String(newLabel || '').trim().toLowerCase() === ENCOUNTER_TEAMUP_LABEL) {
      _refreshAllEncounterDifficultyBars();
    }
  }
  redrawEdge(edge);   // recompute label position now that text length changed
}


// ── PENDING CONNECTION (transient dashed line) ───────────
let pendingPath = null;
function showPendingFrom(anchorEl) {
  if (!pendingPath) {
    pendingPath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    pendingPath.setAttribute('class', 'edge-pending');
    svg.appendChild(pendingPath);
  }
}
function updatePending(toCanvas) {
  if (!pendingPath || !state.pendingAnchor) return;
  const node = state.nodes.get(state.pendingAnchor.nodeId);
  if (!node) return;
  const p1 = getAnchorCanvasPos(node, state.pendingAnchor.anchor);
  pendingPath.setAttribute('d', pathDFor(p1, toCanvas));
}
function clearPending() {
  if (pendingPath) { pendingPath.remove(); pendingPath = null; }
  if (state.pendingAnchor) {
    if (state.pendingAnchor.anchorEl) state.pendingAnchor.anchorEl.classList.remove('active');
    state.pendingAnchor = null;
  }
  document.body.classList.remove('connecting');
}

// Convert a screen-space (clientX, clientY) to canvas-space coords
function screenToCanvas(clientX, clientY) {
  const rect = wrap.getBoundingClientRect();
  return {
    x: (clientX - rect.left - VIEW.x) / VIEW.zoom,
    y: (clientY - rect.top  - VIEW.y) / VIEW.zoom,
  };
}

// ── ANCHOR CLICKS ────────────────────────────────────────
function attachAnchorClicks(el, data) {
  el.querySelectorAll('.anchor').forEach(a => {
    a.addEventListener('mousedown', (e) => {
      // Only block left-button so right-click can bubble up to start a pan.
      if (e.button === 0) e.stopPropagation();
    });
    a.addEventListener('click', (e) => {
      e.stopPropagation();
      const anchorKey = a.dataset.anchor;

      if (!state.pendingAnchor) {
        // First click — start a pending connection
        a.classList.add('active');
        state.pendingAnchor = { nodeId: data.id, anchor: anchorKey, anchorEl: a };
        document.body.classList.add('connecting');
        showPendingFrom(a);
        // Initialize the dashed line at the same point so it isn't (0,0) before mousemove
        const p = getAnchorCanvasPos(data, anchorKey);
        updatePending(p);
      } else {
        // Second click
        const p = state.pendingAnchor;
        if (p.nodeId === data.id && p.anchor === anchorKey) {
          clearPending();
          return;
        }
        if (p.nodeId === data.id) {
          clearPending();
          return;
        }
        // Resolve the source from any scope. The pending might have been
        // started from a frame anchor (state.pendingAnchor.scope === 'campaign')
        // so we don't insist on state.nodes.get returning a value.
        const srcResolved = resolveEdgeEndpoint(p.nodeId);
        if (!srcResolved) { clearPending(); return; }
        createEdge(
          { nodeId: p.nodeId, anchor: p.anchor },
          { nodeId: data.id,  anchor: anchorKey },
          'forward'
        );
        clearPending();
        redrawEdges();
      }
    });
  });
}

// ── ADDING NODES ─────────────────────────────────────────
// Internal: place a node so its top-left lands at canvas-space (cx, cy),
// then re-center it so the requested point is the *node center* instead.
function addNodeAtCanvasPos(type, cx, cy) {
  const node = createNode({ type, x: Math.round(cx), y: Math.round(cy) });
  // After the layout pass, recenter so the click-point is at the node's middle.
  requestAnimationFrame(() => {
    const r = node.el.getBoundingClientRect();
    const w = r.width / VIEW.zoom, h = r.height / VIEW.zoom;
    node.x = Math.round(cx - w / 2);
    node.y = Math.round(cy - h / 2);
    node.el.style.left = node.x + 'px';
    node.el.style.top  = node.y + 'px';
    redrawEdges();
    autoPinNodeIfCreatedOnImage(node, cx, cy);
  });
  return node;
}
// Add at viewport center (palette buttons use this)
function addNodeOfType(type) {
  const cx = (wrap.clientWidth  / 2 - VIEW.x) / VIEW.zoom;
  const cy = (wrap.clientHeight / 2 - VIEW.y) / VIEW.zoom;
  // Slight cascade so successive adds of the same type don't stack exactly
  const jitter = (state.nodes.size % 8) * 30;
  return addNodeAtCanvasPos(type, cx + jitter, cy + jitter);
}
// Add at a screen-space point (right-click menu uses this)
function addNodeAtScreen(type, clientX, clientY) {
  const p = screenToCanvas(clientX, clientY);
  return addNodeAtCanvasPos(type, p.x, p.y);
}

// ── BUILD TOPBAR PALETTE ─────────────────────────────────
// (Old typed palette + buildTypePalette removed in 4c-polish — the topbar
//  now has a single "+ Add Node" button that opens the same chooser as
//  middle-click on empty canvas.)

// ── TYPE CHOOSER (middle-click selector + topbar + button) ────────────────
const typeChooser = document.getElementById('type-chooser');
// `dropClient` is where the new node will be placed (canvas coords derived from this).
// `anchorClient` is where the chooser menu visually appears.
// Usually they're the same, but the topbar button opens the menu near the button
// and drops the node at viewport center for ergonomic reasons.
let dropClient = null;

function showTypeChooser(anchorX, anchorY, dropX, dropY) {
  dropClient = { x: dropX != null ? dropX : anchorX, y: dropY != null ? dropY : anchorY };
  typeChooser.innerHTML = `
    <div class="tc-header">New Node</div>
    ${BLOCK_TYPE_ORDER.map(t => {
      const def = BLOCK_TYPES[t];
      return `<div class="tc-item" data-type="${t}">
                <span class="tc-item-icon">${def.icon}</span>${escHtml(def.label)}
              </div>`;
    }).join('')}
  `;
  // Position with viewport clamping
  const margin = 8;
  typeChooser.style.left = '0px';
  typeChooser.style.top  = '0px';
  typeChooser.classList.add('visible');
  const r = typeChooser.getBoundingClientRect();
  let x = anchorX, y = anchorY;
  if (x + r.width  > window.innerWidth  - margin) x = window.innerWidth  - r.width  - margin;
  if (y + r.height > window.innerHeight - margin) y = window.innerHeight - r.height - margin;
  typeChooser.style.left = x + 'px';
  typeChooser.style.top  = y + 'px';

  typeChooser.querySelectorAll('.tc-item').forEach(item => {
    item.addEventListener('click', () => {
      if (dropClient) {
        addNodeAtScreen(item.dataset.type, dropClient.x, dropClient.y);
      }
      hideTypeChooser();
    });
  });
}
function hideTypeChooser() { typeChooser.classList.remove('visible'); }

// Topbar "+ Add Node" button: open chooser anchored just below the button,
// but drop the resulting node at viewport center (rather than way up at the topbar).
function openTypeChooserFromButton(e) {
  const btn = e.currentTarget;
  const r = btn.getBoundingClientRect();
  const anchorX = r.left;
  const anchorY = r.bottom + 4;
  const dropX = wrap.clientWidth  / 2;
  const dropY = wrap.clientHeight / 2 + 44;     // +topbar offset
  showTypeChooser(anchorX, anchorY, dropX, dropY);
}

// Click outside the chooser hides it. Use capture so we run before other
// mousedown handlers (e.g., the canvas pan starter).
window.addEventListener('mousedown', (e) => {
  if (!typeChooser.classList.contains('visible')) return;
  if (!e.target.closest('#type-chooser')) hideTypeChooser();
}, true);

// ── CONTEXT MENU SUPPRESSION ─────────────────────────────
// Right-click is reassigned to pan, so we suppress the browser context menu
// across the whole canvas wrap (and on edge hitboxes which had their own
// suppressor already).
wrap.addEventListener('contextmenu', (e) => { e.preventDefault(); });

// ── SIDE PANEL EDITOR ────────────────────────────────────
const sidePanel = document.getElementById('side-panel');
const spIcon      = document.getElementById('spIcon');
const spTypeBadge = document.getElementById('spTypeBadge');
const spTitle     = document.getElementById('spTitle');
const spNameForgeTitleBtn = document.getElementById('spNameForgeTitleBtn');
const spBody      = document.getElementById('spBody');
const spSaved     = document.getElementById('spSaved');

let openNodeId = null;
let saveTimer  = null;

function openSidePanel(node) {
  // If switching from a different node, flush any pending autosave first
  // so the previous node's edits land in the right node's data.
  if (openNodeId && openNodeId !== node.id && saveTimer) {
    clearTimeout(saveTimer);
    saveTimer = null;
    commitOpenNodeFromForm();
  }
  openNodeId = node.id;
  spOpenFrameNode = null;
  spOpenFrameNodeTier = null;
  const def = BLOCK_TYPES[node.type] || BLOCK_TYPES.scene;
  spIcon.textContent      = def.icon;
  spTypeBadge.textContent = def.label;
  spTitle.value           = node.title || '';
  updateNameForgeTitleButton(node);
  renderSidePanelBody(node, def);
  refreshScopePill();
  sidePanel.classList.add('open');
  setSavedState('saved');
  // Focus the title for fast editing on open
  setTimeout(() => spTitle.focus(), 200);
}

function closeSidePanel() {
  // Flush any pending autosave
  if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; commitOpenNodeFromForm(); }
  sidePanel.classList.remove('open');
  updateNameForgeTitleButton(null);
  openNodeId = null;
}

function deleteOpenNode() {
  const node = openNodeId ? state.nodes.get(openNodeId) : null;
  if (!node) return;
  if (!confirm(`Delete "${node.title}"? This will also remove its connections.`)) return;
  removeNode(node);
  closeSidePanel();
}

function saveOpenNode() {
  if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
  commitOpenNodeFromForm();
  setSavedState('saved');
}

function saveAndCloseOpenNode() {
  saveOpenNode();
  closeSidePanel();
}

// ── HELP HUD COLLAPSE TOGGLE ──────────────────────────────
// The keyboard-shortcuts panel bottom-left can be collapsed to a small
// button to free up canvas real estate. State persists via localStorage
// keyed under the user's email so it travels with the SSO session.
const HELP_HUD_COLLAPSED_KEY = 'rq_help_hud_collapsed';
function toggleHelpHud() {
  const hud = document.getElementById('help-hud');
  if (!hud) return;
  const collapsed = !hud.classList.contains('collapsed');
  hud.classList.toggle('collapsed', collapsed);
  try { localStorage.setItem(HELP_HUD_COLLAPSED_KEY, collapsed ? '1' : '0'); }
  catch (e) { /* storage may be blocked; non-fatal */ }
}
// Restore persisted state on initial load. Default is collapsed, set in
// the HTML class. If the user previously chose expanded, honor that.
(function restoreHelpHudState() {
  try {
    const saved = localStorage.getItem(HELP_HUD_COLLAPSED_KEY);
    if (saved === '0') {
      const hud = document.getElementById('help-hud');
      if (hud) hud.classList.remove('collapsed');
    }
  } catch (e) {}
})();

function setSavedState(state /* 'saved' | 'dirty' */) {
  if (!spSaved) return;
  spSaved.classList.remove('saved', 'dirty');
  spSaved.classList.add(state);
  spSaved.textContent = state === 'dirty' ? 'Saving…' : 'Saved';
}

// ── SIDE PANEL SCOPE PILL ─────────────────────────────────
// Reflects the open node's current scope (Session / Campaign / Arc) and,
// when it's a frame node, which collection it belongs to. Click opens a
// hierarchical menu for changing scope and collection in one gesture.

const spScopePill  = document.getElementById('spScopePill');
const spScopeLabel = document.getElementById('spScopeLabel');
const spScopeColl  = document.getElementById('spScopeColl');
const spScopeMenu  = document.getElementById('spScopeMenu');

// Identify the open node's tier from sessionState. Returns {scope, node, collectionId}.
// scope: 'session' | 'campaign' | 'arc' | null.
function getOpenNodeScopeInfo() {
  if (!openNodeId) return null;
  // Frame-edited nodes — the buffer + tier marker are authoritative
  if (typeof openNodeId === 'string' && openNodeId.startsWith('__frame__') && spOpenFrameNode) {
    const id = spOpenFrameNode.id;
    if (spOpenFrameNodeTier === 'arc') {
      const inCol = (sessionState.arcBlocks.collections || []).find(c => (c.member_node_ids || []).includes(id));
      return { scope: 'arc', node: spOpenFrameNode, collectionId: inCol ? inCol.id : '' };
    }
    const inCol = (sessionState.campaignBlocks.collections || []).find(c => (c.member_node_ids || []).includes(id));
    return { scope: 'campaign', node: spOpenFrameNode, collectionId: inCol ? inCol.id : '' };
  }
  // Canvas-edited nodes — read scope from the node object
  const n = state.nodes.get(openNodeId);
  if (!n) return null;
  if (n.scope === 'campaign') {
    const inCol = (sessionState.campaignBlocks.collections || []).find(c => (c.member_node_ids || []).includes(n.id));
    return { scope: 'campaign', node: n, collectionId: inCol ? inCol.id : '' };
  }
  if (n.scope === 'arc') {
    const inCol = (sessionState.arcBlocks.collections || []).find(c => (c.member_node_ids || []).includes(n.id));
    return { scope: 'arc', node: n, collectionId: inCol ? inCol.id : '' };
  }
  return { scope: 'session', node: n, collectionId: '' };
}

// Pill display refresh — called whenever the side panel opens or the
// scope changes via the menu.
function refreshScopePill() {
  if (!spScopePill) return;
  const info = getOpenNodeScopeInfo();
  if (!info) {
    spScopePill.style.display = 'none';
    return;
  }
  spScopePill.style.display = '';
  spScopePill.dataset.scope = info.scope;
  spScopeLabel.textContent =
    info.scope === 'campaign' ? 'Campaign' :
    info.scope === 'arc'      ? 'Arc'      :
    'Session';
  // Sub-label: the collection name (if any). Only meaningful in frame tiers.
  let collName = '';
  if (info.scope === 'campaign' && info.collectionId) {
    const c = (sessionState.campaignBlocks.collections || []).find(c => c.id === info.collectionId);
    if (c) collName = c.title || 'Untitled';
  } else if (info.scope === 'arc' && info.collectionId) {
    const c = (sessionState.arcBlocks.collections || []).find(c => c.id === info.collectionId);
    if (c) collName = c.title || 'Untitled';
  }
  spScopeColl.textContent = collName ? '· ' + collName : '';
}

// Open the hierarchical scope menu on pill click. Anchored to the pill.
function openScopeMenu(ev) {
  if (ev) ev.stopPropagation();
  if (!spScopeMenu) return;
  // Toggle off if already open
  if (spScopeMenu.style.display !== 'none') {
    spScopeMenu.style.display = 'none';
    return;
  }
  const info = getOpenNodeScopeInfo();
  if (!info) return;
  const arcAvailable = !!sessionState.currentArcId;
  const campCols = sessionState.campaignBlocks.collections || [];
  const arcCols  = sessionState.arcBlocks.collections      || [];

  // Build the menu HTML
  let html = '';
  // Session tier — flat, no collection sub-options
  html += `<div class="sp-scope-tier sp-scope-tier-flat">
    <span class="sp-scope-tier-label">Session only</span>
    <button class="sp-scope-opt ${info.scope === 'session' ? 'current' : ''}"
            data-target-scope="session" data-target-coll="">Session-only</button>
  </div>`;
  // Campaign tier
  html += `<div class="sp-scope-tier">
    <span class="sp-scope-tier-label">Campaign</span>`;
  html += `<button class="sp-scope-opt ${info.scope === 'campaign' && !info.collectionId ? 'current' : ''}"
            data-target-scope="campaign" data-target-coll="">(no collection)</button>`;
  campCols.forEach(c => {
    const cur = info.scope === 'campaign' && info.collectionId === c.id;
    html += `<button class="sp-scope-opt ${cur ? 'current' : ''}"
              data-target-scope="campaign" data-target-coll="${c.id}">${escHtml(c.title || 'Untitled')}</button>`;
  });
  html += `<button class="sp-scope-opt new-coll" data-target-scope="campaign" data-target-coll="__new__">+ New collection…</button>`;
  html += `</div>`;
  // Arc tier — disable entirely when no current arc
  html += `<div class="sp-scope-tier">
    <span class="sp-scope-tier-label ${arcAvailable ? '' : 'disabled'}">Arc${arcAvailable ? '' : ' — session has no arc'}</span>`;
  if (arcAvailable) {
    html += `<button class="sp-scope-opt ${info.scope === 'arc' && !info.collectionId ? 'current' : ''}"
              data-target-scope="arc" data-target-coll="">(no collection)</button>`;
    arcCols.forEach(c => {
      const cur = info.scope === 'arc' && info.collectionId === c.id;
      html += `<button class="sp-scope-opt ${cur ? 'current' : ''}"
                data-target-scope="arc" data-target-coll="${c.id}">${escHtml(c.title || 'Untitled')}</button>`;
    });
    html += `<button class="sp-scope-opt new-coll" data-target-scope="arc" data-target-coll="__new__">+ New collection…</button>`;
  } else {
    html += `<button class="sp-scope-opt disabled" disabled>Arc unavailable</button>`;
  }
  html += `</div>`;
  spScopeMenu.innerHTML = html;
  spScopeMenu.style.display = '';

  // Wire option clicks
  spScopeMenu.querySelectorAll('.sp-scope-opt').forEach(btn => {
    if (btn.disabled || btn.classList.contains('current')) return;
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const targetScope = btn.dataset.targetScope;
      let targetColl = btn.dataset.targetColl || '';
      // Handle "+ New collection…" inline create
      if (targetColl === '__new__') {
        const name = prompt(`New ${targetScope === 'arc' ? 'arc' : 'campaign'} collection name:`);
        if (!name || !name.trim()) {
          spScopeMenu.style.display = 'none';
          return;
        }
        const newId = (targetScope === 'arc' ? 'arccol_' : 'col_') + Math.random().toString(36).slice(2, 10);
        const collsArr = targetScope === 'arc'
          ? (sessionState.arcBlocks.collections      = sessionState.arcBlocks.collections      || [])
          : (sessionState.campaignBlocks.collections = sessionState.campaignBlocks.collections || []);
        collsArr.push({ id: newId, title: name.trim(), member_node_ids: [], collapsed: false });
        targetColl = newId;
        if (targetScope === 'arc') markArcDirty(); else markCampaignDirty();
      }
      promoteOrDemoteOpenNode(targetScope, targetColl || null);
      spScopeMenu.style.display = 'none';
    });
  });

  // Click-outside to close. Use a one-shot listener installed on next tick
  // so the originating pill click doesn't immediately close it.
  setTimeout(() => {
    const closeOnOutside = (e) => {
      if (!spScopeMenu.contains(e.target) && !spScopePill.contains(e.target)) {
        spScopeMenu.style.display = 'none';
        document.removeEventListener('click', closeOnOutside);
      }
    };
    document.addEventListener('click', closeOnOutside);
  }, 0);
}

// Promote or demote the currently-open node to a target scope + collection.
// Reuses the same transition logic as applyWrapSessionPromotions but for
// a single node. Returns true on a real change.
function promoteOrDemoteOpenNode(newScope, newCollectionId) {
  const info = getOpenNodeScopeInfo();
  if (!info) return false;
  const cid = sessionState.currentSessionId;
  const oldScope = info.scope;
  const oldCollectionId = info.collectionId || '';
  // No-op fast path: same scope and same collection
  if (oldScope === newScope && (oldCollectionId === (newCollectionId || ''))) return false;

  // Find the canvas node (if any) by underlying id, since openNodeId is
  // prefixed `__frame__<id>` for frame edits but state.nodes uses the
  // bare id. The bare id is the underlying node id either way.
  const bareId = info.node.id;
  const canvasNode = state.nodes.get(bareId);

  // Helper: snapshot node data into a clean record (used when moving between tiers)
  const snap = () => ({
    id: info.node.id, type: info.node.type,
    x: info.node.x, y: info.node.y,
    title: info.node.title, summary: info.node.summary || '',
    fields: info.node.fields || {},
  });

  // STEP 1: Remove from old tier (if any)
  if (oldScope === 'campaign') {
    sessionState.campaignBlocks.nodes = (sessionState.campaignBlocks.nodes || [])
      .filter(n => n.id !== bareId);
    removeNodeFromAllCollections(bareId);
    if (canvasNode && canvasNode.scope === 'campaign') {
      delete canvasNode.home_session_id;
      delete canvasNode.promoted_at;
      canvasNode.scope = 'session';
      if (canvasNode.el) canvasNode.el.dataset.scope = 'session';
    }
  } else if (oldScope === 'arc') {
    sessionState.arcBlocks.nodes = (sessionState.arcBlocks.nodes || [])
      .filter(n => n.id !== bareId);
    removeArcNodeFromAllCollections(bareId);
    if (canvasNode && canvasNode.scope === 'arc') {
      delete canvasNode.home_session_id;
      delete canvasNode.promoted_at;
      canvasNode.scope = 'session';
      if (canvasNode.el) canvasNode.el.dataset.scope = 'session';
    }
  }

  // STEP 2: Add to new tier
  const nowIso = new Date().toISOString();
  const homeForNewTier = oldScope === 'session'
    ? cid
    : (info.node.home_session_id || cid);

  if (newScope === 'campaign') {
    const record = {
      ...snap(), scope: 'campaign',
      home_session_id: homeForNewTier,
      promoted_at: nowIso,
    };
    sessionState.campaignBlocks.nodes.push(record);
    if (newCollectionId) setNodeCollection(bareId, newCollectionId);
    if (canvasNode) {
      canvasNode.scope = 'campaign';
      canvasNode.home_session_id = homeForNewTier;
      canvasNode.promoted_at = nowIso;
      if (canvasNode.el) canvasNode.el.dataset.scope = 'campaign';
    }
    // If editing as a frame buffer, switch the tier marker so commits route correctly
    if (typeof openNodeId === 'string' && openNodeId.startsWith('__frame__')) {
      spOpenFrameNode = record;
      spOpenFrameNodeTier = 'campaign';
    }
  } else if (newScope === 'arc') {
    if (!sessionState.currentArcId) {
      alert('This session is not assigned to an arc — cannot promote to arc scope.');
      return false;
    }
    const record = {
      ...snap(), scope: 'arc',
      home_session_id: homeForNewTier,
      promoted_at: nowIso,
    };
    sessionState.arcBlocks.nodes.push(record);
    if (newCollectionId) setArcNodeCollection(bareId, newCollectionId);
    if (canvasNode) {
      canvasNode.scope = 'arc';
      canvasNode.home_session_id = homeForNewTier;
      canvasNode.promoted_at = nowIso;
      if (canvasNode.el) canvasNode.el.dataset.scope = 'arc';
    }
    if (typeof openNodeId === 'string' && openNodeId.startsWith('__frame__')) {
      spOpenFrameNode = record;
      spOpenFrameNodeTier = 'arc';
    }
  } else if (newScope === 'session') {
    // Demoting all the way back to session-only.
    if (canvasNode) {
      // Already on canvas — scope is already 'session' from STEP 1's peel-off.
    } else {
      // Was a non-home frame entry. Push back into home session's blocks.
      const homeId = info.node.home_session_id;
      if (homeId && homeId !== cid) {
        const homeRow = sessionState.sessions.find(s => String(s.id) === String(homeId));
        if (homeRow) {
          const blocks = (homeRow.blocks && typeof homeRow.blocks === 'object')
            ? homeRow.blocks : { nodes: [], edges: [] };
          blocks.nodes = Array.isArray(blocks.nodes) ? blocks.nodes : [];
          blocks.nodes.push(snap());
          homeRow.blocks = blocks;
          sbFetch('sessions?id=eq.' + homeId, {
            method: 'PATCH', prefer: 'return=minimal',
            body: JSON.stringify({ blocks }),
          }).catch(e => console.warn('Promote→session: home PATCH failed:', e.message));
        }
      }
      // Side panel was editing a frame buffer that no longer exists in any
      // frame; close the panel since the node is now a session-only node
      // in the home session, which may not be the current session.
      if (typeof openNodeId === 'string' && openNodeId.startsWith('__frame__')) {
        closeSidePanel();
      }
    }
  }

  // Mark all relevant tiers dirty (over-broad but safe — autosave debounces)
  markDirty();
  markCampaignDirty();
  if (sessionState.currentArcId) markArcDirty();
  renderCampaignFrame();
  renderArcFrame();
  redrawEdges();
  refreshScopePill();
  if (canvasNode) refreshNodeFace(canvasNode);
  return true;
}



// ── NAME FORGE (Stage 47) ─────────────────────────────────
// Local / hybrid fantasy-name generator for NPC and Scene editors. It can
// blend DM-provided seed concepts, pasted translation/root notes, curated
// roots, and light phonetic mutation. No external API calls.
let nameForgeCtx = null;       // { nodeId, frame, targetKey, nodeType }
let nameForgeLast = [];
let nameForgeScratch = [];
let nameForgeFetchedRoots = [];   // [{root, lang, source, seed, display}]
let nameForgePinnedRoots = new Set();

const NAME_FORGE_ROOTS = {
  Latin: {
    moon:['luna','selene','noct','argent','umbra'], failure:['laps','fall','ruin','frang','error'], memory:['memor','record','echo','vestig','script'], blood:['sangu','cruor','rubr'], dark:['nox','ater','tenebr','umbra'], light:['lux','clar','aur'], dream:['somn','vis','rever'], death:['mort','funer','cinis'], city:['urbs','civ','porta','forum'], sea:['mare','aqua','unda'], star:['astra','stella','cael'], iron:['ferr','aer'], fire:['ign','flam'], beast:['fer','besti']
  },
  Greek: {
    moon:['sel','mene','nyx','argyr','phos'], failure:['hamart','ptos','atele','klast'], memory:['mneme','anam','echo','gramm'], blood:['haem','eryth','phleb'], dark:['skot','nyx','melan'], light:['phos','leuk','aegl'], dream:['oneir','hypn'], death:['than','nekro','styg'], city:['polis','asty','pyl'], sea:['thal','pelag','hydor'], star:['astr','ouran'], iron:['sider','chalk'], fire:['pyr','phlog'], beast:['ther','zo']
  },
  Norse: {
    moon:['mani','natt','silfr','skug'], failure:['fall','brot','glapp','treg'], memory:['minn','saga','run','ekko'], blood:['blod','rauth','aar'], dark:['myrk','natt','skug'], light:['ljos','sol','bjart'], dream:['draum','svefn'], death:['hel','draug','na'], city:['gard','borg','vik'], sea:['sjo','brynn','fjord'], star:['stjar','himn'], iron:['jarn','stala'], fire:['eld','brand'], beast:['dyr','ulf']
  },
  Welsh: {
    moon:['lleuad','arian','nos','cysgod'], failure:['meth','cwymp','tor'], memory:['cof','cofi','adlais','llyfr'], blood:['gwaed','rhudd'], dark:['du','tywyll','nos'], light:['golau','gwyn','llachar'], dream:['breudd','hun'], death:['angau','marw'], city:['caer','tref','porth'], sea:['mor','aber','llanw'], star:['seren','awyr'], iron:['haearn'], fire:['tan','fflam'], beast:['bwyst','ci']
  },
  Sanskrit: {
    moon:['chandra','soma','indu','nisha'], failure:['pat','bhras','dosha','bhagna'], memory:['smriti','manas','shruti','lekh'], blood:['rakta','rudhira'], dark:['tamas','kala','nisha'], light:['jyoti','tejas','shukla'], dream:['svapna','nidra'], death:['mrtyu','shava'], city:['pura','nagara'], sea:['sagara','jala'], star:['tara','naksha'], iron:['ayas'], fire:['agni','jvala'], beast:['mrg','vyala']
  },
  'Japanese-inspired': {
    moon:['tsuki','getsu','yoi','kage'], failure:['aya','kuzu','ochi','ware'], memory:['omo','kioku','shirushi','uta'], blood:['chi','aka'], dark:['yami','kuro','kage'], light:['hikari','shiro','aka'], dream:['yume','nemu'], death:['shi','rei'], city:['machi','mura','jo'], sea:['umi','nami'], star:['hoshi','sora'], iron:['kane','tetsu'], fire:['hi','honoo'], beast:['kemono','inu']
  },
  'Hebrew-inspired': {
    moon:['yare','levan','lail','tzal'], failure:['naphal','shever','taah'], memory:['zakar','sefer','hed'], blood:['dam','adom'], dark:['choshek','lail','afel'], light:['or','zohar','lavan'], dream:['chalom','shen'], death:['mavet','reph'], city:['ir','shaar','migdal'], sea:['yam','gal'], star:['kokhav','shamay'], iron:['barzel'], fire:['esh','lahav'], beast:['chai','zeev']
  }
};
const NAME_FORGE_SUFFIXES = {
  person:['an','or','is','ael','eth','ion','ara','os','iel','en','wyn','us'],
  place:['hold','mere','gate','fall','watch','hollow','spire','rest','ford','reach','vault','port'],
  tavern:['& Lantern','& Thorn','House','Rest','Cup','Kettle','Anchor','Crown','Bell','Fox'],
  artifact:['brand','key','veil','crown','mirror','sigil','harp','codex','needle','ward'],
  monster:['maw','spawn','wight','fiend','crawler','shade','beast','husk','serpent','drake'],
  faction:['circle','covenant','compact','order','choir','way','league','society','hand','remnant']
};
const NAME_FORGE_TONE_PREFIXES = {
  subtle:['',''], ominous:['Black','Hollow','Grave','Dread','Ashen'], whimsical:['Bright','Merry','Odd','Copper','Winking'],
  'high fantasy':['Aurel','Eld','Myth','Star','High'], ancient:['Old','Elder','First','Prime','Dust'], scholarly:['Sage','Lex','Script','Archiv','Codex']
};
const NAME_FORGE_STYLE_LANGS = {
  Latin:['la'], Greek:['grc','el'], Norse:['non','is','no'], Welsh:['cy'], Sanskrit:['sa'],
  'Japanese-inspired':['ja'], 'Hebrew-inspired':['he','hbo']
};
const NAME_FORGE_LANG_LABELS = { la:'Latin', grc:'Ancient Greek', el:'Greek', non:'Old Norse', is:'Icelandic', no:'Norwegian', cy:'Welsh', sa:'Sanskrit', ja:'Japanese', he:'Hebrew', hbo:'Biblical Hebrew' };
const NAME_FORGE_TRANSLATE_CODES = { Latin:'la', Greek:'el', Norse:'no', Welsh:'cy', Sanskrit:'sa', 'Japanese-inspired':'ja', 'Hebrew-inspired':'he' };
const NAME_FORGE_LANG_HEADINGS = { Latin:['Latin'], Greek:['Greek','Ancient Greek'], Norse:['Old Norse','Norwegian','Icelandic'], Welsh:['Welsh'], Sanskrit:['Sanskrit'], 'Japanese-inspired':['Japanese'], 'Hebrew-inspired':['Hebrew','Biblical Hebrew'] };
const NAME_FORGE_NATIVE_STYLE_SUFFIXES = {
  Latin: { person:['ian','ius','ia','or','us'], place:['um','ium','a','or','is'] },
  Greek: { person:['ion','ios','ia','on','es'], place:['on','ion','polis','os'] },
  Norse: { person:['ar','ulf','vald','grim','ir'], place:['vik','gard','heim','fjord'] },
  Welsh: { person:['wyn','ion','eth','an','el'], place:['caer','mere','ddu','nant'] },
  Sanskrit: { person:['an','ar','indra','esh','ika'], place:['pura','nagar','van','giri'] },
  'Japanese-inspired': { person:['o','a','ro','shi','ka'], place:['mura','yama','gawa','hara','jo'] },
  'Hebrew-inspired': { person:['el','iel','iah','on','ar'], place:['im','on','ir','shaar'] }
};

// Semantic fallback layer. Some seeds are utilitarian English nouns; directly
// suffixing them creates weak results like Outposteth. These maps abstract the
// seed into usable naming concepts before phonetic mutation/templates are used.
const NAME_FORGE_CONCEPT_TAGS = {
  outpost:['frontier','watch','military','remote','fortified','expedition'], waystation:['frontier','travel','watch','remote'], station:['travel','watch','industry'], fort:['military','fortified','watch'], fortress:['military','fortified','watch'], camp:['frontier','expedition','remote'], encampment:['frontier','expedition','remote'], watchtower:['watch','fortified','military'], tower:['watch','high'],
  warehouse:['storage','industry','trade'], storehouse:['storage','trade'], depot:['storage','military','travel'], dock:['trade','water','travel'], harbor:['trade','water','travel'], tavern:['hospitality','travel'], inn:['hospitality','travel'], library:['scholarly','memory'], archive:['scholarly','memory'], temple:['sacred','ancient'], shrine:['sacred','ancient'], prison:['law','fortified','ominous'], jail:['law','fortified'], courthouse:['law','civic'], market:['trade','civic'], mine:['industry','underground'], sewer:['underground','ominous'], laboratory:['scholarly','industry'], workshop:['industry','craft'], gate:['threshold','fortified'], bridge:['threshold','travel']
};
const NAME_FORGE_CONCEPT_VOCAB = {
  frontier:['march','reach','border','edge','farpoint','northreach','lastlight'], watch:['watch','vigil','ward','sentinel','beacon','lookout','eyes'], military:['bastion','redoubt','fort','garrison','standard','shield','spear'], remote:['hollow','moor','waste','wild','heath','scar','fell'], fortified:['hold','wall','gate','keep','bulwark','rampart'], expedition:['trail','survey','claim','camp','relay','waymark'],
  travel:['road','way','crossing','relay','milestone','path','caravan'], industry:['forge','foundry','mill','works','gear','kiln','smoke'], storage:['vault','granary','cache','depot','cellar','lockhouse'], trade:['exchange','ledger','scale','coin','cargo','quay'], water:['tide','harbor','dock','reef','channel'], hospitality:['lantern','hearth','cup','rest','kettle','sign'], scholarly:['archive','script','codex','index','lumen','lectern'], memory:['echo','record','reliquary','remnant','page'], sacred:['altar','choir','vesper','sanctum','reliquary'], ancient:['elder','first','old','dust','prime'], law:['writ','codex','ward','chain','seal'], civic:['forum','square','hall','pillar','district'], underground:['deep','under','root','stone','chasm'], craft:['hammer','brass','needle','loom','wheel'], threshold:['gate','arch','passage','threshold','crossing'], ominous:['black','hollow','grave','ash','bone','wither'], high:['spire','crown','aerie','height']
};
const NAME_FORGE_THEME_VOCAB = {
  mirabilis:['vigil','sepulcher','marrow','ash','blackwatch','reliquary','ossuary','pale','dominion'], clara:['lumen','dream','archive','observatory','whisper','glass','somnian','silver'], spezzak:['brass','gear','relay','foundry','tinker','cog','smoke','station'], gojimasu:['lantern','vine','theatre','curfew','velvet','moonwine'], aequus:['root','bough','fern','mist','stag','grove'], luminix:['lumen','radiant','spirit','aureate','glimmer']
};
const NAME_FORGE_PLACE_TEMPLATES = [
  'The {adj} {noun}', '{adj} {noun}', '{noun} {root}', '{root} {noun}', 'Fort {root}', '{noun} of {root}', '{root}\'s {noun}', '{noun} {suffix}'
]; 
const NAME_FORGE_REAL_NAMES = {
  "Mixed": { given: [], family: [] },
  "Anglo-American": { given:['James','Mary','John','Patricia','Robert','Linda','Michael','Elizabeth','William','Barbara','David','Susan','Richard','Jessica','Joseph','Sarah','Thomas','Karen','Charles','Nancy','Margaret','George','Edward','Eleanor'], family:['Smith','Johnson','Williams','Brown','Jones','Miller','Davis','Wilson','Anderson','Thomas','Taylor','Moore','Martin','Jackson','Thompson','White','Harris','Clark','Lewis','Walker'] },
  "French": { given:['Jean','Marie','Pierre','Anne','Louis','Claire','Jacques','Sophie','Henri','Camille','Luc','Élise','Paul','Madeleine','Étienne','Julien','Colette','Margot','René','Lucie'], family:['Martin','Bernard','Dubois','Thomas','Robert','Richard','Petit','Durand','Leroy','Moreau','Simon','Laurent','Lefebvre','Michel','Garcia','David','Bertrand','Roux','Vincent','Fournier'] },
  "German": { given:['Hans','Anna','Karl','Maria','Friedrich','Greta','Johann','Lena','Heinrich','Clara','Otto','Marta','Wilhelm','Elsa','Lukas','Sofie','Franz','Ida','Emil','Helena'], family:['Müller','Schmidt','Schneider','Fischer','Weber','Meyer','Wagner','Becker','Hoffmann','Schäfer','Koch','Bauer','Richter','Klein','Wolf','Schröder','Neumann','Schwarz','Zimmermann','Braun'] },
  "Spanish": { given:['José','María','Juan','Carmen','Antonio','Isabel','Manuel','Lucía','Francisco','Pilar','Luis','Teresa','Miguel','Rosa','Javier','Elena','Carlos','Ana','Diego','Sofía'], family:['García','Rodríguez','González','Fernández','López','Martínez','Sánchez','Pérez','Gómez','Martín','Jiménez','Ruiz','Hernández','Díaz','Moreno','Muñoz','Álvarez','Romero','Alonso','Gutiérrez'] },
  "Italian": { given:['Giovanni','Maria','Giuseppe','Anna','Antonio','Lucia','Francesco','Rosa','Luigi','Giulia','Carlo','Elena','Marco','Sofia','Paolo','Teresa','Luca','Chiara','Matteo','Bianca'], family:['Rossi','Russo','Ferrari','Esposito','Bianchi','Romano','Colombo','Ricci','Marino','Greco','Bruno','Gallo','Conti','De Luca','Mancini','Costa','Giordano','Rizzo','Lombardi','Moretti'] },
  "Irish": { given:['Seán','Aoife','Cian','Niamh','Liam','Siobhán','Eoin','Maeve','Patrick','Brigid','Declan','Róisín','Finn','Aisling','Cormac','Orla','Conor','Gráinne','Ronan','Fiona'], family:['Murphy','Kelly','O\'Sullivan','Walsh','Smith','O\'Brien','Byrne','Ryan','O\'Connor','O\'Neill','O\'Reilly','Doyle','McCarthy','Gallagher','Doherty','Kennedy','Lynch','Murray','Quinn','Moore'] },
  "Welsh": { given:['Dafydd','Gwen','Rhys','Cerys','Owain','Megan','Gareth','Eleri','Iwan','Nia','Llywelyn','Bronwen','Emrys','Rhiannon','Aneurin','Seren','Caradog','Mair','Glyn','Lowri'], family:['Jones','Williams','Davies','Evans','Thomas','Roberts','Lewis','Hughes','Morgan','Griffiths','Edwards','Rees','Jenkins','Owen','Price','Phillips','Morris','Lloyd','Powell','Parry'] },
  "Norse/Icelandic": { given:['Erik','Astrid','Leif','Ingrid','Sven','Freya','Bjorn','Sigrid','Olaf','Karin','Harald','Runa','Magnus','Liv','Torsten','Solveig','Nils','Eira','Sten','Alva'], family:['Andersen','Johansen','Karlsson','Nilsson','Eriksson','Hansen','Olsen','Larsen','Svensson','Pettersen','Berg','Lund','Haugen','Dahl','Nygård','Lindberg','Solberg','Holm','Vik','Aas'] },
  "Greek": { given:['Nikos','Eleni','Giorgos','Maria','Kostas','Sophia','Dimitris','Anna','Andreas','Katerina','Yannis','Irene','Petros','Alexandra','Stavros','Theodora','Christos','Calliope','Manolis','Despina'], family:['Papadopoulos','Georgiou','Nikolaou','Dimitriou','Ioannou','Pappas','Vasileiou','Christou','Kostas','Angelopoulos','Antoniou','Athanasiou','Economou','Raptis','Karagiannis','Makris','Sarris','Lambros','Mylonas','Zervas'] },
  "Japanese": { given:['Haruto','Yui','Sota','Aoi','Ren','Sakura','Yuto','Hina','Daiki','Mei','Kaito','Rin','Takumi','Yuna','Akira','Hana','Riku','Mio','Kenji','Emi'], family:['Sato','Suzuki','Takahashi','Tanaka','Watanabe','Ito','Yamamoto','Nakamura','Kobayashi','Kato','Yoshida','Yamada','Sasaki','Yamaguchi','Matsumoto','Inoue','Kimura','Hayashi','Shimizu','Mori'] },
  "Arabic": { given:['Omar','Aisha','Ali','Fatima','Hassan','Layla','Yusuf','Mariam','Karim','Nadia','Samir','Amira','Ibrahim','Salma','Tariq','Hana','Zayd','Leila','Nabil','Rania'], family:['Khan','Ahmed','Ali','Hassan','Hussein','Ibrahim','Saleh','Mansour','Nasser','Abdullah','Rahman','Fahmy','Farouk','Masri','Hakim','Qureshi','Sabbagh','Najjar','Khalil','Saad'] },
  "Hebrew": { given:['David','Miriam','Ari','Leah','Noam','Yael','Eitan','Tamar','Yonatan','Rivka','Moshe','Shira','Daniel','Aviva','Eli','Naomi','Yosef','Hannah','Oren','Dina'], family:['Cohen','Levi','Mizrahi','Peretz','Biton','Dahan','Avraham','Friedman','Katz','Malka','Azoulay','Ben-David','Rosenberg','Shapira','Goldberg','Weiss','Harel','Barak','Dayan','Segal'] },
  "Indian/Sanskrit": { given:['Arjun','Priya','Rohan','Ananya','Vikram','Kavya','Amit','Meera','Rahul','Lakshmi','Sanjay','Isha','Dev','Nisha','Kiran','Pooja','Manoj','Asha','Ravi','Leela'], family:['Sharma','Verma','Patel','Gupta','Singh','Kumar','Das','Rao','Mehta','Nair','Iyer','Chopra','Joshi','Reddy','Agarwal','Banerjee','Malhotra','Kapoor','Pillai','Menon'] },
  "Chinese": { given:['Wei','Fang','Ming','Li','Jun','Mei','Lei','Yan','Tao','Hua','Qiang','Jing','Chen','Lan','Bo','Xiu','Hao','Min','Yuan','Ling'], family:['Wang','Li','Zhang','Liu','Chen','Yang','Huang','Zhao','Wu','Zhou','Xu','Sun','Ma','Zhu','Hu','Guo','He','Gao','Lin','Luo'] }
};

function _nfConceptTagsForWords(words) {
  const tags = [];
  const seen = new Set();
  (words || []).forEach(w => {
    const key = _nfCleanRoot(w);
    Object.keys(NAME_FORGE_CONCEPT_TAGS).forEach(k => {
      if (key === k || (key.length >= 5 && k.includes(key)) || (k.length >= 5 && key.includes(k))) {
        NAME_FORGE_CONCEPT_TAGS[k].forEach(t => { if (!seen.has(t)) { seen.add(t); tags.push(t); } });
      }
    });
  });
  return tags;
}
function _nfThemeWordsFromSeeds(words) {
  const out = [];
  const seen = new Set();
  (words || []).forEach(w => {
    const key = _nfCleanRoot(w);
    Object.keys(NAME_FORGE_THEME_VOCAB).forEach(k => {
      if (key === k || key.includes(k) || k.includes(key)) {
        NAME_FORGE_THEME_VOCAB[k].forEach(v => { if (!seen.has(v)) { seen.add(v); out.push(v); } });
      }
    });
  });
  return out;
}
function _nfConceptParts(seedWords, type, tone) {
  const tags = _nfConceptTagsForWords(seedWords);
  const theme = _nfThemeWordsFromSeeds(seedWords);
  const words = [];
  tags.forEach(t => (NAME_FORGE_CONCEPT_VOCAB[t] || []).forEach(v => words.push(v)));
  theme.forEach(v => words.push(v));
  if (tone && NAME_FORGE_CONCEPT_VOCAB[tone]) NAME_FORGE_CONCEPT_VOCAB[tone].forEach(v => words.push(v));
  const seen = new Set();
  return words.map(w => _nfCleanRoot(w)).filter(w => w && !seen.has(w) && seen.add(w)).map(root => ({ root, source:'conceptual root' }));
}
function _nfSeedLiteralCount(name, seedWords) {
  const n = _nfCleanRoot(name);
  return (seedWords || []).some(w => { const k = _nfCleanRoot(w); return k && k.length >= 4 && n.includes(k); }) ? 1 : 0;
}
function _nfBuildConceptualPlaceName(parts, tone, style) {
  const concepts = parts.filter(p => p && /conceptual root|theme root/.test(p.source || ''));
  if (!concepts.length) return '';
  const suffixes = NAME_FORGE_SUFFIXES.place;
  const prefixes = (NAME_FORGE_TONE_PREFIXES[tone] || NAME_FORGE_TONE_PREFIXES.subtle).filter(Boolean);
  const noun = _nfTitle(_nfPick(concepts).root);
  const adjPool = prefixes.length ? prefixes : ['Far','Iron','Hollow','High','Old','Pale','Last','Silver','Cinder'];
  const adj = _nfPick(adjPool);
  let rootPart = _nfPick(parts.filter(p => !/conceptual root/.test(p.source || '')) || concepts);
  if (!rootPart) rootPart = _nfPick(concepts);
  const root = _nfTitle(_nfMutate(rootPart.root || rootPart, style, { preserve:/conceptual root/.test(rootPart.source || '') }));
  const suffix = _nfTitle(_nfPick(suffixes));
  const template = _nfPick(NAME_FORGE_PLACE_TEMPLATES);
  return template.replace('{adj}', adj).replace('{noun}', noun).replace('{root}', root).replace('{suffix}', suffix).replace(/\s+/g, ' ').trim();
}

function renderNameForgeLauncher(node) {
  // Kept as a no-op compatibility hook. The launcher now lives directly
  // beneath the side-panel title, wired by updateNameForgeTitleButton().
  return '';
}
function updateNameForgeTitleButton(node) {
  if (!spNameForgeTitleBtn) return;
  if (!node || (node.type !== 'npc' && node.type !== 'scene')) {
    spNameForgeTitleBtn.style.display = 'none';
    spNameForgeTitleBtn.onclick = null;
    return;
  }
  const target = node.type === 'npc' ? 'name' : 'location';
  spNameForgeTitleBtn.textContent = node.type === 'npc' ? '⚒ Forge NPC Name' : '⚒ Forge Scene Name';
  spNameForgeTitleBtn.style.display = '';
  spNameForgeTitleBtn.onclick = () => openNameForge(target);
}
function getOpenNodeForNameForge() {
  if (!openNodeId) return null;
  if (typeof openNodeId === 'string' && openNodeId.startsWith('__frame__')) return spOpenFrameNode || null;
  return state.nodes.get(openNodeId) || null;
}
function openNameForge(targetKey) {
  if (typeof commitOpenNodeFromForm === 'function') commitOpenNodeFromForm();
  const node = getOpenNodeForNameForge();
  if (!node || (node.type !== 'npc' && node.type !== 'scene')) return;
  nameForgeCtx = {
    nodeId: node.id,
    frame: (typeof openNodeId === 'string' && openNodeId.startsWith('__frame__')),
    targetKey: targetKey || (node.type === 'npc' ? 'name' : 'location'),
    nodeType: node.type,
  };
  const title = node.title || '';
  const f = node.fields || {};
  const seeds = node.type === 'npc'
    ? [f.name, f.ancestry, f.occupation, f.motivations, f.pitfalls, title].filter(Boolean).join(', ')
    : [f.location, f.area_type, f.description, f.hazard, title].filter(Boolean).join(', ');
  document.getElementById('nf-seeds').value = seeds;
  document.getElementById('nf-type').value = node.type === 'npc' ? 'person' : 'place';
  const modal = document.getElementById('name-forge-modal');
  document.body.classList.add('name-forge-open');
  if (modal) modal.classList.add('open');
  populateNameForgeCultureSelect();
  setNameForgeTab('seed');
  updateNameForgeModeUi();
  renderNameForgeRootChips();
  renderNameForgeCollections();
  generateNameForgeResults();
}
function closeNameForge() {
  const modal = document.getElementById('name-forge-modal');
  if (modal) modal.classList.remove('open');
  document.body.classList.remove('name-forge-open');
}
function clearNameForgeInputs() {
  ['nf-seeds','nf-pasted'].forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
  nameForgeFetchedRoots = [];
  nameForgePinnedRoots = new Set();
  renderNameForgeRootChips();
  generateNameForgeResults();
}
function _nfWords(text) {
  return String(text || '').toLowerCase().split(/[^a-zA-ZÀ-ž]+/).map(w => w.trim()).filter(w => w.length > 1);
}
function _nfTitle(s) {
  return String(s || '').split(/([ '\-])/).map(part => /^[a-z]/i.test(part) ? part.charAt(0).toUpperCase() + part.slice(1) : part).join('');
}
function _nfCleanRoot(w) {
  return String(w || '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z]/gi,'')
    .replace(/[aeiou]{3,}/g,'a')
    .slice(0,16);
}
function _nfDisplayRoot(r) {
  const base = r && (r.display || r.root) ? String(r.display || r.root) : String(r || '');
  return base.replace(/^[-'\s]+|[-'\s]+$/g, '').slice(0, 28);
}
function _nfMutate(root, style, opts = {}) {
  let r = _nfCleanRoot(root);
  if (!r) return '';
  const preserve = !!opts.preserve;
  const swaps = style === 'Norse' ? [['c','k'],['v','f'],['y','i']]
    : style === 'Greek' ? [['c','k'],['f','ph'],['i','y']]
    : style === 'Welsh' ? [['v','f'],['k','c'],['x','cs']]
    : style === 'Japanese-inspired' ? [['l','r'],['v','b'],['th','s'],['tu','tsu'],['si','shi']]
    : style === 'Hebrew-inspired' ? [['v','w'],['c','k'],['ph','f']]
    : [['q','k'],['x','ks']];
  const rate = preserve ? 0.12 : 0.35;
  swaps.forEach(([a,b]) => { if (Math.random() < rate) r = r.replaceAll(a,b); });
  if (!preserve && r.length > 4 && Math.random() < 0.28) r = r.slice(0, Math.max(3, r.length - 1));
  return r;
}
function _nfPick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
function _nfRootsForSeed(seed, styles) {
  const out = [];
  const key = _nfCleanRoot(seed);
  styles.forEach(style => {
    const table = NAME_FORGE_ROOTS[style] || {};
    Object.keys(table).forEach(k => {
      if (key === k || k.includes(key) || key.includes(k)) out.push(...table[k]);
    });
  });
  return out;
}

function _nfStyleLangs(style) {
  if (style === 'Mixed') return Object.values(NAME_FORGE_STYLE_LANGS).flat();
  return NAME_FORGE_STYLE_LANGS[style] || [];
}
function _nfExtractFragments(word) {
  const w = _nfCleanRoot(word);
  if (!w || w.length < 3) return [];
  const out = new Set([w]);
  ['in','un','im','il','ir','re','de','con','com','sub','super','anti','pre','post'].forEach(pref => {
    if (w.startsWith(pref) && w.length - pref.length >= 4) out.add(w.slice(pref.length));
  });
  ['us','um','is','a','ae','os','on','ion','ium','or','er','ar','en','eth','el','an'].forEach(suf => {
    if (w.endsWith(suf) && w.length - suf.length >= 4) out.add(w.slice(0, -suf.length));
  });
  if (w.length >= 7) {
    out.add(w.slice(0, Math.min(6, w.length)));
    out.add(w.slice(Math.max(0, w.length - 6)));
  }
  return Array.from(out).filter(x => x.length >= 3);
}

function _nfTargetLangCode(style) {
  if (style === 'Mixed') return 'la';
  return NAME_FORGE_TRANSLATE_CODES[style] || (_nfStyleLangs(style)[0] || 'la');
}
function _nfStripHtml(text) {
  const div = document.createElement('div');
  div.innerHTML = String(text || '');
  return (div.textContent || div.innerText || '').trim();
}
async function _nfFetchMyMemory(seed, targetLang) {
  const url = 'https://api.mymemory.translated.net/get?q=' + encodeURIComponent(seed) + '&langpair=en|' + encodeURIComponent(targetLang);
  const res = await fetch(url);
  if (!res.ok) throw new Error('MyMemory HTTP ' + res.status);
  const data = await res.json();
  const out = [];
  const add = (txt, source) => {
    txt = _nfStripHtml(txt || '').trim();
    if (!txt || /^query exception/i.test(txt)) return;
    out.push({ text: txt, source });
  };
  if (data && data.responseData) add(data.responseData.translatedText, 'machine translation');
  (data && data.matches || []).slice(0, 12).forEach(m => {
    if (!m) return;
    if (m.translation) add(m.translation, 'translation memory');
    if (m.segment && String(m.segment).toLowerCase() !== String(seed).toLowerCase()) add(m.segment, 'translation memory source');
  });
  const seen = new Set();
  return out.filter(x => { const key = x.text.toLowerCase(); if (seen.has(key)) return false; seen.add(key); return true; });
}
function _nfRomanizeJapanese(text) {
  let s = String(text || '').trim();
  const overrides = { 'こんにちは':'konnichiwa', 'こんにちわ':'konnichiwa', '今日は':'konnichiwa', 'こんばんは':'konbanwa', 'ありがとう':'arigatou', 'さようなら':'sayounara' };
  if (overrides[s]) return overrides[s];
  s = s.replace(/[\u30a1-\u30f6]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0x60));
  const digraphs = { 'きゃ':'kya','きゅ':'kyu','きょ':'kyo','しゃ':'sha','しゅ':'shu','しょ':'sho','ちゃ':'cha','ちゅ':'chu','ちょ':'cho','にゃ':'nya','にゅ':'nyu','にょ':'nyo','ひゃ':'hya','ひゅ':'hyu','ひょ':'hyo','みゃ':'mya','みゅ':'myu','みょ':'myo','りゃ':'rya','りゅ':'ryu','りょ':'ryo','ぎゃ':'gya','ぎゅ':'gyu','ぎょ':'gyo','じゃ':'ja','じゅ':'ju','じょ':'jo','びゃ':'bya','びゅ':'byu','びょ':'byo','ぴゃ':'pya','ぴゅ':'pyu','ぴょ':'pyo' };
  const kana = { 'あ':'a','い':'i','う':'u','え':'e','お':'o','か':'ka','き':'ki','く':'ku','け':'ke','こ':'ko','さ':'sa','し':'shi','す':'su','せ':'se','そ':'so','た':'ta','ち':'chi','つ':'tsu','て':'te','と':'to','な':'na','に':'ni','ぬ':'nu','ね':'ne','の':'no','は':'ha','ひ':'hi','ふ':'fu','へ':'he','ほ':'ho','ま':'ma','み':'mi','む':'mu','め':'me','も':'mo','や':'ya','ゆ':'yu','よ':'yo','ら':'ra','り':'ri','る':'ru','れ':'re','ろ':'ro','わ':'wa','を':'o','ん':'n','が':'ga','ぎ':'gi','ぐ':'gu','げ':'ge','ご':'go','ざ':'za','じ':'ji','ず':'zu','ぜ':'ze','ぞ':'zo','だ':'da','ぢ':'ji','づ':'zu','で':'de','ど':'do','ば':'ba','び':'bi','ぶ':'bu','べ':'be','ぼ':'bo','ぱ':'pa','ぴ':'pi','ぷ':'pu','ぺ':'pe','ぽ':'po','ー':'','っ':'' };
  let out = '';
  for (let i=0; i<s.length; i++) {
    const two = s.slice(i, i+2);
    if (digraphs[two]) { out += digraphs[two]; i++; continue; }
    if (s[i] === 'っ' && i + 1 < s.length) { const next = digraphs[s.slice(i+1, i+3)] || kana[s[i+1]] || ''; if (next) out += next[0]; continue; }
    out += kana[s[i]] || (/[a-z0-9]/i.test(s[i]) ? s[i] : ' ');
  }
  return out.replace(/\s+/g, ' ').trim();
}
function _nfFormsFromTranslatedText(text, lang, source) {
  const forms = [];
  const add = (root, src, display) => { const clean = _nfCleanRoot(root); if (clean && clean.length >= 2) forms.push({ root: clean, lang, source: src || source || 'translation', display: display || root }); };
  const raw = String(text || '').trim();
  if (!raw) return forms;
  if (lang === 'ja') { const roman = _nfRomanizeJapanese(raw); if (roman) add(roman, 'romanized translation', raw + ' / ' + roman); }
  const splitter = new RegExp('[;,/()\\[\\]\\n]+|\\s+or\\s+|\\s+and\\s+', 'i');
  raw.split(splitter).map(x => x.trim()).filter(Boolean).forEach(part => { add(part, source || 'translation', part); if (lang === 'ja') { const roman = _nfRomanizeJapanese(part); if (roman && roman !== part) add(roman, 'romanized translation', part + ' / ' + roman); } });
  return forms;
}
function _nfLanguageSection(wikitext, style) {
  const headings = NAME_FORGE_LANG_HEADINGS[style] || [];
  if (!headings.length) return String(wikitext || '');
  const text = String(wikitext || '');
  for (const h of headings) {
    const esc = h.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp('(^|\\n)==\\s*' + esc + '\\s*==\\n([\\s\\S]*?)(?=\\n==[^=]|$)', 'i');
    const m = text.match(re);
    if (m) return m[2];
  }
  return text;
}
function _nfParseTargetLanguageExpansion(wikitext, style, lang) {
  const roots = [];
  const seen = new Set();
  const add = (root, source, display) => {
    const clean = _nfCleanRoot(root);
    if (!clean || clean.length < 3 || clean.length > 24) return;
    const key = clean + '|' + source;
    if (!seen.has(key)) { seen.add(key); roots.push({ root: clean, lang, source, display: display || root }); }
    _nfExtractFragments(clean).forEach(frag => { if (frag === clean) return; const fkey = frag + '|fragment'; if (!seen.has(fkey)) { seen.add(fkey); roots.push({ root: frag, lang, source:'fragment', display:frag }); } });
  };
  const sec = _nfLanguageSection(wikitext, style);
  const useful = sec.split(/\n===+/).filter(x => /Synonyms|Related terms|Derived terms|Descendants|Alternative forms|Etymology|Coordinate terms|Hypernyms|Hyponyms/i.test(x)).join('\n');
  const link = /\[\[([^\]|#]+)(?:#[^\]|]+)?(?:\|([^\]]+))?\]\]/g;
  let m;
  while ((m = link.exec(useful))) add(m[2] || m[1], 'target-language related', m[2] || m[1]);
  const tpl = /\{\{(?:l|m|link|alter|alt)\|([^|}]+)\|([^|}]+)(?:\|tr=([^|}]+))?[^}]*\}\}/g;
  while ((m = tpl.exec(useful))) { const tLang = (m[1] || '').trim(); if (lang && tLang && tLang !== lang) continue; add(m[3] || m[2], m[3] ? 'romanized related' : 'target-language related', m[2]); }
  return roots;
}

function _nfParseWiktionaryWikitext(wikitext, langCodes) {
  const roots = [];
  const seen = new Set();
  const wanted = new Set(langCodes || []);
  const add = (root, lang, source, display) => {
    const clean = _nfCleanRoot(root);
    if (!clean || clean.length < 3 || clean.length > 24) return;
    const key = `${clean}|${lang || ''}|${source || ''}`;
    if (!seen.has(key)) {
      seen.add(key);
      roots.push({ root: clean, lang: lang || '', source: source || 'wiktionary', display: display || root });
    }
    _nfExtractFragments(clean).forEach(frag => {
      if (frag === clean) return;
      const fkey = `${frag}|${lang || ''}|fragment`;
      if (!seen.has(fkey)) { seen.add(fkey); roots.push({ root: frag, lang: lang || '', source: 'fragment', display: frag }); }
    });
  };
  const tpl = /\{\{t[+\-]?(?:-check)?\|([^|}]+)\|([^}]+?)\}\}/g;
  let m;
  while ((m = tpl.exec(wikitext || ''))) {
    const lang = (m[1] || '').trim();
    if (wanted.size && !wanted.has(lang)) continue;
    const params = String(m[2] || '').split('|');
    const nativeForm = (params[0] || '').trim();
    const trParam = params.find(p => /^tr=/.test(p));
    const roman = trParam ? trParam.replace(/^tr=/, '').trim() : '';
    add(roman || nativeForm, lang, roman ? 'romanized translation' : 'translation', nativeForm && roman ? `${nativeForm} / ${roman}` : (roman || nativeForm));
  }
  const sectionish = String(wikitext || '').split(/\n==+/).filter(sec => /Etymology|Derived terms|Related terms|Descendants|Synonyms/i.test(sec)).join('\n');
  const link = /\[\[([^\]|#]+)(?:#[^\]|]+)?(?:\|([^\]]+))?\]\]/g;
  while ((m = link.exec(sectionish))) add(m[2] || m[1], '', 'related', m[2] || m[1]);
  return roots;
}
async function _nfFetchWiktionaryPage(seed) {
  const url = 'https://en.wiktionary.org/w/api.php?action=parse&format=json&origin=*&prop=wikitext&page=' + encodeURIComponent(seed);
  const res = await fetch(url);
  if (!res.ok) throw new Error('Wiktionary HTTP ' + res.status);
  const data = await res.json();
  if (data && data.error) throw new Error(data.error.info || data.error.code || 'Wiktionary lookup failed');
  return data && data.parse && data.parse.wikitext && data.parse.wikitext['*'] ? data.parse.wikitext['*'] : '';
}
function renderNameForgeRootChips() {
  const el = document.getElementById('name-forge-root-chips');
  if (!el) return;
  const all = [];
  const seen = new Set();
  nameForgeFetchedRoots.forEach(r => {
    if (!r || !r.root) return;
    const key = r.root.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key); all.push(r);
  });
  if (!all.length) { el.innerHTML = '<span class="name-forge-empty">Fetch translations or add seed words.</span>'; return; }
  el.innerHTML = all.slice(0, 80).map(r => {
    const pinned = nameForgePinnedRoots.has(r.root);
    const label = [r.lang ? (NAME_FORGE_LANG_LABELS[r.lang] || r.lang) : '', r.source || ''].filter(Boolean).join(' • ');
    return `<button class="name-forge-chip${pinned ? ' pinned' : ''}" type="button" data-nf-root-chip="${escAttr(r.root)}" title="${escAttr(label || '')}">${escHtml(_nfDisplayRoot(r))}</button>`;
  }).join('');
  el.querySelectorAll('[data-nf-root-chip]').forEach(btn => btn.addEventListener('click', () => {
    const root = btn.dataset.nfRootChip;
    if (nameForgePinnedRoots.has(root)) nameForgePinnedRoots.delete(root); else nameForgePinnedRoots.add(root);
    renderNameForgeRootChips();
    generateNameForgeResults();
  }));
}
async function fetchNameForgeRoots() {
  const status = document.getElementById('name-forge-root-status');
  const styleEl = document.getElementById('nf-style');
  const style = styleEl ? styleEl.value : 'Mixed';
  const seeds = _nfWords((document.getElementById('nf-seeds') || {}).value || '').slice(0, 8);
  if (!seeds.length) { if (status) { status.className = 'error'; status.textContent = 'Add at least one seed word first.'; } return; }
  if (style === 'Mixed') { if (status) { status.className = 'error'; status.textContent = 'Choose a specific flavor/style before fetching translations.'; } return; }
  const targetLang = _nfTargetLangCode(style);
  if (status) { status.className = ''; status.textContent = `Translating seed words into ${style}, then expanding target-language forms…`; }
  nameForgeFetchedRoots = [];
  nameForgePinnedRoots = new Set();
  const found = [];
  let failures = 0;
  for (const seed of seeds) {
    try {
      const translated = await _nfFetchMyMemory(seed, targetLang);
      translated.forEach(t => found.push(..._nfFormsFromTranslatedText(t.text, targetLang, t.source).map(r => ({ ...r, seed }))));
      const expansionBases = translated.map(t => t.text).slice(0, 6);
      for (const base of expansionBases) {
        const displayRoots = _nfFormsFromTranslatedText(base, targetLang, 'translation').slice(0, 3);
        for (const dr of displayRoots) {
          try {
            const wt = await _nfFetchWiktionaryPage(dr.display || dr.root);
            found.push(..._nfParseTargetLanguageExpansion(wt, style, targetLang).map(r => ({ ...r, seed })));
          } catch (inner) {}
        }
      }
      try {
        const wtSeed = await _nfFetchWiktionaryPage(seed);
        found.push(..._nfParseWiktionaryWikitext(wtSeed, _nfStyleLangs(style)).map(r => ({ ...r, seed, source: (r.source || 'wiktionary translation') })));
      } catch (inner) {}
    } catch (err) { failures++; console.warn('Name Forge translation expansion failed:', seed, err); }
  }
  const byKey = new Map();
  found.forEach(r => { if (r && r.root) byKey.set(`${r.root.toLowerCase()}|${r.lang || ''}|${r.source || ''}`, r); });
  nameForgeFetchedRoots = Array.from(byKey.values());
  renderNameForgeRootChips();
  if (status) {
    status.className = nameForgeFetchedRoots.length ? 'good' : 'error';
    status.textContent = nameForgeFetchedRoots.length ? `Fetched ${nameForgeFetchedRoots.length} translated/expanded forms for ${style}. Click chips to pin/emphasize them.` : `No translated/expanded forms found for ${style}${failures ? ' (some lookups failed)' : ''}. Local root tables and fallback corpus still work.`;
  }
  generateNameForgeResults();
}
function buildNameForgeName(parts, type, tone, style) {
  if (type === 'place' && Math.random() < 0.72) {
    const conceptual = _nfBuildConceptualPlaceName(parts, tone, style);
    if (conceptual) return conceptual;
  }
  const suffixes = NAME_FORGE_SUFFIXES[type] || NAME_FORGE_SUFFIXES.person;
  const nativeSuf = (NAME_FORGE_NATIVE_STYLE_SUFFIXES[style] && (NAME_FORGE_NATIVE_STYLE_SUFFIXES[style][type] || NAME_FORGE_NATIVE_STYLE_SUFFIXES[style].person)) || suffixes;
  const prefixes = NAME_FORGE_TONE_PREFIXES[tone] || NAME_FORGE_TONE_PREFIXES.subtle;
  const pa = _nfPick(parts);
  const pb = _nfPick(parts);
  const a = _nfMutate(pa.root || pa, style, { preserve: pa.source && /translation/.test(pa.source) });
  const b = _nfMutate(pb.root || pb, style, { preserve: pb.source && /translation/.test(pb.source) });
  const suf = _nfPick(Math.random() < 0.65 ? nativeSuf : suffixes);
  const pref = _nfPick(prefixes);
  let core;
  const pattern = Math.floor(Math.random() * 8);
  if (type === 'tavern') {
    core = Math.random() < 0.5 ? `The ${_nfTitle(a)} ${suf}` : `The ${_nfTitle(a)} ${suf} ${_nfTitle(b)}`;
  } else if (['faction','artifact','monster'].includes(type)) {
    core = pattern < 3 ? `${_nfTitle(a)}${_nfTitle(b)} ${_nfTitle(suf)}`
      : pattern < 6 ? `${pref ? pref + ' ' : ''}${_nfTitle(a)} ${_nfTitle(suf)}`
      : `${_nfTitle(a)}${_nfTitle(suf)}`;
  } else if (type === 'place') {
    core = pattern < 4 ? `${_nfTitle(a)}${_nfTitle(suf)}` : `${pref ? pref + ' ' : ''}${_nfTitle(a)} ${_nfTitle(suf)}`;
  } else {
    core = pattern < 5 ? `${_nfTitle(a)}${suf}` : `${_nfTitle(a)} ${_nfTitle(b)}${suf}`;
  }
  return core.replace(/\s+/g,' ').trim();
}
function getNameForgeMode() {
  const el = document.getElementById('nf-mode');
  return el ? el.value : 'forge';
}
function populateNameForgeCultureSelect() {
  const sel = document.getElementById('nf-culture');
  if (!sel || sel.dataset.populated === '1') return;
  sel.innerHTML = Object.keys(NAME_FORGE_REAL_NAMES).map(k => `<option value="${escAttr(k)}">${escHtml(k)}</option>`).join('');
  sel.dataset.populated = '1';
}
function getActiveNameForgeTab() {
  const active = document.querySelector('.name-forge-tab.active');
  return active ? (active.dataset.nfTab || 'seed') : 'seed';
}
function setNameForgeTab(tab) {
  tab = tab || 'seed';
  if (!['seed','real','collections'].includes(tab)) tab = 'seed';
  document.querySelectorAll('.name-forge-tab').forEach(btn => {
    const on = btn.dataset.nfTab === tab;
    btn.classList.toggle('active', on);
    btn.setAttribute('aria-selected', on ? 'true' : 'false');
  });
  document.querySelectorAll('.name-forge-tab-panel').forEach(panel => {
    panel.classList.toggle('active', panel.id === 'nf-tab-' + tab);
  });
  const mode = document.getElementById('nf-mode');
  if (mode && tab !== 'collections') mode.value = tab === 'real' ? 'real' : 'forge';
  const resultsPanel = document.getElementById('name-forge-results-panel');
  if (resultsPanel) resultsPanel.style.display = tab === 'collections' ? 'none' : '';
  if (tab === 'real') populateNameForgeCultureSelect();
  if (tab === 'collections') renderNameForgeCollections();
}
function updateNameForgeModeUi() {
  populateNameForgeCultureSelect();
  const tab = getActiveNameForgeTab();
  const mode = getNameForgeMode();
  if (tab !== 'collections') setNameForgeTab(mode === 'real' ? 'real' : 'seed');
}
function _nfShuffle(arr) {
  const out = (arr || []).slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
function _nfRealPoolForCulture(culture) {
  const all = NAME_FORGE_REAL_NAMES || {};
  if (culture && culture !== 'Mixed' && all[culture]) return all[culture];
  const given = [], family = [];
  Object.keys(all).forEach(k => { if (k !== 'Mixed') { given.push(...(all[k].given || [])); family.push(...(all[k].family || [])); } });
  return { given, family };
}
function generateNameForgeRealWorldResults() {
  const culture = (document.getElementById('nf-culture') || {}).value || 'Mixed';
  const pool = _nfRealPoolForCulture(culture);
  const given = _nfShuffle(pool.given || []);
  const family = _nfShuffle(pool.family || []);
  const seen = new Set();
  const results = [];
  let guard = 0;
  while (results.length < 20 && guard++ < 300) {
    const g = given[guard % Math.max(1, given.length)] || _nfPick(pool.given || ['Alex']);
    const f = family[(guard * 7) % Math.max(1, family.length)] || _nfPick(pool.family || ['Vale']);
    const name = `${g} ${f}`.replace(/\s+/g, ' ').trim();
    const key = name.toLowerCase();
    if (!seen.has(key)) { seen.add(key); results.push(name); }
  }
  nameForgeLast = results;
  renderNameForgeResults();
}
function generateNameForgeResults() {
  updateNameForgeModeUi();
  if (getNameForgeMode() === 'real') return generateNameForgeRealWorldResults();
  const styleSel = document.getElementById('nf-style');
  const typeSel = document.getElementById('nf-type');
  const toneSel = document.getElementById('nf-tone');
  const countEl = document.getElementById('nf-count');
  const style = styleSel ? styleSel.value : 'Mixed';
  const type = typeSel ? typeSel.value : 'person';
  const tone = toneSel ? toneSel.value : 'subtle';
  const count = Math.max(3, Math.min(24, parseInt(countEl && countEl.value, 10) || 10));
  const seedWords = _nfWords((document.getElementById('nf-seeds') || {}).value || '');
  const pastedWords = _nfWords((document.getElementById('nf-pasted') || {}).value || '').filter(w => w.length <= 18);
  const styles = style === 'Mixed' ? Object.keys(NAME_FORGE_ROOTS) : [style];
  let parts = [];
  parts.push(..._nfConceptParts(seedWords, type, tone));
  const wantedLangs = new Set(_nfStyleLangs(style));
  const hasFetched = nameForgeFetchedRoots && nameForgeFetchedRoots.length;
  if (!hasFetched) seedWords.forEach(w => { parts.push(..._nfRootsForSeed(w, styles).map(root => ({ root, source:'local root' }))); });
  nameForgeFetchedRoots.forEach(r => {
    if (!r || !r.root) return;
    const src = r.source || '';
    const weight = (r.lang && wantedLangs.has(r.lang) && /romanized translation|machine translation|translation memory/.test(src)) ? 8
      : (r.lang && wantedLangs.has(r.lang) && /related/.test(src) ? 5
      : (/translation/.test(src) ? 4 : 2));
    for (let i = 0; i < weight; i++) parts.push(r);
  });
  pastedWords.slice(0, 60).forEach(w => parts.push(..._nfExtractFragments(w).map(root => ({ root, source:'manual corpus' }))));
  // Pinned chips are intentionally over-weighted so selected native forms
  // stay inside generated names, e.g. konnichiwa → Konnichiwan / Konnichimura.
  nameForgePinnedRoots.forEach(r => { parts.push({ root:r, source:'pinned translation' }, { root:r, source:'pinned translation' }, { root:r, source:'pinned translation' }); });
  if (!parts.length) parts = ['moon','memory','shadow','gate','ember','thorn'].flatMap(w => _nfRootsForSeed(w, styles)).map(root => ({ root, source:'fallback' }));
  if (!parts.length) parts = ['vigil','bastion','hollow','ember','thorn','gate','silver','ash'].map(root => ({ root, source:'fallback concept' }));
  parts = parts.map(p => ({ ...p, root:_nfCleanRoot(p.root || p) })).filter(p => p.root);
  const seen = new Set();
  const results = [];
  let literalKept = 0;
  const literalLimit = Math.max(1, Math.floor(count * 0.4));
  let guard = 0;
  while (results.length < count && guard++ < count * 18) {
    const name = buildNameForgeName(parts, type, tone, _nfPick(styles));
    const key = name.toLowerCase();
    const hasSeedLiteral = _nfSeedLiteralCount(name, seedWords);
    if (hasSeedLiteral && literalKept >= literalLimit && guard < count * 14) continue;
    if (!seen.has(key) && name.length > 2) {
      seen.add(key);
      if (hasSeedLiteral) literalKept++;
      results.push(name);
    }
  }
  nameForgeLast = results;
  renderNameForgeResults();
}
function renderNameForgeResults() {
  const el = document.getElementById('name-forge-results');
  if (!el) return;
  if (!nameForgeLast.length) {
    el.innerHTML = '<div class="name-forge-empty">No names generated yet.</div>';
    return;
  }
  const useLabel = nameForgeCtx && nameForgeCtx.nodeType === 'scene' ? 'Use for Scene' : 'Use for NPC';
  const subLabel = getNameForgeMode() === 'real' ? 'real-world list result' : 'root-forged result';
  el.innerHTML = nameForgeLast.map((name, idx) => `
    <div class="name-forge-result">
      <div><div class="name-forge-name">${escHtml(name)}</div><div class="name-forge-sub">${escHtml(subLabel)} ${idx + 1}</div></div>
      <button class="primary" type="button" data-nf-use="${escAttr(name)}">${escHtml(useLabel)}</button>
      <button type="button" data-nf-copy="${escAttr(name)}">Copy</button>
      <button type="button" data-nf-save="${escAttr(name)}">Save</button>
    </div>`).join('');
  el.querySelectorAll('[data-nf-use]').forEach(btn => btn.addEventListener('click', () => applyNameForgeName(btn.dataset.nfUse)));
  el.querySelectorAll('[data-nf-copy]').forEach(btn => btn.addEventListener('click', () => copyNameForgeName(btn.dataset.nfCopy, btn)));
  el.querySelectorAll('[data-nf-save]').forEach(btn => btn.addEventListener('click', () => { saveNameForgeScratch(btn.dataset.nfSave); saveNameToSelectedNameForgeCollection(btn.dataset.nfSave); btn.textContent = 'Saved'; setTimeout(() => { btn.textContent = 'Save'; }, 900); }));
}
function applyNameForgeName(name) {
  if (!nameForgeCtx) return;
  const targetKey = nameForgeCtx.targetKey || (nameForgeCtx.nodeType === 'scene' ? 'location' : 'name');

  // Update the visible side-panel controls first, so the transfer feels instant.
  const field = spBody && spBody.querySelector(`[data-field-key="${targetKey}"]`);
  if (field) field.value = name;
  if (spTitle) spTitle.value = name;

  // Then write directly to the currently edited node. This avoids relying only
  // on input events, and ensures campaign/arc frame nodes also receive the
  // forged name/title as soon as the user clicks Use.
  const node = getOpenNodeForNameForge();
  if (node) {
    node.title = name;
    node.fields = node.fields || {};
    node.fields[targetKey] = name;
    const def = BLOCK_TYPES[node.type] || BLOCK_TYPES.scene;
    const sumField = (def.fields || []).find(f => f.summary);
    if (sumField) node.summary = node.fields[sumField.key] || '';
  }

  if (typeof commitOpenNodeFromForm === 'function') commitOpenNodeFromForm();
  setSavedState('saved');
  closeNameForge();
}
function copyNameForgeName(name, btn) {
  const done = () => { if (btn) { const old = btn.textContent; btn.textContent = 'Copied'; setTimeout(() => btn.textContent = old, 900); } };
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(name).then(done).catch(done);
  else done();
}
function saveNameForgeScratch(name) {
  if (!nameForgeScratch.includes(name)) nameForgeScratch.push(name);
  renderNameForgeScratch();
}
function renderNameForgeScratch() {
  const el = document.getElementById('name-forge-scratch-list');
  if (!el) return;
  if (!nameForgeScratch.length) { el.innerHTML = '<span class="name-forge-empty">No saved names yet.</span>'; return; }
  el.innerHTML = nameForgeScratch.map(n => `<button class="name-forge-chip" type="button" data-nf-scratch="${escAttr(n)}">${escHtml(n)}</button>`).join('');
  el.querySelectorAll('[data-nf-scratch]').forEach(btn => btn.addEventListener('click', () => copyNameForgeName(btn.dataset.nfScratch, btn)));
}


const NAME_FORGE_COLLECTIONS_KEY = 'rq_name_forge_collections_v1';
function getNameForgeCollections() {
  try {
    const raw = localStorage.getItem(NAME_FORGE_COLLECTIONS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) { return []; }
}
function setNameForgeCollections(cols) {
  try { localStorage.setItem(NAME_FORGE_COLLECTIONS_KEY, JSON.stringify(cols || [])); } catch (e) {}
}
function createNameForgeCollection(title, meta = {}) {
  title = String(title || '').trim();
  if (!title) return null;
  const cols = getNameForgeCollections();
  let existing = cols.find(c => (c.title || '').toLowerCase() === title.toLowerCase());
  if (existing) return existing;
  const style = (document.getElementById('nf-style') || {}).value || '';
  const tone = (document.getElementById('nf-tone') || {}).value || '';
  const col = { id: 'nfcol_' + Date.now().toString(36) + Math.random().toString(36).slice(2,8), title, style, tone, notes: meta.notes || '', names: [], created_at: new Date().toISOString(), updated_at: new Date().toISOString() };
  cols.push(col);
  setNameForgeCollections(cols);
  renderNameForgeCollections(col.id);
  return col;
}
function createNameForgeCollectionFromInput() {
  const input = document.getElementById('nf-new-collection-title');
  const col = createNameForgeCollection(input ? input.value : '');
  if (input && col) input.value = '';
}
function getSelectedNameForgeCollection() {
  const sel = document.getElementById('nf-collection-select');
  const cols = getNameForgeCollections();
  return cols.find(c => c.id === (sel && sel.value));
}
function saveNameToSelectedNameForgeCollection(name) {
  name = String(name || '').trim();
  if (!name) return;
  let cols = getNameForgeCollections();
  let sel = document.getElementById('nf-collection-select');
  let col = cols.find(c => c.id === (sel && sel.value));
  if (!col) {
    col = createNameForgeCollection('Untitled Name Pool') || getSelectedNameForgeCollection();
    cols = getNameForgeCollections();
    col = cols.find(c => c.id === (col && col.id));
  }
  if (!col) return;
  col.names = Array.isArray(col.names) ? col.names : [];
  if (!col.names.some(n => (n.name || n).toLowerCase() === name.toLowerCase())) {
    col.names.push({ name, seed: (document.getElementById('nf-seeds') || {}).value || '', mode: getNameForgeMode(), culture: (document.getElementById('nf-culture') || {}).value || '', style: (document.getElementById('nf-style') || {}).value || '', tone: (document.getElementById('nf-tone') || {}).value || '', created_at: new Date().toISOString() });
    col.updated_at = new Date().toISOString();
    setNameForgeCollections(cols);
  }
  renderNameForgeCollections(col.id);
}
function saveCurrentNameForgeResultToCollection() {
  const name = (nameForgeLast && nameForgeLast[0]) || '';
  if (name) saveNameToSelectedNameForgeCollection(name);
}
function renderNameForgeCollections(selectedId) {
  const sel = document.getElementById('nf-collection-select');
  const list = document.getElementById('name-forge-collection-names');
  if (!sel || !list) return;
  const cols = getNameForgeCollections();
  if (!cols.length) {
    sel.innerHTML = '<option value="">No collections yet</option>';
    list.innerHTML = '<span class="name-forge-empty">Create a collection to save themed names.</span>';
    return;
  }
  const current = selectedId || sel.value || cols[0].id;
  sel.innerHTML = cols.map(c => `<option value="${escAttr(c.id)}">${escHtml(c.title)} (${(c.names || []).length})</option>`).join('');
  sel.value = cols.some(c => c.id === current) ? current : cols[0].id;
  const col = cols.find(c => c.id === sel.value);
  const names = col && Array.isArray(col.names) ? col.names : [];
  if (!names.length) {
    list.innerHTML = '<span class="name-forge-empty">This collection is empty.</span>';
  } else {
    list.innerHTML = names.map((item, idx) => {
      const n = item.name || item;
      return `<div class="name-forge-collection-item" data-nf-item-index="${idx}">
        <button class="name-forge-collection-name" type="button" data-nf-collection-name="${escAttr(n)}" title="Use this name in the open editor">${escHtml(n)}</button>
        <button class="name-forge-mini-btn" type="button" data-nf-edit-name="${idx}">Edit</button>
        <button class="name-forge-mini-btn" type="button" data-nf-move-name="${idx}">Move</button>
        <button class="name-forge-mini-btn danger" type="button" data-nf-delete-name="${idx}">Delete</button>
      </div>`;
    }).join('');
    list.querySelectorAll('[data-nf-collection-name]').forEach(btn => btn.addEventListener('click', () => {
      const n = btn.dataset.nfCollectionName;
      saveNameForgeScratch(n);
      applyNameForgeName(n);
    }));
    list.querySelectorAll('[data-nf-edit-name]').forEach(btn => btn.addEventListener('click', () => editNameForgeCollectionName(Number(btn.dataset.nfEditName))));
    list.querySelectorAll('[data-nf-move-name]').forEach(btn => btn.addEventListener('click', () => moveNameForgeCollectionName(Number(btn.dataset.nfMoveName))));
    list.querySelectorAll('[data-nf-delete-name]').forEach(btn => btn.addEventListener('click', () => deleteNameForgeCollectionName(Number(btn.dataset.nfDeleteName))));
  }
}
function _nfGetSelectedCollectionAndIndex(index) {
  const sel = document.getElementById('nf-collection-select');
  const cols = getNameForgeCollections();
  const colIndex = cols.findIndex(c => c.id === (sel && sel.value));
  if (colIndex < 0) return null;
  const col = cols[colIndex];
  col.names = Array.isArray(col.names) ? col.names : [];
  if (index < 0 || index >= col.names.length) return null;
  return { cols, col, colIndex };
}
let nameForgeEditState = null;
function openNameForgeEditModal(index) {
  const ref = _nfGetSelectedCollectionAndIndex(index);
  if (!ref) return;
  const item = ref.col.names[index];
  const oldName = item.name || item || '';
  nameForgeEditState = { index, collectionId: ref.col.id };
  const modal = document.getElementById('name-forge-edit-modal');
  const input = document.getElementById('name-forge-edit-input');
  if (!modal || !input) return;
  input.value = oldName;
  modal.classList.add('open');
  setTimeout(() => { input.focus(); input.select(); }, 0);
}
function closeNameForgeEditModal() {
  const modal = document.getElementById('name-forge-edit-modal');
  if (modal) modal.classList.remove('open');
  nameForgeEditState = null;
}
function saveNameForgeEditModal() {
  if (!nameForgeEditState) return;
  const sel = document.getElementById('nf-collection-select');
  if (sel && sel.value !== nameForgeEditState.collectionId) sel.value = nameForgeEditState.collectionId;
  const ref = _nfGetSelectedCollectionAndIndex(nameForgeEditState.index);
  const input = document.getElementById('name-forge-edit-input');
  if (!ref || !input) return;
  const name = String(input.value || '').trim();
  if (!name) { input.focus(); return; }
  const item = ref.col.names[nameForgeEditState.index];
  ref.col.names[nameForgeEditState.index] = (typeof item === 'string') ? { name } : { ...item, name, updated_at: new Date().toISOString() };
  ref.col.updated_at = new Date().toISOString();
  setNameForgeCollections(ref.cols);
  const collectionId = ref.col.id;
  closeNameForgeEditModal();
  renderNameForgeCollections(collectionId);
}
function editNameForgeCollectionName(index) {
  openNameForgeEditModal(index);
}
function moveNameForgeCollectionName(index) {
  const ref = _nfGetSelectedCollectionAndIndex(index);
  if (!ref) return;
  const options = ref.cols.filter(c => c.id !== ref.col.id);
  if (!options.length) { alert('Create another collection before moving this name.'); return; }
  const menu = options.map((c, i) => `${i + 1}. ${c.title}`).join('\n');
  const answer = prompt('Move to which collection?\n' + menu, '1');
  if (answer == null) return;
  const picked = options[Math.max(0, Number(answer) - 1)];
  if (!picked) return;
  const [item] = ref.col.names.splice(index, 1);
  picked.names = Array.isArray(picked.names) ? picked.names : [];
  const movedName = item.name || item;
  if (!picked.names.some(n => ((n.name || n) || '').toLowerCase() === String(movedName).toLowerCase())) picked.names.push(item);
  ref.col.updated_at = picked.updated_at = new Date().toISOString();
  setNameForgeCollections(ref.cols);
  renderNameForgeCollections(picked.id);
}
function deleteNameForgeCollectionName(index) {
  const ref = _nfGetSelectedCollectionAndIndex(index);
  if (!ref) return;
  const item = ref.col.names[index];
  const n = item.name || item;
  if (!confirm(`Delete saved name "${n}" from this collection?`)) return;
  ref.col.names.splice(index, 1);
  ref.col.updated_at = new Date().toISOString();
  setNameForgeCollections(ref.cols);
  renderNameForgeCollections(ref.col.id);
}

['nf-mode','nf-culture','nf-style','nf-type','nf-tone','nf-count','nf-pasted'].forEach(id => {
  const el = document.getElementById(id);
  if (!el) return;
  const evt = (id === 'nf-pasted' || id === 'nf-count') ? 'input' : 'change';
  el.addEventListener(evt, () => {
    if (id === 'nf-mode') updateNameForgeModeUi();
    if (id === 'nf-style') {
      nameForgeFetchedRoots = [];
      nameForgePinnedRoots = new Set();
      renderNameForgeRootChips();
      const status = document.getElementById('name-forge-root-status');
      if (status) { status.className = ''; status.textContent = 'Style changed. Fetch translations again for this language/style.'; }
    }
    generateNameForgeResults();
  });
});

var nfCollectionSelect = document.getElementById('nf-collection-select');
if (nfCollectionSelect) nfCollectionSelect.addEventListener('change', () => renderNameForgeCollections(nfCollectionSelect.value));

(function wireNameForgeEditModal() {
  const modal = document.getElementById('name-forge-edit-modal');
  const closeBtn = document.getElementById('name-forge-edit-close');
  const cancelBtn = document.getElementById('name-forge-edit-cancel');
  const saveBtn = document.getElementById('name-forge-edit-save');
  const input = document.getElementById('name-forge-edit-input');
  if (closeBtn) closeBtn.addEventListener('click', closeNameForgeEditModal);
  if (cancelBtn) cancelBtn.addEventListener('click', closeNameForgeEditModal);
  if (saveBtn) saveBtn.addEventListener('click', saveNameForgeEditModal);
  if (input) input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); saveNameForgeEditModal(); }
  });
  if (modal) modal.addEventListener('click', (e) => {
    if (e.target === modal) closeNameForgeEditModal();
  });
})();

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    const editModal = document.getElementById('name-forge-edit-modal');
    if (editModal && editModal.classList.contains('open')) { e.stopPropagation(); closeNameForgeEditModal(); return; }
    const m = document.getElementById('name-forge-modal');
    if (m && m.classList.contains('open')) { e.stopPropagation(); closeNameForge(); }
  }
});
document.addEventListener('click', (e) => {
  const editModal = document.getElementById('name-forge-edit-modal');
  if (editModal && editModal.classList.contains('open')) return;
  const m = document.getElementById('name-forge-modal');
  if (!m || !m.classList.contains('open')) return;
  if (e.target === m) closeNameForge();
}, true);

// Render the per-type form into the panel body.
function renderSidePanelBody(node, def) {
  // Group fields by their `group` property, preserving definition order.
  const groups = [];
  let current = null;
  (def.fields || []).forEach(f => {
    if (!current || current.name !== (f.group || '')) {
      current = { name: f.group || '', fields: [] };
      groups.push(current);
    }
    current.fields.push(f);
  });

  // Build HTML. Within the 2-column outer grid:
  //   - section titles span both columns (handled in CSS)
  //   - textareas span both columns so they get full reading width
  //   - fullWidth non-textarea fields take a single outer column
  //   - narrow fields pair up 2-at-a-time into a single outer column
  let html = '';
  groups.forEach(g => {
    if (g.name) html += `<div class="sp-section-title">${escHtml(g.name)}</div>`;
    let i = 0;
    while (i < g.fields.length) {
      const f = g.fields[i];
      if (f.type === 'textarea') {
        html += `<div class="sp-row full span2">${renderField(node, f)}</div>`;
        i++;
      } else if (f.fullWidth) {
        html += `<div class="sp-row full">${renderField(node, f)}</div>`;
        i++;
      } else {
        // Try to pair with the next field if it's also narrow.
        const next = g.fields[i + 1];
        if (next && !next.fullWidth && next.type !== 'textarea') {
          html += `<div class="sp-row">${renderField(node, f)}${renderField(node, next)}</div>`;
          i += 2;
        } else {
          html += `<div class="sp-row full">${renderField(node, f)}</div>`;
          i++;
        }
      }
    }
  });
  // For NPC and Scene nodes, append the local/hybrid Name Forge launcher.
  if (node.type === 'npc' || node.type === 'scene') {
    html += renderNameForgeLauncher(node);
  }
  // For encounter nodes, append the monster search & management section.
  if (node.type === 'encounter') {
    html += renderMonsterSection(node);
  }
  // For NPC nodes, append the stat-skin section so they can attach a Workshop monster.
  if (node.type === 'npc') {
    html += renderNpcSkinSection(node);
  }
  // For table nodes, point users to the canvas card / focus mode for cell editing.
  if (def.isTable) {
    html += `<div class="sp-section-title">Table Data</div>
      <div class="sp-row full" style="font-family:'Crimson Pro',Georgia,serif;font-size:0.85rem;color:var(--steel-pale);font-style:italic;">
        Edit cells directly on the canvas card or in focus mode (🔍).
        Double-click the table header to collapse / expand.
        Paste a Google Docs or Excel table directly to replace contents.
      </div>`;
  }
  // For brainstorm nodes, point users to the canvas card for item editing.
  if (def.isBrainstorm) {
    html += `<div class="sp-section-title">Items</div>
      <div class="sp-row full" style="font-family:'Crimson Pro',Georgia,serif;font-size:0.85rem;color:var(--steel-pale);font-style:italic;">
        Edit items directly on the canvas card or in focus mode (🔍).
        Press Enter to split a row in two; click ✕ to remove a row.
        Double-click the header to collapse / expand the whole node.
      </div>`;
  }
  if (def.isImage) {
    html += renderImageSidePanel(node);
  }

  spBody.innerHTML = html;

  // Wire input handlers — autosave on input/change with 200ms debounce.
  spBody.querySelectorAll('[data-field-key]').forEach(el => {
    const evt = (el.tagName === 'SELECT') ? 'change' : 'input';
    el.addEventListener(evt, () => {
      setSavedState('dirty');
      if (saveTimer) clearTimeout(saveTimer);
      saveTimer = setTimeout(() => {
        commitOpenNodeFromForm();
        setSavedState('saved');
        saveTimer = null;
      }, 200);
    });
    // Save on blur immediately
    el.addEventListener('blur', () => {
      if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
      commitOpenNodeFromForm();
      setSavedState('saved');
    });
  });

  // Also handle title separately (lives in the header, not the body)
  spTitle.oninput = () => {
    setSavedState('dirty');
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      commitOpenNodeFromForm();
      setSavedState('saved');
      saveTimer = null;
    }, 200);
  };
  spTitle.onblur = () => {
    if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
    commitOpenNodeFromForm();
    setSavedState('saved');
  };
  // Wire Name Forge launcher for NPC and Scene nodes.
  spBody.querySelectorAll('[data-name-forge-open]').forEach(btn => {
    btn.addEventListener('click', () => openNameForge(btn.dataset.nameForgeOpen));
  });
  // Wire monster-section interactions for encounter nodes
  if (node.type === 'encounter') {
    wireMonsterSection(node);
  }
  // Wire NPC stat-skin section interactions
  if (node.type === 'npc') {
    wireNpcSkinSection(node);
  }
  if (def.isImage) {
    wireImageSidePanel(node);
  }
}

function renderField(node, f) {
  let v = (node.fields && f.key in node.fields) ? node.fields[f.key] : '';
  const lbl = `<label>${escHtml(f.label)}</label>`;
  const ph  = f.placeholder ? `placeholder="${escAttr(f.placeholder)}"` : '';
  // Stage 41c: opt-out attributes for grammar-rewriting extensions
  // (Grammarly, LanguageTool, etc.). Observed case: a DM-renamed monster
  // group "Null Maws" was silently rewritten to "Null Mouse" by Grammarly.
  // We let native browser spellcheck stay on for textareas (helpful for
  // long prose) but block third-party grammar rewrites everywhere.
  const grammOff = 'data-gramm="false" data-gramm_editor="false" data-enable-grammarly="false" data-lt-active="false"';
  if (f.type === 'select') {
    // Stage 41b: defensive sanitization. If the stored value isn't in
    // the canonical options list, blank it out — otherwise broken
    // values like "with" or "already" (seen in some imported traps)
    // get rendered as if they were valid selected options. We mutate
    // node.fields here so subsequent renders / autosaves clean up the
    // bad data permanently.
    const allowedOpts = Array.isArray(f.options) ? f.options : [];
    if (v !== '' && v != null && !allowedOpts.includes(v)) {
      // Try a case-insensitive recovery first (e.g. "dex" → "DEX")
      const recovered = allowedOpts.find(o => String(o).toLowerCase() === String(v).toLowerCase());
      if (recovered) {
        v = recovered;
      } else {
        v = '';
      }
      if (node.fields) node.fields[f.key] = v;
    }
    const opts = allowedOpts.map(o =>
      `<option value="${escAttr(o)}"${o === v ? ' selected' : ''}>${escHtml(o)}</option>`
    ).join('');
    return `<div class="sp-field">${lbl}
      <select class="sp-select" data-field-key="${f.key}" autocomplete="off" name="nodefld_${f.key}">
        <option value=""${v === '' ? ' selected' : ''}>—</option>${opts}
      </select></div>`;
  }
  if (f.type === 'textarea') {
    return `<div class="sp-field">${lbl}
      <textarea class="sp-textarea" data-field-key="${f.key}" rows="${f.rows || 3}" ${ph} ${grammOff}>${escHtml(v)}</textarea>
    </div>`;
  }
  if (f.type === 'number') {
    return `<div class="sp-field">${lbl}
      <input class="sp-input" data-field-key="${f.key}" type="number" value="${escAttr(v)}" ${ph} autocomplete="off"></div>`;
  }
  // default text — these often hold proper nouns (NPC names, clue titles,
  // location names) so we additionally turn off browser spellcheck +
  // autocorrect, which were observed silently changing "Maws" → "Mouse".
  return `<div class="sp-field">${lbl}
    <input class="sp-input" data-field-key="${f.key}" type="text" value="${escAttr(v)}" ${ph}
           spellcheck="false" autocorrect="off" autocapitalize="off" autocomplete="off" ${grammOff}></div>`;
}

// Read every input back into node.fields and re-render the canvas face.
// ── ENCOUNTER MONSTER INTEGRATION ─────────────────────────
// Encounters can carry a `monsters[]` array of imported snapshots from
// rq_monsters (Monster Workshop). Each entry:
//   {
//     monster_id: <uuid from rq_monsters>,
//     flav: 'A: Ascot',                     // user-editable per-instance label
//     letter: 'A',                          // used for next-letter generation
//     snapshot: { ...full row at import time... }
//   }
// The snapshot lets rolls work even if the source row is deleted/edited; a
// "↻ refresh" button per imported monster re-pulls from rq_monsters.

// Group imported monsters by source stat block (monster_id). Returns an
// ordered array of groups: [{ monster_id, name, items: [{m, idx}, ...] }, ...]
// where idx is the position in the original flat node.fields.monsters list
// (so click handlers can still resolve to the right entry).
//
// Groups appear in first-seen order so the list doesn't shuffle when you
// edit individual flavor inputs.
function groupImportedMonsters(monsters) {
  const groups = [];
  const byId   = new Map();
  monsters.forEach((m, idx) => {
    const key = m.monster_id || ('snapshot:' + ((m.snapshot && m.snapshot.name) || idx));
    let g = byId.get(key);
    if (!g) {
      g = {
        monster_id: m.monster_id,
        name: (m.snapshot && m.snapshot.name) || 'Unknown monster',
        snapshot: m.snapshot,    // reference snapshot (any instance — they share)
        items: [],
      };
      byId.set(key, g);
      groups.push(g);
    }
    g.items.push({ m, idx });
  });
  return groups;
}

function renderMonsterSection(node) {
  const list   = node.fields && Array.isArray(node.fields.monsters) ? node.fields.monsters : [];
  const groups = groupImportedMonsters(list);
  return `
    <div class="mon-section" id="monSection">
      <div class="mon-section-title">
        <span>⚔ Monsters</span>
        <span class="mon-count">${list.length} imported · ${groups.length} kind${groups.length === 1 ? '' : 's'}</span>
      </div>
      <div class="mon-search">
        <input type="text" id="monSearchInput" placeholder="Search monsters from your Workshop…" autocomplete="off">
      </div>
      <div class="mon-results" id="monResults"></div>
      <div class="mon-imported-list" id="monImportedList">
        ${groups.map(g => renderImportedMonsterGroup(g, node)).join('')}
      </div>
    </div>`;
}

// Render one group: header (monster name + count + + Add another) plus N rows.
// When count == 1 the flavor input still shows (so you can choose to add flavor
// even on a singleton if you want), but the visual hint is that flavor isn't
// required. When count > 1 the flavor letter is prominently shown per row.
//
// Stage 32: when a per-encounter group-name override exists, the side-panel
// header reflects it so the DM can see at a glance that this group has
// been skinned. The override is read-only here — to change it, click the
// canvas card's group name (where the rename UI lives).
function renderImportedMonsterGroup(g, node) {
  const sn = g.snapshot || {};
  const meta = [
    sn.cr ? 'CR ' + sn.cr : '',
    sn.hp ? 'HP ' + sn.hp : '',
    sn.ac ? 'AC ' + sn.ac : '',
  ].filter(Boolean).join(' · ');
  const count = g.items.length;
  const overrideMap = (node && node.fields && node.fields.groupNameOverrides) || {};
  const overrideName = (g.monster_id && overrideMap[g.monster_id])
    ? String(overrideMap[g.monster_id]).trim()
    : '';
  const displayName = overrideName || g.name;
  const sourceGhost = overrideName
    ? `<span class="mon-imp-group-source" title="Source stat block name">${escHtml(g.name)}</span>`
    : '';
  return `
    <div class="mon-imp-group" data-group-id="${escAttr(g.monster_id || '')}">
      <div class="mon-imp-group-header">
        <span class="mon-imp-group-name ${overrideName ? 'overridden' : ''}">${escHtml(displayName)}</span>
        ${sourceGhost}
        <span class="mon-imp-group-count">${count > 1 ? '×' + count : 'singleton'}</span>
        <span class="mon-imp-group-meta">${escHtml(meta)}</span>
        <button class="mon-imp-btn" data-imp-action="add-another"
                data-group-id="${escAttr(g.monster_id || '')}"
                title="Add another instance of this monster">+ another</button>
      </div>
      ${g.items.map(({m, idx}) => renderImportedMonsterRow(m, idx, count > 1)).join('')}
    </div>`;
}

// `showLetter` controls whether the flavor letter chip is displayed. For
// singletons (count == 1) we hide it — flavor text isn't useful when there's
// nothing to disambiguate against.
function renderImportedMonsterRow(m, idx, showLetter) {
  const letter = m.letter || (m.flav && m.flav[0]) || '?';
  const flavRest = (m.flav || '').replace(/^[A-Z]:\s*/, '');
  return `
    <div class="mon-imported-row ${showLetter ? '' : 'no-letter'}" data-imp-idx="${idx}">
      <span class="mon-flav-letter" ${showLetter ? '' : 'style="visibility:hidden"'}>${escHtml(letter)}</span>
      <input class="mon-imp-flav-input" data-imp-idx="${idx}" type="text"
             value="${escAttr(flavRest)}"
             placeholder="${showLetter ? 'Distinguishing trait (e.g. Ascot)' : 'Optional flavor'}">
      <span class="mon-imp-name" style="font-size:0.7rem;color:var(--steel-pale);">instance</span>
      <button class="mon-imp-btn" data-imp-action="balance" data-imp-idx="${idx}" title="Open Encounter Balance Wizard">⚖</button>
      <button class="mon-imp-btn" data-imp-action="edit"    data-imp-idx="${idx}" title="Open in Monster Workshop">✎</button>
      <button class="mon-imp-btn" data-imp-action="refresh" data-imp-idx="${idx}" title="Refresh from Workshop">↻</button>
      <button class="mon-imp-btn del" data-imp-action="remove"  data-imp-idx="${idx}" title="Remove">✕</button>
    </div>`;
}

let monSearchTimer = null;
function wireMonsterSection(node) {
  const input  = document.getElementById('monSearchInput');
  const results = document.getElementById('monResults');
  const list   = document.getElementById('monImportedList');
  if (!input || !results || !list) return;

  input.addEventListener('input', () => {
    const q = input.value.trim();
    if (monSearchTimer) clearTimeout(monSearchTimer);
    if (!q) { results.classList.remove('visible'); results.innerHTML = ''; return; }
    monSearchTimer = setTimeout(() => doMonsterSearch(q, results, node), 300);
  });
  // Hide results on blur after a tick (so click-on-result has time to fire)
  input.addEventListener('blur', () => {
    setTimeout(() => results.classList.remove('visible'), 180);
  });

  // Imported list — wire per-row inputs + buttons via delegation.
  list.addEventListener('input', (e) => {
    const t = e.target;
    if (!t.classList.contains('mon-imp-flav-input')) return;
    const idx = parseInt(t.dataset.impIdx);
    const arr = node.fields.monsters;
    if (!arr || !arr[idx]) return;
    const newRest = t.value;
    const letter = arr[idx].letter || 'A';
    arr[idx].flav = letter + (newRest ? ': ' + newRest : '');
    refreshNodeFace(node);
    redrawEdges();
    markDirty();
  });
  list.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-imp-action]');
    if (!btn) return;
    if (btn.dataset.impAction === 'add-another') {
      addAnotherInstance(node, btn.dataset.groupId);
      return;
    }
    const idx = parseInt(btn.dataset.impIdx);
    if (btn.dataset.impAction === 'remove') {
      removeImportedMonster(node, idx);
    } else if (btn.dataset.impAction === 'refresh') {
      refreshImportedMonster(node, idx);
    } else if (btn.dataset.impAction === 'edit') {
      editInWorkshop(node, idx);
    } else if (btn.dataset.impAction === 'balance') {
      openEncounterBalanceWizard(node, idx);
    }
  });
}

// Add another instance of an existing group, using the snapshot already
// stored locally so we don't have to re-fetch from Supabase.
function addAnotherInstance(node, groupKey) {
  if (!node.fields || !Array.isArray(node.fields.monsters)) return;
  const existing = node.fields.monsters.find(m => m.monster_id === groupKey);
  if (!existing) return;
  // Push without a pre-assigned letter — the recompute will allocate one
  // (and may also promote the formerly-singleton existing instance from
  // letterless to lettered now that the group has 2 members).
  node.fields.monsters.push({
    monster_id: existing.monster_id,
    flav: '',
    letter: '',
    snapshot: existing.snapshot,
  });
  recomputeMonsterLetters(node);
  if (sidePanel.classList.contains('open') && openNodeId === node.id) {
    renderSidePanelBody(node, BLOCK_TYPES.encounter);
  }
  refreshNodeFace(node);
  redrawEdges();
  markDirty();
}

// ── NPC STAT SKINNING ─────────────────────────────────────
// NPCs may attach a single monster from the Workshop as a "stat skin" —
// the NPC keeps its name, role, motivations, dialogue, etc. (its own
// fields), but inherits the monster's mechanical stat block (HP, AC,
// abilities, saves, attacks). On the canvas face, a skinned NPC shows
// the same peek surface as encounter monsters: HP cur/max, multiplier,
// ability check buttons, saving-throw buttons, action buttons. No horde
// row (NPCs are individuals, not packs).
//
// Persistence: unlike encounter peek state, NPC peek state PERSISTS
// across saves. This is intentional — DMs track an NPC's HP between
// sessions ("the BBEG has 47 HP left from last session").
//
// Schema:
//   node.fields.skin = {
//     monster_id:  <uuid>,
//     snapshot:    { ... full rq_monsters row ... },
//     hp_current:  <number>,    // persisted
//     mult:        <number>,    // persisted (rare for NPCs but cheap)
//     peek_open:   <boolean>,   // persisted
//     deactivated: <boolean>    // persisted
//   }
//
// All four state fields are first-class on `skin` so they serialize
// cleanly through the existing canvas autosave (no special handling
// needed in serialize/deserialize — the JSONB column carries them).

function renderNpcSkinSection(node) {
  const skin = node.fields && node.fields.skin;
  const sn = (skin && skin.snapshot) || null;
  const meta = sn ? [
    sn.cr ? 'CR ' + sn.cr : '',
    sn.hp ? 'HP ' + sn.hp : '',
    sn.ac ? 'AC ' + sn.ac : '',
  ].filter(Boolean).join(' · ') : '';
  // Stage 44: CR-range filter inputs above the search results. Persists
  // per-node so the filter sticks during the same panel session. Both
  // empty = no CR filter (legacy behavior). Filtering is applied
  // client-side after the name-ilike fetch (CRs are stored as strings
  // due to fractions like "1/4", so server-side numeric comparison
  // would need schema work).
  const crFilterOpts = ['','0','1/8','1/4','1/2','1','2','3','4','5','6','7','8','9','10','11','12','13','14','15','16','17','18','19','20','21','22','23','24','25','26','27','28','29','30'];
  const minVal = (node._npcSkinFilterMin || '').toString();
  const maxVal = (node._npcSkinFilterMax || '').toString();
  const renderCrSelect = (id, value, placeholderLabel) => `
    <select id="${id}" class="npc-skin-cr-select" autocomplete="off">
      <option value=""${value === '' ? ' selected' : ''}>${escHtml(placeholderLabel)}</option>
      ${crFilterOpts.slice(1).map(c => `<option value="${escAttr(c)}"${c === value ? ' selected' : ''}>CR ${escHtml(c)}</option>`).join('')}
    </select>`;
  return `
    <div class="mon-section" id="npcSkinSection">
      <div class="mon-section-title">
        <span>🧬 Stats from Monster</span>
        <span class="mon-count">${sn ? 'skinned' : 'unskinned'}</span>
      </div>
      ${sn ? `
        <div class="npc-skin-current">
          <span class="npc-skin-name">stats from <b>${escHtml(sn.name || 'Unknown')}</b></span>
          <span class="npc-skin-meta">${escHtml(meta)}</span>
          <button class="mon-imp-btn"     data-npc-skin-action="edit"    title="Open in Monster Workshop">✎</button>
          <button class="mon-imp-btn"     data-npc-skin-action="refresh" title="Refresh from Workshop">↻</button>
          <button class="mon-imp-btn del" data-npc-skin-action="detach"  title="Detach the stat skin (keeps NPC, drops the mechanics)">✕</button>
        </div>` : `
        <div class="npc-skin-empty">No stat skin attached. Search to give this NPC rollable stats.</div>`}
      <div class="mon-search">
        <input type="text" id="npcSkinSearchInput" autocomplete="off"
               placeholder="${sn ? 'Replace stat skin from Workshop…' : 'Search monsters from your Workshop…'}">
      </div>
      <div class="npc-skin-filter">
        <span class="npc-skin-filter-label">CR range</span>
        ${renderCrSelect('npcSkinCrMin', minVal, 'min — any')}
        <span class="npc-skin-filter-arrow">→</span>
        ${renderCrSelect('npcSkinCrMax', maxVal, 'max — any')}
        <button type="button" id="npcSkinCrClear" class="npc-skin-filter-clear" title="Clear CR range">✕</button>
      </div>
      <div class="mon-results" id="npcSkinResults"></div>
    </div>`;
}

let npcSkinSearchTimer = null;
function wireNpcSkinSection(node) {
  const input   = document.getElementById('npcSkinSearchInput');
  const results = document.getElementById('npcSkinResults');
  const section = document.getElementById('npcSkinSection');
  const minSel  = document.getElementById('npcSkinCrMin');
  const maxSel  = document.getElementById('npcSkinCrMax');
  const clrBtn  = document.getElementById('npcSkinCrClear');
  if (!input || !results || !section) return;

  // Stage 44: re-fire the search whenever query OR filter changes.
  // The filter alone (with empty query) is a valid trigger now —
  // "show me everything in the CR 4-7 range" is a reasonable browse
  // pattern when the user doesn't know the name.
  const triggerSearch = () => {
    const q = input.value.trim();
    const minV = minSel ? minSel.value : '';
    const maxV = maxSel ? maxSel.value : '';
    // Stash filter on the node so it survives renders within this panel
    // session. Not persisted to DB — operational state only.
    node._npcSkinFilterMin = minV;
    node._npcSkinFilterMax = maxV;
    if (npcSkinSearchTimer) clearTimeout(npcSkinSearchTimer);
    if (!q && !minV && !maxV) {
      results.classList.remove('visible');
      results.innerHTML = '';
      return;
    }
    npcSkinSearchTimer = setTimeout(() => doNpcSkinSearch(q, results, node, minV, maxV), 300);
  };
  input.addEventListener('input', triggerSearch);
  if (minSel) minSel.addEventListener('change', triggerSearch);
  if (maxSel) maxSel.addEventListener('change', triggerSearch);
  if (clrBtn) clrBtn.addEventListener('click', () => {
    if (minSel) minSel.value = '';
    if (maxSel) maxSel.value = '';
    triggerSearch();
  });
  input.addEventListener('blur', () => {
    setTimeout(() => results.classList.remove('visible'), 180);
  });

  // Skin-row buttons: edit, refresh, detach
  section.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-npc-skin-action]');
    if (!btn) return;
    const what = btn.dataset.npcSkinAction;
    if (what === 'edit')    editNpcSkinInWorkshop(node);
    else if (what === 'refresh') refreshNpcSkin(node);
    else if (what === 'detach')  detachNpcSkin(node);
  });
}

// Stage 44: convert a CR string ("1/4", "0", "12") to a comparable
// number. Handles the fractional CRs (1/8, 1/4, 1/2) that 5e uses for
// sub-CR-1 creatures, plain integers, and decimal CRs (rare but possible
// for homebrew). Returns NaN for missing/garbage so callers can decide
// how to treat unknowns.
function _crToNumeric(crStr) {
  if (crStr == null) return NaN;
  const s = String(crStr).trim();
  if (!s) return NaN;
  // Common fraction shortcuts
  if (s === '1/8') return 0.125;
  if (s === '1/4') return 0.25;
  if (s === '1/2') return 0.5;
  // Generic n/m fraction
  const frac = s.match(/^(\d+)\s*\/\s*(\d+)$/);
  if (frac) {
    const num = parseFloat(frac[1]);
    const den = parseFloat(frac[2]);
    if (den !== 0) return num / den;
  }
  const n = parseFloat(s);
  return isNaN(n) ? NaN : n;
}

async function doNpcSkinSearch(query, resultsEl, node, minCrStr, maxCrStr) {
  resultsEl.classList.add('visible');
  resultsEl.innerHTML = '<div class="mon-empty">Searching…</div>';
  // Resolve the CR range. NaN sentinel means "no bound on this side".
  const minCr = _crToNumeric(minCrStr || '');
  const maxCr = _crToNumeric(maxCrStr || '');
  const hasFilter = !isNaN(minCr) || !isNaN(maxCr);
  // Sanity check: explicit min > explicit max is impossible to satisfy.
  if (!isNaN(minCr) && !isNaN(maxCr) && minCr > maxCr) {
    resultsEl.innerHTML = '<div class="mon-empty">CR range is inverted (min > max).</div>';
    return;
  }
  try {
    // Stage 44: when a CR filter is active, fetch a wider window so the
    // client-side filter has enough rows to find matches even if the
    // first 30 alphabetical name matches all fall outside the range.
    // Without a query, we still cap at 500 so we don't blow up the
    // panel for users with huge Workshops.
    const limit = hasFilter ? (query ? 100 : 500) : 30;
    let url = 'rq_monsters?select=*';
    if (query) {
      url += '&name=ilike.' + encodeURIComponent('%' + query + '%');
    }
    url += '&order=name.asc&limit=' + limit;
    let rows = await sbFetch(url);
    if (!rows || !rows.length) {
      resultsEl.innerHTML = '<div class="mon-empty">No monsters match.</div>';
      return;
    }
    const fetchedCount = rows.length;
    if (hasFilter) {
      // Apply CR range client-side. Monsters with no/garbage CR are
      // treated as not matching when ANY CR bound is set — the user
      // explicitly opted into a range, so showing CR-less rows would
      // be confusing.
      rows = rows.filter(r => {
        const c = _crToNumeric(r.cr);
        if (isNaN(c)) return false;
        if (!isNaN(minCr) && c < minCr) return false;
        if (!isNaN(maxCr) && c > maxCr) return false;
        return true;
      });
      // Sort by numeric CR ascending so the user sees the range in
      // order. Tie-break on name for stable visual ordering.
      rows.sort((a, b) => {
        const ac = _crToNumeric(a.cr);
        const bc = _crToNumeric(b.cr);
        if (ac !== bc) return ac - bc;
        return String(a.name || '').localeCompare(String(b.name || ''));
      });
    }
    if (!rows.length) {
      const minLbl = !isNaN(minCr) ? minCrStr : '?';
      const maxLbl = !isNaN(maxCr) ? maxCrStr : '?';
      resultsEl.innerHTML = '<div class="mon-empty">No monsters in CR range '
        + escHtml(minLbl) + ' → ' + escHtml(maxLbl)
        + (query ? ' matching “' + escHtml(query) + '”' : '')
        + '.</div>';
      return;
    }
    // Footer note when filtering trimmed a meaningful chunk — helps the
    // user understand if they need to widen the range or refine the name.
    const trimmed = fetchedCount - rows.length;
    const footer = hasFilter && trimmed > 0
      ? '<div class="mon-result-footer">Showing ' + rows.length + ' of ' + fetchedCount + ' fetched (filtered by CR range).</div>'
      : '';
    resultsEl.innerHTML = rows.map(r => `
      <div class="mon-result-row" data-mon-id="${r.id}">
        <span class="mon-result-name">${escHtml(r.name)}</span>
        <span class="mon-result-meta">${escHtml(r.size||'')} ${escHtml(r.monster_type||'')}</span>
        <span class="mon-result-meta">CR ${escHtml(r.cr||'?')}</span>
        <span class="mon-result-meta">HP ${escHtml(String(r.hp||'?'))} AC ${escHtml(String(r.ac||'?'))}</span>
      </div>`).join('') + footer;
    resultsEl.querySelectorAll('.mon-result-row').forEach(row => {
      row.addEventListener('click', () => {
        const id = row.dataset.monId;
        const r = rows.find(x => String(x.id) === String(id));
        if (r) attachNpcSkin(node, r);
      });
    });
  } catch (e) {
    resultsEl.innerHTML = '<div class="mon-empty">Search failed: ' + escHtml(e.message) + '</div>';
  }
}

// Attach (or replace) the stat skin. We only carry over hp_current /
// peek_open / etc. when REPLACING with the same monster_id (rare); a fresh
// monster gets fresh play state.
function attachNpcSkin(node, row) {
  node.fields = node.fields || {};
  const prev = node.fields.skin;
  const sameMonster = prev && prev.monster_id === row.id;
  node.fields.skin = {
    monster_id:  row.id,
    snapshot:    row,
    hp_current:  sameMonster ? prev.hp_current : (parseInt(row.hp) || 0),
    mult:        sameMonster ? (prev.mult || 1) : 1,
    peek_open:   sameMonster ? !!prev.peek_open : false,
    deactivated: sameMonster ? !!prev.deactivated : false,
  };
  if (sidePanel.classList.contains('open') && openNodeId === node.id) {
    renderSidePanelBody(node, BLOCK_TYPES.npc);
  }
  refreshNodeFace(node);
  redrawEdges();
  markDirty();
}

function detachNpcSkin(node) {
  if (!node.fields || !node.fields.skin) return;
  delete node.fields.skin;
  if (sidePanel.classList.contains('open') && openNodeId === node.id) {
    renderSidePanelBody(node, BLOCK_TYPES.npc);
  }
  refreshNodeFace(node);
  redrawEdges();
  markDirty();
}

async function refreshNpcSkin(node) {
  const skin = node.fields && node.fields.skin;
  if (!skin || !skin.monster_id) return;
  try {
    const rows = await sbFetch('rq_monsters?id=eq.' + encodeURIComponent(skin.monster_id) + '&select=*', { headers: { 'Cache-Control': 'no-cache', 'Pragma': 'no-cache' } });
    if (!rows || !rows.length) {
      alert('Source monster not found in Workshop. It may have been deleted.');
      return;
    }
    skin.snapshot = rows[0];
    // Don't reset HP/peek state — the user may have HP-tracked into combat.
    if (sidePanel.classList.contains('open') && openNodeId === node.id) {
      renderSidePanelBody(node, BLOCK_TYPES.npc);
    }
    refreshNodeFace(node);
    redrawEdges();
    markDirty();
  } catch (e) {
    alert('Refresh failed: ' + e.message);
  }
}

function editNpcSkinInWorkshop(node) {
  const skin = node.fields && node.fields.skin;
  if (!skin || !skin.monster_id) { alert('No skin to edit.'); return; }
  const url = 'monster-workshop.html?edit=' + encodeURIComponent(skin.monster_id);
  window.open(url, '_blank', 'noopener');
}

function editInWorkshop(node, idx) {
  const m = node.fields && node.fields.monsters && node.fields.monsters[idx];
  if (!m || !m.monster_id) {
    alert('Monster has no source ID — cannot link to Workshop.');
    return;
  }
  // Deep-link param. Workshop will need a small handler to honor `?edit=<id>`,
  // but the link works as a basic open-in-Workshop right now even without it
  // (the user can find the monster by name).
  const url = 'monster-workshop.html?edit=' + encodeURIComponent(m.monster_id);
  window.open(url, '_blank', 'noopener');
}


// ── ENCOUNTER FOCUS MODE (v1.3.88) ───────────────────────
// A dedicated combat-running workspace. The underlying canvas is not merely
// covered: canvas repaints/edge redraws are suppressed while this mode is open,
// and the heavy canvas content is hidden from layout/paint. Encounter mutations
// still autosave; the ordinary card is refreshed once when focus closes.
let inEncounterFocusMode = false;
let encounterFocusState = null; // { nodeId, selectedMonster, dragFrom }

function getEncounterFocusNode() {
  return encounterFocusState ? state.nodes.get(encounterFocusState.nodeId) : null;
}

function _encFocusMonsterName(node, m, idx) {
  const sn = normalizeWorkshopMonsterSnapshot((m && m.snapshot) || {});
  const source = (m && m.nameOverride && String(m.nameOverride).trim())
    ? String(m.nameOverride).trim()
    : (sn.name || 'Monster');
  const letter = String((m && (m.letter || m.flav)) || '').match(/[A-Z]/i);
  const descriptor = (m && m.flavorDesc) ? String(m.flavorDesc).trim() : '';
  let prefix = letter ? letter[0].toUpperCase() : '';
  if (descriptor) prefix += (prefix ? ' ' : '') + descriptor;
  return prefix ? (prefix + ' — ' + source) : source;
}

function _encFocusAttrLine(label, val) {
  if (val == null || val === '' || (Array.isArray(val) && !val.length)) return '';
  const text = Array.isArray(val) ? val.join(', ')
    : (typeof val === 'object' ? Object.entries(val).map(([k,v]) => `${k} ${typeof v === 'number' && v >= 0 ? '+' : ''}${v}`).join(', ') : String(val));
  if (!text.trim()) return '';
  return `<div class="encf-attr"><b>${escHtml(label)}</b><span>${escHtml(text)}</span></div>`;
}

function _encFocusFeatureSection(list, title) {
  if (!Array.isArray(list) || !list.length) return '';
  const rows = list.map(raw => {
    const f = normalizeWorkshopActionFieldAliases(raw) || raw || {};
    const name = (f._override && f._override.name) || f.name || f.title || '';
    const desc = f.desc || f.description || f.text || '';
    const structured = formatStructuredMechanicsLine(f);
    return `<div class="encf-feature">
      <div class="encf-feature-name">${escHtml(name || 'Feature')}</div>
      ${structured ? `<div class="encf-structured">${escHtml(structured)}</div>` : ''}
      ${desc ? `<div class="encf-feature-text">${escHtml(desc)}</div>` : ''}
    </div>`;
  }).join('');
  return `<section class="encf-section"><h3>${escHtml(title)}</h3>${rows}</section>`;
}

function renderEncounterFocusStatblock(node, m, idx) {
  const sn = normalizeWorkshopMonsterSnapshot((m && m.snapshot) || {});
  const abilities = sn.abilities || {};
  const abilityHtml = ['str','dex','con','int','wis','cha'].map(k => {
    const raw = abilities[k];
    const score = Array.isArray(raw) ? raw[0] : raw;
    const n = parseInt(score);
    const mod = Number.isFinite(n) ? Math.floor((n - 10) / 2) : null;
    const modText = mod == null ? '' : (mod >= 0 ? '+' + mod : String(mod));
    return `<div class="encf-ability" data-peek-abil="${idx},${k}" title="Click to roll ${k.toUpperCase()}">
      <b>${k.toUpperCase()}</b><span>${escHtml(score == null ? '?' : String(score))}</span><small>${escHtml(modText)}</small>
    </div>`;
  }).join('');
  const defense = [
    _encFocusAttrLine('Damage Immunities', sn.damage_immunities || sn.damageImmunities),
    _encFocusAttrLine('Damage Resistances', sn.damage_resistances || sn.damageResistances),
    _encFocusAttrLine('Damage Vulnerabilities', sn.damage_vulnerabilities || sn.damageVulnerabilities),
    _encFocusAttrLine('Condition Immunities', sn.condition_immunities || sn.conditionImmunities),
  ].filter(Boolean).join('');
  const actionButtons = getMonsterRollActions(sn);
  const specials = sn.special_abilities || sn.special || [];
  const showHidden = !!m._showHidden;
  const activeClass = (typeof m.hp_current === 'number' && m.hp_current <= 0) ? ' dead' : (m._deactivated ? ' deactivated' : '');

  return `<div class="encf-monster-card node-mon${activeClass}" data-mon-idx="${idx}">
    <div class="encf-sticky">
      <div class="encf-monster-title-row">
        <div>
          <div class="encf-monster-title">${escHtml(_encFocusMonsterName(node, m, idx))}</div>
          <div class="encf-monster-meta">${escHtml([sn.size, sn.monster_type, sn.alignment].filter(Boolean).join(' · '))}</div>
        </div>
        <div class="encf-state-actions">
          <button class="node-mon-deact-btn ${m._deactivated ? 'is-deactivated' : ''}" data-peek-deact="${idx}" type="button"
            title="${m._deactivated ? 'Reactivate this monster' : 'Sideline this monster'}">${m._deactivated ? '▶ Reactivate' : '⏸ Sideline'}</button>
          <button class="node-mon-balance-btn" data-mon-balance="${idx}" type="button" title="Open Encounter Balance Wizard">⚖ Wizard</button>
        </div>
      </div>
      ${renderMonsterHpBar(m, idx)}
      <div class="encf-prevnext">
        <button type="button" data-encf-step="-1" title="Previous combatant (Left Arrow)">← Previous</button>
        <span>${idx + 1} of ${(node.fields.monsters || []).length}</span>
        <button type="button" data-encf-step="1" title="Next combatant (Right Arrow)">Next →</button>
      </div>
    </div>

    <div class="encf-core-grid">
      ${_encFocusAttrLine('Armor Class', sn.ac)}
      ${_encFocusAttrLine('Speed', sn.speed)}
      ${_encFocusAttrLine('Saving Throws', sn.saves)}
      ${_encFocusAttrLine('Skills', sn.skills)}
      ${_encFocusAttrLine('Senses', sn.senses)}
      ${_encFocusAttrLine('Languages', sn.languages)}
      ${_encFocusAttrLine('Challenge', sn.cr)}
    </div>
    <div class="encf-abilities">${abilityHtml}</div>
    <div class="encf-saves-live">${renderSaveRow(m, idx)}</div>
    ${defense ? `<section class="encf-section encf-defenses"><h3>Defenses & Immunities</h3>${defense}</section>` : ''}

    <section class="encf-section encf-rolls"><h3>Rolls & Abilities</h3>
      <div class="node-mon-actions">${actionButtons.length ? actionButtons.map((a, ai) => renderActionButton(a, idx, ai, {showHidden, monster:m})).join('') : '<span class="encf-muted">No rollable actions.</span>'}</div>
      ${renderTriggerButtons(specials, idx, {showHidden, monster:m})}
      ${renderSpellButtons(m.snapshot || {}, idx)}
      ${renderOverrideEditor(m, idx)}
    </section>

    ${_encFocusFeatureSection(specials, 'Traits')}
    ${_encFocusFeatureSection(sn.actions, 'Actions')}
    ${_encFocusFeatureSection(sn.bonus_actions, 'Bonus Actions')}
    ${_encFocusFeatureSection(sn.reactions, 'Reactions')}
    ${_encFocusFeatureSection(sn.legendary_actions, 'Legendary Actions')}
    ${_encFocusFeatureSection(sn.lair_actions, 'Lair Actions')}
    ${_encFocusFeatureSection(sn.mythic_actions, 'Mythic Actions')}
    ${_encFocusFeatureSection(sn.villain_actions, 'Villain Actions')}
  </div>`;
}

async function ensureEncounterFocusFullDetails(node, m) {
  if (!inEncounterFocusMode || !node || !m || !m.monster_id || m._encFocusFetchPending || m._encFocusFetchAttempted) return;
  // If a prior 📖 readout already cached the full Workshop row, merge it
  // immediately without network work. Keep this instance's action arrays so
  // local overrides/scaling remain instance-specific.
  const mergeForInstance = (freshRow) => {
    const fresh = normalizeWorkshopMonsterSnapshot(freshRow || {});
    const local = normalizeWorkshopMonsterSnapshot(m.snapshot || {});
    const merged = { ...fresh, ...local };
    const actionKeys = ['actions','bonus_actions','reactions','legendary_actions','lair_actions','mythic_actions','villain_actions','special_abilities'];
    actionKeys.forEach(k => {
      if (Array.isArray(local[k]) && local[k].length) merged[k] = local[k];
      else if (Array.isArray(fresh[k])) merged[k] = fresh[k];
    });
    const detailKeys = ['speed','saves','skills','senses','languages','damage_immunities','damage_resistances','damage_vulnerabilities','condition_immunities','damageImmunities','damageResistances','damageVulnerabilities','conditionImmunities'];
    detailKeys.forEach(k => {
      const lv = local[k];
      const localHas = Array.isArray(lv) ? lv.length > 0 : (lv != null && String(lv).trim() !== '');
      if (!localHas && fresh[k] != null) merged[k] = fresh[k];
    });
    merged.special = merged.special_abilities || merged.special || [];
    return normalizeWorkshopMonsterSnapshot(merged);
  };
  if (m._fullStatblock) {
    m.snapshot = mergeForInstance(m._fullStatblock);
    m._encFocusFetchAttempted = true;
    if (encounterFocusState && encounterFocusState.selectedMonster === m) renderEncounterFocusMode();
    return;
  }
  if (typeof sbFetch !== 'function') return;
  m._encFocusFetchPending = true;
  try {
    const rows = await sbFetch('rq_monsters?id=eq.' + encodeURIComponent(m.monster_id) + '&select=*', { cache:'no-store', headers:{'Cache-Control':'no-cache','Pragma':'no-cache'} });
    if (rows && rows.length) {
      m._fullStatblock = normalizeWorkshopMonsterSnapshot(rows[0]);
      m.snapshot = mergeForInstance(m._fullStatblock);
      markDirty();
    }
  } catch (err) {
    // Offline/local-only operation is expected to land here; the encounter's
    // existing snapshot remains fully usable and no modal/error interrupts play.
    console.warn('[Encounter Focus] Workshop detail refresh unavailable; using encounter snapshot', err);
  } finally {
    m._encFocusFetchPending = false;
    m._encFocusFetchAttempted = true;
    if (inEncounterFocusMode && encounterFocusState && encounterFocusState.nodeId === node.id && encounterFocusState.selectedMonster === m) {
      renderEncounterFocusMode();
    }
  }
}

function refreshEncounterFocusHp(node, m, idx) {
  if (!inEncounterFocusMode || !encounterFocusState || !node || !m) return false;
  if (encounterFocusState.nodeId !== node.id || encounterFocusState.selectedMonster !== m) return false;
  const body = document.getElementById('encounter-focus-body');
  const tabs = document.getElementById('encounter-focus-tabs');
  if (!body || !tabs) return false;

  const maxHp = parseInt((m.snapshot || {}).hp) || 0;
  const curHp = (typeof m.hp_current === 'number') ? m.hp_current : maxHp;
  const hpbar = body.querySelector(`[data-hpbar="${idx}"]`);
  if (hpbar) {
    const input = hpbar.querySelector('input[data-peek-hp]');
    if (input && document.activeElement !== input) input.value = String(curHp);
    const undo = hpbar.querySelector(`button[data-hp-undo="${idx}"]`);
    const hasPrev = typeof m._hpPrev === 'number' && m._hpPrev !== curHp;
    if (undo) {
      undo.classList.toggle('hidden', !hasPrev);
      undo.disabled = !hasPrev;
      undo.title = hasPrev ? `Undo last HP change (back to ${m._hpPrev})` : 'No previous HP value to revert to';
    }
    const hasBloodiedActions = getWorkshopRenderableActions(m.snapshot || {}).some(a => actionBloodiedDamage(a));
    const bloodied = maxHp > 0 && curHp <= maxHp * 0.5;
    hpbar.classList.toggle('is-bloodied', bloodied && hasBloodiedActions);
    const badge = hpbar.querySelector('.hpbar-bloodied');
    if (badge && hasBloodiedActions) {
      badge.classList.toggle('active', bloodied);
      badge.textContent = bloodied ? '🩸 Bloodied' : 'Bloodied at ≤50%';
    }
  }
  const card = body.querySelector('.encf-monster-card');
  if (card) {
    card.classList.toggle('dead', curHp <= 0);
    card.classList.toggle('deactivated', !!m._deactivated);
  }
  const tab = tabs.querySelector(`[data-encf-tab="${idx}"]`);
  if (tab) {
    tab.classList.toggle('dead', curHp <= 0);
    tab.classList.toggle('deactivated', !!m._deactivated);
    const small = tab.querySelector('small');
    if (small) small.textContent = curHp <= 0 ? '0 HP' : (m._deactivated ? 'sideline' : '');
  }
  return true;
}

function renderEncounterFocusMode() {
  if (!inEncounterFocusMode) return;
  const node = getEncounterFocusNode();
  const overlay = document.getElementById('encounter-focus-overlay');
  const tabs = document.getElementById('encounter-focus-tabs');
  const body = document.getElementById('encounter-focus-body');
  const title = document.getElementById('encounter-focus-title');
  if (!node || !overlay || !tabs || !body) { exitEncounterFocusMode(); return; }
  const monsters = (node.fields && Array.isArray(node.fields.monsters)) ? node.fields.monsters : [];
  if (title) title.textContent = node.title || 'Encounter';
  if (!monsters.length) {
    tabs.innerHTML = '';
    body.innerHTML = '<div class="encf-empty">This encounter has no monsters yet.</div>';
    return;
  }
  if (!encounterFocusState.selectedMonster || !monsters.includes(encounterFocusState.selectedMonster)) {
    encounterFocusState.selectedMonster = monsters[0];
  }
  const selectedIndex = monsters.indexOf(encounterFocusState.selectedMonster);
  tabs.innerHTML = monsters.map((m, i) => {
    const dead = typeof m.hp_current === 'number' && m.hp_current <= 0;
    return `<button class="encf-tab ${i === selectedIndex ? 'active' : ''} ${dead ? 'dead' : ''} ${m._deactivated ? 'deactivated' : ''}"
      type="button" draggable="true" data-encf-tab="${i}" title="Drag to reorder initiative; click to open">
      <span class="encf-grip" aria-hidden="true">⠿</span><span>${escHtml(_encFocusMonsterName(node, m, i))}</span>
      <small>${dead ? '0 HP' : (m._deactivated ? 'sideline' : '')}</small>
    </button>`;
  }).join('');
  body.innerHTML = renderEncounterFocusStatblock(node, encounterFocusState.selectedMonster, selectedIndex);
  wireEncounterFocusMode(node);
  // Reuse the mature encounter click/HP/override dispatch system against this
  // focused DOM. refreshNodeFace() is focus-aware, so mutations repaint here.
  wireMonsterRollClicks(body, node);
  const selectedMonster = encounterFocusState.selectedMonster;
  setTimeout(() => ensureEncounterFocusFullDetails(node, selectedMonster), 0);
}

function wireEncounterFocusMode(node) {
  const tabs = document.getElementById('encounter-focus-tabs');
  const body = document.getElementById('encounter-focus-body');
  if (!tabs || !body || !node) return;
  const monsters = node.fields.monsters || [];
  tabs.querySelectorAll('[data-encf-tab]').forEach(tab => {
    const idx = parseInt(tab.dataset.encfTab);
    tab.addEventListener('click', () => {
      if (!monsters[idx]) return;
      encounterFocusState.selectedMonster = monsters[idx];
      renderEncounterFocusMode();
      document.getElementById('encounter-focus-body')?.scrollTo({top:0, behavior:'instant'});
    });
    tab.addEventListener('dragstart', e => {
      encounterFocusState.dragFrom = idx;
      tab.classList.add('dragging');
      try { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(idx)); } catch (_) {}
    });
    tab.addEventListener('dragend', () => tab.classList.remove('dragging'));
    tab.addEventListener('dragover', e => { e.preventDefault(); try { e.dataTransfer.dropEffect = 'move'; } catch (_) {} });
    tab.addEventListener('drop', e => {
      e.preventDefault();
      const from = encounterFocusState.dragFrom;
      const to = idx;
      if (!Number.isInteger(from) || from < 0 || from >= monsters.length || from === to) return;
      const [moved] = monsters.splice(from, 1);
      monsters.splice(to, 0, moved);
      encounterFocusState.selectedMonster = moved;
      encounterFocusState.dragFrom = null;
      markDirty();
      renderEncounterFocusMode();
    });
  });
  body.querySelectorAll('[data-encf-step]').forEach(btn => {
    btn.addEventListener('click', e => {
      e.stopPropagation();
      stepEncounterFocus(parseInt(btn.dataset.encfStep) || 0);
    });
  });

  // v1.3.98 — Run Encounter HP Enter is handled exclusively by the clone-safe
  // inline handleEncounterFocusHpKeydown() path. The former capture-phase delegated
  // handler ran first and stopped propagation, preventing the inline handler from
  // updating the visible field after +/- delta commits.

  // v1.3.92 — Run Encounter reuses renderMonsterHpBar(), but prior focus-mode
  // wiring never attached the HP commit/tick/undo handlers used by the normal
  // encounter card. Keep combat edits local to the focused DOM so they do not
  // wake/re-render the underlying canvas.
  const commitFocusHp = (m, i, raw) => {
    if (!m || raw === null || raw === undefined) return;
    const s = String(raw).trim();
    const cur = (typeof m.hp_current === 'number')
      ? m.hp_current
      : (parseInt((m.snapshot || {}).hp, 10) || 0);
    if (!s) { refreshEncounterFocusHp(node, m, i); return; }

    let next;
    // Accept ordinary hyphen-minus as well as the Unicode minus glyph.
    const deltaMatch = s.match(/^([+\-−])\s*(\d+)$/);
    if (deltaMatch) {
      const n = parseInt(deltaMatch[2], 10);
      next = cur + (deltaMatch[1] === '+' ? n : -n);
    } else {
      const abs = parseInt(s, 10);
      if (Number.isNaN(abs)) { refreshEncounterFocusHp(node, m, i); return; }
      next = abs;
    }
    if (next === cur) { refreshEncounterFocusHp(node, m, i); return; }

    m._hpPrev = cur;
    m.hp_current = next;
    refreshEncounterFocusHp(node, m, i);
    // refreshEncounterFocusHp intentionally avoids overwriting the actively
    // edited HP input. On an Enter commit this input is still focused, so
    // explicitly replace the typed delta (e.g. "-3") with the resulting HP.
    inp.value = String(next);
    markDirty();
  };

  body.querySelectorAll('input[data-peek-hp]').forEach(inp => {
    inp.addEventListener('click', e => e.stopPropagation());
    inp.addEventListener('mousedown', e => e.stopPropagation());
    inp.addEventListener('focus', () => {
      setTimeout(() => { try { inp.select(); } catch (_) {} }, 0);
    });
    inp.addEventListener('keydown', e => {
      if (e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        const i = parseInt(inp.dataset.peekHp, 10);
        const m = monsters[i];
        if (!m) return;
        inp.dataset.justCommitted = '1';
        commitFocusHp(m, i, inp.value);
        inp.blur();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        const i = parseInt(inp.dataset.peekHp, 10);
        const m = monsters[i];
        inp.dataset.justCommitted = '1';
        if (m) refreshEncounterFocusHp(node, m, i);
        inp.blur();
      }
    });
    inp.addEventListener('blur', () => {
      if (inp.dataset.justCommitted === '1') {
        delete inp.dataset.justCommitted;
        return;
      }
      const i = parseInt(inp.dataset.peekHp, 10);
      const m = monsters[i];
      if (!m) return;
      const cur = (typeof m.hp_current === 'number')
        ? m.hp_current
        : (parseInt((m.snapshot || {}).hp, 10) || 0);
      if (String(inp.value).trim() !== String(cur)) commitFocusHp(m, i, inp.value);
    });
  });

  body.querySelectorAll('button[data-hp-tick]').forEach(btn => {
    btn.addEventListener('mousedown', e => e.stopPropagation());
    btn.addEventListener('click', e => {
      e.stopPropagation();
      const [iStr, dStr] = btn.dataset.hpTick.split(',');
      const i = parseInt(iStr, 10);
      const d = parseInt(dStr, 10);
      const m = monsters[i];
      if (m) commitFocusHp(m, i, (d > 0 ? '+' : '') + d);
    });
  });

  body.querySelectorAll('button[data-hp-undo]').forEach(btn => {
    btn.addEventListener('mousedown', e => e.stopPropagation());
    btn.addEventListener('click', e => {
      e.stopPropagation();
      const i = parseInt(btn.dataset.hpUndo, 10);
      const m = monsters[i];
      if (!m || typeof m._hpPrev !== 'number') return;
      const cur = (typeof m.hp_current === 'number')
        ? m.hp_current
        : (parseInt((m.snapshot || {}).hp, 10) || 0);
      m.hp_current = m._hpPrev;
      m._hpPrev = cur;
      refreshEncounterFocusHp(node, m, i);
      markDirty();
    });
  });
}

function stepEncounterFocus(delta) {
  const node = getEncounterFocusNode();
  if (!node) return;
  const monsters = (node.fields && node.fields.monsters) || [];
  if (!monsters.length) return;
  let i = monsters.indexOf(encounterFocusState.selectedMonster);
  if (i < 0) i = 0;
  i = (i + delta + monsters.length) % monsters.length;
  encounterFocusState.selectedMonster = monsters[i];
  renderEncounterFocusMode();
  const body = document.getElementById('encounter-focus-body');
  if (body) body.scrollTop = 0;
}

function enterEncounterFocusMode(nodeId) {
  const node = state.nodes.get(nodeId);
  if (!node || node.type !== 'encounter') return;
  if (inFocusMode && typeof exitFocusMode === 'function') exitFocusMode();
  // Commit an open side-panel form before freezing its canvas representation.
  try { if (openNodeId === node.id && typeof commitOpenNodeFromForm === 'function') commitOpenNodeFromForm(); } catch (_) {}
  if (sidePanel && sidePanel.classList.contains('open') && typeof closeSidePanel === 'function') closeSidePanel();
  const monsters = (node.fields && Array.isArray(node.fields.monsters)) ? node.fields.monsters : [];
  inEncounterFocusMode = true;
  encounterFocusState = { nodeId: node.id, selectedMonster: monsters[0] || null, dragFrom: null };
  document.body.classList.add('encounter-focus-active');
  document.getElementById('encounter-focus-overlay')?.classList.add('open');
  renderEncounterFocusMode();
}

function exitEncounterFocusMode(returnToRunSession = true) {
  if (!inEncounterFocusMode) return;
  const node = getEncounterFocusNode();
  inEncounterFocusMode = false;
  document.body.classList.remove('encounter-focus-active');
  document.getElementById('encounter-focus-overlay')?.classList.remove('open');
  encounterFocusState = null;
  if (encounterFocusIdleSave != null) {
    if (typeof cancelIdleCallback === 'function') cancelIdleCallback(encounterFocusIdleSave);
    else clearTimeout(encounterFocusIdleSave);
    encounterFocusIdleSave = null;
  }
  // One consolidated repaint when the canvas wakes back up.
  if (node) refreshNodeFace(node);
  redrawEdges();
  // Persist any combat-state edits only after the canvas is visible again.
  if (saveGen > lastSavedGen && !saveTimer4c) saveTimer4c = setTimeout(attemptAutosave, 0);
  if (returnToRunSession) resumeRunSession();
}
window.enterEncounterFocusMode = enterEncounterFocusMode;
window.exitEncounterFocusMode = exitEncounterFocusMode;

// ── STATBLOCK READOUT (Stage 30) ──────────────────────────
// Read-only quick reference popped from a monster's group/singleton header.
// Fetches the full row from rq_monsters (`select=*`) so we can show
// immunities / resistances / vulnerabilities — fields not currently kept
// in the snapshot — alongside the basics.
//
// First fetch hits the network; subsequent opens of the same monster reuse
// the cached row stored on `m._fullStatblock` (cleared by Refresh ↻).
async function openStatblockReadout(monsterId, fallbackName) {
  if (!monsterId) {
    alert('No source monster ID — this stat block was added without linking to the Workshop.');
    return;
  }
  const modal = document.getElementById('sb-modal');
  const titleEl = document.getElementById('sb-modal-title');
  const bodyEl  = document.getElementById('sb-modal-body');
  if (!modal || !bodyEl) return;
  if (titleEl) titleEl.textContent = fallbackName || 'Statblock';
  bodyEl.innerHTML = '<div class="sb-loading">Loading…</div>';
  modal.classList.add('open');

  // Cache: if any imported monster on the canvas has the matching id and
  // already cached its full row, reuse it.
  let cached = null;
  state.nodes.forEach(n => {
    if (cached || n.type !== 'encounter') return;
    const list = (n.fields && n.fields.monsters) || [];
    list.forEach(m => {
      if (cached) return;
      if (String(m.monster_id) === String(monsterId) && m._fullStatblock) {
        cached = m._fullStatblock;
      }
    });
  });
  if (cached) {
    // Show something immediately, but do NOT trust the cache after Workshop edits.
    // Continue to fetch the current row below and replace the body when it returns.
    renderStatblockBody(mergeWorkshopRowWithEncounterSnapshot(cached, monsterId), bodyEl, titleEl);
  }
  try {
    const rows = await sbFetch('rq_monsters?id=eq.' + encodeURIComponent(monsterId) + '&select=*', { cache: 'no-store', headers: { 'Cache-Control': 'no-cache', 'Pragma': 'no-cache' } });
    if (!rows || !rows.length) {
      bodyEl.innerHTML = '<div class="sb-error">Monster not found in your Workshop. It may have been deleted, or RLS is blocking access.</div>';
      return;
    }
    const row = mergeWorkshopRowWithEncounterSnapshot(rows[0], monsterId);
    console.log('[Workshop → Canvas] statblock fresh row', { id: monsterId, name: row.name, actions: (row.actions||[]).map(a => ({ name:a.name, damage:a.damage, saveDC:a.saveDC, saveAbility:a.saveAbility })) });
    // Stash on every imported instance with this id AND replace the encounter snapshot.
    // v1.3.28: the statblock/book readout is also a live Workshop refresh path; otherwise
    // the modal can show fresh Workshop data while the encounter card continues to render
    // an old local snapshot.
    state.nodes.forEach(n => {
      if (n.type !== 'encounter') return;
      let touched = false;
      const list = (n.fields && n.fields.monsters) || [];
      list.forEach(m => {
        if (String(m.monster_id) === String(monsterId)) {
          m.snapshot = row;
          m._fullStatblock = row;
          touched = true;
        }
      });
      if (touched) refreshNodeFace(n);
    });
    renderStatblockBody(row, bodyEl, titleEl);
    markDirty();
  } catch (e) {
    bodyEl.innerHTML = '<div class="sb-error">Fetch failed: ' + escHtml(e.message) + '</div>';
  }
}

function closeStatblockModal() {
  const m = document.getElementById('sb-modal');
  if (m) m.classList.remove('open');
}

// Render the statblock body. Tolerant of missing fields — different
// monster sources (SRD bundle, custom Workshop) populate different
// columns. Anything absent is silently skipped.
function formatStructuredMechanicsLine(action) {
  const norm = normalizeWorkshopActionFieldAliases(action) || action || {};
  const mech = (typeof resolveAbilityMechanics === 'function') ? resolveAbilityMechanics(norm) : norm;
  const parts = [];
  if (mech.toHit !== undefined && mech.toHit !== null && mech.toHit !== '') parts.push('to hit ' + mech.toHit);
  if (mech.saveDC || mech.saveAbility) parts.push('DC ' + (mech.saveDC || '?') + ' ' + (mech.saveAbility || '') + ' save');
  if (mech.damage) parts.push('damage ' + mech.damage + (mech.damageType ? ' ' + mech.damageType : ''));
  const bd = actionBloodiedDamage(norm);
  if (bd) parts.push(actionBloodiedLabel(norm) + ' damage ' + bd + (actionBloodiedDamageType(norm) ? ' ' + actionBloodiedDamageType(norm) : ''));
  if (mech.extra) parts.push('rider ' + mech.extra + (mech.extraType ? ' ' + mech.extraType : ''));
  if (mech.range) parts.push('range/area ' + mech.range);
  if (mech.duration) parts.push('duration ' + mech.duration);
  return parts.join(' · ');
}

function renderStatblockBody(row, bodyEl, titleEl) {
  if (titleEl) titleEl.textContent = row.name || 'Statblock';
  const meta = [
    row.size || '',
    row.monster_type || '',
    row.alignment ? '· ' + row.alignment : '',
  ].filter(Boolean).join(' ');
  // Defenses block — the headline reason to open this readout
  const defenseRows = [];
  const def = (label, key) => {
    const v = row[key];
    if (!v) return;
    const text = Array.isArray(v) ? v.join(', ') : String(v);
    if (!text.trim()) return;
    defenseRows.push(`<div class="sb-def-row"><span class="sb-def-label">${label}:</span>${escHtml(text)}</div>`);
  };
  def('Damage Immunities',  'damage_immunities');
  def('Damage Resistances', 'damage_resistances');
  def('Damage Vulnerabilities', 'damage_vulnerabilities');
  def('Condition Immunities', 'condition_immunities');
  // Some schemas use snake_case OR camelCase OR singular forms. Try a few.
  if (!defenseRows.length) {
    def('Damage Immunities',     'damageImmunities');
    def('Damage Resistances',    'damageResistances');
    def('Damage Vulnerabilities','damageVulnerabilities');
    def('Condition Immunities',  'conditionImmunities');
  }
  // Abilities row: STR/DEX/CON/INT/WIS/CHA
  const abilKeys = ['str','dex','con','int','wis','cha'];
  const abilities = row.abilities || {};
  const abilRow = abilKeys.map(k => {
    const raw = abilities[k];
    let score = '?';
    if (Array.isArray(raw))      score = raw[0] != null ? raw[0] : '?';
    else if (raw != null)        score = raw;
    const n = parseInt(score);
    const mod = Number.isFinite(n) ? Math.floor((n - 10) / 2) : null;
    const modStr = mod == null ? '' : (mod >= 0 ? '+' + mod : String(mod));
    return `
      <div class="sb-abil">
        <span class="sb-abil-key">${k.toUpperCase()}</span>
        <span class="sb-abil-score">${escHtml(String(score))}</span>
        ${modStr ? `<span class="sb-abil-mod">${escHtml(modStr)}</span>` : ''}
      </div>
    `;
  }).join('');
  // Attribute table — saves, skills, senses, languages, speed, CR
  const attrLine = (label, val) => {
    if (!val) return '';
    const text = Array.isArray(val) ? val.join(', ')
               : (typeof val === 'object') ? Object.entries(val).map(([k,v]) => k + ' ' + (v >= 0 ? '+' + v : v)).join(', ')
               : String(val);
    if (!text.trim()) return '';
    return `<b>${label}</b><span>${escHtml(text)}</span>`;
  };
  const attrs = [
    attrLine('Armor Class', row.ac),
    attrLine('Hit Points',  row.hp + (row.hp_formula ? ' (' + row.hp_formula + ')' : '')),
    attrLine('Speed',       row.speed),
    attrLine('Saves',       row.saves),
    attrLine('Skills',      row.skills),
    attrLine('Senses',      row.senses),
    attrLine('Languages',   row.languages),
    attrLine('Challenge',   row.cr),
  ].filter(Boolean).join('');
  // Render features (special_abilities) and actions with full prose
  const renderFeatureList = (arr, sectionTitle) => {
    if (!Array.isArray(arr) || !arr.length) return '';
    const rows = arr.map(f => {
      const norm = normalizeWorkshopActionFieldAliases(f) || f;
      const mech = (typeof resolveAbilityMechanics === 'function') ? resolveAbilityMechanics(norm) : norm;
      const name = norm.name || norm.title || '';
      const desc = norm.desc || norm.description || norm.text || '';
      const structured = formatStructuredMechanicsLine(norm);
      const descDice = String(desc || '').match(/\d+d\d+(?:\s*[+\-]\s*\d+)?/g) || [];
      const mismatch = mech.damage && descDice.length && !descDice.map(x => x.replace(/\s+/g,'')).includes(String(mech.damage).replace(/\s+/g,''));
      const mechLine = structured ? `<div style="font-family:'JetBrains Mono',monospace;font-size:0.72rem;color:var(--gold-pale);margin:3px 0 2px;">Structured: ${escHtml(structured)}${mismatch ? ' <span style="color:var(--ember-pale);">↯ prose may be stale</span>' : ''}</div>` : '';
      return `
        <div class="sb-feature">
          <span class="sb-feature-name">${escHtml(name)}.</span>
          ${desc ? ' ' + escHtml(desc) : ''}
          ${mechLine}
        </div>
      `;
    }).join('');
    return `<div class="sb-section"><h4>${sectionTitle}</h4>${rows}</div>`;
  };
  const specials      = row.special_abilities || row.special || [];
  const actions       = row.actions || [];
  const legendary     = row.legendary_actions || (row.legendary ? row.legendary : []) || [];
  const lairActions   = row.lair_actions || [];
  bodyEl.innerHTML = `
    ${meta ? `<div class="sb-meta">${escHtml(meta)}</div>` : ''}
    ${attrs ? `<div class="sb-attrs-grid">${attrs}</div>` : ''}
    ${abilRow ? `<div class="sb-abilities-row">${abilRow}</div>` : ''}
    ${defenseRows.length ? `
      <div class="sb-section sb-defenses">
        <h4>Defenses</h4>
        <div class="sb-defenses-list">${defenseRows.join('')}</div>
      </div>` : ''}
    ${renderFeatureList(specials,    'Traits')}
    ${renderFeatureList(actions,     'Actions')}
    ${renderFeatureList(legendary,   'Legendary Actions')}
    ${renderFeatureList(lairActions, 'Lair Actions')}
    ${(!specials.length && !actions.length && !legendary.length && !lairActions.length) ?
      '<div class="sb-meta" style="margin-top:14px;">No traits or actions in this stat block.</div>' : ''}
  `;
}

// Allow Esc to close the statblock modal. One-time wire on first open.

['nf-mode','nf-culture','nf-style','nf-type','nf-tone','nf-count','nf-pasted'].forEach(id => {
  const el = document.getElementById(id);
  if (!el) return;
  const evt = (id === 'nf-pasted' || id === 'nf-count') ? 'input' : 'change';
  el.addEventListener(evt, () => {
    if (id === 'nf-mode') updateNameForgeModeUi();
    if (id === 'nf-style') {
      nameForgeFetchedRoots = [];
      nameForgePinnedRoots = new Set();
      renderNameForgeRootChips();
      const status = document.getElementById('name-forge-root-status');
      if (status) { status.className = ''; status.textContent = 'Style changed. Fetch translations again for this language/style.'; }
    }
    generateNameForgeResults();
  });
});

var nfCollectionSelect = document.getElementById('nf-collection-select');
if (nfCollectionSelect) nfCollectionSelect.addEventListener('change', () => renderNameForgeCollections(nfCollectionSelect.value));

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    const m = document.getElementById('sb-modal');
    if (m && m.classList.contains('open')) {
      e.stopPropagation();
      closeStatblockModal();
    }
  }
});
// Click on the backdrop (outside the card) closes too.
document.addEventListener('click', (e) => {
  const m = document.getElementById('sb-modal');
  if (!m || !m.classList.contains('open')) return;
  if (e.target === m) closeStatblockModal();
}, true);

async function doMonsterSearch(query, resultsEl, node) {
  // Search by name (ilike). Cap at 30 rows. The rq_monsters table has
  // RLS owner-only, so this returns only the signed-in user's monsters.
  resultsEl.classList.add('visible');
  resultsEl.innerHTML = '<div class="mon-empty">Searching…</div>';
  try {
    const enc = encodeURIComponent('%' + query + '%');
    const rows = await sbFetch(
      'rq_monsters?select=*' +
      '&name=ilike.' + enc +
      '&order=name.asc&limit=30'
    );
    if (!rows || !rows.length) {
      resultsEl.innerHTML = '<div class="mon-empty">No monsters match. Try Workshop to create one.</div>';
      return;
    }
    resultsEl.innerHTML = rows.map(r => `
      <div class="mon-result-row" data-mon-id="${r.id}">
        <span class="mon-result-name">${escHtml(r.name)}</span>
        <span class="mon-result-meta">${escHtml(r.size||'')} ${escHtml(r.monster_type||'')}</span>
        <span class="mon-result-meta">CR ${escHtml(r.cr||'?')}</span>
        <span class="mon-result-meta">HP ${escHtml(String(r.hp||'?'))} AC ${escHtml(String(r.ac||'?'))}</span>
      </div>`).join('');
    // Stash the rows in a closure-accessible spot so click-to-add can find them
    resultsEl._rows = rows;
    resultsEl.querySelectorAll('.mon-result-row').forEach(row => {
      row.addEventListener('click', () => {
        const id = row.dataset.monId;
        const r = rows.find(x => String(x.id) === String(id));
        if (r) addMonsterToEncounter(node, r);
      });
    });
  } catch (e) {
    resultsEl.innerHTML = '<div class="mon-empty">Search failed: ' + escHtml(e.message) + '</div>';
  }
}

// Pick the next available alphabetical letter for a new monster instance.
// Letters are globally unique ACROSS the encounter — so 3 goblins get A, B, C
// and 2 bandits joining them get D, E (not A, B again, which would visually
// collide with the goblins).
//
// Singletons (groups of size 1) don't need letters at all and skip allocation
// — see `recomputeMonsterLetters` for the cleanup pass.
function nextMonsterLetter(node) {
  const all = (node.fields && node.fields.monsters) || [];
  const used = new Set(all.map(m => (m.letter || '').toUpperCase()).filter(Boolean));
  for (let i = 0; i < 26; i++) {
    const c = String.fromCharCode(65 + i);
    if (!used.has(c)) return c;
  }
  // Fallback for >26 in one encounter: doubled letter
  for (let i = 0; i < 26; i++) {
    const c = String.fromCharCode(65 + i);
    if (!used.has(c + c)) return c + c;
  }
  return 'X';
}

// Recompute letters across all monsters in an encounter so that:
//   - singleton groups (count == 1) carry NO letter (cleared)
//   - multi groups (count >= 2) carry letters that are globally unique
//
// We preserve any existing valid letters when possible — only reassigning
// when needed to break collisions or when a group transitions singleton↔multi.
// Group order is determined by first-appearance in the monsters array
// (not by the group's content), so adding a new group doesn't re-letter
// existing groups.
//
// Call this after any add / remove / "+ another" / fill-group operation.
function recomputeMonsterLetters(node) {
  const arr = (node.fields && node.fields.monsters) || [];
  if (!arr.length) return;

  // Group by monster_id, preserving first-appearance order
  const groupOrder = [];
  const groupsByKey = new Map();
  arr.forEach((m, idx) => {
    const key = String(m.monster_id || ('__free_' + idx));
    if (!groupsByKey.has(key)) {
      groupOrder.push(key);
      groupsByKey.set(key, []);
    }
    groupsByKey.get(key).push(m);
  });

  // Pass 1: singletons get cleared. Their letters become available for others.
  groupOrder.forEach(key => {
    const grp = groupsByKey.get(key);
    if (grp.length === 1) {
      grp[0].letter = '';
      // If flav was just the auto-letter, clear it. If user typed flavor
      // text after the letter (e.g. "A: scarred"), preserve the descriptor
      // part so user-entered text isn't lost.
      const f = (grp[0].flav || '').trim();
      if (/^[A-Z]$/i.test(f)) {
        grp[0].flav = '';
      } else {
        // Strip any "X: " or "X " prefix where X is a single letter
        grp[0].flav = f.replace(/^[A-Z](?:\s*:\s*|\s+)/i, '');
      }
    }
  });

  // Pass 2: multi-groups. Find letters in use (only multi-group letters now,
  // since singletons were cleared). Reuse existing letters where they're
  // valid + non-colliding; otherwise pick the lowest free letter.
  const usedLetters = new Set();
  // First gather all currently-set letters from multi-groups, dropping dupes
  groupOrder.forEach(key => {
    const grp = groupsByKey.get(key);
    if (grp.length < 2) return;
    grp.forEach(m => {
      const c = (m.letter || '').toUpperCase();
      if (c && /^[A-Z]$/.test(c) && !usedLetters.has(c)) {
        usedLetters.add(c);
      }
    });
  });

  // Now walk multi-groups in order, ensure each instance has a unique letter.
  groupOrder.forEach(key => {
    const grp = groupsByKey.get(key);
    if (grp.length < 2) return;
    const seenInGroup = new Set();
    grp.forEach(m => {
      const existing = (m.letter || '').toUpperCase();
      let letter = '';
      if (existing && /^[A-Z]$/.test(existing) && !seenInGroup.has(existing)) {
        // Keep existing valid non-duplicate letter for this instance
        letter = existing;
      } else {
        // Find lowest-unused letter globally
        for (let i = 0; i < 26; i++) {
          const c = String.fromCharCode(65 + i);
          if (!usedLetters.has(c) && !seenInGroup.has(c)) {
            letter = c;
            break;
          }
        }
        if (!letter) letter = 'X';   // overflow fallback; encounters with >26 letters are silly anyway
      }
      seenInGroup.add(letter);
      usedLetters.add(letter);
      m.letter = letter;
      // Update flav to keep the letter in sync, preserving any descriptor text
      const f = (m.flav || '').trim();
      const descMatch = f.match(/^[A-Z](?:\s*:\s*|\s+)(.*)$/i);
      if (descMatch) {
        m.flav = descMatch[1] ? letter + ': ' + descMatch[1] : letter;
      } else if (f && !/^[A-Z]$/i.test(f)) {
        // flav was already pure descriptor (no letter prefix); prepend
        m.flav = letter + ': ' + f;
      } else {
        m.flav = letter;
      }
    });
  });
}


// v1.3.31 — Bloodied/swarmlike damage support.
// v1.3.34 — Rebased rider threshold fix onto full Encounter Balance Wizard UI; create/import/spell/borrow tools restored.
// v1.3.33 — Encounter Balance Wizard filters bloodied/threshold damage out of rider damage.
// v1.3.25 — Workshop action hydration/normalization.
// Workshop rows may carry mechanics in several first-class columns. Encounter
// nodes store a local snapshot, so add/refresh must hydrate the full row and
// normalize array-shaped fields before rendering. This prevents CR/HP from
// updating while actions remain stuck on an older, narrow snapshot.
function normalizeWorkshopActionFieldAliases(action) {
  if (!action || typeof action !== 'object') return action;
  const a = { ...action };
  // Workshop has evolved through camelCase, snake_case, and short field names.
  // Normalize all aliases so Canvas card buttons, override editor, and readout
  // all consume the same values after an existing skin is updated.
  if (a.saveDC == null || a.saveDC === '') a.saveDC = a.saveDc ?? a.save_dc ?? a.dc ?? '';
  if (a.saveDc == null || a.saveDc === '') a.saveDc = a.saveDC ?? a.save_dc ?? a.dc ?? '';
  if (a.save_dc == null || a.save_dc === '') a.save_dc = a.saveDC ?? a.saveDc ?? a.dc ?? '';
  if (a.saveAbility == null || a.saveAbility === '') a.saveAbility = a.save_ability ?? a.save ?? '';
  if (a.save_ability == null || a.save_ability === '') a.save_ability = a.saveAbility ?? a.save ?? '';
  if (a.saveResult == null || a.saveResult === '') a.saveResult = a.save_result ?? '';
  if (a.save_result == null || a.save_result === '') a.save_result = a.saveResult ?? '';
  if (a.damageType == null || a.damageType === '') a.damageType = a.dmgType ?? a.damage_type ?? '';
  if (a.dmgType == null || a.dmgType === '') a.dmgType = a.damageType ?? a.damage_type ?? '';
  // v1.3.31 — Bloodied / swarm damage aliases from Monster Workshop.
  if (a.bloodiedDamage == null || a.bloodiedDamage === '') a.bloodiedDamage = a.bloodied_damage ?? a.reducedDamage ?? a.reduced_damage ?? a.damage_bloodied ?? a.halfHpDamage ?? '';
  if (a.bloodied_damage == null || a.bloodied_damage === '') a.bloodied_damage = a.bloodiedDamage ?? a.reducedDamage ?? a.reduced_damage ?? a.damage_bloodied ?? a.halfHpDamage ?? '';
  if (a.bloodiedDamageType == null || a.bloodiedDamageType === '') a.bloodiedDamageType = a.bloodied_damage_type ?? a.reducedDamageType ?? a.reduced_damage_type ?? a.damageType ?? a.dmgType ?? '';
  if (a.damageThreshold == null || a.damageThreshold === '') a.damageThreshold = a.damage_threshold ?? a.bloodiedThreshold ?? a.bloodied_threshold ?? a.hpThreshold ?? a.hp_threshold ?? '0.5';
  if (a.extraType == null || a.extraType === '') a.extraType = a.extra_type ?? a.riderType ?? a.rider_type ?? '';
  if (a.extra_type == null || a.extra_type === '') a.extra_type = a.extraType ?? a.riderType ?? a.rider_type ?? '';
  if (a.extra == null || a.extra === '') a.extra = a.riderDamage ?? a.rider_damage ?? '';
  if (a.range == null || a.range === '') a.range = a.reach ?? a.area ?? '';
  return a;
}

function normalizeWorkshopActionArray(list) {
  return Array.isArray(list) ? list.map(normalizeWorkshopActionFieldAliases).filter(Boolean) : [];
}

function normalizeWorkshopMonsterSnapshot(row) {
  const r = { ...(row || {}) };
  r.actions = normalizeWorkshopActionArray(r.actions);
  r.bonus_actions = normalizeWorkshopActionArray(r.bonus_actions);
  r.reactions = normalizeWorkshopActionArray(r.reactions);
  r.legendary_actions = normalizeWorkshopActionArray(r.legendary_actions);
  r.lair_actions = normalizeWorkshopActionArray(r.lair_actions);
  r.mythic_actions = normalizeWorkshopActionArray(r.mythic_actions);
  r.villain_actions = normalizeWorkshopActionArray(r.villain_actions);
  r.special_abilities = normalizeWorkshopActionArray(r.special_abilities || r.special);
  r.special = r.special_abilities;
  r.damage_resistances = Array.isArray(r.damage_resistances)
    ? r.damage_resistances
    : (typeof r.damage_resistances === 'string'
        ? r.damage_resistances.replace(/^\s*\[|\]\s*$/g,'').split(',').map(x => x.trim().replace(/^"|"$/g,'')).filter(Boolean)
        : []);
  return r;
}

function findEncounterSnapshotForMonsterId(monsterId) {
  if (!monsterId || !state || !Array.isArray(state.nodes)) return null;
  let best = null;
  state.nodes.forEach(n => {
    if (best || n.type !== 'encounter') return;
    const list = (n.fields && n.fields.monsters) || [];
    list.forEach(m => {
      if (best) return;
      if (String(m.monster_id) === String(monsterId) && m.snapshot) {
        best = normalizeWorkshopMonsterSnapshot(m.snapshot);
      }
    });
  });
  return best;
}

function mergeWorkshopRowWithEncounterSnapshot(row, monsterId) {
  const fresh = normalizeWorkshopMonsterSnapshot(row || {});
  const snap = findEncounterSnapshotForMonsterId(monsterId || fresh.id);
  if (!snap) return fresh;
  const categories = ['actions','bonus_actions','reactions','legendary_actions','lair_actions','mythic_actions','villain_actions','special_abilities'];
  categories.forEach(k => {
    const freshArr = Array.isArray(fresh[k]) ? fresh[k] : [];
    const snapArr = Array.isArray(snap[k]) ? snap[k] : [];
    // v1.3.30: an older cached/readout shape can have empty full-statblock
    // arrays while the encounter snapshot already has the hydrated Workshop
    // action payload. Empty should not beat populated.
    if (!freshArr.length && snapArr.length) fresh[k] = snapArr;
  });
  if ((!fresh.special || !fresh.special.length) && fresh.special_abilities) fresh.special = fresh.special_abilities;
  return fresh;
}

async function hydrateWorkshopMonsterSnapshot(rowOrId) {
  const id = (rowOrId && rowOrId.id) || rowOrId;
  if (!id) return normalizeWorkshopMonsterSnapshot(rowOrId || {});
  try {
    const rows = await sbFetch('rq_monsters?id=eq.' + encodeURIComponent(id) + '&select=*', { cache: 'no-store', headers: { 'Cache-Control': 'no-cache', 'Pragma': 'no-cache' } });
    if (rows && rows.length) {
      console.log('[Workshop → Canvas] hydrated full row', {
        id: rows[0].id,
        name: rows[0].name,
        actions: Array.isArray(rows[0].actions) ? rows[0].actions.map(a => a && a.name) : rows[0].actions,
        bonus_actions: Array.isArray(rows[0].bonus_actions) ? rows[0].bonus_actions.map(a => a && a.name) : rows[0].bonus_actions,
        reactions: Array.isArray(rows[0].reactions) ? rows[0].reactions.map(a => a && a.name) : rows[0].reactions,
        special_abilities: Array.isArray(rows[0].special_abilities) ? rows[0].special_abilities.map(a => a && a.name) : rows[0].special_abilities
      });
      return normalizeWorkshopMonsterSnapshot(rows[0]);
    }
  } catch (e) {
    console.warn('[Workshop → Canvas] full-row hydration failed; using search row snapshot', e);
  }
  return normalizeWorkshopMonsterSnapshot(rowOrId || {});
}

function getWorkshopRenderableActions(sn) {
  const out = [];
  const add = (list, label, prefix) => {
    if (!Array.isArray(list)) return;
    list.forEach((a, i) => {
      if (!a) return;
      // Mutate the source action with lightweight metadata instead of cloning;
      // override edits must write back to the real snapshot action object.
      a._workshopActionKind = label;
      a._workshopActionSourceIndex = i;
      a._workshopActionPrefix = prefix;
      out.push(a);
    });
  };
  add(sn && sn.actions, '', '');
  add(sn && sn.bonus_actions, 'Bonus', 'BA: ');
  add(sn && sn.reactions, 'Reaction', 'R: ');
  add(sn && sn.legendary_actions, 'Legendary', 'LA: ');
  add(sn && sn.lair_actions, 'Lair', 'Lair: ');
  add(sn && sn.mythic_actions, 'Mythic', 'Mythic: ');
  add(sn && sn.villain_actions, 'Villain', 'VA: ');
  return out;
}

async function addMonsterToEncounter(node, row) {
  row = await hydrateWorkshopMonsterSnapshot(row);
  node.fields = node.fields || {};
  if (!Array.isArray(node.fields.monsters)) node.fields.monsters = [];
  // Push without a pre-assigned letter — recomputeMonsterLetters will
  // figure out whether it needs one (and which one) based on whether this
  // creates a new singleton or grows an existing group into multi.
  node.fields.monsters.push({
    monster_id: row.id,
    flav: '',
    letter: '',
    snapshot: row,
  });
  recomputeMonsterLetters(node);
  // Repaint side panel + canvas face
  if (sidePanel.classList.contains('open') && openNodeId === node.id) {
    renderSidePanelBody(node, BLOCK_TYPES.encounter);
  }
  refreshNodeFace(node);
  redrawEdges();
  markDirty();
  // Clear search
  const input = document.getElementById('monSearchInput');
  if (input) input.value = '';
  const results = document.getElementById('monResults');
  if (results) { results.innerHTML = ''; results.classList.remove('visible'); }
}

function removeImportedMonster(node, idx) {
  if (!node.fields || !Array.isArray(node.fields.monsters)) return;
  node.fields.monsters.splice(idx, 1);
  // Re-letter the remaining instances — a multi-group becoming a singleton
  // should drop its letter; gaps in the global letter sequence are tolerable.
  recomputeMonsterLetters(node);
  if (sidePanel.classList.contains('open') && openNodeId === node.id) {
    renderSidePanelBody(node, BLOCK_TYPES.encounter);
  }
  refreshNodeFace(node);
  redrawEdges();
  markDirty();
}

async function refreshImportedMonster(node, idx) {
  if (!node.fields || !Array.isArray(node.fields.monsters)) return;
  const m = node.fields.monsters[idx];
  if (!m || !m.monster_id) return;
  try {
    const rows = await sbFetch('rq_monsters?id=eq.' + encodeURIComponent(m.monster_id) + '&select=*', { cache: 'no-store', headers: { 'Cache-Control': 'no-cache', 'Pragma': 'no-cache' } });
    if (!rows || !rows.length) {
      alert('Source monster not found in Workshop. It may have been deleted.');
      return;
    }
    const fresh = normalizeWorkshopMonsterSnapshot(rows[0]);
    const targetId = String(m.monster_id);
    // v1.3.28: refresh every encounter instance using this Workshop row, not just
    // the clicked array index. Duplicate/sibling instances otherwise keep stale
    // actions and can be used by group/card renderers.
    state.nodes.forEach(n => {
      if (n.type !== 'encounter') return;
      const list = (n.fields && n.fields.monsters) || [];
      list.forEach(mm => {
        if (String(mm.monster_id) === targetId) {
          mm.snapshot = fresh;
          delete mm._fullStatblock;
        }
      });
      refreshNodeFace(n);
    });
    console.log('[Workshop → Canvas] refreshed encounter monster everywhere', {
      id: targetId,
      name: fresh.name,
      actions: (fresh.actions||[]).map(a => ({ name:a.name, damage:a.damage, descDamage:(String(a.desc||'').match(/\d+d\d+(?:\s*[+\-]\s*\d+)?/g)||[]) })),
      bonus_actions: (fresh.bonus_actions||[]).map(a => a.name),
      reactions: (fresh.reactions||[]).map(a => a.name)
    });
    if (sidePanel.classList.contains('open') && openNodeId === node.id) {
      renderSidePanelBody(node, BLOCK_TYPES.encounter);
    }
    redrawEdges();
    markDirty();
  } catch (e) {
    alert('Refresh failed: ' + e.message);
  }
}

// ── CANVAS-FACE MONSTER CARDS (rendered inside renderNodeFace) ──
// Returns an HTML string to append to the encounter face, listing each
// imported monster as a mini-card with rollable action buttons.
// ── TRAP CANVAS-FACE ROLL BUTTONS ─────────────────────────
// ── HAZARD ROLLS (shared by Trap and Scene blocks) ─────────
// Renders a row of detection rolls (perception/investigation/disarm) and
// a row of effect rolls (save / damage / save→damage) — each button is
// conditional on having the relevant fields populated. Trap and Scene
// share the exact same UI; the only difference is the field-key prefix
// (Trap uses `perc_dc`, Scene uses `haz_perc_dc`) and the source label
// shown in the rolled chat card.
//
// Skill ability map: classic D&D 5e standards.
//   Perception     → WIS
//   Investigation  → INT
//   Disarm (sleight of hand / thieves' tools) → DEX
const TRAP_SKILL_ABIL = { Perception: 'WIS', Investigation: 'INT', Disarm: 'DEX' };

// `prefix` is '' for Trap and 'haz_' for Scene — used to read field keys.
// `tag`    is a short identifier embedded in the data-* attributes
//          (`'trap'` or `'haz'`) so click handlers know which dispatcher
//          set to invoke and don't collide if a node ever rendered both
//          (defensive — currently each block type uses just one).
function _renderHazardRollsHtml(node, prefix, tag) {
  const f = node.fields || {};
  const get = (k) => f[prefix + k];

  const percDC   = get('perc_dc')   ? parseInt(get('perc_dc'))   : null;
  const invDC    = get('inv_dc')    ? parseInt(get('inv_dc'))    : null;
  const disDC    = get('disarm_dc') ? parseInt(get('disarm_dc')) : null;
  // Stage 41: validate save_stat against the canonical 6 — bad imports
  // (some Discord-recap traps got prose like "with," fed into save_stat)
  // would otherwise render as "WITH, Save DC 13" and produce broken
  // VTT rolls. If the value isn't a real ability code, drop the save
  // button entirely.
  const SAVE_ABILITIES = ['DEX','CON','STR','WIS','INT','CHA'];
  const rawSaveStat = (get('save_stat') || '').toString().trim().toUpperCase();
  const saveStat   = SAVE_ABILITIES.includes(rawSaveStat) ? rawSaveStat : '';
  const saveDC   = get('save_dc') ? parseInt(get('save_dc')) : null;
  const dmg      = (get('damage')  || '').toString().trim();
  const dmgType  = (get('dmg_type') || 'damage').toString();

  const detectBtns = [];
  if (percDC) detectBtns.push(`<button class="node-trap-btn detect" data-${tag}-roll="perc" type="button">
    <span class="roll-icon">🔍</span>Perception DC ${percDC}</button>`);
  if (invDC)  detectBtns.push(`<button class="node-trap-btn detect" data-${tag}-roll="inv" type="button">
    <span class="roll-icon">🔬</span>Investigation DC ${invDC}</button>`);
  if (disDC)  detectBtns.push(`<button class="node-trap-btn detect" data-${tag}-roll="dis" type="button">
    <span class="roll-icon">🛠</span>Disarm DC ${disDC}</button>`);

  const effectBtns = [];
  if (saveDC && saveStat) effectBtns.push(`<button class="node-trap-btn" data-${tag}-roll="save" type="button">
    <span class="roll-icon">🎯</span>${escHtml(saveStat)} Save DC ${saveDC}</button>`);
  if (dmg) effectBtns.push(`<button class="node-trap-btn damage" data-${tag}-roll="dmg" type="button">
    <span class="roll-icon">🩸</span>${escHtml(dmg)} ${escHtml(dmgType)}</button>`);
  if (saveDC && saveStat && dmg) effectBtns.push(`<button class="node-trap-btn damage" data-${tag}-roll="savedmg" type="button">
    <span class="roll-icon">⚡</span>Save → Damage</button>`);

  if (!detectBtns.length && !effectBtns.length) return '';

  return `
    <div class="node-trap-rolls">
      ${detectBtns.length ? `<div class="node-trap-row">
          <span class="node-trap-row-label">Detect</span>
          ${detectBtns.join('')}
        </div>` : ''}
      ${effectBtns.length ? `<div class="node-trap-row">
          <span class="node-trap-row-label">Effect</span>
          ${effectBtns.join('')}
        </div>` : ''}
    </div>`;
}

function _wireHazardRollClicks(nodeEl, node, prefix, tag, sourceLabel) {
  const f = () => node.fields || {};
  const get = (k) => f()[prefix + k];
  // Idempotent wireup — strip stale listeners by clone-replacing each
  // button. Same rationale as wireMonsterRollClicks.
  nodeEl.querySelectorAll(`button[data-${tag}-roll]`).forEach(btn => {
    const fresh = btn.cloneNode(true);
    btn.parentNode.replaceChild(fresh, btn);
  });
  nodeEl.querySelectorAll(`button[data-${tag}-roll]`).forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();    // don't open side panel
      const what = btn.dataset[tag + 'Roll'];
      const name = node.title || sourceLabel;
      if (what === 'perc' && get('perc_dc')) {
        b20RollSkillCheck(name, 'Perception', TRAP_SKILL_ABIL.Perception, parseInt(get('perc_dc')));
      } else if (what === 'inv' && get('inv_dc')) {
        b20RollSkillCheck(name, 'Investigation', TRAP_SKILL_ABIL.Investigation, parseInt(get('inv_dc')));
      } else if (what === 'dis' && get('disarm_dc')) {
        b20RollSkillCheck(name, 'Disarm', TRAP_SKILL_ABIL.Disarm, parseInt(get('disarm_dc')));
      } else if (what === 'save') {
        // Stage 41: defensive validation here too — bad data may have
        // got past the render-time filter through some other path.
        const SAVE_ABILITIES = ['DEX','CON','STR','WIS','INT','CHA'];
        const rawSaveStat = (get('save_stat') || '').toString().trim().toUpperCase();
        const saveStat = SAVE_ABILITIES.includes(rawSaveStat) ? rawSaveStat : 'DEX';
        const saveDC   = get('save_dc') ? parseInt(get('save_dc')) : null;
        b20RollSavingThrow(name, saveStat, saveDC);
      } else if (what === 'dmg') {
        const dmg     = (get('damage') || '').toString().trim();
        const dmgType = (get('dmg_type') || 'damage').toString();
        if (dmg) b20RollTrapDamage(name, dmg, dmgType);
      } else if (what === 'savedmg') {
        const SAVE_ABILITIES = ['DEX','CON','STR','WIS','INT','CHA'];
        const rawSaveStat = (get('save_stat') || '').toString().trim().toUpperCase();
        const saveStat = SAVE_ABILITIES.includes(rawSaveStat) ? rawSaveStat : 'DEX';
        const saveDC   = get('save_dc') ? parseInt(get('save_dc')) : null;
        const dmg      = (get('damage')   || '').toString().trim();
        const dmgType  = (get('dmg_type')  || 'damage').toString();
        b20RollSavingThrow(name, saveStat, saveDC);
        if (dmg) setTimeout(() => b20RollTrapDamage(name, dmg, dmgType), 300);
      }
    });
  });
}

// Trap blocks: roll buttons read unprefixed fields (legacy schema).
// Stage 41: render a compact "label · value" readout of selected fields
// from a node, suitable for inclusion on the canvas card body. Skips
// fields whose value is empty or matches a "skip if equal" sentinel.
// Looks up labels from BLOCK_TYPES so renames stay in sync. Used by the
// trap card (and, pending design confirmation, NPC / Clue / Scene).
//
//   keys      — array of field-key strings to surface
//   skipKeys  — set of keys whose value WILL be displayed only if non-empty
//               (default: all keys are conditionally shown)
//
// Output: a small block with a header, then one line per non-empty field.
// Returns '' if no field has a value (so empty readouts don't add chrome).
function renderFieldReadoutHtml(node, keys) {
  if (!node || !Array.isArray(keys) || !keys.length) return '';
  const def = BLOCK_TYPES[node.type];
  if (!def || !Array.isArray(def.fields)) return '';
  const labelByKey = {};
  def.fields.forEach(f => { labelByKey[f.key] = f.label || f.key; });
  const f = node.fields || {};
  const lines = [];
  keys.forEach(k => {
    const v = f[k];
    if (v === undefined || v === null) return;
    const s = String(v).trim();
    if (!s) return;
    lines.push(
      '<div class="node-fields-readout-row">'
      + '<span class="node-fields-readout-label">' + escHtml(labelByKey[k] || k) + '</span>'
      + '<span class="node-fields-readout-value">' + escHtml(s) + '</span>'
      + '</div>'
    );
  });
  if (!lines.length) return '';
  return '<div class="node-fields-readout">' + lines.join('') + '</div>';
}

// Stage 41: trap card readout — surface the structured fields the DM
// most often wants visible without opening the panel: trigger type and
// reset behavior. Trigger description is already in node.summary so we
// don't repeat it here.
function renderTrapFieldsHtml(node) {
  if (!node || node.type !== 'trap') return '';
  return renderFieldReadoutHtml(node, ['trigger', 'reset']);
}

// Stage 41b: NPC card readout — Identity + Psychology fields, in the
// order they appear in the field config. `appearance` is the summary
// (already shown above) so it's skipped. Interaction (patience, hooks,
// secret) and Director Notes are intentionally excluded — those are
// per-encounter operational data the DM keeps in the side panel.
function renderNpcFieldsHtml(node) {
  if (!node || node.type !== 'npc') return '';
  return renderFieldReadoutHtml(node, [
    'name', 'role', 'ancestry', 'occupation',
    'motivations', 'pitfalls', 'mannerism',
  ]);
}

// Stage 41b: Clue card readout — Clue Details + Discovery + Connections.
// `reveals` is the summary so we skip it. Director Notes excluded.
function renderClueFieldsHtml(node) {
  if (!node || node.type !== 'clue') return '';
  return renderFieldReadoutHtml(node, [
    'clue_title', 'where',
    'passive_dc', 'check_skill', 'active_dc',
    'connects', 'stakes',
  ]);
}

// Stage 41b: Scene card readout — Location, Environment, and the
// scene's "Encounters & Events" overview. `description` is the summary
// so it's skipped. Embedded hazard mechanics (haz_*) are NOT listed
// here because the hazard roll buttons (renderSceneHazardRollsHtml)
// already surface them as actionable controls.
function renderSceneFieldsHtml(node) {
  if (!node || node.type !== 'scene') return '';
  return renderFieldReadoutHtml(node, [
    'location', 'area_type',
    'lighting', 'terrain', 'air', 'sound',
    'event_trigger', 'hazard',
  ]);
}

function renderTrapRollsHtml(node) {
  if (node.type !== 'trap') return '';
  return _renderHazardRollsHtml(node, '', 'trap');
}
function wireTrapRollClicks(nodeEl, node) {
  if (node.type !== 'trap') return;
  _wireHazardRollClicks(nodeEl, node, '', 'trap', 'Trap');
}

// Scene blocks: same UI but reads `haz_*` prefixed fields.
function renderSceneHazardRollsHtml(node) {
  if (node.type !== 'scene') return '';
  return _renderHazardRollsHtml(node, 'haz_', 'haz');
}
function wireSceneHazardClicks(nodeEl, node) {
  if (node.type !== 'scene') return;
  _wireHazardRollClicks(nodeEl, node, 'haz_', 'haz', 'Scene');
}


function renderMonsterCardsHtml(node) {
  if (node.type !== 'encounter') return '';
  const list = node.fields && Array.isArray(node.fields.monsters) ? node.fields.monsters : [];
  if (!list.length) return '';
  const groups = groupImportedMonsters(list);
  return `
    <div class="node-monsters">
      ${groups.map(g => renderMonsterGroupHtml(g, node)).join('')}
    </div>`;
}

// One group of same-stat-block monsters → one card on the canvas.
// Singletons: no group wrapper or count; just render the lone instance with
// `.singleton` class so the flavor letter stays hidden.
//
// Stage 32: when the encounter has a group-level name override stored at
// node.fields.groupNameOverrides[monster_id], the header shows the
// override name (with the source name struck through in a small note),
// and the override applies to every instance in the group via
// _monsterDisplayName. Click the name to inline-rename.
function renderMonsterGroupHtml(g, node) {
  if (g.items.length === 1) {
    const { m, idx } = g.items[0];
    return renderOneMonsterCard(m, idx, true);
  }
  const sn = g.snapshot || {};
  const stats = [
    sn.cr ? 'CR ' + sn.cr : '',
    sn.ac ? 'AC ' + sn.ac : '',
  ].filter(Boolean).join(' · ');
  // Resolve the group-level name override (if any) for this monster_id.
  const overrideMap = (node && node.fields && node.fields.groupNameOverrides) || {};
  const overrideName = (g.monster_id && overrideMap[g.monster_id])
    ? String(overrideMap[g.monster_id]).trim()
    : '';
  const displayName = overrideName || g.name;
  // Small ghost of the source name when overridden, so the DM remembers
  // what's underneath the skin.
  const sourceGhost = overrideName
    ? `<span class="node-mon-group-source" title="Source stat block name (click name to change override)">${escHtml(g.name)}</span>`
    : '';
  return `
    <div class="node-mon-group" data-group-id="${escAttr(g.monster_id || '')}">
      <div class="node-mon-group-header">
        <button class="node-mon-group-readout-btn" data-mon-readout="${escAttr(g.monster_id || '')}|${escAttr(g.name || '')}"
                type="button"
                title="Open read-only stat block (immunities, resistances, full traits)">📖</button>
        <span class="node-mon-group-name ${overrideName ? 'overridden' : ''}"
              data-group-name-edit="${escAttr(g.monster_id || '')}"
              title="Click to rename this whole group (e.g. Ankheg → Null Maw). Per-instance overrides still win on top.">${escHtml(displayName)}</span>
        ${sourceGhost}
        <span class="node-mon-group-count">×${g.items.length}</span>
        <span class="node-mon-group-stats">${escHtml(stats)}</span>
        <button class="node-mon-group-flavor-btn" data-flavor-fill-group="${escAttr(g.monster_id || '')}"
                title="Auto-fill flavor descriptors for all instances starting from a chosen letter">🎲 Flavor</button>
      </div>
      ${g.items.map(({m, idx}) => renderOneMonsterCard(m, idx, false)).join('')}
    </div>`;
}


function normalizeWorkshopActionList(list, label) {
  if (!Array.isArray(list)) return [];
  return list.map((a, i) => {
    if (!a || typeof a !== 'object') return null;
    // v1.3.30: keep the original action object instead of cloning. Override
    // edits and refreshed Workshop fields must remain attached to the snapshot
    // that gets saved with the encounter. Also normalize saveDc/save_dc,
    // dmgType/damageType, etc. before render/roll code reads it.
    const norm = normalizeWorkshopActionFieldAliases(a) || a;
    Object.assign(a, norm);
    a._encounterActionCategory = label || '';
    a._encounterSourceIndex = i;
    return a;
  }).filter(Boolean);
}

function getMonsterRollActions(sn) {
  if (!sn) return [];
  const out = [];
  const add = (list, label) => {
    normalizeWorkshopActionList(list, label).forEach(a => out.push(a));
  };
  add(sn.actions, 'Action');
  add(sn.bonus_actions, 'Bonus');
  add(sn.reactions, 'Reaction');
  add(sn.legendary_actions, 'Legendary');
  add(sn.lair_actions, 'Lair');
  add(sn.mythic_actions, 'Mythic');
  add(sn.villain_actions, 'Villain');
  return out;
}

function renderOneMonsterCard(m, idx, isSingleton) {
  const sn = normalizeWorkshopMonsterSnapshot(m.snapshot || {});
  const stats = [
    sn.cr ? 'CR ' + sn.cr : '',
    sn.hp ? 'HP ' + sn.hp : '',
    sn.ac ? 'AC ' + sn.ac : '',
  ].filter(Boolean).join(' · ');
  const actions = getMonsterRollActions(sn).slice(0, 12);
  // Special abilities (Death Burst, Frightful Presence, etc.) live under
  // `special_abilities` (DB column) or `special` (SRD bundled shape).
  const specials = (sn.special_abilities || sn.special || []);
  const peekOpen = !!m._peekOpen;
  const isDead = (typeof m.hp_current === 'number') && m.hp_current <= 0;
  const isDeactivated = !!m._deactivated;
  const showFlav = !isSingleton;
  // Current CR shown in the dropdown is taken from the snapshot. The
  // baseline (for proportional rescale) lives in m._scaledFromCr if the
  // user has previously scaled this instance — otherwise we use the
  // current snapshot CR as the baseline.
  const currentCR = String(sn.cr || '').trim();
  const isScaled = !!m._scaledFromCr;
  // Stage 59 / DPR Flat Balanced: remove the inline CR dropdown. The automatic scaler is too
  // opaque for complex action routines and can generate misleading damage
  // dice. CR changes should be made in the Encounter Balance Wizard, where
  // the DPR budget, raw Multiattack text, and dice allocation are visible.
  const crDropdown = `
    <span class="node-mon-cr-pill ${isScaled ? 'scaled' : ''}"
          title="CR changes now live in the ⚖ Wizard so damage allocation stays visible and adjustable.">
      CR ${escHtml(currentCR || '?')}
    </span>`;
  // Display name for the card title. Per-instance override (m.nameOverride)
  // wins over the snapshot's source name. Click → enter edit mode (handled
  // in wireMonsterRollClicks).
  const baseName = (m.nameOverride && m.nameOverride.trim())
    ? m.nameOverride.trim()
    : (sn.name || 'Unknown monster');
  const overridden = !!(m.nameOverride && m.nameOverride.trim());
  const nameSlot = isSingleton
    ? `<span class="node-mon-name ${overridden ? 'overridden' : ''}"
             data-mon-name-edit="${idx}"
             title="Click to rename this monster instance">${escHtml(baseName)}</span>`
    : `<span class="node-mon-name ${overridden ? 'overridden' : ''}"
             data-mon-name-edit="${idx}"
             style="${overridden ? '' : 'font-style:italic;color:var(--steel-pale);font-size:0.78rem;'}"
             title="Click to give this instance a custom name">${overridden ? escHtml(baseName) : 'instance'}</span>`;
  return `
    <div class="node-mon ${isDead ? 'dead' : ''} ${isDeactivated ? 'deactivated' : ''} ${isSingleton ? 'singleton' : ''}" data-mon-idx="${idx}">
      <div class="node-mon-header">
        <span class="node-mon-flav">${showFlav ? escHtml(m.flav || m.letter || '?') : ''}</span>
        ${showFlav && m.flavorDesc ? (() => {
          const L = String(m.letter || (m.flav || 'A')).charAt(0).toUpperCase();
          const pool = (FLAVOR_WORDS[L] || []).slice().sort();
          const cur = m.flavorDesc;
          const inPool = pool.includes(cur);
          const opts = pool.map(w =>
            `<option value="${escAttr(w)}" ${w === cur ? 'selected' : ''}>${escHtml(w)}</option>`
          ).join('');
          // If the current descriptor isn't in the pool (custom text from
          // side-panel input, or stale data), prepend it as a selected
          // option so the select shows the right value.
          const customOpt = inPool ? '' :
            `<option value="${escAttr(cur)}" selected>${escHtml(cur)}</option>`;
          return `
            <span class="node-mon-flavor-desc-wrap" title="Pick a different ${L}-word, or click 🎲 for random">— 
              <select class="node-mon-flavor-select" data-flavor-select="${idx}"
                      title="Pick a different ${L}-word">
                ${customOpt}${opts}
              </select>
            </span>
            <button class="node-mon-flavor-reroll" data-flavor-reroll="${idx}" type="button"
                    title="Re-roll descriptor for this instance">🎲</button>
          `;
        })() : ''}
        ${isSingleton && m.monster_id ? `
          <button class="node-mon-readout-btn" data-mon-readout="${escAttr(m.monster_id)}|${escAttr(sn.name || '')}"
                  type="button"
                  title="Open read-only stat block (immunities, resistances, full traits)">📖</button>
        ` : ''}
        ${nameSlot}
        ${isSingleton ? `<span class="node-mon-stats">${escHtml(stats)}</span>` : ''}
        ${crDropdown}
        <button class="node-mon-balance-btn" data-mon-initiative="${idx}" type="button" title="Roll initiative through Beyond20">Initiative</button>
        <button class="node-mon-balance-btn" data-mon-balance="${idx}" type="button"
                title="Open full-screen Encounter Balance Wizard for this monster">⚖ Wizard</button>
        <button class="node-mon-deact-btn ${isDeactivated ? 'is-deactivated' : ''}"
                data-peek-deact="${idx}" type="button"
                title="${isDeactivated ? 'Reactivate this monster' : 'Sideline this monster (kept in encounter, just out of the fight)'}"
                >${isDeactivated ? '▶' : '⏸'}</button>
        <button class="node-mon-peek-toggle ${peekOpen ? 'open' : ''}"
                data-peek-toggle="${idx}" type="button"
                title="Show / hide statblock peek">${peekOpen ? '▼ peek' : '▶ peek'}</button>
      </div>
      ${renderMonsterHpBar(m, idx)}
      ${(() => {
        // Stage 36: count hidden actions/triggers so we can offer a
        // "+ N hidden" toggle pill. Pill click flips m._showHidden,
        // which makes hidden buttons render greyed-out (still
        // clickable to fire, but visibly distinguished). The user
        // un-hides via the override editor's checkbox.
        const showHidden = !!m._showHidden;
        let hiddenCount = 0;
        actions.forEach(a => { if (a && a._override && a._override.hidden) hiddenCount++; });
        specials.forEach(s => { if (s && s._override && s._override.hidden) hiddenCount++; });
        const pill = hiddenCount > 0
          ? `<button class="node-mon-show-hidden ${showHidden ? 'on' : ''}"
                     data-show-hidden="${idx}" type="button"
                     title="${showHidden ? 'Hide the ' + hiddenCount + ' hidden action(s) again' : 'Show ' + hiddenCount + ' hidden action(s) so you can un-hide them'}">
              ${showHidden ? '◉' : '◎'} ${hiddenCount} hidden
            </button>`
          : '';
        const actionsHtml = actions.length
          ? `<div class="node-mon-actions">
              ${actions.map((a, ai) => renderActionButton(a, idx, ai, { showHidden, monster: m })).join('')}
              ${pill}
            </div>`
          : (pill ? `<div class="node-mon-actions">${pill}</div>` : '<div class="node-mon-stats" style="opacity:0.6;">No rollable actions on this stat block.</div>');
        return actionsHtml + renderTriggerButtons(specials, idx, { showHidden, monster: m }) + renderSpellButtons(m.snapshot, idx);
      })()}
      ${renderOverrideEditor(m, idx)}
      <div class="node-mon-peek ${peekOpen ? 'open' : ''}" data-peek-body="${idx}">
        ${renderMonsterPeekBody(m, idx)}
      </div>
    </div>`;
}


// v1.3.78: cloned encounter monsters may share the same imported snapshot object.
// Before editing an action/trigger override, detach the selected monster's
// snapshot so changes apply only to that combatant instance.
function ensureEncounterMonsterInstanceDetached(node, monIdx) {
  try {
    const monsters = (node && node.fields && Array.isArray(node.fields.monsters)) ? node.fields.monsters : [];
    const m = monsters[monIdx];
    if (!m) return null;
    const cloneJson = (obj) => JSON.parse(JSON.stringify(obj || {}));
    if (m.snapshot && typeof m.snapshot === 'object') {
      m.snapshot = cloneJson(m.snapshot);
    } else {
      m.snapshot = {};
    }
    if (m._originalSnapshot && typeof m._originalSnapshot === 'object') {
      m._originalSnapshot = cloneJson(m._originalSnapshot);
    }
    m._rqDetachedInstanceSnapshot = true;
    return m;
  } catch (err) {
    console.warn('[encounter detach] Could not detach monster instance snapshot', err);
    return null;
  }
}

// ── ACTION OVERRIDE EDITOR ────────────────────────────────
// Inline editor that opens when the user clicks ✎ on an action or
// trigger button. Edits write to action._override on the snapshot;
// resolveAbilityMechanics reads the override first.
//
// Per-instance UI state: `m._editingAction = { kind: 'action'|'trigger', i: actIdx }`
// indicates which action this card is currently editing. Closed when null.
function renderOverrideEditor(m, monIdx) {
  const editing = m._editingAction;
  if (!editing) return '';
  const sn = m.snapshot || {};
  const list = editing.kind === 'trigger'
    ? (sn.special_abilities || sn.special || [])
    : getWorkshopRenderableActions(sn);
  const a = list[editing.i];
  if (!a) return '';
  const ov = a._override || {};
  const r  = resolveAbilityMechanics(a);
  const ab = (val) => ['STR','DEX','CON','INT','WIS','CHA'].map(k =>
    `<option value="${k}" ${val === k ? 'selected' : ''}>${k}</option>`
  ).join('');
  // Show resolver's current value as placeholder so DM sees what they
  // have right now without needing to open Workshop. Override value (if
  // any) shows in the input itself.
  const ph = (val) => val == null || val === '' ? '' : `placeholder="${escAttr(String(val))}"`;
  return `
    <div class="node-mon-override" data-mon-override="${monIdx}">
      <div class="node-mon-override-title">
        Override <span class="ov-name">${escHtml(a.name || '?')}</span>
      </div>
      <div class="node-mon-override-grid">
        <label class="ov-name-field">Display Name <span class="ov-hint">(rename for theme — e.g. "Acid Spray" → "Gelatinous Burst")</span>
          <input type="text" data-ov-key="name"        value="${escAttr(ov.name || '')}"        ${ph(a.name)}>
        </label>
        <label>To-Hit
          <input type="text" data-ov-key="toHit"       value="${escAttr(ov.toHit || '')}"       ${ph(r.toHit)}>
        </label>
        <label>Reach / Range
          <input type="text" data-ov-key="reach"       value="${escAttr(ov.reach || '')}"       ${ph(r.reach || r.range)}>
        </label>
        <label>Save DC
          <input type="text" data-ov-key="saveDC"      value="${escAttr(ov.saveDC || '')}"      ${ph(r.saveDC)}>
        </label>
        <label>Save Ability
          <select data-ov-key="saveAbility">
            <option value="" ${!ov.saveAbility ? 'selected' : ''}>— use parsed (${escHtml(r.saveAbility || '?')}) —</option>
            ${ab(ov.saveAbility)}
          </select>
        </label>
        <label>Damage Dice
          <input type="text" data-ov-key="damage"      value="${escAttr(ov.damage || '')}"      ${ph(r.damage)}>
        </label>
        <label>Damage Type
          <input type="text" data-ov-key="damageType"  value="${escAttr(ov.damageType || '')}"  ${ph(r.damageType)}>
        </label>
        <label>Bloodied Damage <span class="ov-hint">(e.g. swarm half-HP dice)</span>
          <input type="text" data-ov-key="bloodiedDamage" value="${escAttr(ov.bloodiedDamage || '')}" ${ph(a.bloodiedDamage || a.bloodied_damage)}>
        </label>
        <label>Bloodied Threshold <span class="ov-hint">(default .5)</span>
          <input type="text" data-ov-key="damageThreshold" value="${escAttr(ov.damageThreshold || '')}" ${ph(a.damageThreshold || a.damage_threshold || '0.5')}>
        </label>
        <label>Extra Damage <span class="ov-hint">(rider — e.g. "1d6")</span>
          <input type="text" data-ov-key="extra"       value="${escAttr(ov.extra || '')}"       ${ph(r.extra)}>
        </label>
        <label>Extra Type <span class="ov-hint">(e.g. lightning)</span>
          <input type="text" data-ov-key="extraType"   value="${escAttr(ov.extraType || '')}"   ${ph(r.extraType)}>
        </label>
        <label class="ov-textarea-field">Flavor / Description Text <span class="ov-hint">(pre-filled with generated text; edit directly or clear to regenerate)</span>
          <textarea data-ov-key="desc" rows="3" placeholder="${escAttr(r.desc || a.desc || '')}">${escHtml((ov.desc != null && ov.desc !== '') ? ov.desc : (r.desc || a.desc || ''))}</textarea>
        </label>
        <label class="ov-checkbox-field">
          <input type="checkbox" data-ov-key="disableDesc" ${ov.disableDesc ? 'checked' : ''}>
          Disable VTT flavor/description text <span class="ov-hint">(roll damage/save only; no prose card/text)</span>
        </label>
        <label class="ov-checkbox-field">
          <input type="checkbox" data-ov-key="hidden" ${ov.hidden ? 'checked' : ''}>
          Hide this ${editing.kind === 'trigger' ? 'trigger' : 'action'} <span class="ov-hint">(skinned creature can't use it — e.g., a non-biting Ankheg-skin)</span>
        </label>
      </div>
      <div class="node-mon-override-actions">
        <button class="clear" data-ov-action="clear" type="button">Clear All</button>
        <button data-ov-action="cancel" type="button">Cancel</button>
        <button data-ov-action="apply" type="button">Apply</button>
      </div>
    </div>`;
}

// Always-visible HP bar — sits between the monster's header (letter/
// flavor/name/peek-toggle) and its action buttons. Pulled out of the
// peek body in Stage 29 so HP is one click away during play.
//
// Input accepts:
//   • plain number      → set absolute HP (e.g. "12" → hp_current = 12)
//   • "+N" / "-N"       → apply delta from current  (e.g. "-6" → -6 from current)
//   • clicking ▴ / ▾    → ±1 tick (replicates the native number-input arrows
//                          which we lose by going `type="text"` for delta support)
// On any commit (Enter or blur) we stash the prior value into m._hpPrev
// so the inline ↶ undo button can revert. Undo TOGGLES — clicking it
// swaps current ↔ previous, so repeated clicks bounce between the two.
// v1.3.95 — Run Encounter HP key handling lives on the input itself via the
// inline onkeydown attribute below. wireMonsterRollClicks() intentionally
// clone-replaces HP inputs to de-duplicate listeners; cloneNode(true) preserves
// inline event attributes, so this path cannot be stripped by that rewire pass.
function handleEncounterFocusHpKeydown(e, inp) {
  if (!inEncounterFocusMode || !encounterFocusState) return true;
  const body = document.getElementById('encounter-focus-body');
  if (!body || !inp || !body.contains(inp)) return true;
  if (e.key !== 'Enter' && e.key !== 'Escape') return true;

  e.preventDefault();
  e.stopPropagation();
  if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();

  const node = getEncounterFocusNode();
  if (!node) return false;
  const monsters = (node.fields && node.fields.monsters) || [];
  const i = parseInt(inp.dataset.peekHp, 10);
  const m = monsters[i];
  if (!m) return false;

  const cur = (typeof m.hp_current === 'number')
    ? m.hp_current
    : (parseInt((m.snapshot || {}).hp, 10) || 0);

  if (e.key === 'Escape') {
    inp.value = cur;
    try { inp.blur(); } catch (_) {}
    return false;
  }

  const raw = String(inp.value == null ? '' : inp.value).trim();
  let next = cur;
  const delta = raw.match(/^([+\-−])\s*(\d+)$/);
  if (delta) {
    const amount = parseInt(delta[2], 10);
    next = cur + (delta[1] === '+' ? amount : -amount);
  } else {
    const absolute = parseInt(raw, 10);
    if (Number.isNaN(absolute)) {
      inp.value = cur;
      try { inp.blur(); } catch (_) {}
      return false;
    }
    next = absolute;
  }

  inp.dataset.justCommitted = '1';
  if (next !== cur) {
    m._hpPrev = cur;
    m.hp_current = next;
    // The focused HP input is intentionally skipped by refreshEncounterFocusHp().
    // Commit the resulting value here first so +N/-N does not remain visible.
    inp.value = String(next);
    refreshEncounterFocusHp(node, m, i);
    markDirty();
  } else {
    inp.value = cur;
  }
  setTimeout(() => { try { document.activeElement && document.activeElement.blur(); } catch (_) {} }, 0);
  return false;
}
window.handleEncounterFocusHpKeydown = handleEncounterFocusHpKeydown;

function renderMonsterHpBar(m, idx) {
  const sn = m.snapshot || {};
  const maxHp = parseInt(sn.hp) || 0;
  const curHp = (typeof m.hp_current === 'number') ? m.hp_current : maxHp;
  const hasPrev = (typeof m._hpPrev === 'number') && m._hpPrev !== curHp;
  const hasBloodiedActions = getWorkshopRenderableActions(sn).some(a => actionBloodiedDamage(a));
  const isBloodied = maxHp > 0 && curHp <= maxHp * 0.5;
  const bloodiedBadge = hasBloodiedActions
    ? `<span class="hpbar-bloodied ${isBloodied ? 'active' : ''}" title="This stat block has HP-threshold damage actions">${isBloodied ? '🩸 Bloodied' : 'Bloodied at ≤50%'}</span>`
    : '';
  return `
    <div class="node-mon-hpbar ${isBloodied && hasBloodiedActions ? 'is-bloodied' : ''}" data-hpbar="${idx}">
      <span class="hpbar-label">HP</span>
      <input type="text" inputmode="numeric"
             class="hpbar-input"
             data-peek-hp="${idx}"
             onkeydown="return handleEncounterFocusHpKeydown(event,this)"
             value="${curHp}"
             title="Type a number to set HP, or ±N (e.g. -6) and Enter to apply a delta">
      <span class="hpbar-ticks">
        <button class="hpbar-tick" data-hp-tick="${idx},1"  type="button" title="+1 HP">▴</button>
        <button class="hpbar-tick" data-hp-tick="${idx},-1" type="button" title="−1 HP">▾</button>
      </span>
      <span class="hpbar-max">/ ${maxHp}</span>
      ${(typeof bloodiedBadge !== "undefined" ? bloodiedBadge : "")}
      <button class="hpbar-undo ${hasPrev ? '' : 'hidden'}"
              data-hp-undo="${idx}" type="button"
              title="${hasPrev ? 'Undo last HP change (back to ' + m._hpPrev + ')' : 'No previous HP value to revert to'}"
              ${hasPrev ? '' : 'disabled'}>↶</button>
    </div>
  `;
}

// Body of the peek expansion: multiplier, ability grid, save row, horde row.
// (HP moved out of the peek to its own always-visible bar in Stage 29 —
// see renderMonsterHpBar. Multiplier stays here because it's a wave-count
// concept tied to the statblock, not a per-instance fight value.)
function renderMonsterPeekBody(m, idx) {
  const mult = (typeof m.mult === 'number' && m.mult >= 1) ? m.mult : 1;
  return `
    <div class="node-mon-hpmult">
      <span style="margin-left:auto;">
        × <span class="mult-stepper ${mult > 1 ? 'active' : ''}" data-peek-mult-wrap="${idx}">
          <button class="mult-btn" data-peek-mult-delta="${idx},-1" type="button">−</button>
          <span class="mult-num">${mult}</span>
          <button class="mult-btn" data-peek-mult-delta="${idx},1" type="button">+</button>
        </span>
      </span>
    </div>
    ${renderAbilityGrid(m, idx)}
    ${renderSaveRow(m, idx)}
    ${renderHordeRow(m, idx)}
  `;
}

// Compute mod from a score. Workshop stores ability as either number or
// [score, '+0']-style pair (per the v0.4.2 schema dump). Be tolerant.
function _scoreOf(p) { if (Array.isArray(p)) return parseInt(p[0]) || 10; if (typeof p === 'number') return p; return parseInt(p) || 10; }
function _modOf(score) { return Math.floor((score - 10) / 2); }
// Compose the display name used in roll dispatches. Mirrors what the
// action-roll dispatcher does (see dispatchMonsterRoll) so peek-body
// rolls and action rolls render identically in Beyond20:
//   "C Cracked-tooth — Goblin"  (letter + descriptor + monster name)
//   "C — Goblin"                (letter only, no descriptor on this instance)
//   "Goblin"                    (singleton or no flavor at all)

// ── ENCOUNTER BALANCE WIZARD (Stage 59 / DPR Flat Balance) ─────────────────────
let _ebwState = null;
const EBW_CR_OPTIONS = ['0','1/8','1/4','1/2','1','2','3','4','5','6','7','8','9','10','11','12','13','14','15','16','17','18','19','20','21','22','23','24'];
function _ebwAvgFormula(formula) {
  if (!formula) return 0;
  let total = 0;
  const text = String(formula);
  const re = /(\d+)d(\d+)(\s*[+\-]\s*\d+)?/gi;
  let m, found = false;
  while ((m = re.exec(text))) {
    found = true;
    const n = parseInt(m[1]) || 0;
    const d = parseInt(m[2]) || 0;
    const b = m[3] ? parseInt(String(m[3]).replace(/\s+/g,'')) || 0 : 0;
    total += n * (d + 1) / 2 + b;
  }
  if (!found && /^\d+$/.test(text.trim())) total += parseInt(text.trim()) || 0;
  return Math.round(total * 10) / 10;
}
function _ebwFirstDamageFormulaFromDesc(desc) {
  const m = String(desc || '').match(/\d+d\d+(?:\s*[+\-]\s*\d+)?/i);
  return m ? m[0].replace(/\s+/g,'') : '';
}
function _ebwDamageParts(formula) {
  // Accept both a bare formula ("1d8+3") and Monster Workshop / statblock
  // text such as "Hit: 7 (1d8+3) slashing damage." This keeps the
  // die-size dropdown preselected correctly when opening the wizard.
  const text = String(formula || '').trim();
  const m = text.match(/(\d+)d(\d+)\s*([+\-]\s*\d+)?/i);
  if (!m) return { n:0, die:6, flat:0, valid:false };
  const flat = m[3] ? parseInt(String(m[3]).replace(/\s+/g,'')) || 0 : 0;
  return { n:parseInt(m[1])||0, die:parseInt(m[2])||6, flat, valid:true };
}

function _ebwParseDamagePartsFromText(text) {
  // Parse official-style damage clauses, including flat bonuses and typed riders.
  // v1.3.32: distinguish true additive riders ("plus 1d10 lightning") from
  // alternate/threshold damage clauses ("or 3d12 if the swarm has half HP").
  // Returns ordered parts. Each part may include relation:
  //   primary   = first/main damage clause
  //   rider     = always-on additional damage, should count in DPR
  //   alternate = mutually exclusive damage option, should NOT count as rider
  //   bloodied  = threshold/reduced damage option, should NOT count as rider
  const raw = String(text || '').replace(/\s+/g, ' ').trim();
  const out = [];
  const seen = new Set();
  const classifyRelation = (matchIndex, prevEnd) => {
    const before = raw.slice(Math.max(0, prevEnd == null ? matchIndex - 120 : prevEnd), matchIndex).toLowerCase();
    const after = raw.slice(matchIndex, Math.min(raw.length, matchIndex + 220)).toLowerCase();
    const thresholdRe = /half hit points|half hp|half its hit points|half or fewer|bloodied|fewer hit points|reduced|half its maximum hit points|half maximum hp/i;
    // Threshold / bloodied alternates must win over a nearby "plus" token.
    // Corrupted earlier wizard text can look like: "plus 20 (3d12) ... If ... half hit points".
    // That is still a mutually-exclusive bloodied value, not additive rider damage.
    if (thresholdRe.test(after) || (/\bor\b[^.]{0,80}$/.test(before) && thresholdRe.test(after))) return 'bloodied';
    if (/\bor\b[^.]{0,45}$/.test(before) || /^.{0,80}\bif\b/.test(after)) return 'alternate';
    if (/\bplus\b|\badditional\b|\balso\b/.test(before)) return 'rider';
    return out.length ? 'rider' : 'primary';
  };
  const addPart = (formula, type, label, relation, matchIndex) => {
    const p = _ebwDamageParts(formula);
    if (!p.valid) return;
    const f = _ebwFormula(p.n, p.die, p.flat);
    const rel = relation || (out.length ? 'rider' : 'primary');
    const key = f + '|' + String(type || '').toLowerCase() + '|' + rel;
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ formula:f, n:p.n, die:p.die, flat:p.flat, type:String(type || '').toLowerCase(), label:label || '', relation:rel, avg:_ebwAvgFormula(f), matchIndex:matchIndex ?? -1 });
  };
  let m;
  let lastEnd = 0;
  const parenRe = /(?:\b\d+\s*)?\(\s*(\d+d\d+(?:\s*[+\-]\s*\d+)?)\s*\)\s*([a-z]+)\s+damage/gi;
  while ((m = parenRe.exec(raw))) {
    const rel = classifyRelation(m.index, lastEnd);
    addPart(m[1], m[2], '', rel, m.index);
    lastEnd = parenRe.lastIndex;
  }
  if (!out.length) {
    lastEnd = 0;
    const bareRe = /(\d+d\d+(?:\s*[+\-]\s*\d+)?)\s*([a-z]+)?\s+damage/gi;
    while ((m = bareRe.exec(raw))) {
      const rel = classifyRelation(m.index, lastEnd);
      addPart(m[1], m[2] || '', '', rel, m.index);
      lastEnd = bareRe.lastIndex;
    }
  }
  if (!out.length) {
    const p = _ebwDamageParts(raw);
    if (p.valid) addPart(_ebwFormula(p.n, p.die, p.flat), '', '', 'primary', 0);
  }
  if (out.length && out[0].relation !== 'primary') out[0].relation = 'primary';
  return out;
}
function _ebwRiderAverage(a) {
  const riders = Array.isArray(a && a.riders) ? a.riders : [];
  return _ebwRound1(riders.reduce((sum, r) => sum + _ebwAvgFormula(r && (r.formula || _ebwFormula(r.n,r.die,r.flat))), 0));
}
function _ebwRiderText(a) {
  const riders = Array.isArray(a && a.riders) ? a.riders : [];
  return riders.map(r => {
    const f = r.formula || _ebwFormula(r.n, r.die, r.flat);
    const avg = Math.round(_ebwAvgFormula(f));
    const type = r.type ? ' ' + String(r.type).toLowerCase() : '';
    return avg + ' (' + f + ')' + type + ' damage';
  }).filter(Boolean).join(' plus ');
}
function _ebwFormula(n, die, flat) {
  n = Math.max(0, parseInt(n)||0); die = Math.max(2, parseInt(die)||6); flat = parseInt(flat)||0;
  if (n <= 0) return flat ? String(flat) : '';
  return n + 'd' + die + (flat ? (flat > 0 ? '+' : '') + flat : '');
}
function _ebwActionHasDamageOrSave(a) {
  if (!a) return false;
  const name = String(a.name || '');
  const desc = String(a.desc || a.description || '');
  if (/multiattack/i.test(name)) return false;
  if (a.damage || a.damages || a.damageParts || a._ebwDamageParts || a.damage_parts) return true;
  if (_ebwParseDamagePartsFromText(desc).length) return true;
  return /\b(?:hit:|damage|recharge|breath|saving throw|save)\b/i.test(desc) && !/^\s*$/.test(desc);
}
function _ebwExtractActions(sn) {
  const rows = [];
  const buckets = [
    { key:'actions', label:'action', list:Array.isArray(sn.actions) ? sn.actions : [] },
    { key:'special_abilities', label:'special', list:Array.isArray(sn.special_abilities) ? sn.special_abilities : (Array.isArray(sn.special) ? sn.special : []) },
    { key:'legendary_actions', label:'legendary', list:Array.isArray(sn.legendary_actions) ? sn.legendary_actions : [] },
    { key:'lair_actions', label:'lair', list:Array.isArray(sn.lair_actions) ? sn.lair_actions : [] }
  ];
  buckets.forEach(bucket => {
    bucket.list.forEach((a, i) => {
      if (!_ebwActionHasDamageOrSave(a)) return;
      const rawDamage = a.damage || a.damages || a.damageParts || '';
      const descParts = _ebwParseDamagePartsFromText(a.desc || a.description || '');
      const storedParts = Array.isArray(a._ebwDamageParts) ? a._ebwDamageParts : (Array.isArray(a.damage_parts) ? a.damage_parts : []);
      const explicitRiders = Array.isArray(a._ebwRiders) ? a._ebwRiders : (Array.isArray(a.riders) ? a.riders : []);
      const rawParts = _ebwParseDamagePartsFromText(rawDamage);
      const parts = storedParts.length ? storedParts : (descParts.length ? descParts : rawParts);
      const main = parts[0] || rawParts[0] || _ebwParseDamagePartsFromText(_ebwFirstDamageFormulaFromDesc(a.desc || a.description))[0] || null;
      const damage = main ? (main.formula || _ebwFormula(main.n, main.die, main.flat)) : '';
      const p = _ebwDamageParts(damage);
      const thresholdPartForRiderFilter = parts.slice(1).find(p => /bloodied|alternate|threshold/i.test(String(p.relation || '')));
      const bloodiedFormula = a.bloodiedDamage || a.bloodied_damage || a.reducedDamage || a.reduced_damage || a.damage_bloodied || a.halfHpDamage || (thresholdPartForRiderFilter && (thresholdPartForRiderFilter.formula || _ebwFormula(thresholdPartForRiderFilter.n, thresholdPartForRiderFilter.die, thresholdPartForRiderFilter.flat))) || '';
      const isBloodiedLikeRider = (r) => {
        const rel = String(r && r.relation || '').toLowerCase();
        const fRaw = r && (r.formula || _ebwFormula(r.n, r.die, r.flat));
        const f = _ebwFormula(_ebwDamageParts(fRaw).n, _ebwDamageParts(fRaw).die, _ebwDamageParts(fRaw).flat);
        const bf = bloodiedFormula ? _ebwFormula(_ebwDamageParts(bloodiedFormula).n, _ebwDamageParts(bloodiedFormula).die, _ebwDamageParts(bloodiedFormula).flat) : '';
        if (rel === 'bloodied' || rel === 'alternate' || rel === 'threshold') return true;
        if (bf && f && f === bf) return true;
        return false;
      };
      const riderSource = (explicitRiders.length ? explicitRiders : parts.slice(1)).filter(r => {
        if (isBloodiedLikeRider(r)) return false;
        const rel = String(r.relation || '').toLowerCase();
        // Do not treat mutually-exclusive or bloodied/threshold damage clauses as riders.
        return !rel || rel === 'rider' || rel === 'plus' || rel === 'additional';
      });
      const riders = riderSource.map(r => {
        const rp = _ebwDamageParts(r.formula || _ebwFormula(r.n, r.die, r.flat));
        return { formula:_ebwFormula(rp.n, rp.die, rp.flat), n:rp.n, die:rp.die, flat:rp.flat, type:(r.type || r.damageType || '').toLowerCase(), avg:_ebwAvgFormula(_ebwFormula(rp.n, rp.die, rp.flat)) };
      }).filter(r => r.formula);
      rows.push({
        i,
        _originList:bucket.key,
        _originIndex:i,
        _originLabel:bucket.label,
        name:a.name || ('Action '+(i+1)),
        damage,
        n:p.n,
        die:p.die,
        flat:p.flat,
        riders,
        avg:_ebwAvgFormula(damage) + riders.reduce((sum,r)=>sum+_ebwAvgFormula(r.formula),0),
        desc:a.desc || a.description || '',
        range:a.range || a.reach || _ebwRangeFromDesc(a.desc || a.description) || '',
        toHit:a.toHit || a.to_hit || '',
        saveAbility:a.saveAbility || a.save_ability || _ebwSaveFromDesc(a.desc || a.description).ability || '',
        saveDc:a.saveDc || a.save_dc || _ebwSaveFromDesc(a.desc || a.description).dc || '',
        damageType:a.dmgType || a.damage_type || (main && main.type) || _ebwDamageTypeFromDesc(a.desc || a.description) || '',
        source:a._ebwSource || (bucket.key === 'actions' ? '' : bucket.label),
        altRanged: !!(a._ebwAltRanged || a.altRanged || a.single_alt_ranged),
        altWeight: Math.max(0.05, Math.min(1, parseFloat(a._ebwAltWeight || a.altWeight || 0.5) || 0.5)),
        usageWeight: Math.max(0, Math.min(3, parseFloat(a._ebwUsageWeight || a.usageWeight || 1) || 1)),
        burstWeight: Math.max(0, Math.min(6, parseFloat(a._ebwBurstWeight || a.burstWeight || Math.max(1, parseFloat(a._ebwUsageWeight || a.usageWeight || 1) || 1)) || 1))
      });
    });
  });
  return rows;
}
function _ebwRangeFromDesc(desc) {
  const m = String(desc || '').match(/(?:range|reach)\s+([^,.]+(?:ft\.?|feet))/i);
  return m ? m[1].trim() : '';
}
function _ebwSaveFromDesc(desc) {
  const m = String(desc || '').match(/DC\s*(\d+)\s*(STR|DEX|CON|INT|WIS|CHA)/i);
  return m ? { dc:m[1], ability:m[2].toUpperCase() } : { dc:'', ability:'' };
}
function _ebwDamageTypeFromDesc(desc) {
  const m = String(desc || '').match(/\d+d\d+(?:\s*[+\-]\s*\d+)?\s+([a-z]+)\s+damage/i);
  return m ? m[1].toLowerCase() : '';
}
function _ebwNewAction(seed) {
  const p = _ebwDamageParts(seed && seed.damage || '1d6');
  return Object.assign({
    i:'new-' + Date.now() + '-' + Math.random().toString(36).slice(2,7),
    name:'New Action', damage:'1d6', n:p.n || 1, die:p.die || 6, flat:p.flat || 0,
    desc:'', range:'', toHit:'', saveAbility:'', saveDc:'', damageType:'', source:'custom', riders:[], _originList:'actions', _originIndex:null, _originLabel:'action',
    altRanged:false, altWeight:0.5, usageWeight:1, burstWeight:1
  }, seed || {});
}

function _ebwDefaultSaveDc(cr) {
  const key = String(cr || (_ebwState && _ebwState.targetCr) || (_ebwState && _ebwState.scaledPreview && _ebwState.scaledPreview.cr) || '0');
  const t = (typeof CANVAS_CR_TABLE !== 'undefined') ? CANVAS_CR_TABLE[key] : null;
  return t && t.dc ? t.dc : 13;
}
function _ebwDefaultToHit(cr) {
  const key = String(cr || (_ebwState && _ebwState.targetCr) || (_ebwState && _ebwState.scaledPreview && _ebwState.scaledPreview.cr) || '0');
  const t = (typeof CANVAS_CR_TABLE !== 'undefined') ? CANVAS_CR_TABLE[key] : null;
  return t && t.atk ? t.atk : '+3';
}
function _ebwAbilityFull(ab) {
  const k = String(ab || '').trim().toUpperCase();
  return ({STR:'Strength', DEX:'Dexterity', CON:'Constitution', INT:'Intelligence', WIS:'Wisdom', CHA:'Charisma'})[k] || String(ab || '').trim();
}
function _ebwParseFieldsFromDescIntoAction(a) {
  if (!a) return a;
  const desc = String(a.desc || '');
  const parts = _ebwParseDamagePartsFromText(desc);
  const dmg = parts[0] ? parts[0].formula : _ebwFirstDamageFormulaFromDesc(desc);
  if (dmg && (!a.n || !a.die || !a.damage)) {
    const p = _ebwDamageParts(dmg);
    if (p.valid) { a.n = p.n; a.die = p.die; a.flat = p.flat; a.damage = dmg; }
  }
  if (parts.length > 1 && (!Array.isArray(a.riders) || !a.riders.length)) {
    a.riders = parts.slice(1).filter(p => {
      const rel = String(p.relation || '').toLowerCase();
      return !rel || rel === 'rider' || rel === 'plus' || rel === 'additional';
    });
    const thresholdPart = parts.slice(1).find(p => /bloodied|alternate/i.test(String(p.relation || '')));
    if (thresholdPart && !a.bloodiedDamage) {
      a.bloodiedDamage = thresholdPart.formula || _ebwFormula(thresholdPart.n, thresholdPart.die, thresholdPart.flat);
      a.bloodiedDamageType = thresholdPart.type || a.damageType || a.dmgType || '';
      a.damageThreshold = a.damageThreshold || 0.5;
    }
  }
  const save = _ebwSaveFromDesc(desc);
  if (save.ability && !a.saveAbility) a.saveAbility = save.ability;
  if (save.dc && !a.saveDc) a.saveDc = save.dc;
  const dt = _ebwDamageTypeFromDesc(desc);
  if (dt && !a.damageType) a.damageType = dt;
  const rng = _ebwRangeFromDesc(desc);
  if (rng && !a.range) a.range = rng;
  const hit = desc.match(/([+\-]\d+)\s+to hit/i);
  if (hit && !a.toHit) a.toHit = hit[1];
  return a;
}
function _ebwStripMechanicalLead(desc) {
  // Strip wizard-generated mechanical clauses from the front of the text.
  // This must be aggressive and idempotent because older builds appended
  // repeated "Attack" / "Hit" / "DC" clauses. Whatever remains is treated
  // as flavor/rider text and preserved after the rebuilt mechanics.
  let text = String(desc || '').replace(/\s+/g, ' ').trim();
  let changed = true;
  const cleanLead = () => {
    text = text
      .replace(/^\s*[,;:–—-]+\s*/g, '')
      .replace(/^\s*(?:one target|one creature|a target|the target)\s*\.\s*/i, '')
      .replace(/^\s*,\s*(?:one target|one creature|a target|the target)\s*\.\s*/i, '')
      .trim();
  };
  while (changed && text) {
    const before = text;
    cleanLead();
    // Attack header sentence: "Melee Weapon Attack: +4 to hit, reach 5 ft., one target."
    text = text.replace(/^\s*(?:(?:Melee|Ranged|Melee or Ranged)\s+)?(?:(?:Weapon|Spell)\s+)?Attack:\s*[^.]*\.\s*/i, '').trim();
    text = text.replace(/^\s*(?:Melee|Ranged|Melee or Ranged)\s+(?:Weapon|Spell)\s+Attack:\s*[^.]*\.\s*/i, '').trim();
    // Hit / fail damage sentence, including older malformed tails like ", one target."
    text = text.replace(/^\s*Hit\/?Fail:\s*.*?\bdamage\s*(?:[,;]\s*(?:one target|one creature|a target|the target))?\s*\.\s*/i, '').trim();
    text = text.replace(/^\s*Hit:\s*.*?\bdamage\s*(?:[,;]\s*(?:one target|one creature|a target|the target))?\s*\.\s*/i, '').trim();
    // Saving throw sentence in either compact or full generated form.
    text = text.replace(/^\s*DC\s*\d+\s*(?:STR|DEX|CON|INT|WIS|CHA|Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma)[^.]*?saving throw\s*\.\s*/i, '').trim();
    text = text.replace(/^\s*If the target is a creature,\s*it must succeed on a DC\s*\d+\s*(?:STR|DEX|CON|INT|WIS|CHA|Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma)[^.]*?saving throw\s*\.\s*/i, '').trim();
    cleanLead();
    changed = text !== before;
  }
  text = text.replace(/\s*Borrowed from [^.]+\.\s*/gi, ' ').replace(/\s+/g,' ').trim();
  return text.trim();
}
function _ebwRevisedActionDesc(a) {
  if (!a) return '';
  _ebwParseFieldsFromDescIntoAction(a);
  if (a.saveAbility && !a.saveDc) a.saveDc = _ebwDefaultSaveDc();
  const f = _ebwFormula(a.n, a.die, a.flat);
  const avg = Math.round(_ebwAvgFormula(f));
  const type = a.damageType ? ' ' + String(a.damageType).toLowerCase() : '';
  const bits = [];
  const range = String(a.range || '').trim();
  const toHit = String(a.toHit || '').trim();
  if (toHit) {
    let kind = (a.source && String(a.source).startsWith('spell:')) ? 'Spell Attack' : 'Weapon Attack';
    if (/\//.test(range) || /range/i.test(range)) kind = (a.source && String(a.source).startsWith('spell:')) ? 'Ranged Spell Attack' : 'Ranged Weapon Attack';
    else if (/ft|reach/i.test(range)) kind = (a.source && String(a.source).startsWith('spell:')) ? 'Melee Spell Attack' : 'Melee Weapon Attack';
    const reachText = range ? ((/\//.test(range) || /^\d/.test(range) && !/reach/i.test(range)) ? 'range ' + range : 'reach ' + range) : 'reach 5 ft.';
    bits.push(kind + ': ' + toHit + ' to hit, ' + reachText + ', one target.');
  }
  if (f && f !== '0') {
    const riderText = _ebwRiderText(a);
    const totalAvg = Math.round(_ebwAvgFormula(f) + _ebwRiderAverage(a));
    bits.push('Hit: ' + totalAvg + ' (' + f + ')' + type + ' damage' + (riderText ? ' plus ' + riderText : '') + '.');
  }
  if (a.saveAbility && a.saveDc) bits.push('If the target is a creature, it must succeed on a DC ' + a.saveDc + ' ' + _ebwAbilityFull(a.saveAbility) + ' saving throw.');
  const rider = _ebwStripMechanicalLead(a.desc || '');
  return bits.concat(rider ? [rider] : []).join(' ').replace(/\s+/g, ' ').trim();
}
function _ebwParseAndReviseAllActionText() {
  if (!_ebwState) return;
  (_ebwState.actions || []).forEach(a => { a.desc = _ebwRevisedActionDesc(a); });
  renderEncounterBalanceWizard();
}

function _ebwSpellToAction(spell) {
  const damage = spell.damage || (spell.extra_type === 'damage' ? spell.extra : '') || '';
  const p = _ebwDamageParts(damage || '1d6');
  const attackText = spell.attack_type ? (String(spell.attack_type).toUpperCase() + ' spell attack. ') : '';
  const dc = spell.save_ability ? _ebwDefaultSaveDc() : '';
  const saveText = spell.save_ability ? ('DC ' + dc + ' ' + spell.save_ability + ' save. ') : '';
  const dmgText = damage ? ('Hit/Fail: ' + damage + (spell.damage_type ? ' ' + spell.damage_type : '') + ' damage. ') : '';
  return _ebwNewAction({
    name: spell.name || 'Spell',
    damage: damage || '0', n:p.n, die:p.die, flat:p.flat,
    desc: [attackText, saveText, dmgText, spell.description || ''].filter(Boolean).join('').trim(),
    range: spell.range || '',
    saveAbility: spell.save_ability || '',
    saveDc: dc,
    damageType: spell.damage_type || '',
    source:'spell:' + (spell.id || spell.name || '')
  });
}
function _ebwMonsterActionToAction(mon, act) {
  const damage = act.damage || _ebwFirstDamageFormulaFromDesc(act.desc) || '0';
  const p = _ebwDamageParts(damage || '1d6');
  const parsedSave = _ebwSaveFromDesc(act.desc);
  const saveAbility = act.saveAbility || act.save_ability || parsedSave.ability || '';
  const saveDc = act.saveDc || act.save_dc || parsedSave.dc || (saveAbility ? _ebwDefaultSaveDc() : '');
  return _ebwNewAction({
    name: act.name || 'Borrowed Action', damage, n:p.n, die:p.die, flat:p.flat,
    desc: (act.desc || ''),
    range: act.range || act.reach || _ebwRangeFromDesc(act.desc) || '',
    toHit: act.toHit || act.to_hit || '',
    saveAbility: saveAbility,
    saveDc: saveDc,
    damageType: act.dmgType || act.damage_type || _ebwDamageTypeFromDesc(act.desc) || '',
    source:'monster:' + (mon && (mon.id || mon.name) || '')
  });
}
function _ebwFindMultiattack(sn) {
  const lists = [sn.actions, sn.special_abilities, sn.special, sn.legendary_actions].filter(Array.isArray);
  for (const list of lists) {
    for (const a of list) {
      if (a && /multiattack/i.test(a.name || '')) return (a.name || 'Multiattack') + '. ' + (a.desc || '');
    }
  }
  return 'No explicit Multiattack action found in this snapshot.';
}
function _ebwTargetDpr(cr) {
  const t = CANVAS_CR_TABLE[String(cr)];
  return t ? Math.round(((t.dprLo || 0) + (t.dprHi || 0)) / 2) : 0;
}
function _ebwRound1(n) { return Math.round((parseFloat(n) || 0) * 10) / 10; }
function _ebwDiceAverage(a) {
  if (!a) return 0;
  return _ebwRound1((parseInt(a.n) || 0) * (((parseInt(a.die) || 0) + 1) / 2));
}
function _ebwFlatAverage(a) { return _ebwRound1(parseInt(a && a.flat) || 0); }
function _ebwActionRawDpr(a) {
  return _ebwRound1(_ebwDiceAverage(a) + _ebwFlatAverage(a) + _ebwRiderAverage(a));
}
function _ebwUsageWeight(a) {
  if (!a) return 1;
  if (a.altRanged) return 0;
  const u = a.usageWeight == null || a.usageWeight === '' ? 1 : parseFloat(a.usageWeight);
  return Math.max(0, Math.min(3, Number.isFinite(u) ? u : 1));
}
function _ebwBurstWeight(a) {
  if (!a || a.altRanged) return 0;
  const b = a.burstWeight == null || a.burstWeight === '' ? Math.max(1, _ebwUsageWeight(a)) : parseFloat(a.burstWeight);
  return Math.max(0, Math.min(6, Number.isFinite(b) ? b : 1));
}
function _ebwActionSustainedDpr(a) {
  return _ebwRound1(_ebwActionRawDpr(a) * _ebwUsageWeight(a));
}
function _ebwActionBurstDpr(a) {
  return _ebwRound1(_ebwActionRawDpr(a) * _ebwBurstWeight(a));
}
function _ebwActionEffectiveDpr(a) {
  const raw = _ebwActionRawDpr(a);
  if (!a || !a.altRanged) return _ebwActionSustainedDpr(a);
  const w = Math.max(0.05, Math.min(1, parseFloat(a.altWeight) || 0.5));
  return _ebwRound1(raw * w);
}
function _ebwCurrentTotal() {
  if (!_ebwState) return 0;
  return _ebwRound1(_ebwState.actions.reduce((sum, a) => sum + _ebwActionSustainedDpr(a), 0));
}
function _ebwBurstTotal() {
  if (!_ebwState) return 0;
  return _ebwRound1(_ebwState.actions.reduce((sum, a) => sum + _ebwActionBurstDpr(a), 0));
}
function _ebwExcludedAltRangedTotal() {
  if (!_ebwState) return 0;
  return _ebwRound1(_ebwState.actions.reduce((sum, a) => sum + (a && a.altRanged ? _ebwActionEffectiveDpr(a) : 0), 0));
}
function _ebwAnalyzeAction(a) {
  const dice = _ebwDiceAverage(a), flat = _ebwFlatAverage(a), raw = _ebwActionRawDpr(a);
  const flatShare = raw ? Math.abs(flat) / raw : 0;
  const max = (parseInt(a && a.n) || 0) * (parseInt(a && a.die) || 0) + flat;
  const spikeRatio = raw ? max / raw : 1;
  const warnings = [];
  if (raw >= 8 && flatShare < 0.18) warnings.push({kind:'warn', text:'LOW FLAT BONUS: official-feeling monsters often use some static damage to stabilize DPR.'});
  if (spikeRatio >= 1.75 && raw >= 10) warnings.push({kind:'danger', text:'SPIKY DAMAGE: max damage is much higher than average; consider shifting some dice into flat damage.'});
  if (_ebwUsageWeight(a) > 1.01) warnings.push({kind:'good', text:'Multiattack/extra use weighting is contributing to sustained DPR.'});
  if ((parseInt(a && a.flat)||0) !== 0) warnings.push({kind:'good', text:'Flat damage is included in sustained DPR recommendations.'});
  return { dice, flat, raw, max, flatShare, spikeRatio, sustained:_ebwActionSustainedDpr(a), burst:_ebwActionBurstDpr(a), warnings };
}
function _ebwRecommendedFormulaForAction(a, targetShare) {
  const raw = _ebwActionRawDpr(a);
  const desired = Math.max(0, parseFloat(targetShare) || raw);
  if (!raw || desired <= 0) return _ebwFormula(a && a.n, a && a.die, a && a.flat);
  const ratio = desired / raw;
  const n = Math.max(0, Math.round((parseInt(a.n)||0) * ratio));
  const flat = Math.round((parseInt(a.flat)||0) * ratio);
  return _ebwFormula(n, parseInt(a.die)||6, flat);
}
function _ebwGlobalRecommendations(target, sustained, burst) {
  const out = [];
  if (target && sustained > target * 1.15) out.push({kind:'danger', text:'OVERSHOOTS SUSTAINED DPR: reduce every-round damage, lower usage weights, or mark true alternatives/recharge options appropriately.'});
  else if (target && sustained < target * 0.85) out.push({kind:'warn', text:'UNDER BUDGET: sustained average DPR is below the target CR midpoint; use Auto-balance suggestions before adding random dice.'});
  else out.push({kind:'good', text:'SUSTAINED DPR is near the target CR midpoint.'});
  if (target && burst > target * 1.8) out.push({kind:'danger', text:'BURST DPR is much higher than sustained DPR. Fine for recharge/once-per-combat, but avoid treating this as the normal round.'});
  return out;
}
function _ebwHpMidpointForCr(cr) {
  const t = CANVAS_CR_TABLE[String(cr)];
  return t ? Math.round((t.hpLo + t.hpHi) / 2) : null;
}
function _ebwHpHighForCr(cr) {
  const t = CANVAS_CR_TABLE[String(cr)];
  return t ? t.hpHi : null;
}
function _ebwMaxHpFromFormula(formula) {
  const text = String(formula || '').replace(/\s+/g, '');
  const m = text.match(/(\d+)d(\d+)([+\-]\d+)?/i);
  if (!m) return null;
  const n = parseInt(m[1]);
  const die = parseInt(m[2]);
  const flat = m[3] ? parseInt(m[3]) : 0;
  const hp = n * die + flat;
  return Number.isFinite(hp) && hp > 0 ? hp : null;
}
function _ebwHpForMode(sn, targetCr) {
  const mode = (_ebwState && _ebwState.hpMode) || 'native';
  const nativeHp = parseInt((_ebwState && _ebwState.sourceHp) || (sn && sn.hp));
  const formula = (_ebwState && _ebwState.sourceHpFormula) || (sn && sn.hp_formula) || '';
  const maxPublished = _ebwMaxHpFromFormula(formula);
  if (mode === 'table-mid') return _ebwHpMidpointForCr(targetCr);
  if (mode === 'table-high') return _ebwHpHighForCr(targetCr);
  if (mode === 'published-max') return maxPublished || nativeHp || _ebwHpMidpointForCr(targetCr);
  return nativeHp || _ebwHpMidpointForCr(targetCr);
}
function _ebwHpModeLabel() {
  const mode = (_ebwState && _ebwState.hpMode) || 'native';
  if (mode === 'table-mid') return 'DMG table midpoint';
  if (mode === 'table-high') return 'DMG table high';
  if (mode === 'published-max') return 'Published hit-dice max';
  return 'Published/current HP';
}
function _ebwHpLooksUnscaledForTarget(sn, targetCr) {
  const t = CANVAS_CR_TABLE[String(targetCr)];
  if (!sn || !t) return false;
  const hp = parseInt(sn.hp);
  if (!Number.isFinite(hp)) return true;
  return hp < t.hpLo || hp > t.hpHi;
}
function _ebwSyncDefenseToTarget(sn) {
  const targetCr = _ebwState && String(_ebwState.targetCr || '');
  const t = CANVAS_CR_TABLE[targetCr];
  if (!sn || !t) return sn;
  const oldCr = String(sn.cr || _ebwState.baseCr || targetCr);
  const oldT = CANVAS_CR_TABLE[oldCr] || t;
  const hpByMode = _ebwHpForMode(sn, targetCr);
  if (hpByMode != null) sn.hp = hpByMode;
  if (sn.ac == null || sn.ac === '') sn.ac = t.ac;
  else {
    const acDelta = (parseInt(sn.ac) || oldT.ac) - oldT.ac;
    sn.ac = t.ac + Math.max(-2, Math.min(2, acDelta));
  }
  sn.cr = targetCr;
  return sn;
}

function _ebwNormalizeVariantName(name) {
  // Prevent the CR wizard from appending "Variant" on every open/save cycle.
  // Keep a single intentional suffix, but collapse recursive tails such as
  // "Goblin Variant Variant Variant" back to "Goblin Variant".
  const raw = String(name || 'Monster').replace(/\s+/g, ' ').trim() || 'Monster';
  return raw.replace(/(?:\s+Variant){2,}$/i, ' Variant');
}
function _ebwDefaultVariantName(name) {
  const clean = _ebwNormalizeVariantName(name);
  return /\sVariant$/i.test(clean) ? clean : (clean + ' Variant');
}
function refreshEncounterDifficultyDisplay(node) {
  if (!node || node.type !== 'encounter' || !node.el) return;
  if (inEncounterFocusMode && encounterFocusState && node.id === encounterFocusState.nodeId) return;
  const oldBar = node.el.querySelector('.encounter-difficulty');
  if (!oldBar) return;
  const wrap = document.createElement('div');
  wrap.innerHTML = renderEncounterDifficultyBar(node).trim();
  const nextBar = wrap.firstElementChild;
  if (nextBar) oldBar.replaceWith(nextBar);
  node.el.querySelectorAll('button[data-encounter-party]').forEach(btn => {
    btn.addEventListener('mousedown', e => e.stopPropagation());
    btn.addEventListener('click', e => {
      e.stopPropagation();
      const id = btn.dataset.encounterParty;
      if (typeof openPartyModal === 'function') openPartyModal(id);
    });
  });
}

function openEncounterBalanceWizard(node, idx) {
  if (!node || !node.fields || !Array.isArray(node.fields.monsters) || !node.fields.monsters[idx]) return;
  const m = node.fields.monsters[idx];
  const sn = JSON.parse(JSON.stringify(m.snapshot || {}));
  _ebwState = {
    nodeId: node.id,
    idx,
    targetCr: String(sn.cr || '1'),
    baseCr: String(m._scaledFromCr || sn.cr || '1'),
    name: m.nameOverride ? _ebwNormalizeVariantName(m.nameOverride) : _ebwDefaultVariantName(sn.name || 'Monster'),
    sourceName: _ebwNormalizeVariantName(sn.name || 'Monster'),
    sourceHp: parseInt(sn.hp) || '',
    sourceHpFormula: sn.hp_formula || sn.hit_dice || sn.hitDice || '',
    hpMode: 'native',
    actions: _ebwExtractActions(sn),
    multiattack: _ebwFindMultiattack(sn),
    scaledPreview: sn,
    spellQuery:'', spellResults:[], spellSearching:false,
    monsterQuery:'', monsterResults:[], monsterSearching:false
  };
  const modal = document.getElementById('enc-balance-modal');
  if (modal) { modal.classList.add('open'); modal.setAttribute('aria-hidden','false'); }
  renderEncounterBalanceWizard();
}
function closeEncounterBalanceWizard() {
  const modal = document.getElementById('enc-balance-modal');
  if (modal) { modal.classList.remove('open'); modal.setAttribute('aria-hidden','true'); }
  _ebwState = null;
}
function _ebwApplyTargetScale() {
  if (!_ebwState) return;
  const node = state.nodes.get(_ebwState.nodeId);
  const inst = node && node.fields && node.fields.monsters && node.fields.monsters[_ebwState.idx];
  const source = inst && inst.snapshot ? inst.snapshot : _ebwState.scaledPreview;
  const scaled = scaleMonsterSnapshot(source, _ebwState.targetCr, String(source.cr || _ebwState.baseCr));
  _ebwState.scaledPreview = scaled;
  _ebwState.actions = _ebwExtractActions(scaled);
}

function _ebwRenderRiderControls(a, pos) {
  const riders = Array.isArray(a.riders) ? a.riders : [];
  const rows = riders.map((r, ri) => {
    const p = _ebwDamageParts(r.formula || _ebwFormula(r.n, r.die, r.flat));
    const n = p.valid ? p.n : (parseInt(r.n)||1);
    const die = p.valid ? p.die : (parseInt(r.die)||6);
    const flat = p.valid ? p.flat : (parseInt(r.flat)||0);
    const type = String(r.type || r.damageType || '').toLowerCase();
    const avg = _ebwRound1(_ebwAvgFormula(_ebwFormula(n, die, flat)));
    return `
      <div class="ebw-rider-grid" data-ebw-rider="${ri}">
        <div class="ebw-field"><label>Rider Dice</label><input class="ebw-input ebw-mini" data-ebw-rider-key="n" type="number" min="0" value="${n}"></div>
        <div class="ebw-field"><label>Die</label><select class="ebw-select ebw-mini" data-ebw-rider-key="die">${[4,6,8,10,12].map(d=>`<option value="${d}" ${d===die?'selected':''}>d${d}</option>`).join('')}</select></div>
        <div class="ebw-field"><label>Flat</label><input class="ebw-input ebw-mini" data-ebw-rider-key="flat" type="number" value="${flat}"></div>
        <div class="ebw-field"><label>Type</label><input class="ebw-input ebw-mini" data-ebw-rider-key="type" value="${escAttr(type)}" placeholder="lightning"></div>
        <button class="ebw-btn ebw-mini danger" data-ebw-rider-remove="${ri}" type="button" title="Remove this rider damage">×</button>
        <div class="ebw-rider-empty" style="grid-column:1 / -1;">${escHtml(_ebwFormula(n,die,flat))}${type?' '+escHtml(type):''} damage · avg ${avg}</div>
      </div>`;
  }).join('');
  return `
    <div class="ebw-rider-box">
      <div class="ebw-rider-head"><div class="ebw-rider-title">Additional / Rider Damage</div><button class="ebw-btn ebw-mini" data-ebw-rider-add type="button">+ Rider</button></div>
      ${rows || '<div class="ebw-rider-empty">No rider damage. Use this for always-on extra damage such as dragon elemental damage, poison, radiant riders, or smite-like add-ons.</div>'}
    </div>`;
}

function _ebwRenderActionRow(a, pos) {
  const info = _ebwAnalyzeAction(a);
  const warningHtml = info.warnings.slice(0,3).map(w => `<div class="ebw-warning ${w.kind==='danger'?'danger':(w.kind==='good'?'good':'')}">${escHtml(w.text)}</div>`).join('');
  return `
      <div class="ebw-action-row" data-ebw-action="${pos}">
        <div class="ebw-action-head"><span class="ebw-action-name">${escHtml(a.name)}${a.source ? ` <span style="font-family:'JetBrains Mono',monospace;font-size:0.55rem;color:var(--steel-pale);">${escHtml(a.source.split(':')[0])}</span>` : ''}</span><label class="ebw-alt-toggle" title="Use when this is a ranged action the monster takes instead of its normal melee/offense routine. It keeps the real dice but excludes this option from the main DPR budget."><input type="checkbox" data-ebw-alt-ranged ${a.altRanged ? 'checked' : ''}> Alt ranged solo</label><span class="ebw-action-dpr">${a.altRanged ? ('excluded / ' + _ebwActionEffectiveDpr(a) + ' tactical / ' + info.raw + ' on-hit') : (info.sustained + ' sustained / ' + info.burst + ' burst')}</span></div>
        <div class="ebw-action-math"><span>Dice avg ${info.dice}</span><span>Flat ${info.flat}</span><span>On-hit avg ${info.raw}</span><span>Max ${info.max}</span></div>
        <div class="ebw-warning-list">${warningHtml || '<div class="ebw-warning ebw-warning-placeholder">&nbsp;</div>'}</div>
        <div class="ebw-action-controls">
          <input class="ebw-input ebw-mini" data-ebw-key="name" value="${escAttr(a.name)}" title="Action name">
          <button class="ebw-btn ebw-mini" data-ebw-dice="-1" type="button">− die</button>
          <input class="ebw-input ebw-mini" data-ebw-key="n" type="number" min="0" value="${a.n}">
          <select class="ebw-select ebw-mini" data-ebw-key="die">${[4,6,8,10,12].map(d=>`<option value="${d}" ${d===a.die?'selected':''}>d${d}</option>`).join('')}</select>
          <button class="ebw-btn ebw-mini" data-ebw-dice="1" type="button">+ die</button>
          <span class="ebw-label">Flat</span><input class="ebw-input ebw-mini" data-ebw-key="flat" type="number" value="${a.flat}">
          <span class="ebw-label">Formula</span><input class="ebw-input ebw-mini" data-ebw-key="formula" value="${escAttr(_ebwFormula(a.n,a.die,a.flat))}">
          <span class="ebw-label">Sustained uses</span><input class="ebw-input ebw-mini" data-ebw-key="usageWeight" type="number" min="0" max="3" step="0.25" value="${escAttr(a.usageWeight == null ? 1 : a.usageWeight)}" title="Average uses per round over the 3-round DMG window. Use fractions for recharge/once-per-fight.">
          <span class="ebw-label">Burst uses</span><input class="ebw-input ebw-mini" data-ebw-key="burstWeight" type="number" min="0" max="6" step="0.25" value="${escAttr(a.burstWeight == null ? Math.max(1,_ebwUsageWeight(a)) : a.burstWeight)}" title="Biggest plausible round. Informational only.">
          <span class="ebw-label">Alt ranged factor</span><select class="ebw-select ebw-mini" data-ebw-alt-weight title="Reference factor for the solo ranged option; this does not spend the main DPR budget." ${a.altRanged ? '' : 'disabled'}>${[[0.25,'25%'],[0.33,'33%'],[0.5,'50%'],[0.67,'67%'],[0.75,'75%']].map(([v,l])=>`<option value="${v}" ${Math.abs((parseFloat(a.altWeight)||0.5)-v)<0.01?'selected':''}>${l} output</option>`).join('')}</select>
        </div>
        ${_ebwRenderRiderControls(a, pos)}
        <div class="ebw-action-meta-controls">
          <div class="ebw-field"><label>Range / Reach</label><input class="ebw-input ebw-mini" data-ebw-key="range" value="${escAttr(a.range || '')}" placeholder="80/320 ft."></div>
          <div class="ebw-field"><label>To Hit</label><input class="ebw-input ebw-mini" data-ebw-key="toHit" value="${escAttr(a.toHit || '')}" placeholder="+7"></div>
          <div class="ebw-field"><label>Save</label><select class="ebw-select ebw-mini" data-ebw-key="saveAbility"><option value=""></option>${['STR','DEX','CON','INT','WIS','CHA'].map(ab=>`<option value="${ab}" ${String(a.saveAbility||'').toUpperCase()===ab?'selected':''}>${ab}</option>`).join('')}</select></div>
          <div class="ebw-field"><label>DC</label><input class="ebw-input ebw-mini" data-ebw-key="saveDc" type="number" value="${escAttr(a.saveDc || '')}"></div>
          <div class="ebw-field"><label>Damage Type</label><input class="ebw-input ebw-mini" data-ebw-key="damageType" value="${escAttr(a.damageType || '')}" placeholder="fire"></div>
          <div class="ebw-field"><label>Source</label><input class="ebw-input ebw-mini" value="${escAttr(a.source || 'native')}" readonly></div>
        </div>
        <div class="ebw-action-desc-row"><textarea class="ebw-textarea ebw-mini" data-ebw-key="desc" placeholder="Flavor text, rider, save effects, recharge notes…">${escHtml(a.desc || '')}</textarea></div>
      </div>`;
}
// v1.3.34: Full wizard toolboxes retained after threshold-rider parser rebase.
function _ebwRenderToolboxes() {
  const spells = (_ebwState.spellResults || []).map(sp => `
    <div class="ebw-result">
      <div class="ebw-result-main"><div class="ebw-result-name">${escHtml(sp.name || 'Spell')}</div><div class="ebw-result-meta">${sp.level ? 'Level '+sp.level : 'Cantrip'} · ${escHtml(sp.school || '')} · ${escHtml(sp.range || '')}${sp.damage ? ' · '+escHtml(sp.damage) : ''}${sp.save_ability ? ' · '+escHtml(sp.save_ability)+' save' : ''}</div><div class="ebw-result-desc">${escHtml(sp.description || '')}</div></div>
      <button class="ebw-btn ebw-mini" data-ebw-add-spell="${escAttr(sp.id)}" type="button">Apply</button>
    </div>`).join('') || '<p class="ebw-help">Search your Spell Workshop compendium, then Apply to convert the spell into a wizard action row.</p>';
  const monsters = (_ebwState.monsterResults || []).map((mon, mi) => {
    const actions = (mon.actions || []).filter(a => a && (a.damage || a.desc || a.name)).slice(0,8).map((a, ai) => `
      <div class="ebw-result" style="grid-template-columns:1fr auto;">
        <div class="ebw-result-main"><div class="ebw-result-name">${escHtml(a.name || 'Action')}</div><div class="ebw-result-meta">${escHtml(mon.name || 'Monster')} · CR ${escHtml(mon.cr || '?')}${(a.damage || _ebwFirstDamageFormulaFromDesc(a.desc)) ? ' · '+escHtml(a.damage || _ebwFirstDamageFormulaFromDesc(a.desc)) : ''}</div><div class="ebw-result-desc">${escHtml(a.desc || '')}</div></div>
        <button class="ebw-btn ebw-mini" data-ebw-add-mon-action="${mi}:${ai}" type="button">Borrow</button>
      </div>`).join('');
    return actions;
  }).join('') || '<p class="ebw-help">Search Monster Workshop rows, then Borrow an action/ability into this monster.</p>';
  return `
    <div class="ebw-toolbox">
      <div class="ebw-toolbox-title">Create / Import Actions</div>
      <div class="ebw-row"><button class="ebw-btn" id="ebwAddBlankAction" type="button">+ New Blank Action</button></div>
      <div class="ebw-search-row"><input class="ebw-input" id="ebwSpellSearch" value="${escAttr(_ebwState.spellQuery || '')}" placeholder="Search Spell Workshop…"><button class="ebw-btn" id="ebwSpellSearchBtn" type="button">Search Spells</button></div>
      <div class="ebw-result-list">${spells}</div>
      <div class="ebw-search-row" style="margin-top:8px;"><input class="ebw-input" id="ebwMonsterSearch" value="${escAttr(_ebwState.monsterQuery || '')}" placeholder="Search monsters to borrow actions…"><button class="ebw-btn" id="ebwMonsterSearchBtn" type="button">Search Monsters</button></div>
      <div class="ebw-result-list">${monsters}</div>
    </div>`;
}
async function _ebwSearchSpells() {
  if (!_ebwState) return;
  const q = String(_ebwState.spellQuery || '').trim().toLowerCase();
  const all = await fetchSpellCompendiumCached();
  _ebwState.spellResults = (all || []).filter(sp => !q || String(sp.name || '').toLowerCase().includes(q) || String(sp.description || '').toLowerCase().includes(q)).slice(0,12);
  renderEncounterBalanceWizard();
}
async function _ebwSearchMonsters() {
  if (!_ebwState) return;
  const q = String(_ebwState.monsterQuery || '').trim();
  if (!q) { _ebwState.monsterResults = []; renderEncounterBalanceWizard(); return; }
  try {
    const rows = await sbFetch('rq_monsters?select=id,name,cr,actions,special_abilities,legendary_actions&order=name.asc&limit=20&name=ilike.*' + encodeURIComponent(q) + '*');
    _ebwState.monsterResults = (Array.isArray(rows) ? rows : []).map(r => ({...r, actions:[...(r.actions||[]), ...(r.special_abilities||[]), ...(r.legendary_actions||[])]}));
  } catch (e) { console.warn('EBW monster search failed', e); _ebwState.monsterResults = []; }
  renderEncounterBalanceWizard();
}

function renderEncounterBalanceWizard() {
  if (!_ebwState) return;
  const ebwBodyEl = document.querySelector('#enc-balance-modal .ebw-body');
  const ebwScrollTop = ebwBodyEl ? ebwBodyEl.scrollTop : 0;
  const left = document.getElementById('ebwLeft'), mid = document.getElementById('ebwMiddle'), right = document.getElementById('ebwRight');
  if (!left || !mid || !right) return;
  const target = _ebwTargetDpr(_ebwState.targetCr);
  const current = _ebwCurrentTotal();
  const excludedAlt = _ebwExcludedAltRangedTotal();
  const burst = _ebwBurstTotal();
  const remaining = Math.round((target - current) * 10) / 10;
  const over = remaining < 0;
  left.innerHTML = `
    <h4>Monster & CR</h4>
    <div class="ebw-field"><label>Variant / Skin Name</label><input class="ebw-input" id="ebwName" value="${escAttr(_ebwState.name)}"></div>
    <div class="ebw-kpi-grid">
      <div class="ebw-kpi"><span>Source</span><b>${escHtml(_ebwState.sourceName)}</b></div>
      <div class="ebw-kpi"><span>Current CR</span><b>${escHtml(_ebwState.scaledPreview.cr || '?')}</b></div>
      <div class="ebw-kpi"><span>Target DPR</span><b>${target || '?'}</b></div>
      <div class="ebw-kpi"><span>Sustained DPR</span><b>${Math.round(current*10)/10}</b></div>
      <div class="ebw-kpi"><span>Burst DPR</span><b>${burst}</b></div>
    </div>
    <div class="ebw-row">
      <div class="ebw-field"><label>Target CR</label><select class="ebw-select" id="ebwTargetCr">${EBW_CR_OPTIONS.map(c=>`<option value="${c}" ${c===String(_ebwState.targetCr)?'selected':''}>CR ${c}</option>`).join('')}</select></div>
      <button class="ebw-btn" id="ebwAutoScaleBtn" type="button">Auto-Scale Baseline</button>
    </div>
    <div class="ebw-field"><label>HP Policy</label><select class="ebw-select" id="ebwHpMode">
      <option value="native" ${(_ebwState.hpMode||'native')==='native'?'selected':''}>Preserve published/current HP${_ebwState.sourceHp ? ' (' + escHtml(String(_ebwState.sourceHp)) + ')' : ''}</option>
      <option value="published-max" ${_ebwState.hpMode==='published-max'?'selected':''}>Max published hit dice${_ebwMaxHpFromFormula(_ebwState.sourceHpFormula) ? ' (' + escHtml(String(_ebwMaxHpFromFormula(_ebwState.sourceHpFormula))) + ')' : ''}</option>
      <option value="table-mid" ${_ebwState.hpMode==='table-mid'?'selected':''}>DMG table midpoint${_ebwHpMidpointForCr(_ebwState.targetCr) ? ' (' + escHtml(String(_ebwHpMidpointForCr(_ebwState.targetCr))) + ')' : ''}</option>
      <option value="table-high" ${_ebwState.hpMode==='table-high'?'selected':''}>DMG table high${_ebwHpHighForCr(_ebwState.targetCr) ? ' (' + escHtml(String(_ebwHpHighForCr(_ebwState.targetCr))) + ')' : ''}</option>
    </select></div>
    <div class="ebw-field"><label>Raw Multiattack / Routine Text</label><textarea class="ebw-textarea" readonly>${escHtml(_ebwState.multiattack)}</textarea></div>
    <p class="ebw-help">Use the raw Multiattack text as the authority. The budget helper does not assume the parser knows the intended routine; it gives you transparent DPR math and lets you allocate damage manually.</p>`;
  mid.innerHTML = `
    <h4>Sustained DPR Point-Buy</h4>
    <div class="ebw-budget">
      <div class="ebw-budget-line"><span>Target CR ${escHtml(_ebwState.targetCr)} DPR budget</span><strong>${target || '?'}</strong></div>
      <div class="ebw-budget-line"><span>Sustained average DPR</span><strong>${Math.round(current*10)/10}</strong></div>
      <div class="ebw-budget-line warn"><span>Burst DPR — reference only</span><strong>${burst}</strong></div>
      <div class="ebw-budget-line"><span>Excluded alt-ranged damage</span><strong>${excludedAlt}</strong></div>
      <div class="ebw-budget-line ${over?'over':''}"><span>${over?'Overspent':'Remaining'}</span><strong>${Math.abs(remaining)}</strong></div>
    </div>
    <div class="ebw-warning-list">${_ebwGlobalRecommendations(target, current, burst).map(w => `<div class="ebw-warning ${w.kind==='danger'?'danger':(w.kind==='good'?'good':'')}">${escHtml(w.text)}</div>`).join('')}</div>
    <div class="ebw-reco"><b>Auto-balance guidance:</b> Scale toward sustained DPR, not maximum burst. Flat bonuses after dice are included in the average. For each action, preserve the dice:flat feel where possible instead of adding only more dice.</div>
    <p class="ebw-help">Mark an action as <b>Alt ranged solo</b> when it is an either/or ranged option, such as an ogre choosing javelin instead of greatclub. The stat block keeps the ranged dice, but the action is excluded from the main DPR point-buy so it will not create an overspent budget. The dropdown shows its tactical/ranged output factor for reference.</p>
    ${_ebwRenderToolboxes()}
    ${_ebwState.actions.length ? _ebwState.actions.map((a, pos)=>_ebwRenderActionRow(a, pos)).join('') : '<p class="ebw-help">No damage formulas found on this snapshot. Add a blank action, apply a spell, or borrow an action from another monster.</p>'}`;
  const sn = _ebwBuildSnapshot() || _ebwState.scaledPreview || {};
  right.innerHTML = `
    <h4>Preview & Export</h4>
    <div class="ebw-kpi-grid">
      <div class="ebw-kpi"><span>Preview HP</span><b>${escHtml(sn.hp || '?')}</b><span>${escHtml(_ebwHpModeLabel())}</span></div>
      <div class="ebw-kpi"><span>Preview AC</span><b>${escHtml(sn.ac || '?')}</b></div>
      <div class="ebw-kpi"><span>Preview CR</span><b>${escHtml(sn.cr || '?')}</b></div>
      <div class="ebw-kpi"><span>Action Count</span><b>${(sn.actions||[]).length}</b></div>
    </div>
    <p class="ebw-help"><b>Apply to This Instance</b> stores the adjusted stat block only on this encounter monster. <b>Clone in Encounter</b> adds a second copy using the current preview and allocation, so you can run two differently-scaled versions at once. <b>Save as Workshop Skin</b> creates a new rq_monsters row from this preview. HP now follows the selected HP Policy: preserve the published/current value by default, choose a DMG table value, or max the monster's published hit dice when an HP formula is available.</p>
    <div class="ebw-field"><label>Current Actions Preview</label><textarea class="ebw-textarea" readonly>${escHtml((sn.actions||[]).map(a => (a.name||'Action') + ': ' + (a.damage || _ebwFirstDamageFormulaFromDesc(a.desc) || '—') + (a.desc ? '\n' + a.desc : '')).join('\n\n'))}</textarea></div>`;
  wireEncounterBalanceWizard();
  if (ebwBodyEl) ebwBodyEl.scrollTop = ebwScrollTop;
}
function wireEncounterBalanceWizard() {
  const close = document.getElementById('ebwCloseBtn'); if (close) close.onclick = closeEncounterBalanceWizard;
  const name = document.getElementById('ebwName'); if (name) name.oninput = () => { if (_ebwState) _ebwState.name = name.value; };
  const cr = document.getElementById('ebwTargetCr'); if (cr) cr.onchange = () => { _ebwState.targetCr = cr.value; _ebwApplyTargetScale(); renderEncounterBalanceWizard(); };
  const hpMode = document.getElementById('ebwHpMode'); if (hpMode) hpMode.onchange = () => { _ebwState.hpMode = hpMode.value || 'native'; renderEncounterBalanceWizard(); };
  const auto = document.getElementById('ebwAutoScaleBtn'); if (auto) auto.onclick = () => { _ebwApplyTargetScale(); renderEncounterBalanceWizard(); };
  const addBlank = document.getElementById('ebwAddBlankAction'); if (addBlank) addBlank.onclick = () => { _ebwState.actions.push(_ebwNewAction()); renderEncounterBalanceWizard(); };
  const spIn = document.getElementById('ebwSpellSearch'); if (spIn) { spIn.oninput = () => { _ebwState.spellQuery = spIn.value; }; spIn.onkeydown = e => { if (e.key === 'Enter') _ebwSearchSpells(); }; }
  const spBtn = document.getElementById('ebwSpellSearchBtn'); if (spBtn) spBtn.onclick = _ebwSearchSpells;
  document.querySelectorAll('[data-ebw-add-spell]').forEach(btn => btn.onclick = () => { const sp = (_ebwState.spellResults||[]).find(x => String(x.id) === String(btn.dataset.ebwAddSpell)); if (sp) { _ebwState.actions.push(_ebwSpellToAction(sp)); renderEncounterBalanceWizard(); } });
  const monIn = document.getElementById('ebwMonsterSearch'); if (monIn) { monIn.oninput = () => { _ebwState.monsterQuery = monIn.value; }; monIn.onkeydown = e => { if (e.key === 'Enter') _ebwSearchMonsters(); }; }
  const monBtn = document.getElementById('ebwMonsterSearchBtn'); if (monBtn) monBtn.onclick = _ebwSearchMonsters;
  document.querySelectorAll('[data-ebw-add-mon-action]').forEach(btn => btn.onclick = () => { const [mi, ai] = String(btn.dataset.ebwAddMonAction||'').split(':').map(x=>parseInt(x)); const mon = (_ebwState.monsterResults||[])[mi]; const act = mon && (mon.actions||[])[ai]; if (act) { _ebwState.actions.push(_ebwMonsterActionToAction(mon, act)); renderEncounterBalanceWizard(); } });
  document.querySelectorAll('[data-ebw-action]').forEach(row => {
    const pos = parseInt(row.dataset.ebwAction); const a = _ebwState.actions[pos]; if (!a) return;
    row.querySelectorAll('[data-ebw-key]').forEach(el => {
      const syncField = () => {
        const k = el.dataset.ebwKey;
        if (k === 'formula') { const p = _ebwDamageParts(el.value); if (p.valid) { a.n=p.n; a.die=p.die; a.flat=p.flat; a.damage = _ebwFormula(a.n,a.die,a.flat); } }
        else if (['name','desc','range','toHit','saveAbility','saveDc','damageType'].includes(k)) {
          a[k] = el.value;
          if (k === 'saveAbility' && a.saveAbility && !a.saveDc) a.saveDc = _ebwDefaultSaveDc();
        }
        else if (['usageWeight','burstWeight'].includes(k)) a[k] = Math.max(0, parseFloat(el.value) || 0);
        else { a[k] = parseInt(el.value) || 0; a.damage = _ebwFormula(a.n,a.die,a.flat); }
      };
      el.oninput = () => { syncField(); };
      el.onchange = () => {
        syncField();
        const k = el.dataset.ebwKey;
        const quietKeys = ['name','desc','range','toHit','saveDc','damageType'];
        if (!quietKeys.includes(k)) renderEncounterBalanceWizard();
      };
      // Do not re-render on blur. Rebuilding the modal while a user is
      // selecting/editing textarea text caused focus loss and scroll-to-top.
    });
    row.querySelectorAll('[data-ebw-rider-key]').forEach(el => {
      const riderRow = el.closest('[data-ebw-rider]');
      const ri = riderRow ? parseInt(riderRow.dataset.ebwRider) : -1;
      const r = Array.isArray(a.riders) ? a.riders[ri] : null;
      if (!r) return;
      const syncRider = () => {
        const k = el.dataset.ebwRiderKey;
        const p = _ebwDamageParts(r.formula || _ebwFormula(r.n, r.die, r.flat));
        if (p.valid) { r.n = p.n; r.die = p.die; r.flat = p.flat; }
        if (k === 'type') r.type = String(el.value || '').toLowerCase();
        else r[k] = parseInt(el.value) || 0;
        r.formula = _ebwFormula(r.n, r.die, r.flat);
        r.avg = _ebwAvgFormula(r.formula);
      };
      el.oninput = () => { syncRider(); };
      el.onchange = () => { syncRider(); renderEncounterBalanceWizard(); };
    });
    row.querySelectorAll('[data-ebw-rider-remove]').forEach(btn => btn.onclick = () => {
      const ri = parseInt(btn.dataset.ebwRiderRemove);
      if (Array.isArray(a.riders)) a.riders.splice(ri, 1);
      renderEncounterBalanceWizard();
    });
    const addRider = row.querySelector('[data-ebw-rider-add]');
    if (addRider) addRider.onclick = () => {
      if (!Array.isArray(a.riders)) a.riders = [];
      a.riders.push({ formula:'1d6', n:1, die:6, flat:0, type:a.damageType || '', avg:3.5 });
      renderEncounterBalanceWizard();
    };
    row.querySelectorAll('[data-ebw-dice]').forEach(btn => btn.onclick = () => { a.n = Math.max(0, (parseInt(a.n)||0) + (parseInt(btn.dataset.ebwDice)||0)); renderEncounterBalanceWizard(); });
    const alt = row.querySelector('[data-ebw-alt-ranged]');
    if (alt) alt.onchange = () => { a.altRanged = !!alt.checked; if (!a.altWeight) a.altWeight = 0.5; renderEncounterBalanceWizard(); };
    const wt = row.querySelector('[data-ebw-alt-weight]');
    if (wt) wt.onchange = () => { a.altWeight = Math.max(0.05, Math.min(1, parseFloat(wt.value) || 0.5)); renderEncounterBalanceWizard(); };
  });
  const parseRevise = document.getElementById('ebwParseReviseBtn'); if (parseRevise) parseRevise.onclick = _ebwParseAndReviseAllActionText;
  const saveInst = document.getElementById('ebwSaveInstanceBtn'); if (saveInst) saveInst.onclick = () => _ebwCommit('apply', false);
  const saveClose = document.getElementById('ebwSaveCloseBtn'); if (saveClose) saveClose.onclick = () => _ebwCommit('apply', true);
  const clone = document.getElementById('ebwCloneBtn'); if (clone) clone.onclick = () => _ebwCommit('clone', false);
  const save = document.getElementById('ebwSaveWorkshopBtn'); if (save) save.onclick = _ebwSaveWorkshopSkin;
}
function _ebwBuildSnapshot() {
  if (!_ebwState) return null;
  const sn = JSON.parse(JSON.stringify(_ebwState.scaledPreview || {}));
  sn.name = _ebwNormalizeVariantName(_ebwState.name || sn.name || 'Encounter Variant');
  _ebwSyncDefenseToTarget(sn);
  if (!Array.isArray(sn.actions)) sn.actions = [];
  if (!Array.isArray(sn.special_abilities)) sn.special_abilities = Array.isArray(sn.special) ? sn.special.slice() : [];
  if (!Array.isArray(sn.legendary_actions)) sn.legendary_actions = [];
  if (!Array.isArray(sn.lair_actions)) sn.lair_actions = [];
  const nextLists = {
    actions: sn.actions.slice(),
    special_abilities: sn.special_abilities.slice(),
    legendary_actions: sn.legendary_actions.slice(),
    lair_actions: sn.lair_actions.slice()
  };
  _ebwState.actions.forEach(a => {
    const listKey = nextLists[a._originList] ? a._originList : 'actions';
    const nextList = nextLists[listKey];
    const originIndex = Number.isInteger(a._originIndex) ? a._originIndex : (Number.isInteger(a.i) && listKey === 'actions' ? a.i : null);
    const isNew = originIndex == null || originIndex < 0;
    const act = isNew ? {} : (nextList[originIndex] || {});
    act.name = a.name || act.name || 'Action';
    if (a.range) act.range = a.range; else delete act.range;
    if (a.toHit) act.toHit = a.toHit; else delete act.toHit;
    if (a.saveAbility) act.save_ability = String(a.saveAbility).toUpperCase(); else delete act.save_ability;
    if (a.saveDc) act.save_dc = parseInt(a.saveDc) || a.saveDc; else delete act.save_dc;
    if (a.damageType) act.damage_type = a.damageType;
    if (a.source) act._ebwSource = a.source;
    if (a.altRanged) {
      act._ebwAltRanged = true;
      act._ebwAltWeight = Math.max(0.05, Math.min(1, parseFloat(a.altWeight) || 0.5));
    } else {
      delete act._ebwAltRanged;
      delete act._ebwAltWeight;
    }
    act._ebwUsageWeight = Math.max(0, Math.min(3, parseFloat(a.usageWeight == null ? 1 : a.usageWeight) || 0));
    act._ebwBurstWeight = Math.max(0, Math.min(6, parseFloat(a.burstWeight == null ? Math.max(1, _ebwUsageWeight(a)) : a.burstWeight) || 0));
    const f = _ebwFormula(a.n, a.die, a.flat);
    act.damage = f;
    act._ebwRiders = Array.isArray(a.riders) ? a.riders.map(r => ({ formula:r.formula || _ebwFormula(r.n,r.die,r.flat), type:(r.type || '').toLowerCase() })) : [];
    act._ebwDamageParts = [{ formula:f, type:(a.damageType || '').toLowerCase() }].concat(act._ebwRiders);
    // Always export the same idempotently rebuilt text shown by Parse & Revise.
    // Do not prepend fallback bits here; that was the source of duplicated clauses
    // in the preview/export pane after repeated parsing/saving.
    act.desc = _ebwRevisedActionDesc(Object.assign({}, a, { desc: String(a.desc || act.desc || '').trim() }));
    if (isNew) nextList.push(act); else nextList[originIndex] = act;
  });
  sn.actions = nextLists.actions;
  sn.special_abilities = nextLists.special_abilities;
  sn.legendary_actions = nextLists.legendary_actions;
  sn.lair_actions = nextLists.lair_actions;
  return sn;
}
function _ebwCommit(mode, closeAfter = false) {
  if (!_ebwState) return;
  const node = state.nodes.get(_ebwState.nodeId);
  const arr = node && node.fields && node.fields.monsters;
  const inst = arr && arr[_ebwState.idx];
  if (!inst) return;
  const sn = _ebwBuildSnapshot();
  if (!sn) return;
  const next = { ...inst, snapshot: sn, nameOverride: _ebwNormalizeVariantName(_ebwState.name), _scaledFromCr: inst._scaledFromCr || inst.snapshot?.cr || _ebwState.baseCr };
  if (mode === 'clone') arr.push(JSON.parse(JSON.stringify({ ...next, flav:'', letter:'' })));
  else arr[_ebwState.idx] = next;
  recomputeMonsterLetters(node);
  if (sidePanel.classList.contains('open') && openNodeId === node.id) renderSidePanelBody(node, BLOCK_TYPES.encounter);
  refreshNodeFace(node); refreshEncounterDifficultyDisplay(node); redrawEdges(); markDirty();
  if (typeof saveSession === 'function') { try { saveSession(); } catch (e) { console.warn('Encounter wizard saveSession failed', e); } }
  if (closeAfter) closeEncounterBalanceWizard();
  else renderEncounterBalanceWizard();
}

function _ebwSanitizeMonsterForSupabase(sn) {
  const allowed = ['name','monster_type','cr','hp','ac','size','actions','bonus_actions','reactions','special_abilities','legendary','legendary_actions','lair_actions','abilities','saves','skills','senses','languages','speed','alignment','hp_formula','spells','spell_save_dc','spell_attack_bonus'];
  const clean = {};
  allowed.forEach(k => { if (sn && sn[k] !== undefined) clean[k] = sn[k]; });
  if (!clean.monster_type && sn.type) clean.monster_type = sn.type;
  clean.name = clean.name || 'Encounter Variant';
  return clean;
}
async function _ebwSaveWorkshopSkin() {
  if (!_ebwState) return;
  const sn = _ebwBuildSnapshot();
  const payload = _ebwSanitizeMonsterForSupabase(sn);
  try {
    const rows = await sbFetch('rq_monsters', { method:'POST', prefer:'return=representation', body: JSON.stringify(payload) });
    const saved = rows && rows[0];
    if (saved) alert('Saved Workshop skin: ' + (saved.name || payload.name));
    else alert('Saved Workshop skin.');
  } catch (e) {
    alert('Could not save Workshop skin: ' + e.message);
  }
}

// ── CR SCALING (canvas-side) ─────────────────────────────
// Adapted from the Workshop's applyCRScaling but pure: takes a snapshot
// and a target CR, returns a new snapshot. Mutates nothing in the DB —
// only the encounter monster's local `m.snapshot` gets replaced.
//
// Why duplicate from the Workshop? Two HTML files, no shared module
// system. Keeping the math here means the canvas can scale SRD monsters
// (which the Workshop refuses since it would write to the form). The
// CR_TABLE values must stay in sync between the two files; if we update
// one and the user's source had outdated DPR baselines, the wrong ratio
// will be used.
// ── ENCOUNTER DIFFICULTY MATH ─────────────────────────────
// 5e DMG (2014) encounter-building math, used here by the per-encounter
// difficulty bar. Same approach as Kobold Fight Club / D&D Beyond's
// encounter builder:
//
//   1. Sum each monster's XP (CR → XP via CR_XP table)
//   2. Multiply by a count-based factor (more monsters = harder even at
//      same XP total)
//   3. Compare adjusted total to the party's threshold sums (per-PC
//      thresholds added together)
//
// Skipped contributions: deactivated monsters (m._deactivated). Scaled
// monsters use their CURRENT (post-scale) CR for XP — that's the whole
// point of scaling.
const CR_XP = {
  '0': 10, '1/8': 25, '1/4': 50, '1/2': 100,
  '1': 200, '2': 450, '3': 700, '4': 1100, '5': 1800, '6': 2300, '7': 2900, '8': 3900,
  '9': 5000, '10': 5900, '11': 7200, '12': 8400, '13': 10000, '14': 11500, '15': 13000,
  '16': 15000, '17': 18000, '18': 20000, '19': 22000, '20': 25000,
  '21': 33000, '22': 41000, '23': 50000, '24': 62000,
};

// XP thresholds per character level, by difficulty (DMG p.82).
// Values are per-character; multiply by party size or sum across PCs.
const XP_THRESHOLDS_BY_LEVEL = {
  1:  { easy: 25,   medium: 50,   hard: 75,   deadly: 100 },
  2:  { easy: 50,   medium: 100,  hard: 150,  deadly: 200 },
  3:  { easy: 75,   medium: 150,  hard: 225,  deadly: 400 },
  4:  { easy: 125,  medium: 250,  hard: 375,  deadly: 500 },
  5:  { easy: 250,  medium: 500,  hard: 750,  deadly: 1100 },
  6:  { easy: 300,  medium: 600,  hard: 900,  deadly: 1400 },
  7:  { easy: 350,  medium: 750,  hard: 1100, deadly: 1700 },
  8:  { easy: 450,  medium: 900,  hard: 1400, deadly: 2100 },
  9:  { easy: 550,  medium: 1100, hard: 1600, deadly: 2400 },
  10: { easy: 600,  medium: 1200, hard: 1900, deadly: 2800 },
  11: { easy: 800,  medium: 1600, hard: 2400, deadly: 3600 },
  12: { easy: 1000, medium: 2000, hard: 3000, deadly: 4500 },
  13: { easy: 1100, medium: 2200, hard: 3400, deadly: 5100 },
  14: { easy: 1250, medium: 2500, hard: 3800, deadly: 5700 },
  15: { easy: 1400, medium: 2800, hard: 4300, deadly: 6400 },
  16: { easy: 1600, medium: 3200, hard: 4800, deadly: 7200 },
  17: { easy: 2000, medium: 3900, hard: 5900, deadly: 8800 },
  18: { easy: 2100, medium: 4200, hard: 6300, deadly: 9500 },
  19: { easy: 2400, medium: 4900, hard: 7300, deadly: 10900 },
  20: { easy: 2800, medium: 5700, hard: 8500, deadly: 12700 },
};

// Multiplier for total monster count, per DMG. >15 monsters keeps the
// 4x multiplier. The party-size adjustment is important: parties of 6+
// use the next lower multiplier, while parties of 1-2 use the next higher
// multiplier. This brings the readout back in line with KFC/DDB-style
// encounter math and prevents large parties from being over-warned.
const ENCOUNTER_MULTIPLIER_STEPS = [1.0, 1.5, 2.0, 2.5, 3.0, 4.0];
function _encounterBaseMultiplier(monsterCount) {
  if (monsterCount <= 1)  return 1.0;
  if (monsterCount === 2) return 1.5;
  if (monsterCount <= 6)  return 2.0;
  if (monsterCount <= 10) return 2.5;
  if (monsterCount <= 14) return 3.0;
  return 4.0;
}
function _encounterMultiplier(monsterCount, partySize) {
  const base = _encounterBaseMultiplier(monsterCount);
  let idx = ENCOUNTER_MULTIPLIER_STEPS.indexOf(base);
  if (idx < 0) idx = 0;
  const size = Number(partySize) || 0;
  if (size >= 6) idx = Math.max(0, idx - 1);
  else if (size > 0 && size < 3) idx = Math.min(ENCOUNTER_MULTIPLIER_STEPS.length - 1, idx + 1);
  return ENCOUNTER_MULTIPLIER_STEPS[idx];
}


function _refreshAllEncounterDifficultyBars() {
  if (!state || !state.nodes) return;
  state.nodes.forEach(node => {
    if (node && node.type === 'encounter') refreshNodeFace(node);
  });
}

function _isEncounterTeamupEdge(edge) {
  return String(edge && edge.label || '').trim().toLowerCase() === ENCOUNTER_TEAMUP_LABEL;
}

function _syncEncounterTeamupEdgeClass(edge) {
  if (!edge || !edge.groupEl) return;
  edge.groupEl.classList.toggle('encounter-teamup', _isEncounterTeamupEdge(edge));
}

function _encounterXpStats(node) {
  const monsters = (node && node.fields && node.fields.monsters) || [];
  let totalXP = 0;
  let monsterCount = 0;
  monsters.forEach(m => {
    if (m._deactivated) return;
    const cr = m.snapshot && m.snapshot.cr ? String(m.snapshot.cr) : null;
    if (!cr) return;
    const xp = CR_XP[cr];
    if (xp == null) return;
    const mult = (typeof m.mult === 'number' && m.mult >= 1) ? m.mult : 1;
    totalXP += xp * mult;
    monsterCount += mult;
  });
  return { totalXP, monsterCount };
}

function _computeEncounterDifficultyFromMonsters(monsters, party) {
  if (!party || !Array.isArray(party.characters) || !party.characters.length) {
    return { unconfigured: true };
  }
  let totalXP = 0;
  let monsterCount = 0;
  const xpEntries = [];
  (monsters || []).forEach(m => {
    if (m._deactivated) return;
    const cr = m.snapshot && m.snapshot.cr ? String(m.snapshot.cr) : null;
    if (!cr) return;
    const xp = CR_XP[cr];
    if (xp == null) return;
    const mult = (typeof m.mult === 'number' && m.mult >= 1) ? m.mult : 1;
    totalXP += xp * mult;
    monsterCount += mult;
    xpEntries.push({ xp, mult });
  });
  if (monsterCount === 0) {
    return { configured: true, empty: true, party };
  }
  const partySize = party.characters.length;
  // DMG encounter math: every active monster contributes its CR XP to base XP,
  // and every active monster instance contributes to the encounter multiplier.
  // Do this once on the combined pool; never sum already-adjusted encounter XP.
  const multiplierCount = monsterCount;
  const factor = _encounterMultiplier(monsterCount, partySize);
  const adjustedXP = Math.round(totalXP * factor);
  const thresholds = { easy: 0, medium: 0, hard: 0, deadly: 0 };
  party.characters.forEach(ch => {
    const lvl = parseInt(ch.level) || 1;
    const t = XP_THRESHOLDS_BY_LEVEL[Math.max(1, Math.min(20, lvl))];
    if (!t) return;
    thresholds.easy   += t.easy;
    thresholds.medium += t.medium;
    thresholds.hard   += t.hard;
    thresholds.deadly += t.deadly;
  });
  let label = 'TRIVIAL';
  if (adjustedXP >= thresholds.deadly)      label = 'DEADLY';
  else if (adjustedXP >= thresholds.hard)   label = 'HARD';
  else if (adjustedXP >= thresholds.medium) label = 'MEDIUM';
  else if (adjustedXP >= thresholds.easy)   label = 'EASY';
  return { label, totalXP, monsterCount, multiplierCount, factor, adjustedXP, thresholds, partySize, party };
}

function _getEncounterTeamupMembers(startNode) {
  if (!startNode || startNode.type !== 'encounter') return [];
  const seen = new Set([startNode.id]);
  const q = [startNode.id];
  while (q.length) {
    const id = q.shift();
    state.edges.forEach(edge => {
      if (!_isEncounterTeamupEdge(edge)) return;
      const a = edge.from && edge.from.nodeId;
      const b = edge.to && edge.to.nodeId;
      if (!a || !b) return;
      if (a !== id && b !== id) return;
      const otherId = a === id ? b : a;
      if (seen.has(otherId)) return;
      const other = state.nodes.get(otherId);
      if (!other || other.type !== 'encounter') return;
      seen.add(otherId);
      q.push(otherId);
    });
  }
  return Array.from(seen).map(id => state.nodes.get(id)).filter(Boolean);
}

function computeEncounterTeamupDifficulty(node) {
  const members = _getEncounterTeamupMembers(node);
  if (members.length < 2) return null;
  let partySource = members[0];
  let maxXP = -1;
  members.forEach(n => {
    const stats = _encounterXpStats(n);
    if (stats.totalXP > maxXP) {
      maxXP = stats.totalXP;
      partySource = n;
    }
  });
  const party = _getEffectivePartyFor(partySource);
  const allMonsters = [];
  members.forEach(n => {
    ((n.fields && n.fields.monsters) || []).forEach(m => allMonsters.push(m));
  });
  const result = _computeEncounterDifficultyFromMonsters(allMonsters, party);
  if (!result || result.unconfigured || result.empty) return null;
  result.members = members;
  result.partySource = partySource;
  return result;
}

// Compute the encounter difficulty for an encounter node + party config.
// Returns null if either input is missing/empty.
function computeEncounterDifficulty(node, party) {
  if (!node || node.type !== 'encounter') return null;
  const monsters = (node.fields && node.fields.monsters) || [];
  return _computeEncounterDifficultyFromMonsters(monsters, party);
}


function renderEncounterTeamupDifficultyBar(node) {
  const result = computeEncounterTeamupDifficulty(node);
  if (!result) return '';
  const partyDescriptor = result.party.characters.map(c => 'L' + (c.level || 1)).join(',');
  const tierClass = result.label.toLowerCase();
  const names = result.members.map(n => n.title || 'Encounter');
  const sourceName = result.partySource ? (result.partySource.title || 'largest encounter') : 'largest encounter';
  const tooltipParts = [
    `Team-up: ${names.join(' + ')}`,
    `${_formatXP(result.totalXP)} base monster XP × ${result.factor.toFixed(1)} monster-count factor (${result.monsterCount} active monsters)`,
    `= ${_formatXP(result.adjustedXP)} adjusted XP`,
    `Party from largest XP encounter: ${sourceName} (${partyDescriptor})`,
  ];
  return `
    <div class="encounter-teamup-difficulty tier-${tierClass}" title="${escAttr(tooltipParts.join(' · '))}">
      <div class="ed-headline">
        <span class="ed-tier-badge">TEAM-UP ${escHtml(result.label)}</span>
        <span class="ed-xp">${_formatXP(result.adjustedXP)} combined adj. XP</span>
        <span class="ed-team-note">${result.members.length} linked encounters · ${result.monsterCount} active monsters · party from ${escHtml(sourceName)}</span>
      </div>
    </div>`;
}

// Render the difficulty bar HTML for an encounter card. Always-shown
// when a party is configured (per user direction). Includes a small
// "override" affordance for per-encounter party overrides.
function renderEncounterDifficultyBar(node) {
  if (!node || node.type !== 'encounter') return '';
  const party = _getEffectivePartyFor(node);
  const result = computeEncounterDifficulty(node, party);
  if (!result) return '';
  if (result.unconfigured) {
    return `
      <div class="encounter-difficulty unconfigured">
        <span class="ed-label">No party configured</span>
        <button class="ed-config-btn" data-encounter-party="${node.id}" type="button"
                title="Open Party Setup">⚙ Set up party</button>
      </div>`;
  }
  const isOverride = !!(node.fields && node.fields.party_override);
  const partyDescriptor = result.party.characters.map(c => 'L' + (c.level || 1)).join(',');
  if (result.empty) {
    return `
      <div class="encounter-difficulty empty">
        <span class="ed-label">Empty encounter</span>
        <span class="ed-party-desc">vs. ${escHtml(partyDescriptor)}${isOverride ? ' · override' : ''}</span>
        <button class="ed-config-btn" data-encounter-party="${node.id}" type="button"
                title="${isOverride ? 'Edit party override for this encounter' : 'Override party for this encounter'}"
                >${isOverride ? '✎ override' : '+ override'}</button>
      </div>`;
  }
  const tierClass = result.label.toLowerCase();
  // Build the threshold visualizer — a row of four little boxes, the active
  // one highlighted. Each box shows the threshold XP value.
  const tiers = ['easy','medium','hard','deadly'];
  const tiersHtml = tiers.map(tier => {
    const active = result.label.toLowerCase() === tier;
    return `<div class="ed-tier ${active ? 'active' : ''} t-${tier}">
      <span class="ed-tier-label">${tier}</span>
      <span class="ed-tier-xp">${_formatXP(result.thresholds[tier])}</span>
    </div>`;
  }).join('');
  const tooltipParts = [
    `${result.monsterCount} monster${result.monsterCount === 1 ? '' : 's'}`,
    `${_formatXP(result.totalXP)} base monster XP × ${result.factor.toFixed(1)} monster-count factor (${result.monsterCount} active monsters)`,
    `= ${_formatXP(result.adjustedXP)} adjusted XP`,
    `Party of ${result.partySize}: ${partyDescriptor}`,
  ];
  return `
    <div class="encounter-difficulty tier-${tierClass}" title="${escAttr(tooltipParts.join(' · '))}">
      <div class="ed-headline">
        <span class="ed-tier-badge">${escHtml(result.label)}</span>
        <span class="ed-xp">${_formatXP(result.adjustedXP)} encounter adj. XP</span>
        <span class="ed-party-desc">vs. ${escHtml(partyDescriptor)}${isOverride ? ' · override' : ''}</span>
        <button class="ed-config-btn" data-encounter-party="${node.id}" type="button"
                title="${isOverride ? 'Edit party override for this encounter' : 'Override party for this encounter'}"
                >${isOverride ? '✎ override' : '+ override'}</button>
      </div>
      <div class="ed-tiers">${tiersHtml}</div>
    </div>${renderEncounterTeamupDifficultyBar(node)}`;
}

function _formatXP(n) {
  if (n >= 1000) return Math.round(n / 100) / 10 + 'k';
  return String(n);
}

// Find the effective party for an encounter — per-encounter override
// takes precedence over campaign default.
function _getEffectivePartyFor(node) {
  if (node && node.fields && node.fields.party_override) {
    return node.fields.party_override;
  }
  return _getCampaignParty();
}

function _getCampaignParty() {
  const cid = sessionState.currentCampaignId;
  if (!cid) return null;
  const camp = (sessionState.campaigns || []).find(c => String(c.id) === String(cid));
  if (!camp || !camp.blocks || !camp.blocks.party) return null;
  return camp.blocks.party;
}

// ── PARTY SETUP MODAL ─────────────────────────────────────
// Two modes:
//   • Default: edits the campaign-level party (campaign.blocks.party)
//   • Override mode: edits node.fields.party_override on a specific
//     encounter node — used when one encounter needs a different party
//     spec than the campaign default.
let _partyModalState = null;     // { characters: [...], encounterNodeId?: id }

function openPartyModal(encounterNodeId) {
  // Determine the source data to edit
  let chars = [];
  if (encounterNodeId) {
    const node = state.nodes.get(encounterNodeId);
    if (!node) return;
    const override = node.fields && node.fields.party_override;
    if (override && Array.isArray(override.characters)) {
      chars = override.characters.map(c => ({ name: c.name || '', level: c.level || 1 }));
    } else {
      // Seed from campaign default so the user has somewhere to start
      const camp = _getCampaignParty();
      if (camp && Array.isArray(camp.characters)) {
        chars = camp.characters.map(c => ({ name: c.name || '', level: c.level || 1 }));
      }
    }
  } else {
    const camp = _getCampaignParty();
    if (camp && Array.isArray(camp.characters)) {
      chars = camp.characters.map(c => ({ name: c.name || '', level: c.level || 1 }));
    }
  }
  // If no chars yet, seed with one empty row so the user has somewhere to type
  if (!chars.length) chars = [{ name: '', level: 1 }];
  _partyModalState = { characters: chars, encounterNodeId: encounterNodeId || null };
  // Title and override-related UI
  const title = document.getElementById('party-modal-title');
  const blurb = document.getElementById('party-modal-override-blurb');
  const clearBtn = document.getElementById('party-modal-clear-override');
  if (encounterNodeId) {
    if (title) title.textContent = 'Party Override — This Encounter';
    if (blurb) blurb.style.display = '';
    if (clearBtn) clearBtn.style.display = '';
  } else {
    if (title) title.textContent = 'Party Setup — Campaign Default';
    if (blurb) blurb.style.display = 'none';
    if (clearBtn) clearBtn.style.display = 'none';
  }
  renderPartyModalList();
  const m = document.getElementById('party-modal');
  if (m) m.classList.add('open');
}

function closePartyModal() {
  const m = document.getElementById('party-modal');
  if (m) m.classList.remove('open');
  _partyModalState = null;
}

function renderPartyModalList() {
  const list = document.getElementById('party-modal-list');
  if (!list || !_partyModalState) return;
  if (!_partyModalState.characters.length) {
    list.innerHTML = `<div id="party-modal-empty">No characters yet. Click "+ Add character" below.</div>`;
    return;
  }
  list.innerHTML = _partyModalState.characters.map((c, i) => `
    <div class="party-char-row" data-party-row="${i}">
      <input type="text" class="party-char-name" placeholder="Character name (optional)"
             value="${escAttr(c.name || '')}" data-party-field="name" data-party-idx="${i}">
      <input type="number" class="party-char-level" min="1" max="20" step="1"
             value="${parseInt(c.level) || 1}" data-party-field="level" data-party-idx="${i}"
             title="Character level (1-20)">
      <button class="party-char-remove" data-party-remove="${i}" title="Remove this character">✕</button>
    </div>
  `).join('');
  // Wire input changes
  list.querySelectorAll('input[data-party-field]').forEach(inp => {
    inp.addEventListener('input', () => {
      const i = parseInt(inp.dataset.partyIdx);
      const field = inp.dataset.partyField;
      if (!_partyModalState.characters[i]) return;
      if (field === 'level') {
        const v = parseInt(inp.value);
        _partyModalState.characters[i].level = Math.min(20, Math.max(1, v || 1));
      } else {
        _partyModalState.characters[i][field] = inp.value;
      }
    });
  });
  list.querySelectorAll('button[data-party-remove]').forEach(btn => {
    btn.addEventListener('click', () => {
      const i = parseInt(btn.dataset.partyRemove);
      _partyModalState.characters.splice(i, 1);
      renderPartyModalList();
    });
  });
}

function addPartyChar() {
  if (!_partyModalState) return;
  // Try to seed level from the previous character (more useful than always 1
  // for parties of similar level)
  const prev = _partyModalState.characters[_partyModalState.characters.length - 1];
  const lvl = prev ? (parseInt(prev.level) || 1) : 1;
  _partyModalState.characters.push({ name: '', level: lvl });
  renderPartyModalList();
}

async function savePartyModal() {
  if (!_partyModalState) return;
  // Strip empty/invalid chars (no name AND default level 1 is OK; only drop
  // truly empty rows where level is also missing). We accept name-less
  // characters because the math only needs levels.
  const chars = _partyModalState.characters
    .filter(c => parseInt(c.level) >= 1)
    .map(c => ({ name: (c.name || '').trim(), level: Math.min(20, Math.max(1, parseInt(c.level) || 1)) }));
  if (_partyModalState.encounterNodeId) {
    // Override mode — write to node.fields.party_override
    const node = state.nodes.get(_partyModalState.encounterNodeId);
    if (node) {
      node.fields = node.fields || {};
      if (chars.length) {
        node.fields.party_override = { characters: chars };
      } else {
        delete node.fields.party_override;
      }
      markDirty();
      refreshNodeFace(node);
    }
  } else {
    // Default mode — write to campaign.blocks.party and PATCH the campaign row
    const cid = sessionState.currentCampaignId;
    if (!cid) {
      alert('No campaign loaded — load a session in a campaign first.');
      return;
    }
    const camp = (sessionState.campaigns || []).find(c => String(c.id) === String(cid));
    if (!camp) return;
    camp.blocks = camp.blocks || {};
    camp.blocks.party = { characters: chars };
    try {
      await sbFetch('campaigns?id=eq.' + cid, {
        method: 'PATCH',
        prefer: 'return=minimal',
        body: JSON.stringify({ blocks: camp.blocks }),
      });
      if (typeof showToast === 'function') {
        showToast('👥 Party saved · ' + chars.length + ' character' + (chars.length === 1 ? '' : 's'));
      }
    } catch (e) {
      console.warn('Party save failed:', e.message);
      alert('Party save failed: ' + e.message);
      return;
    }
    // Refresh every encounter card on the canvas so their difficulty bars update
    state.nodes.forEach(node => {
      if (node.type === 'encounter') refreshNodeFace(node);
    });
  }
  closePartyModal();
}

function clearPartyOverride() {
  if (!_partyModalState || !_partyModalState.encounterNodeId) return;
  const node = state.nodes.get(_partyModalState.encounterNodeId);
  if (!node) return;
  if (node.fields) delete node.fields.party_override;
  markDirty();
  refreshNodeFace(node);
  closePartyModal();
}

const CANVAS_CR_TABLE = {
  '0':   { prof:2, ac:13, hpLo:1,   hpHi:6,   atk:'+3', dprLo:0,  dprHi:1,  dc:13 },
  '1/8': { prof:2, ac:13, hpLo:7,   hpHi:35,  atk:'+3', dprLo:2,  dprHi:3,  dc:13 },
  '1/4': { prof:2, ac:13, hpLo:36,  hpHi:49,  atk:'+3', dprLo:4,  dprHi:5,  dc:13 },
  '1/2': { prof:2, ac:13, hpLo:50,  hpHi:70,  atk:'+3', dprLo:6,  dprHi:8,  dc:13 },
  '1':   { prof:2, ac:13, hpLo:71,  hpHi:85,  atk:'+3', dprLo:9,  dprHi:14, dc:13 },
  '2':   { prof:2, ac:13, hpLo:86,  hpHi:100, atk:'+3', dprLo:15, dprHi:20, dc:13 },
  '3':   { prof:2, ac:13, hpLo:101, hpHi:115, atk:'+4', dprLo:21, dprHi:26, dc:13 },
  '4':   { prof:2, ac:14, hpLo:116, hpHi:130, atk:'+5', dprLo:27, dprHi:32, dc:14 },
  '5':   { prof:3, ac:15, hpLo:131, hpHi:145, atk:'+6', dprLo:33, dprHi:38, dc:15 },
  '6':   { prof:3, ac:15, hpLo:146, hpHi:160, atk:'+6', dprLo:39, dprHi:44, dc:15 },
  '7':   { prof:3, ac:15, hpLo:161, hpHi:175, atk:'+6', dprLo:45, dprHi:50, dc:15 },
  '8':   { prof:3, ac:16, hpLo:176, hpHi:190, atk:'+7', dprLo:51, dprHi:56, dc:16 },
  '9':   { prof:4, ac:16, hpLo:191, hpHi:205, atk:'+7', dprLo:57, dprHi:62, dc:16 },
  '10':  { prof:4, ac:17, hpLo:206, hpHi:220, atk:'+7', dprLo:63, dprHi:68, dc:16 },
  '11':  { prof:4, ac:17, hpLo:221, hpHi:235, atk:'+8', dprLo:69, dprHi:74, dc:17 },
  '12':  { prof:4, ac:17, hpLo:236, hpHi:250, atk:'+8', dprLo:75, dprHi:80, dc:17 },
  '13':  { prof:5, ac:18, hpLo:251, hpHi:265, atk:'+8', dprLo:81, dprHi:86, dc:18 },
  '14':  { prof:5, ac:18, hpLo:266, hpHi:280, atk:'+8', dprLo:87, dprHi:92, dc:18 },
  '15':  { prof:5, ac:18, hpLo:281, hpHi:295, atk:'+8', dprLo:93, dprHi:98, dc:18 },
  '16':  { prof:5, ac:18, hpLo:296, hpHi:310, atk:'+9', dprLo:99, dprHi:104,dc:18 },
  '17':  { prof:6, ac:19, hpLo:311, hpHi:325, atk:'+10',dprLo:105,dprHi:110,dc:19 },
  '18':  { prof:6, ac:19, hpLo:326, hpHi:340, atk:'+10',dprLo:111,dprHi:116,dc:19 },
  '19':  { prof:6, ac:19, hpLo:341, hpHi:355, atk:'+10',dprLo:117,dprHi:122,dc:19 },
  '20':  { prof:6, ac:19, hpLo:356, hpHi:400, atk:'+10',dprLo:123,dprHi:140,dc:19 },
  '21':  { prof:7, ac:19, hpLo:401, hpHi:445, atk:'+11',dprLo:141,dprHi:158,dc:20 },
  '22':  { prof:7, ac:19, hpLo:446, hpHi:490, atk:'+11',dprLo:159,dprHi:176,dc:20 },
  '23':  { prof:7, ac:19, hpLo:491, hpHi:535, atk:'+11',dprLo:177,dprHi:194,dc:20 },
  '24':  { prof:7, ac:19, hpLo:536, hpHi:580, atk:'+12',dprLo:195,dprHi:212,dc:21 },
};
const CANVAS_CR_KEYS = ['0','1/8','1/4','1/2','1','2','3','4','5','6','7','8','9','10','11','12','13','14','15','16','17','18','19','20','21','22','23','24'];

// Scale a "NdM" / "NdM+K" / "NdM-K" damage formula by a ratio. Used for
// both structured damage fields and embedded prose dice.
function _canvasScaleDamageFormula(formula, ratio) {
  if (!formula || ratio === 1) return formula;
  const m = String(formula).match(/^(\d+)d(\d+)([+-]\d+)?$/i);
  if (m) {
    const n  = Math.max(1, Math.round(parseInt(m[1]) * ratio));
    const dz = parseInt(m[2]);
    const b  = m[3] ? Math.round(parseInt(m[3]) * ratio) : 0;
    return n + 'd' + dz + (b !== 0 ? (b > 0 ? '+' : '') + b : '');
  }
  // Flat number — scale and round
  const flat = parseInt(formula);
  if (!isNaN(flat)) return String(Math.max(1, Math.round(flat * ratio)));
  return formula;
}

// Pure scaling: take a snapshot and a target CR, return a new snapshot.
// `oldCR` may be passed in (preferred — preserves original CR across
// multiple rescales) or left null to be detected from current HP.
function scaleMonsterSnapshot(snapshot, newCR, oldCR) {
  const newT = CANVAS_CR_TABLE[newCR];
  if (!newT) return snapshot;
  const sn = JSON.parse(JSON.stringify(snapshot));   // deep clone

  // Detect old CR if not provided. Workshop uses HP-midpoint distance —
  // we do the same. Note: this is imperfect for monsters whose HP is
  // off-baseline, but it's the same imperfection the Workshop has.
  if (!oldCR) {
    let bestDiff = Infinity;
    const currentHp = parseInt(sn.hp) || 0;
    Object.entries(CANVAS_CR_TABLE).forEach(([cr, t]) => {
      const mid = Math.round((t.hpLo + t.hpHi) / 2);
      const diff = Math.abs(currentHp - mid);
      if (diff < bestDiff) { bestDiff = diff; oldCR = cr; }
    });
  }
  const oldT = CANVAS_CR_TABLE[oldCR] || newT;

  // ── HP: midpoint of new CR range ──
  const newHp = Math.round((newT.hpLo + newT.hpHi) / 2);
  sn.hp = newHp;

  // ── AC: preserve custom delta, capped at ±2 ──
  const acDelta = (parseInt(sn.ac) || 10) - oldT.ac;
  sn.ac = newT.ac + Math.max(-2, Math.min(2, acDelta));

  // ── DPR ratio for damage scaling ──
  const oldDprMid = Math.round((oldT.dprLo + oldT.dprHi) / 2) || 1;
  const newDprMid = Math.round((newT.dprLo + newT.dprHi) / 2) || 1;
  const dprRatio  = newDprMid / oldDprMid;

  // ── To-hit ──
  const newToHit = parseInt(newT.atk) || 3;

  // Old proficiency / mods for ability scaling
  const oldProf = oldT.prof;
  const newProf = newT.prof;
  const profDelta = newProf - oldProf;
  const oldAtkMod = parseInt(oldT.atk) || 3;
  const oldStrModBase = oldAtkMod - oldProf;
  const newAtkMod = newToHit;
  const newStrModBase = newAtkMod - newProf;

  // ── Ability scores ──
  const abs = sn.abilities || {};
  const _scoreOf = (p) => Array.isArray(p) ? (parseInt(p[0]) || 10) : (parseInt(p) || 10);
  const _modOf   = (s) => Math.floor((s - 10) / 2);
  const _setAb   = (key, score) => {
    const m = _modOf(score);
    abs[key] = [score, (m >= 0 ? '+' : '') + m];
  };
  const oldStrScore = _scoreOf(abs.str);
  const oldDexScore = _scoreOf(abs.dex);
  const oldConScore = _scoreOf(abs.con);
  const oldIntScore = _scoreOf(abs.int);
  const oldWisScore = _scoreOf(abs.wis);
  const oldChaScore = _scoreOf(abs.cha);

  // STR — preserve deviation from the old baseline
  const oldStrMod = _modOf(oldStrScore);
  const strDelta  = oldStrMod - oldStrModBase;
  const newStrMod = newStrModBase + strDelta;
  const newStrScore = Math.min(30, Math.max(1, 10 + newStrMod * 2));

  // DEX — scale with prof
  const newDexMod = _modOf(oldDexScore) + profDelta;
  const newDexScore = Math.min(30, Math.max(1, 10 + newDexMod * 2));

  // CON — derive from new HP (rough log scaling)
  const conModTarget = Math.min(7, Math.max(-2, Math.round(Math.log2(Math.max(2, newHp) / 20))));
  const oldConModObs = Math.min(7, Math.max(-2, Math.round(Math.log2(Math.max(2, parseInt(snapshot.hp) || newHp) / 20))));
  const conDelta = _modOf(oldConScore) - oldConModObs;
  const newConMod = conModTarget + conDelta;
  const newConScore = Math.min(30, Math.max(1, 10 + newConMod * 2));

  // INT/WIS/CHA — scale with prof step (each +1 prof ≈ +2 score)
  const mentalScale = profDelta * 2;
  const newIntScore = Math.min(30, Math.max(1, oldIntScore + mentalScale));
  const newWisScore = Math.min(30, Math.max(1, oldWisScore + mentalScale));
  const newChaScore = Math.min(30, Math.max(1, oldChaScore + mentalScale));

  _setAb('str', newStrScore);
  _setAb('dex', newDexScore);
  _setAb('con', newConScore);
  _setAb('int', newIntScore);
  _setAb('wis', newWisScore);
  _setAb('cha', newChaScore);
  sn.abilities = abs;

  // Save DC (highest mental mod + prof + 8)
  const highestMentalMod = Math.max(_modOf(newIntScore), _modOf(newWisScore), _modOf(newChaScore));
  const newDC = 8 + newProf + highestMentalMod;

  // ── Scale all action damage and to-hit ──
  const scaleAction = (a) => {
    if (!a) return a;
    if (a.toHit && a.toHit !== '') {
      a.toHit = (newToHit >= 0 ? '+' : '') + newToHit;
    }
    if (a.damage) a.damage = _canvasScaleDamageFormula(a.damage, dprRatio);
    if (a.extra)  a.extra  = _canvasScaleDamageFormula(a.extra,  dprRatio);
    if (a.desc) {
      // Same prose-scan as the Workshop v0.4.0 build does:
      // 1) Dice formulas in description text — scale by dprRatio
      a.desc = a.desc.replace(/(\d+)d(\d+)(\s*[+\-]\s*\d+)?/g, (whole, n, m, mod) => {
        const normalized = `${n}d${m}${mod ? mod.replace(/\s+/g, '') : ''}`;
        return _canvasScaleDamageFormula(normalized, dprRatio);
      });
      // 2) Save DCs in description text — replace with newDC
      a.desc = a.desc.replace(/\bDC\s+(\d+)\b/g, () => 'DC ' + newDC);
    }
    return a;
  };
  if (Array.isArray(sn.actions))           sn.actions = sn.actions.map(scaleAction);
  if (Array.isArray(sn.special))           sn.special = sn.special.map(scaleAction);
  if (Array.isArray(sn.special_abilities)) sn.special_abilities = sn.special_abilities.map(scaleAction);
  if (Array.isArray(sn.legendary_actions)) sn.legendary_actions = sn.legendary_actions.map(scaleAction);
  if (Array.isArray(sn.lair_actions))      sn.lair_actions      = sn.lair_actions.map(scaleAction);

  sn.cr = newCR;
  return sn;
}

// Resolve the display name for an imported monster, honoring three layers
// of override (highest priority first):
//   1. Per-instance:  m.nameOverride          (e.g. "Billy the Ankheg")
//   2. Per-group:     node.fields.groupNameOverrides[monster_id]
//                     (e.g. all Ankhegs in this encounter → "Null Maw")
//   3. Source:        m.snapshot.name         (the Workshop entry)
//
// `node` is optional — if omitted (older callers, NPC stat-skin path),
// we skip the group layer. The flavor letter + descriptor prefix
// ("D Drum-bellied — ") is always applied on top.
function _monsterDisplayName(m, node) {
  const sn = (m && m.snapshot) || {};
  let prefix = '';
  if (m && m.flav && m.flavorDesc) {
    prefix = m.flav + ' ' + m.flavorDesc + ' — ';
  } else if (m && m.flav) {
    prefix = m.flav + ' — ';
  }
  // Layer 1 — per-instance override
  if (m && m.nameOverride && m.nameOverride.trim()) {
    return prefix + m.nameOverride.trim();
  }
  // Layer 2 — per-group override (node-scoped)
  if (node && m && m.monster_id) {
    const map = node.fields && node.fields.groupNameOverrides;
    if (map && typeof map === 'object') {
      const gv = map[m.monster_id];
      if (gv && String(gv).trim()) {
        return prefix + String(gv).trim();
      }
    }
  }
  // Layer 3 — source snapshot name
  return prefix + (sn.name || 'Monster');
}
function _fmtMod(n) { return (n >= 0 ? '+' : '') + n; }

const _ABIL_KEYS = [
  { k: 'str', label: 'STR', full: 'Strength' },
  { k: 'dex', label: 'DEX', full: 'Dexterity' },
  { k: 'con', label: 'CON', full: 'Constitution' },
  { k: 'int', label: 'INT', full: 'Intelligence' },
  { k: 'wis', label: 'WIS', full: 'Wisdom' },
  { k: 'cha', label: 'CHA', full: 'Charisma' },
];

function renderAbilityGrid(m, idx) {
  const abs = (m.snapshot && m.snapshot.abilities) || {};
  return `<div class="node-mon-abilities">
    ${_ABIL_KEYS.map(({k, label}) => {
      const score = _scoreOf(abs[k] || abs[k.toUpperCase()] || abs[label] || 10);
      const mod = _modOf(score);
      return `<div class="node-mon-abil" data-peek-abil="${idx},${k}" title="Roll ${label} check (Shift = advantage, Alt = disadvantage)">
                <div class="abil-label">${label}</div>
                <div class="abil-score">${score}</div>
                <div class="abil-mod">${_fmtMod(mod)}</div>
              </div>`;
    }).join('')}
  </div>`;
}

function renderSaveRow(m, idx) {
  const sn = m.snapshot || {};
  const abs = sn.abilities || {};
  const saves = sn.saves || {};
  return `<div class="node-mon-saves">
    ${_ABIL_KEYS.map(({k, label}) => {
      const score = _scoreOf(abs[k] || abs[k.toUpperCase()] || abs[label] || 10);
      const baseMod = _modOf(score);
      // Saves can be keyed in lots of ways depending on Workshop's save shape
      const explicit = saves[k] != null ? saves[k]
                     : saves[k.toUpperCase()] != null ? saves[k.toUpperCase()]
                     : saves[label] != null ? saves[label]
                     : null;
      const proficient = explicit != null && explicit !== '';
      const bonus = proficient ? (parseInt(explicit) || baseMod) : baseMod;
      return `<button class="node-mon-save-btn ${proficient ? 'proficient' : ''}"
                      data-peek-save="${idx},${k},${bonus},${proficient ? 1 : 0}"
                      type="button" title="Roll ${label} saving throw (Shift = advantage, Alt = disadvantage)">
                ${label}
                <span class="save-bonus">${_fmtMod(bonus)}</span>
              </button>`;
    }).join('')}
  </div>`;
}

function renderHordeRow(m, idx) {
  return `<div class="node-mon-horde">
    <span>Horde save</span>
    <select data-peek-horde-stat="${idx}">
      ${['STR','DEX','CON','INT','WIS','CHA'].map(s =>
        `<option value="${s}"${s === 'DEX' ? ' selected' : ''}>${s}</option>`).join('')}
    </select>
    <span>DC</span>
    <input type="number" data-peek-horde-dc="${idx}" placeholder="—" min="1" max="30">
    <button class="horde-roll" data-peek-horde-roll="${idx}" type="button"
            title="Roll N saves (Shift = advantage, Alt = disadvantage)">🎲 Roll ×N</button>
  </div>`;
}

// One action → one or two roll buttons.
//   Attack  (has toHit)        → single button "🎲 <name>"  → b20RollMonsterAttack
//   Save    (has saveDC)       → single button "🎲 <name> (Save)" → b20RollMonsterSave
//   Other special                → no button (it's a passive trait)
// ── ACTION DESC PROSE PARSER ──────────────────────────────
// SRD entries encode save/damage abilities as freeform desc text rather
// than structured fields. The Workshop UI lets users add structured
// `saveDC` / `save_ability` / `damage` / `damageType` fields explicitly,
// but the bundled SRD library doesn't have those fields populated.
//
// This parser does best-effort extraction from prose. It handles common
// SRD shapes like:
//   "DC 10 DEX save or 3d8 cold damage (half on save). ..."
//   "DC 18 CON save or 16d8 poison damage, half on success."
//   "5d6 acid damage in a 30 ft. line, DC 13 DEX save for half"
//   "Each creature within 120 ft. ... must succeed DC 16 WIS or be frightened"
//
// Returns { saveDC?, saveAbility?, damage?, damageType?, range? } — any
// of which may be undefined. Caller decides whether the result is
// renderable.
const _DAMAGE_TYPES_RE = /\b(piercing|bludgeoning|slashing|fire|cold|lightning|acid|poison|necrotic|radiant|thunder|psychic|force)\b/i;
const _SAVE_RE         = /DC\s*(\d+)\s*(STR|DEX|CON|INT|WIS|CHA)/i;
const _DICE_RE         = /(\d+d\d+(?:\s*[+\-]\s*\d+)?)/;
const _RANGE_RE        = /(\d+\s*(?:ft\.?|feet))\s*(cone|line|radius|sphere|cube|cylinder)/i;

function parseAbilityProse(desc) {
  if (!desc || typeof desc !== 'string') return {};
  const out = {};
  const saveM = desc.match(_SAVE_RE);
  if (saveM) {
    out.saveDC      = parseInt(saveM[1]);
    out.saveAbility = saveM[2].toUpperCase();
  }
  // For damage, find the dice formula closest to a damage-type word.
  // Strategy: scan for damage-type word, then look for a dice formula in
  // the surrounding 60 chars. This avoids picking up unrelated dice
  // (e.g. recharge "1d6" which we never want as damage).
  const dmgTypeM = desc.match(_DAMAGE_TYPES_RE);
  if (dmgTypeM) {
    const idx = dmgTypeM.index;
    // Look 60 chars back from the damage type for a dice formula
    const window = desc.slice(Math.max(0, idx - 60), idx);
    const diceM = window.match(_DICE_RE);
    if (diceM) {
      out.damage     = diceM[1].replace(/\s+/g, '');
      out.damageType = dmgTypeM[1].toLowerCase();
    }
    // Look for an EXTRA (rider) damage, common in 5e attacks like
    // "plus 5 (1d10) lightning damage". Search the rest of the string
    // after the primary damage type. The "plus" keyword anchors us.
    const tail = desc.slice(idx + dmgTypeM[0].length);
    // Match "plus" + dice + (optional "fire") + "damage", or just the
    // dice + type + "damage" idiom.
    const extraM = tail.match(/plus[^.]*?(\d+d\d+(?:\s*[+\-]\s*\d+)?)[^.]*?\b(piercing|bludgeoning|slashing|fire|cold|lightning|acid|poison|necrotic|radiant|thunder|psychic|force)\b/i);
    if (extraM) {
      out.extra     = extraM[1].replace(/\s+/g, '');
      out.extraType = extraM[2].toLowerCase();
    }
  }
  const rangeM = desc.match(_RANGE_RE);
  if (rangeM) out.range = rangeM[1].replace(/\s+/g, ' ') + ' ' + rangeM[2].toLowerCase();
  return out;
}

// Resolve an ability's mechanics. Priority order:
//   1. Per-action override (a._override) — set via the canvas peek editor
//   2. Structured fields on the action (a.toHit, a.saveDC, a.damage, ...)
//   3. Prose-parsed values from a.desc
//
// Overrides let a DM patch a wrong damage formula, save DC, or damage
// type without leaving the canvas — useful when imported stat blocks
// have bad data baked in.
function resolveAbilityMechanics(a) {
  if (!a) return {};
  const ov = a._override || {};

  // v1.3.91 — Parse the same *effective* prose the override UI/VTT can display.
  // Some Workshop rows keep generated combat prose outside raw `a.desc`, and
  // an override description can itself contain the resolved damage modifier.
  // Looking only at a.desc meant the UI could visibly show "2d10 + 4" while
  // the mechanics resolver still had no numeric source with which to hydrate
  // a structured formula such as "2d10[force] + @mod".
  const effectiveDesc = (() => {
    const candidates = [
      ov.desc,
      a.desc,
      a.description,
      a.text,
      a.flavor,
      a.flavour,
      a.generatedDesc,
      a.generated_desc
    ];
    for (const v of candidates) {
      if (v !== undefined && v !== null && String(v).trim() !== '') return String(v);
    }
    return '';
  })();
  const parsed = parseAbilityProse(effectiveDesc);

  // v1.3.91 — Workshop formulas may contain Foundry-style @mod placeholders
  // (for example "2d10[force] + @mod") even though the generated 5e prose
  // already contains the resolved modifier ("15 (2d10 + 4) force damage").
  // Prefer the structured formula, because it can carry useful annotations such
  // as [force], but hydrate @mod from the prose-parsed numeric damage formula.
  const hydrateDamageMod = (formula, parsedFormula) => {
    if (formula == null || !/@mod\b/i.test(String(formula))) return formula;
    const pf = String(parsedFormula || '').replace(/\s+/g, '');
    const mm = pf.match(/\d+d\d+(?:\[[^\]]+\])?([+\-]\d+)\b/i);
    if (!mm) return formula;
    const signed = mm[1];
    const n = signed.charAt(0) === '+' ? signed.slice(1) : signed;
    return String(formula).replace(/@mod\b/gi, n);
  };
  // Helper: pick first non-empty value among override, structured, parsed.
  const pick = (ovV, structV, parsedV) => {
    if (ovV !== undefined && ovV !== null && ovV !== '') return ovV;
    if (structV !== undefined && structV !== null && structV !== '') return structV;
    return parsedV;
  };
  return {
    // Stage 36: overrideable display name (e.g. "Acid Spray" → "Gelatinous
    // Burst"). Falls back to the source action's name. Hidden flag is
    // exposed separately so renderers can suppress the button entirely.
    name:        pick(ov.name, a.name, 'Ability'),
    sourceName:  a.name || 'Ability',   // always the source — used by the override editor's title
    hidden:      !!ov.hidden,
    disableDesc: !!ov.disableDesc,
    desc:        ov.disableDesc ? '' : effectiveDesc,
    toHit:       pick(ov.toHit, a.toHit, undefined),
    attackType:  a.attackType,
    reach:       pick(ov.reach, a.reach, undefined),
    range:       pick(ov.range, a.range, parsed.range),
    saveDC:      pick(ov.saveDC, (a.saveDC ?? a.save_dc ?? a.dc), parsed.saveDC),
    saveAbility: pick(ov.saveAbility, (a.saveAbility || a.save_ability || a.save), parsed.saveAbility),
    damage:      hydrateDamageMod(pick(ov.damage, (a.damage || (a.damages && a.damages[0])), parsed.damage), parsed.damage),
    damageType:  pick(ov.damageType, (a.dmgType || a.damageType || (a.damageTypes && a.damageTypes[0])), parsed.damageType),
    // Extra (rider) damage — second damage instance applied alongside the
    // primary. Common in monsters with elemental riders (Young Blue
    // Dragon's claw + lightning, Hellhound's bite + fire, etc.).
    // Resolution order is the same as primary damage.
    extra:       pick(ov.extra,     (a.extra     || (a.damages     && a.damages[1])),     parsed.extra),
    extraType:   pick(ov.extraType, (a.extraType || a.extra_type || (a.damageTypes && a.damageTypes[1])), parsed.extraType),
  };
}


// v1.3.35 — per-instance override editor: bloodied/swarm damage overrides
// must be read from action._override first. The v1.3.31 display/roll path
// was checking only source action fields, so Apply could persist normal
// damage overrides while leaving the bloodied chip stuck on the original
// Workshop value.
function actionBloodiedDamage(a) {
  if (!a || typeof a !== 'object') return '';
  const ov = a._override || {};
  return ov.bloodiedDamage || ov.bloodied_damage || ov.reducedDamage || ov.reduced_damage || ov.damage_bloodied || ov.halfHpDamage ||
         a.bloodiedDamage || a.bloodied_damage || a.reducedDamage || a.reduced_damage || a.damage_bloodied || a.halfHpDamage || '';
}
function actionBloodiedDamageType(a) {
  if (!a || typeof a !== 'object') return '';
  const ov = a._override || {};
  return ov.bloodiedDamageType || ov.bloodied_damage_type || ov.reducedDamageType || ov.reduced_damage_type || ov.damageType || ov.dmgType || ov.damage_type ||
         a.bloodiedDamageType || a.bloodied_damage_type || a.reducedDamageType || a.reduced_damage_type || a.damageType || a.dmgType || a.damage_type || '';
}
function actionDamageThreshold(a) {
  const ov = (a && a._override) || {};
  const raw = (ov.damageThreshold ?? ov.damage_threshold ?? ov.bloodiedThreshold ?? ov.bloodied_threshold ?? ov.hpThreshold ?? ov.hp_threshold ??
               (a && (a.damageThreshold ?? a.damage_threshold ?? a.bloodiedThreshold ?? a.bloodied_threshold ?? a.hpThreshold ?? a.hp_threshold))) ?? 0.5;
  if (typeof raw === 'string') {
    const t = raw.trim();
    if (t.endsWith('%')) {
      const n = parseFloat(t);
      return Number.isFinite(n) ? Math.max(0, Math.min(1, n / 100)) : 0.5;
    }
    const n = parseFloat(t);
    if (Number.isFinite(n)) return n > 1 ? Math.max(0, Math.min(1, n / 100)) : Math.max(0, Math.min(1, n));
  }
  const n = Number(raw);
  return Number.isFinite(n) ? (n > 1 ? Math.max(0, Math.min(1, n / 100)) : Math.max(0, Math.min(1, n))) : 0.5;
}
function monsterIsAtActionThreshold(imported, action) {
  if (!imported) return false;
  const sn = imported.snapshot || {};
  const maxHp = parseInt(sn.hp) || 0;
  if (!maxHp) return false;
  const curHp = (typeof imported.hp_current === 'number') ? imported.hp_current : maxHp;
  return curHp <= maxHp * actionDamageThreshold(action);
}
function actionBloodiedLabel(action) {
  const threshold = Math.round(actionDamageThreshold(action) * 100);
  return threshold === 50 ? 'bloodied' : `≤${threshold}% HP`;
}
function resolveAbilityMechanicsForMonster(action, imported) {
  const r = resolveAbilityMechanics(action);
  const bd = actionBloodiedDamage(action);
  if (bd && monsterIsAtActionThreshold(imported, action)) {
    return {
      ...r,
      damage: bd,
      damageType: actionBloodiedDamageType(action) || r.damageType,
      _bloodiedActive: true,
      _baseDamage: r.damage,
      _bloodiedDamage: bd,
      _bloodiedLabel: actionBloodiedLabel(action)
    };
  }
  if (bd) {
    return { ...r, _bloodiedDamage: bd, _bloodiedLabel: actionBloodiedLabel(action) };
  }
  return r;
}

function renderActionButton(a, monIdx, actIdx, opts) {
  if (!a || !a.name) return '';
  const m = resolveAbilityMechanicsForMonster(a, opts && opts.monster);
  // Stage 36: hidden actions (e.g. a re-skinned Ankheg that doesn't bite)
  // disappear from the action row entirely. The instance's "+ N hidden"
  // pill (when m._showHidden is set) re-reveals them in greyed form so
  // the DM can un-hide via the override editor.
  const showHidden = !!(opts && opts.showHidden);
  if (m.hidden && !showHidden) return '';
  const isAttack = !!(m.toHit || m.toHit === 0);
  // Renderable as save-or-damage if we got either a saveDC or a damage roll.
  const isSave   = !!(m.saveDC || m.damage);
  if (!isAttack && !isSave) return '';   // truly passive — no roll button
  const cls = (isSave && !isAttack) ? 'node-mon-roll-btn save' : 'node-mon-roll-btn';
  // Append range if known and not already in the name (helps DM situate the AoE)
  const displayActionName = (a._workshopActionPrefix || '') + m.name;
  const rangeChip = (m.range && !displayActionName.includes('ft')) ? ` <span style="opacity:0.7;font-size:0.75em;">[${escHtml(m.range)}]</span>` : '';
  const baseChip = m.damage ? `${escHtml(m.damage)}${m.damageType ? ' ' + escHtml(m.damageType) : ''}` : '';
  const bloodType = m._bloodiedDamage ? (actionBloodiedDamageType(a) || m.damageType || '') : '';
  const bloodChip = m._bloodiedDamage ? `${escHtml(m._bloodiedDamage)}${bloodType ? ' ' + escHtml(bloodType) : ''}` : '';
  const mechChip = m._bloodiedDamage
    ? ` <span class="node-mon-damage-chip ${m._bloodiedActive ? 'bloodied-active' : 'bloodied-pending'}">${m._bloodiedActive ? '🩸 ' : ''}${baseChip || 'damage'} → ${bloodChip} ${escHtml(m._bloodiedLabel || 'bloodied')}</span>`
    : (m.damage ? ` <span class="node-mon-damage-chip">(${baseChip})</span>` : '');
  const hasOverride = !!(a._override && Object.keys(a._override).some(k => a._override[k] !== '' && a._override[k] != null && a._override[k] !== false));
  const overrideClasses = [
    hasOverride ? 'has-override' : '',
    m.hidden    ? 'is-hidden'    : '',  // greyed when shown via show-hidden toggle
  ].filter(Boolean).join(' ');
  // Show source name as small struck-through ghost when the name has
  // been overridden — same pattern as group-name skinning in Stage 32.
  const nameGhost = (a._override && a._override.name && a._override.name !== a.name)
    ? `<span class="node-mon-roll-source" title="Source action name">${escHtml(a.name)}</span>`
    : '';
  return `<span class="node-mon-roll-wrap${overrideClasses ? ' ' + overrideClasses : ''}">
    <button class="${cls}" data-mon-roll="${monIdx}-${actIdx}" type="button"
            title="Roll ${escAttr(displayActionName)}${isAttack ? ' (Shift = advantage, Alt = disadvantage)' : ''}${hasOverride ? ' — has override' : ''}${m.hidden ? ' — hidden, click ✎ to restore' : ''}">
            <span class="roll-icon">🎲</span>${escHtml(displayActionName)}${rangeChip}${(typeof mechChip !== "undefined" ? mechChip : "")}
    </button>
    ${nameGhost}
    <button class="node-mon-edit-btn" data-mon-edit="${monIdx}-${actIdx}-action" type="button"
            title="Override action values">✎</button>
  </span>`;
}

// Render special-ability buttons (Death Burst, Frightful Presence, etc.)
// Only ones with discoverable mechanics (saveDC or damage) become buttons —
// pure flavor traits like "False Appearance" or "Amphibious" are skipped.
// Returned in their own `node-mon-triggers` row, visually distinct from
// the on-turn actions.
function renderTriggerButtons(specials, monIdx, opts) {
  if (!Array.isArray(specials) || !specials.length) return '';
  const showHidden = !!(opts && opts.showHidden);
  const items = [];
  specials.forEach((s, sIdx) => {
    if (!s || !s.name) return;
    const m = resolveAbilityMechanicsForMonster(s, opts && opts.monster);
    if (m.hidden && !showHidden) return;
    const isSave = !!(m.saveDC || m.damage);
    if (!isSave) return;
    const rangeChip = m.range ? ` <span style="opacity:0.7;font-size:0.75em;">[${escHtml(m.range)}]</span>` : '';
    const hasOverride = !!(s._override && Object.keys(s._override).some(k => s._override[k] !== '' && s._override[k] != null && s._override[k] !== false));
    const overrideClasses = [
      hasOverride ? 'has-override' : '',
      m.hidden    ? 'is-hidden'    : '',
    ].filter(Boolean).join(' ');
    const nameGhost = (s._override && s._override.name && s._override.name !== s.name)
      ? `<span class="node-mon-roll-source" title="Source trigger name">${escHtml(s.name)}</span>`
      : '';
    items.push(`<span class="node-mon-roll-wrap${overrideClasses ? ' ' + overrideClasses : ''}">
      <button class="node-mon-roll-btn save" data-mon-trigger="${monIdx}-${sIdx}" type="button"
              title="Trigger ${escAttr(m.name)}${hasOverride ? ' — has override' : ''}${m.hidden ? ' — hidden, click ✎ to restore' : ''}">
              <span class="roll-icon">⚡</span>${escHtml(m.name)}${rangeChip}
      </button>
      ${nameGhost}
      <button class="node-mon-edit-btn" data-mon-edit="${monIdx}-${sIdx}-trigger" type="button"
              title="Override trigger values">✎</button>
    </span>`);
  });
  if (!items.length) return '';
  return `<div class="node-mon-actions" style="margin-top:4px;border-top:1px dashed rgba(184,134,11,0.15);padding-top:5px;">
    <span style="font-family:'JetBrains Mono',monospace;font-size:0.6rem;letter-spacing:0.1em;text-transform:uppercase;color:var(--steel-pale);margin-right:4px;">Triggers</span>
    ${items.join('')}
  </div>`;
}

// Stage 46: Render spell buttons for an encounter monster card. Reads
// snapshot.spells (the [{spell_id, usage}] array attached in the
// Workshop), resolves each ref against the in-memory compendium cache,
// and emits a row of clickable buttons grouped by level. If the
// compendium isn't loaded yet, kicks off a fetch and shows a tiny
// "loading" placeholder which the next render will replace.
function renderSpellButtons(snapshot, monIdx) {
  if (!snapshot || !Array.isArray(snapshot.spells) || !snapshot.spells.length) return '';
  if (!_spellCache) {
    ensureSpellCacheForSnapshot(snapshot, refreshAllSpellBearingNodes);
    return `<div class="node-mon-actions" style="margin-top:4px;border-top:1px dashed rgba(168,196,255,0.18);padding-top:5px;">
      <span style="font-family:'JetBrains Mono',monospace;font-size:0.6rem;letter-spacing:0.1em;text-transform:uppercase;color:rgba(168,196,255,0.6);">🪄 Loading ${snapshot.spells.length} spell${snapshot.spells.length === 1 ? '' : 's'}…</span>
    </div>`;
  }
  const attached = snapshot.spells.map(ref => ({ ref, spell: _spellByRef(ref) }));
  const visible = attached.filter(a => a.spell);
  if (!visible.length) {
    return `<div class="node-mon-actions" style="margin-top:4px;border-top:1px dashed rgba(220,90,90,0.3);padding-top:5px;">
      <span style="font-family:'JetBrains Mono',monospace;font-size:0.6rem;color:rgba(220,140,140,0.85);">🪄 ${snapshot.spells.length} spell ref${snapshot.spells.length === 1 ? '' : 's'} not in compendium</span>
    </div>`;
  }
  const byLevel = {};
  visible.forEach(a => {
    const lvl = a.spell.level || 0;
    (byLevel[lvl] = byLevel[lvl] || []).push(a);
  });
  const sortedLevels = Object.keys(byLevel).map(Number).sort((a, b) => a - b);
  const items = sortedLevels.map(lvl => {
    const group = byLevel[lvl].slice().sort((a, b) =>
      String(a.spell.name).localeCompare(String(b.spell.name)));
    const lvlLabel = lvl === 0 ? 'C' : lvl + (['st','nd','rd'][lvl-1] || 'th');
    const buttons = group.map(a => {
      const refIdx = snapshot.spells.findIndex(r =>
        String(r.spell_id) === String(a.ref.spell_id));
      const usageChip = a.ref.usage
        ? ` <span style="opacity:0.7;font-size:0.75em;">(${escHtml(a.ref.usage)})</span>` : '';
      const hasMechanics = !!(a.spell.damage || a.spell.save_ability || a.spell.attack_type === 'msak' || a.spell.attack_type === 'rsak');
      const cls = 'node-mon-roll-btn spell' + (hasMechanics ? '' : ' utility');
      const titleParts = [
        'Cast ' + a.spell.name,
        a.spell.range ? 'Range: ' + a.spell.range : '',
        a.ref.usage ? 'Usage: ' + a.ref.usage : '',
        hasMechanics ? '(Shift = advantage, Alt = disadvantage)' : '',
      ].filter(Boolean).join(' · ');
      return `<button class="${cls}" data-mon-spell="${monIdx}-${refIdx}" type="button"
                      title="${escAttr(titleParts)}">
        <span class="roll-icon">🪄</span>${escHtml(a.spell.name)}${usageChip}
      </button>`;
    }).join('');
    return `<span class="node-mon-spell-level"
                  style="display:inline-flex;align-items:center;gap:4px;margin-right:8px;flex-wrap:wrap;">
              <span style="font-family:'JetBrains Mono',monospace;font-size:0.55rem;letter-spacing:0.08em;color:rgba(168,196,255,0.75);text-transform:uppercase;">${lvlLabel}</span>
              ${buttons}
            </span>`;
  }).join('');
  return `<div class="node-mon-actions" data-spell-row="${monIdx}"
               style="margin-top:4px;border-top:1px dashed rgba(168,196,255,0.18);padding-top:5px;">
    <span style="font-family:'JetBrains Mono',monospace;font-size:0.6rem;letter-spacing:0.1em;text-transform:uppercase;color:rgba(168,196,255,0.85);margin-right:6px;">🪄 Spells</span>
    ${items}
  </div>`;
}

// Once the spell cache loads, re-render every visible node that has
// spell-bearing snapshots so the loading placeholders get replaced.
// Used as the onReady callback by ensureSpellCacheForSnapshot.
function refreshAllSpellBearingNodes() {
  if (typeof state === 'undefined' || !state || !state.nodes) return;
  state.nodes.forEach(n => {
    if (!n.fields) return;
    let needs = false;
    if (n.type === 'encounter' && Array.isArray(n.fields.monsters)) {
      needs = n.fields.monsters.some(m =>
        m && m.snapshot && Array.isArray(m.snapshot.spells) && m.snapshot.spells.length);
    } else if (n.type === 'npc') {
      const sn = n.fields.skin && n.fields.skin.snapshot;
      needs = !!(sn && Array.isArray(sn.spells) && sn.spells.length);
    }
    if (needs) refreshNodeFace(n);
  });
}
// Wires: action-button rolls, peek toggle, HP edit, multiplier stepper,
// ability/save click rolls, and the horde-save roll button.
// ── TABLE NODE WIRING ─────────────────────────────────────
// Cell input → write back to node.table on change; auto-save kicks in
// 600ms after the last change. Add/remove rows and columns mutate
// node.table and re-render the table region inside whatever host
// element the table is currently mounted in (canvas card, focus tile,
// or search detail). Paste handler accepts HTML <table> from Google
// Docs / Excel and TSV from spreadsheets.
// ── TABLE CELL OVERFLOW POPOVER (Stage 35) ───────────────
// When a table cell input has focus AND its text overflows the visible
// cell width, show a floating popover with the full content. Read-only
// — editing still happens in the cell input itself, but the popover
// updates live as the user types so they can see the full string.
//
// One global popover element (#table-cell-popover) is reused across all
// cells; it gets repositioned and refilled on each focus.
const _tablePopover = {
  el: null,
  inp: null,    // currently-tracked input
  get el_() {
    if (!this.el) this.el = document.getElementById('table-cell-popover');
    return this.el;
  },
  // Detect overflow — input's scrollWidth exceeds clientWidth when text
  // is wider than the visible area. Use a small fudge factor (2px) to
  // avoid false positives from sub-pixel layout differences.
  _isOverflowing(inp) {
    if (!inp) return false;
    return inp.scrollWidth > inp.clientWidth + 2;
  },
  show(inp) {
    const popEl = this.el_;
    if (!popEl || !inp) return;
    if (!this._isOverflowing(inp)) { this.hide(); return; }
    popEl.textContent = inp.value || '';
    this.position(inp);
    popEl.classList.add('open');
    popEl.setAttribute('aria-hidden', 'false');
    this.inp = inp;
  },
  // Reposition above the input when there's room, below when not.
  position(inp) {
    const popEl = this.el_;
    if (!popEl || !inp) return;
    // Make popover measurable while keeping it visually hidden until
    // we've placed it. Easiest: set visibility:hidden + display:block
    // momentarily.
    const wasOpen = popEl.classList.contains('open');
    popEl.style.visibility = 'hidden';
    popEl.classList.add('open');
    const inpRect = inp.getBoundingClientRect();
    const popRect = popEl.getBoundingClientRect();
    const margin = 8;
    const spaceAbove = inpRect.top;
    const spaceBelow = window.innerHeight - inpRect.bottom;
    let top, isBelow;
    if (spaceAbove >= popRect.height + margin || spaceAbove >= spaceBelow) {
      // Place above
      top = inpRect.top - popRect.height - 8;
      isBelow = false;
    } else {
      // Not enough room above — place below
      top = inpRect.bottom + 8;
      isBelow = true;
    }
    // Horizontal: align left edge with cell left, but clamp to viewport
    let left = inpRect.left;
    const maxLeft = window.innerWidth - popRect.width - margin;
    if (left > maxLeft) left = maxLeft;
    if (left < margin) left = margin;
    popEl.style.top  = top  + 'px';
    popEl.style.left = left + 'px';
    popEl.classList.toggle('below', isBelow);
    popEl.style.visibility = '';
    if (!wasOpen) popEl.classList.remove('open');
  },
  update(inp) {
    if (!this.inp || this.inp !== inp) return;
    const popEl = this.el_;
    if (!popEl) return;
    if (!this._isOverflowing(inp)) { this.hide(); return; }
    popEl.textContent = inp.value || '';
    // Re-position in case content height changed
    this.position(inp);
  },
  hide() {
    const popEl = this.el_;
    if (!popEl) return;
    popEl.classList.remove('open', 'below');
    popEl.setAttribute('aria-hidden', 'true');
    this.inp = null;
  }
};

// Hide popover on scroll / resize / Esc — anything that could displace
// the anchor cell.
window.addEventListener('scroll', () => _tablePopover.hide(), true);
window.addEventListener('resize', () => _tablePopover.hide());

// v1.3.63: Name Forge tab navigation. Tabs switch modes without rewriting seed input or collection data.
document.querySelectorAll('.name-forge-tab').forEach(btn => {
  btn.addEventListener('click', () => {
    const tab = btn.dataset.nfTab || 'seed';
    setNameForgeTab(tab);
    if (tab !== 'collections') generateNameForgeResults();
  });
});


['nf-mode','nf-culture','nf-style','nf-type','nf-tone','nf-count','nf-pasted'].forEach(id => {
  const el = document.getElementById(id);
  if (!el) return;
  const evt = (id === 'nf-pasted' || id === 'nf-count') ? 'input' : 'change';
  el.addEventListener(evt, () => {
    if (id === 'nf-mode') updateNameForgeModeUi();
    if (id === 'nf-style') {
      nameForgeFetchedRoots = [];
      nameForgePinnedRoots = new Set();
      renderNameForgeRootChips();
      const status = document.getElementById('name-forge-root-status');
      if (status) { status.className = ''; status.textContent = 'Style changed. Fetch translations again for this language/style.'; }
    }
    generateNameForgeResults();
  });
});

var nfCollectionSelect = document.getElementById('nf-collection-select');
if (nfCollectionSelect) nfCollectionSelect.addEventListener('change', () => renderNameForgeCollections(nfCollectionSelect.value));

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && _tablePopover.inp) {
    _tablePopover.hide();
    // Eat the Escape so other handlers (focus-mode exit, side-panel
    // close, etc.) don't also fire — user can press Esc a second time
    // for the next layer of dismissal.
    e.stopPropagation();
  }
}, true);   // capture phase: run before other Escape handlers

function wireTableNode(nodeEl, node) {
  const def = BLOCK_TYPES[node.type];
  if (!def || !def.isTable) return;
  if (!node.table) node.table = JSON.parse(JSON.stringify(def.defaultTable));

  // Rebuild the table region. On the canvas, use refreshNodeFace which
  // rebuilds the whole node face (so dimensions adjust). In a focus tile
  // or search detail, replace just the .node-table-wrap so the surrounding
  // tile/detail layout stays put.
  const rebuildIn = (host) => {
    if (host === node.el) {
      // Canvas card — full-face rebuild handles size and re-wires everything
      markDirty();
      refreshNodeFace(node);
      return;
    }
    if (!host) return;
    const wrap = host.querySelector(`.node-table-wrap[data-node-id="${node.id}"]`);
    if (!wrap) { markDirty(); return; }
    const fresh = document.createElement('div');
    fresh.innerHTML = renderTableNodeBodyHtml(node);
    const newWrap = fresh.firstElementChild;
    if (newWrap && wrap.parentNode) {
      wrap.parentNode.replaceChild(newWrap, wrap);
    }
    markDirty();
    // Re-wire the new DOM
    wireTableNode(host, node);
  };

  // Idempotent rewire — clone-replace inputs and buttons (same pattern
  // we use for monster cards). Otherwise multiple re-renders stack
  // listeners on the same DOM elements.
  const stripSelectors = [
    'input.node-table-input',
    'button[data-table-rowdel]',
    'button[data-table-coldel]',
    'button[data-table-addrow]',
    'button[data-table-addcol]',
    'button[data-table-roll]',
    'button[data-table-cell-dice]',
  ];
  stripSelectors.forEach(sel => {
    nodeEl.querySelectorAll(sel).forEach(el => {
      const fresh = el.cloneNode(true);
      el.parentNode.replaceChild(fresh, el);
    });
  });

  // Cell input changes — write to node.table
  nodeEl.querySelectorAll('input.node-table-input').forEach(inp => {
    inp.addEventListener('input', () => {
      const ref = inp.dataset.tableCell;     // "<id>|h|<ci>" or "<id>|r|<ri>|<ci>"
      if (!ref) return;
      const parts = ref.split('|');
      if (parts[1] === 'h') {
        const ci = parseInt(parts[2]);
        node.table.headers[ci] = inp.value;
      } else if (parts[1] === 'r') {
        const ri = parseInt(parts[2]);
        const ci = parseInt(parts[3]);
        if (!node.table.rows[ri]) node.table.rows[ri] = [];
        node.table.rows[ri][ci] = inp.value;
      }
      // Stage 35: keep the native title tooltip in sync as content grows
      inp.title = inp.value;
      // Stage 35: keep the custom popover content current as user types
      _tablePopover.update(inp);
      markDirty();
    });
    // Don't let the canvas eat clicks/mousedowns inside the input
    inp.addEventListener('mousedown', e => e.stopPropagation());
    inp.addEventListener('click',     e => e.stopPropagation());
    // Stage 35: focus → show overflow popover (if content exceeds cell width)
    inp.addEventListener('focus', () => _tablePopover.show(inp));
    inp.addEventListener('blur',  () => _tablePopover.hide());
  });

  // + row
  const addRowBtn = nodeEl.querySelector('button[data-table-addrow]');
  if (addRowBtn) {
    addRowBtn.addEventListener('click', e => {
      e.stopPropagation();
      const cols = node.table.headers.length || 1;
      node.table.rows.push(new Array(cols).fill(''));
      rebuildIn(nodeEl);
    });
  }
  // + col
  const addColBtn = nodeEl.querySelector('button[data-table-addcol]');
  if (addColBtn) {
    addColBtn.addEventListener('click', e => {
      e.stopPropagation();
      node.table.headers.push('');
      node.table.rows.forEach(r => r.push(''));
      rebuildIn(nodeEl);
    });
  }
  // row delete
  nodeEl.querySelectorAll('button[data-table-rowdel]').forEach(btn => {
    btn.addEventListener('click', e => {
      e.stopPropagation();
      const ref = btn.dataset.tableRowdel;
      if (!ref) return;
      const ri = parseInt(ref.split('|')[1]);
      if (Number.isNaN(ri)) return;
      if (node.table.rows.length <= 1) {
        // Don't let the table go to zero body rows — replace with empties
        node.table.rows[ri] = node.table.headers.map(() => '');
      } else {
        node.table.rows.splice(ri, 1);
      }
      rebuildIn(nodeEl);
    });
  });
  // col delete
  nodeEl.querySelectorAll('button[data-table-coldel]').forEach(btn => {
    btn.addEventListener('click', e => {
      e.stopPropagation();
      const ref = btn.dataset.tableColdel;
      if (!ref) return;
      const ci = parseInt(ref.split('|')[1]);
      if (Number.isNaN(ci)) return;
      if (node.table.headers.length <= 1) {
        // Same — don't go to zero columns
        node.table.headers = [''];
        node.table.rows = node.table.rows.map(() => ['']);
      } else {
        node.table.headers.splice(ci, 1);
        node.table.rows.forEach(r => r.splice(ci, 1));
      }
      rebuildIn(nodeEl);
    });
  });

  // Roll-table: 🎲 Roll button (only present when detectRollTable returned true)
  const rollBtn = nodeEl.querySelector(`button[data-table-roll="${node.id}"]`);
  if (rollBtn) {
    rollBtn.addEventListener('click', e => {
      e.stopPropagation();
      const die = parseInt(rollBtn.dataset.die) || 20;
      const adv = _advFromEvent ? _advFromEvent(e) : 'normal';
      // Roll the die. If adv/dis, take best/worst of two.
      const r1 = 1 + Math.floor(Math.random() * die);
      let result = r1;
      if (adv === 'advantage') {
        const r2 = 1 + Math.floor(Math.random() * die);
        result = Math.max(r1, r2);
      } else if (adv === 'disadvantage') {
        const r2 = 1 + Math.floor(Math.random() * die);
        result = Math.min(r1, r2);
      }
      // Find the matching row by its data-roll-range attr
      const rows = nodeEl.querySelectorAll(`tr[data-table-row^="${node.id}|"]`);
      let pickedRow = null;
      let pickedRi = null;
      rows.forEach(tr => {
        const range = tr.dataset.rollRange;
        if (!range) return;
        const [lo, hi] = range.split('-').map(n => parseInt(n));
        if (result >= lo && result <= hi) {
          pickedRow = tr;
          pickedRi = parseInt(tr.dataset.tableRow.split('|')[1]);
        }
      });
      // Highlight the picked row (if any) and clear prior highlights
      nodeEl.querySelectorAll('tr.roll-result').forEach(t => t.classList.remove('roll-result'));
      if (pickedRow) {
        pickedRow.classList.add('roll-result');
        pickedRow.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }
      // Dispatch the roll to Beyond20 for visibility in the chat
      // (Reuses the trap-damage shape since it's a generic labeled roll
      // with a fixed value — no to-hit, no save target.)
      if (typeof b20RollGeneric === 'function') {
        b20RollGeneric(node.title || 'Roll Table', `1d${die}`, '', adv);
      } else if (typeof window.Beyond20 !== 'undefined') {
        // Fallback no-op
      }
    });
  }

  // Cell-level dice — fire the formula stored on the button
  nodeEl.querySelectorAll('button[data-table-cell-dice]').forEach(btn => {
    btn.addEventListener('click', e => {
      e.stopPropagation();
      e.preventDefault();
      const formula = btn.dataset.formula;
      if (!formula) return;
      const adv = _advFromEvent ? _advFromEvent(e) : 'normal';
      // Use the existing trap-damage dispatcher — it's the closest match
      // for "labeled, generic damage formula". Display name is the
      // table's title plus the row index for context.
      const ref = btn.dataset.tableCellDice;     // "<id>|<ri>|<ci>"
      const parts = ref ? ref.split('|') : [];
      const ri = parts[1];
      const label = (node.title || 'Table') + (ri != null ? ` · row ${parseInt(ri) + 1}` : '');
      if (typeof b20RollTrapDamage === 'function') {
        b20RollTrapDamage(label, formula, '');
      }
    });
  });

  // Paste handler — listen on the wrapper for paste events. Prefer the
  // HTML-flavored payload (Google Docs and Excel both put one there), fall
  // back to plain-text TSV. Replaces the whole table contents.
  const wrap = nodeEl.querySelector(`.node-table-wrap[data-node-id="${node.id}"]`);
  if (wrap) {
    wrap.addEventListener('paste', e => {
      const cd = e.clipboardData || window.clipboardData;
      if (!cd) return;
      const html = cd.getData('text/html');
      const text = cd.getData('text/plain');
      const parsed = parseTablePaste(html, text);
      if (!parsed) return;     // not a table paste — let default handler run
      e.preventDefault();
      // Confirm if there's existing content
      const hasContent = (node.table.headers || []).some(h => h && h.trim()) ||
                         (node.table.rows || []).some(r => (r || []).some(c => c && String(c).trim()));
      if (hasContent && !confirm('Replace the existing table with the pasted data?')) {
        return;
      }
      node.table.headers = parsed.headers;
      node.table.rows    = parsed.rows;
      rebuildIn(nodeEl);
    });
  }
}

// Parse a paste payload into { headers, rows }. HTML-first (Google Docs
// pastes a real <table>), fallback to TSV. Returns null when neither
// looks like a table — caller lets the default paste run.
function parseTablePaste(html, text) {
  // 1) Try HTML parser
  if (html && html.toLowerCase().includes('<table')) {
    try {
      const doc = new DOMParser().parseFromString(html, 'text/html');
      const tableEl = doc.querySelector('table');
      if (tableEl) {
        const allRows = Array.from(tableEl.querySelectorAll('tr'))
          .map(tr => Array.from(tr.querySelectorAll('th, td'))
            .map(td => (td.textContent || '').replace(/\s+/g, ' ').trim()));
        if (allRows.length >= 1) {
          // First row → headers, remainder → body. If only one row, treat
          // it as headers with an empty body.
          const headers = allRows[0];
          const rows    = allRows.slice(1);
          if (!rows.length) rows.push(headers.map(() => ''));
          // Normalize row widths to header width
          const w = headers.length;
          rows.forEach(r => {
            while (r.length < w) r.push('');
            r.length = w;
          });
          return { headers, rows };
        }
      }
    } catch (e) { /* fall through */ }
  }
  // 2) TSV fallback — Excel and most spreadsheet exports separate cells
  // with TABs and rows with newlines.
  if (text && text.indexOf('\t') >= 0) {
    const lines = text.split(/\r?\n/).filter(l => l.length);
    if (lines.length >= 1) {
      const allRows = lines.map(l => l.split('\t').map(s => s.trim()));
      const headers = allRows[0];
      const rows    = allRows.slice(1);
      if (!rows.length) rows.push(headers.map(() => ''));
      const w = headers.length;
      rows.forEach(r => {
        while (r.length < w) r.push('');
        r.length = w;
      });
      return { headers, rows };
    }
  }
  return null;
}

function wireMonsterRollClicks(nodeEl, node) {
  if (node.type !== 'encounter') return;
  // While Encounter Focus is open, do not wake/rebind the hidden canvas card.
  // The focused body is wired separately against the same node model.
  if (inEncounterFocusMode && encounterFocusState && node.id === encounterFocusState.nodeId && nodeEl === node.el) return;

  // Per-monster peek expansion currently lives in transient `m._peekOpen`,
  // and per-monster HP/mult edits also reside on the imported entry. None
  // of these are persisted in the canvas serialization (they're considered
  // play-state, not authoring data) — they only survive within the page session.

  // Make wiring idempotent: if this function ran on the same DOM before,
  // each interactive button accumulated a click listener pointing at a
  // STALE closure (older `monsters` array, older state). Two handlers on
  // a peek/deact button each flip the same boolean, cancelling out — so
  // the button appears dead. Replace each button with a fresh clone (no
  // listeners) before binding new handlers.
  //
  // The selector list covers every button this function attaches to.
  const stripSelectors = [
    'button[data-mon-roll]',
    'button[data-mon-trigger]',
    'button[data-mon-edit]',
    'button[data-peek-toggle]',
    'button[data-peek-deact]',
    'button[data-mon-balance]',
    'button[data-mon-initiative]',
    'button[data-flavor-fill-group]',
    'button[data-flavor-reroll]',
    'button[data-mon-hp-adjust]',
    'button[data-mon-instance-add]',
    'button[data-mon-instance-remove]',
    'button[data-mon-roll-horde]',
    'button[data-ov-action]',
    // Peek-body rollables — these accumulate listeners across re-renders too.
    // data-peek-abil sits on a <div>, not a <button>; the others are buttons.
    '[data-peek-abil]',
    'button[data-peek-save]',
    'button[data-peek-horde-roll]',
    // Per-monster CR scaler dropdown — change-listener accumulator
    'select[data-mon-cr-select]',
    // Per-instance name override — click-to-edit
    'span[data-mon-name-edit]',
    // Encounter difficulty bar's override-party button
    'button[data-encounter-party]',
    // HP bar (Stage 29): ticks, undo, and the input itself — all need
    // listener-stripping or rebound listeners stack on every re-render.
    'button[data-hp-tick]',
    'button[data-hp-undo]',
    'input[data-peek-hp]',
    // Statblock readout button (Stage 30): one per group header + one per
    // singleton card.
    'button[data-mon-readout]',
    // Group-name click-to-edit (Stage 32) — inline rename for all
    // instances of a stat block in this encounter.
    'span[data-group-name-edit]',
    // Show-hidden toggle (Stage 36): pill that reveals greyed action
    // buttons so the DM can un-hide them via the override editor.
    'button[data-show-hidden]',
    // Stage 46: spell buttons on encounter monster cards.
    'button[data-mon-spell]',
  ];
  stripSelectors.forEach(sel => {
    nodeEl.querySelectorAll(sel).forEach(btn => {
      const fresh = btn.cloneNode(true);
      btn.parentNode.replaceChild(fresh, btn);
    });
  });

  const monsters = (node.fields && node.fields.monsters) || [];

  nodeEl.querySelectorAll('button[data-mon-initiative]').forEach(btn => {
    btn.addEventListener('click', e => {
      e.stopPropagation();
      const monster = monsters[Number(btn.dataset.monInitiative)];
      if (monster) dispatchMonsterInitiative(ecbResolvedMonster(monster,node), _advFromEvent(e), node);
    });
  });

  // Action attack / save-or-damage buttons (existing)
  nodeEl.querySelectorAll('button[data-mon-roll]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const [monIdx, actIdx] = btn.dataset.monRoll.split('-').map(n => parseInt(n));
      const m = monsters[monIdx];
      if (!m) return;
      const a = getWorkshopRenderableActions(m.snapshot || {})[actIdx];
      if (!a) return;
      dispatchMonsterRoll(m, a, _advFromEvent(e), node);
    });
  });

  // Trigger buttons (special_abilities — Death Burst, etc.). They share
  // the same dispatch path as actions; the only difference is which array
  // we pull from on the snapshot.
  nodeEl.querySelectorAll('button[data-mon-trigger]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const [monIdx, sIdx] = btn.dataset.monTrigger.split('-').map(n => parseInt(n));
      const m = monsters[monIdx];
      if (!m) return;
      const sn = m.snapshot || {};
      const specials = sn.special_abilities || sn.special || [];
      const s = specials[sIdx];
      if (!s) return;
      dispatchMonsterRoll(m, s, _advFromEvent(e), node);
    });
  });

  // Stage 46: spell buttons. data-mon-spell="<monIdx>-<refIdx>" where
  // refIdx is the position in m.snapshot.spells (the [{spell_id, usage}]
  // array attached in the Workshop). The dispatcher looks up the
  // compendium row by id and fires the appropriate B20 card shape.
  nodeEl.querySelectorAll('button[data-mon-spell]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const [monIdx, refIdx] = btn.dataset.monSpell.split('-').map(n => parseInt(n));
      const m = monsters[monIdx];
      if (!m || !m.snapshot || !Array.isArray(m.snapshot.spells)) return;
      const ref = m.snapshot.spells[refIdx];
      if (!ref) return;
      dispatchMonsterSpell(m, ref, _advFromEvent(e), node);
    });
  });

  // ── ✎ EDIT — open the override editor for an action or trigger ──
  // Toggle behavior: clicking ✎ on the same action that's already being
  // edited closes the editor. Clicking on a different action switches
  // the editor to that action.
  nodeEl.querySelectorAll('button[data-mon-edit]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const parts = btn.dataset.monEdit.split('-');
      const monIdx = parseInt(parts[0]);
      const i      = parseInt(parts[1]);
      const kind   = parts[2];   // 'action' or 'trigger'
      const m = monsters[monIdx];
      if (!m) return;
      const cur = m._editingAction;
      if (cur && cur.kind === kind && cur.i === i) {
        m._editingAction = null;
      } else {
        m._editingAction = { kind, i };
      }
      refreshNodeFace(node);
      wireMonsterRollClicks(node.el, node);
      wireTrapRollClicks(node.el, node);
      wireSceneHazardClicks(node.el, node);
      wireNpcPeekClicks(node.el, node);
      redrawEdges();
    });
  });

  // Override editor apply/cancel/clear + input plumbing.
  nodeEl.querySelectorAll('.node-mon-override').forEach(panel => {
    const monIdx = parseInt(panel.dataset.monOverride);
    let m = monsters[monIdx];
    if (!m || !m._editingAction) return;
    // v1.3.78: detach before we read/mutate a._override so cloned siblings
    // can receive different trigger/action themes (fire/ice/lightning, etc.).
    m = ensureEncounterMonsterInstanceDetached(node, monIdx) || m;
    const { kind, i } = m._editingAction;
    const getOverrideTarget = () => {
      const freshList = kind === 'trigger'
        ? (m.snapshot.special_abilities || m.snapshot.special || [])
        : getWorkshopRenderableActions(m.snapshot || {});
      return freshList[i];
    };
    let a = getOverrideTarget();
    if (!a) return;

    // Stop click/mousedown from bubbling so panel doesn't close and the
    // canvas doesn't react to text-selection inside the inputs.
    panel.querySelectorAll('input, select, textarea').forEach(el => {
      el.addEventListener('mousedown', (ev) => ev.stopPropagation());
      el.addEventListener('click',     (ev) => ev.stopPropagation());
    });

    panel.querySelectorAll('button[data-ov-action]').forEach(btn => {
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const what = btn.dataset.ovAction;
        if (what === 'cancel') {
          m._editingAction = null;
        } else if (what === 'clear') {
          delete a._override;
          m._editingAction = null;
          markDirty();
        } else if (what === 'apply') {
          // Read every override input, only keep keys with non-empty values.
          const next = {};
          panel.querySelectorAll('[data-ov-key]').forEach(input => {
            const k = input.dataset.ovKey;
            // Stage 36: checkbox inputs (e.g. "hidden") need .checked,
            // not .value. Treat unchecked as no-override (omit the key).
            if (input.type === 'checkbox') {
              if (input.checked) next[k] = true;
              return;
            }
            const v = (input.value || '').trim();
            if (v !== '') next[k] = v;
          });
          // Coerce saveDC to number if present (dispatcher accepts both)
          if (next.saveDC) {
            const n = parseInt(next.saveDC);
            if (!isNaN(n)) next.saveDC = n;
          }
          // v1.3.35: keep bloodied aliases synchronized so older render/roll
          // helpers and saved encounter snapshots all see the same override.
          if (next.bloodiedDamage) next.bloodied_damage = next.bloodiedDamage;
          if (next.damageThreshold) next.damage_threshold = next.damageThreshold;
          // v1.3.35: keep bloodied aliases synchronized so older render/roll
          // helpers and saved encounter snapshots all see the same override.
          if (next.bloodiedDamage) next.bloodied_damage = next.bloodiedDamage;
          if (next.damageThreshold) next.damage_threshold = next.damageThreshold;
          // Stage 36: if name override matches the source name verbatim,
          // it's not really an override — drop the key so the action
          // displays cleanly without a "ghost" source-name reminder.
          if (next.name && next.name === a.name) {
            delete next.name;
          }
          if (Object.keys(next).length) {
            a._override = next;
          } else {
            delete a._override;
          }
          m._editingAction = null;
          markDirty();
        }
        refreshNodeFace(node);
        wireMonsterRollClicks(node.el, node);
        wireTrapRollClicks(node.el, node);
        wireSceneHazardClicks(node.el, node);
        wireNpcPeekClicks(node.el, node);
        redrawEdges();
      });
    });
  });

  // Encounter Balance Wizard launcher (Stage 59 / DPR Flat Balanceb). This lives on the
  // visible canvas monster card header, not only in the side-panel import
  // list, so it is available during encounter play.
  nodeEl.querySelectorAll('button[data-mon-balance]').forEach(btn => {
    btn.addEventListener('mousedown', e => e.stopPropagation());
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const i = parseInt(btn.dataset.monBalance);
      if (!monsters[i]) return;
      if (typeof openEncounterBalanceWizard === 'function') {
        openEncounterBalanceWizard(node, i);
      } else {
        alert('Encounter Balance Wizard is not available in this build.');
      }
    });
  });

  // Peek toggle
  nodeEl.querySelectorAll('button[data-peek-toggle]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const i = parseInt(btn.dataset.peekToggle);
      const m = monsters[i];
      if (!m) return;
      m._peekOpen = !m._peekOpen;
      // Just toggle classes — full re-render on the encounter would lose
      // any in-progress horde DC input.
      const body = nodeEl.querySelector(`[data-peek-body="${i}"]`);
      if (body) body.classList.toggle('open', m._peekOpen);
      btn.classList.toggle('open', m._peekOpen);
      btn.textContent = m._peekOpen ? '▼ peek' : '▶ peek';
    });
  });

  // Deactivate / reactivate toggle — transient state, sidelines an instance
  // without removing it from the encounter.
  nodeEl.querySelectorAll('button[data-peek-deact]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const i = parseInt(btn.dataset.peekDeact);
      const m = monsters[i];
      if (!m) return;
      m._deactivated = !m._deactivated;
      // Update the card class + button label/state in place — same reasoning
      // as the peek toggle (avoid a full re-render that would blow away
      // in-progress horde inputs).
      const cardEl = nodeEl.querySelector(`.node-mon[data-mon-idx="${i}"]`);
      if (cardEl) cardEl.classList.toggle('deactivated', m._deactivated);
      btn.classList.toggle('is-deactivated', m._deactivated);
      btn.textContent = m._deactivated ? '▶' : '⏸';
      btn.title = m._deactivated
        ? 'Reactivate this monster'
        : 'Sideline this monster (kept in encounter, just out of the fight)';
      refreshEncounterFocusHp(node, m, i);
      refreshEncounterDifficultyDisplay(node);
      markDirty();
    });
  });

  // Legacy per-monster CR dropdown handler. Stage 59 / DPR Flat Balanced no longer renders this control; CR changes route through the Encounter Wizard.
  // Mutates m.snapshot in place; tracks the original CR in m._scaledFromCr
  // so subsequent rescales work proportionally from the original baseline
  // (avoids compounding rounding errors on chained scales).
  //
  // FIX (Stage 22): we ALSO have to scale from the ORIGINAL snapshot, not
  // the previously-scaled one. Otherwise the action damage formulas (and
  // any dice in their desc text) get re-scaled on each click — turning
  // 1d6 → 7d6 → 49d6 → eventually trillions. Stash a clone of the
  // original on first scale; clear it when scaling back to baseline.
  nodeEl.querySelectorAll('select[data-mon-cr-select]').forEach(sel => {
    sel.addEventListener('mousedown', e => e.stopPropagation());
    sel.addEventListener('click',     e => e.stopPropagation());
    sel.addEventListener('change', (e) => {
      e.stopPropagation();
      const i = parseInt(sel.dataset.monCrSelect);
      const m = monsters[i];
      if (!m || !m.snapshot) return;
      const newCR = sel.value;
      if (!newCR || !CANVAS_CR_TABLE[newCR]) return;
      // Determine baseline. If we've previously scaled this instance,
      // _scaledFromCr holds the original CR and _originalSnapshot holds
      // the original (unscaled) snapshot. Otherwise this is the first
      // scale and the current snapshot IS the original.
      const baselineCR = m._scaledFromCr || (m.snapshot.cr ? String(m.snapshot.cr) : null);
      // Migration: existing instances that were scaled BEFORE Stage 22
      // don't have _originalSnapshot stashed. If their damage numbers
      // look reasonable we can keep going (treat the current snapshot as
      // both source AND output baseline, accepting modest cumulative
      // rounding error). If they look corrupt — e.g. a dice count over
      // 200, which no real monster has — refuse to scale further and
      // tell the user to re-import the monster.
      if (m._scaledFromCr && !m._originalSnapshot) {
        // Detect corruption from the prior compounding bug
        const looksCorrupt = ((m.snapshot.actions || []).some(a => {
          const dm = (a && a.damage) ? String(a.damage).match(/^(\d+)d/) : null;
          return dm && parseInt(dm[1]) > 200;
        }));
        if (looksCorrupt) {
          alert('This monster\'s scaled stats look corrupt (a fix in Stage 22 prevents this going forward, but earlier scales can\'t be recovered).\n\nRemove this instance from the encounter and re-add it from search.');
          // Re-render so the dropdown's selection reverts to the
          // (corrupt-but-displayed) value rather than the user's pick
          refreshNodeFace(node);
          return;
        }
        // Best-effort: stash the current snapshot as the "original" going
        // forward. Future scales will be correct; this current scale
        // proceeds from the current (already-scaled) snapshot, which
        // mirrors pre-Stage-22 behavior and may drift slightly.
        m._originalSnapshot = JSON.parse(JSON.stringify(m.snapshot));
      }
      // First scale: stash the original snapshot before mutating
      if (!m._scaledFromCr) {
        m._scaledFromCr     = baselineCR;
        m._originalSnapshot = JSON.parse(JSON.stringify(m.snapshot));
      }
      // Always scale from the ORIGINAL snapshot — not from the
      // previously-scaled one. This is what prevents compounding scale
      // factors across multiple dropdown clicks.
      const sourceSnapshot = m._originalSnapshot || m.snapshot;
      // If user is "scaling back" to the original, restore the stashed
      // original and clear the markers — instance returns to pristine state.
      if (newCR === baselineCR) {
        if (m._originalSnapshot) {
          m.snapshot = JSON.parse(JSON.stringify(m._originalSnapshot));
        }
        delete m._scaledFromCr;
        delete m._originalSnapshot;
        if (typeof m.hp_current === 'number') {
          m.hp_current = parseInt(m.snapshot.hp) || m.hp_current;
        }
        markDirty();
        refreshNodeFace(node);
        if (typeof showToast === 'function') {
          showToast('⚖ Restored ' + (m.snapshot.name || 'monster') + ' to CR ' + newCR + ' (original)');
        }
        return;
      }
      const scaled = scaleMonsterSnapshot(sourceSnapshot, newCR, baselineCR);
      m.snapshot = scaled;
      // Reset HP_current to the new max (scaled HP from middle of CR range)
      if (typeof m.hp_current === 'number') {
        m.hp_current = parseInt(scaled.hp) || m.hp_current;
      }
      markDirty();
      // Refresh the card so all the visible values (HP, AC, action damage,
      // peek body, etc.) reflect the new snapshot. Also re-renders the
      // dropdown's selected option and the .scaled border state.
      refreshNodeFace(node);
      if (typeof showToast === 'function') {
        showToast('⚖ Scaled ' + (m.snapshot.name || 'monster') +
                  ' from CR ' + baselineCR + ' to CR ' + newCR);
      }
    });
  });

  // Per-instance name override — click the name span to edit. Replaces
  // the span with an inline <input>; Enter or blur saves; Esc cancels
  // and reverts. Empty string clears the override (back to source name).
  nodeEl.querySelectorAll('span[data-mon-name-edit]').forEach(span => {
    span.addEventListener('mousedown', e => e.stopPropagation());
    span.addEventListener('click', (e) => {
      e.stopPropagation();
      const i = parseInt(span.dataset.monNameEdit);
      const m = monsters[i];
      if (!m) return;
      // Already editing? do nothing
      if (span.querySelector('input')) return;
      const sn = m.snapshot || {};
      const sourceName = sn.name || 'Monster';
      const currentVal = (m.nameOverride && m.nameOverride.trim()) || '';
      // Build the input
      const input = document.createElement('input');
      input.type = 'text';
      input.className = 'node-mon-name-input';
      input.value = currentVal;
      input.placeholder = sourceName;
      input.maxLength = 80;
      // Stage 41c: keep proper-noun monster names safe from spellcheck +
      // grammar-rewriting extensions (Grammarly silently rewrote "Null
      // Maws" → "Null Mouse" in one observed case).
      input.setAttribute('spellcheck', 'false');
      input.setAttribute('autocorrect', 'off');
      input.setAttribute('autocapitalize', 'off');
      input.setAttribute('autocomplete', 'off');
      input.setAttribute('data-gramm', 'false');
      input.setAttribute('data-gramm_editor', 'false');
      input.setAttribute('data-enable-grammarly', 'false');
      input.setAttribute('data-lt-active', 'false');
      // Replace the span's contents with the input
      const originalDisplay = span.innerHTML;
      span.innerHTML = '';
      span.appendChild(input);
      input.focus();
      input.select();
      const finish = (commit) => {
        if (commit) {
          const v = (input.value || '').trim();
          if (!v || v === sourceName) {
            // Empty or same as source → clear override
            delete m.nameOverride;
          } else {
            m.nameOverride = v;
          }
          markDirty();
          // Re-render this card so the styling and tooltip reflect the new state
          const cardEl = nodeEl.querySelector(`.node-mon[data-mon-idx="${i}"]`);
          if (cardEl) {
            // Easier than partial-update: refresh the whole node face. The
            // strip list re-runs on next wireMonsterRollClicks so listeners
            // stay clean.
            refreshNodeFace(node);
            return;
          }
        }
        // Cancel path — restore the span's previous content
        span.innerHTML = originalDisplay;
      };
      input.addEventListener('keydown', (ev) => {
        ev.stopPropagation();
        if (ev.key === 'Enter') {
          ev.preventDefault();
          finish(true);
        } else if (ev.key === 'Escape') {
          ev.preventDefault();
          finish(false);
        }
      });
      input.addEventListener('blur', () => finish(true));
    });
  });

  // ── Group-level name override (Stage 32) ─────────────────
  // Click the group's name to inline-rename the entire group (e.g. all
  // Ankhegs in this encounter become Null Maw). Stored at
  // node.fields.groupNameOverrides[monster_id]. Per-instance overrides
  // still trump the group override (resolved in _monsterDisplayName).
  nodeEl.querySelectorAll('span[data-group-name-edit]').forEach(span => {
    span.addEventListener('mousedown', e => e.stopPropagation());
    span.addEventListener('click', (e) => {
      e.stopPropagation();
      const monsterId = span.dataset.groupNameEdit;
      if (!monsterId) return;
      // Already editing? do nothing
      if (span.querySelector('input')) return;
      // Find any instance in this group to read the source name from
      const groupItems = monsters.filter(mm => String(mm.monster_id) === String(monsterId));
      if (!groupItems.length) return;
      const sourceName = (groupItems[0].snapshot && groupItems[0].snapshot.name) || 'Monster';
      // Read current group override (if any)
      node.fields = node.fields || {};
      node.fields.groupNameOverrides = node.fields.groupNameOverrides || {};
      const currentVal = (node.fields.groupNameOverrides[monsterId] || '').trim();

      const input = document.createElement('input');
      input.type = 'text';
      input.className = 'node-mon-group-name-input';
      input.value = currentVal;
      input.placeholder = sourceName;
      input.maxLength = 80;
      // Stage 41c: spellcheck/grammar opt-outs — see node-mon-name-input
      // for full rationale (Null Maws → Null Mouse).
      input.setAttribute('spellcheck', 'false');
      input.setAttribute('autocorrect', 'off');
      input.setAttribute('autocapitalize', 'off');
      input.setAttribute('autocomplete', 'off');
      input.setAttribute('data-gramm', 'false');
      input.setAttribute('data-gramm_editor', 'false');
      input.setAttribute('data-enable-grammarly', 'false');
      input.setAttribute('data-lt-active', 'false');
      const originalDisplay = span.innerHTML;
      span.innerHTML = '';
      span.appendChild(input);
      input.focus();
      input.select();
      const finish = (commit) => {
        if (commit) {
          const v = (input.value || '').trim();
          if (!v || v === sourceName) {
            // Empty or same as source → clear override entirely (don't
            // leave an empty string sitting in the map; treat it as "no
            // override" and prune the key for cleanliness).
            delete node.fields.groupNameOverrides[monsterId];
            // If the map is now empty, remove it altogether so it
            // doesn't bloat the saved JSON.
            if (Object.keys(node.fields.groupNameOverrides).length === 0) {
              delete node.fields.groupNameOverrides;
            }
          } else {
            node.fields.groupNameOverrides[monsterId] = v;
          }
          markDirty();
          refreshNodeFace(node);
          return;
        }
        // Cancel — restore previous display
        span.innerHTML = originalDisplay;
      };
      input.addEventListener('keydown', (ev) => {
        ev.stopPropagation();
        if (ev.key === 'Enter') { ev.preventDefault(); finish(true); }
        else if (ev.key === 'Escape') { ev.preventDefault(); finish(false); }
      });
      input.addEventListener('blur', () => finish(true));
    });
  });

  // Encounter difficulty bar: "+ override" / "✎ override" button — opens
  // the Party Setup modal in override mode targeting this encounter.
  nodeEl.querySelectorAll('button[data-encounter-party]').forEach(btn => {
    btn.addEventListener('mousedown', e => e.stopPropagation());
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const nid = btn.dataset.encounterParty;
      if (typeof openPartyModal === 'function') openPartyModal(nid);
    });
  });

  // Group-level flavor fill: prompt for starting letter, walk through all
  // instances of the group, fill their flavorDesc with words starting from
  // that letter. Skips letters already in use by OTHER groups in this
  // encounter (so the letter chips stay globally unique). Singletons are
  // ignored — flavor letters aren't useful when there's nothing to
  // disambiguate against.
  // ── Statblock readout button (📖) — opens a read-only modal. Wired
  // here so that re-renders reattach via the strip-and-rebind pattern.
  nodeEl.querySelectorAll('button[data-mon-readout]').forEach(btn => {
    btn.addEventListener('mousedown', e => e.stopPropagation());
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const raw = btn.dataset.monReadout || '';
      const idx = raw.indexOf('|');
      const monsterId = idx >= 0 ? raw.slice(0, idx) : raw;
      const fallbackName = idx >= 0 ? raw.slice(idx + 1) : '';
      openStatblockReadout(monsterId, fallbackName);
    });
  });

  // ── Show-hidden toggle (Stage 36) — flips m._showHidden so the DM
  // can re-reveal greyed action buttons and un-hide them via the
  // override editor.
  nodeEl.querySelectorAll('button[data-show-hidden]').forEach(btn => {
    btn.addEventListener('mousedown', e => e.stopPropagation());
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const i = parseInt(btn.dataset.showHidden);
      const m = monsters[i];
      if (!m) return;
      m._showHidden = !m._showHidden;
      // No markDirty — _showHidden is per-session UI state, not
      // persisted (it's a session-scope flag like peek-open or
      // _editingAction).
      refreshNodeFace(node);
      wireMonsterRollClicks(node.el, node);
    });
  });

  nodeEl.querySelectorAll('button[data-flavor-fill-group]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const groupId = btn.dataset.flavorFillGroup;
      // Find all instances belonging to this group (same monster_id)
      const instances = monsters
        .map((m, i) => ({ m, i }))
        .filter(({ m }) => String(m.monster_id || '') === String(groupId || ''));
      if (!instances.length) return;
      // Skip singletons — letter chip is hidden for them anyway.
      if (instances.length < 2) {
        alert('This is a singleton — flavor letters are only used to distinguish between multiple monsters of the same kind.');
        return;
      }
      // Letters held by OTHER groups (must be avoided)
      const myInstanceSet = new Set(instances.map(({ m }) => m));
      const otherUsed = new Set();
      monsters.forEach(m => {
        if (myInstanceSet.has(m)) return;
        const c = (m.letter || '').toUpperCase();
        if (c && /^[A-Z]$/.test(c)) otherUsed.add(c);
      });
      // Suggest the current first instance's letter as default
      const firstLetter = (instances[0].m.flav || instances[0].m.letter || 'A')
        .toString().charAt(0).toUpperCase();
      const startLetter = prompt(
        `Fill flavor descriptors for ${instances.length} instance${instances.length === 1 ? '' : 's'}.\n\nStarting letter (A–Z):`,
        firstLetter
      );
      if (!startLetter) return;
      const startUpper = startLetter.trim().charAt(0).toUpperCase();
      if (!/^[A-Z]$/.test(startUpper)) {
        alert('Please enter a single letter A–Z.');
        return;
      }
      // Walk the alphabet from startUpper, skipping any letter held by
      // another group. We need `instances.length` distinct letters.
      const assigned = [];
      let cursor = startUpper.charCodeAt(0) - 65;
      let safety = 26 * 2; // hard cap to avoid infinite loop in pathological cases
      while (assigned.length < instances.length && safety-- > 0) {
        const c = String.fromCharCode(65 + (cursor % 26));
        if (!otherUsed.has(c) && !assigned.includes(c)) {
          assigned.push(c);
        }
        cursor++;
      }
      if (assigned.length < instances.length) {
        alert('Not enough free letters in the alphabet to fill this group without conflict. Remove or re-letter another group first.');
        return;
      }
      // Apply
      instances.forEach((inst, n) => {
        const letter = assigned[n];
        inst.m.flav = letter;       // existing letter chip
        inst.m.letter = letter;
        inst.m.flavorDesc = randomFlavorWord(letter, inst.m.flavorDesc);
      });
      refreshNodeFace(node);
      markDirty();
    });
  });

  // Per-instance flavor reroll: keep the same letter, pick a different word.
  nodeEl.querySelectorAll('button[data-flavor-reroll]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const i = parseInt(btn.dataset.flavorReroll);
      const m = monsters[i];
      if (!m) return;
      const letter = (m.flav || m.letter || 'A').toString().charAt(0).toUpperCase();
      m.flavorDesc = randomFlavorWord(letter, m.flavorDesc);
      refreshNodeFace(node);
      markDirty();
    });
  });

  // Per-instance flavor pick: select a specific word from the same-letter pool.
  // The dice button stays available for random; this gives a deliberate alternative.
  nodeEl.querySelectorAll('select[data-flavor-select]').forEach(sel => {
    sel.addEventListener('mousedown', e => e.stopPropagation());
    sel.addEventListener('click',     e => e.stopPropagation());
    sel.addEventListener('change', (e) => {
      e.stopPropagation();
      const i = parseInt(sel.dataset.flavorSelect);
      const m = monsters[i];
      if (!m) return;
      m.flavorDesc = sel.value;
      refreshNodeFace(node);
      markDirty();
    });
  });

  // ── HP bar (Stage 29) ─────────────────────────────────────
  // The input accepts:
  //   • plain number      → set absolute HP
  //   • "+N" / "-N"       → delta from current
  //   • blank             → no-op (revert input to current)
  // Commit on Enter or blur. We stash the prior value to m._hpPrev before
  // every commit so the inline ↶ undo button can revert (and toggling it
  // again redoes — undo just swaps current ↔ previous).
  //
  // The ▴ / ▾ tick buttons replicate native number-input arrows (lost
  // when we switched to type="text" for delta support).
  const _commitHp = (m, i, raw) => {
    if (raw === null || raw === undefined) return;
    const s = String(raw).trim();
    if (!s) {
      // blank → silently revert (refresh re-renders the existing value)
      if (!refreshEncounterFocusHp(node, m, i)) refreshNodeFace(node);
      return;
    }
    const cur = (typeof m.hp_current === 'number') ? m.hp_current : (parseInt((m.snapshot || {}).hp) || 0);
    let next;
    // Match ±N (delta) — must start with explicit + or -
    const deltaMatch = s.match(/^([+-])\s*(\d+)$/);
    if (deltaMatch) {
      const sign = deltaMatch[1] === '-' ? -1 : 1;
      const n = parseInt(deltaMatch[2], 10);
      next = cur + sign * n;
    } else {
      // Plain absolute number; reject non-numeric input by reverting
      const abs = parseInt(s, 10);
      if (Number.isNaN(abs)) {
        if (!refreshEncounterFocusHp(node, m, i)) refreshNodeFace(node);
        return;
      }
      next = abs;
    }
    // No-op if value didn't actually change
    if (next === cur) {
      if (!refreshEncounterFocusHp(node, m, i)) refreshNodeFace(node);
      return;
    }
    m._hpPrev    = cur;
    m.hp_current = next;
    const cardEl = nodeEl.querySelector(`.node-mon[data-mon-idx="${i}"]`);
    if (cardEl) cardEl.classList.toggle('dead', m.hp_current <= 0);
    if (!refreshEncounterFocusHp(node, m, i)) refreshNodeFace(node);
    markDirty();
  };

  nodeEl.querySelectorAll('input[data-peek-hp]').forEach(inp => {
    inp.addEventListener('mousedown', e => e.stopPropagation());
    inp.addEventListener('click',     e => e.stopPropagation());
    // On focus, auto-select the entire current value so the next keystroke
    // (digit, +, or -) replaces it cleanly. Defers to a microtask via
    // setTimeout so we run AFTER the browser's mouseup-driven cursor
    // placement clears any selection we'd set synchronously.
    inp.addEventListener('focus', () => {
      setTimeout(() => {
        try { inp.select(); } catch (_) { /* element detached during the tick — ignore */ }
      }, 0);
    });
    // Commit on Enter — also blurs so the user gets visual confirmation.
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        const i = parseInt(inp.dataset.peekHp);
        const m = monsters[i];
        if (!m) return;
        // Mark this input as "just committed" BEFORE the commit runs.
        // The commit calls refreshNodeFace which destroys this input, and
        // detaching a focused element fires blur synchronously — without
        // this guard, the blur handler would re-apply the same delta on
        // top of the freshly-updated value (e.g. -7 turning into -14).
        inp.dataset.justCommitted = '1';
        _commitHp(m, i, inp.value);
        // v1.3.98 — In Encounter Focus, _commitHp updates the monster state but
        // refreshEncounterFocusHp intentionally leaves the actively focused input
        // alone. Write the committed result directly into this live control so
        // +/- deltas immediately resolve to the new absolute HP value.
        if (inEncounterFocusMode && encounterFocusState && document.getElementById('encounter-focus-body')?.contains(inp)) {
          const committed = (typeof m.hp_current === 'number')
            ? m.hp_current
            : (parseInt((m.snapshot || {}).hp, 10) || 0);
          inp.value = String(committed);
        }
        // refreshNodeFace re-renders the whole face outside Encounter Focus; the
        // new input element won't keep focus, which provides visual confirmation.
      } else if (e.key === 'Escape') {
        e.preventDefault();
        // Revert to current shown value
        inp.dataset.justCommitted = '1';   // also block any blur-triggered re-commit
        if (!refreshEncounterFocusHp(node, m, i)) refreshNodeFace(node);
      }
    });
    // Commit on blur in case the user clicks away without pressing Enter.
    inp.addEventListener('blur', () => {
      // Skip if Enter (or Escape) just triggered a commit on this input —
      // the destruction-blur from innerHTML replacement would otherwise
      // double-apply the delta.
      if (inp.dataset.justCommitted === '1') return;
      const i = parseInt(inp.dataset.peekHp);
      const m = monsters[i];
      if (!m) return;
      // Skip if the value matches what's already shown — no need to spam
      // refreshes when the user just tabs through the input.
      const cur = (typeof m.hp_current === 'number') ? m.hp_current : (parseInt((m.snapshot || {}).hp) || 0);
      if (String(inp.value).trim() === String(cur)) return;
      _commitHp(m, i, inp.value);
    });
  });

  // Tick arrows (▴ / ▾): always treated as ±1. Use _commitHp via a
  // synthetic delta string so tick changes participate in the undo stack.
  nodeEl.querySelectorAll('button[data-hp-tick]').forEach(btn => {
    btn.addEventListener('mousedown', e => e.stopPropagation());
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const [iStr, dStr] = btn.dataset.hpTick.split(',');
      const i = parseInt(iStr);
      const d = parseInt(dStr);
      const m = monsters[i];
      if (!m) return;
      _commitHp(m, i, (d > 0 ? '+' : '') + d);
    });
  });

  // Undo button (↶): swap current ↔ previous. Toggling repeatedly bounces
  // between the two values, which is what most users expect from "undo
  // last change" on a single-cell editor.
  nodeEl.querySelectorAll('button[data-hp-undo]').forEach(btn => {
    btn.addEventListener('mousedown', e => e.stopPropagation());
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const i = parseInt(btn.dataset.hpUndo);
      const m = monsters[i];
      if (!m || typeof m._hpPrev !== 'number') return;
      const tmp = m.hp_current;
      m.hp_current = m._hpPrev;
      m._hpPrev = tmp;
      const cardEl = nodeEl.querySelector(`.node-mon[data-mon-idx="${i}"]`);
      if (cardEl) cardEl.classList.toggle('dead', m.hp_current <= 0);
      if (!refreshEncounterFocusHp(node, m, i)) refreshNodeFace(node);
      markDirty();
    });
  });

  // Multiplier stepper
  nodeEl.querySelectorAll('button[data-peek-mult-delta]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const [iStr, dStr] = btn.dataset.peekMultDelta.split(',');
      const i = parseInt(iStr), delta = parseInt(dStr);
      const m = monsters[i];
      if (!m) return;
      const cur = (typeof m.mult === 'number' && m.mult >= 1) ? m.mult : 1;
      m.mult = Math.max(1, Math.min(20, cur + delta));
      // Update DOM in place
      const wrap = nodeEl.querySelector(`[data-peek-mult-wrap="${i}"]`);
      if (wrap) {
        const numEl = wrap.querySelector('.mult-num');
        if (numEl) numEl.textContent = String(m.mult);
        wrap.classList.toggle('active', m.mult > 1);
      }
    });
  });

  // Ability check rolls
  nodeEl.querySelectorAll('[data-peek-abil]').forEach(el => {
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      const [iStr, k] = el.dataset.peekAbil.split(',');
      const i = parseInt(iStr);
      const m = monsters[i];
      if (!m) return;
      const sn = m.snapshot;
      const abs = sn.abilities || {};
      const score = _scoreOf(abs[k] || abs[k.toUpperCase()] || 10);
      const mod = _modOf(score);
      const label = _ABIL_KEYS.find(a => a.k === k).label;
      const displayName = _monsterDisplayName(m, node);
      b20RollMonsterAbility(displayName, sn.cr || '', sn.ac || '', sn.hp || '', label, mod, _advFromEvent(e));
    });
  });

  // Saving throw rolls
  nodeEl.querySelectorAll('button[data-peek-save]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const parts = btn.dataset.peekSave.split(',');
      const i = parseInt(parts[0]);
      const k = parts[1];
      const bonus = parseInt(parts[2]) || 0;
      const proficient = parts[3] === '1';
      const m = monsters[i];
      if (!m) return;
      const sn = m.snapshot;
      const label = _ABIL_KEYS.find(a => a.k === k).label;
      const displayName = _monsterDisplayName(m, node);
      b20RollMonsterSavingThrow(displayName, sn.cr || '', sn.ac || '', sn.hp || '', label, bonus, proficient, _advFromEvent(e));
    });
  });

  // Horde save (×N): pull stat + DC from the form, fire N saves
  nodeEl.querySelectorAll('button[data-peek-horde-roll]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const i = parseInt(btn.dataset.peekHordeRoll);
      const m = monsters[i];
      if (!m) return;
      const statSel = nodeEl.querySelector(`[data-peek-horde-stat="${i}"]`);
      const dcInp   = nodeEl.querySelector(`[data-peek-horde-dc="${i}"]`);
      const stat    = statSel ? statSel.value : 'DEX';
      const dc      = dcInp && dcInp.value ? parseInt(dcInp.value) : null;
      const n       = (typeof m.mult === 'number' && m.mult >= 1) ? m.mult : 1;
      const sn      = m.snapshot;
      const abs     = sn.abilities || {};
      const saves   = sn.saves || {};
      const k       = stat.toLowerCase();
      const score   = _scoreOf(abs[k] || abs[stat] || 10);
      const baseMod = _modOf(score);
      const explicit= saves[k] != null ? saves[k] : saves[stat] != null ? saves[stat] : null;
      const prof    = explicit != null && explicit !== '';
      const bonus   = prof ? (parseInt(explicit) || baseMod) : baseMod;
      const displayName = _monsterDisplayName(m, node);
      b20RollHordeSaves(displayName, sn.cr || '', sn.ac || '', sn.hp || '', stat, bonus, prof, n, dc, _advFromEvent(e));
    });
  });

  // Stop the horde DC input and stat select from bubbling clicks up to the body click handler
  nodeEl.querySelectorAll('[data-peek-horde-dc], [data-peek-horde-stat]').forEach(el => {
    el.addEventListener('mousedown', (e) => e.stopPropagation());
    el.addEventListener('click', (e) => e.stopPropagation());
  });
}

// NPC_PASSIVE_SPECIALS_FIX_2026_05_09
// ── NPC FACE RENDER + CLICK WIRING ────────────────────────
// Mirrors the encounter peek surface but operates on a single
// node.fields.skin object, persists state changes through markDirty(), and
// uses NPC-prefixed data attributes so click handlers don't collide with
// encounter handlers when both kinds of nodes are present.
function renderNpcSkinFaceHtml(node) {
  if (node.type !== 'npc') return '';
  const skin = node.fields && node.fields.skin;
  if (!skin || !skin.snapshot) return '';
  const sn = skin.snapshot;
  const stats = [
    sn.cr ? 'CR ' + sn.cr : '',
    sn.hp ? 'HP ' + sn.hp : '',
    sn.ac ? 'AC ' + sn.ac : '',
  ].filter(Boolean).join(' · ');
  const peekOpen = !!skin.peek_open;
  const isDead = (typeof skin.hp_current === 'number') && skin.hp_current <= 0;
  const isDeact = !!skin.deactivated;
  const actions  = (sn.actions || []);
  const specials = (sn.special_abilities || sn.special || []);
  return `
    <div class="node-npc-peek-wrap">
      <span class="node-npc-skin-chip">stats: <b>${escHtml(sn.name || '?')}</b> · ${escHtml(stats)}</span>
      <div class="node-mon ${isDead ? 'dead' : ''} ${isDeact ? 'deactivated' : ''} singleton" data-npc-card="1" style="margin-top:6px;">
        <div class="node-mon-header">
          <span class="node-mon-name" style="flex:1;">${escHtml(node.title || 'NPC')}</span>
          <button class="node-mon-readout-btn" data-npc-readout="${escAttr(skin.monster_id || sn.id || '')}|${escAttr(sn.name || '')}"
                  type="button"
                  title="Open read-only stat block (immunities, resistances, full traits)">📖</button>
          <button class="node-mon-deact-btn ${isDeact ? 'is-deactivated' : ''}"
                  data-npc-peek-deact="1" type="button"
                  title="${isDeact ? 'Reactivate this NPC' : 'Sideline this NPC (kept on the canvas, just out of the fight)'}"
                  >${isDeact ? '▶' : '⏸'}</button>
          <button class="node-mon-peek-toggle ${peekOpen ? 'open' : ''}"
                  data-npc-peek-toggle="1" type="button"
                  title="Show / hide statblock peek">${peekOpen ? '▼ peek' : '▶ peek'}</button>
        </div>
        ${(() => {
          // Mirror encounter monster skins: hidden actions/triggers vanish
          // unless the DM toggles the small hidden-count pill.
          const showHidden = !!skin._showHidden;
          let hiddenCount = 0;
          actions.forEach(a => { if (a && a._override && a._override.hidden) hiddenCount++; });
          specials.forEach(s => { if (s && s._override && s._override.hidden) hiddenCount++; });
          const pill = hiddenCount > 0
            ? `<button class="node-mon-show-hidden ${showHidden ? 'on' : ''}"
                       data-npc-show-hidden="1" type="button"
                       title="${showHidden ? 'Hide the ' + hiddenCount + ' hidden action(s) again' : 'Show ' + hiddenCount + ' hidden action(s) so you can un-hide them'}">
                ${showHidden ? '◉' : '◎'} ${hiddenCount} hidden
              </button>`
            : '';
          const actionItems = actions.map((a, ai) => renderNpcActionButton(a, ai, { showHidden })).join('');
          const actionsHtml = actionItems
            ? `<div class="node-mon-actions">${actionItems}${pill}</div>`
            : (pill ? `<div class="node-mon-actions">${pill}</div>` : '<div class="node-mon-stats" style="opacity:0.6;">No rollable actions on this stat block.</div>');
          return actionsHtml + renderNpcTriggerButtons(specials, { showHidden });
        })()}
        ${renderNpcSpellButtons(skin, node)}
        ${renderNpcOverrideEditor(skin)}
        <div class="node-mon-peek ${peekOpen ? 'open' : ''}" data-npc-peek-body="1">
          ${renderNpcPeekBody(skin)}
        </div>
      </div>
    </div>`;
}

// NPC trigger buttons — same shape as encounter triggers, NPC-prefixed
// data attributes so click handlers don't collide.
function renderNpcTriggerButtons(specials, opts) {
  if (!Array.isArray(specials) || !specials.length) return '';
  const showHidden = !!(opts && opts.showHidden);

  const items = [];

  specials.forEach((s, sIdx) => {
    if (!s || !s.name) return;

    const m = resolveAbilityMechanics(s);
    if (m.hidden && !showHidden) return;
    const isRollable = !!(
      m.toHit ||
      m.toHit === 0 ||
      m.saveDC ||
      m.damage
    );

    const rangeChip = m.range
      ? ` <span style="opacity:0.7;font-size:0.75em;">[${escHtml(m.range)}]</span>`
      : '';

    const hasOverride = !!(
      s._override &&
      Object.keys(s._override).some(k => s._override[k] !== '' && s._override[k] != null && s._override[k] !== false)
    );

    const desc = escAttr(
      m.desc ||
      s.desc ||
      s.description ||
      s.text ||
      ''
    );

    if (isRollable) {
      const overrideClasses = [
        hasOverride ? 'has-override' : '',
        m.hidden    ? 'is-hidden'    : '',
      ].filter(Boolean).join(' ');
      const nameGhost = (s._override && s._override.name && s._override.name !== s.name)
        ? `<span class="node-mon-roll-source" title="Source trigger name">${escHtml(s.name)}</span>`
        : '';
      items.push(`<span class="node-mon-roll-wrap${overrideClasses ? ' ' + overrideClasses : ''}">
        <button class="node-mon-roll-btn save" data-npc-trigger="${sIdx}" type="button"
                title="Trigger ${escAttr(m.name)}${hasOverride ? ' — has override' : ''}${m.hidden ? ' — hidden, click ✎ to restore' : ''}">
          <span class="roll-icon">⚡</span>${escHtml(m.name)}${rangeChip}
        </button>
        ${nameGhost}
        <button class="node-mon-edit-btn" data-npc-edit="${sIdx}-trigger" type="button"
                title="Override trigger values">✎</button>
      </span>`);
    } else {
      items.push(`<span class="node-mon-roll-wrap passive">
        <button class="node-mon-roll-btn passive" type="button"
                title="${desc || escAttr(s.name)}">
          <span class="roll-icon">ⓘ</span>${escHtml(m.name)}
        </button>
      </span>`);
    }
  });

  if (!items.length) return '';

  return `<div class="node-mon-actions" style="margin-top:4px;border-top:1px dashed rgba(184,134,11,0.15);padding-top:5px;">
    <span style="font-family:'JetBrains Mono',monospace;font-size:0.6rem;letter-spacing:0.1em;text-transform:uppercase;color:var(--steel-pale);margin-right:4px;">Triggers</span>
    ${items.join('')}
  </div>`;
}

// Stage 46: Render spell buttons for an NPC stat-skin card. Same shape
// as the encounter version but emits NPC-prefixed data attributes
// (`data-npc-spell="<refIdx>"`) so click dispatch can route to the
// NPC-specific handler.
function renderNpcSpellButtons(skin, node) {
  if (!skin || !skin.snapshot) return '';
  const snapshot = skin.snapshot;
  if (!Array.isArray(snapshot.spells) || !snapshot.spells.length) return '';
  if (!_spellCache) {
    ensureSpellCacheForSnapshot(snapshot, refreshAllSpellBearingNodes);
    return `<div class="node-mon-actions" style="margin-top:4px;border-top:1px dashed rgba(168,196,255,0.18);padding-top:5px;">
      <span style="font-family:'JetBrains Mono',monospace;font-size:0.6rem;letter-spacing:0.1em;text-transform:uppercase;color:rgba(168,196,255,0.6);">🪄 Loading ${snapshot.spells.length} spell${snapshot.spells.length === 1 ? '' : 's'}…</span>
    </div>`;
  }
  const attached = snapshot.spells.map(ref => ({ ref, spell: _spellByRef(ref) }));
  const visible = attached.filter(a => a.spell);
  if (!visible.length) {
    return `<div class="node-mon-actions" style="margin-top:4px;border-top:1px dashed rgba(220,90,90,0.3);padding-top:5px;">
      <span style="font-family:'JetBrains Mono',monospace;font-size:0.6rem;color:rgba(220,140,140,0.85);">🪄 ${snapshot.spells.length} spell ref${snapshot.spells.length === 1 ? '' : 's'} not in compendium</span>
    </div>`;
  }
  const byLevel = {};
  visible.forEach(a => {
    const lvl = a.spell.level || 0;
    (byLevel[lvl] = byLevel[lvl] || []).push(a);
  });
  const sortedLevels = Object.keys(byLevel).map(Number).sort((a, b) => a - b);
  const items = sortedLevels.map(lvl => {
    const group = byLevel[lvl].slice().sort((a, b) =>
      String(a.spell.name).localeCompare(String(b.spell.name)));
    const lvlLabel = lvl === 0 ? 'C' : lvl + (['st','nd','rd'][lvl-1] || 'th');
    const buttons = group.map(a => {
      const refIdx = snapshot.spells.findIndex(r =>
        String(r.spell_id) === String(a.ref.spell_id));
      const usageChip = a.ref.usage
        ? ` <span style="opacity:0.7;font-size:0.75em;">(${escHtml(a.ref.usage)})</span>` : '';
      const hasMechanics = !!(a.spell.damage || a.spell.save_ability || a.spell.attack_type === 'msak' || a.spell.attack_type === 'rsak');
      const cls = 'node-mon-roll-btn spell' + (hasMechanics ? '' : ' utility');
      const titleParts = [
        'Cast ' + a.spell.name,
        a.spell.range ? 'Range: ' + a.spell.range : '',
        a.ref.usage ? 'Usage: ' + a.ref.usage : '',
        hasMechanics ? '(Shift = advantage, Alt = disadvantage)' : '',
      ].filter(Boolean).join(' · ');
      return `<button class="${cls}" data-npc-spell="${refIdx}" type="button"
                      title="${escAttr(titleParts)}">
        <span class="roll-icon">🪄</span>${escHtml(a.spell.name)}${usageChip}
      </button>`;
    }).join('');
    return `<span class="node-mon-spell-level"
                  style="display:inline-flex;align-items:center;gap:4px;margin-right:8px;flex-wrap:wrap;">
              <span style="font-family:'JetBrains Mono',monospace;font-size:0.55rem;letter-spacing:0.08em;color:rgba(168,196,255,0.75);text-transform:uppercase;">${lvlLabel}</span>
              ${buttons}
            </span>`;
  }).join('');
  return `<div class="node-mon-actions"
               style="margin-top:4px;border-top:1px dashed rgba(168,196,255,0.18);padding-top:5px;">
    <span style="font-family:'JetBrains Mono',monospace;font-size:0.6rem;letter-spacing:0.1em;text-transform:uppercase;color:rgba(168,196,255,0.85);margin-right:6px;">🪄 Spells</span>
    ${items}
  </div>`;
}

// NPC override editor — same UI as encounter, drives skin._editingAction.
function renderNpcOverrideEditor(skin) {
  const editing = skin._editingAction;
  if (!editing) return '';
  const sn = skin.snapshot || {};
  const list = editing.kind === 'trigger'
    ? (sn.special_abilities || sn.special || [])
    : getWorkshopRenderableActions(sn);
  const a = list[editing.i];
  if (!a) return '';
  const ov = a._override || {};
  const r  = resolveAbilityMechanics(a);
  const ab = (val) => ['STR','DEX','CON','INT','WIS','CHA'].map(k =>
    `<option value="${k}" ${val === k ? 'selected' : ''}>${k}</option>`
  ).join('');
  const ph = (val) => val == null || val === '' ? '' : `placeholder="${escAttr(String(val))}"`;
  return `
    <div class="node-mon-override" data-npc-override="1">
      <div class="node-mon-override-title">
        Override <span class="ov-name">${escHtml(a.name || '?')}</span>
      </div>
      <div class="node-mon-override-grid">
        <label class="ov-name-field">Display Name <span class="ov-hint">(rename for theme — e.g. "Acid Spray" → "Gelatinous Burst")</span>
          <input type="text" data-ov-key="name"        value="${escAttr(ov.name || '')}"        ${ph(a.name)}>
        </label>
        <label>To-Hit
          <input type="text" data-ov-key="toHit"       value="${escAttr(ov.toHit || '')}"       ${ph(r.toHit)}>
        </label>
        <label>Reach / Range
          <input type="text" data-ov-key="reach"       value="${escAttr(ov.reach || '')}"       ${ph(r.reach || r.range)}>
        </label>
        <label>Save DC
          <input type="text" data-ov-key="saveDC"      value="${escAttr(ov.saveDC || '')}"      ${ph(r.saveDC)}>
        </label>
        <label>Save Ability
          <select data-ov-key="saveAbility">
            <option value="" ${!ov.saveAbility ? 'selected' : ''}>— use parsed (${escHtml(r.saveAbility || '?')}) —</option>
            ${ab(ov.saveAbility)}
          </select>
        </label>
        <label>Damage Dice
          <input type="text" data-ov-key="damage"      value="${escAttr(ov.damage || '')}"      ${ph(r.damage)}>
        </label>
        <label>Damage Type
          <input type="text" data-ov-key="damageType"  value="${escAttr(ov.damageType || '')}"  ${ph(r.damageType)}>
        </label>
        <label>Extra Damage <span class="ov-hint">(rider — e.g. "1d6")</span>
          <input type="text" data-ov-key="extra"       value="${escAttr(ov.extra || '')}"       ${ph(r.extra)}>
        </label>
        <label>Extra Type <span class="ov-hint">(e.g. lightning)</span>
          <input type="text" data-ov-key="extraType"   value="${escAttr(ov.extraType || '')}"   ${ph(r.extraType)}>
        </label>
        <label class="ov-textarea-field">Flavor / Description Text <span class="ov-hint">(pre-filled with generated text; edit directly or clear to regenerate)</span>
          <textarea data-ov-key="desc" rows="3" placeholder="${escAttr(r.desc || a.desc || '')}">${escHtml((ov.desc != null && ov.desc !== '') ? ov.desc : (r.desc || a.desc || ''))}</textarea>
        </label>
        <label class="ov-checkbox-field">
          <input type="checkbox" data-ov-key="disableDesc" ${ov.disableDesc ? 'checked' : ''}>
          Disable VTT flavor/description text <span class="ov-hint">(roll damage/save only; no prose card/text)</span>
        </label>
        <label class="ov-checkbox-field">
          <input type="checkbox" data-ov-key="hidden" ${ov.hidden ? 'checked' : ''}>
          Hide this ${editing.kind === 'trigger' ? 'trigger' : 'action'} <span class="ov-hint">(skinned creature can't use it — e.g., a non-biting Ankheg-skin)</span>
        </label>
      </div>
      <div class="node-mon-override-actions">
        <button class="clear" data-ov-action="clear" type="button">Clear All</button>
        <button data-ov-action="cancel" type="button">Cancel</button>
        <button data-ov-action="apply" type="button">Apply</button>
      </div>
    </div>`;
}

// NPCs use the same action button look but with NPC-prefixed data attributes.
function renderNpcActionButton(a, actIdx, opts) {
  // v1.3.45 — evaluate action label once; never interpolate the helper function object.
  const __npcActionLabel_v145 = String((typeof window.displayActionName === 'function'
    ? window.displayActionName(a, actIdx)
    : ((actIdx && (actIdx.displayName || actIdx.nameOverride || actIdx.name)) || (a && (a.displayName || a.name || a.title || a.actionName)) || 'Action')) || 'Action');

  // v1.3.41 — NPC skin deserialization guard: missing mechanic chip must not abort canvas load.
  let mechChip = '';

  if (!a || !a.name) return '';

  const m = resolveAbilityMechanics(a);
  const showHidden = !!(opts && opts.showHidden);
  if (m.hidden && !showHidden) return '';

  const isAttack = !!(m.toHit || m.toHit === 0);
  const isSave   = !!(m.saveDC || m.damage);
  const isRollable = !!(isAttack || isSave);

  const rangeChip = (m.range && !m.name.includes('ft'))
    ? ` <span style="opacity:0.7;font-size:0.75em;">[${escHtml(m.range)}]</span>`
    : '';

  const hasOverride = !!(
    a._override &&
    Object.keys(a._override).some(k => a._override[k] !== '' && a._override[k] != null && a._override[k] !== false)
  );

  const overrideClasses = [
    hasOverride ? 'has-override' : '',
    m.hidden    ? 'is-hidden'    : '',
  ].filter(Boolean).join(' ');

  const nameGhost = (a._override && a._override.name && a._override.name !== a.name)
    ? `<span class="node-mon-roll-source" title="Source action name">${escHtml(a.name)}</span>`
    : '';

  if (!isRollable) {
    const desc = escAttr(m.desc || a.desc || a.description || a.text || '');
    return `<span class="node-mon-roll-wrap passive${overrideClasses ? ' ' + overrideClasses : ''}">
      <button class="node-mon-roll-btn passive" type="button"
              title="${desc || escAttr(m.name)}${m.hidden ? ' — hidden, click ✎ to restore' : ''}">
        <span class="roll-icon">ⓘ</span>${escHtml(m.name)}
      </button>
      ${nameGhost}
      <button class="node-mon-edit-btn" data-npc-edit="${actIdx}-action" type="button"
              title="Override action values">✎</button>
    </span>`;
  }

  const cls = (isSave && !isAttack) ? 'node-mon-roll-btn save' : 'node-mon-roll-btn';
  return `<span class="node-mon-roll-wrap${overrideClasses ? ' ' + overrideClasses : ''}">
    <button class="${cls}" data-npc-roll="${actIdx}" type="button"
            title="Roll ${escAttr(displayActionName)}${isAttack ? ' (Shift = advantage, Alt = disadvantage)' : ''}${hasOverride ? ' — has override' : ''}${m.hidden ? ' — hidden, click ✎ to restore' : ''}">
            <span class="roll-icon">🎲</span>${escHtml(__npcActionLabel_v145)}${rangeChip}${(typeof mechChip !== "undefined" ? mechChip : "")}
    </button>
    ${nameGhost}
    <button class="node-mon-edit-btn" data-npc-edit="${actIdx}-action" type="button"
            title="Override action values">✎</button>
  </span>`;
}

// NPC HP bar mirrors the encounter monster HP affordance, but stores
// state on node.fields.skin so the NPC's battle damage persists.
function renderNpcHpBar(skin) {
  // v1.3.42 — NPC HP bar deserialization guard: old bloodiedBadge variable may be absent.
  let bloodiedBadge = '';

  const sn = skin.snapshot || {};
  const maxHp = parseInt(sn.hp) || 0;
  const curHp = (typeof skin.hp_current === 'number') ? skin.hp_current : maxHp;
  const hasPrev = (typeof skin._hpPrev === 'number') && skin._hpPrev !== curHp;
  return `
    <div class="node-mon-hpbar" data-npc-hpbar="1">
      <span class="hpbar-label">HP</span>
      <input type="text" inputmode="numeric"
             class="hpbar-input"
             data-npc-peek-hp="1"
             value="${curHp}"
             title="Type a number to set HP, or ±N (e.g. -6) and Enter to apply a delta">
      <span class="hpbar-ticks">
        <button class="hpbar-tick" data-npc-hp-tick="1"  type="button" title="+1 HP">▴</button>
        <button class="hpbar-tick" data-npc-hp-tick="-1" type="button" title="−1 HP">▾</button>
      </span>
      <span class="hpbar-max">/ ${maxHp}</span>
      ${(typeof bloodiedBadge !== "undefined" ? bloodiedBadge : "")}
      <button class="hpbar-undo ${hasPrev ? '' : 'hidden'}"
              data-npc-hp-undo="1" type="button"
              title="${hasPrev ? 'Undo last HP change (back to ' + skin._hpPrev + ')' : 'No previous HP value to revert to'}"
              ${hasPrev ? '' : 'disabled'}>↶</button>
    </div>
  `;
}

// NPC peek body: HP/multiplier, ability grid, save row. NO horde row
// (your earlier design call: NPCs are individuals, not packs).
function renderNpcPeekBody(skin) {
  const mult  = (typeof skin.mult === 'number' && skin.mult >= 1) ? skin.mult : 1;
  return `
    ${renderNpcHpBar(skin)}
    <div class="node-mon-hpmult">
      <span style="margin-left:auto;">
        × <span class="mult-stepper ${mult > 1 ? 'active' : ''}" data-npc-peek-mult-wrap="1">
          <button class="mult-btn" data-npc-peek-mult-delta="-1" type="button">−</button>
          <span class="mult-num">${mult}</span>
          <button class="mult-btn" data-npc-peek-mult-delta="1" type="button">+</button>
        </span>
      </span>
    </div>
    ${renderNpcAbilityGrid(skin)}
    ${renderNpcSaveRow(skin)}
  `;
}

function renderNpcAbilityGrid(skin) {
  const abs = (skin.snapshot && skin.snapshot.abilities) || {};
  return `<div class="node-mon-abilities">
    ${_ABIL_KEYS.map(({k, label}) => {
      const score = _scoreOf(abs[k] || abs[k.toUpperCase()] || abs[label] || 10);
      const mod = _modOf(score);
      return `<div class="node-mon-abil" data-npc-peek-abil="${k}" title="Roll ${label} check (Shift = advantage, Alt = disadvantage)">
                <div class="abil-label">${label}</div>
                <div class="abil-score">${score}</div>
                <div class="abil-mod">${_fmtMod(mod)}</div>
              </div>`;
    }).join('')}
  </div>`;
}

function renderNpcSaveRow(skin) {
  const sn = skin.snapshot || {};
  const abs = sn.abilities || {};
  const saves = sn.saves || {};
  return `<div class="node-mon-saves">
    ${_ABIL_KEYS.map(({k, label}) => {
      const score = _scoreOf(abs[k] || abs[k.toUpperCase()] || abs[label] || 10);
      const baseMod = _modOf(score);
      const explicit = saves[k] != null ? saves[k]
                     : saves[k.toUpperCase()] != null ? saves[k.toUpperCase()]
                     : saves[label] != null ? saves[label]
                     : null;
      const proficient = explicit != null && explicit !== '';
      const bonus = proficient ? (parseInt(explicit) || baseMod) : baseMod;
      return `<button class="node-mon-save-btn ${proficient ? 'proficient' : ''}"
                      data-npc-peek-save="${k},${bonus},${proficient ? 1 : 0}"
                      type="button" title="Roll ${label} saving throw (Shift = advantage, Alt = disadvantage)">
                ${label}
                <span class="save-bonus">${_fmtMod(bonus)}</span>
              </button>`;
    }).join('')}
  </div>`;
}

// Wire the NPC peek interactions. Differences from encounter:
// • Operates on node.fields.skin (single object, not an array)
// • Every state change calls markDirty() — NPC peek state PERSISTS
// • Display name in roll dispatches is the NPC's title, not the monster name
function wireNpcPeekClicks(nodeEl, node) {
  if (node.type !== 'npc') return;
  const skin = node.fields && node.fields.skin;
  if (!skin || !skin.snapshot) return;
  const sn = skin.snapshot;
  const npcName = node.title || 'NPC';

  // Idempotent wireup — strip stale listeners by clone-replacing each
  // button. Same rationale as wireMonsterRollClicks.
  const stripSelectors = [
    'button[data-npc-roll]',
    'button[data-npc-trigger]',
    'button[data-npc-edit]',
    'button[data-npc-peek-toggle]',
    'button[data-npc-peek-deact]',
    'button[data-npc-readout]',
    'button[data-npc-show-hidden]',
    'button[data-npc-peek-mult-delta]',
    'button[data-npc-hp-tick]',
    'button[data-npc-hp-undo]',
    'input[data-npc-peek-hp]',
    'button[data-ov-action]',
    // NPC peek-body rollables — same accumulation issue
    '[data-npc-peek-abil]',
    'button[data-npc-peek-save]',
    // Stage 46: spell buttons on NPC stat-skin cards.
    'button[data-npc-spell]',
  ];
  stripSelectors.forEach(sel => {
    nodeEl.querySelectorAll(sel).forEach(btn => {
      const fresh = btn.cloneNode(true);
      btn.parentNode.replaceChild(fresh, btn);
    });
  });

  // Action attack / save-or-damage rolls
  nodeEl.querySelectorAll('button[data-npc-roll]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const actIdx = parseInt(btn.dataset.npcRoll);
      const a = (sn.actions || [])[actIdx];
      if (!a) return;
      dispatchNpcRoll(node, skin, a, _advFromEvent(e));
    });
  });

  // NPC trigger buttons (special_abilities)
  nodeEl.querySelectorAll('button[data-npc-trigger]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const sIdx = parseInt(btn.dataset.npcTrigger);
      const specials = sn.special_abilities || sn.special || [];
      const s = specials[sIdx];
      if (!s) return;
      dispatchNpcRoll(node, skin, s, _advFromEvent(e));
    });
  });

  // Stage 46: NPC spell buttons. data-npc-spell="<refIdx>" indexes into
  // sn.spells (the [{spell_id, usage}] array attached in the Workshop).
  nodeEl.querySelectorAll('button[data-npc-spell]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const refIdx = parseInt(btn.dataset.npcSpell);
      if (!Array.isArray(sn.spells)) return;
      const ref = sn.spells[refIdx];
      if (!ref) return;
      dispatchNpcSpell(node, skin, ref, _advFromEvent(e));
    });
  });


  // NPC statblock readout button (📖) — same modal used by encounter monsters.
  nodeEl.querySelectorAll('button[data-npc-readout]').forEach(btn => {
    btn.addEventListener('mousedown', e => e.stopPropagation());
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const raw = btn.dataset.npcReadout || '';
      const idx = raw.indexOf('|');
      const monsterId = idx >= 0 ? raw.slice(0, idx) : raw;
      const fallbackName = idx >= 0 ? raw.slice(idx + 1) : '';
      openStatblockReadout(monsterId, fallbackName);
    });
  });

  // Show hidden NPC actions/triggers so they can be restored via ✎.
  nodeEl.querySelectorAll('button[data-npc-show-hidden]').forEach(btn => {
    btn.addEventListener('mousedown', e => e.stopPropagation());
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      skin._showHidden = !skin._showHidden;
      refreshNodeFace(node);
      wireNpcPeekClicks(node.el, node);
    });
  });

  // ✎ open NPC override editor
  nodeEl.querySelectorAll('button[data-npc-edit]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const parts = btn.dataset.npcEdit.split('-');
      const i    = parseInt(parts[0]);
      const kind = parts[1];
      const cur = skin._editingAction;
      if (cur && cur.kind === kind && cur.i === i) {
        skin._editingAction = null;
      } else {
        skin._editingAction = { kind, i };
      }
      refreshNodeFace(node);
      wireMonsterRollClicks(node.el, node);
      wireTrapRollClicks(node.el, node);
      wireSceneHazardClicks(node.el, node);
      wireNpcPeekClicks(node.el, node);
      redrawEdges();
    });
  });

  // NPC override editor: apply / cancel / clear
  nodeEl.querySelectorAll('.node-mon-override[data-npc-override]').forEach(panel => {
    if (!skin._editingAction) return;
    const { kind, i } = skin._editingAction;
    const list = kind === 'trigger'
      ? (sn.special_abilities || sn.special || [])
      : (sn.actions || []);
    const a = list[i];
    if (!a) return;

    panel.querySelectorAll('input, select, textarea').forEach(el => {
      el.addEventListener('mousedown', (ev) => ev.stopPropagation());
      el.addEventListener('click',     (ev) => ev.stopPropagation());
    });

    panel.querySelectorAll('button[data-ov-action]').forEach(btn => {
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const what = btn.dataset.ovAction;
        if (what === 'cancel') {
          skin._editingAction = null;
        } else if (what === 'clear') {
          delete a._override;
          skin._editingAction = null;
          markDirty();
        } else if (what === 'apply') {
          const next = {};
          panel.querySelectorAll('[data-ov-key]').forEach(input => {
            const k = input.dataset.ovKey;
            if (input.type === 'checkbox') {
              if (input.checked) next[k] = true;
              return;
            }
            const v = (input.value || '').trim();
            if (v !== '') next[k] = v;
          });
          if (next.saveDC) {
            const n = parseInt(next.saveDC);
            if (!isNaN(n)) next.saveDC = n;
          }
          if (next.name && next.name === a.name) {
            delete next.name;
          }
          if (Object.keys(next).length) {
            a._override = next;
          } else {
            delete a._override;
          }
          skin._editingAction = null;
          markDirty();
        }
        refreshNodeFace(node);
        wireMonsterRollClicks(node.el, node);
        wireTrapRollClicks(node.el, node);
        wireSceneHazardClicks(node.el, node);
        wireNpcPeekClicks(node.el, node);
        redrawEdges();
      });
    });
  });

  // Peek toggle — persistent, so call markDirty()
  nodeEl.querySelectorAll('button[data-npc-peek-toggle]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      skin.peek_open = !skin.peek_open;
      const body = nodeEl.querySelector('[data-npc-peek-body="1"]');
      if (body) body.classList.toggle('open', skin.peek_open);
      btn.classList.toggle('open', skin.peek_open);
      btn.textContent = skin.peek_open ? '▼ peek' : '▶ peek';
      markDirty();
    });
  });

  // Deactivate — persistent
  nodeEl.querySelectorAll('button[data-npc-peek-deact]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      skin.deactivated = !skin.deactivated;
      const cardEl = nodeEl.querySelector('.node-mon[data-npc-card]');
      if (cardEl) cardEl.classList.toggle('deactivated', skin.deactivated);
      btn.classList.toggle('is-deactivated', skin.deactivated);
      btn.textContent = skin.deactivated ? '▶' : '⏸';
      btn.title = skin.deactivated
        ? 'Reactivate this NPC'
        : 'Sideline this NPC (kept on the canvas, just out of the fight)';
      markDirty();
    });
  });

  // HP — persistent. Mirrors encounter monster HP editing:
  //   • focus selects the value
  //   • plain number sets absolute HP
  //   • +N / -N applies a delta from current HP
  //   • Enter commits, Escape reverts, blur commits if changed
  //   • ↶ swaps current HP with the one-step previous value
  const _commitNpcHp = (raw) => {
    if (raw === null || raw === undefined) return;
    const s = String(raw).trim();
    if (!s) {
      refreshNodeFace(node);
      return;
    }
    const cur = (typeof skin.hp_current === 'number') ? skin.hp_current : (parseInt((skin.snapshot || {}).hp) || 0);
    let next;
    const deltaMatch = s.match(/^([+-])\s*(\d+)$/);
    if (deltaMatch) {
      const sign = deltaMatch[1] === '-' ? -1 : 1;
      const n = parseInt(deltaMatch[2], 10);
      next = cur + sign * n;
    } else {
      const abs = parseInt(s, 10);
      if (Number.isNaN(abs)) {
        refreshNodeFace(node);
        return;
      }
      next = abs;
    }
    if (next === cur) {
      refreshNodeFace(node);
      return;
    }
    skin._hpPrev = cur;
    skin.hp_current = next;
    const cardEl = nodeEl.querySelector('.node-mon[data-npc-card]');
    if (cardEl) cardEl.classList.toggle('dead', skin.hp_current <= 0);
    refreshNodeFace(node);
    markDirty();
  };

  nodeEl.querySelectorAll('input[data-npc-peek-hp]').forEach(inp => {
    inp.addEventListener('mousedown', (e) => e.stopPropagation());
    inp.addEventListener('click', (e) => e.stopPropagation());
    inp.addEventListener('focus', () => {
      setTimeout(() => {
        try { inp.select(); } catch (_) { /* detached during refresh — ignore */ }
      }, 0);
    });
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        inp.dataset.justCommitted = '1';
        _commitNpcHp(inp.value);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        inp.dataset.justCommitted = '1';
        refreshNodeFace(node);
      }
    });
    inp.addEventListener('blur', () => {
      if (inp.dataset.justCommitted === '1') return;
      const cur = (typeof skin.hp_current === 'number') ? skin.hp_current : (parseInt((skin.snapshot || {}).hp) || 0);
      if (String(inp.value).trim() === String(cur)) return;
      _commitNpcHp(inp.value);
    });
  });

  nodeEl.querySelectorAll('button[data-npc-hp-tick]').forEach(btn => {
    btn.addEventListener('mousedown', (e) => e.stopPropagation());
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const d = parseInt(btn.dataset.npcHpTick);
      if (!d) return;
      _commitNpcHp((d > 0 ? '+' : '') + d);
    });
  });

  nodeEl.querySelectorAll('button[data-npc-hp-undo]').forEach(btn => {
    btn.addEventListener('mousedown', (e) => e.stopPropagation());
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (typeof skin._hpPrev !== 'number') return;
      const cur = (typeof skin.hp_current === 'number') ? skin.hp_current : (parseInt((skin.snapshot || {}).hp) || 0);
      skin.hp_current = skin._hpPrev;
      skin._hpPrev = cur;
      const cardEl = nodeEl.querySelector('.node-mon[data-npc-card]');
      if (cardEl) cardEl.classList.toggle('dead', skin.hp_current <= 0);
      refreshNodeFace(node);
      markDirty();
    });
  });

  // Multiplier — persistent (rare for NPCs but cheap)
  nodeEl.querySelectorAll('button[data-npc-peek-mult-delta]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const delta = parseInt(btn.dataset.npcPeekMultDelta);
      const cur = (typeof skin.mult === 'number' && skin.mult >= 1) ? skin.mult : 1;
      skin.mult = Math.max(1, Math.min(20, cur + delta));
      const wrap = nodeEl.querySelector('[data-npc-peek-mult-wrap="1"]');
      if (wrap) {
        const numEl = wrap.querySelector('.mult-num');
        if (numEl) numEl.textContent = String(skin.mult);
        wrap.classList.toggle('active', skin.mult > 1);
      }
      markDirty();
    });
  });

  // Ability checks
  nodeEl.querySelectorAll('[data-npc-peek-abil]').forEach(el => {
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      const k = el.dataset.npcPeekAbil;
      const abs = sn.abilities || {};
      const score = _scoreOf(abs[k] || abs[k.toUpperCase()] || 10);
      const mod = _modOf(score);
      const label = _ABIL_KEYS.find(a => a.k === k).label;
      b20RollMonsterAbility(npcName, sn.cr || '', sn.ac || '', sn.hp || '', label, mod, _advFromEvent(e));
    });
  });

  // Saving throws
  nodeEl.querySelectorAll('button[data-npc-peek-save]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const parts = btn.dataset.npcPeekSave.split(',');
      const k = parts[0];
      const bonus = parseInt(parts[1]) || 0;
      const proficient = parts[2] === '1';
      const label = _ABIL_KEYS.find(a => a.k === k).label;
      b20RollMonsterSavingThrow(npcName, sn.cr || '', sn.ac || '', sn.hp || '', label, bonus, proficient, _advFromEvent(e));
    });
  });
}

// Dispatch a roll from an NPC's stat-skin action. Display name is the
// NPC's own title, not the source monster — the chat card reads
// "Vrakar — Bite +5", not "Vrakar — Goblin: Bite +5".

function _substituteNpcSkinName(text, sourceName, displayName) {
  let out = _substituteMonsterName(text || '', sourceName || '', displayName || 'NPC');

  // Workshop stat blocks may have a formal name like "Vecna the Archlich"
  // while the prose uses only "Vecna". Also handle common comma titles.
  const aliases = [];
  const src = String(sourceName || '').trim();
  if (src) {
    aliases.push(src);
    const commaBase = src.split(',')[0].trim();
    if (commaBase && commaBase !== src) aliases.push(commaBase);
    const theBase = src.split(/\s+the\s+/i)[0].trim();
    if (theBase && theBase !== src) aliases.push(theBase);
  }

  aliases
    .filter(Boolean)
    .sort((a, b) => b.length - a.length)
    .forEach(alias => {
      const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      out = out.replace(new RegExp('\\b' + escaped + '\\b', 'gi'), displayName || 'NPC');
    });

  return out;
}

function dispatchNpcRoll(node, skin, action, advantage) {
  const sn = skin.snapshot || {};
  const displayName = node.title || 'NPC';
  const cr = sn.cr || '';
  const ac = sn.ac || '';
  const hp = sn.hp || '';

  const resolved = resolveAbilityMechanics(action);

  if (resolved.toHit || resolved.toHit === 0) {
    let damages = action.damages && action.damages.length
  ? [...action.damages]
  : (resolved.damage ? [resolved.damage] : ['1d6']);

let damageTypes = action.damageTypes && action.damageTypes.length
  ? [...action.damageTypes]
  : [resolved.damageType || 'damage'];

if (resolved.extra) {
  damages.push(resolved.extra);
  damageTypes.push(resolved.extraType || 'damage');
}
    b20RollMonsterAttack(displayName, cr, ac, hp, {
      name: resolved.name,
      toHit: resolved.toHit,
      damages, damageTypes,
      attackType: resolved.attackType || 'Melee',
      reach: resolved.reach || '',
      range: resolved.range || '',
      // Stage 38: substitute the skin's source name with the NPC's title in
      // the prose, so the description reads as the NPC, not the stat block.
      description: _substituteNpcSkinName(resolved.desc || '', sn.name, displayName)
    }, advantage);
    // Description rides inside the attack card — see dispatchMonsterRoll
    // for the same rationale on the encounter side.
    return;
  }
  const saveDC      = resolved.saveDC      || 12;
  const saveAbility = resolved.saveAbility || 'DEX';
  const dmgFormula  = resolved.damage      || '2d6';
  const dmgType     = resolved.damageType  || 'damage';
  const saveDamages = resolved.damage ? [resolved.damage] : ['2d6'];
const saveDamageTypes = [resolved.damageType || 'damage'];

if (resolved.extra) {
  saveDamages.push(resolved.extra);
  saveDamageTypes.push(resolved.extraType || 'damage');
}

b20RollMonsterSave(displayName,  cr,  ac,  hp,  resolved.name,  saveAbility,  saveDC,  saveDamages,  saveDamageTypes);
  if (resolved.desc && String(resolved.desc).trim()) {
    // v1.3.78: manual Flavor / Description Text overrides should be sent
    // exactly as edited; only generated/source prose gets boilerplate
    // stripping. Stage 38: also substitute the skin's source name with the
    // NPC's title.
    const hasManualDescOverride = !!(action && action._override && action._override.desc && String(action._override.desc).trim());
    const proseForVtt = hasManualDescOverride ? resolved.desc : stripSaveBoilerplate(resolved.desc);
    const cleanDesc = _substituteNpcSkinName(proseForVtt, sn.name, displayName);
    if (cleanDesc && String(cleanDesc).trim()) {
      b20SendFlavor(displayName, cr, ac, hp, resolved.name, cleanDesc, 300);
    }
  }
}

// Stage 46: NPC spell dispatch. Like dispatchMonsterSpell but uses
// node.title as the display name (NPCs are singletons — no per-instance
// override system) and pulls DC/attack bonus straight off the snapshot.
function dispatchNpcSpell(node, skin, attachRef, advantage) {
  if (!attachRef) return;
  const spell = _spellByRef(attachRef);
  if (!spell) {
    if (typeof showToast === 'function') {
      showToast('Spell not found in compendium', true);
    }
    return;
  }
  const sn = skin.snapshot || {};
  const displayName = node.title || 'NPC';
  const cr = sn.cr || '';
  const ac = sn.ac || '';
  const hp = sn.hp || '';
  const dc = sn.spell_save_dc != null ? sn.spell_save_dc : null;
  const ab = sn.spell_attack_bonus || '';
  const subbed = Object.assign({}, spell, {
    description:   _substituteNpcSkinName(spell.description   || '', sn.name, displayName),
    higher_levels: _substituteNpcSkinName(spell.higher_levels || '', sn.name, displayName),
  });
  b20RollMonsterSpell(displayName, cr, ac, hp, subbed, attachRef, dc, ab, advantage);
}

// Stage 46: Spell dispatch from the encounter card. Reads the cached
// spell row by id, then routes to b20RollMonsterSpell with the
// casting monster's name + DC + attack bonus. Mirrors dispatchMonsterRoll
// for action/trigger but goes through the spell card path instead.
function dispatchMonsterSpell(imported, attachRef, advantage, dispatchNode) {
  if (!attachRef) return;
  const spell = _spellByRef(attachRef);
  if (!spell) {
    // Should be filtered out at render time, but defensive:
    if (typeof showToast === 'function') {
      showToast('Spell not found in compendium', true);
    }
    return;
  }
  const sn = imported.snapshot || {};
  const displayName = _monsterDisplayName(imported, dispatchNode);
  const cr = sn.cr || '';
  const ac = sn.ac || '';
  const hp = sn.hp || '';
  const dc = sn.spell_save_dc != null ? sn.spell_save_dc : null;
  const ab = sn.spell_attack_bonus || '';
  // Substitute the source monster name in the prose so a re-skinned
  // group's spells read with the override name (Stage 38 pattern).
  const subbed = Object.assign({}, spell, {
    description:   _substituteNpcSkinName(spell.description   || '', sn.name, displayName),
    higher_levels: _substituteNpcSkinName(spell.higher_levels || '', sn.name, displayName),
  });
  b20RollMonsterSpell(displayName, cr, ac, hp, subbed, attachRef, dc, ab, advantage);
}

function dispatchMonsterInitiative(imported, advantage, node) {
  const sn = imported.snapshot || {};
  const explicit = String(sn.initiative_modifier ?? sn.initiative ?? '').trim();
  const modifier = /^[+-]?\d+$/.test(explicit) ? Number(explicit) : _modOf(_scoreOf(sn.abilities?.dex));
  b20Send({
    action: 'roll',
    type: 'initiative',
    character: b20MakeMonsterChar(_monsterDisplayName(imported, node), sn.cr || '', sn.ac || '', sn.hp || ''),
    name: 'Initiative',
    roll: '1d20' + _fmtMod(modifier),
    initiative: _fmtMod(modifier),
    advantage: advantage || 0,
    whisper: 0
  });
}

function dispatchMonsterRoll(imported, action, advantage, dispatchNode) {
  if (ecbIsInformational(action)) {
    const sn=imported.snapshot||{};
    b20SendFlavor(_monsterDisplayName(imported,dispatchNode),sn.cr||'',sn.ac||'',sn.hp||'',action.name||'Ability',ecbActionInfo(action)||'No details provided.',0);
    return;
  }
  const sn = imported.snapshot || {};
  // Display name uses _monsterDisplayName so per-instance nameOverride
  // (Stage 19) flows through to the VTT — without that, "Billy the Ankheg"
  // would still show as "A — Ankheg" in chat. The helper handles the
  // letter + descriptor + override-vs-source-name precedence.
  // Stage 32: dispatchNode is the encounter node, used to look up the
  // group-level name override (e.g., the whole group renamed Ankheg →
  // Null Maw). Optional — older callers (NPC stat-skin path) can omit.
  const displayName = _monsterDisplayName(imported, dispatchNode);
  const cr = sn.cr || '';
  const ac = sn.ac || '';
  const hp = sn.hp || '';

  const resolved = resolveAbilityMechanicsForMonster(action, imported);
  // Order: dice card first (the mechanically important part), then the
  // prose description as one or more flavor cards (chunked so long
  // descriptions don't get visually clipped in the VTT chat bubble).
  if (resolved.toHit || resolved.toHit === 0) {
    // Build damages/damageTypes arrays — primary first, then extra (rider)
    // if present. Beyond20's attack card supports multi-damage natively
    // and renders each as its own dice block on the same chat card.
    let damages, damageTypes;
    if (action.damages && action.damages.length) {
      // Action carried explicit arrays — respect them, but layer the
      // resolved extra on top if the resolver/override produced one and
      // it wasn't already there.
      damages     = [...action.damages];
      damageTypes = [...(action.damageTypes || [])];
      if (resolved.extra && damages.length === 1) {
        damages.push(resolved.extra);
        damageTypes.push(resolved.extraType || 'damage');
      }
    } else {
      damages     = resolved.damage ? [resolved.damage] : ['1d6'];
      damageTypes = [resolved.damageType || 'damage'];
      if (resolved.extra) {
        damages.push(resolved.extra);
        damageTypes.push(resolved.extraType || 'damage');
      }
    }
    b20RollMonsterAttack(displayName, cr, ac, hp, {
      name: resolved.name,
      toHit: resolved.toHit,
      damages, damageTypes,
      attackType: resolved.attackType || 'Melee',
      reach: resolved.reach || '',
      range: resolved.range || '',
      // Stage 38: substitute source monster name in prose so a re-skinned
      // group reads "The Null Maw spits…" instead of "The ankheg spits…".
      description: _substituteNpcSkinName(resolved.desc || '', sn.name, displayName)
    }, advantage);
    // Beyond20 renders the description inside the attack card, so we
    // don't send a separate flavor card here — that produced visible
    // duplication. (Save-or-damage path below DOES send flavor, since
    // its two cards only carry the DC announcement and damage; the
    // action's prose has nowhere else to land.)
    return;
  }
  // Save-or-damage path. As of Stage 27, b20RollMonsterSave emits ONE
  // damage-card with a native save banner (no separate announce card),
  // and we strip the standard "Each creature… DC X… save" boilerplate
  // from the prose so what flows through is just imagery (e.g.,
  // "spits acid in a line 30 feet long"). Falls back to the unstripped
  // prose if stripping would leave too little.
  const saveDC      = resolved.saveDC      || 12;
  const saveAbility = resolved.saveAbility || 'DEX';
  const dmgFormula  = resolved.damage      || '2d6';
  const dmgType     = resolved.damageType  || 'damage';
  b20RollMonsterSave(displayName, cr, ac, hp, resolved.name, saveAbility, saveDC, dmgFormula, dmgType);
  if (resolved.desc && String(resolved.desc).trim()) {
    // v1.3.78: If the DM typed/edited Flavor / Description Text in the
    // override editor, send that exact text to VTT. Only auto/generated
    // source prose should be stripped down to its non-mechanical flavor
    // sentence. This lets the textarea act as a true editable VTT output
    // box instead of being silently reduced to one sentence.
    const hasManualDescOverride = !!(action && action._override && action._override.desc && String(action._override.desc).trim());
    const proseForVtt = hasManualDescOverride ? resolved.desc : stripSaveBoilerplate(resolved.desc);
    const cleanDesc = _substituteNpcSkinName(proseForVtt, sn.name, displayName);
    if (cleanDesc && String(cleanDesc).trim()) {
      // Single damage card + flavor, so delay only by ~300ms (was 600
      // back when b20RollMonsterSave fired two staggered cards).
      b20SendFlavor(displayName, cr, ac, hp, resolved.name, cleanDesc, 300);
    }
  }
}

function commitOpenNodeFromForm() {
  if (!openNodeId) return;
  // Frame-node editing path: openNodeId is prefixed `__frame__` and the
  // active node lives in either campaignBlocks or arcBlocks per the tier
  // recorded at open time.
  if (typeof openNodeId === 'string' && openNodeId.startsWith('__frame__')) {
    const cn = spOpenFrameNode;
    if (!cn) return;
    cn.title = spTitle.value || (BLOCK_TYPES[cn.type]?.defaultTitle || 'Untitled');
    cn.fields = cn.fields || {};
    spBody.querySelectorAll('[data-field-key]').forEach(el => {
      cn.fields[el.dataset.fieldKey] = el.value;
    });
    const def = BLOCK_TYPES[cn.type] || BLOCK_TYPES.scene;
    const sumField = (def.fields || []).find(f => f.summary);
    if (sumField) cn.summary = cn.fields[sumField.key] || '';
    if (spOpenFrameNodeTier === 'arc') {
      renderArcFrame();
      markArcDirty();
    } else {
      renderCampaignFrame();
      markCampaignDirty();
    }
    return;
  }
  const node = state.nodes.get(openNodeId);
  if (!node) return;
  // Title
  node.title = spTitle.value || (BLOCK_TYPES[node.type]?.defaultTitle || 'Untitled');
  if (node.type === 'brainstorm') {
    ensureCanvasGroupForBrainstormNode(node, node.title);
    node._rqPendingBrainstormGroup = false;
  }
  // Fields
  const def = BLOCK_TYPES[node.type] || BLOCK_TYPES.scene;
  node.fields = node.fields || {};
  spBody.querySelectorAll('[data-field-key]').forEach(el => {
    node.fields[el.dataset.fieldKey] = el.value;
  });
  // Update summary on the face from whichever field is marked summary:true
  const sumField = (def.fields || []).find(f => f.summary);
  if (sumField) {
    node.summary = node.fields[sumField.key] || '';
  }
  refreshNodeFace(node);
  redrawEdges();
  // Routing: campaign- or arc-scope nodes write back to their respective
  // tier's blocks; session nodes follow the regular session autosave.
  if (node.scope === 'campaign') {
    const idx = sessionState.campaignBlocks.nodes.findIndex(n => n.id === node.id);
    if (idx >= 0) {
      sessionState.campaignBlocks.nodes[idx] = {
        ...sessionState.campaignBlocks.nodes[idx],
        title: node.title, x: node.x, y: node.y,
        summary: node.summary, fields: node.fields,
      };
    }
    markCampaignDirty();
  } else if (node.scope === 'arc') {
    const idx = sessionState.arcBlocks.nodes.findIndex(n => n.id === node.id);
    if (idx >= 0) {
      sessionState.arcBlocks.nodes[idx] = {
        ...sessionState.arcBlocks.nodes[idx],
        title: node.title, x: node.x, y: node.y,
        summary: node.summary, fields: node.fields,
      };
    }
    markArcDirty();
  } else {
    markDirty();
  }
}

// ── FOCUS MODE ────────────────────────────────────────────
// Focus mode tiles a multi-node selection into a grid for play. Each tile
// is a rich, readable rendering of one node — same data as the canvas
// face, but bigger fonts, full prose, all roll buttons easily clickable.
// Selection-driven: enterFocusMode reads state.selectedNodes; if empty,
// it tries to fall back to the most recently clicked node.

let inFocusMode = false;

// Keep the topbar Focus button's disabled state in sync with the current
// canvas selection. Called from selection-mutator wrappers below.
// ── SEARCH ENGINE ─────────────────────────────────────────
// Builds an in-memory index across all sessions / campaign frames /
// arc frames in the current campaign. Re-built on demand; stale state is
// fine since the current canvas's nodes are also separately reflected
// from state.nodes (so edits land before persistence completes).

let searchIndex = null;       // [{id, title, type, scope, source, searchText, snippetText, node, edges?}]
let searchActiveIdx = -1;     // currently-highlighted result row (for keyboard nav)
let searchActiveSurface = null; // 'topbar' | 'modal'

// Build (or rebuild) the search index from in-memory session/campaign/arc
// data. Cheap because we already loaded all the blocks at picker time.
function buildSearchIndex() {
  const idx = [];
  const cid = sessionState.currentCampaignId;
  // Only sessions in the current campaign — your stated default.
  const sessionsInScope = (sessionState.sessions || [])
    .filter(s => !cid || String(s.campaign_id) === String(cid));
  // Map sessionId -> session row, for source labels and recency
  const sessionMap = new Map(sessionsInScope.map(s => [String(s.id), s]));
  // Same for arcs (used to label arc-frame results)
  const arcMap = new Map((sessionState.arcs || []).map(a => [String(a.id), a]));

  // 1) Canvas (session-scope) nodes from every session's blocks
  sessionsInScope.forEach(sess => {
    const blocks = sess.blocks && typeof sess.blocks === 'object' ? sess.blocks : null;
    if (!blocks) return;
    (blocks.nodes || []).forEach(n => {
      // Skip frame-tier nodes that happen to be embedded in this session's blocks
      // (some get pushed back to home_session blocks during demote) — we'll catch
      // them via the campaign/arc index passes below if they're current there.
      if (n.scope === 'campaign' || n.scope === 'arc') return;
      idx.push(makeIndexEntry(n, 'session', {
        kind: 'session',
        sessionId: sess.id,
        sessionTitle: sess.title || 'Untitled session',
        updatedAt: sess.updated_at || sess.session_date || '',
      }));
    });
  });

  // 2) Campaign-scope nodes (current campaign only)
  const currentCamp = (sessionState.campaigns || []).find(c => String(c.id) === String(cid));
  if (currentCamp && currentCamp.blocks && currentCamp.blocks.nodes) {
    currentCamp.blocks.nodes.forEach(n => {
      idx.push(makeIndexEntry(n, 'campaign', {
        kind: 'campaign',
        campaignId: currentCamp.id,
        sessionId: n.home_session_id,
        sessionTitle: (sessionMap.get(String(n.home_session_id)) || {}).title || '',
      }));
    });
  }

  // 3) Arc-scope nodes for every arc in the current campaign
  const arcsInScope = (sessionState.arcs || []).filter(a => !cid || String(a.campaign_id) === String(cid));
  arcsInScope.forEach(arc => {
    if (!arc.blocks || !arc.blocks.nodes) return;
    arc.blocks.nodes.forEach(n => {
      idx.push(makeIndexEntry(n, 'arc', {
        kind: 'arc',
        arcId: arc.id,
        arcName: arc.name || 'Untitled arc',
        sessionId: n.home_session_id,
        sessionTitle: (sessionMap.get(String(n.home_session_id)) || {}).title || '',
      }));
    });
  });

  // 4) Edge index — collected from every session's blocks. Cross-scope
  // edges exist on whichever session blocks they were authored in, so
  // we union them all. Keyed by node-id for O(1) neighbor lookup.
  const edgesByNode = new Map();   // nodeId -> [{ otherNodeId, label, dir, sourceSessionId }]
  const addEdgeIndex = (a, b, label, dir, sourceSess) => {
    if (!edgesByNode.has(a)) edgesByNode.set(a, []);
    edgesByNode.get(a).push({ otherNodeId: b, label: label || '', dir, sourceSessionId: sourceSess, asFrom: true });
    if (!edgesByNode.has(b)) edgesByNode.set(b, []);
    edgesByNode.get(b).push({ otherNodeId: a, label: label || '', dir, sourceSessionId: sourceSess, asFrom: false });
  };
  sessionsInScope.forEach(sess => {
    const blocks = sess.blocks && typeof sess.blocks === 'object' ? sess.blocks : null;
    if (!blocks || !Array.isArray(blocks.edges)) return;
    blocks.edges.forEach(e => {
      if (!e.from_node || !e.to_node) return;
      addEdgeIndex(e.from_node, e.to_node, e.label || '', e.dir || 'forward', sess.id);
    });
  });

  // Also build a node-id -> entry index for quick lookup during neighbor rendering
  const entryById = new Map();
  idx.forEach(e => entryById.set(e.id, e));

  searchIndex = { entries: idx, edgesByNode, entryById };
  return searchIndex;
}

function makeIndexEntry(node, scope, source) {
  // Concatenate every string-valued field for searching. Snippet text is
  // a slightly trimmed version (used for the result preview).
  const titleText   = (node.title   || '').toString();
  const summaryText = (node.summary || '').toString();
  const fields      = node.fields   || {};
  const fieldStrs   = [];
  Object.keys(fields).forEach(k => {
    const v = fields[k];
    if (typeof v === 'string') fieldStrs.push(v);
    else if (Array.isArray(v)) {
      // Encounter monsters live in fields.monsters as objects — pull their names + flavors
      v.forEach(item => {
        if (item && typeof item === 'object') {
          if (item.snapshot && item.snapshot.name) fieldStrs.push(item.snapshot.name);
          if (item.flavorDesc) fieldStrs.push(item.flavorDesc);
          if (item.nameOverride) fieldStrs.push(item.nameOverride);
          // Stage 36: action-name overrides on this monster's snapshot
          // (e.g. "Acid Spray" → "Gelatinous Burst") so a session search
          // for the renamed ability finds the encounter.
          if (item.snapshot) {
            const collectOv = (arr) => {
              if (!Array.isArray(arr)) return;
              arr.forEach(a => {
                if (a && a._override && a._override.name) fieldStrs.push(a._override.name);
              });
            };
            collectOv(item.snapshot.actions);
            collectOv(item.snapshot.special_abilities || item.snapshot.special);
          }
        }
      });
    } else if (v && typeof v === 'object') {
      // Stage 32: group-name overrides are a flat string-valued map under
      // fields.groupNameOverrides. Index every override so searching for
      // "Null Maw" finds encounters where the DM has skinned that name in.
      if (k === 'groupNameOverrides') {
        Object.values(v).forEach(s => {
          if (typeof s === 'string' && s.trim()) fieldStrs.push(s);
        });
        return;
      }
      // NPC skin etc.
      if (v.snapshot && v.snapshot.name) fieldStrs.push(v.snapshot.name);
    }
  });
  const fieldsBlob = fieldStrs.join('\n');
  // Table-type nodes carry their cell content in a `table` payload. Flatten
  // headers + every cell so users can search a table by its contents
  // (e.g. find a random encounter table that has "Mimic" on row 7).
  let tableBlob = '';
  if (node.table && Array.isArray(node.table.headers) && Array.isArray(node.table.rows)) {
    const cells = [];
    node.table.headers.forEach(h => { if (h) cells.push(h); });
    node.table.rows.forEach(r => (r || []).forEach(c => { if (c) cells.push(String(c)); }));
    tableBlob = cells.join('\n');
  }
  const allText = [titleText, summaryText, fieldsBlob, tableBlob].join('\n');
  return {
    id: node.id,
    title: titleText || (BLOCK_TYPES[node.type]?.defaultTitle || 'Untitled'),
    type: node.type,
    scope,
    source,
    searchText: allText.toLowerCase(),
    snippetText: [summaryText, fieldsBlob, tableBlob].join(' ').slice(0, 600),
    node,
  };
}

// Run a query against the index. Returns ranked results (max 50).
function runSearch(query) {
  const q = (query || '').trim().toLowerCase();
  if (!q) return [];
  if (!searchIndex) buildSearchIndex();
  const entries = searchIndex.entries;
  const hits = [];
  entries.forEach(e => {
    const titleMatch   = e.title.toLowerCase().includes(q);
    const allTextMatch = e.searchText.includes(q);
    if (!allTextMatch) return;
    let score = 0;
    if (titleMatch) score += 100;
    if (e.searchText.startsWith(q)) score += 5;
    // Recency bump — newer sessions float up
    if (e.source && e.source.updatedAt) {
      const ts = Date.parse(e.source.updatedAt);
      if (!isNaN(ts)) score += Math.min(20, (ts - 1700000000000) / 1e10);
    }
    hits.push({ ...e, score });
  });
  hits.sort((a, b) => b.score - a.score);
  // Stage 40: dedupe versions of the same node — when the user has
  // copied a session via Stage 39, the same scene/NPC/etc. exists in
  // multiple sessions with fresh ids but identical title+type. Group
  // them by (type|scope|normalized-title) and keep the most-recently-
  // sourced one as the headline; attach the rest as `olderVersions`
  // so the renderer can show a "+N older" badge with diff hints.
  return _dedupeVersions(hits, q).slice(0, 50);
}

// Group hits by (type, scope, normalized title) and pick the most
// recently sourced one as the visible result. Tags it with .olderVersions
// (everything else in the group) and .pertinentTokens (any words present
// in older versions but missing in the newest, so the user knows when
// a stale copy may have details that didn't survive a session-to-session
// duplicate-and-edit cycle).
//
// Only session-scope hits are deduped — campaign and arc nodes are
// already singletons by design (one row each, shared across sessions).
function _dedupeVersions(hits, query) {
  const groups = new Map();   // key -> [hit, hit, …] in their original score order
  const out = [];
  hits.forEach(h => {
    if (h.scope !== 'session') {
      out.push(h);    // pass through — frame-tier nodes don't have versions
      return;
    }
    const t = (h.title || '').trim().toLowerCase();
    if (!t) {
      // Untitled nodes can't be grouped reliably; treat as its own row.
      out.push(h);
      return;
    }
    const key = (h.type || '') + '|' + t;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(h);
  });
  // Within each group, sort by source recency (descending) so the
  // primary is the freshest. updatedAt is already a string we can parse;
  // missing values fall back to 0 so they sort last.
  const tsOf = h => {
    const u = h.source && h.source.updatedAt;
    if (!u) return 0;
    const v = Date.parse(u);
    return isNaN(v) ? 0 : v;
  };
  groups.forEach((arr) => {
    arr.sort((a, b) => tsOf(b) - tsOf(a));
    const primary = arr[0];
    const olders = arr.slice(1);
    if (olders.length) {
      // For each older version, compute pertinent tokens — words present
      // in this older that are absent in the primary. If empty, the
      // older has nothing the primary doesn't already say (e.g. it's a
      // pristine copy).
      const newerTokens = _tokensFor(primary.searchText);
      primary.olderVersions = olders.map(o => {
        const olderTokens = _tokensFor(o.searchText);
        const onlyOlder = [];
        olderTokens.forEach(tok => { if (!newerTokens.has(tok)) onlyOlder.push(tok); });
        // Sort by token length desc — longer tokens are usually more
        // distinctive; cap to keep the badge compact.
        onlyOlder.sort((a, b) => b.length - a.length);
        return { ...o, _pertinentTokens: onlyOlder.slice(0, 8) };
      });
      primary.olderHasPertinent = primary.olderVersions.some(o => o._pertinentTokens.length > 0);
    }
    out.push(primary);
  });
  // Re-sort by score (groups don't change which hit has the highest
  // score among themselves since we picked by recency — but groups vs
  // standalone hits need to interleave by score).
  out.sort((a, b) => b.score - a.score);
  return out;
}

// Tokenize searchText into a Set of distinctive lowercase words, with
// stopwords and short tokens dropped. Used by _dedupeVersions to compute
// "pertinent" tokens — words present in an older version that the newer
// one no longer contains.
const _SEARCH_STOPWORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'but', 'of', 'to', 'in', 'on', 'at', 'by',
  'for', 'with', 'from', 'is', 'are', 'was', 'were', 'be', 'been', 'being',
  'has', 'have', 'had', 'do', 'does', 'did', 'will', 'would', 'should',
  'could', 'may', 'might', 'must', 'can', 'this', 'that', 'these', 'those',
  'it', 'its', 'as', 'if', 'so', 'not', 'no', 'yes', 'all', 'any', 'some',
  'one', 'two', 'three', 'their', 'there', 'they', 'them', 'his', 'her',
  'he', 'she', 'we', 'us', 'our', 'you', 'your', 'i', 'me', 'my', 'mine',
  'who', 'what', 'when', 'where', 'why', 'how', 'than', 'then', 'into',
]);
function _tokensFor(text) {
  const out = new Set();
  if (!text) return out;
  String(text).toLowerCase().split(/[^a-z0-9'’-]+/).forEach(tok => {
    const t = tok.replace(/^[-']+|[-']+$/g, '');
    if (t.length < 4) return;
    if (_SEARCH_STOPWORDS.has(t)) return;
    out.add(t);
  });
  return out;
}

// Highlight the first occurrence of `query` (case-insensitive) inside text
// by wrapping it in <b>…</b>. Other occurrences are left alone — keeps
// the snippet legible.
function highlightMatch(text, query) {
  if (!text) return '';
  const q = (query || '').trim();
  if (!q) return escHtml(text);
  const idx = text.toLowerCase().indexOf(q.toLowerCase());
  if (idx < 0) return escHtml(text);
  const pre  = text.slice(0, idx);
  const mat  = text.slice(idx, idx + q.length);
  const post = text.slice(idx + q.length);
  return escHtml(pre) + '<b>' + escHtml(mat) + '</b>' + escHtml(post);
}

// Render a result row's HTML. Used by both topbar dropdown and modal.
function renderSearchRow(hit, query, isActive) {
  const def = BLOCK_TYPES[hit.type] || BLOCK_TYPES.scene;
  const scopeLabel =
    hit.scope === 'campaign' ? 'Campaign' :
    hit.scope === 'arc'      ? 'Arc'      :
    'Session';
  // Source label
  let sourceLabel = '';
  if (hit.source) {
    if (hit.source.kind === 'session') {
      sourceLabel = 'in ' + (hit.source.sessionTitle || 'session');
    } else if (hit.source.kind === 'campaign') {
      sourceLabel = 'campaign frame';
      if (hit.source.sessionTitle) sourceLabel += ' · home: ' + hit.source.sessionTitle;
    } else if (hit.source.kind === 'arc') {
      sourceLabel = 'arc: ' + (hit.source.arcName || 'arc');
      if (hit.source.sessionTitle) sourceLabel += ' · home: ' + hit.source.sessionTitle;
    }
  }
  // Snippet — show the area around the match
  let snippet = '';
  if (hit.snippetText) {
    const lc = hit.snippetText.toLowerCase();
    const i = lc.indexOf(query.toLowerCase());
    if (i >= 0) {
      const start = Math.max(0, i - 40);
      const end   = Math.min(hit.snippetText.length, i + query.length + 80);
      const segment = (start > 0 ? '…' : '') + hit.snippetText.slice(start, end) + (end < hit.snippetText.length ? '…' : '');
      snippet = highlightMatch(segment, query);
    } else {
      // Match was probably in title — show the start of the snippet
      snippet = escHtml(hit.snippetText.slice(0, 120) + (hit.snippetText.length > 120 ? '…' : ''));
    }
  }
  // Stage 40: older-versions badge — appears when the search has
  // collapsed multiple versions of this node (post-Stage-39 copies).
  // Bright variant when older versions actually contain pertinent
  // tokens the current version no longer has; muted variant when the
  // copies are essentially identical (informational only).
  const olderCount = (hit.olderVersions || []).length;
  const olderBadge = olderCount > 0
    ? `<button class="search-row-older ${hit.olderHasPertinent ? 'pertinent' : 'identical'}"
               data-older-toggle="${hit._idx}"
               type="button"
               title="${hit.olderHasPertinent
                 ? olderCount + ' older version' + (olderCount === 1 ? '' : 's') + ' contain words this version no longer has — click to compare'
                 : olderCount + ' older version' + (olderCount === 1 ? '' : 's') + ' (no significant differences) — click to view'}">
         ${hit.olderHasPertinent ? '⚠' : '◷'} ${olderCount} older
       </button>`
    : '';
  return `
    <div class="search-row ${isActive ? 'active' : ''}" data-search-row-idx="${hit._idx}">
      <span class="search-row-icon">${def.icon}</span>
      <div class="search-row-body">
        <div class="search-row-title">${highlightMatch(hit.title, query)}${olderBadge}</div>
        <div class="search-row-meta">
          <span class="search-row-typebadge">${escHtml(def.label)}</span>
          <span class="search-row-scopebadge ${hit.scope}">${scopeLabel}</span>
          <span class="search-row-source">${escHtml(sourceLabel)}</span>
        </div>
        ${snippet ? `<div class="search-row-snippet">${snippet}</div>` : ''}
      </div>
    </div>`;
}

// Stage 40: render the inline older-versions panel that drops in below
// a primary search row when the user clicks the "+N older" badge. Each
// older version shows its source session, the recency, and (when present)
// the list of "pertinent tokens" — words the older copy contains that
// the newer one doesn't, useful for spotting details that didn't survive
// a copy-then-edit cycle.
function renderOlderVersionsPanel(hit, query) {
  const olders = hit.olderVersions || [];
  if (!olders.length) return '';
  const rows = olders.map(o => {
    const src = o.source || {};
    const sessLabel = src.sessionTitle ? escHtml(src.sessionTitle) : 'unknown session';
    const dateStr = src.updatedAt
      ? escHtml(String(src.updatedAt).slice(0, 10))
      : '(no date)';
    let snippet = '';
    if (o.snippetText) {
      const lc = o.snippetText.toLowerCase();
      const i = lc.indexOf((query || '').toLowerCase());
      if (i >= 0) {
        const start = Math.max(0, i - 30);
        const end   = Math.min(o.snippetText.length, i + (query || '').length + 60);
        const segment = (start > 0 ? '…' : '') + o.snippetText.slice(start, end) + (end < o.snippetText.length ? '…' : '');
        snippet = highlightMatch(segment, query);
      }
    }
    const tokens = (o._pertinentTokens || []).filter(t =>
      t.toLowerCase() !== (query || '').toLowerCase()  // don't show the query word itself
    );
    const tokensHtml = tokens.length
      ? `<div class="search-older-tokens">
           <span class="search-older-tokens-label">older mentions:</span>
           ${tokens.map(t => '<span class="search-older-token">' + escHtml(t) + '</span>').join('')}
         </div>`
      : '<div class="search-older-tokens search-older-tokens-empty">(no distinctive differences from current version)</div>';
    return `
      <div class="search-older-row" data-older-idx="${o._idx != null ? o._idx : ''}">
        <div class="search-older-meta">
          <span class="search-older-session">${sessLabel}</span>
          <span class="search-older-date">${dateStr}</span>
        </div>
        ${snippet ? `<div class="search-older-snippet">${snippet}</div>` : ''}
        ${tokensHtml}
      </div>`;
  }).join('');
  return `
    <div class="search-older-panel" data-older-for="${hit._idx}">
      <div class="search-older-head">Earlier versions of "${escHtml(hit.title)}"</div>
      ${rows}
    </div>`;
}

// Run-and-render against a target container (topbar dropdown or modal results).
function refreshSearchUI(query, container, surface) {
  const hits = runSearch(query);
  // Tag with index so click handlers can map back; also stash query for
  // later use (older-versions panel highlights matches inside snippets).
  hits.forEach((h, i) => { h._idx = i; h._lastQuery = query; });
  searchActiveIdx = hits.length ? 0 : -1;
  searchActiveSurface = surface;
  if (!query.trim()) {
    container.innerHTML = '';
    if (surface === 'topbar') {
      document.getElementById('search-results').classList.remove('open');
    }
    return;
  }
  if (!hits.length) {
    container.innerHTML = '<div class="search-empty">No matches.</div>';
    if (surface === 'topbar') {
      document.getElementById('search-results').classList.add('open');
    }
    return;
  }
  // Cache the hit list on the container for click handler lookup
  container._searchHits = hits;
  container.innerHTML = hits.map((h, i) => renderSearchRow(h, query, i === searchActiveIdx)).join('');
  if (surface === 'topbar') {
    document.getElementById('search-results').classList.add('open');
  }
  // Wire row clicks
  container.querySelectorAll('.search-row').forEach((rowEl, i) => {
    rowEl.addEventListener('mousedown', (e) => {
      // Stage 40: clicking the "+N older" badge expands the older-versions
      // panel — don't trigger the row's normal detail toggle in that case.
      const olderBtn = e.target.closest('button[data-older-toggle]');
      if (olderBtn) {
        e.preventDefault();
        e.stopPropagation();
        const hit = container._searchHits[i];
        if (hit) toggleOlderVersionsPanel(hit, container);
        return;
      }
      // mousedown not click — input blur fires on click and would close the
      // dropdown before the click handler runs.
      e.preventDefault();
      e.stopPropagation();
      const hit = container._searchHits[i];
      if (hit) toggleSearchDetail(hit, container);
    });
    rowEl.addEventListener('mouseenter', () => {
      // Don't auto-highlight rows that have an open detail below — would be
      // confusing to swap which is "active" while the user is reading detail.
      if (rowEl.classList.contains('expanded')) return;
      searchActiveIdx = i;
      container.querySelectorAll('.search-row').forEach((r, j) => {
        if (r.classList.contains('expanded')) return;
        r.classList.toggle('active', j === searchActiveIdx);
      });
    });
  });
}

// Stage 40: toggle the older-versions panel below a primary search row.
// Independent from toggleSearchDetail (which opens the rich node-detail
// card with field walks etc.) — the older-versions panel is a lighter
// readout of "here's what other copies of this node say."
function toggleOlderVersionsPanel(hit, container) {
  const rowEl = container.querySelector(`.search-row[data-search-row-idx="${hit._idx}"]`);
  if (!rowEl) return;
  // If a panel is already attached, remove it
  let panel = rowEl.nextElementSibling;
  if (panel && panel.classList.contains('search-older-panel') && panel.dataset.olderFor === String(hit._idx)) {
    panel.remove();
    rowEl.classList.remove('older-expanded');
    return;
  }
  // Otherwise inject one
  const html = renderOlderVersionsPanel(hit, hit._lastQuery || '');
  if (!html) return;
  rowEl.insertAdjacentHTML('afterend', html);
  rowEl.classList.add('older-expanded');
}

// Click on a result toggles its inline detail panel. Cross-session
// navigation is opt-in via the explicit "→ Open" button inside the detail.
function toggleSearchDetail(hit, container) {
  const rowEl = container.querySelector(`.search-row[data-search-row-idx="${hit._idx}"]`);
  if (!rowEl) return;
  // Find any existing detail card immediately following the row
  let detail = rowEl.nextElementSibling;
  if (detail && detail.classList.contains('search-detail') && detail.dataset.forIdx === String(hit._idx)) {
    // Already expanded — collapse
    detail.remove();
    rowEl.classList.remove('expanded');
    return;
  }
  // Collapse any other open detail in this container (one expanded at a time)
  container.querySelectorAll('.search-detail').forEach(d => d.remove());
  container.querySelectorAll('.search-row.expanded').forEach(r => r.classList.remove('expanded'));
  // Build the detail card
  detail = document.createElement('div');
  detail.className = 'search-detail';
  detail.dataset.forIdx = String(hit._idx);
  detail.innerHTML = renderSearchDetail(hit);
  rowEl.classList.add('expanded');
  rowEl.insertAdjacentElement('afterend', detail);
  wireSearchDetail(detail, hit, container);
}

// Render the detail HTML for an expanded search hit. Reuses focus-tile
// renderers for the body so we get full prose, monster cards, hazard
// rolls — same as focus mode, but read-only (notes editor is hidden via
// CSS .focus-notes-section { display:none; }).
function renderSearchDetail(hit) {
  const def = BLOCK_TYPES[hit.type] || BLOCK_TYPES.scene;
  const node = hit.node;
  // Body: the existing focus-tile generic renderer walks every populated
  // field. Falls back gracefully for any node type.
  const body = (typeof renderFocusTileBody === 'function')
    ? renderFocusTileBody(node, def)
    : `<div class="focus-prose">${escHtml(node.summary || '(no detail)')}</div>`;
  // Connections: walk the edge index for this node
  const connsHtml = renderSearchDetailConnections(hit);
  // Source / jump button
  let jumpLabel = '';
  if (hit.source) {
    if (hit.source.kind === 'session') {
      jumpLabel = '→ Open in ' + (hit.source.sessionTitle || 'session');
    } else if (hit.source.kind === 'campaign' && hit.source.sessionTitle) {
      jumpLabel = '→ Open in ' + hit.source.sessionTitle;
    } else if (hit.source.kind === 'arc' && hit.source.sessionTitle) {
      jumpLabel = '→ Open in ' + hit.source.sessionTitle;
    } else {
      jumpLabel = '→ Open';
    }
  }
  return `
    <div class="search-detail-head">
      <span class="search-detail-title">${escHtml(hit.title)}</span>
      ${jumpLabel ? `<button class="search-detail-jump" type="button">${escHtml(jumpLabel)}</button>` : ''}
    </div>
    <div class="search-detail-body">${body}</div>
    <div class="search-detail-conns">${connsHtml}</div>`;
}

// Build the connections section for an expanded detail. Groups neighbors
// by edge label; within each group sorts by neighbor type then title.
function renderSearchDetailConnections(hit) {
  if (!searchIndex || !searchIndex.edgesByNode) return '';
  const myEdges = searchIndex.edgesByNode.get(hit.id) || [];
  if (!myEdges.length) {
    return '<div class="search-detail-conns-empty">No connections.</div>';
  }
  // Group by label
  const groups = {};
  myEdges.forEach(edge => {
    const label = edge.label || '(no label)';
    const otherEntry = searchIndex.entryById.get(edge.otherNodeId);
    if (!otherEntry) return;     // dangling edge — silently drop
    if (!groups[label]) groups[label] = [];
    groups[label].push({ entry: otherEntry, edge });
  });
  // Sort group names: labeled groups alphabetically, "(no label)" last
  const labelKeys = Object.keys(groups).sort((a, b) => {
    if (a === '(no label)') return 1;
    if (b === '(no label)') return -1;
    return a.localeCompare(b);
  });
  if (!labelKeys.length) {
    return '<div class="search-detail-conns-empty">No connections.</div>';
  }
  return labelKeys.map(label => {
    const items = groups[label].sort((a, b) => {
      if (a.entry.type !== b.entry.type) return a.entry.type.localeCompare(b.entry.type);
      return a.entry.title.localeCompare(b.entry.title);
    });
    return `
      <div class="search-conn-group">
        <div class="search-conn-group-label">${escHtml(label)}</div>
        ${items.map(({entry, edge}) => {
          const def = BLOCK_TYPES[entry.type] || BLOCK_TYPES.scene;
          // Direction arrow indicator
          let arrow = '';
          if (edge.dir === 'forward')      arrow = edge.asFrom ? '→' : '←';
          else if (edge.dir === 'backward') arrow = edge.asFrom ? '←' : '→';
          else if (edge.dir === 'both')     arrow = '↔';
          else                              arrow = '—';
          // Source label for the neighbor
          let nbSrc = '';
          if (entry.source) {
            if (entry.source.kind === 'session') nbSrc = entry.source.sessionTitle || '';
            else if (entry.source.kind === 'campaign') nbSrc = 'Campaign';
            else if (entry.source.kind === 'arc') nbSrc = 'Arc: ' + (entry.source.arcName || '');
          }
          return `
            <div class="search-conn-row" data-conn-id="${escAttr(entry.id)}" title="Click to expand details">
              <span class="search-conn-arrow">${arrow}</span>
              <span class="search-conn-row-icon">${def.icon}</span>
              <span class="search-conn-row-title">${escHtml(entry.title)}</span>
              <span class="search-conn-row-meta">${escHtml(def.label)} · ${escHtml(nbSrc)}</span>
            </div>`;
        }).join('')}
      </div>`;
  }).join('');
}

function wireSearchDetail(detailEl, hit, container) {
  // "→ Open" button — open the source session in a new tab via URL
  // deep-link. Same-tab navigation (the old behavior) is preserved
  // implicitly: the user can still load other sessions via the picker.
  const jump = detailEl.querySelector('.search-detail-jump');
  if (jump) {
    jump.addEventListener('mousedown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      openSearchHitInNewTab(hit);
    });
  }
  // Wire roll buttons inside the body — same wireup chain focus mode uses
  if (typeof wireMonsterRollClicks   === 'function') wireMonsterRollClicks(detailEl, hit.node);
  if (typeof wireTrapRollClicks       === 'function') wireTrapRollClicks(detailEl, hit.node);
  if (typeof wireSceneHazardClicks    === 'function') wireSceneHazardClicks(detailEl, hit.node);
  if (typeof wireNpcPeekClicks        === 'function') wireNpcPeekClicks(detailEl, hit.node);
  if (typeof wireTableNode             === 'function') wireTableNode(detailEl, hit.node);
  if (typeof wireBrainstormNode        === 'function') wireBrainstormNode(detailEl, hit.node);
  // Connection rows — clicking expands that neighbor's detail in place
  // (recursive). We resolve the neighbor's index entry and mimic the
  // top-level expand path.
  detailEl.querySelectorAll('.search-conn-row').forEach(rowEl => {
    rowEl.addEventListener('mousedown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const id = rowEl.dataset.connId;
      const neighbor = searchIndex.entryById.get(id);
      if (!neighbor) return;
      // Toggle: if this row is already expanded, collapse it
      const next = rowEl.nextElementSibling;
      if (next && next.classList.contains('search-detail') && next.dataset.connFor === id) {
        next.remove();
        rowEl.classList.remove('expanded');
        return;
      }
      // Collapse any other neighbor expansion within this detail
      detailEl.querySelectorAll('.search-detail[data-conn-for]').forEach(d => d.remove());
      detailEl.querySelectorAll('.search-conn-row.expanded').forEach(r => r.classList.remove('expanded'));
      // Build a clone hit for the neighbor and render its detail
      const neighborHit = { ...neighbor, _idx: 'conn-' + id };
      const sub = document.createElement('div');
      sub.className = 'search-detail';
      sub.dataset.connFor = id;
      sub.style.marginLeft = '24px';
      sub.innerHTML = renderSearchDetail(neighborHit);
      rowEl.classList.add('expanded');
      rowEl.insertAdjacentElement('afterend', sub);
      wireSearchDetail(sub, neighborHit, container);
    });
  });
}

// Open a search hit in a new tab via URL deep-link. The target tab reads
// ?session=<id>&node=<id> on bootstrap and auto-loads that session, then
// focuses the node.
function openSearchHitInNewTab(hit) {
  const targetSessionId = (hit.source && hit.source.sessionId) || null;
  if (!targetSessionId) {
    // Fall back to in-place navigation if we don't have a session id (rare —
    // a campaign-frame node without a home_session_id, e.g.)
    navigateToSearchHit(hit);
    return;
  }
  const params = new URLSearchParams();
  params.set('session', targetSessionId);
  params.set('node',    hit.id);
  const url = window.location.pathname + '?' + params.toString();
  window.open(url, '_blank', 'noopener');
}

// Cross-session navigation — only invoked from the explicit "→ Open" button
// inside an expanded detail card.
async function navigateToSearchHit(hit) {
  closeSearchSurfaces();
  const targetSessionId = (hit.source && hit.source.sessionId) || null;
  const currentSessId = sessionState.currentSessionId;
  const needSwitch = targetSessionId && String(targetSessionId) !== String(currentSessId);
  if (needSwitch) {
    if (spcCloudGuard.blocked) {
      alert('Cloud is paused. Export Offline JSON and reconnect before opening another session.');
      return;
    }
    try { await flushSaveNow(); } catch (e) {}
    const target = (sessionState.sessions || []).find(s => String(s.id) === String(targetSessionId));
    if (target) {
      await loadSessionData(target);
    }
  }
  setTimeout(() => focusSearchHit(hit), needSwitch ? 200 : 0);
}

function focusSearchHit(hit) {
  if (hit.scope === 'session') {
    // Canvas node — find by id and frame it
    const node = state.nodes.get(hit.id);
    if (node) {
      clearNodeSelection();
      selectNode(node);
      frameSelection();   // existing helper that pans/zooms to fit
    }
  } else if (hit.scope === 'campaign') {
    // Campaign frame card — open in side panel
    if (typeof openFrameNodeInSidePanel === 'function') {
      openFrameNodeInSidePanel(hit.id);
    }
  } else if (hit.scope === 'arc') {
    if (typeof openArcFrameNodeInSidePanel === 'function') {
      openArcFrameNodeInSidePanel(hit.id);
    }
  }
}

// Close all search surfaces (blur input, close dropdown, close modal).
function closeSearchSurfaces() {
  const tb = document.getElementById('search-results');
  if (tb) tb.classList.remove('open');
  const inp = document.getElementById('searchInput');
  if (inp) inp.blur();
  const modal = document.getElementById('search-modal');
  if (modal) modal.classList.remove('open');
}

// Open the Cmd+K modal
function openSearchModal() {
  const modal = document.getElementById('search-modal');
  const inp   = document.getElementById('searchModalInput');
  const res   = document.getElementById('search-modal-results');
  if (!modal || !inp || !res) return;
  buildSearchIndex();
  modal.classList.add('open');
  inp.value = '';
  res.innerHTML = '';
  // Stage 41: keep the clear-button hidden when reopening with empty input
  const clr = document.getElementById('searchModalInputClear');
  if (clr) clr.classList.remove('visible');
  setTimeout(() => inp.focus(), 0);
}

function closeSearchModal() {
  const modal = document.getElementById('search-modal');
  if (modal) modal.classList.remove('open');
}

// Wire up the search inputs once the DOM is ready.
(function wireSearch() {
  const setup = () => {
    // Stage 41: keep clear-buttons in sync with their inputs.
    const updateClearVisibility = (input, btn) => {
      if (!input || !btn) return;
      btn.classList.toggle('visible', !!(input.value || '').length);
    };
    const inp = document.getElementById('searchInput');
    const res = document.getElementById('search-results');
    const inpClear = document.getElementById('searchInputClear');
    if (inp && res) {
      let debounce = null;
      inp.addEventListener('input', () => {
        updateClearVisibility(inp, inpClear);
        clearTimeout(debounce);
        debounce = setTimeout(() => {
          buildSearchIndex();
          refreshSearchUI(inp.value, res, 'topbar');
        }, 100);
      });
      inp.addEventListener('focus', () => {
        updateClearVisibility(inp, inpClear);
        if (inp.value.trim()) {
          buildSearchIndex();
          refreshSearchUI(inp.value, res, 'topbar');
        }
      });
      inp.addEventListener('blur', () => {
        // Delay hide so a row click can fire first
        setTimeout(() => res.classList.remove('open'), 150);
      });
      inp.addEventListener('keydown', (e) => {
        searchKeyHandler(e, inp, res, 'topbar');
      });
      // Stage 41: clear button. mousedown so the input doesn't blur and
      // close the dropdown before our handler runs.
      if (inpClear) {
        inpClear.addEventListener('mousedown', (e) => {
          e.preventDefault();
          inp.value = '';
          updateClearVisibility(inp, inpClear);
          res.classList.remove('open');
          res.innerHTML = '';
          inp.focus();
        });
      }
    }
    const modalInp = document.getElementById('searchModalInput');
    const modalRes = document.getElementById('search-modal-results');
    const modal    = document.getElementById('search-modal');
    const modalInpClear = document.getElementById('searchModalInputClear');
    if (modalInp && modalRes && modal) {
      let debounce = null;
      modalInp.addEventListener('input', () => {
        updateClearVisibility(modalInp, modalInpClear);
        clearTimeout(debounce);
        debounce = setTimeout(() => {
          refreshSearchUI(modalInp.value, modalRes, 'modal');
        }, 100);
      });
      modalInp.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          closeSearchModal();
          return;
        }
        searchKeyHandler(e, modalInp, modalRes, 'modal');
      });
      // Stage 41: clear button — clears input but keeps modal open so
      // the user can type a new query without re-opening it.
      if (modalInpClear) {
        modalInpClear.addEventListener('mousedown', (e) => {
          e.preventDefault();
          modalInp.value = '';
          updateClearVisibility(modalInp, modalInpClear);
          modalRes.innerHTML = '';
          modalInp.focus();
        });
      }
      // Click on backdrop closes
      modal.addEventListener('click', (e) => {
        if (e.target === modal) closeSearchModal();
      });
    }
  };
  // Run immediately if DOM is ready, else after.
  if (document.readyState === 'complete' || document.readyState === 'interactive') {
    setup();
  } else {
    document.addEventListener('DOMContentLoaded', setup);
  }
})();

function searchKeyHandler(e, input, container, surface) {
  if (e.key === 'ArrowDown') {
    e.preventDefault();
    const rows = container.querySelectorAll('.search-row');
    if (!rows.length) return;
    searchActiveIdx = Math.min(searchActiveIdx + 1, rows.length - 1);
    rows.forEach((r, i) => r.classList.toggle('active', i === searchActiveIdx));
    rows[searchActiveIdx].scrollIntoView({ block: 'nearest' });
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    const rows = container.querySelectorAll('.search-row');
    if (!rows.length) return;
    searchActiveIdx = Math.max(searchActiveIdx - 1, 0);
    rows.forEach((r, i) => r.classList.toggle('active', i === searchActiveIdx));
    rows[searchActiveIdx].scrollIntoView({ block: 'nearest' });
  } else if (e.key === 'Enter') {
    e.preventDefault();
    if (searchActiveIdx >= 0 && container._searchHits) {
      const hit = container._searchHits[searchActiveIdx];
      if (hit) toggleSearchDetail(hit, container);
    }
  }
}

function updateFocusBtnState() {
  const btn = document.getElementById('btnFocus');
  if (!btn) return;
  const total = state.selectedNodes.size
              + state.selectedFrameNodes.size
              + state.selectedArcFrameNodes.size;
  btn.disabled = !inFocusMode && total === 0;
  btn.setAttribute('aria-pressed', String(inFocusMode));
}

function toggleFocusMode() {
  if (inFocusMode) exitFocusMode();
  else enterFocusMode();
}

// Wire the 🔍 button on a node's header.
function wireMagnifyBtn(el, node) {
  const btn = el.querySelector('.node-magnify-btn');
  if (!btn) return;
  btn.addEventListener('mousedown', (e) => {
    // Block drag from starting on the button
    if (e.button === 0) e.stopPropagation();
  });
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    // Single-node focus regardless of current selection
    enterFocusModeForNodes([node]);
  });
}

// Topbar Focus button entry point — uses the current canvas selection.
function enterFocusMode() {
  // Gather from canvas, campaign frame, and arc frame selection sets.
  // Frame nodes are plain objects (no .el, no canvas position) but
  // enterFocusModeForNodes only reads node.fields/title/type, so they
  // render in tiles identically to canvas nodes.
  const canvasNodes = Array.from(state.selectedNodes)
    .map(id => state.nodes.get(id))
    .filter(Boolean);
  const campaignNodes = Array.from(state.selectedFrameNodes)
    .map(id => (sessionState.campaignBlocks.nodes || []).find(n => n.id === id))
    .filter(Boolean);
  const arcNodes = Array.from(state.selectedArcFrameNodes)
    .map(id => (sessionState.arcBlocks.nodes || []).find(n => n.id === id))
    .filter(Boolean);
  // Order: canvas first, then campaign, then arc — gives a predictable tile
  // sequence regardless of click order.
  const nodes = [...canvasNodes, ...campaignNodes, ...arcNodes];
  if (!nodes.length) {
    if (typeof showToast === 'function') showToast('Select one or more nodes first (Shift+click frame cards too), then press Focus (Z).');
    return;
  }
  enterFocusModeForNodes(nodes);
}

function enterFocusModeForNodes(nodes) {
  if (!nodes || !nodes.length) return;
  inFocusMode = true;
  const overlay = document.getElementById('focus-overlay');
  const grid    = document.getElementById('focus-overlay-grid');
  const meta    = document.getElementById('focus-overlay-meta');
  if (!overlay || !grid) return;

  // Set up grid columns based on tile count
  // 1 node:  1 column
  // 2 nodes: 2 columns
  // 3 nodes: 3 columns
  // 4 nodes: 2x2
  // 5-6:     3 columns
  // 7+:      4 columns (auto-fit will compress)
  const n = nodes.length;
  let cols = 1;
  if (n === 2) cols = 2;
  else if (n === 3) cols = 3;
  else if (n === 4) cols = 2;
  else if (n <= 6) cols = 3;
  else cols = 4;
  grid.style.gridTemplateColumns = `repeat(${cols}, 1fr)`;

  meta.textContent = `${n} node${n === 1 ? '' : 's'} · ${cols} column${cols === 1 ? '' : 's'}`;

  // Build tiles
  grid.innerHTML = nodes.map(node => {
    const def = BLOCK_TYPES[node.type] || BLOCK_TYPES.scene;
    return `
      <div class="focus-tile" data-focus-node-id="${node.id}">
        <div class="focus-tile-head">
          <span class="focus-tile-icon">${def.icon}</span>
          <span class="focus-tile-title">${escHtml(node.title || def.defaultTitle)}</span>
          <span class="focus-tile-type">${escHtml(def.label)}</span>
        </div>
        <div class="focus-tile-body" data-focus-body-for="${node.id}">
          ${renderFocusTileBody(node, def)}
        </div>
      </div>`;
  }).join('');

  // Wire roll buttons inside each tile. The existing wireXxx functions
  // bind based on data-roll-* attributes within their scoped element, so
  // we can call them per-tile element with the corresponding node.
  nodes.forEach(node => {
    const tile = grid.querySelector(`.focus-tile[data-focus-node-id="${node.id}"]`);
    if (!tile) return;
    // Wrap tile so wireXxx functions, which expect `node.el` semantics,
    // see the tile body as the host element for their selectors.
    const fakeHost = tile;
    if (typeof wireMonsterRollClicks   === 'function') wireMonsterRollClicks(fakeHost, node);
    if (typeof wireTrapRollClicks       === 'function') wireTrapRollClicks(fakeHost, node);
    if (typeof wireSceneHazardClicks    === 'function') wireSceneHazardClicks(fakeHost, node);
    if (typeof wireNpcPeekClicks        === 'function') wireNpcPeekClicks(fakeHost, node);
    if (typeof wireTableNode             === 'function') wireTableNode(fakeHost, node);
    if (typeof wireBrainstormNode        === 'function') wireBrainstormNode(fakeHost, node);
  });
  // Bind every editable Director Notes textarea to its node's autosave path
  wireFocusNotesEditors();

  overlay.classList.add('open');
  updateFocusBtnState();
}

function exitFocusMode() {
  inFocusMode = false;
  const overlay = document.getElementById('focus-overlay');
  if (overlay) overlay.classList.remove('open');
  // Clear out tiles to free memory and detach listeners
  const grid = document.getElementById('focus-overlay-grid');
  if (grid) grid.innerHTML = '';
  updateFocusBtnState();
}

// Per-type body renderer for the focus tile. The strategy is generic:
// walk the type definition's fields in order, render every populated one,
// then append the type-specific interactive surfaces (monster cards,
// hazard rolls, etc.). The `notes` field is the editable carve-out — we
// hold it back from the read-only walk and emit it at the end as a
// textarea bound to the live node.fields.notes.
//
// The "consumed" sets below list field keys that are already covered by
// dedicated roll-button renderers; we skip them in the generic walk so
// they don't duplicate as prose.
const FOCUS_FIELD_KEYS_CONSUMED = {
  trap:  new Set(['perc_dc','inv_dc','disarm_dc','save_stat','save_dc','damage','dmg_type']),
  scene: new Set(['haz_kind','haz_trigger','haz_perc_dc','haz_inv_dc','haz_disarm_dc',
                  'haz_save_stat','haz_save_dc','haz_damage','haz_dmg_type','haz_condition']),
  encounter: new Set(),     // monsters live in fields.monsters, not in def.fields
  npc:   new Set(),         // skin lives in fields.skin
  item:  new Set(),
  lore:  new Set(),
  note:  new Set(),
};

function renderFocusTileBody(node, def) {
  const f = node.fields || {};
  const consumed = FOCUS_FIELD_KEYS_CONSUMED[node.type] || new Set();
  const fields = def.fields || [];

  // 1. Walk every populated field except `notes` (editable below) and
  //    consumed-by-roll-renderer keys. Group by the field's `group`
  //    attribute so the layout mirrors the side panel structure.
  let html = '';
  let currentGroup = null;
  fields.forEach(fieldDef => {
    if (fieldDef.key === 'notes')   return;
    if (consumed.has(fieldDef.key)) return;
    const v = f[fieldDef.key];
    if (v === undefined || v === null || v === '') return;
    // Group separator. Only emit a group label when the group actually
    // changes between fields (avoids redundant headers for solo fields).
    if (fieldDef.group && fieldDef.group !== currentGroup) {
      currentGroup = fieldDef.group;
      html += `<div class="focus-group-label">${escHtml(fieldDef.group)}</div>`;
    }
    html += renderFocusFieldBlock(fieldDef, v);
  });

  // 2. Type-specific interactive surfaces — added AFTER the read-only
  //    fields so the user can scan the prose first and reach for buttons
  //    when ready.
  if (node.type === 'encounter') {
    html += renderFocusEncounterMonsters(node);
  } else if (node.type === 'npc') {
    html += renderFocusNpcSkin(node);
  } else if (node.type === 'trap') {
    html += renderFocusTrapRolls(node);
  } else if (node.type === 'scene') {
    html += renderFocusSceneHazard(node);
  } else if (def.isTable) {
    // Table nodes get their full editable table rendered in focus mode.
    // The wireTableNode call (added in wireFocusTile) hooks up cell-edit
    // saves so changes here persist just like on the canvas.
    html += `<div class="focus-section">
      <div class="focus-section-label">Table</div>
      ${renderTableNodeBodyHtml(node)}
    </div>`;
  } else if (def.isBrainstorm) {
    // Brainstorm nodes get their full editable item list in focus mode.
    // The wireBrainstormNode call (added in wireFocusTile) handles input.
    html += `<div class="focus-section">
      <div class="focus-section-label">Items</div>
      ${renderBrainstormNodeBodyHtml(node)}
    </div>`;
  }

  // 3. Editable Director Notes — the live note-taking surface during play.
  //    Held back from the generic walk so we can render an actual
  //    <textarea> here. Bound to autosave below in wireFocusNotesEditor.
  const notesField = fields.find(fd => fd.key === 'notes');
  if (notesField) {
    const initial = (f.notes || '');
    html += `<div class="focus-section focus-notes-section">
      <div class="focus-section-label">${escHtml(notesField.label || 'Director Notes')} <span class="focus-notes-hint">(editable · auto-saves)</span></div>
      <textarea class="focus-notes-editor" data-focus-notes-for="${node.id}"
        placeholder="${escAttr(notesField.placeholder || 'Type notes during play…')}"
        rows="6">${escHtml(initial)}</textarea>
    </div>`;
  }

  return html || `<div class="focus-prose" style="opacity:0.6;font-style:italic;">No content yet.</div>`;
}

// Render a single field as a labeled prose block. For text/textarea/select
// we emit the value as prose; numbers get a small inline pill so they
// don't look like body text.
function renderFocusFieldBlock(fieldDef, value) {
  const label = fieldDef.label || fieldDef.key;
  if (fieldDef.type === 'number') {
    return `<div class="focus-section">
      <div class="focus-section-label">${escHtml(label)}</div>
      <div class="focus-numpill">${escHtml(String(value))}</div>
    </div>`;
  }
  // textarea / text / select: render as prose, preserving newlines.
  return `<div class="focus-section">
    <div class="focus-section-label">${escHtml(label)}</div>
    <div class="focus-prose">${escHtml(String(value))}</div>
  </div>`;
}

// Encounter type-specific section: full monster cards via the canvas-face
// renderer. The roll-button wireup happens later in enterFocusModeForNodes.
function renderFocusEncounterMonsters(node) {
  const fields = node.fields || {};
  const monsters = Array.isArray(fields.monsters) ? fields.monsters : [];
  if (!monsters.length) return '';
  if (typeof renderMonsterCardsHtml !== 'function') return '';
  return `<div class="focus-section">
    <div class="focus-section-label">Monsters</div>
    ${renderMonsterCardsHtml(node)}
  </div>`;
}

// NPC type-specific section: stat-block skin if attached.
function renderFocusNpcSkin(node) {
  if (typeof renderNpcSkinFaceHtml !== 'function') return '';
  const skinHtml = renderNpcSkinFaceHtml(node);
  if (!skinHtml) return '';
  return `<div class="focus-section">
    <div class="focus-section-label">Stat Block</div>
    ${skinHtml}
  </div>`;
}

// Trap type-specific section: all the detection/disarm/save/damage roll
// buttons in one place.
function renderFocusTrapRolls(node) {
  if (typeof renderTrapRollsHtml !== 'function') return '';
  const rollsHtml = renderTrapRollsHtml(node);
  if (!rollsHtml || !rollsHtml.trim()) return '';
  return `<div class="focus-section">
    <div class="focus-section-label">Rolls</div>
    ${rollsHtml}
  </div>`;
}

// Scene type-specific section: hazard rolls if any.
function renderFocusSceneHazard(node) {
  if (typeof renderSceneHazardRollsHtml !== 'function') return '';
  const rollsHtml = renderSceneHazardRollsHtml(node);
  if (!rollsHtml || !rollsHtml.trim()) return '';
  return `<div class="focus-section">
    <div class="focus-section-label">Hazard</div>
    ${rollsHtml}
  </div>`;
}

// Wire the editable Director Notes textareas in the focus overlay. Called
// once per enterFocusModeForNodes so each tile's textarea writes back to
// its node.fields.notes and triggers autosave.
function wireFocusNotesEditors() {
  const grid = document.getElementById('focus-overlay-grid');
  if (!grid) return;
  grid.querySelectorAll('textarea.focus-notes-editor').forEach(ta => {
    const nodeId = ta.dataset.focusNotesFor;
    const node = state.nodes.get(nodeId);
    if (!node) return;
    // Debounced write: avoid hammering markDirty on every keystroke.
    let timer = null;
    ta.addEventListener('input', () => {
      // Update the in-memory model immediately so the side panel sees the
      // current value if it opens later.
      node.fields = node.fields || {};
      node.fields.notes = ta.value;
      // Update node.summary if `notes` happens to be the summary field
      // for this type (rare; most types use a different summary field).
      const def = BLOCK_TYPES[node.type] || BLOCK_TYPES.scene;
      const sumField = (def.fields || []).find(fd => fd.summary);
      if (sumField && sumField.key === 'notes') node.summary = ta.value;
      // Refresh the canvas face so the underlying node reflects edits when
      // the user exits focus mode.
      if (typeof refreshNodeFace === 'function') refreshNodeFace(node);
      // Debounced autosave trigger via the dirty-mark path.
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        // Route by scope — campaign- and arc-scope notes-edits write to
        // their respective tier blocks, mirroring the side-panel commit logic.
        if (node.scope === 'campaign') {
          const idx = sessionState.campaignBlocks.nodes.findIndex(n => n.id === node.id);
          if (idx >= 0) sessionState.campaignBlocks.nodes[idx] = {
            ...sessionState.campaignBlocks.nodes[idx],
            fields: { ...sessionState.campaignBlocks.nodes[idx].fields, notes: ta.value },
          };
          if (typeof markCampaignDirty === 'function') markCampaignDirty();
        } else if (node.scope === 'arc') {
          const idx = sessionState.arcBlocks.nodes.findIndex(n => n.id === node.id);
          if (idx >= 0) sessionState.arcBlocks.nodes[idx] = {
            ...sessionState.arcBlocks.nodes[idx],
            fields: { ...sessionState.arcBlocks.nodes[idx].fields, notes: ta.value },
          };
          if (typeof markArcDirty === 'function') markArcDirty();
        } else {
          if (typeof markDirty === 'function') markDirty();
        }
      }, 400);
    });
  });
}


// Repaint a node's face HTML in place. Keeps anchors fresh because we
// re-emit the whole inner HTML; re-attaches handlers since they were
// attached to the previous DOM nodes.
function refreshNodeFace(node) {
  if (!node || !node.el) return;
  if (inEncounterFocusMode && encounterFocusState && node.id === encounterFocusState.nodeId) {
    renderEncounterFocusMode();
    return;
  }
  const wasConnecting = node.el.querySelector('.anchor.active');
  const activeKey = wasConnecting ? wasConnecting.dataset.anchor : null;
  node.el.innerHTML = (typeof rqSafeRenderNodeFace === 'function' ? rqSafeRenderNodeFace(node) : renderNodeFace(node));
  // Re-mark active anchor if a pending connection started from this node
  if (activeKey) {
    const a = node.el.querySelector(`.anchor[data-anchor="${activeKey}"]`);
    if (a) a.classList.add('active');
  }
  // Sync the collapsed class on the outer .node element so CSS can shrink it
  node.el.classList.toggle('collapsed', !!node.collapsed);
  // Re-attach handlers for the new inner nodes (anchors). Header drag is
  // bound to the header element, which is also new.
  attachNodeDrag(node.el, node);
  attachAnchorClicks(node.el, node);
  wireNodeBodyClickToOpenPanel(node.el, node);
  wireMonsterRollClicks(node.el, node); wireTrapRollClicks(node.el, node); wireSceneHazardClicks(node.el, node); wireNpcPeekClicks(node.el, node);
  wireTableNode(node.el, node);
  wireBrainstormNode(node.el, node);
  wireImageNode(node.el, node);
  wireNodeCollapseToggle(node.el, node);
  wireMagnifyBtn(node.el, node);
  wireRunEncounterBtn(node.el, node);
  wireNodeTypeChangeIcon(node.el, node);
  wireEdgeHoverForEndpoint(node.el, node.id);
  // Restore selected styling if applicable
  if (state.selectedNodes.has(node.id)) node.el.classList.add('selected');
  // Stage 31: when the mobile node-view is showing this same node, mirror
  // the re-render into the visible mobile host so HP edits, brainstorm
  // changes, monster updates etc. show up there too.
  if (document.body.classList.contains('mobile-mode')
      && mobileState.screen === 'node'
      && mobileState.nodeOrder[mobileState.nodeIndex] === node.id) {
    const host = document.getElementById('mob-card-host');
    if (host) {
      host.innerHTML = (typeof rqSafeRenderNodeFace === 'function' ? rqSafeRenderNodeFace(node) : renderNodeFace(node));
      // Re-wire the mobile host so the freshly-rendered buttons fire.
      if (typeof wireMonsterRollClicks   === 'function') wireMonsterRollClicks(host, node);
      if (typeof wireRunEncounterBtn    === 'function') wireRunEncounterBtn(host, node);
      if (typeof wireTrapRollClicks       === 'function') wireTrapRollClicks(host, node);
      if (typeof wireSceneHazardClicks    === 'function') wireSceneHazardClicks(host, node);
      if (typeof wireNpcPeekClicks        === 'function') wireNpcPeekClicks(host, node);
      if (typeof wireTableNode             === 'function') wireTableNode(host, node);
      if (typeof wireBrainstormNode        === 'function') wireBrainstormNode(host, node);
      if (typeof wireImageNode             === 'function') wireImageNode(host, node);
    }
  }
}

// Wire double-click on a collapsible node header to toggle node.collapsed.
// Only attaches on headers that have the .collapsible class (currently
// only table-type nodes opt in). Edges automatically reroute via redraw
// after the collapse changes the node's footprint.
//
// IMPORTANT: this used to do a cloneNode-replace to strip stale listeners,
// but that ALSO stripped the drag mousedown handler attached by
// attachNodeDrag — making the table node un-draggable. The fix: use a
// marker attribute (data-collapse-wired) so we attach exactly once per
// freshly-rendered header. A re-render of the face creates a new header
// without the marker, so wireNodeCollapseToggle attaches once again.
function wireNodeCollapseToggle(el, node) {
  const header = el.querySelector('.node-header.collapsible');
  if (!header) return;
  if (header.dataset.collapseWired === '1') return;     // already wired
  header.dataset.collapseWired = '1';
  header.addEventListener('dblclick', (e) => {
    // Don't toggle if the dblclick was on the magnify button or an anchor
    if (e.target.closest('.node-magnify-btn')) return;
    if (e.target.closest('.anchor')) return;
    e.stopPropagation();
    e.preventDefault();
    node.collapsed = !node.collapsed;
    markDirty();
    refreshNodeFace(node);
    if (typeof redrawEdges === 'function') redrawEdges();
  });
}

function escAttr(s) { return escHtml(s).replace(/"/g, '&quot;'); }



// ── NODE TYPE CHANGE (Image Pins v0.9) ───────────────────
// Right-clicking a node's icon lets the user convert the node type, but
// only while the node is still essentially blank other than its title.
// This prevents accidental data loss when a scene already has room text,
// an encounter has monsters, an image has pins, etc.
function wireNodeTypeChangeIcon(el, node) {
  const icon = el.querySelector('.node-icon');
  if (!icon || icon.dataset.typeChangeWired === '1') return;
  icon.dataset.typeChangeWired = '1';
  icon.title = 'Right-click to change node type (only while blank)';
  icon.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    e.stopPropagation();
    const liveNode = state.nodes.get(el.dataset.nodeId) || node;
    openNodeTypeChangeModal(liveNode);
  });
  icon.addEventListener('mousedown', (e) => {
    // Keep right-clicking the icon from initiating the normal canvas pan/context flow.
    if (e.button === 2) {
      e.preventDefault();
      e.stopPropagation();
    }
  });
}

// Node Type Change v0.2: delegated fallback. Some freshly-rendered nodes can
// receive the hover title before the direct contextmenu listener is active, and
// the canvas-level right-click-pan handler can steal the gesture. This capture
// listener catches right-clicks on any .node-icon in the live canvas first, then
// resolves the current node from state.nodes at event time.
(function installDelegatedNodeTypeChangeIconHandler(){
  if (window.__nodeTypeChangeDelegatedV02) return;
  window.__nodeTypeChangeDelegatedV02 = true;
  const root = (typeof content !== 'undefined' && content) ? content : document;
  root.addEventListener('mousedown', (e) => {
    if (e.button !== 2) return;
    const icon = e.target.closest && e.target.closest('.node .node-icon');
    if (!icon) return;
    e.preventDefault();
    e.stopPropagation();
  }, true);
  root.addEventListener('contextmenu', (e) => {
    const icon = e.target.closest && e.target.closest('.node .node-icon');
    if (!icon) return;
    const host = icon.closest('.node');
    const nodeId = host && host.dataset ? host.dataset.nodeId : '';
    const node = nodeId ? state.nodes.get(nodeId) : null;
    if (!node) return;
    e.preventDefault();
    e.stopPropagation();
    openNodeTypeChangeModal(node);
  }, true);
})();

function openNodeTypeChangeModal(node) {
  closeNodeTypeChangeModal();
  const blank = isNodeSafeToRetype(node);
  const modal = document.createElement('div');
  modal.className = 'node-type-change-modal';
  modal.id = 'node-type-change-modal';
  const currentDef = BLOCK_TYPES[node.type] || BLOCK_TYPES.scene;
  const typeButtons = Object.entries(BLOCK_TYPES).map(([key, def]) => {
    const current = key === node.type;
    return `<button type="button" class="node-type-change-choice${current ? ' current' : ''}" data-node-type-choice="${escAttr(key)}" ${current || !blank ? 'disabled' : ''}>
      <span class="node-type-change-icon">${escHtml(def.icon || '◇')}</span>
      <span class="node-type-change-label">${escHtml(def.label || key)}</span>
    </button>`;
  }).join('');
  modal.innerHTML = `<div class="node-type-change-card">
    <div class="node-type-change-head"><span>Change Node Type</span><button type="button" class="node-type-change-close" data-node-type-close>×</button></div>
    <div class="node-type-change-note">
      <b>${escHtml(node.title || currentDef.defaultTitle || 'Untitled Node')}</b> is currently a ${escHtml(currentDef.label || node.type)}.
      ${blank
        ? 'Choose a new type. The title, position, and connection lines will be preserved.'
        : 'This node already contains content beyond its title, so conversion is locked to prevent accidental data loss.'}
    </div>
    ${blank ? `<div class="node-type-change-grid">${typeButtons}</div>` : `<div class="node-type-change-blocked">Clear this node\'s fields/content first, then right-click the icon again to change its type.</div>`}
  </div>`;
  document.body.appendChild(modal);
  modal.querySelector('[data-node-type-close]')?.addEventListener('click', closeNodeTypeChangeModal);
  modal.addEventListener('mousedown', (e) => { if (e.target === modal) closeNodeTypeChangeModal(); });
  modal.querySelectorAll('[data-node-type-choice]').forEach(btn => {
    btn.addEventListener('click', () => {
      const newType = btn.dataset.nodeTypeChoice;
      if (!newType || newType === node.type || !BLOCK_TYPES[newType]) return;
      convertNodeType(node, newType);
      closeNodeTypeChangeModal();
    });
  });
}

function closeNodeTypeChangeModal() {
  const existing = document.getElementById('node-type-change-modal');
  if (existing) existing.remove();
}

function isNodeSafeToRetype(node) {
  if (!node) return false;
  if (String(node.summary || '').trim()) return false;
  if (hasMeaningfulObjectValue(node.fields)) return false;
  if (node.table && hasMeaningfulTableValue(node.table)) return false;
  if (node.brainstorm && hasMeaningfulBrainstormValue(node.brainstorm)) return false;
  if (node.image && hasMeaningfulImageValue(node.image)) return false;
  return true;
}

function hasMeaningfulObjectValue(obj) {
  if (!obj || typeof obj !== 'object') return false;
  if (Array.isArray(obj)) return obj.some(v => hasMeaningfulAnyValue(v));
  return Object.values(obj).some(v => hasMeaningfulAnyValue(v));
}
function hasMeaningfulAnyValue(v) {
  if (v == null) return false;
  if (typeof v === 'string') return v.trim().length > 0;
  if (typeof v === 'number') return Number.isFinite(v);
  if (typeof v === 'boolean') return v === true;
  if (Array.isArray(v)) return v.some(x => hasMeaningfulAnyValue(x));
  if (typeof v === 'object') return hasMeaningfulObjectValue(v);
  return !!v;
}
function hasMeaningfulTableValue(table) {
  if (!table || typeof table !== 'object') return false;
  const headers = Array.isArray(table.headers) ? table.headers : [];
  const rows = Array.isArray(table.rows) ? table.rows : [];
  return headers.some(h => String(h || '').trim()) || rows.some(r => Array.isArray(r) && r.some(c => String(c || '').trim()));
}
function hasMeaningfulBrainstormValue(brainstorm) {
  const items = brainstorm && Array.isArray(brainstorm.items) ? brainstorm.items : [];
  return items.some(s => String(s || '').trim());
}
function hasMeaningfulImageValue(image) {
  if (!image || typeof image !== 'object') return false;
  if (String(image.dataUrl || '').trim()) return true;
  if (String(image.name || '').trim()) return true;
  if (image.disabled) return true;
  const pins = Array.isArray(image.pins) ? image.pins : [];
  return pins.length > 0;
}

function convertNodeType(node, newType) {
  const def = BLOCK_TYPES[newType] || BLOCK_TYPES.scene;
  if (!isNodeSafeToRetype(node)) {
    alert('This node already contains content beyond its title. Clear the content first to change its type.');
    return;
  }
  const oldType = node.type;
  node.type = newType;
  node.icon = def.icon;
  node.summary = '';
  node.fields = {};
  delete node.table;
  delete node.brainstorm;
  delete node.image;
  if (def.isTable) node.table = JSON.parse(JSON.stringify(def.defaultTable));
  if (def.isBrainstorm) node.brainstorm = JSON.parse(JSON.stringify(def.defaultBrainstorm));
  if (def.isImage) node.image = JSON.parse(JSON.stringify(def.defaultImage));
  if (node.el) {
    node.el.dataset.type = newType;
    node.el.dataset.size = def.size;
    node.el.classList.remove('collapsed');
  }
  node.collapsed = false;
  refreshNodeFace(node);
  if (sidePanel.classList.contains('open') && openNodeId === node.id) openSidePanel(node);
  redrawEdges();
  markDirty();
  if (typeof showToast === 'function') showToast(`Changed node type from ${oldType} to ${newType}.`);
}

// Click on a node body opens the panel. Header click stays as drag/select.
// We attach this in createNode below by listening on the body element.
function wireNodeBodyClickToOpenPanel(el, data) {
  const body = el.querySelector('.node-body');
  if (!body) return;
  body.addEventListener('mousedown', (e) => {
    // Only left-click; right-click pans, middle-click adds, anchor clicks bubble.
    if (e.button !== 0) return;
    if (e.target.closest('.anchor')) return;
    e.stopPropagation();
  });
  body.addEventListener('click', (e) => {
    if (e.target.closest('.anchor')) return;
    e.stopPropagation();
    openSidePanel(data);
  });
}

// Esc closes the panel — handled in the main keydown listener above so it
// runs before the selection-clearing behavior.

// ── MOBILE MODE (Stage 31) ───────────────────────────────
// A simplified read/edit UI for phones. Three screens:
//   1. Session picker      — lists sessions, "last opened" pinned at top
//   2. Node list           — for the chosen session, sorted by canvas y/x
//   3. Single-node view    — magnified card with prev/next + swipe nav
//
// Auto-activates when viewport ≤ 768px or via the topbar 📱 toggle. The
// desktop UI is hidden via `body.mobile-mode` CSS so the canvas isn't
// fighting touch events. Persists last session per-device in localStorage.
//
// Editing flow reuses commitOpenNodeFromForm() and the existing wire-up
// functions, so autosave / monsters / brainstorm items / table data /
// Beyond20 dispatch all keep working without parallel implementations.

const MOBILE_BREAKPOINT_PX = 768;
const MOBILE_LS_KEY = 'cantica:lastSession';

let mobileState = {
  // Manual override toggle (overrides viewport detection): null = use
  // viewport, true = force on, false = force off.
  manual: null,
  // Current screen: 'sessions' | 'nodes' | 'node'
  screen: 'sessions',
  // For 'node' screen: ordered array of node IDs we're paging through,
  // and the current index into that array.
  nodeOrder: [],
  nodeIndex: 0,
};

function _viewportSaysMobile() {
  return window.innerWidth <= MOBILE_BREAKPOINT_PX;
}
function _shouldBeMobile() {
  if (mobileState.manual === true) return true;
  if (mobileState.manual === false) return false;
  return _viewportSaysMobile();
}

function applyMobileMode() {
  const want = _shouldBeMobile();
  document.body.classList.toggle('mobile-mode', want);
  const btn = document.getElementById('mobile-mode-btn');
  if (btn) btn.classList.toggle('active', want);
  if (want) {
    // First-render the appropriate screen. If a session is already loaded,
    // jump straight to the node list; otherwise show the picker.
    if (sessionState.currentSessionId) {
      mobileState.screen = 'nodes';
    } else {
      mobileState.screen = 'sessions';
    }
    renderMobileScreen();
  } else {
    setTimeout(beginMobilePlacementReviewIfNeeded, 0);
  }
}

function toggleMobileMode() {
  // Manual toggle: if currently in mobile mode, leave; otherwise force on.
  const isOn = document.body.classList.contains('mobile-mode');
  mobileState.manual = isOn ? false : true;
  applyMobileMode();
}

window.addEventListener('resize', () => {
  // Auto-toggle only when manual override is null (the default)
  if (mobileState.manual === null) applyMobileMode();
});

// Top-bar back-button delegation (set up once)
document.addEventListener('DOMContentLoaded', () => {
  const back = document.getElementById('mob-back-btn');
  if (back) back.addEventListener('click', mobileBack);
  const leave = document.getElementById('mob-leave-btn');
  if (leave) leave.addEventListener('click', () => {
    mobileState.manual = false;
    applyMobileMode();
  });
});

function mobileBack() {
  if (mobileState.screen === 'node') {
    mobileState.screen = 'nodes';
    renderMobileScreen();
  } else if (mobileState.screen === 'nodes') {
    // Going back from node-list → session picker. Don't unload the
    // session (autosave isn't tied to the screen state) — user can swap
    // sessions from the picker directly.
    mobileState.screen = 'sessions';
    renderMobileScreen();
  }
}

function renderMobileScreen() {
  const screen = mobileState.screen;
  const back = document.getElementById('mob-back-btn');
  const titleEl = document.getElementById('mob-title');
  const counterEl = document.getElementById('mob-counter');
  const content = document.getElementById('mob-screen-content');
  if (!content) return;
  if (back) back.classList.toggle('hidden', screen === 'sessions');
  if (counterEl) counterEl.textContent = '';
  document.getElementById('mob-run-session').hidden = screen !== 'nodes';
  renderCanvasGroupBar();

  if (screen === 'sessions') {
    if (titleEl) titleEl.textContent = 'Sessions';
    content.innerHTML = renderMobileSessionList();
    wireMobileSessionList();
    return;
  }
  if (screen === 'nodes') {
    const sess = sessionState.sessions.find(s => String(s.id) === String(sessionState.currentSessionId));
    if (titleEl) titleEl.textContent = sess ? (sess.title || 'Session') : 'Nodes';
    content.innerHTML = renderMobileNodeList();
    wireMobileNodeList();
    return;
  }
  if (screen === 'node') {
    const id = mobileState.nodeOrder[mobileState.nodeIndex];
    const node = state.nodes.get(id);
    if (!node) {
      // Stale ref — fall back to node list
      mobileState.screen = 'nodes';
      renderMobileScreen();
      return;
    }
    if (titleEl) titleEl.textContent = node.title || 'Untitled';
    if (counterEl) counterEl.textContent = (mobileState.nodeIndex + 1) + ' / ' + mobileState.nodeOrder.length;
    content.innerHTML = renderMobileNodeView(node);
    wireMobileNodeView(node);
    return;
  }
}

// ── Session picker ──
function renderMobileSessionList() {
  const camps = sessionState.campaigns || [];
  if (!camps.length) {
    return `<div class="mob-empty-hint">No campaigns yet.<br>Switch to desktop mode to create one.</div>`;
  }
  // Build "last opened" row first
  let html = '';
  let lastOpenedHtml = '';
  try {
    const lastRaw = localStorage.getItem(MOBILE_LS_KEY);
    if (lastRaw) {
      const last = JSON.parse(lastRaw);
      const sess = (sessionState.sessions || []).find(s => String(s.id) === String(last.session_id));
      if (sess) {
        const camp = camps.find(c => String(c.id) === String(sess.campaign_id));
        lastOpenedHtml = `
          <div class="mob-section-title">Resume</div>
          <button class="mob-session-row last-opened" data-mob-session-id="${escAttr(sess.id)}">
            <span class="mob-session-title">${escHtml(sess.title || 'Untitled')}</span>
            <span class="mob-session-meta">${escHtml(camp ? camp.name : '')}${sess.session_date ? ' · ' + escHtml(sess.session_date) : ''}</span>
          </button>`;
      }
    }
  } catch (_) { /* localStorage may be blocked — silently skip */ }
  html += lastOpenedHtml;
  // Then list campaigns and their sessions
  camps.forEach(camp => {
    const campSessions = (sessionState.sessions || [])
      .filter(s => String(s.campaign_id) === String(camp.id))
      .slice()
      .sort((a, b) => {
        // Most recent first by session_date, falling back to id desc
        const da = a.session_date || '', db = b.session_date || '';
        if (da !== db) return db.localeCompare(da);
        return String(b.id).localeCompare(String(a.id));
      });
    if (!campSessions.length) return;
    html += `<div class="mob-section-title">${escHtml(camp.name || 'Campaign')}</div>`;
    campSessions.forEach(s => {
      html += `
        <button class="mob-session-row" data-mob-session-id="${escAttr(s.id)}">
          <span class="mob-session-title">${escHtml(s.title || 'Untitled')}</span>
          <span class="mob-session-meta">${s.session_date ? escHtml(s.session_date) : ''}${s.status ? ' · ' + escHtml(s.status) : ''}</span>
        </button>`;
    });
  });
  return html || `<div class="mob-empty-hint">No sessions found.</div>`;
}

function wireMobileSessionList() {
  document.querySelectorAll('.mob-session-row[data-mob-session-id]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.mobSessionId;
      try { localStorage.setItem(MOBILE_LS_KEY, JSON.stringify({ session_id: id })); } catch (_) {}
      await pickSession(id);
      mobileState.screen = 'nodes';
      renderMobileScreen();
    });
  });
}

// ── Node list ──
function _mobileGatherNodes() {
  // Same population logic as the canvas: session-scope nodes + home-native
  // campaign and arc nodes. We use state.nodes since deserializeCanvas has
  // already merged everything appropriate for the current session.
  const arr = [];
  state.nodes.forEach(n => arr.push(n));
  // Sort by canvas reading order: top-to-bottom, then left-to-right
  arr.sort((a, b) => {
    const ay = a.y || 0, by = b.y || 0;
    if (Math.abs(ay - by) > 12) return ay - by;
    return (a.x || 0) - (b.x || 0);
  });
  return arr;
}

function renderMobileNodeList() {
  let nodes = _mobileGatherNodes();
  const activeGroup = getCanvasGroupList().find(g => String(g.id) === String(sessionState.activeCanvasGroupId));
  if (activeGroup && Array.isArray(activeGroup.node_ids) && activeGroup.node_ids.length) {
    const groupIds = new Set(activeGroup.node_ids.map(String));
    const filtered = nodes.filter(n => groupIds.has(String(n.id)));
    if (filtered.length) nodes = filtered;
  }
  const actionHtml = `<div class="mob-session-actions-top"><button type="button" data-mob-create-brainstorm>＋ Brainstorm Node</button></div>`;
  if (!nodes.length) {
    return actionHtml + `<div class="mob-empty-hint">No nodes in this session yet.</div>`;
  }
  return actionHtml + nodes.map(n => {
    const def = BLOCK_TYPES[n.type] || BLOCK_TYPES.scene;
    const icon = def.icon;
    const summary = (n.summary || '').slice(0, 100);
    const scopeBadge = (n.scope === 'campaign')
      ? '<span class="mob-node-scope-pill campaign">CAMP</span>'
      : (n.scope === 'arc')
        ? '<span class="mob-node-scope-pill arc">ARC</span>'
        : '';
    return `
      <button class="mob-node-row" data-mob-node-id="${escAttr(n.id)}">
        <span class="mob-node-icon">${escHtml(icon)}</span>
        <span class="mob-node-content">
          <span class="mob-node-title">${escHtml(n.title || def.defaultTitle || 'Untitled')}</span>
          ${summary ? `<span class="mob-node-summary">${escHtml(summary)}</span>` : ''}
        </span>
        ${scopeBadge}
      </button>`;
  }).join('');
}

function wireMobileNodeList() {
  document.querySelector('[data-mob-create-brainstorm]')?.addEventListener('click', () => createSessionBrainstormNode());
  document.querySelectorAll('.mob-node-row[data-mob-node-id]').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.mobNodeId;
      // Build the swipe-able order from the current list
      const ordered = _mobileGatherNodes().map(n => n.id);
      const idx = ordered.indexOf(id);
      if (idx < 0) return;
      mobileState.nodeOrder = ordered;
      mobileState.nodeIndex = idx;
      mobileState.screen = 'node';
      renderMobileScreen();
    });
  });
}

// ── Single-node view ──
// Renders: editable title, type badge, the canvas-card body (so monsters /
// brainstorm items / table data render fully and stay interactive), then
// the side-panel form fields, then prev/next nav buttons.
// v1.3.78: mobile swipe-to-change-node is disabled; connected-node tags are used instead.
function getConnectedCanvasNodes(nodeId) {
  const out = [];
  const seen = new Set();
  (state.edges || []).forEach(edge => {
    const a = edge.from && edge.from.nodeId;
    const b = edge.to && edge.to.nodeId;
    let otherId = null;
    if (String(a) === String(nodeId)) otherId = b;
    else if (String(b) === String(nodeId)) otherId = a;
    if (!otherId || seen.has(otherId)) return;
    const other = state.nodes.get(otherId);
    if (!other) return;
    seen.add(otherId);
    out.push(other);
  });
  return out;
}

function renderMobileConnectedNodeLinks(node) {
  if (!node) return '';
  const connected = getConnectedCanvasNodes(node.id);
  if (!connected.length) return '';
  return `<div class="mob-connected-nodes">
    <div class="mob-connected-title">Connected nodes</div>
    <div class="mob-connected-list">
      ${connected.map(n => `<button type="button" data-mob-open-connected="${escAttr(n.id)}">${escHtml(n.title || 'Untitled')}</button>`).join('')}
    </div>
  </div>`;
}

function renderMobileNodeView(node) {
  const def = BLOCK_TYPES[node.type] || BLOCK_TYPES.scene;

  // Group fields by their `group` property, like renderSidePanelBody does
  const groups = [];
  let current = null;
  (def.fields || []).forEach(f => {
    if (!current || current.name !== (f.group || '')) {
      current = { name: f.group || '', fields: [] };
      groups.push(current);
    }
    current.fields.push(f);
  });
  let fieldsHtml = '';
  groups.forEach(g => {
    if (g.name) fieldsHtml += `<div class="mob-section-title">${escHtml(g.name)}</div>`;
    g.fields.forEach(f => {
      fieldsHtml += renderField(node, f);
    });
  });

  // Re-use renderNodeFace but only the body (no anchors needed on mobile).
  // Easiest path: render the whole face in a temp container and pluck the
  // .node-body out, OR call the body-builders directly. For simplicity
  // and to keep all the existing wiring, we build the face into a host
  // div and let the standard wire-up functions attach to it.
  const faceHtml = (typeof rqSafeRenderNodeFace === 'function' ? rqSafeRenderNodeFace(node) : renderNodeFace(node));

  return `
    <div class="mob-node-view">
      <input class="mob-node-view-title" type="text"
             value="${escAttr(node.title || '')}"
             placeholder="Untitled"
             spellcheck="false"
             autocorrect="off"
             autocapitalize="off"
             autocomplete="off"
             data-gramm="false"
             data-gramm_editor="false"
             data-enable-grammarly="false"
             data-lt-active="false"
             data-mob-title>
      <div>
        <span class="mob-node-view-typebadge">${escHtml(def.icon)} ${escHtml(def.label)}</span>
      </div>
      ${renderMobileConnectedNodeLinks(node)}
      <div class="mob-card-body" id="mob-card-host">
        ${faceHtml}
      </div>
      <div class="mob-fields">
        ${fieldsHtml}
      </div>
    </div>
    <div class="mob-node-nav">
      <button data-mob-prev type="button" ${mobileState.nodeIndex === 0 ? 'disabled' : ''}>← Prev</button>
      <span class="mob-nav-pos">${mobileState.nodeIndex + 1} / ${mobileState.nodeOrder.length}</span>
      <button data-mob-next type="button" ${mobileState.nodeIndex === mobileState.nodeOrder.length - 1 ? 'disabled' : ''}>Next →</button>
    </div>
  `;
}

function wireMobileNodeView(node) {
  // Hijack the canvas card's element reference — the card we just rendered
  // is in `#mob-card-host`, but the node's `.el` still points at the
  // original (hidden) canvas DOM. Wire-up functions look at children of
  // `nodeEl`, so we pass the host div in for the lookups.
  const host = document.getElementById('mob-card-host');
  if (host) {
    // Replace node.el temporarily so wireMonsterRollClicks etc. work on
    // the visible mobile DOM. We restore it after wiring; but since these
    // wire-up functions only QUERYSelector inside the passed nodeEl, the
    // attached listeners reference the elements they found there.
    // refreshNodeFace would re-render the canvas DOM — we'll override
    // that via a hook below to re-render OUR host div instead.
    if (typeof wireMonsterRollClicks   === 'function') wireMonsterRollClicks(host, node);
    if (typeof wireTrapRollClicks       === 'function') wireTrapRollClicks(host, node);
    if (typeof wireSceneHazardClicks    === 'function') wireSceneHazardClicks(host, node);
    if (typeof wireNpcPeekClicks        === 'function') wireNpcPeekClicks(host, node);
    if (typeof wireTableNode             === 'function') wireTableNode(host, node);
    if (typeof wireBrainstormNode        === 'function') wireBrainstormNode(host, node);
      if (typeof wireImageNode             === 'function') wireImageNode(host, node);
  }

  // Title input — mirror the side-panel commit shape. We treat this as
  // openNodeId-equivalent; commitOpenNodeFromForm reads title from
  // `spTitle.value`, but the mobile pathway just writes to node.title
  // directly and triggers markDirty.
  const titleInp = document.querySelector('input[data-mob-title]');
  if (titleInp) {
    const commitTitle = () => {
      const newTitle = titleInp.value || (BLOCK_TYPES[node.type]?.defaultTitle || 'Untitled');
      if (newTitle !== node.title) {
        node.title = newTitle;
        if (node.type === 'brainstorm') {
          ensureCanvasGroupForBrainstormNode(node, node.title);
          node._rqPendingBrainstormGroup = false;
        }
        if (node.scope === 'campaign') {
          const idx = sessionState.campaignBlocks.nodes.findIndex(n => n.id === node.id);
          if (idx >= 0) sessionState.campaignBlocks.nodes[idx].title = newTitle;
          markCampaignDirty();
        } else if (node.scope === 'arc') {
          const idx = sessionState.arcBlocks.nodes.findIndex(n => n.id === node.id);
          if (idx >= 0) sessionState.arcBlocks.nodes[idx].title = newTitle;
          markArcDirty();
        } else {
          markDirty();
        }
        // Update the topbar title without re-rendering
        const titleEl = document.getElementById('mob-title');
        if (titleEl) titleEl.textContent = newTitle;
      }
    };
    titleInp.addEventListener('blur', commitTitle);
    titleInp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); titleInp.blur(); }
    });
  }

  // Field commits — same pattern as the side panel but bound directly to
  // the mobile container. Debounced 200ms on input, immediate on blur.
  const fieldsHost = document.querySelector('.mob-fields');
  if (fieldsHost) {
    let fieldTimer = null;
    const commitFields = () => {
      // Mirror the field-walk part of commitOpenNodeFromForm()
      node.fields = node.fields || {};
      fieldsHost.querySelectorAll('[data-field-key]').forEach(el => {
        node.fields[el.dataset.fieldKey] = el.value;
      });
      const def = BLOCK_TYPES[node.type] || BLOCK_TYPES.scene;
      const sumField = (def.fields || []).find(f => f.summary);
      if (sumField) node.summary = node.fields[sumField.key] || '';
      // Route the dirty mark per scope, like the desktop commit does
      if (node.scope === 'campaign') {
        const idx = sessionState.campaignBlocks.nodes.findIndex(n => n.id === node.id);
        if (idx >= 0) {
          sessionState.campaignBlocks.nodes[idx] = {
            ...sessionState.campaignBlocks.nodes[idx],
            title: node.title, summary: node.summary, fields: node.fields,
          };
        }
        markCampaignDirty();
      } else if (node.scope === 'arc') {
        const idx = sessionState.arcBlocks.nodes.findIndex(n => n.id === node.id);
        if (idx >= 0) {
          sessionState.arcBlocks.nodes[idx] = {
            ...sessionState.arcBlocks.nodes[idx],
            title: node.title, summary: node.summary, fields: node.fields,
          };
        }
        markArcDirty();
      } else {
        markDirty();
      }
    };
    fieldsHost.querySelectorAll('[data-field-key]').forEach(el => {
      const evt = (el.tagName === 'SELECT') ? 'change' : 'input';
      el.addEventListener(evt, () => {
        if (fieldTimer) clearTimeout(fieldTimer);
        fieldTimer = setTimeout(commitFields, 200);
      });
      el.addEventListener('blur', () => {
        if (fieldTimer) { clearTimeout(fieldTimer); fieldTimer = null; }
        commitFields();
      });
    });
  }

  document.querySelectorAll('[data-mob-open-connected]').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.mobOpenConnected;
      const ids = mobileState.nodeOrder || [];
      if (!ids.includes(id)) ids.push(id);
      mobileState.nodeOrder = ids;
      mobileState.nodeIndex = Math.max(0, ids.indexOf(id));
      mobileState.screen = 'node';
      renderMobileScreen();
    });
  });

  // Prev / Next navigation buttons
  const prevBtn = document.querySelector('button[data-mob-prev]');
  const nextBtn = document.querySelector('button[data-mob-next]');
  if (prevBtn) prevBtn.addEventListener('click', () => mobileGoNode(-1));
  if (nextBtn) nextBtn.addEventListener('click', () => mobileGoNode(+1));

  // v1.3.78: swipe-to-change-node disabled on mobile.
  // Navigation remains available through Prev/Next and connected-node tags.
}

function mobileGoNode(delta) {
  const next = mobileState.nodeIndex + delta;
  if (next < 0 || next >= mobileState.nodeOrder.length) return;
  mobileState.nodeIndex = next;
  renderMobileScreen();
}

// Mirror canvas-saved-status into the mobile topbar status pill so the
// user knows their changes are saved. Use a MutationObserver to watch
// the desktop status element instead of reassigning setCanvasSavedState
// (which would be brittle across script-evaluation orderings).
window.addEventListener('DOMContentLoaded', () => {
  const src = document.getElementById('canvas-saved-status');
  const pill = document.getElementById('mob-status');
  if (!src || !pill) return;
  const sync = () => {
    const cls = ['idle','dirty','saving','saved','error'].find(c => src.classList.contains(c)) || 'idle';
    pill.className = 'mt-status ' + cls;
    pill.textContent = (cls === 'idle')   ? '·' :
                       (cls === 'dirty')  ? '●' :
                       (cls === 'saving') ? '↻' :
                       (cls === 'saved')  ? '✓' :
                       (cls === 'error')  ? '!' : cls;
  };
  sync();
  new MutationObserver(sync).observe(src, { attributes: true, attributeFilter: ['class'] });
});

// Activate on initial load if viewport already says mobile.
window.addEventListener('DOMContentLoaded', () => {
  if (_shouldBeMobile()) {
    // Defer one tick so other DOMContentLoaded handlers (auth etc) run first
    setTimeout(applyMobileMode, 0);
  }
});

// ── BOOT ─────────────────────────────────────────────────
// Stage 4a structure: split boot into two phases. The auth-independent
// parts (transform + palette) run on every page load so the topbar is
// usable. The app-content parts (live in Stage 4b: load session, restore
// nodes/edges) only run once we have an auth token.

function spcLatestLocalBackupText() {
  let newest = null;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key || !key.startsWith('spc_offline_session_backup:')) continue;
      const text = localStorage.getItem(key);
      if (!text) continue;
      let payload = null;
      try { payload = JSON.parse(text); } catch (_) { continue; }
      const ts = Date.parse(payload.exported_at || '') || 0;
      if (!newest || ts > newest.ts) newest = { text, payload, ts };
    }
  } catch (_) {}
  return newest;
}
function spcOpenBlankLocalSession() {
  const id = 'offline-' + Date.now();
  const row = { id, title: 'Offline Session', session_date: new Date().toISOString().slice(0,10), blocks: {nodes:[],edges:[],groups:[]} };
  sessionState.sessions = [row];
  sessionState.currentSessionId = id;
  sessionState.currentCampaignId = null;
  sessionState.currentArcId = null;
  document.getElementById('topbarSession').textContent = row.title;
  deserializeCanvas(row.blocks);
  setCanvasSavedState('saved');
  updateEmptyHint();
  if (document.body.classList.contains('mobile-mode')) {
    mobileState.screen = 'nodes';
    renderMobileScreen();
  }
}
async function spcEnterLocalOnlyMode() {
  window.SPC_LOCAL_ONLY = true;
  window.SPC_SUPABASE_OFFLINE = true;
  try { localStorage.setItem('spc_local_only_enabled','1'); } catch (_) {}
  rqHideLogin();
  setCanvasSavedState('idle');

  // Prefer the large-capacity IndexedDB snapshot introduced in v1.3.89.
  const idbBackup = await spcLatestIndexedDbBackup();
  if (idbBackup) {
    try {
      const file = new File([JSON.stringify(idbBackup)], 'latest-offline-backup.json', {type:'application/json'});
      importFocusedSessionJsonOffline(file, true, true);
      return;
    } catch (_) {}
  }

  // Backward compatibility for snapshots written by v1.3.88 and earlier.
  const latest = spcLatestLocalBackupText();
  if (latest && latest.text) {
    try {
      const file = new File([latest.text], 'latest-offline-backup.json', {type:'application/json'});
      importFocusedSessionJsonOffline(file, true, true);
      return;
    } catch (_) {}
  }
  spcOpenBlankLocalSession();
  if (typeof showToast === 'function') showToast('Local-only mode: new offline session opened.');
}
function spcExitLocalOnlyMode() {
  try { localStorage.removeItem('spc_local_only_enabled'); } catch (_) {}
  location.reload();
}
window.spcEnterLocalOnlyMode = spcEnterLocalOnlyMode;
window.spcExitLocalOnlyMode = spcExitLocalOnlyMode;

function boot() {
  applyTransform();
  rqConsumeOAuthCallback();
  try {
    const guardKey = sessionStorage.getItem(SPC_GUARD_RESUME_KEY);
    if (guardKey) { spcRestoreGuardedSession(guardKey); return; }
    if (localStorage.getItem('spc_local_only_enabled') === '1' || localStorage.getItem('spc_cloud_paused') === '1') {
      spcEnterLocalOnlyMode();
      return;
    }
  } catch (_) {}
  // Decide whether to show login or proceed straight to the app.
  const auth = rqGetAuth();
  if (auth && auth.access_token) {
    const now = Math.floor(Date.now() / 1000);
    if (auth.expires_at && auth.expires_at - now < 60) {
      rqRefreshToken().then(ok => {
        if (ok) { rqHideLogin(); rqBootstrapAfterAuth(); }
        else   { rqShowLogin(); }
      });
    } else {
      rqHideLogin();
      rqBootstrapAfterAuth();
    }
  } else {
    rqShowLogin();
  }
}

// Runs after a successful login (or on reload with a still-valid token).
// Opens the session picker so the user can pick or create a session.
function rqBootstrapAfterAuth() {
  setCanvasSavedState('idle');
  // Honor ?session=<id>[&node=<id>] deep-links from the search "Open in
  // new tab" feature. Loads the campaign/arc/session list, finds the
  // session row, loads it, and (if node is specified) focuses that node
  // after the canvas finishes deserializing.
  const params = new URLSearchParams(window.location.search);
  const sessionParam = params.get('session');
  const nodeParam    = params.get('node');
  if (sessionParam) {
    (async () => {
      try {
        await loadCampaignsAndArcsAndSessions();
        const target = (sessionState.sessions || []).find(s => String(s.id) === String(sessionParam));
        if (!target) {
          // Session not visible to this user (maybe wrong account / deleted) —
          // fall back to picker so they can pick something.
          openSessionPicker();
          return;
        }
        await loadSessionData(target);
        if (nodeParam) {
          // Defer focus until the canvas has had a chance to render
          setTimeout(() => focusDeepLinkedNode(nodeParam), 200);
        }
        // Clean the URL so refreshing doesn't re-trigger the deep link
        // unintentionally — keeps history neat.
        const cleanUrl = window.location.pathname;
        window.history.replaceState({}, '', cleanUrl);
      } catch (e) {
        console.warn('Deep-link bootstrap failed:', e);
        openSessionPicker();
      }
    })();
    return;
  }
  // No deep-link — normal flow
  if (!sessionState.currentSessionId) {
    openSessionPicker();
  }
}

// Focus a node identified by ID after a deep-link session load. Tries the
// canvas first; falls back to opening it as a frame card if it lives in
// the campaign or arc tier.
function focusDeepLinkedNode(nodeId) {
  const node = state.nodes.get(nodeId);
  if (node) {
    clearNodeSelection();
    selectNode(node);
    if (typeof frameSelection === 'function') frameSelection();
    return;
  }
  // Try frame tiers
  const cn = (sessionState.campaignBlocks.nodes || []).find(n => n.id === nodeId);
  if (cn && typeof openFrameNodeInSidePanel === 'function') {
    openFrameNodeInSidePanel(nodeId);
    return;
  }
  const an = (sessionState.arcBlocks.nodes || []).find(n => n.id === nodeId);
  if (an && typeof openArcFrameNodeInSidePanel === 'function') {
    openArcFrameNodeInSidePanel(nodeId);
    return;
  }
  // Couldn't find it — quiet fail. The session loaded; the user can search again.
}

// ── RUN SESSION ──
// Sections store references to the current canvas. The cards and combat
// screen both read the live nodes, including changes made since autosave.
function readRunSections(raw) {
  const ids = new Set();
  return (Array.isArray(raw) ? raw : []).filter(section => {
    if (typeof section?.id !== 'string' || !section.id || ids.has(section.id)) return false;
    ids.add(section.id);
    return true;
  }).map(section => ({
    id: section.id,
    name: String(section.name || 'Untitled section').slice(0, 100),
    node_ids: Array.isArray(section.node_ids)
      ? [...new Set(section.node_ids.filter(id => typeof id === 'string'))] : [],
  }));
}

function newRunSectionId() {
  return 'run_' + Date.now() + '_' + Math.random().toString(36).slice(2, 9);
}

function copyRunSections(idMap) {
  return sessionState.runSections.map(section => ({
    id: newRunSectionId(),
    name: section.name,
    node_ids: section.node_ids.map(id => idMap.get(id)).filter(Boolean),
  })).filter(section => section.node_ids.length);
}

const runSessionDialog = document.getElementById('run-session-dialog');
const runSessionNav = document.getElementById('run-session-sections');
const runSessionContent = document.getElementById('run-session-content');
const runSessionStatus = document.getElementById('run-session-status');
const runSessionNewForm = document.getElementById('run-session-new');
const runSessionOrganize = document.getElementById('run-session-organize');
let runSessionSectionId = '';
let runSessionEditing = false;
let runSessionReturn = null;

function openRunSession() {
  if (!sessionState.currentSessionId || loadingSession) {
    alert('Open a session first.');
    return;
  }
  if (runSessionDialog.open) return;
  if (sidePanel.classList.contains('open')) closeSidePanel();
  if (inFocusMode) exitFocusMode();
  runSessionSectionId = sessionState.runSections[0]?.id || '';
  runSessionEditing = !runSessionSectionId;
  document.getElementById('run-session-title').textContent =
    document.getElementById('topbarSession').textContent;
  runSessionStatus.textContent = '';
  renderRunSession();
  runSessionContent.scrollTop = 0;
  runSessionDialog.showModal();
}

function closeRunSession() {
  runSessionDialog.close();
}

function launchRunSessionEncounter(node, button) {
  runSessionReturn = {
    sessionId: sessionState.currentSessionId,
    scrollTop: runSessionContent.scrollTop,
    button,
  };
  // Close the modal during combat so the existing encounter overlay can
  // receive input. Keep its contents mounted to retain expanded cards.
  runSessionDialog.close();
  document.getElementById('encounter-focus-close').textContent = '✕ Return to Run Session';
  document.getElementById('encounter-focus-close').title = 'Return to Run Session (Esc)';
  enterEncounterFocusMode(node.id);
  document.getElementById('encounter-focus-close').focus();
}

function resumeRunSession() {
  const previous = runSessionReturn;
  if (!previous) return;
  runSessionReturn = null;
  document.getElementById('encounter-focus-close').textContent = '✕ Return to Canvas';
  document.getElementById('encounter-focus-close').title = 'Return to canvas (Esc)';
  if (previous.sessionId !== sessionState.currentSessionId) return;
  runSessionDialog.showModal();
  previous.button.focus({ preventScroll: true });
  runSessionContent.scrollTop = previous.scrollTop;
}

function renderRunSession() {
  const sections = sessionState.runSections;
  const index = sections.findIndex(section => section.id === runSessionSectionId);
  const section = sections[index];
  runSessionOrganize.setAttribute('aria-pressed', String(runSessionEditing));
  runSessionOrganize.textContent = runSessionEditing ? 'Done Organizing' : 'Organize';
  runSessionNewForm.hidden = !runSessionEditing;
  runSessionNav.innerHTML = sections.map(item => `
    <button type="button" data-run-section="${escAttr(item.id)}"
      aria-current="${item === section ? 'true' : 'false'}">${escHtml(item.name)}</button>
  `).join('');
  if (!section) {
    delete runSessionContent.dataset.section;
    runSessionContent.innerHTML = '<p class="run-session-empty">Create a section for an area, scene, or phase of the session. Then add the canvas cards you want at the table.</p>';
    return;
  }

  const cardStates = new Map(Array.from(runSessionContent.querySelectorAll('details[data-run-card]'),
    el => [el.dataset.runCard, el.open]));
  const sameSection = runSessionContent.dataset.section === section.id;
  const cards = section.node_ids.map(id => state.nodes.get(id)).filter(Boolean);
  runSessionContent.dataset.section = section.id;
  runSessionContent.innerHTML = `
    <div class="run-session-section-head">
      <h3>${escHtml(section.name)}</h3>
      ${runSessionEditing ? `<div class="run-session-tools">
        <button type="button" data-run-action="earlier" ${index === 0 ? 'disabled' : ''}>Move Earlier</button>
        <button type="button" data-run-action="later" ${index === sections.length - 1 ? 'disabled' : ''}>Move Later</button>
        <button type="button" data-run-action="rename">Rename</button>
        <button type="button" data-run-action="delete">Delete Section</button>
        <button type="button" data-run-action="search" aria-expanded="false" aria-controls="run-session-picker">+ Add Existing Node</button>
      </div>` : ''}
    </div>
    ${runSessionEditing ? `<div id="run-session-picker" hidden>
      <label for="run-session-query">Search this canvas</label>
      <input type="search" id="run-session-query" placeholder="Title, type, or content" autocomplete="off">
      <div id="run-session-results" aria-label="Matching canvas nodes"></div>
    </div>` : ''}
    ${cards.length ? `<div class="run-session-cards">${cards.map(node => {
      const def = BLOCK_TYPES[node.type] || BLOCK_TYPES.scene;
      const title = node.title || def.defaultTitle;
      const expanded = (sameSection ? cardStates.get(node.id) : undefined)
        ?? ['scene', 'npc', 'encounter'].includes(node.type);
      return `<article class="run-session-card">
        <details data-run-card="${escAttr(node.id)}" ${expanded ? 'open' : ''}>
          <summary><span class="run-session-card-type">${escHtml(def.label)}</span> ${escHtml(title)}</summary>
          <div class="run-session-card-body">${renderRunSessionCardBody(node, def)}</div>
        </details>
        ${node.type === 'encounter' || runSessionEditing ? `<div class="run-session-card-actions">
          ${node.type === 'encounter' ? `<button type="button" data-run-action="encounter" data-node-id="${escAttr(node.id)}">⚔ Run Encounter</button>` : ''}
          ${runSessionEditing ? `<button type="button" data-run-action="unlink" data-node-id="${escAttr(node.id)}" aria-label="Remove ${escAttr(title)} from section">Remove Link</button>` : ''}
        </div>` : ''}
      </article>`;
    }).join('')}</div>` : `<p class="run-session-empty">${runSessionEditing ? 'Use Add Existing Node to choose cards for this section.' : 'This section is empty. Open Organize to add canvas cards.'}</p>`}
  `;
  if (!sameSection) runSessionContent.scrollTop = 0;
}

function renderRunSessionCardBody(node, def) {
  const fields = node.fields || {};
  let html = (def.fields || []).filter(field => {
    const value = fields[field.key];
    return value != null && value !== '' && typeof value !== 'object';
  }).map(field => renderFocusFieldBlock(field, fields[field.key])).join('');
  if (!html && node.summary) {
    html = renderFocusFieldBlock({ label: 'Summary' }, node.summary);
  }
  if (node.type === 'encounter') {
    const count = Array.isArray(fields.monsters) ? fields.monsters.length : 0;
    html += `<p class="run-session-muted">${count} combatant${count === 1 ? '' : 's'}</p>`;
  } else if (def.isImage && node.image && !node.image.disabled) {
    const src = imagePayloadDisplaySrc(node.image);
    if (src) html += `<img class="run-session-image" loading="lazy" src="${escAttr(src)}" alt="${escAttr(node.image.name || node.title || 'Canvas image')}">`;
  } else if (def.isTable && node.table?.headers?.length) {
    const { headers, rows } = node.table;
    html += `<div class="run-session-table"><table><thead><tr>${headers.map(cell => `<th scope="col">${escHtml(cell)}</th>`).join('')}</tr></thead>
      <tbody>${(rows || []).map(row => `<tr>${headers.map((_, i) => `<td>${escHtml(String(row?.[i] ?? ''))}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  } else if (def.isBrainstorm && node.brainstorm?.items?.length) {
    html += `<ul>${node.brainstorm.items.map(item => `<li>${escHtml(item)}</li>`).join('')}</ul>`;
  }
  return html || '<p class="run-session-muted">No content yet.</p>';
}

function renderRunSessionResults(section) {
  const query = document.getElementById('run-session-query').value.trim().toLowerCase();
  const linked = new Set(section.node_ids);
  const results = Array.from(state.nodes.values()).filter(node => !linked.has(node.id)).map(node => {
    const hit = makeIndexEntry(node, node.scope, null);
    return { ...hit, label: BLOCK_TYPES[node.type]?.label || node.type };
  }).filter(hit => !query || hit.searchText.includes(query) || hit.label.toLowerCase().includes(query));
  results.sort((a, b) => Number(b.title.toLowerCase().includes(query)) - Number(a.title.toLowerCase().includes(query))
    || a.title.localeCompare(b.title));
  const list = document.getElementById('run-session-results');
  list.innerHTML = results.slice(0, 50).map(hit => `
    <button type="button" data-run-action="link" data-node-id="${escAttr(hit.id)}">
      <span>${escHtml(hit.title)}</span> <small>${escHtml(hit.label)}</small>
    </button>
  `).join('') || '<p>No available nodes match.</p>';
  if (results.length > 50) list.insertAdjacentHTML('beforeend', '<p>Showing 50 results. Refine your search to see more.</p>');
}

function handleRunSessionEscape() {
  const picker = document.getElementById('run-session-picker');
  if (picker && !picker.hidden) {
    runSessionContent.querySelector('[data-run-action="search"]').click();
  } else {
    closeRunSession();
  }
}

runSessionDialog.addEventListener('keydown', event => {
  event.stopPropagation();
  if (event.key === 'Escape') {
    event.preventDefault();
    handleRunSessionEscape();
  }
});
runSessionDialog.addEventListener('cancel', event => {
  event.preventDefault();
  handleRunSessionEscape();
});
runSessionOrganize.addEventListener('click', () => {
  runSessionEditing = !runSessionEditing;
  renderRunSession();
  if (runSessionEditing && !sessionState.runSections.length) {
    document.getElementById('run-session-new-name').focus();
  }
});
runSessionNewForm.addEventListener('submit', event => {
  event.preventDefault();
  const input = document.getElementById('run-session-new-name');
  const name = input.value.trim();
  if (!name) return;
  const section = { id: newRunSectionId(), name, node_ids: [] };
  sessionState.runSections.push(section);
  runSessionSectionId = section.id;
  input.value = '';
  markDirty();
  renderRunSession();
  input.focus();
});
runSessionNav.addEventListener('click', event => {
  const button = event.target.closest('[data-run-section]');
  if (!button || button.dataset.runSection === runSessionSectionId) return;
  runSessionSectionId = button.dataset.runSection;
  runSessionStatus.textContent = '';
  renderRunSession();
  runSessionNav.querySelector('[aria-current="true"]').focus({ preventScroll: true });
});
runSessionContent.addEventListener('input', event => {
  if (event.target.id !== 'run-session-query') return;
  const section = sessionState.runSections.find(item => item.id === runSessionSectionId);
  if (section) renderRunSessionResults(section);
});
runSessionContent.addEventListener('click', event => {
  const button = event.target.closest('[data-run-action]');
  if (!button) return;
  const sections = sessionState.runSections;
  const index = sections.findIndex(item => item.id === runSessionSectionId);
  const section = sections[index];
  if (!section) return;
  const { runAction: action, nodeId } = button.dataset;
  const node = state.nodes.get(nodeId);
  if (action === 'encounter') {
    if (node?.type === 'encounter') launchRunSessionEncounter(node, button);
    return;
  }
  if (!runSessionEditing) return;
  if (action === 'search') {
    const picker = document.getElementById('run-session-picker');
    picker.hidden = !picker.hidden;
    button.setAttribute('aria-expanded', String(!picker.hidden));
    if (picker.hidden) button.focus();
    else {
      renderRunSessionResults(section);
      document.getElementById('run-session-query').focus();
    }
    return;
  }
  if (action === 'link') {
    if (!node || section.node_ids.includes(nodeId)) return;
    const query = document.getElementById('run-session-query').value;
    section.node_ids.push(nodeId);
    markDirty();
    renderRunSession();
    document.getElementById('run-session-query').value = query;
    runSessionContent.querySelector('[data-run-action="search"]').click();
    runSessionStatus.textContent = 'Added ' + node.title + ' to ' + section.name + '.';
    return;
  }
  if (action === 'unlink') {
    section.node_ids = section.node_ids.filter(id => id !== nodeId);
  } else if (action === 'rename') {
    const name = prompt('Section name:', section.name)?.trim();
    if (!name) return;
    section.name = name.slice(0, 100);
  } else if (action === 'delete') {
    if (!confirm('Delete the section "' + section.name + '"? Its canvas nodes will remain on the canvas.')) return;
    sections.splice(index, 1);
    runSessionSectionId = (sections[index] || sections[index - 1])?.id || '';
  } else if (action === 'earlier' || action === 'later') {
    const next = index + (action === 'earlier' ? -1 : 1);
    if (!sections[next]) return;
    [sections[index], sections[next]] = [sections[next], sections[index]];
  } else {
    return;
  }
  markDirty();
  runSessionStatus.textContent = '';
  renderRunSession();
  (runSessionNav.querySelector('[aria-current="true"]') || document.getElementById('run-session-new-name'))
    .focus({ preventScroll: true });
});

wireCanvasGroupBar();
// Let the offline backup store initialize before boot tries to restore it.
queueMicrotask(boot);


// v1.3.28 — Canvas/Workshop action handoff diagnostics.
// Usage in console: await rqDebugWorkshopHandoff('Cloud of Alkanax') or pass a UUID.
window.rqDebugWorkshopHandoff = async function rqDebugWorkshopHandoff(idOrName) {
  const needle = String(idOrName || '').trim();
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(needle);
  const path = isUuid
    ? 'rq_monsters?id=eq.' + encodeURIComponent(needle) + '&select=*'
    : 'rq_monsters?name=ilike.' + encodeURIComponent('%' + needle + '%') + '&select=*&order=created_at.desc&limit=10';
  const rows = await sbFetch(path, { cache: 'no-store', headers: { 'Cache-Control': 'no-cache', 'Pragma': 'no-cache' } });
  const db = (rows || []).map(normalizeWorkshopMonsterSnapshot);
  const encounters = [];
  state.nodes.forEach(n => {
    if (n.type !== 'encounter') return;
    const list = (n.fields && n.fields.monsters) || [];
    list.forEach((m, idx) => {
      const sn = m.snapshot || {};
      if ((needle && JSON.stringify(sn).toLowerCase().includes(needle.toLowerCase())) || (db.some(r => String(r.id) === String(m.monster_id)))) {
        encounters.push({
          nodeId: n.id,
          nodeTitle: n.title,
          idx,
          monster_id: m.monster_id,
          snapshotName: sn.name,
          snapshotActions: (sn.actions || []).map(a => ({ name:a.name, damage:a.damage, saveDC:a.saveDC || a.saveDc || a.save_dc, descDice:(String(a.desc||'').match(/\d+d\d+(?:\s*[+\-]\s*\d+)?/g)||[]) })),
          fullStatblockActions: (m._fullStatblock && m._fullStatblock.actions || []).map(a => ({ name:a.name, damage:a.damage }))
        });
      }
    });
  });
  console.log('[rqDebugWorkshopHandoff] DB rows', db.map(r => ({ id:r.id, name:r.name, cr:r.cr, hp:r.hp, actions:(r.actions||[]).map(a => ({ name:a.name, damage:a.damage, saveDC:a.saveDC || a.saveDc || a.save_dc, descDice:(String(a.desc||'').match(/\d+d\d+(?:\s*[+\-]\s*\d+)?/g)||[]) })) })));
  console.log('[rqDebugWorkshopHandoff] Encounter snapshots', encounters);
  return { db, encounters };
};





// v1.3.40 — make NPC action-name helper resilient after all scripts load.
window.__rqNpcActionNameFix_v140 = true;
if (typeof window.displayActionName !== 'function') {
  window.displayActionName = function(action, override) {
    try {
      if (override && typeof override === 'string' && override.trim()) return override.trim();
      if (override && typeof override === 'object') {
        const oName = override.displayName || override.name || override.title || override.actionName;
        if (oName && String(oName).trim()) return String(oName).trim();
      }
      if (action && typeof action === 'object') {
        const aName = action.displayName || action.name || action.title || action.actionName || action.label;
        if (aName && String(aName).trim()) return String(aName).trim();
      }
      if (typeof action === 'string' && action.trim()) return action.trim();
    } catch (_) {}
    return 'Action';
  };
}


// v1.3.42 — safe node face renderer for deserialization.
function rqSafeRenderNodeFace(node) {
  try {
    return renderNodeFace(node);
  } catch (err) {
    console.error('[rqSafeRenderNodeFace] Node face render failed; using fallback face so canvas load can continue.', node, err);
    const title = (node && (node.title || node.name || node.type)) || 'Node';
    return `<div class="node-face-error"><strong>${escapeHtml ? escapeHtml(title) : title}</strong><br><span>Render error; open/edit to repair.</span></div>`;
  }
}



// v1.3.46 — clean accidental function-source native tooltips on NPC action controls.
(function(){
  function cleanNpcActionTooltips(){
    document.querySelectorAll('[title]').forEach(el => {
      const t = el.getAttribute('title') || '';
      if (/function\s+displayActionName\s*\(/.test(t)) {
        const txt = (el.textContent || '').replace(/\s+/g, ' ').trim();
        const label = txt.replace(/^🎲\s*/, '').split('[')[0].trim() || 'Action';
        el.setAttribute('title', label.startsWith('Roll ') ? label : 'Roll ' + label);
      }
    });
  }
  document.addEventListener('mouseover', cleanNpcActionTooltips, true);
  setTimeout(cleanNpcActionTooltips, 250);
})();



// v1.3.47 — NPC combat parity helpers.
// Gives NPC nodes with attached monster statblocks encounter-like HP controls, HP-state tags,
// and makes linked/team-up calculations able to count NPC monster skins.
function rqParseNumberLoose(v) {
  const n = Number(String(v ?? '').replace(/[^\d.-]/g, ''));
  return Number.isFinite(n) ? n : 0;
}
function rqNpcHpStateLabel(currentHp, maxHp) {
  const hp = Number(currentHp);
  const max = Number(maxHp);
  if (!Number.isFinite(hp) || !Number.isFinite(max) || max <= 0) return '';
  const pct = hp / max;
  if (pct <= 0.25) return 'Rough';
  if (pct <= 0.5) return 'Bloodied';
  if (hp <= 5 && max <= 20) return 'Last Leg';
  return '';
}
function rqNpcHpStateClass(label) {
  return label === 'Last Leg' ? 'last-leg' : label === 'Rough' ? 'rough' : label === 'Bloodied' ? 'bloodied' : '';
}
function rqNpcHpStateBadge(currentHp, maxHp) {
  const label = rqNpcHpStateLabel(currentHp, maxHp);
  if (!label) return '';
  return `<span class="mon-hp-state-badge ${rqNpcHpStateClass(label)}" title="HP state">${label}</span>`;
}
function rqGetNpcSkinData(node) {
  const d = node?.data || node || {};
  return d.monsterSkin || d.npcMonsterSkin || d.skin || d.statblock || d.monster || d.attachedMonster || null;
}
function rqGetNpcSkinHp(node) {
  const skin = rqGetNpcSkinData(node) || {};
  const d = node?.data || node || {};
  const max = Number(
    skin.maxHP ?? skin.maxHp ?? skin.hpMax ?? skin.max_hp ??
    skin.hp ?? d.npcMaxHP ?? d.maxHP ?? d.hpMax ?? d.hp
  ) || 0;
  const cur = Number(
    skin.currentHP ?? skin.currentHp ?? skin.hpCurrent ?? skin.current_hp ??
    d.npcCurrentHP ?? d.currentHP ?? d.hpCurrent ?? max
  ) || max || 0;
  return { current: cur, max };
}
function rqSetNpcSkinHpByNodeId(nodeId, nextHp) {
  try {
    const node = (typeof nodes !== 'undefined' ? nodes : []).find(n => String(n.id) === String(nodeId));
    if (!node) return;
    const skin = rqGetNpcSkinData(node);
    if (!skin) return;
    const hp = rqGetNpcSkinHp(node);
    const clamped = Math.max(0, Math.min(Number(nextHp) || 0, hp.max || Number(nextHp) || 0));
    skin.currentHP = clamped;
    skin.currentHp = clamped;
    skin.hpCurrent = clamped;
    node.data = node.data || {};
    node.data.npcCurrentHP = clamped;
    refreshNodeFace(node);
    if (typeof scheduleSave === 'function') scheduleSave();
    else if (typeof saveNow === 'function') saveNow();
  } catch (err) {
    console.error('[rqSetNpcSkinHpByNodeId] failed', nodeId, nextHp, err);
  }
}
function rqAdjustNpcSkinHpByNodeId(nodeId, delta) {
  const node = (typeof nodes !== 'undefined' ? nodes : []).find(n => String(n.id) === String(nodeId));
  if (!node) return;
  const hp = rqGetNpcSkinHp(node);
  rqSetNpcSkinHpByNodeId(nodeId, hp.current + Number(delta || 0));
}
function rqNpcMonsterCountsForTeamup() {
  try {
    const arr = (typeof nodes !== 'undefined' ? nodes : []);
    return arr
      .filter(n => (n.type === 'npc' || n.kind === 'npc') && rqGetNpcSkinData(n))
      .map(n => {
        const skin = rqGetNpcSkinData(n);
        const hp = rqGetNpcSkinHp(n);
        return {
          nodeId: n.id,
          name: skin.name || skin.displayName || n.title || n.name || 'NPC Monster',
          cr: skin.cr ?? skin.challenge_rating ?? skin.challengeRating ?? '0',
          hp: hp.max,
          currentHP: hp.current,
          ac: skin.ac ?? skin.armor_class ?? '',
          sourceNodeType: 'npc'
        };
      });
  } catch (err) {
    console.error('[rqNpcMonsterCountsForTeamup] failed', err);
    return [];
  }
}
window.rqNpcMonsterCountsForTeamup = rqNpcMonsterCountsForTeamup;




// v1.3.50 — connector endpoints use dot markers when not arrowed; connectors become dashed when crossing beneath nodes.
(function(){
  function rqFindNpcCards(){
    return [...document.querySelectorAll('.node, .canvas-node, .rq-node, .card')].filter(el => {
      const txt = (el.textContent || '');
      return /STATS:\s*/i.test(txt) && /CR\s+\d+/i.test(txt);
    });
  }

  function rqResolveNodeForCard(card){
    const txt = (card.textContent || '');
    const arr = (typeof nodes !== 'undefined' ? nodes : []);

    for (const n of arr){
      if (!(n?.type === 'npc' || n?.kind === 'npc')) continue;
      const skin = rqGetNpcSkinData(n);
      if (!skin) continue;
      const nm = String(skin.name || skin.displayName || '').trim();
      if (nm && txt.includes(nm)) return n;
    }

    return null;
  }

  function rqApplyNpcCombatEnhancements(){
    rqFindNpcCards().forEach(card => {
      if (card.querySelector('.npc-combat-hp-wrap')) return;

      const node = rqResolveNodeForCard(card);
      if (!node) return;

      const skin = rqGetNpcSkinData(node);
      if (!skin) return;

      const hp = rqGetNpcSkinHp(node);

      const statsLine = [...card.querySelectorAll('*')].find(el => {
        const t = el.textContent || '';
        return /STATS:\s*/i.test(t) && /HP\s+\d+/i.test(t);
      });

      if (!statsLine) return;

      const wrap = document.createElement('div');
      wrap.className = 'npc-combat-hp-wrap';
      wrap.innerHTML = `
        <span class="npc-combat-hp-label">HP</span>
        <input class="npc-combat-hp-input" type="number" value="${hp.current}" min="0" max="${hp.max}">
        <button type="button" class="npc-combat-hp-step" data-delta="-1">−</button>
        <button type="button" class="npc-combat-hp-step" data-delta="1">+</button>
        <span class="npc-combat-hp-max">/ ${hp.max}</span>
        <span class="npc-combat-hp-state">${rqNpcHpStateBadge(hp.current, hp.max)}</span>
      `;

      statsLine.insertAdjacentElement('afterend', wrap);

      const input = wrap.querySelector('.npc-combat-hp-input');

      input.addEventListener('change', () => {
        rqSetNpcSkinHpByNodeId(node.id, Number(input.value || 0));
        const next = rqGetNpcSkinHp(node);
        wrap.querySelector('.npc-combat-hp-state').innerHTML =
          rqNpcHpStateBadge(next.current, next.max);
      });

      wrap.querySelectorAll('.npc-combat-hp-step').forEach(btn => {
        btn.addEventListener('click', () => {
          rqAdjustNpcSkinHpByNodeId(node.id, Number(btn.dataset.delta || 0));
          const next = rqGetNpcSkinHp(node);
          input.value = next.current;
          wrap.querySelector('.npc-combat-hp-state').innerHTML =
            rqNpcHpStateBadge(next.current, next.max);
        });
      });
    });
  }

  window.rqApplyNpcCombatEnhancements = rqApplyNpcCombatEnhancements;

  const mo = new MutationObserver(() => {
    clearTimeout(window.__rqNpcCombatEnhancerTick);
    window.__rqNpcCombatEnhancerTick =
      setTimeout(rqApplyNpcCombatEnhancements, 100);
  });

  if (document.body){
    mo.observe(document.body, { childList:true, subtree:true });
  }

  setTimeout(rqApplyNpcCombatEnhancements, 250);
  setTimeout(rqApplyNpcCombatEnhancements, 1000);
})();




// v1.3.47 — include NPC statblock skins in linked/team-up encounter monster pools where possible.
(function(){
  function mergeNpcSkins(list) {
    const base = Array.isArray(list) ? list.slice() : [];
    const existingNodeIds = new Set(base.map(x => String(x.nodeId || x.id || x.sourceNodeId || '')));
    for (const m of rqNpcMonsterCountsForTeamup()) {
      if (!existingNodeIds.has(String(m.nodeId))) base.push(m);
    }
    return base;
  }
  window.rqMergeNpcSkinsIntoMonsterList = mergeNpcSkins;
  const names = [
    'getLinkedEncounterMonsters',
    'collectLinkedEncounterMonsters',
    'getTeamupMonsters',
    'collectTeamupMonsters',
    'getEncounterTeamMonsters'
  ];
  for (const name of names) {
    const fn = window[name];
    if (typeof fn === 'function' && !fn.__rqNpcParityWrapped) {
      const wrapped = function(...args) {
        return mergeNpcSkins(fn.apply(this, args));
      };
      wrapped.__rqNpcParityWrapped = true;
      window[name] = wrapped;
    }
  }
})();


// v1.3.82 one-time console migration helper.
// Usage: await window.migrateLegacySessionImages([114,118])
window.migrateLegacySessionImages = async function migrateLegacySessionImages(sessionIds) {
  sessionIds = Array.isArray(sessionIds) ? sessionIds : [sessionIds];
  const report = [];
  function dataUrlToBlob(dataUrl) {
    const m = String(dataUrl || '').match(/^data:([^;,]+)?(;base64)?,(.*)$/);
    if (!m) throw new Error('Invalid data URL');
    const mime = m[1] || 'application/octet-stream';
    const isB64 = !!m[2];
    const body = m[3] || '';
    if (isB64) {
      const bin = atob(body);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return new Blob([bytes], { type: mime });
    }
    return new Blob([decodeURIComponent(body)], { type: mime });
  }
  for (const sid of sessionIds) {
    const rows = await sbFetch('sessions?id=eq.' + encodeURIComponent(sid) + '&select=id,title,blocks&limit=1');
    if (!rows || !rows[0]) { report.push({ session_id: sid, error: 'not found' }); continue; }
    const row = rows[0];
    const blocks = row.blocks && typeof row.blocks === 'object' ? row.blocks : {};
    const nodes = Array.isArray(blocks.nodes) ? blocks.nodes : [];
    let changed = 0;
    for (const nd of nodes) {
      if (!nd || nd.type !== 'image' || !nd.image || typeof nd.image !== 'object') continue;
      const dataUrl = String(nd.image.dataUrl || '');
      if (!dataUrl.startsWith('data:image')) continue;
      const blob = dataUrlToBlob(dataUrl);
      const ext = (blob.type.split('/')[1] || 'png').replace(/[^a-z0-9]/gi, '') || 'png';
      const file = new File([blob], _spSafePathPart(nd.image.name || nd.title || nd.id || 'image') + '.' + ext, { type: blob.type });
      const stored = await uploadSessionImageFile(file, { id: nd.id, title: nd.title || nd.image.name || 'Image' });
      nd.image = { ...compactImagePayload(nd.image), ...stored, dataUrl: '' };
      changed++;
    }
    if (changed) {
      await sbFetch('sessions?id=eq.' + encodeURIComponent(row.id), {
        method: 'PATCH',
        prefer: 'return=minimal',
        body: JSON.stringify({ blocks })
      });
      const cached = (sessionState.sessions || []).find(s => String(s.id) === String(row.id));
      if (cached) cached.blocks = blocks;
    }
    report.push({ session_id: row.id, title: row.title, migrated_images: changed });
  }
  console.table(report);
  return report;
};


// ── v1.3.84 OFFLINE RESCUE BACKUP / RESTORE ─────────────────────────────
// Local-first emergency layer for Supabase egress lockouts. This does not
// replace Supabase sync; it gives the currently focused session a file-backed
// restore path and a browser-local autosnapshot when network saves fail.
const SPC_OFFLINE_BACKUP_PREFIX = 'spc_offline_session_backup:';
function spcCurrentOfflineBackupKey() {
  const sid = sessionState && sessionState.currentSessionId ? String(sessionState.currentSessionId) : 'unsaved';
  return SPC_OFFLINE_BACKUP_PREFIX + sid;
}
function spcDownloadText(filename, text, mime) {
  const blob = new Blob([text], { type: mime || 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { try { URL.revokeObjectURL(url); a.remove(); } catch (_) {} }, 1000);
}
function spcCanvasImageToDataUrl(imgEl) {
  return new Promise(resolve => {
    try {
      if (!imgEl || !imgEl.src) return resolve('');
      if (String(imgEl.src).startsWith('data:image')) return resolve(imgEl.src);
      const im = new Image();
      im.crossOrigin = 'anonymous';
      im.onload = function() {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = im.naturalWidth || im.width || 1;
          canvas.height = im.naturalHeight || im.height || 1;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(im, 0, 0);
          resolve(canvas.toDataURL('image/png'));
        } catch (_) { resolve(''); }
      };
      im.onerror = () => resolve('');
      im.src = imgEl.src;
    } catch (_) { resolve(''); }
  });
}
async function serializeCanvasForOfflineBackup() {
  const blocks = serializeCanvas();
  // Best-effort image embedding: if the rendered image is accessible, bake it
  // into the export so an offline Mac can still show maps/artwork. If CORS
  // prevents it, the export keeps the existing Supabase URL/path reference.
  for (const n of blocks.nodes || []) {
    if (!n || n.type !== 'image' || !n.image) continue;
    if (String(n.image.dataUrl || '').startsWith('data:image')) continue;
    const live = state.nodes && state.nodes.get ? state.nodes.get(n.id) : null;
    const imgEl = live && live.el ? live.el.querySelector('img') : null;
    const dataUrl = await spcCanvasImageToDataUrl(imgEl);
    if (dataUrl) n.image = { ...n.image, dataUrl };
  }
  return blocks;
}
async function buildOfflineSessionBackup(reason, blocksOverride) {
  // Autosave already serialized the canvas. Reuse that payload rather than
  // traversing the entire canvas a second time. Manual exports still use the
  // image-embedding serializer when no override is supplied.
  const blocks = blocksOverride || await serializeCanvasForOfflineBackup();
  const row = (sessionState.sessions || []).find(s => String(s.id) === String(sessionState.currentSessionId)) || {};
  return {
    app: 'Session Canvas Planner',
    offline_rescue: true,
    version: '1.3.92',
    reason: reason || 'manual_export',
    exported_at: new Date().toISOString(),
    session: {
      id: sessionState.currentSessionId || row.id || null,
      title: row.title || document.getElementById('topbarSession')?.textContent || 'Offline Session',
      session_date: row.session_date || null,
      campaign_id: sessionState.currentCampaignId || row.campaign_id || null,
      arc_id: sessionState.currentArcId || row.arc_id || null,
      status: row.status || null,
      sort_order: row.sort_order || null,
      blocks
    },
    campaignBlocks: sessionState.campaignBlocks || { nodes: [], collections: [], edges: [] },
    arcBlocks: sessionState.arcBlocks || { nodes: [], collections: [], edges: [] }
  };
}
const SPC_OFFLINE_DB_NAME = 'session-planner-canvas-offline';
const SPC_OFFLINE_DB_VERSION = 1;
const SPC_OFFLINE_DB_STORE = 'session_backups';
let _spcOfflineDbPromise = null;
function spcOpenOfflineDb() {
  if (_spcOfflineDbPromise) return _spcOfflineDbPromise;
  _spcOfflineDbPromise = new Promise((resolve, reject) => {
    if (!window.indexedDB) return reject(new Error('IndexedDB is unavailable in this browser.'));
    const req = indexedDB.open(SPC_OFFLINE_DB_NAME, SPC_OFFLINE_DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(SPC_OFFLINE_DB_STORE)) {
        const store = db.createObjectStore(SPC_OFFLINE_DB_STORE, { keyPath: 'key' });
        store.createIndex('exported_at', 'exported_at', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB open failed.'));
  });
  return _spcOfflineDbPromise;
}
async function spcPutOfflineBackup(key, backup) {
  const db = await spcOpenOfflineDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(SPC_OFFLINE_DB_STORE, 'readwrite');
    tx.objectStore(SPC_OFFLINE_DB_STORE).put({ key, exported_at: backup.exported_at, backup });
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error || new Error('IndexedDB backup write failed.'));
    tx.onabort = () => reject(tx.error || new Error('IndexedDB backup write aborted.'));
  });
}
async function spcLatestIndexedDbBackup() {
  try {
    const db = await spcOpenOfflineDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(SPC_OFFLINE_DB_STORE, 'readonly');
      const store = tx.objectStore(SPC_OFFLINE_DB_STORE);
      const index = store.index('exported_at');
      const req = index.openCursor(null, 'prev');
      req.onsuccess = () => {
        const cursor = req.result;
        resolve(cursor && cursor.value ? cursor.value.backup : null);
      };
      req.onerror = () => reject(req.error || new Error('IndexedDB backup read failed.'));
    });
  } catch (_) {
    return null;
  }
}
async function spcRestoreGuardedSession(key) {
  spcGuardBackupKey = key;
  spcCloudGuard.blocked = true;
  spcCloudStatus();
  try {
    const db = await spcOpenOfflineDb();
    const backup = await new Promise((resolve, reject) => {
      const request = db.transaction(SPC_OFFLINE_DB_STORE, 'readonly').objectStore(SPC_OFFLINE_DB_STORE).get(key);
      request.onsuccess = () => resolve(request.result?.backup);
      request.onerror = () => reject(request.error);
    });
    if (!backup?.session?.blocks || !Array.isArray(backup.session.blocks.nodes)) {
      throw new Error('Local snapshot was not found or is incomplete.');
    }
    rqHideLogin();
    importFocusedSessionJsonOffline(new File([JSON.stringify(backup)], 'guarded-session.json', {type:'application/json'}), true, true);
  } catch (e) {
    console.warn('Local snapshot restore failed:', e);
    rqShowLogin();
    alert('The guarded local snapshot could not be opened. Import your Offline JSON backup, or explicitly reconnect to open the cloud copy.');
  }
}
async function saveOfflineSessionSnapshot(reason, blocksOverride, backupKey) {
  if (!sessionState || !sessionState.currentSessionId) return false;
  const key = backupKey || spcCurrentOfflineBackupKey();
  const built = await buildOfflineSessionBackup(reason || 'local_snapshot', blocksOverride);
  // Freeze the snapshot before waiting for IndexedDB to open or start its
  // transaction, so later edits cannot change the saved generation.
  const backup = typeof structuredClone === 'function'
    ? structuredClone(built) : JSON.parse(JSON.stringify(built));

  // v1.3.89: IndexedDB is the primary automatic snapshot store. Unlike
  // localStorage it is intended for multi-megabyte structured data and does
  // not require JSON.stringify on every combat edit.
  await spcPutOfflineBackup(key, backup);
  window.SPC_OFFLINE_SAVE_BLOCKED = false;

  // Keep only tiny discovery metadata in localStorage. Once the IndexedDB copy
  // is committed, remove an obsolete same-session localStorage snapshot that
  // may be consuming the browser's small synchronous quota.
  try {
    localStorage.setItem('spc_offline_last', backup.exported_at);
    localStorage.setItem('spc_offline_backend', 'indexeddb');
    localStorage.removeItem(key);
  } catch (_) {}
  return true;
}
async function exportFocusedSessionJsonOffline() {
  if (!sessionState.currentSessionId) { alert('Open a session before exporting an offline backup.'); return; }
  const backup = await buildOfflineSessionBackup('manual_export');
  const title = String(backup.session.title || 'session').replace(/[^a-z0-9._-]+/gi, '-').replace(/^-+|-+$/g, '') || 'session';
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const text = JSON.stringify(backup, null, 2);
  try { localStorage.setItem(spcCurrentOfflineBackupKey(), text); } catch (_) {}
  spcDownloadText(title + '-offline-backup-' + stamp + '.json', text, 'application/json');
  if (typeof showToast === 'function') showToast('Offline JSON backup exported.');
}
function importFocusedSessionJsonOffline(file, skipConfirm, quietRestore = false) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async function() {
    try {
      const payload = JSON.parse(String(reader.result || ''));
      const sess = payload.session || payload;
      const blocks = sess.blocks || payload.blocks || payload;
      if (!blocks || !Array.isArray(blocks.nodes)) throw new Error('This file does not look like a Session Canvas backup.');
      if (!skipConfirm && !confirm('Import this offline backup into the current browser session? This replaces the currently visible canvas.')) return;
      loadingSession = true;
      sessionState.currentSessionId = sess.id || sessionState.currentSessionId || ('offline-' + Date.now());
      sessionState.currentCampaignId = sess.campaign_id || sessionState.currentCampaignId || null;
      sessionState.currentArcId = sess.arc_id || sessionState.currentArcId || null;
      if (payload.campaignBlocks) sessionState.campaignBlocks = payload.campaignBlocks;
      if (payload.arcBlocks) sessionState.arcBlocks = payload.arcBlocks;
      const existing = (sessionState.sessions || []).find(s => String(s.id) === String(sessionState.currentSessionId));
      const row = existing || { id: sessionState.currentSessionId };
      row.title = sess.title || row.title || 'Imported Offline Session';
      row.session_date = sess.session_date || row.session_date || null;
      row.campaign_id = sessionState.currentCampaignId;
      row.arc_id = sessionState.currentArcId;
      row.blocks = blocks;
      if (!existing) sessionState.sessions.push(row);
      document.getElementById('topbarSession').textContent = row.title;
      deserializeCanvas(blocks);
      renderCampaignFrame();
      renderArcFrame();
      renderCanvasGroupBar();
      loadingSession = false;
      saveGen = lastSavedGen = 0;
      spcLocalSavedStamp = quietRestore ? spcLocalStamp() : null;
      setCanvasSavedState(quietRestore && spcUseLocalAutosave() ? spcLocalSaveLabel() : quietRestore ? 'saved' : 'dirty');
      updateEmptyHint();
      if (document.body.classList.contains('mobile-mode')) {
        mobileState.screen = 'nodes';
        renderMobileScreen();
      }
      if (!quietRestore) {
        await saveOfflineSessionSnapshot('imported_backup');
        alert('Offline backup imported locally. Use Save/Sync only after Supabase is healthy.');
      }
    } catch (err) {
      loadingSession = false;
      alert('Import failed: ' + (err && err.message ? err.message : err));
    }
  };
  reader.readAsText(file);
}
function installOfflineRescueControls() {
  if (document.getElementById('spcOfflineImportFile')) return;
  const menu = document.getElementById('overflow-menu');
  if (menu) {
    const div = document.createElement('div');
    div.className = 'overflow-divider';
    menu.appendChild(div);
    const exportBtn = document.createElement('button');
    exportBtn.className = 'overflow-item';
    exportBtn.type = 'button';
    exportBtn.innerHTML = '<span class="overflow-item-icon">🛟</span> Export Offline JSON';
    exportBtn.addEventListener('click', () => { hideOverflowMenu(); exportFocusedSessionJsonOffline(); });
    menu.appendChild(exportBtn);
    const importBtn = document.createElement('button');
    importBtn.className = 'overflow-item';
    importBtn.type = 'button';
    importBtn.innerHTML = '<span class="overflow-item-icon">📥</span> Import Offline JSON';
    importBtn.addEventListener('click', () => { hideOverflowMenu(); document.getElementById('spcOfflineImportFile').click(); });
    menu.appendChild(importBtn);
  }
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'application/json,.json';
  input.id = 'spcOfflineImportFile';
  input.style.display = 'none';
  input.addEventListener('change', function() { importFocusedSessionJsonOffline(this.files && this.files[0]); this.value = ''; });
  document.body.appendChild(input);
}
window.exportFocusedSessionJsonOffline = exportFocusedSessionJsonOffline;
window.importFocusedSessionJsonOffline = importFocusedSessionJsonOffline;
window.saveOfflineSessionSnapshot = saveOfflineSessionSnapshot;
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', installOfflineRescueControls);
else installOfflineRescueControls();


// v1.3.86 direct import handler, also callable from HTML when cached/late event wiring is unreliable.
function spcHandleLoginImport(input) {
  const file = input && input.files && input.files[0];
  if (input) input.value = '';
  if (!file) return;
  window.SPC_LOCAL_ONLY = true;
  window.SPC_SUPABASE_OFFLINE = true;
  try { localStorage.setItem('spc_local_only_enabled','1'); } catch (_) {}
  rqHideLogin();
  importFocusedSessionJsonOffline(file, true);
}
window.spcHandleLoginImport = spcHandleLoginImport;

// v1.3.85 local-only login controls
window.addEventListener('DOMContentLoaded', () => {
  const localBtn = document.getElementById('rqLocalOnlyBtn');
  if (localBtn) localBtn.addEventListener('click', spcEnterLocalOnlyMode);
  const importBtn = document.getElementById('rqLocalImportBtn');
  const importInput = document.getElementById('rqLocalImportFile');
  if (importBtn && importInput) {
    importBtn.addEventListener('click', () => importInput.click());
    importInput.addEventListener('change', function() {
      const file = this.files && this.files[0];
      this.value = '';
      if (!file) return;
      window.SPC_LOCAL_ONLY = true;
      window.SPC_SUPABASE_OFFLINE = true;
      try { localStorage.setItem('spc_local_only_enabled','1'); } catch (_) {}
      rqHideLogin();
      importFocusedSessionJsonOffline(file, true);
    });
  }
});

// v1.3.100 — Encounter Builder: display HP, categorized actions, geographic/wave groups.
let encounterBuilderNodeId = null;
const ecbCollapsedGroups = new Set();
function encounterBuilderNode(){return encounterBuilderNodeId == null ? null : state.nodes.get(encounterBuilderNodeId);}
function openEncounterBuilder(nodeId){
 const node=state.nodes.get(nodeId);if(!node||node.type!=='encounter')return;
 if(inEncounterFocusMode)exitEncounterFocusMode(false);
 document.getElementById('ecb-close').textContent = runSessionReturn ? '✕ Return to Run Session' : '✕ Return to Canvas';
 encounterBuilderNodeId=nodeId;ecbCollapsedGroups.clear();
 document.body.classList.add('encounter-builder-active');
 document.getElementById('encounter-builder-overlay').classList.add('open');renderEncounterBuilder();
}
function openEncounterBuilderFromFocus(){const id=encounterFocusState&&encounterFocusState.nodeId;if(id!=null)openEncounterBuilder(id);}
function closeEncounterBuilder(){closeEncounterBuilderDetail();document.getElementById('encounter-builder-overlay').classList.remove('open');document.body.classList.remove('encounter-builder-active');const node=encounterBuilderNode();encounterBuilderNodeId=null;if(node)refreshNodeFace(node);resumeRunSession();}
function ecbGroup(m){return String(m._encounterGroup||'Unassigned');}
function ecbGroups(node){return [...new Set([...(node.fields.encounterGroups||[]),...(node.fields.monsters||[]).map(ecbGroup),'Unassigned'])];}
function ecbMoveGroup(node,group,delta){
 const groups=ecbGroups(node),index=groups.indexOf(group),next=index+delta;
 if(index<0||next<0||next>=groups.length)return;
 [groups[index],groups[next]]=[groups[next],groups[index]];
 node.fields.encounterGroups=groups;markDirty();renderEncounterBuilder();
}
function ecbTypeSignature(m){
 const sn=m?.snapshot||{},copy={...sn};delete copy.name;delete copy.description;
 return JSON.stringify(copy);
}
function ecbMatchingTypeInstances(node,m){
 const sig=ecbTypeSignature(m);
 return (node.fields.monsters||[]).filter(x=>ecbTypeSignature(x)===sig);
}
function ecbTypeLabel(node,m){
 const explicit=String(m._encounterTypeName||'').trim();if(explicit)return explicit;
 const original=String(m.snapshot?.name||'').trim(),display=ecbReferenceName(m,node);
 if(/guardpost/i.test(ecbGroup(m))&&/^(pik|tik)$/i.test(display))return 'Runeforged Ice-Goblin Guard';
 if(original&&original!==display)return original;
 const matches=ecbMatchingTypeInstances(node,m);
 return original||'Unknown creature type';
}
// Area notes are contained in their encounter, not free-positioned canvas nodes.
const ECB_AREA_NOTE_TYPES=['scene','table','npc','clue','trap','reward','skillchallenge','brainstorm','image'];
function ecbAreaNotes(node,group){
 const notes=node.fields.encounterAreaNotes||{};
 return Array.isArray(notes[group])?notes[group]:[];
}
let ecbAreaNoteEditing=null;
const ecbExpandedNoteAreas=new Set();
function ecbToggleNoteWidth(group){
 if(ecbExpandedNoteAreas.has(group))ecbExpandedNoteAreas.delete(group);
 else ecbExpandedNoteAreas.add(group);
 renderEncounterBuilder();
}

function ecbAddAreaNote(node,group,type){
 const def=BLOCK_TYPES[type];if(!def)return;
 if(!node.fields.encounterAreaNotes)node.fields.encounterAreaNotes={};
 const notes=node.fields.encounterAreaNotes[group]||(node.fields.encounterAreaNotes[group]=[]);
 const item={id:'area-note-'+Date.now()+'-'+Math.random().toString(36).slice(2,7),type,title:def.defaultTitle||def.label,fields:{},summary:''};
 if(def.isTable)item.table=JSON.parse(JSON.stringify(def.defaultTable));
 if(def.isBrainstorm)item.brainstorm=JSON.parse(JSON.stringify(def.defaultBrainstorm));
 notes.push(item);
 ecbAreaNoteEditing={group,id:item.id};
 markDirty();renderEncounterBuilder();
 const field=document.querySelector('.ecb-area-note-tile[data-note-id="'+item.id+'"] .ecb-note-title-input');
 if(field){field.focus();field.select();}
}
function ecbEditAreaNote(node,group,id){
 const item=ecbAreaNotes(node,group).find(n=>n.id===id);if(!item)return;
 ecbAreaNoteEditing={group,id};renderEncounterBuilder();
 const field=document.querySelector('.ecb-area-note-tile[data-note-id="'+id+'"] .ecb-note-title-input');
 if(field)field.focus();
}
function ecbSaveAreaNote(node,group,id,tile){
 const item=ecbAreaNotes(node,group).find(n=>n.id===id);if(!item||!tile)return;
 item.title=(tile.querySelector('.ecb-note-title-input')?.value||'').trim().slice(0,160)||(BLOCK_TYPES[item.type]?.defaultTitle||'Note');
 item.summary=(tile.querySelector('.ecb-note-body-input')?.value||'').slice(0,10000);
 ecbAreaNoteEditing=null;markDirty();renderEncounterBuilder();
}
function ecbMoveAreaNote(node,fromGroup,id,toGroup){
 if(!toGroup||toGroup===fromGroup||!ecbGroups(node).includes(toGroup))return;
 const source=ecbAreaNotes(node,fromGroup),index=source.findIndex(n=>n.id===id);
 if(index<0)return;
 const [item]=source.splice(index,1);
 const notes=node.fields.encounterAreaNotes||(node.fields.encounterAreaNotes={});
 (notes[toGroup]||(notes[toGroup]=[])).push(item);
 if(ecbAreaNoteEditing?.id===id)ecbAreaNoteEditing=null;
 markDirty();renderEncounterBuilder();
}
function ecbAreaNotesMarkup(node,group){
 const notes=ecbAreaNotes(node,group);
 return '<div class="ecb-area-notes"><div class="ecb-area-notes-title">Area notes</div><div class="ecb-area-note-tools">'+
 ECB_AREA_NOTE_TYPES.map(type=>{const def=BLOCK_TYPES[type];return '<button type="button" data-ecb-note-add="'+escHtml(group)+'::'+type+'" title="Add '+escHtml(def.label)+'">'+def.icon+' '+escHtml(def.label)+'</button>';}).join('')+'</div>'+
 '<div class="ecb-area-note-tiles">'+notes.map(item=>{const editing=ecbAreaNoteEditing?.group===group&&ecbAreaNoteEditing?.id===item.id;return '<div class="ecb-area-note-tile" data-note-id="'+escHtml(item.id)+'">'+(editing?'<div class="ecb-note-edit-form"><label>Title<input class="ecb-note-title-input" maxlength="160" value="'+escHtml(item.title||'')+'"></label><label>Notes<textarea class="ecb-note-body-input" rows="5">'+escHtml(item.summary||'')+'</textarea></label><div class="ecb-note-edit-actions"><button type="button" data-ecb-note-save="'+escHtml(group)+'::'+escHtml(item.id)+'">Save</button><button type="button" data-ecb-note-cancel>Cancel</button></div></div>':'<div class="ecb-area-note-head"><strong>'+escHtml((BLOCK_TYPES[item.type]||{}).icon||'📝')+' '+escHtml(item.title||'Note')+'</strong><button type="button" data-ecb-note-edit="'+escHtml(group)+'::'+escHtml(item.id)+'">Edit</button><button type="button" data-ecb-note-remove="'+escHtml(group)+'::'+escHtml(item.id)+'" title="Remove area note">×</button></div><div class="ecb-area-note-body">'+escHtml(item.summary||'Click Edit to add a note.')+'</div><label class="ecb-note-move-label">Move to <select data-ecb-note-move="'+escHtml(group)+'::'+escHtml(item.id)+'" aria-label="Move note to area">'+ecbGroups(node).map(g=>'<option value="'+escHtml(g)+'"'+(g===group?' selected':'')+'>'+escHtml(g)+'</option>').join('')+'</select></label>')+'</div>';}).join('')+'</div></div>';
}
function ecbEditType(i){
 const node=encounterBuilderNode(),m=node?.fields?.monsters?.[i];if(!m)return;
 const matches=ecbMatchingTypeInstances(node,m);
 const next=prompt('Stat-block type (shown below each creature name):',String(m._encounterTypeName||((m.snapshot?.name!==ecbReferenceName(m,node))?m.snapshot.name:'')));
 if(next===null)return;
 const label=next.trim().slice(0,120);
 if(matches.length>1&&confirm('Apply this type label to all '+matches.length+' creatures with the same underlying stat block?')){
  matches.forEach(x=>{if(label)x._encounterTypeName=label;else delete x._encounterTypeName;});
 }else{if(label)m._encounterTypeName=label;else delete m._encounterTypeName;}
 markDirty();renderEncounterBuilder();
}
// References live in encounter-specific snapshots; source template names remain unchanged.
function ecbReferenceName(m,node){return String(m?.nameOverride||m?.snapshot?.name||'Monster').trim();}
function ecbResolveText(text,m,node){
 if(typeof text!=='string'||!text.includes('{'))return text;
 return text.replace(/\{self\}|\{creature:([^{}]+)\}/g,(token,id)=>{
  if(token==='{self}')return ecbReferenceName(m,node);
  const other=(node?.fields?.monsters||[]).find(x=>String(x._encounterInstanceId||x._encounterImportId)===id||String(x._encounterImportId)===id);
  return other?ecbReferenceName(other,node):token;
 });
}
function ecbResolvedAction(a,m,node){
 const copy={...a};for(const key of ['desc','description','name','title','extra'])if(typeof copy[key]==='string')copy[key]=ecbResolveText(copy[key],m,node);
 return copy;
}
function ecbResolvedMonster(m,node){
 const copy={...m,snapshot:{...(m.snapshot||{})}};
 for(const field of ['actions','bonus_actions','reactions','special_abilities','special','legendary_actions','lair_actions','mythic_actions','villain_actions']){
  if(Array.isArray(copy.snapshot[field]))copy.snapshot[field]=copy.snapshot[field].map(a=>ecbResolvedAction(a,m,node));
 }
 if(typeof copy.snapshot.description==='string')copy.snapshot.description=ecbResolveText(copy.snapshot.description,m,node);
 return copy;
}
function ecbLegacyCandidates(node){
 const monsters=node?.fields?.monsters||[],out=[];
 for(const m of monsters){
  const original=String(m.snapshot?.name||'').trim(),current=ecbReferenceName(m,node);
  if(!original||original===current)continue;
  // Whole name and first-name references only; ambiguous first names are excluded.
  const first=original.split(/\s+/)[0];
  const patterns=[original];if(first.length>=3&&!monsters.some(x=>x!==m&&String(x.snapshot?.name||'').split(/\s+/)[0]===first))patterns.push(first);
  for(const target of monsters){
   const fields=['actions','bonus_actions','reactions','special_abilities','special','legendary_actions','lair_actions','mythic_actions','villain_actions'];
   for(const field of fields)for(const a of target.snapshot?.[field]||[]){
    for(const key of ['desc','description']){
     const val=a?.[key];if(typeof val!=='string'||val.includes('{creature:')||val.includes('{self}'))continue;
     for(const old of patterns){const rx=new RegExp('(?<![\\p{L}\\p{N}])'+old.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(?![\\p{L}\\p{N}])','gu');
      if(rx.test(val))out.push({target,field,a,key,old,ref:target===m?'{self}':'{creature:'+ecbInstanceId(m)+'}',before:val});
     }
    }
   }
  }
 }
 return out;
}
function ecbReviewLegacyNames(){
 const node=encounterBuilderNode();if(!node)return;
 const matches=ecbLegacyCandidates(node);if(!matches.length){alert('No unconverted legacy creature-name references found.');return;}
 const unique=[...new Set(matches.map(x=>x.old+' → '+x.ref))];
 const examples=matches.slice(0,8).map(x=>'• '+x.old+' → '+x.ref+'\n  '+x.before.slice(0,115));
 if(!confirm('Review '+matches.length+' proposed name-reference replacements across '+unique.length+' name patterns.\n\n'+examples.join('\n')+'\n\nConvert these descriptions to dynamic references? Export a backup first if you have manual edits.'))return;
 // Avoid overlapping first/full-name edits and preserve per-instance snapshots.
 const edits=new Map();for(const x of matches){let changes=edits.get(x.a);if(!changes){changes=new Map();edits.set(x.a,changes);}let list=changes.get(x.key)||[];list.push(x);changes.set(x.key,list);}
 for(const [a,changes] of edits)for(const [key,list] of changes){let val=a[key];for(const x of list.sort((u,v)=>v.old.length-u.old.length)){
  const rx=new RegExp('(?<![\\p{L}\\p{N}])'+x.old.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(?![\\p{L}\\p{N}])','gu');val=val.replace(rx,x.ref);
 }a[key]=val;}
 markDirty();renderEncounterBuilder();alert('Converted legacy references. Creature names will now resolve dynamically in Builder descriptions and rolls.');
}
function ecbActionInfo(a){return [a.desc||a.description||'',a.saveDC?'Save DC '+a.saveDC+' '+(a.saveAbility||''):'',a.toHit!=null?'Attack +'+a.toHit:'',a.damage?'Damage '+a.damage+' '+(a.damageType||''):'',a.range||a.reach||''].filter(Boolean).join(' · ');}
function ecbIsInformational(a){
 if(!a||typeof a!=='object')return true;
 if(a.informational===true||a.rollType==='none'||a.type==='informational')return true;
 const r=a._override||{};
 const explicit=[a.toHit,a.attack_bonus,a.attackBonus,a.saveDC,a.save_dc,a.damage,a.damageFormula,a.damages,a.damage_dice,r.toHit,r.damage,r.saveDC];
 if(explicit.some(v=>v!=null && v!=='' && (!Array.isArray(v)||v.length)))return false;
 // A named ability with only a description is never a damage roll.
 return true;
}
function ecbShowInfo(m,a,node){
 const description=ecbActionInfo(ecbResolvedAction(a,m,node))||'No description provided.';
 if(confirm((a.name||'Ability')+'\n\n'+description+'\n\nSend description to VTT chat?')){
  const sn=m.snapshot||{};
  b20SendFlavor(_monsterDisplayName(m,node),sn.cr||'',sn.ac||'',sn.hp||'',a.name||'Ability',description,0);
 }
}
function ecbDuplicateCreature(i){
 const node=encounterBuilderNode(),arr=node?.fields?.monsters||[],m=arr[i];if(!m)return;
 const copy=JSON.parse(JSON.stringify(m));
 const id=(typeof crypto!=='undefined'&&crypto.randomUUID)?crypto.randomUUID():Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
 copy._encounterImportId='duplicate-'+id;copy._encounterInstanceId='duplicate-'+id;delete copy._encounterMountPartnerId;delete copy._encounterMounted;
 // Keep same encounter import key, but independent ID prevents collisions.
 copy.nameOverride=String(prompt('VTT-facing name for duplicate:',(m.nameOverride||m.snapshot?.name||'Monster')+' 2')||'').trim().slice(0,160);
 if(!copy.nameOverride)return;
 const groups=ecbGroups(node),target=prompt('Area / wave for duplicate ('+groups.join(', ')+'):',ecbGroup(m));
 if(target===null)return;
 copy._encounterGroup=(target.trim()||ecbGroup(m)).slice(0,80);
 node.fields.encounterGroups=[...new Set([...(node.fields.encounterGroups||[]),copy._encounterGroup])];
 arr.splice(i+1,0,copy);markDirty();renderEncounterBuilder();
}
function ecbInstanceId(m){
 if(!m._encounterInstanceId)m._encounterInstanceId=m._encounterImportId||('instance-'+Math.random().toString(36).slice(2)+'-'+Date.now().toString(36));
 return String(m._encounterInstanceId);
}
function ecbRenameCreature(i){
 const node=encounterBuilderNode(),m=node?.fields?.monsters?.[i];if(!m)return;
 const next=prompt('VTT-facing creature name:',_monsterDisplayName(m,node)||m.snapshot?.name||'Monster');
 if(next===null)return;
 const name=next.trim().slice(0,160);if(!name){alert('A creature name cannot be blank.');return;}
 m.nameOverride=name;markDirty();renderEncounterBuilder();
}
function ecbLinkedPartner(node,m){
 const id=m._encounterMountPartnerId;if(!id)return null;
 return (node.fields.monsters||[]).find(x=>x!==m&&ecbInstanceId(x)===id)||null;
}
function ecbLinkCreature(i){
 const node=encounterBuilderNode(),arr=node?.fields?.monsters||[],m=arr[i];if(!m)return;
 const candidates=arr.map((x,k)=>({x,k})).filter(({x})=>x!==m&&!x._encounterMountPartnerId);
 if(m._encounterMountPartnerId){
  const partner=ecbLinkedPartner(node,m);
  if(!confirm('Unlink '+_monsterDisplayName(m,node)+(partner?' from '+_monsterDisplayName(partner,node):'')+'?'))return;
  if(partner){delete partner._encounterMountPartnerId;delete partner._encounterMounted;}
  delete m._encounterMountPartnerId;delete m._encounterMounted;markDirty();renderEncounterBuilder();return;
 }
 if(!candidates.length){alert('No unlinked creatures are available.');return;}
 const choices=candidates.map(({x,k})=>(k+1)+': '+_monsterDisplayName(x,node)).join('\n');
 const value=prompt('Link '+_monsterDisplayName(m,node)+' to which creature? Enter its row number:\n'+choices);
 if(value===null)return;
 const target=candidates.find(({k})=>String(k+1)===value.trim());if(!target){alert('Choose a number from the list.');return;}
 const partner=target.x;ecbInstanceId(m);ecbInstanceId(partner);
 m._encounterMountPartnerId=ecbInstanceId(partner);partner._encounterMountPartnerId=ecbInstanceId(m);
 m._encounterMounted=false;partner._encounterMounted=false;
 partner._encounterGroup=ecbGroup(m);
 // Keep the pair adjacent without changing either creature's identity.
 const at=arr.indexOf(partner);arr.splice(at,1);arr.splice(arr.indexOf(m)+1,0,partner);
 markDirty();renderEncounterBuilder();
}
function ecbToggleMounted(i){
 const node=encounterBuilderNode(),m=node?.fields?.monsters?.[i],partner=m&&ecbLinkedPartner(node,m);if(!partner)return;
 const mounted=!m._encounterMounted;m._encounterMounted=mounted;partner._encounterMounted=mounted;
 markDirty();renderEncounterBuilder();
}
function ecbKeepPairsAdjacent(node){
 const arr=node.fields.monsters||[];const done=new Set(),ordered=[];
 for(const m of arr){const id=ecbInstanceId(m);if(done.has(id))continue;ordered.push(m);done.add(id);
  const partner=ecbLinkedPartner(node,m);if(partner&&!done.has(ecbInstanceId(partner))){partner._encounterGroup=ecbGroup(m);ordered.push(partner);done.add(ecbInstanceId(partner));}
 }
 node.fields.monsters=ordered;
}
function renderEncounterBuilder(){
 const node=encounterBuilderNode();if(!node)return;
 document.getElementById('ecb-title').textContent=node.title||'Encounter';
 ecbKeepPairsAdjacent(node);
 const monsters=Array.isArray(node.fields?.monsters)?node.fields.monsters:[];
 const crOptions=Object.keys(CANVAS_CR_TABLE),groups=ecbGroups(node);
 const actionSets=[['actions','Action'],['bonus_actions','Bonus action'],['reactions','Reaction'],['legendary_actions','Legendary'],['lair_actions','Lair'],['special_abilities','Traits / special']];
 const buttonsFor=(sn,i)=>'<div class="ecb-action-groups">'+actionSets.map(([field,label])=>{
  const arr=Array.isArray(sn[field])?sn[field]:[];if(!arr.length)return '';
  return `<div class="ecb-action-category"><span class="ecb-action-label">${label}</span><div class="ecb-action-list">${arr.map((a,k)=>`<button type="button" data-ecb-${ecbIsInformational(a)?'info':'roll'}="${i}:${field}:${k}" title="${escHtml(ecbActionInfo(a)||'No details provided')}" aria-label="${escHtml(label+' '+(a.name||'Ability'))}">${ecbIsInformational(a)?'💬 ':''}${escHtml(a.name||a.title||'Ability')}</button>`).join('')}</div></div>`;
 }).join('')+'</div>';
 const rowsFor=group=>monsters.map((m,i)=>({m,i})).filter(({m})=>ecbGroup(m)===group).map(({m,i})=>{
  const sn=normalizeWorkshopMonsterSnapshot(ecbResolvedMonster(m,node).snapshot),name=_monsterDisplayName(m,node)||_encFocusMonsterName(node,m,i);
  const partner=ecbLinkedPartner(node,m),linked=!!partner,mounted=!!m._encounterMounted;
  const relation=linked?`<div class="ecb-relationship">${mounted?'🦅 Mounted':'🔗 Linked'} with ${escHtml(_monsterDisplayName(partner,node))} <button type="button" data-ecb-mounted="${i}">${mounted?'Dismount':'Mount'}</button></div>`:'';
  return `<tr class="${linked?'ecb-linked-row':''}"><td><strong>${escHtml(name)}</strong><div class="ecb-creature-type" title="Underlying stat-block type">${escHtml(ecbTypeLabel(node,m))}${ecbMatchingTypeInstances(node,m).length>1?` <small>(${ecbMatchingTypeInstances(node,m).length} instances)</small>`:""} <button type="button" data-ecb-edit-type="${i}" title="Edit stat-block type label">✎</button></div>${relation}<br><button type="button" data-ecb-rename="${i}" title="Change this instance's VTT-facing name">✎ Rename</button> <button type="button" data-ecb-link="${i}">${linked?'⛓ Unlink':'🔗 Link / mount'}</button> <button type="button" data-ecb-initiative="${i}" title="Roll initiative through Beyond20">Initiative</button> <button type="button" data-ecb-stats="${i}">📖 Rollable stats</button> <button type="button" data-ecb-duplicate="${i}" title="Create independent creature copy in another area or wave">⧉ Duplicate</button></td><td><select aria-label="Challenge rating for ${escHtml(name)}" data-ecb-cr="${i}">${crOptions.map(cr=>`<option value="${escHtml(cr)}" ${String(sn.cr)===cr?'selected':''}>${escHtml(cr)}</option>`).join('')}</select></td><td>AC ${escHtml(String(sn.ac??'—'))}</td><td>HP ${escHtml(String(sn.hp??'—'))}</td><td><select aria-label="Area or wave for ${escHtml(name)}" data-ecb-group="${i}">${groups.map(g=>`<option value="${escHtml(g)}" ${ecbGroup(m)===g?'selected':''}>${escHtml(g)}</option>`).join('')}</select><div class="ecb-order"><button data-ecb-move="${i}:-1" title="Move earlier in group">↑</button><button data-ecb-move="${i}:1" title="Move later in group">↓</button></div></td><td>${buttonsFor(sn,i)||'<span>No actions</span>'}</td></tr>`;
 }).join('');
 const host=document.getElementById('ecb-table-wrap');
 host.innerHTML=`<div class="ecb-group-tools"><button type="button" id="ecb-add-group">+ Add area / wave</button> <button type="button" id="ecb-review-names" title="Preview and convert legacy hard-coded creature names into dynamic references">Review name references</button><span>Move monsters between groups using the dropdown. Use header arrows to reorder groups, or row arrows to reorder creatures.</span></div><table class="ecb-table"><thead><tr><th>Area notes</th><th>Monster / VTT name</th><th>CR</th><th>AC</th><th>HP (reference)</th><th>Area / wave</th><th>Actions</th></tr></thead><tbody>${groups.map((g,gi)=>`<tr class="ecb-group-header"><td colspan="7"><div class="ecb-group-heading"><button type="button" data-ecb-collapse="${escHtml(g)}" aria-expanded="${!ecbCollapsedGroups.has(g)}">${ecbCollapsedGroups.has(g)?'▸':'▾'} ${escHtml(g)} (${monsters.filter(m=>ecbGroup(m)===g).length})</button><span class="ecb-group-reorder"><button type="button" data-ecb-group-move="${gi}:-1" title="Move entire group up" aria-label="Move ${escHtml(g)} up" ${gi===0?'disabled':''}>↑</button><button type="button" data-ecb-group-move="${gi}:1" title="Move entire group down" aria-label="Move ${escHtml(g)} down" ${gi===groups.length-1?'disabled':''}>↓</button></span></div></td></tr>${ecbCollapsedGroups.has(g)?'':('<tr class="ecb-area-content'+(ecbExpandedNoteAreas.has(g)?' ecb-notes-expanded':'')+'"><td class="ecb-area-note-cell"'+(ecbExpandedNoteAreas.has(g)?' colspan="7"':'')+'><div class="ecb-area-note-panel">'+ecbAreaNotesMarkup(node,g)+'<button type="button" class="ecb-note-width-handle" data-ecb-note-width="'+escHtml(g)+'" aria-label="'+(ecbExpandedNoteAreas.has(g)?'Collapse':'Expand')+' notes for '+escHtml(g)+'" aria-expanded="'+ecbExpandedNoteAreas.has(g)+'" title="'+(ecbExpandedNoteAreas.has(g)?'Collapse notes':'Expand notes across monster area')+'"><span>'+ (ecbExpandedNoteAreas.has(g)?'❮':'❯')+'</span></button></div></td>'+(ecbExpandedNoteAreas.has(g)?'':'<td colspan="6"><table class="ecb-area-monsters"><tbody>'+rowsFor(g)+'</tbody></table></td>')+'</tr>')}`).join('')}${!monsters.length?'<tr><td colspan="7">No monsters. Import a ChatGPT encounter JSON package to begin.</td></tr>':''}</tbody></table>`;
 host.querySelector('#ecb-review-names').onclick=ecbReviewLegacyNames;
 host.querySelectorAll('[data-ecb-note-width]').forEach(b=>b.onclick=()=>ecbToggleNoteWidth(b.dataset.ecbNoteWidth));
 host.querySelectorAll('[data-ecb-note-add]').forEach(b=>b.onclick=()=>{const p=b.dataset.ecbNoteAdd.split('::');ecbAddAreaNote(node,p[0],p[1]);});
 host.querySelectorAll('[data-ecb-note-edit]').forEach(b=>b.onclick=()=>{const p=b.dataset.ecbNoteEdit.split('::');ecbEditAreaNote(node,p[0],p[1]);});
 host.querySelectorAll('[data-ecb-note-move]').forEach(sel=>sel.onchange=()=>{const [from,id]=sel.dataset.ecbNoteMove.split('::');ecbMoveAreaNote(node,from,id,sel.value);});
 host.querySelectorAll('[data-ecb-note-save]').forEach(b=>b.onclick=()=>{const p=b.dataset.ecbNoteSave.split('::');ecbSaveAreaNote(node,p[0],p[1],b.closest('.ecb-area-note-tile'));});
 host.querySelectorAll('[data-ecb-note-cancel]').forEach(b=>b.onclick=()=>{ecbAreaNoteEditing=null;renderEncounterBuilder();});
 host.querySelectorAll('[data-ecb-note-remove]').forEach(b=>b.onclick=()=>{const p=b.dataset.ecbNoteRemove.split('::');if(!confirm('Remove this area note?'))return;node.fields.encounterAreaNotes[p[0]]=ecbAreaNotes(node,p[0]).filter(x=>x.id!==p[1]);markDirty();renderEncounterBuilder();});
 host.querySelector('#ecb-add-group').onclick=()=>{const name=prompt('Area or wave name (e.g. North Gate, Wave 2):');if(!name||!name.trim())return;const g=name.trim().slice(0,80);node.fields.encounterGroups=[...new Set([...(node.fields.encounterGroups||[]),g])];markDirty();renderEncounterBuilder();};
 host.querySelectorAll('[data-ecb-group-move]').forEach(b=>b.onclick=()=>{const [i,d]=b.dataset.ecbGroupMove.split(':').map(Number);ecbMoveGroup(node,groups[i],d);});
 host.querySelectorAll('[data-ecb-edit-type]').forEach(b=>b.onclick=()=>ecbEditType(+b.dataset.ecbEditType));
 host.querySelectorAll('[data-ecb-collapse]').forEach(b=>b.onclick=()=>{const g=b.dataset.ecbCollapse;ecbCollapsedGroups.has(g)?ecbCollapsedGroups.delete(g):ecbCollapsedGroups.add(g);renderEncounterBuilder();});
 host.querySelectorAll('[data-ecb-group]').forEach(sel=>sel.onchange=()=>{const m=monsters[+sel.dataset.ecbGroup];m._encounterGroup=sel.value;const partner=ecbLinkedPartner(node,m);if(partner)partner._encounterGroup=sel.value;markDirty();renderEncounterBuilder();});
 host.querySelectorAll('[data-ecb-move]').forEach(b=>b.onclick=()=>{
  const [i,delta]=b.dataset.ecbMove.split(':').map(Number);
  const arr=node.fields.monsters||[],selected=arr[i];if(!selected)return;
  const group=ecbGroup(selected),blocks=[],seen=new Set();
  for(const creature of arr){
   if(ecbGroup(creature)!==group||seen.has(creature))continue;
   const block=[creature];seen.add(creature);
   const partner=ecbLinkedPartner(node,creature);
   if(partner&&ecbGroup(partner)===group&&!seen.has(partner)){block.push(partner);seen.add(partner);}
   blocks.push(block);
  }
  const pos=blocks.findIndex(block=>block.includes(selected)),target=pos+delta;
  if(pos<0||target<0||target>=blocks.length)return;
  [blocks[pos],blocks[target]]=[blocks[target],blocks[pos]];
  const replacement=blocks.flat(),groupSlots=arr.map((m,k)=>ecbGroup(m)===group?k:-1).filter(k=>k>=0);
  groupSlots.forEach((slot,k)=>{arr[slot]=replacement[k];});
  markDirty();renderEncounterBuilder();
 });
 host.querySelectorAll('[data-ecb-rename]').forEach(b=>b.onclick=()=>ecbRenameCreature(+b.dataset.ecbRename));
 host.querySelectorAll('[data-ecb-link]').forEach(b=>b.onclick=()=>ecbLinkCreature(+b.dataset.ecbLink));
 host.querySelectorAll('[data-ecb-mounted]').forEach(b=>b.onclick=()=>ecbToggleMounted(+b.dataset.ecbMounted));
 host.querySelectorAll('[data-ecb-initiative]').forEach(b=>b.onclick=e=>{
  const monster=monsters[Number(b.dataset.ecbInitiative)];
  if(monster)dispatchMonsterInitiative(ecbResolvedMonster(monster,node),_advFromEvent(e),node);
 });
 host.querySelectorAll('[data-ecb-stats]').forEach(b=>b.onclick=()=>openEncounterBuilderDetail(+b.dataset.ecbStats));
 host.querySelectorAll('[data-ecb-duplicate]').forEach(b=>b.onclick=()=>ecbDuplicateCreature(+b.dataset.ecbDuplicate));
 host.querySelectorAll('[data-ecb-info]').forEach(b=>b.onclick=()=>{const [idx,field,key]=b.dataset.ecbInfo.split(':'),m=monsters[+idx],a=normalizeWorkshopMonsterSnapshot(m.snapshot||{})[field]?.[+key];if(a)ecbShowInfo(m,a,node);});
 host.querySelectorAll('[data-ecb-roll]').forEach(b=>b.onclick=e=>{const [idx,field,key]=b.dataset.ecbRoll.split(':'),m=monsters[+idx],a=normalizeWorkshopMonsterSnapshot(m.snapshot||{})[field]?.[+key];if(a)dispatchMonsterRoll(ecbResolvedMonster(m,node),ecbResolvedAction(a,m,node),_advFromEvent(e),node);});
 host.querySelectorAll('[data-ecb-cr]').forEach(sel=>sel.onchange=()=>{const m=monsters[+sel.dataset.ecbCr],next=sel.value,base=String(m._scaledFromCr||m.snapshot?.cr||'');if(!CANVAS_CR_TABLE[next]||!CANVAS_CR_TABLE[base]){alert('Cannot scale: invalid starting or target CR.');renderEncounterBuilder();return;}if(!m._originalSnapshot)m._originalSnapshot=JSON.parse(JSON.stringify(m.snapshot));if(next===String(m._originalSnapshot.cr)){m.snapshot=JSON.parse(JSON.stringify(m._originalSnapshot));delete m._originalSnapshot;delete m._scaledFromCr;}else{m._scaledFromCr=String(m._originalSnapshot.cr);m.snapshot=scaleMonsterSnapshot(m._originalSnapshot,next,m._scaledFromCr);}markDirty();renderEncounterBuilder();});
}
function openEncounterBuilderDetail(i){const node=encounterBuilderNode(),m=node?.fields?.monsters?.[i];if(!m)return;const el=document.getElementById('ecb-detail');el.hidden=false;const body=document.getElementById('ecb-detail-content');body.innerHTML=renderEncounterFocusStatblock(node,ecbResolvedMonster(m,node),i);body.querySelectorAll('[data-hpbar],.encf-prevnext,.encf-state-actions').forEach(x=>x.remove());wireMonsterRollClicks(body,node);}
function closeEncounterBuilderDetail(){document.getElementById('ecb-detail').hidden=true;document.getElementById('ecb-detail-content').innerHTML='';}
function validateEncounterBuilderPackage(pkg){
 if(!pkg||pkg.format!=='session-canvas-encounter'||pkg.schemaVersion!==1||!Array.isArray(pkg.monsters)||pkg.monsters.length>150)throw Error('Expected session-canvas-encounter JSON schemaVersion 1 with up to 150 monsters.');
 const ids=new Set();return pkg.monsters.map((entry,i)=>{
  if(!entry||typeof entry!=='object'||!entry.snapshot||typeof entry.snapshot!=='object'||Array.isArray(entry.snapshot))throw Error('Monster '+(i+1)+' needs a snapshot.');
  const id=String(entry.id||'').trim();if(!id||ids.has(id))throw Error('Each monster needs a unique, stable id.');ids.add(id);
  const sn=normalizeWorkshopMonsterSnapshot(JSON.parse(JSON.stringify(entry.snapshot)));
  if(!sn.name||!CANVAS_CR_TABLE[String(sn.cr)])throw Error('Monster '+id+' needs a name and supported CR.');
  return {id,nameOverride:String(entry.name||sn.name).slice(0,160),snapshot:sn,group:String(entry.group||'Unassigned').slice(0,80),mountPartnerId:String(entry.mountPartnerId||''),mounted:entry.mounted===true,typeName:String(entry.typeName||'').slice(0,120)};
 });
}
async function importEncounterBuilderFile(input){const file=input.files?.[0];input.value='';if(!file)return;try{
 if(file.size>1500000)throw Error('Encounter JSON must be smaller than 1.5 MB.');
 const pkg=JSON.parse(await file.text()),incoming=validateEncounterBuilderPackage(pkg),node=encounterBuilderNode();if(!node)return;
 const old=Array.isArray(node.fields.monsters)?node.fields.monsters:[],previous=new Map(old.filter(m=>m._encounterImportId).map(m=>[m._encounterImportId,m]));
 const updated=incoming.map(m=>{const prior=previous.get(m.id);return {...(prior||{}),...m,_encounterTypeName:m.typeName||(prior?prior._encounterTypeName:undefined),_encounterGroup:m.group==='Unassigned'?(prior?ecbGroup(prior):'Unassigned'):m.group,_encounterImportId:m.id,_encounterInstanceId:(prior?ecbInstanceId(prior):m.id),_encounterMountPartnerId:m.mountPartnerId||undefined,_encounterMounted:m.mounted||false,_encounterImportKey:String(pkg.encounterId||''),_originalSnapshot:undefined,_scaledFromCr:undefined};});
 const sameKey=old.filter(m=>m._encounterImportKey===String(pkg.encounterId||'')),keep=old.filter(m=>m._encounterImportKey!==String(pkg.encounterId||''));
 if(!confirm(`Import ${updated.length} creatures into ${node.title}? ${sameKey.length} previously imported creatures with the same encounter ID will be replaced; ${keep.length} other creatures will remain.`))return;
 node.fields.monsters=[...keep,...updated];if(pkg.areaNotes&&typeof pkg.areaNotes==='object'&&!Array.isArray(pkg.areaNotes)){node.fields.encounterAreaNotes=JSON.parse(JSON.stringify(pkg.areaNotes));}const importedById=new Map(updated.map(m=>[m._encounterImportId,m]));for(const m of updated){if(m._encounterMountPartnerId){const partner=importedById.get(m._encounterMountPartnerId);m._encounterMountPartnerId=partner?ecbInstanceId(partner):undefined;}}ecbKeepPairsAdjacent(node);node.fields.encounterGroups=[...new Set([...(node.fields.encounterGroups||[]),...(Array.isArray(pkg.groups)?pkg.groups.map(String):[]),...updated.map(ecbGroup)])];if(pkg.title)node.title=String(pkg.title).slice(0,160);markDirty();renderEncounterBuilder();
 }catch(err){alert('Encounter import failed: '+err.message);}}
function exportEncounterBuilderJson(){const node=encounterBuilderNode();if(!node)return;const pkg={format:'session-canvas-encounter',schemaVersion:1,encounterId:String(node.id),title:node.title,groups:ecbGroups(node),areaNotes:node.fields.encounterAreaNotes||{},monsters:(node.fields.monsters||[]).map((m,i)=>({id:String(m._encounterImportId||'creature-'+(i+1)),name:m.nameOverride||m.snapshot?.name||'Monster',typeName:m._encounterTypeName||undefined,group:ecbGroup(m),mountPartnerId:(ecbLinkedPartner(node,m)?ecbLinkedPartner(node,m)._encounterImportId:undefined),mounted:!!m._encounterMounted,snapshot:m.snapshot}))};const blob=new Blob([JSON.stringify(pkg,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='session-canvas-encounter.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
window.openEncounterBuilder=openEncounterBuilder;window.openEncounterBuilderFromFocus=openEncounterBuilderFromFocus;window.closeEncounterBuilder=closeEncounterBuilder;window.importEncounterBuilderFile=importEncounterBuilderFile;window.exportEncounterBuilderJson=exportEncounterBuilderJson;window.closeEncounterBuilderDetail=closeEncounterBuilderDetail;
