// The theme switch, pictures that follow it, sections that rise into view, the header's edge once
// the page has moved, and the panel light that follows the pointer. Nothing here listens to scroll
// events: two IntersectionObservers do the watching. Reduced motion turns every animation off.
{
  const root = document.documentElement;
  const system = window.matchMedia('(prefers-color-scheme: dark)');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  root.classList.add('motion-ready');

  const saved = () => {
    try {
      return localStorage.getItem('theme');
    } catch {
      return null;
    }
  };
  const current = () => (root.dataset.theme === 'dark' ? 'dark' : 'light');

  // Every dark picture's <source> says which media it should use while the page is dark
  // (data-dark), so the pictures follow the switch and not only the device.
  function syncPictures(dark) {
    for (const source of document.querySelectorAll('source[data-dark]')) {
      source.media = dark ? source.dataset.dark : 'not all';
    }
    for (const meta of document.querySelectorAll('meta[name="theme-color"][data-for]')) {
      meta.media = meta.dataset.for === (dark ? 'dark' : 'light') ? 'all' : 'not all';
    }
  }

  const toggle = document.querySelector('.theme-toggle');
  function apply(theme, remember) {
    root.dataset.theme = theme;
    if (remember) {
      try {
        localStorage.setItem('theme', theme);
      } catch {
        // Not remembered, but the switch still works for this visit.
      }
    }
    syncPictures(theme === 'dark');
    if (toggle) toggle.setAttribute('aria-label', theme === 'dark' ? toggle.dataset.toLight : toggle.dataset.toDark);
  }
  apply(current(), false);
  // With no choice made, the page keeps following the device.
  system.addEventListener('change', () => {
    if (!saved()) apply(system.matches ? 'dark' : 'light', false);
  });

  toggle?.addEventListener('click', () => {
    const next = current() === 'dark' ? 'light' : 'dark';
    if (reduced.matches) {
      apply(next, true);
      return;
    }
    if (!document.startViewTransition) {
      root.classList.add('theme-fade');
      apply(next, true);
      setTimeout(() => root.classList.remove('theme-fade'), 500);
      return;
    }
    // The new theme spreads out from the switch.
    const box = toggle.getBoundingClientRect();
    const x = box.left + box.width / 2;
    const y = box.top + box.height / 2;
    const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    const transition = document.startViewTransition(() => apply(next, true));
    transition.ready.then(() => {
      root.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
        { duration: 650, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', pseudoElement: '::view-transition-new(root)' },
      );
    });
  });

  // Once the page has settled, fetch the other theme's pictures, so the first switch never waits.
  const warm = () => {
    for (const source of document.querySelectorAll('source[data-dark]')) new Image().src = source.srcset;
    for (const img of document.querySelectorAll('picture img')) new Image().src = img.src;
  };
  if ('requestIdleCallback' in window) requestIdleCallback(warm, { timeout: 4000 });
  else setTimeout(warm, 2500);

  // Sections rise as they come into view, once each.
  const hidden = document.querySelectorAll('.reveal');
  if (reduced.matches || !('IntersectionObserver' in window)) {
    hidden.forEach((element) => element.classList.add('in'));
  } else {
    const watcher = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add('in');
        watcher.unobserve(entry.target);
      }
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.12 });
    hidden.forEach((element) => watcher.observe(element));
  }

  // The header shows its edge once the top of the page has scrolled away.
  const header = document.querySelector('.site-header');
  const sentinel = document.querySelector('.top-sentinel');
  if (header && sentinel && 'IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => header.classList.toggle('scrolled', !entry.isIntersecting)).observe(sentinel);
  }

  // The big panel's light follows the pointer, on devices that have one.
  if (!reduced.matches && window.matchMedia('(hover: hover)').matches) {
    for (const panel of document.querySelectorAll('.download, .waitlist')) {
      panel.addEventListener('pointermove', (event) => {
        const box = panel.getBoundingClientRect();
        panel.style.setProperty('--mx', `${event.clientX - box.left}px`);
        panel.style.setProperty('--my', `${event.clientY - box.top}px`);
      });
    }
  }
}
