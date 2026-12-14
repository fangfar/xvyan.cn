(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const gallery = byId('cards');
  const search = byId('search');
  const order = byId('order');
  const detail = byId('detail');
  const studio = byId('studio');
  const roles = ['人物资产', '姿势资产', '氛围感', '服饰', '未分类'];
  const tabs = ['全部素材', ...roles, '收藏', '最近浏览'];
  const items = new Map();
  const picked = new Set();
  const perPage = 36;
  let tab = tabs[0];
  let page = 1;
  let current;
  let visibleItems = [];
  let inspected;
  let noticeTimer;

  function element(tag, text, style) {
    const el = document.createElement(tag);
    if (text !== undefined) el.textContent = text;
    if (style) el.className = style;
    return el;
  }

  function button(text, action, label) {
    const el = element('button', text);
    if (label) el.title = el.ariaLabel = label;
    el.addEventListener('click', action);
    return el;
  }

  function notify(message) {
    const notice = studio.open ? byId('feedback') : byId('notice');
    notice.textContent = message;
    if (studio.open) return;
    clearTimeout(noticeTimer);
    notice.hidden = false;
    noticeTimer = setTimeout(() => { notice.hidden = true; }, 2600);
  }

  function guessRole(path) {
    const rules = [/人物|人像|肖像|人脸|portrait|face/i, /姿势|动作|姿态|底图|pose/i,
      /氛围|场景|风景|光影|mood|scene|landscape/i, /服饰|穿搭|衣服|服装|outfit|clothes/i];
    for (const segment of path.split('/').reverse()) {
      const index = rules.findIndex(rule => rule.test(segment));
      if (index !== -1) return roles[index];
    }
    return roles.includes(tab) ? tab : '未分类';
  }

  function addFiles(files) {
    let accepted = 0;
    let first;
    for (const file of files) {
      if (!file.size || !/^image\/(jpeg|png|gif|webp|avif|bmp)$/i.test(file.type)) continue;
      const path = file.webkitRelativePath || file.name;
      const key = JSON.stringify([path, file.size, file.lastModified]);
      if (!items.has(key)) {
        items.set(key, { file, path, role: guessRole(path), note: '', favorite: false, seen: 0 });
      }
      const item = items.get(key);
      first ??= item;
      if (studio.open) picked.add(item);
      accepted++;
    }
    if (!accepted) return notify('请选择 JPG、PNG、WebP、GIF、AVIF 或 BMP 图片。');
    current = first;
    resetFilters(Math.floor(Array.from(items.values()).indexOf(first) / perPage) + 1);
    if (studio.open) renderStudio();
    else {
      window.scrollTo(0, 0);
      byId('heading').focus({preventScroll: true});
    }
    if (accepted < files.length) notify('已跳过 ' + (files.length - accepted) + ' 个不支持的文件。');
  }

  for (const source of ['files', 'folder']) {
    const input = byId(source);
    for (const trigger of document.querySelectorAll('[data-import="' + source + '"]')) {
      if (source === 'folder' && !('webkitdirectory' in input)) trigger.hidden = true;
      trigger.onclick = () => input.click();
    }
    input.onchange = () => {
      if (input.files.length) addFiles(input.files);
      input.value = '';
    };
  }
  document.addEventListener('dragover', event => {
    if (!event.dataTransfer.types.includes('Files')) return;
    event.preventDefault();
    if (!document.querySelector('dialog[open]')) document.body.classList.add('dragging');
  });
  document.addEventListener('dragleave', event => {
    if (!event.relatedTarget) document.body.classList.remove('dragging');
  });
  document.addEventListener('drop', event => {
    event.preventDefault();
    document.body.classList.remove('dragging');
    if (!detail.open && !byId('confirm').open) addFiles(event.dataTransfer.files);
  });
  document.addEventListener('paste', event => {
    if (detail.open || byId('confirm').open || !event.clipboardData?.files.length) return;
    event.preventDefault();
    addFiles(event.clipboardData.files);
  });

  function image(item, style) {
    const img = element('img', undefined, style);
    img.alt = item.file.name;
    img.loading = 'lazy';
    img.decoding = 'async';
    img.onerror = () => { img.alt = '无法预览此图片'; };
    item.url ??= URL.createObjectURL(item.file);
    img.src = item.url;
    return img;
  }

  function roleMenu(item, change) {
    const menu = element('select');
    menu.ariaLabel = '素材分类 · ' + item.file.name;
    for (const role of roles) menu.add(new Option(role, role));
    menu.value = item.role;
    menu.onchange = () => {
      item.role = menu.value;
      change();
    };
    return menu;
  }

  function syncAction(el, item, small) {
    const pick = el.dataset.action === 'pick';
    const state = pick ? picked.has(item) : item.favorite;
    const label = pick ? (state ? '移出组合' : '加入组合') : (state ? '取消收藏' : '收藏');
    const text = pick ? (state ? '✓' : '＋') : (state ? '♥' : '♡');
    el.textContent = small ? text : label;
    el.title = el.ariaLabel = label + ' · ' + item.file.name;
    el.setAttribute('aria-pressed', String(state));
  }

  function toggle(item, kind, small) {
    const el = button('', () => {
      if (kind === 'pick') {
        if (picked.has(item)) picked.delete(item);
        else picked.add(item);
      } else item.favorite = !item.favorite;
      current = item;
      syncAction(el, item, small);
      if (!detail.open) render();
    });
    el.dataset.action = kind;
    syncAction(el, item, small);
    return el;
  }

  function actions(item, small) {
    const row = element('div', undefined, 'actions');
    row.append(toggle(item, 'pick', small), toggle(item, 'favorite', small));
    return row;
  }

  function metadata(item) {
    const block = element('div', undefined, 'meta');
    const notes = element('label', '参考描述');
    const input = element('textarea');
    input.rows = 2;
    input.placeholder = '写下希望保留的细节';
    input.value = item.note;
    input.oninput = () => { item.note = input.value; };
    input.onchange = () => {
      // Refresh matching results once editing ends without interrupting the next click.
      if (search.value && !detail.open) render();
    };
    notes.append(input);
    const label = element('label', '素材分类');
    label.append(roleMenu(item, () => { if (!detail.open) render(); }));
    block.append(element('strong', item.file.name));
    if (item.path !== item.file.name) block.append(element('small', item.path));
    block.append(actions(item, false), label, notes);
    return block;
  }

  function renderDetail(item) {
    byId('detail-body').replaceChildren(image(item, 'preview'), metadata(item));
  }

  function card(item) {
    const tile = element('article', undefined, picked.has(item) ? 'card picked' : 'card');
    const thumb = button('', () => {
      current = item;
      item.seen = Date.now();
      renderDetail(item);
      detail.showModal();
      detail.scrollTop = 0;
    }, '查看 · ' + item.file.name);
    thumb.className = 'thumb';
    thumb.append(image(item), element('strong', item.file.name), element('small', item.role));
    tile.append(thumb, actions(item, true));
    return tile;
  }

  function matches() {
    const terms = search.value.trim().toLowerCase().split(/\s+/);
    const list = Array.from(items.values()).filter(item => {
      if (tab === '收藏' && !item.favorite) return false;
      if (tab === '最近浏览' && !item.seen) return false;
      if (roles.includes(tab) && item.role !== tab) return false;
      const haystack = [item.path, item.note, item.role].join(' ').toLowerCase();
      return terms.every(term => haystack.includes(term));
    });
    if (order.value === 'name') list.sort((a, b) => a.file.name.localeCompare(b.file.name, 'zh-CN', {numeric: true}));
    else if (order.value === 'date') list.sort((a,b) => b.file.lastModified - a.file.lastModified);
    else if (order.value === 'favorite') list.sort((a,b) => Number(b.favorite) - Number(a.favorite));
    else if (tab === '最近浏览') list.sort((a,b) => b.seen - a.seen);
    return list;
  }

  function renderCards(list) {
    const pages = Math.max(1, Math.ceil(list.length / perPage));
    page = Math.min(page, pages);
    byId('page').textContent = page + ' / ' + pages;
    byId('pager').hidden = pages === 1;
    byId('previous').disabled = page === 1;
    byId('next').disabled = page === pages;
    byId('empty').hidden = list.length !== 0;
    byId('count').textContent = list.length + ' 项';
    const visible = list.slice((page - 1) * perPage, page * perPage);
    // Preserve focused controls and decoded thumbnails when only a choice changed.
    if (visible.length !== visibleItems.length || visible.some((item, i) => item !== visibleItems[i])) {
      const active = document.activeElement;
      const index = Array.from(gallery.children).indexOf(active.closest('.card'));
      visibleItems = visible;
      gallery.replaceChildren(...visible.map(card));
      if (index !== -1) {
        const fallback = gallery.children[Math.min(index, visible.length - 1)]?.querySelector('.thumb');
        (fallback || byId('heading')).focus({preventScroll: true});
      }
    } else {
      visible.forEach((item, i) => {
        const tile = gallery.children[i];
        tile.classList.toggle('picked', picked.has(item));
        tile.querySelector('small').textContent = item.role;
        for (const el of tile.querySelectorAll('[data-action]')) syncAction(el, item, true);
      });
    }
    return visible;
  }

  function render() {
    byId('welcome').hidden = !!items.size;
    byId('library').hidden = !items.size;
    byId('heading').textContent = tab;
    byId('picked-count').textContent = picked.size;
    byId('reset').hidden = !search.value && tab === tabs[0] && order.value === 'default';
    for (const option of byId('tabs').children) {
      option.setAttribute('aria-current', String(option.textContent === tab));
    }
    const visible = renderCards(matches());
    if (!visible.includes(current)) current = visible[0];
    const pane = byId('inspector');
    if (current !== inspected) {
      inspected = current;
      pane.replaceChildren();
      if (current) pane.append(image(current, 'preview'), metadata(current));
    } else if (current) {
      for (const el of pane.querySelectorAll('[data-action]')) syncAction(el, current, false);
      pane.querySelector('select').value = current.role;
      pane.querySelector('textarea').value = current.note;
    }
  }

  function resetFilters(targetPage = 1) {
    search.value = '';
    order.value = 'default';
    tab = tabs[0];
    page = targetPage;
    render();
  }
  for (const name of tabs) {
    byId('tabs').append(button(name, () => { tab = name; page = 1; render(); }));
  }
  detail.addEventListener('close', () => {
    byId('detail-body').replaceChildren();
    render();
  });
  byId('reset').onclick = () => resetFilters();
  search.oninput = order.onchange = () => { page = 1; render(); };
  byId('density').onclick = event => {
    const compact = gallery.classList.toggle('compact');
    event.currentTarget.setAttribute('aria-pressed', String(compact));
    event.currentTarget.textContent = compact ? '标准排列' : '紧凑排列';
  };
  function flip(delta) {
    page += delta;
    render();
    gallery.scrollIntoView({block: 'start'});
  }
  byId('previous').onclick = () => flip(-1);
  byId('next').onclick = () => flip(1);
  document.addEventListener('keydown', event => {
    if (event.key !== '/' || event.altKey || event.ctrlKey || event.metaKey || !items.size ||
        document.querySelector('dialog[open]') || event.target.matches('textarea,input,select')) return;
    event.preventDefault();
    search.focus();
    search.select();
  });

  function compose() {
    const en = byId('language').value === 'English';
    const mode = byId('mode').selectedIndex;
    const instructions = en ? [
      'Combine the references into one coherent composition. Follow the assigned role of each image.',
      'Only change the clothing in the base image. Preserve the face, hair, pose, framing, lighting and background.',
      'Only change the face in the base image. Preserve the hair, clothing, pose, framing, lighting and background.'
    ] : [
      '按各张参考图的用途组合成一幅画，保持人物比例、光影和透视一致。',
      '只替换底图中的服饰，保留面部、发型、姿势、构图、光线和背景。',
      '只替换底图中的面部，保留发型、服饰、姿势、构图、光线和背景。'
    ];
    const names = en ? ['face and character', 'base image and pose', 'atmosphere', 'clothing', 'general reference']
                     : ['人物与面部', '底图与姿势', '氛围', '服饰', '综合参考'];
    const ratios = en ? ['Portrait', 'Square', 'Landscape'] : ['竖幅', '方形', '横幅'];
    const lines = [instructions[mode]];
    Array.from(picked).forEach((item, i) => {
      const number = en ? 'Image ' + (i + 1) + ' — ' : '图 ' + (i + 1) + ' · ';
      lines.push(number + names[roles.indexOf(item.role)] + (item.note.trim() ? ' — ' + item.note.trim() : ''));
    });
    lines.push(ratios[byId('ratio').selectedIndex]);
    if (byId('camera').checked) lines.push(en ? 'Natural photography, Sony A7 IV, 50mm f/1.8.' : '真实相机摄影风格，Sony A7 IV，50mm f/1.8。');
    for (const id of ['mood', 'notes']) {
      const extra = byId(id).value.trim();
      if (extra) lines.push(extra);
    }
    byId('prompt').value = lines.join('\n');
    byId('feedback').textContent = '';
  }

  function renderStudio() {
    const rows = byId('selected');
    rows.replaceChildren();
    byId('clear-picks').disabled = !picked.size;
    if (!picked.size) rows.append(element('p', '添加参考图，或继续选图并点击图片上的「＋」。图片按加入顺序编号。', 'hint'));
    Array.from(picked).forEach((item, index) => {
      const row = element('div', undefined, 'ref');
      const info = element('div');
      info.append(element('strong', '图 ' + (index + 1) + ' · ' + item.file.name),
        roleMenu(item, () => { render(); compose(); }));
      const remove = button('移除', () => { picked.delete(item); render(); renderStudio(); }, '移除 · ' + item.file.name);
      row.append(image(item), info, remove);
      rows.append(row);
    });
    compose();
  }

  for (const id of ['mode', 'ratio', 'language', 'mood', 'notes', 'camera']) {
    byId(id).oninput = compose;
  }
  byId('studio-open').onclick = () => {
    renderStudio();
    studio.showModal();
    studio.scrollTop = 0;
  };
  byId('clear-picks').onclick = () => {
    picked.clear();
    render();
    renderStudio();
  };
  byId('copy').onclick = async () => {
    const text = byId('prompt');
    try {
      await navigator.clipboard.writeText(text.value);
      notify('已复制提示词。');
    } catch {
      text.focus();
      text.select();
      notify('已选中提示词，请使用设备的复制功能。');
    }
  };
  byId('clear').onclick = () => byId('confirm').showModal();
  byId('remove-all').onclick = () => {
    byId('confirm').close();
    for (const item of items.values()) {
      if (item.url) URL.revokeObjectURL(item.url);
    }
    items.clear();
    picked.clear();
    current = undefined;
    byId('mood').value = byId('notes').value = '';
    byId('camera').checked = false;
    for (const id of ['mode','ratio','language']) byId(id).selectedIndex = 0;
    resetFilters();
    renderStudio();
    byId('welcome').querySelector('button').focus();
    notify('已清空本次选图。');
  };
  for (const closer of document.querySelectorAll('[data-close]')) {
    closer.onclick = () => closer.closest('dialog').close();
  }
})();
