/* Thematic overlays for tile locks. Loaded by combat49.html after this module. */
(function (root) {
  'use strict';

  const SVG = {
    default: '<path d="M8 10V7a4 4 0 0 1 8 0v3"/><rect x="5" y="10" width="14" height="11" rx="2"/><circle cx="12" cy="15" r="1"/><path d="M12 16v2"/>',
    stone: '<path d="M7 10V7a5 5 0 0 1 10 0v3"/><path d="M4 10h16v10l-3 2H7l-3-2z"/><path d="m8 13 2 2-2 2m5-4 2 2-2 2"/>',
    chains: '<path d="M8 10V7a4 4 0 0 1 8 0v3"/><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M2 6c-1 1-1 3 0 4l2 2c1 1 1 3 0 4s-3 1-4 0l-2-2c-1-1-1-3 0-4z"/>',
    stasis: '<path d="M12 2v20M2 12h20M4.9 4.9l14.2 14.2M19.1 4.9 4.9 19.1M8 3l4 3 4-3M8 21l4-3 4 3M3 8l3 4-3 4m18-8-3 4 3 4"/><circle cx="12" cy="12" r="4"/>'
  };
  const STYLE = document.createElement('style');
  STYLE.textContent = `
    .rq-lock-overlay{position:absolute;inset:0;z-index:11;display:flex;align-items:flex-start;justify-content:flex-start;padding:2px;pointer-events:none;overflow:hidden}
    .rq-lock-overlay svg{width:clamp(13px,35%,22px);height:clamp(13px,35%,22px);overflow:visible;filter:drop-shadow(0 2px 2px #000b)}
    .rq-lock-overlay path,.rq-lock-overlay rect,.rq-lock-overlay circle{vector-effect:non-scaling-stroke}
    .rq-lock-overlay.default svg{fill:#26313d;stroke:#fff;stroke-width:1.5}
    .rq-lock-overlay.stone{background:linear-gradient(135deg,#7f8a9422,#252d3533);box-shadow:inset 0 0 0 3px #bbc4cc77}
    .rq-lock-overlay.stone svg{fill:#59636b;stroke:#e3e7e9;stroke-width:1.7}
    .rq-lock-overlay.chains:before,.rq-lock-overlay.chains:after{content:"";position:absolute;left:-18%;width:136%;height:4px;background:repeating-linear-gradient(90deg,#ffdf80 0 4px,#9a6015 4px 7px);border:1px solid #151b21;box-shadow:0 1px 2px #000}
    .rq-lock-overlay.chains:before{top:11%;transform:rotate(-18deg)}.rq-lock-overlay.chains:after{bottom:11%;transform:rotate(18deg)}
    .rq-lock-overlay.chains svg{fill:#26313d;stroke:#f2f4f3;stroke-width:1.5}
    .rq-lock-overlay.stasis{background:radial-gradient(ellipse,#8deaff44,#3187d855 67%,#b8f5ff33);box-shadow:inset 0 0 0 2px #a8efff99}
    .rq-lock-overlay.stasis svg{fill:#164f77;stroke:#bff8ff;stroke-width:1.6;animation:rq-stasis-pulse 1.8s ease-in-out infinite}
    @keyframes rq-lock-in{from{opacity:0;transform:scale(1.25)}}
    .rq-lock-overlay.rq-binding{animation:rq-lock-in .25s ease-out}
    .rq-lock-overlay.rq-releasing{animation:rq-lock-release .32s ease-out both}
    @keyframes rq-lock-release{to{opacity:0;transform:scale(1.35) rotate(-8deg)}}
    @keyframes rq-stasis-pulse{50%{filter:drop-shadow(0 0 6px #9ff5ff)}}
    @media(prefers-reduced-motion:reduce){.rq-lock-overlay,.rq-lock-overlay svg{animation:none!important}}
  `;
  document.head.appendChild(STYLE);

  const descriptions = {
    stone: 'Stone seal: the tile is encased in immovable rock.',
    chains: 'Sacred chains bind the tile in place.',
    stasis: 'Stasis lock: the tile is frozen in time; its timed effects are paused.'
  };
  const previousLocked = new WeakMap();
  const sourceNames = { power: 'a power', enemy: 'an enemy effect', status: 'a status effect', scenario: 'the encounter' };

  function describe(t) {
    const style = t && t.lockStyle || 'default';
    const source = t && t.lockSource;
    let text = descriptions[style] || 'Padlock: this tile is fixed in place.';
    if (source) text += ' Applied by ' + (sourceNames[source] || String(source)) + '.';
    if (t && t.locked) text += ' Effects are paused. The first match or destruction breaks the lock and leaves the tile intact.';
    return text;
  }

  function paint(t) {
    if (!t || !t.el || !t.el.firstElementChild) return;
    const host = t.el.firstElementChild;
    const wasLocked = previousLocked.get(t) === true;
    const old = host.querySelector('.rq-lock-overlay');
    if (old) old.remove();
    const isLocked = !!t.locked && !t.grovePetrified;
    previousLocked.set(t, isLocked);
    if (!isLocked) {
      if (wasLocked && !root.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        const released = document.createElement('span');
        released.className = 'rq-lock-overlay default rq-releasing';
        released.setAttribute('aria-hidden', 'true');
        released.innerHTML = '<svg viewBox="0 0 24 24" focusable="false">' + SVG.default + '</svg>';
        host.appendChild(released);
        released.addEventListener('animationend', () => released.remove(), { once: true });
      }
      return;
    }
    const style = ['stone', 'chains', 'stasis'].includes(t.lockStyle) ? t.lockStyle : 'default';
    if (style === 'default') return;
    const overlay = document.createElement('span');
    overlay.className = 'rq-lock-overlay ' + style + (wasLocked?'':' rq-binding');
    overlay.setAttribute('aria-hidden', 'true');
    overlay.title = describe(t);
    overlay.innerHTML = '<svg viewBox="0 0 24 24" focusable="false">' + SVG[style] + '</svg>';
    // Hide the game's small legacy marker under larger thematic overlays.
    if (style !== 'default') {
      const markers = host.querySelector('.tile-state-markers');
      if (markers) markers.style.visibility = 'hidden';
    }
    host.appendChild(overlay);
  }

  root.RQLockVisuals = { paint, describe };
})(window);
