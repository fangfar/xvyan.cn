(() => {
  const sections = [...document.querySelectorAll('main > section[id]')];
  const links = [...document.querySelectorAll('.site-header nav a')];
  const header = document.querySelector('.site-header');
  let scheduled = false;

  function updateNavigation() {
    scheduled = false;
    const headerBottom = header.getBoundingClientRect().bottom;
    const boundary = headerBottom + 48;
    let current = sections[0];
    for (const section of sections) {
      if (section.getBoundingClientRect().top <= boundary) current = section;
    }
    const requested = sections.find(section => `#${section.id}` === window.location.hash);
    if (requested && Math.abs(requested.getBoundingClientRect().top - current.getBoundingClientRect().top) < 1) {
      current = requested;
    }
    const atEnd = window.scrollY > 0 && window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2;
    const stars = sections.find(section => section.id === 'stars');
    const focus = document.activeElement?.closest('.stars-head, .star-filters, .star-empty') &&
      document.activeElement.getBoundingClientRect();
    if (focus && focus.bottom > headerBottom && focus.top < window.innerHeight &&
        (atEnd || stars.getBoundingClientRect().top <= boundary)) {
      current = stars;
    } else if (atEnd) {
      // On tall screens more than one anchor may share the last scroll position.
      current = requested && requested.getBoundingClientRect().top >= headerBottom - 2
        ? requested : sections[sections.length - 1];
    }
    for (const link of links) {
      if (link.hash === `#${current.id}`) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    }
  }

  function scheduleNavigation() {
    if (scheduled) return;
    scheduled = true;
    window.requestAnimationFrame(updateNavigation);
  }

  updateNavigation();
  document.documentElement.classList.add('has-scrollspy');
  window.addEventListener('scroll', scheduleNavigation, { passive: true });
  window.addEventListener('resize', scheduleNavigation);
  window.addEventListener('pageshow', scheduleNavigation);
  window.addEventListener('focusin', scheduleNavigation);
  window.addEventListener('focusout', scheduleNavigation);
  window.addEventListener('hashchange', scheduleNavigation);
  if ('ResizeObserver' in window) new ResizeObserver(scheduleNavigation).observe(document.querySelector('main'));

})();

(() => {
  const input = document.querySelector('[data-star-search]');
  if (!input) return;
  const items = [...document.querySelectorAll('.star-list > li')];
  const count = document.querySelector('[data-star-count]');
  const empty = document.querySelector('[data-star-empty]');
  const filters = document.querySelector('.star-filters');
  const more = document.querySelector('.show-all');
  const topics = document.querySelector('.topics');
  const limit = 9;
  let active = '';
  let expanded = false;

  function render() {
    const words = input.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const matches = items.filter(item =>
      (!active || item.dataset.topic === active) &&
      words.every(word => item.getAttribute('data-search').includes(word))
    );
    const visible = new Set(expanded || words.length ? matches : matches.slice(0, limit));
    for (const item of items) item.hidden = !visible.has(item);
    count.textContent = `显示 ${visible.size} / ${matches.length} 项`;
    empty.hidden = matches.length !== 0;
    if (more) {
      more.hidden = words.length > 0 || matches.length <= limit;
      more.textContent = expanded ? '收起星标' : `展开全部 ${matches.length} 项`;
      more.setAttribute('aria-expanded', expanded);
    }
    for (const button of topics?.children || []) {
      button.setAttribute('aria-pressed', button.value === active);
    }
  }

  document.querySelector('[data-stars-tools]').hidden = false;
  if (filters) {
    input.addEventListener('compositionend', () => {
      expanded = false;
      render();
    });
    filters.hidden = false;
    const names = [...new Set(items.map(item => item.dataset.topic))];
    for (const name of ['', ...names]) {
      const button = document.createElement('button');
      button.type = 'button';
      button.value = name;
      button.textContent = name || '全部';
      button.addEventListener('click', () => {
        active = name;
        expanded = false;
        render();
      });
      topics.append(button);
    }
    document.querySelector('[data-reset]').addEventListener('click', () => {
      active = '';
      input.value = '';
      expanded = false;
      render();
      input.focus();
    });
    more.addEventListener('click', () => {
      expanded = !expanded;
      render();
      if (expanded) {
        const firstNew = items.filter(item => !item.hidden)[limit];
        firstNew?.querySelector('a').focus({ preventScroll: true });
      } else {
        filters.scrollIntoView({ block: 'start', behavior: 'instant' });
        topics.querySelector('[aria-pressed=true]').focus({ preventScroll: true });
      }
    });
    document.addEventListener('keydown', event => {
      if (event.key !== '/' || event.isComposing || event.ctrlKey || event.metaKey || event.altKey ||
          event.target.closest('input,textarea,select,[contenteditable]')) return;
      event.preventDefault();
      input.focus({ preventScroll: true });
      input.select();
      document.getElementById('stars').scrollIntoView({ block: 'start' });
    });
  }
  input.addEventListener('input', event => {
    if (event?.isComposing) return;
    expanded = false;
    render();
  });
  render();
})();

// Summarize the local study session without loading any of the question banks.
(() => {
  if (!document.querySelector('.study-links')) return;
  function refresh() {
    for (const label of document.querySelectorAll('[data-progress]')) {
      const key = label.dataset.progress;
      const total = Number(label.dataset.total);
      label.textContent = total + ' 道题';
      try {
        const saved = JSON.parse(localStorage.getItem(key) || '[]');
        const done = Array.isArray(saved) ? Math.min(new Set(saved).size, total) : 0;
        const position = Number(localStorage.getItem(key + '-position'));
        const resume = Number.isInteger(position) && position > 0 && position <= total;
        if (done || resume) {
          label.textContent = '已掌握 ' + done + ' / ' + total + (resume ? ' · 继续第 ' + position + ' 题' : '');
        }
      } catch (_) {}
    }
  }
  refresh();
  window.addEventListener('pageshow', refresh);
  window.addEventListener('storage', refresh);
})();
