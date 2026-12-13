const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const source = fs.readFileSync(require('node:path').join(__dirname, '../assets/theme.js'), 'utf8');
for (const systemDark of [false, true]) for (const saved of [null, 'light', 'dark', 'invalid']) for (const blocked of [false, true]) {
  let stored = saved, ready, click, changed, storage;
  const root = { dataset: {} }, attrs = {}, meta = {};
  const button = { setAttribute(k, v) { attrs[k] = v; }, addEventListener(_, fn) { click = fn; } };
  const system = { matches: systemDark, addEventListener(_, fn) { changed = fn; } };
  const project = {};
  const context = {
    document: { documentElement: root, querySelectorAll() { return [project]; }, querySelector(s) { return s === '.theme-toggle' ? button : meta; }, addEventListener(_, fn) { ready = fn; } },
    window: { location: { hash: '' }, matchMedia() { return system; }, addEventListener(key, fn) { if (key === 'storage') storage = fn; } },
    localStorage: { getItem() { if (blocked) throw Error('blocked'); return stored; }, setItem(_, v) { if (blocked) throw Error('blocked'); stored = v; } },
  };
  vm.runInNewContext(source, context);
  ready();
  const preference = blocked ? null : saved;
  const dark = preference === 'dark' || (preference !== 'light' && systemDark);
  assert.equal(root.dataset.theme, dark ? 'dark' : 'light');
  assert.equal(attrs['aria-pressed'], String(dark));
  system.matches = !systemDark; changed();
  const followsSystem = !['dark', 'light'].includes(preference);
  assert.equal(root.dataset.theme, (followsSystem ? !systemDark : dark) ? 'dark' : 'light');
  const prior = root.dataset.theme;
  click();
  assert.notEqual(root.dataset.theme, prior);
  assert.equal(attrs['aria-pressed'], String(root.dataset.theme === 'dark'));
  assert.equal(meta.content, root.dataset.theme === 'dark' ? '#201F1C' : '#FAF6EF');
  assert.equal(button.title, attrs['aria-label']);
  if (!blocked) assert.equal(stored, root.dataset.theme);
  const chosen = root.dataset.theme;
  assert.equal(project.hash, 'xv-theme=' + chosen);
  system.matches = !system.matches; changed();
  assert.equal(root.dataset.theme, chosen);
  storage({ key: 'site-theme', newValue: prior });
  assert.equal(root.dataset.theme, prior);
  storage({ key: null, newValue: null });
  assert.equal(project.hash, '');
  assert.equal(root.dataset.theme, system.matches ? 'dark' : 'light');
}
console.log('Theme checks passed: system preference, saved choice, switching, accessibility and unavailable storage.');

{
  const root = { dataset: {} }, scheme = {}, themeColor = { dataset: { light: '#F9F8F6', dark: '#252629' } };
  let ready;
  vm.runInNewContext(source, {
    document: {
      documentElement: root, querySelectorAll: () => [],
      addEventListener(_, callback) { ready = callback; },
      querySelector(selector) {
        if (selector === 'meta[name="color-scheme"]') return scheme;
        return selector === 'meta[name="theme-color"]' ? themeColor : null;
      },
    },
    window: { location: { hash: '' }, addEventListener() {}, matchMedia: () => ({ matches: true, addEventListener() {} }) },
    localStorage: { getItem: () => 'light' },
  });
  ready();
  assert.equal(root.dataset.theme, 'light');
  assert.equal(scheme.content, 'only light', 'Study pages respect the saved theme without a toggle');
  assert.equal(themeColor.content, '#F9F8F6');
}
