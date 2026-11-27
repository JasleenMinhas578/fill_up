// Fillup appearance: System (follows the computer's setting), Light or Dark.
// Loaded in <head> so the right colours apply before the page draws.
(function () {
  if (globalThis.FillupTheme) return;
  const root = document.documentElement;
  const store = globalThis.chrome && chrome.storage && chrome.storage.local ? chrome.storage.local : null;
  const CHOICES = [
    ['system', 'System', 'M4 5h16v11H4z M9 20h6 M12 16v4'],
    ['light', 'Light', 'M12 4v2 M12 18v2 M4 12h2 M18 12h2 M6.3 6.3l1.4 1.4 M16.3 16.3l1.4 1.4 M6.3 17.7l1.4-1.4 M16.3 7.7l1.4-1.4 M12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6'],
    ['dark', 'Dark', 'M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z'],
  ];

  function apply(t) {
    if (t === 'light' || t === 'dark') root.setAttribute('data-theme', t);
    else root.removeAttribute('data-theme');
    for (const b of document.querySelectorAll('[data-theme-choice]')) b.setAttribute('aria-checked', String(b.dataset.themeChoice === (t || 'system')));
  }

  // A copy in localStorage applies instantly; chrome.storage is the source of truth.
  try { apply(localStorage.getItem('fillupTheme')); } catch (e) { /* storage blocked */ }
  if (store) {
    store.get('fillupTheme').then((v) => apply(v.fillupTheme));
    if (chrome.storage.onChanged) chrome.storage.onChanged.addListener((c, area) => { if (area === 'local' && c.fillupTheme) apply(c.fillupTheme.newValue); });
  }

  async function get() {
    if (store) return (await store.get('fillupTheme')).fillupTheme || 'system';
    try { return localStorage.getItem('fillupTheme') || 'system'; } catch (e) { return 'system'; }
  }

  async function set(t) {
    apply(t);
    try { localStorage.setItem('fillupTheme', t); } catch (e) { /* storage blocked */ }
    if (store) await store.set({ fillupTheme: t });
  }

  // A three-way switch: System, Light, Dark.
  function mount(container) {
    const NS = 'http://www.w3.org/2000/svg';
    const group = document.createElement('div');
    group.className = 'theme-switch';
    group.setAttribute('role', 'radiogroup');
    group.setAttribute('aria-label', 'Appearance');
    for (const [value, label, d] of CHOICES) {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.themeChoice = value;
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', 'false');
      b.title = value === 'system' ? 'Follow this computer\'s setting' : label + ' appearance';
      const svg = document.createElementNS(NS, 'svg');
      for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', width: 15, height: 15, fill: 'none', stroke: 'currentColor',
        'stroke-width': 1.9, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' })) svg.setAttribute(k, v);
      const p = document.createElementNS(NS, 'path');
      p.setAttribute('d', d);
      svg.append(p);
      b.append(svg, label);
      b.addEventListener('click', () => set(value));
      group.append(b);
    }
    container.append(group);
    get().then(apply);
    return group;
  }

  globalThis.FillupTheme = { get, set, mount };
})();
