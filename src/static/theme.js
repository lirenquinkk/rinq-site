// Runs in the head, before the page is drawn, so a returning visitor never sees the other theme
// flash first. It sets the theme they chose last time, or the device's, and marks that scripts run.
// If site.js never arrives, it lifts the wait on the sections that rise into view, so nothing stays
// hidden.
(function () {
  var root = document.documentElement;
  var saved = null;
  try {
    saved = localStorage.getItem('theme');
  } catch (e) {
    // Storage can be off in a private window; the device's setting is used instead.
  }
  var dark = saved === 'dark' || (saved !== 'light' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  root.setAttribute('data-theme', dark ? 'dark' : 'light');
  root.classList.add('js');
  setTimeout(function () {
    if (!root.classList.contains('motion-ready')) root.classList.add('no-reveal');
  }, 2500);
})();
