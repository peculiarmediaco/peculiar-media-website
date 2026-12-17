(() => {
  const start = document.getElementById('troubleshooter-start');
  const sections = [...document.querySelectorAll('.troubleshooter-preview')];
  const steps = [...document.querySelectorAll('.trouble-step')];
  const screens = new Map([...sections, ...steps].map((screen) => [screen.id, screen]));
  const parents = new Map();

  for (const choice of document.querySelectorAll('.trouble-choice[data-target]')) {
    const parent = choice.closest('.trouble-step, .troubleshooter-preview');
    if (parent && screens.has(choice.dataset.target)) {
      parents.set(choice.dataset.target, parent.id);
    }
  }

  function render(id, moveFocus) {
    const active = screens.get(id);
    const section = active?.closest('.troubleshooter-preview');
    start.hidden = Boolean(active);

    for (const candidate of sections) {
      candidate.hidden = candidate !== section;
    }
    for (const step of steps) {
      step.hidden = step !== active;
    }

    if (section) {
      section.querySelector('.troubleshooter-question').hidden = active !== section;
      const back = section.querySelector('[data-trouble-back]');
      const parent = parents.get(id);
      back.hidden = !parent;
      back.setAttribute('href', '#' + (parent || start.id));
    }

    if (moveFocus) {
      const heading = (active || start).querySelector('h2');
      heading.setAttribute('tabindex', '-1');
      heading.focus({ preventScroll: true });
      (section || start).scrollIntoView({ block: 'start' });
    }
  }

  function navigate(id) {
    const hash = '#' + id;
    if (location.hash !== hash) history.pushState(null, '', hash);
    render(id, true);
  }

  document.querySelector('main').addEventListener('click', (event) => {
    const choice = event.target.closest('.trouble-choice[data-target]');
    if (choice && screens.has(choice.dataset.target)) {
      navigate(choice.dataset.target);
      return;
    }

    const link = event.target.closest('a.troubleshooter-card, [data-trouble-back], [data-trouble-start]');
    if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    const id = link.hash.slice(1);
    if (screens.has(id) || id === start.id) {
      event.preventDefault();
      navigate(id);
    }
  });

  function restore() {
    const id = location.hash.slice(1);
    render(id, screens.has(id) || id === start.id);
  }

  window.addEventListener('popstate', restore);
  window.addEventListener('hashchange', restore);
  restore();
})();
