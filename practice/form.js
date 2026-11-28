// How the test application behaves on its own, like a real careers site:
// custom dropdowns, a phone number check, and a Submit button that sends nothing.
(function () {
  // Custom dropdowns: the trigger opens its list; picking an option shows it.
  const triggers = [...document.querySelectorAll('.dropdown[aria-controls], .dropdown[aria-owns]')];
  const listOf = (t) => document.getElementById(t.getAttribute('aria-controls') || t.getAttribute('aria-owns'));
  const closeAll = (except) => triggers.forEach((t) => { if (t !== except) { listOf(t).hidden = true; t.setAttribute('aria-expanded', 'false'); } });
  for (const t of triggers) {
    const list = listOf(t);
    t.setAttribute('aria-expanded', 'false');
    const toggle = () => {
      closeAll(t);
      list.hidden = !list.hidden;
      t.setAttribute('aria-expanded', String(!list.hidden));
    };
    t.addEventListener('click', toggle);
    t.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } if (e.key === 'Escape') closeAll(); });
    for (const o of list.querySelectorAll('[role="option"]')) {
      o.addEventListener('click', () => {
        (t.querySelector('.k-input') || t).textContent = o.textContent;
        t.classList.add('chosen');
        list.hidden = true;
        t.setAttribute('aria-expanded', 'false');
      });
    }
  }
  document.addEventListener('click', (e) => { if (!e.target.closest('.dropdown, .list')) closeAll(); });

  // A styled dropdown that shows the choice of a hidden list behind it.
  const gen2 = document.getElementById('gen2');
  gen2.addEventListener('change', () => {
    const shown = gen2.parentElement.querySelector('.styled-value');
    shown.textContent = gen2.selectedOptions[0] && gen2.value ? gen2.selectedOptions[0].textContent : 'Select…';
    shown.classList.toggle('chosen', !!gen2.value);
  });

  // The phone number accepts digits only, like many real forms.
  const ph = document.getElementById('ph');
  ph.addEventListener('blur', () => {
    const bad = !!ph.value && !/^\d+$/.test(ph.value);
    ph.setAttribute('aria-invalid', bad ? 'true' : 'false');
    document.getElementById('ph-error').hidden = !bad;
  });

  // "Add another" copies the section's first entry, empty, like real forms do.
  for (const id of ['addjob', 'addschool']) {
    const btn = document.getElementById(id);
    let n = 1;
    btn.addEventListener('click', () => {
      const copy = btn.parentElement.querySelector('.grid').cloneNode(true);
      n++;
      for (const el of copy.querySelectorAll('[id]')) el.id += '-' + n;
      for (const l of copy.querySelectorAll('label[for]')) l.htmlFor += '-' + n;
      for (const el of copy.querySelectorAll('input, select, textarea')) el.value = '';
      copy.classList.add('more');
      btn.before(copy);
      copy.querySelector('input, select, textarea').focus();
    });
  }

  // Submit never sends anything.
  document.getElementById('apply').addEventListener('submit', (e) => {
    e.preventDefault();
    window.__submitted = true;
    document.getElementById('sent').textContent = 'This is a test form, so nothing was sent.';
  });

  // Section links: highlight the section in view.
  const links = [...document.querySelectorAll('.steps a')];
  const io = new IntersectionObserver((entries) => {
    for (const en of entries) {
      if (!en.isIntersecting) continue;
      for (const a of links) a.classList.toggle('here', a.getAttribute('href') === '#' + en.target.id);
    }
  }, { rootMargin: '-30% 0px -60% 0px' });
  for (const a of links) { const s = document.querySelector(a.getAttribute('href')); if (s) io.observe(s); }

  if (globalThis.FillupTheme) FillupTheme.mount(document.getElementById('theme-slot'));
})();
