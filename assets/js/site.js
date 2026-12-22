/**
 * Carries campaign tags to the app.
 *
 * Most buttons go straight to sign-up on app.deliverabilitymonitor.com, which
 * reads utm_ values from its own address. Without this an ad click that lands
 * here would arrive there with no source. The first tags seen in a visit are
 * kept, so they survive a look around the site first.
 */
(function () {
  'use strict';
  var KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'];
  var here = new URLSearchParams(window.location.search);
  var tags = {};
  KEYS.forEach(function (key) {
    if (here.get(key)) tags[key] = here.get(key).slice(0, 120);
  });
  try {
    if (Object.keys(tags).length) sessionStorage.setItem('utm', JSON.stringify(tags));
    else tags = JSON.parse(sessionStorage.getItem('utm')) || {};
  } catch (e) { /* storage blocked: this page's own tags still work */ }

  if (!Object.keys(tags).length) return;
  document.querySelectorAll('a[href^="https://app.deliverabilitymonitor.com/"][href$="#signup"]').forEach(function (link) {
    var url = new URL(link.href);
    KEYS.forEach(function (key) { if (tags[key]) url.searchParams.set(key, tags[key]); });
    link.href = url.href;
  });
})();
