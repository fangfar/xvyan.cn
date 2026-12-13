(() => {
  // Keep the original MathML and TeX annotation available to assistive technology.
  // Only the visual copy of an overlong expression may wrap, between whole terms.
  const layouts = new WeakMap();
  const root = document.querySelector('.reading');
  const relations = new Set(['=', '≈', '≠', '⇔', '⇒', '→', ',', '，', ';']);
  const namespace = 'http://www.w3.org/1998/Math/MathML';

  function parts(row) {
    const result = [];
    let depth = 0;
    let run = [];
    for (const child of row.children) {
      const op = child.localName === 'mo' ? child.textContent : '';
      if (!depth && relations.has(op) && run.length) {
        result.push(run);
        run = [];
      }
      // A closing parenthesis may also be the base of a subscript or power.
      for (const symbol of child.textContent) {
        if ('([{'.includes(symbol)) depth++;
        if (')]}'.includes(symbol)) depth = Math.max(0, depth - 1);
      }
      run.push(child);
    }
    if (run.length) result.push(run);
    return result;
  }

  function reflow() {
    const changed = [];
    for (const span of root.querySelectorAll('.katex')) {
      const box = span.closest('.option > div, #result, .step-copy, #question-body');
      if (!box || !box.clientWidth || layouts.get(span) === box.clientWidth) continue;
      layouts.set(span, box.clientWidth);
      span.querySelector('.math-lines')?.remove();
      span.classList.remove('math-wrap');
      const row = span.querySelector('semantics > :first-child');
      if (row) changed.push({ span, row, width: box.clientWidth });
    }
    const wide = changed.filter(({ span, row, width }) =>
      Math.max(row.getBoundingClientRect().width, span.firstElementChild.scrollWidth) > width + 1);
    for (const { span, row } of wide) {
      const lines = document.createElement('span');
      lines.className = 'math-lines';
      lines.setAttribute('aria-hidden', 'true');
      const runs = row.localName === 'mrow' ? parts(row) : [[row]];
      for (const run of runs) {
        const part = document.createElement('span');
        const math = document.createElementNS(namespace, 'math');
        if (span.firstElementChild.getAttribute('display') === 'block') math.setAttribute('displaystyle', 'true');
        for (const child of run) math.append(child.cloneNode(true));
        part.append(math);
        if (lines.childElementCount) lines.append(document.createElement('wbr'));
        lines.append(part);
      }
      span.classList.add('math-wrap');
      span.append(lines);
    }
    // A single radical or aligned array cannot break. Keep at least 14px and
    // allow only that term to scroll if the device is narrower still.
    const terms = wide.flatMap(({ span, width }) =>
      [...span.querySelectorAll('.math-lines math')].map(math => ({
        math, ratio: (width - 1) / math.getBoundingClientRect().width,
      })));
    for (const { math, ratio } of terms) {
      if (ratio < 1) math.style.fontSize = 'max(14px, ' + ratio * .955 + 'em)';
    }
  }

  // An answer starts hidden. Wait until the browser can measure it.
  new MutationObserver(reflow).observe(document.getElementById('question-body'), { childList: true });
  new MutationObserver(reflow).observe(document.getElementById('solution'), { attributeFilter: ['hidden'] });
  if ('ResizeObserver' in window) new ResizeObserver(reflow).observe(root);
  else window.addEventListener('resize', reflow);
  document.fonts.ready.then(reflow);
  reflow();
})();
