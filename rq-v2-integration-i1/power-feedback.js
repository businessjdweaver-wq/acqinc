/* Decorative overlays only. Combat never waits on a visual effect. */
(function (root) {
  'use strict';

  const colors = {
    dagger: '#bb79ff', ember: '#ff9a38', enemyEmber: '#ff4056',
    spore: '#96ec62', enemySpore: '#e666c8'
  };
  const dagger = '<path d="M4 9 L12 9 M12 3 L12 15" stroke="#d6aaff" stroke-width="3"/><path d="M14 4 L33 9 L14 14 Z" fill="#e9caff" stroke="#a35eff"/>';
  const ember = '<path d="M0 8 L13 5 L8 1 Q31 0 32 9 Q30 17 7 17 L14 12 Z" fill="currentColor"/><path d="M12 8 Q27 4 29 9 Q26 14 12 8" fill="#fff3ad"/>';
  const spore = '<g fill="currentColor" stroke="#f5ffdc"><circle cx="6" cy="8" r="2"/><circle cx="14" cy="4" r="3"/><circle cx="15" cy="14" r="2.5"/><circle cx="25" cy="9" r="6"/></g>';

  function center(target) {
    if (!target || target.isConnected === false) return null;
    if (target.getBoundingClientRect) {
      const {left, top, width, height} = target.getBoundingClientRect();
      if (!width || !height) return null;
      return {x: left + width / 2, y: top + height / 2};
    }
    return Number.isFinite(target.x) && Number.isFinite(target.y) ? target : null;
  }

  function overlay(point, color) {
    if (!point || !root.document?.body) return null;
    const el = root.document.createElement('div');
    el.setAttribute('aria-hidden', 'true');
    el.style.cssText = 'position:fixed;pointer-events:none;z-index:10000;box-sizing:border-box;filter:drop-shadow(0 0 6px currentColor)';
    el.style.color = color;
    el.style.left = point.x + 'px';
    el.style.top = point.y + 'px';
    return el;
  }

  function reduced(el) {
    return !el.animate || root.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  }

  function play(el, frames, duration, delay = 0, onFinish) {
    root.document.body.appendChild(el);
    const motion = el.animate(frames, {duration, delay, easing: 'ease-out', fill: 'both'});
    motion.oncancel = () => el.remove();
    motion.onfinish = () => {
      el.remove();
      onFinish?.();
    };
  }

  function pulse(to, color, speed = 1) {
    const el = overlay(center(to), color);
    if (!el) return;
    const middle = 'translate(-50%,-50%)';
    Object.assign(el.style, {
      width: '32px', height: '32px', border: '2px solid currentColor',
      borderRadius: '50%', transform: middle
    });
    if (reduced(el)) {
      root.document.body.appendChild(el);
      root.setTimeout(() => el.remove(), 200 * speed);
      return;
    }
    play(el, [
      {transform: middle + ' scale(.5)', opacity: 1},
      {transform: middle + ' scale(1.3)', opacity: 0}
    ], 180 * speed);
  }

  function flight(from, to, kind, order = 0, speed = 1, valid) {
    if (valid && !valid()) return;
    const a = center(from), b = center(to), color = colors[kind];
    if (!b || !color) return;
    const el = overlay(a, color);
    if (!el || reduced(el)) return pulse(b, color, speed);
    const dx = b.x - a.x, dy = b.y - a.y;
    const facing = ' translate(-50%,-50%) rotate(' + Math.atan2(dy, dx) + 'rad)';
    const end = 'translate(' + dx + 'px,' + dy + 'px)' + facing;
    Object.assign(el.style, {width: '34px', height: '18px'});
    // Spore matches collapse the board after 300 ms. Land both spores before then.
    const isSpore = kind === 'spore' || kind === 'enemySpore';
    const icon = kind === 'dagger' ? dagger : isSpore ? spore : ember;
    el.innerHTML = '<svg viewBox="0 0 34 18" width="34" height="18">' + icon + '</svg>';
    play(el, [
      {transform: 'translate(0,0)' + facing, opacity: 0},
      {opacity: 1, offset: .15},
      {transform: end, opacity: 1, offset: .9},
      {transform: end + ' scale(.4)', opacity: 0}
    ], (isSpore ? 210 : 420) * speed, order * (isSpore ? 45 : 65) * speed, () => {
      if (!valid || valid()) pulse(to, color, speed);
    });
  }

  function link(from, to, color, speed = 1) {
    const a = center(from), b = center(to);
    if (!b) return;
    const el = overlay(a, color);
    if (!el || reduced(el)) return pulse(b, color, speed);
    const dx = b.x - a.x, dy = b.y - a.y;
    const angle = 'rotate(' + Math.atan2(dy, dx) + 'rad)';
    Object.assign(el.style, {
      width: Math.hypot(dx, dy) + 'px', borderTop: '3px dashed currentColor',
      transformOrigin: 'left center'
    });
    play(el, [
      {transform: angle + ' scaleX(0)', opacity: .9},
      {transform: angle, opacity: 1, offset: .55},
      {transform: angle, opacity: 0}
    ], 320 * speed);
  }

  root.RQPowerFeedback = {flight, pulse, link};
})(window);
