/* RQV2 release manifest. Increment version for each application release. */
(function (root) {
  'use strict';

  const version = 'I1.16.472';

  function url(path) {
    const target = new URL(path, document.baseURI);
    if (target.origin !== location.origin) throw new Error('Release URLs must be same-origin');
    target.searchParams.set('build', version);
    return target.href;
  }

  // Run during parsing so dependent inline scripts retain their existing load order.
  let rosterScheduled = false;
  function loadScripts(...paths) {
    if (paths.includes('character-catalog.js') && !rosterScheduled) paths.unshift('content/three-star-roster.js');
    paths = paths.filter(path => {
      if (path !== 'content/three-star-roster.js') return true;
      if (rosterScheduled) return false;
      rosterScheduled = true;
      return true;
    });
    for (const path of paths) {
      if (!/^(?:content\/)?[a-z0-9-]+\.js$/.test(path)) throw new Error('Invalid release script path');
      document.write('<script src="' + path + '?build=' + version + '"><\/script>');
    }
  }

  root.RQRelease = Object.freeze({ version, url, loadScripts });

  document.addEventListener('DOMContentLoaded', () => {
    for (const marker of document.querySelectorAll('[data-rq-build]')) {
      marker.textContent = (marker.dataset.rqBuild || '') + version;
    }
    for (const link of document.querySelectorAll('a[data-rq-link]')) {
      link.href = url(link.getAttribute('href'));
    }
  });
})(window);
