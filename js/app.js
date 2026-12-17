/* Scibook app: routing, views, problem cards, labs, HUD and toasts. */
(function () {
  'use strict';
  const PB = window.PB;
  const S = function () { return PB.S; };
  const $ = function (sel, el) { return (el || document).querySelector(sel); };
  const main = $('#main');

  function h(tag, attrs, children) {
    const el = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      const v = attrs[k];
      if (v == null || v === false) return;
      if (k === 'class') el.className = v;
      else if (k === 'html') el.innerHTML = v;
      else if (k === 'text') el.textContent = v;
      else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    });
    (children || []).forEach(function (c) { if (c == null) return; el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return el;
  }

  // Exported early: views and labs registered by other files may run during the first route() below.
  PB.h = h;
  PB.typeset = function (el) { return typeset(el); };
  PB.setView = function (nodes, active) { return setView(nodes, active); };

  function appendAll(el) { for (let i = 1; i < arguments.length; i++) if (arguments[i] != null) el.appendChild(arguments[i]); }

  /* ---------- MathJax ---------- */
  let mjReady = false; const mjQueue = [];
  let mjChain = Promise.resolve();
  function typeset(el) {
    if (PB.highlightBlocks && el.querySelector) PB.highlightBlocks(el);
    if (!el.isConnected) { requestAnimationFrame(function () { if (el.isConnected) typeset(el); }); return; }
    if (mjReady && window.MathJax && MathJax.typesetPromise) {
      // Queue typesetting: overlapping MathJax runs on the same nodes can leave formulas unrendered.
      mjChain = mjChain.then(function () { if (el.isConnected) return MathJax.typesetPromise([el]).then(function () { fitMath(el); }); }).catch(function (e) { console.warn('MathJax', e, (el.className || el.tagName) + ': ' + (el.textContent || '').slice(0, 120)); });
    } else mjQueue.push(el);
  }
  // Inline formulas wider than their column (common on phones) become their own scrollable line,
  // so the page itself never scrolls sideways.
  function fitMath(root) {
    (root && root.querySelectorAll ? root : document).querySelectorAll('mjx-container:not([display="true"])').forEach(function (c) {
      const p = c.parentElement;
      if (!p) return;
      c.classList.remove('mjx-wide');
      if (c.getBoundingClientRect().width > p.clientWidth + 1) c.classList.add('mjx-wide');
    });
  }
  let fitTimer = null;
  window.addEventListener('resize', function () { clearTimeout(fitTimer); fitTimer = setTimeout(function () { fitMath(document.getElementById('main')); }, 250); });
  document.addEventListener('mathjax-ready', function () {
    mjReady = true;
    const items = mjQueue.splice(0).filter(function (el) { return el.isConnected; });
    // Keep only the outermost elements: typesetting a node and its ancestor in one call processes the same formulas twice.
    const roots = items.filter(function (el, i) { return items.indexOf(el) === i && !items.some(function (o) { return o !== el && o.contains(el); }); });
    if (roots.length) mjChain = mjChain.then(function () { return MathJax.typesetPromise(roots).then(function () { roots.forEach(fitMath); }); }).catch(function (e) { console.warn('MathJax', e); });
  });

  /* ---------- Theme ---------- */
  function applyTheme() {
    if (S().theme) document.documentElement.setAttribute('data-theme', S().theme);
    else document.documentElement.removeAttribute('data-theme');
  }
  function isDark() {
    const t = document.documentElement.getAttribute('data-theme');
    if (t) return t === 'dark';
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  }
  PB.isDark = isDark;

  /* ---------- Small graphics ---------- */
  function ring(frac, size) {
    size = size || 40;
    const r = size / 2 - 3, c = 2 * Math.PI * r, f = Math.max(0, Math.min(1, frac));
    const wrap = h('span', { class: 'ring' });
    wrap.innerHTML = '<svg width="' + size + '" height="' + size + '" viewBox="0 0 ' + size + ' ' + size + '" aria-hidden="true">' +
      '<circle cx="' + size / 2 + '" cy="' + size / 2 + '" r="' + r + '" fill="none" stroke="var(--line)" stroke-width="3"/>' +
      '<circle cx="' + size / 2 + '" cy="' + size / 2 + '" r="' + r + '" fill="none" stroke="' + (f >= 1 ? 'var(--good)' : 'var(--accent)') + '" stroke-width="3" stroke-linecap="round" stroke-dasharray="' + (c * f) + ' ' + c + '" transform="rotate(-90 ' + size / 2 + ' ' + size / 2 + ')"' + (f <= 0 ? ' visibility="hidden"' : '') + '/>' +
      (size >= 36 ? '<text x="50%" y="50%" dominant-baseline="central" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="' + (size * 0.26) + '" font-weight="600" fill="var(--ink-2)">' + Math.round(f * 100) + '</text>' : '') +
      '</svg>';
    return wrap;
  }
  function stars(n) {
    const s = h('span', { class: 'stars', title: n + ' of 3 stars: concept, core and olympiad sets', 'aria-label': n + ' of 3 stars' });
    for (let i = 0; i < 3; i++) s.appendChild(h('span', { class: i < n ? '' : 'off', text: '★' }));
    return s;
  }
  const FLAME = '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path fill="currentColor" d="M12 2c1 3.5 5 5.6 5 10.5A5 5 0 0 1 12 18a5 5 0 0 1-5-5.2c0-2.3 1.2-3.8 2.4-5 .2 1.8.9 3 2.1 3.6C11 8.6 11.3 5.2 12 2zm0 20c-3.9 0-7-2.6-7-6 0 0 1.5 2.6 7 2.6s7-2.6 7-2.6c0 3.4-3.1 6-7 6z"/></svg>';
  const SUN = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="12" cy="12" r="4.2" fill="currentColor"/><g stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6"/></g></svg>';
  const MOON = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M20 14.6A8.5 8.5 0 0 1 9.4 4a8.5 8.5 0 1 0 10.6 10.6z"/></svg>';

  /* ---------- HUD & sidebar ---------- */
  function curSubject() { return PB.subject(S().subject) ? S().subject : 'physics'; }
  // Header row 1: the places that are not a subject. Row 2 (renderSubjectBar): every subject, always visible.
  const SECTIONS = [['home', '🌳', 'Skill tree', 'Every chapter as a map of what unlocks what'], ['library', '📚', 'Library', 'All books on their shelves'], ['gym', '🏋', 'Practice', 'Practice gym: mixed problems from what you have read'], ['code', '💻', 'Code lab', 'Write and run code'], ['gear', '🔬', 'Gear', 'Lab equipment you can win and equip'], ['cards', '🃏', 'Collections', 'Cards you have collected']];
  function renderSubjectTabs() {
    const nav = $('#subjectTabs');
    if (nav) {
      nav.innerHTML = '';
      SECTIONS.forEach(function (t) {
        nav.appendChild(h('a', { class: 'subj-tab' + (currentActive === t[0] ? ' active' : ''), href: '#' + t[0], title: t[2] + ': ' + t[3], 'aria-label': t[2], 'aria-current': currentActive === t[0] ? 'page' : null }, [h('span', { class: 'subj-mark', text: t[1] }), h('span', { class: 'subj-name', text: t[2] })]));
      });
    }
    renderSubjectBar();
  }
  // Which subject the current page belongs to: a subject page, one of its books, chapters or games, or 华文.
  function activeSubject() {
    const a = currentActive || '';
    if (/^huawen/.test(a)) return 'huawen';
    if (PB.subject(a)) return a;
    if (/^game-/.test(a) && PB.subject(a.slice(5))) return a.slice(5);
    const bk = /^book-/.test(a) && PB.book ? PB.book(a.slice(5)) : (PB.chapter(a) && PB.bookOf ? PB.bookOf(PB.chapter(a)) : null);
    return bk ? bk.subject : null;
  }
  // Each subject chip returns you to the last book you opened in that subject.
  function rememberBook() {
    const a = currentActive || '';
    const bk = /^book-/.test(a) && PB.book ? PB.book(a.slice(5)) : (PB.chapter(a) && PB.bookOf ? PB.bookOf(PB.chapter(a)) : null);
    if (!bk) return;
    const m = S().lastBook || (S().lastBook = {});
    if (m[bk.subject] !== bk.id) { m[bk.subject] = bk.id; PB.save(); }
  }
  let pctCache = null;
  function renderSubjectBar() {
    const bar = $('#subjectBar');
    if (!bar) return;
    rememberBook();
    if (!pctCache) { pctCache = {}; PB.SUBJECTS.forEach(function (sub) { pctCache[sub.id] = Math.round(subjectStats(sub.id).progress * 100); }); }
    const act = activeSubject(), last = S().lastBook || {};
    bar.innerHTML = '';
    bar.appendChild(h('span', { class: 'subj-bar-lbl', text: 'Subjects' }));
    const SHORT = { chemistry: 'Chem', biology: 'Bio', astronomy: 'Astro', computing: 'Code' };  // phone labels
    const chip = function (id, href, mark, name, title, pct) {
      return h('a', { class: 'subj-chip subj-' + id + (act === id ? ' active' : ''), href: href, title: title, 'aria-label': name, 'aria-current': act === id ? 'page' : null }, [
        h('span', { class: 'subj-mark', text: mark }), h('span', { class: 'subj-name', text: name }), h('span', { class: 'subj-short', text: SHORT[id] || name, 'aria-hidden': 'true' }),
        pct == null ? null : h('span', { class: 'subj-chip-pct', text: pct + '%' })]);
    };
    PB.SUBJECTS.forEach(function (sub) {
      const bk = last[sub.id] && PB.book ? PB.book(last[sub.id]) : null;
      bar.appendChild(chip(sub.id, bk ? '#book-' + bk.id : '#' + sub.id, sub.mark, sub.name, sub.name + (bk ? ': back to ' + bk.title : '') + ' · ' + pctCache[sub.id] + '% done', pctCache[sub.id]));
    });
    bar.appendChild(chip('huawen', '#huawen', '华', '华文', '华文 HCL: Higher Chinese words, flashcards, tests, comprehension, oral and writing', null));
    // Pick up where you left off, unless you are already there.
    const cur = S().lastChapter && PB.chapter(S().lastChapter);
    if (cur && currentActive !== cur.id) bar.appendChild(h('a', { class: 'subj-continue', href: '#ch-' + cur.id, title: 'Continue reading ' + cur.title }, ['↩ Continue ', h('b', { text: cur.title })]));
  }
  function renderHUD() {
    renderSubjectTabs();
    const L = PB.levelInfo();
    const box = $('#hudStats');
    box.innerHTML = '';
    const lvl = h('a', { class: 'hud-level', href: '#profile', title: 'Your level and badges' }, [
      h('span', { class: 'lvl-chip', text: 'LV ' + L.level }),
      h('span', { class: 'hud-title', text: L.title }),
      h('span', { class: 'xpbar', html: '<span style="width:' + Math.round(L.frac * 100) + '%"></span>' }),
      h('span', { class: 'hud-xp', text: S().xp + (L.next ? ' / ' + L.next : '') + ' XP' })
    ]);
    const st = h('span', { class: 'hud-streak', title: 'Day streak: solve a problem or read a section each day', html: FLAME + PB.streakAlive() });
    const th = h('button', { class: 'icon-btn hud-theme', 'aria-label': 'Switch light or dark theme', html: isDark() ? SUN : MOON, onclick: function () {
      S().theme = isDark() ? 'light' : 'dark'; PB.save(); applyTheme(); renderHUD(); PB.emit({ type: 'theme' });
    } });
    const tix = PB.gear ? PB.gear.tickets() : 0;
    const gold = PB.wallet ? h('a', { class: 'hud-gold', href: '#gear', title: 'Coins, gems and pull tickets: spend them on lab equipment', html: '<span class="coin">◉</span>' + PB.wallet.coins() + ' <span class="coin">💎</span>' + PB.wallet.gems() + (tix ? ' <span class="coin">🎟</span>' + tix : '') }) : null;
    box.append(lvl, st);
    if (gold) box.append(gold);
    box.append(th);
    if (PB.hudExtras) PB.hudExtras(box);
  }
  PB.renderHUD = function () { renderHUD(); };

  function renderSidebar(activeId) {
    const nav = $('#sidebar');
    nav.innerHTML = '';
    const link = function (id, mark, name, extra) { return h('a', { class: 'rail-link' + (activeId === id ? ' active' : ''), href: '#' + id }, [h('span', { class: 'rail-num', text: mark }), h('span', { class: 'rail-name', text: name }), extra || null]); };
    // Phones hide the header wallet and search, so the drawer carries them.
    if (PB.wallet) nav.appendChild(h('a', { class: 'rail-wallet', href: '#gear', html: '◉ ' + PB.wallet.coins() + ' &nbsp; 💎 ' + PB.wallet.gems() + (PB.gear ? ' &nbsp; 🎟 ' + PB.gear.tickets() : '') + ' <small>equipment</small>' }));
    if (PB.openSearch) nav.appendChild(h('button', { class: 'rail-link rail-search', type: 'button', onclick: function () { setDrawer(false); PB.openSearch(); } }, [h('span', { class: 'rail-num', text: '🔍' }), h('span', { class: 'rail-name', text: 'Search' })]));
    nav.appendChild(h('div', { class: 'rail-group', text: 'Learn' }));
    [['home', '🌳', 'Skill tree'], ['library', '📚', 'Library'], ['textbooks', '📘', 'Textbooks'], ['adapt', '🎯', 'Adaptive practice'], ['gym', '🏋', 'Practice gym'], ['arena', '⚔', 'Problem arena'], ['journal', '📓', 'Mistake journal'], ['huawen', '华', '华文 HCL (Chinese)']].forEach(function (x) { nav.appendChild(link(x[0], x[1], x[2])); });
    nav.appendChild(h('div', { class: 'rail-group', text: 'Collect' }));
    [['gear', '🔬', 'Lab equipment'], ['cards', '🃏', 'Collections'], ['wild', '🌍', 'In the wild'], ['goal', '🔥', 'Daily goal & streak'], ['profile', '🏅', 'Level & badges']].forEach(function (x) { nav.appendChild(link(x[0], x[1], x[2])); });
    nav.appendChild(h('div', { class: 'rail-group', text: 'Tools' }));
    [['code', '💻', 'Code lab'], ['solver', '∑', 'Equation board'], ['formulas', 'ƒ', 'Formula sheet'], ['glossary', 'Aa', 'Glossary']].forEach(function (x) { nav.appendChild(link(x[0], x[1], x[2])); });
    const cur = PB.chapter(activeId) || (S().lastChapter && PB.chapter(S().lastChapter));
    let bk = cur && PB.bookOf ? PB.bookOf(cur) : null;
    if (/^book-/.test(activeId || '') && PB.book) bk = PB.book(activeId.slice(5));
    if (!bk && PB.BOOKS) bk = PB.book(S().treeSel) || PB.BOOKS[0];
    if (bk) {
      nav.appendChild(h('div', { class: 'rail-group rail-subject', text: bk.icon + ' ' + bk.title }));
      bk.chapters.forEach(function (c) {
        const st = PB.chapterStats(c), open = !PB.isUnlocked || PB.isUnlocked(c);
        nav.appendChild(h('a', { class: 'rail-link' + (activeId === c.id ? ' active' : '') + (open ? '' : ' locked'), href: '#ch-' + c.id }, [
          h('span', { class: 'rail-num', text: String(c.module || c.num).padStart(2, '0') }),
          h('span', { class: 'rail-name', text: c.title }),
          h('span', { class: 'rail-prog' }, [open ? ring(st.progress, 26) : h('span', { class: 'rail-lock', text: '🔒' })])
        ]));
      });
    }
    nav.appendChild(h('div', { class: 'rail-group', text: 'Games' }));
    PB.SUBJECTS.forEach(function (sub) { if (sub.game) nav.appendChild(link('game-' + sub.id, '▶', sub.game.name)); });
  }

  function setDrawer(open) {
    $('#sidebar').classList.toggle('open', open);
    $('#scrim').hidden = !open;
    $('#menuBtn').setAttribute('aria-expanded', open ? 'true' : 'false');
  }
  // The header's height changes when the subject row wraps (phones, narrow windows); sticky bars and full-height views read --hud-h.
  (function () {
    const hud = $('#hud');
    if (!hud) return;
    const sync = function () { document.documentElement.style.setProperty('--hud-h', hud.offsetHeight + 'px'); };
    if (window.ResizeObserver) new ResizeObserver(sync).observe(hud); else window.addEventListener('resize', sync);
    sync();
  })();
  $('#menuBtn').addEventListener('click', function () { setDrawer(!$('#sidebar').classList.contains('open')); });
  $('#scrim').addEventListener('click', function () { setDrawer(false); });

  /* ---------- Toasts ---------- */
  function toast(html, cls) {
    const t = h('div', { class: 'toast ' + (cls || ''), html: html });
    const box = $('#toasts'); box.appendChild(t);
    while (box.children.length > 6) box.firstChild.remove();
    setTimeout(function () { t.style.transition = 'opacity .4s'; t.style.opacity = '0'; }, 2600);
    setTimeout(function () { t.remove(); }, 3100);
  }
  PB.on(function (ev) {
    if (ev.type === 'xp' && ev.amount > 0 && ev.reason !== 'XP boost') { const dbl = PB.boostActive && PB.boostActive(); toast('<span class="tx">+' + (dbl ? 2 * ev.amount : ev.amount) + ' XP</span> ' + ev.reason + (dbl ? ' <span class="tx">⚡2×</span>' : '')); }
    if (ev.type === 'levelup') toast('<span class="tx">LV ' + ev.level + '</span> You are now ' + (/^[AEIOU]/i.test(ev.title) ? 'an ' : 'a ') + ev.title, 'badge-t');
    if (ev.type === 'quest') toast('<span class="tx">Quest</span> ' + ev.quest.text + ' <span class="tx">+' + ev.quest.xp + ' XP</span>', 'badge-t');
    if (ev.type === 'badge') toast('<span class="tx">Badge</span> ' + ev.badge.name + ' <span class="tx">+25 XP</span>', 'badge-t');
    if (ev.type === 'unlock') toast('<span class="tx">Unlocked</span> ' + PB.subject(ev.chapter.subject).name + ' · ' + ev.chapter.title, 'badge-t');
    if (ev.type === 'loot') toast('<span class="tx">' + ev.icon + '</span> ' + ev.text, 'badge-t');
    if (ev.type === 'xp' || ev.type === 'badge' || ev.type === 'levelup' || ev.type === 'gold') { renderHUD(); renderSidebar(currentActive); }
  });

  /* ---------- Problem card ---------- */
  const LEVEL_NAME = { concept: 'Concept', core: 'Core', olympiad: 'Olympiad' };
  function problemCard(p, opts) {
    opts = opts || {};
    const ch = PB.chapter(p.chapter);
    const card = h('article', { class: 'prob lv-' + p.level + (opts.compact ? ' compact' : ''), id: (opts.compact ? 'inl-' : 'prob-') + p.id });
    let selected = p.type === 'multi' ? [] : null;
    let confirming = false;
    let feedback = null;

    const top = h('div', { class: 'prob-top' });
    const body = h('div', { class: 'prob-body' });
    const q = h('div', { class: 'prob-q', html: p.q });
    body.appendChild(q);
    card.append(top, body);

    let optEls = [], input = null;
    if (p.type === 'mcq' || p.type === 'multi') {
      const box = h('div', { class: 'opts', role: p.type === 'mcq' ? 'radiogroup' : 'group' });
      p.options.forEach(function (o, i) {
        const b = h('button', { class: 'opt', type: 'button', 'aria-pressed': 'false', onclick: function () {
          if (locked()) return;
          if (p.type === 'mcq') selected = i;
          else { const k = selected.indexOf(i); if (k >= 0) selected.splice(k, 1); else selected.push(i); }
          feedback = null; update();
        } }, [h('span', { class: 'key-l', text: String.fromCharCode(65 + i) }), h('span', { html: o })]);
        optEls.push(b); box.appendChild(b);
      });
      body.appendChild(box);
      if (p.type === 'multi') body.appendChild(h('div', { class: 'input-hint', text: 'Select every correct option, then submit.' }));
    } else {
      input = h('input', { type: 'text', inputmode: 'decimal', id: 'in-' + p.id, 'aria-label': 'Your answer' + (p.unit ? ' in ' + p.unit : ''), placeholder: 'e.g. 3.2e4 or 2*pi*sqrt(2)', autocomplete: 'off' });
      input.addEventListener('keydown', function (e) { if (e.key === 'Enter') submit(); });
      const row = h('div', { class: 'num-row' }, [input, p.unit ? h('span', { class: 'unit', html: p.unit }) : null]);
      body.appendChild(row);
      body.appendChild(h('div', { class: 'input-hint', text: 'Numbers, scientific notation (3e8, 3×10^8) and arithmetic with pi, sqrt, sin, ln are accepted. Graded within ' + Math.round((p.tol != null ? p.tol : 0.02) * 100) + '%.' }));
    }
    const actions = h('div', { class: 'prob-actions' });
    const fb = h('div');
    const hintBox = h('div');
    const solBox = h('div');
    const guideBox = h('div', { class: 'guide-box' });
    body.append(actions, fb, guideBox, hintBox, solBox);

    function locked() { return !!(S().solved[p.id] || S().revealed[p.id]); }
    function submit() {
      if (locked()) return;
      let ans;
      if (p.type === 'num') ans = input.value;
      else ans = selected;
      if (ans == null || (Array.isArray(ans) && !ans.length) || ans === '') { feedback = { no: true, msg: p.type === 'num' ? 'Type a number first.' : 'Choose an option first.' }; update(); return; }
      const r = PB.check(p, ans);
      if (r.invalid) feedback = { no: true, msg: 'That is not a number I can read. Try a form like 4.9, 3.0e8 or 2*sqrt(3).' };
      else if (r.ok) feedback = { ok: true, msg: 'Correct. +' + r.pts + ' XP' + (r.clean ? ' (first try, no hints)' : '') };
      else feedback = { no: true, msg: 'Not quite. This problem is now worth ' + PB.available(p) + ' points. Check your work or take a hint.' };
      update();
      if (opts.onChange) opts.onChange();
    }

    function update() {
      const st = PB.status(p);
      const solved = S().solved[p.id];
      top.innerHTML = '';
      appendAll(top,
        h('span', { class: 'prob-id', text: ch.num + '.' + p.num }),
        h('span', { class: 'prob-title', text: p.title || '' }),
        h('span', { class: 'chip ' + p.level, text: LEVEL_NAME[p.level] }),
        PB.isDaily(p) ? h('span', { class: 'chip', style: 'color:var(--points)', text: 'Daily ×2' }) : null,
        h('span', { class: 'spacer' }),
        st === 'solved' ? h('span', { class: 'prob-status solved', text: '✓ Solved' }) : st === 'revealed' ? h('span', { class: 'prob-status revealed', text: 'Solution viewed' }) : null,
        h('span', { class: 'pts', text: solved ? '+' + solved.pts : st === 'revealed' ? '0' : (PB.available(p) + ' pts') })
      );
      if (opts.showChapter) top.insertBefore(h('a', { class: 'prob-id', href: '#ch-' + ch.id + '--problems', text: PB.subject(ch.subject).name + ' · ' + ch.title }), top.children[1]);

      optEls.forEach(function (b, i) {
        const isSel = p.type === 'mcq' ? selected === i : selected.indexOf(i) >= 0;
        b.classList.toggle('sel', isSel && !locked());
        b.setAttribute('aria-pressed', isSel ? 'true' : 'false');
        const correct = p.type === 'mcq' ? p.answer === i : p.answer.indexOf(i) >= 0;
        b.classList.toggle('right', locked() && correct);
        b.classList.toggle('wrong', locked() && isSel && !correct);
        b.disabled = locked();
      });
      if (input) { input.disabled = locked(); if (locked() && !input.value) input.placeholder = 'Answer: ' + PB.fmt(p.answer, 4); }

      actions.innerHTML = '';
      if (!locked()) {
        actions.appendChild(h('button', { class: 'btn primary', type: 'button', text: 'Submit', onclick: submit }));
        const used = S().hints[p.id] || 0, total = (p.hints || []).length;
        if (used < total) actions.appendChild(h('button', { class: 'btn', type: 'button', text: 'Hint ' + (used + 1) + ' of ' + total + ' (−25%)', onclick: function () { PB.useHint(p); update(); if (opts.onChange) opts.onChange(); } }));
        if (PB.openGuide && !guideBox.childElementCount) actions.appendChild(h('button', { class: 'btn guide-btn', type: 'button', title: 'Walk through the problem one question at a time (worth up to 70% of the points)', text: '🧭 Guide me step by step', onclick: function () { PB.openGuide(p, guideBox, function () { update(); if (opts.onChange) opts.onChange(); }); update(); } }));
        actions.appendChild(h('button', { class: 'btn ghost warn', type: 'button', text: 'Show solution', onclick: function () { confirming = true; update(); } }));
        actions.appendChild(h('span', { class: 'avail', text: 'Worth ' + PB.available(p) + ' of ' + p.points * (PB.isDaily(p) ? 2 : 1) + ' points now' }));
      }
      fb.innerHTML = '';
      if (feedback) fb.appendChild(h('div', { class: 'feedback ' + (feedback.ok ? 'ok' : 'no'), text: feedback.msg }));
      if (confirming && !locked()) {
        fb.appendChild(h('div', { class: 'confirm' }, [
          h('span', { text: 'Viewing the solution forfeits this problem\u2019s points. Continue?' }),
          h('button', { class: 'btn small warn', type: 'button', text: 'Show it', onclick: function () { confirming = false; PB.reveal(p); update(); if (opts.onChange) opts.onChange(); } }),
          h('button', { class: 'btn small', type: 'button', text: 'Keep trying', onclick: function () { confirming = false; update(); } })
        ]));
      }
      const usedH = locked() ? (p.hints || []).length : (S().hints[p.id] || 0);
      if (hintBox.childElementCount !== usedH) {
        hintBox.innerHTML = '';
        for (let i = 0; i < usedH; i++) hintBox.appendChild(h('div', { class: 'hint', html: '<b>Hint ' + (i + 1) + '</b>' + p.hints[i] }));
        typeset(hintBox);
      }
      if (locked() && !solBox.childElementCount) {
        const ans = p.type === 'num' ? 'Answer: ' + PB.fmt(p.answer, 4) + (p.unit ? ' ' + p.unit : '') :
          'Answer: ' + (p.type === 'mcq' ? String.fromCharCode(65 + p.answer) : p.answer.map(function (i) { return String.fromCharCode(65 + i); }).join(', '));
        solBox.appendChild(h('div', { class: 'solution', html: '<b>Solution</b><p><strong>' + ans + '</strong></p>' + p.solution }));
        typeset(solBox);
      }
    }
    update();
    typeset(q); optEls.forEach(typeset);
    return card;
  }

  /* ---------- Labs ---------- */
  let activeLabs = [];
  function destroyLabs() { activeLabs.forEach(function (fn) { try { fn(); } catch (e) {} }); activeLabs = []; }
  function cssVar(name) { return getComputedStyle(document.documentElement).getPropertyValue(name).trim(); }
  let colorCache = null;
  PB.on(function (ev) { if (ev.type === 'theme') colorCache = null; });
  PB.colors = function () {
    if (colorCache) return colorCache;
    return (colorCache = {
      ink: cssVar('--ink'), ink2: cssVar('--ink-2'), ink3: cssVar('--ink-3'), line: cssVar('--line'), surface: cssVar('--surface'),
      surface2: cssVar('--surface-2'), accent: cssVar('--accent'), points: cssVar('--points'), good: cssVar('--good'), bad: cssVar('--bad'),
      teal: cssVar('--lvl-concept'), rust: cssVar('--lvl-olympiad'), paper: cssVar('--paper'), dark: isDark()
    });
  };
  function mountLab(ch, lab) {
    const wrap = h('section', { class: 'lab' + (lab.figure ? ' figure' : '') });
    if (lab.figure) wrap.appendChild(h('div', { class: 'fig-head' }, [h('span', { class: 'fig-tag', text: 'Figure' }), h('b', { html: lab.title || '' }), h('span', { class: 'fig-cap', html: lab.desc || '' })]));
    else wrap.appendChild(h('div', { class: 'lab-head' }, [h('div', { class: 'eyebrow', text: 'Lab' }), h('h2', { text: lab.title }), h('p', { html: lab.desc || '' })]));
    const stage = h('div', { class: 'lab-stage' });
    const controls = h('div', { class: 'lab-controls' });
    wrap.appendChild(h('div', { class: 'lab-body' }, [stage, controls]));
    if (lab.tasks && lab.tasks.length && !lab.figure) {
      const ul = h('ul');
      lab.tasks.forEach(function (t) { ul.appendChild(h('li', { html: t })); });
      wrap.appendChild(h('div', { class: 'lab-tasks' }, [h('h3', { text: 'Try this' }), ul]));
    }
    const cleanups = [];
    let rafId = null, loops = [], last = null, visible = true;
    const api = {
      stage: stage, controls: controls,
      colors: PB.colors,
      canvas: function (aspect, minH) {
        const c = h('canvas');
        stage.appendChild(c);
        const ctx = c.getContext('2d');
        const obj = { el: c, ctx: ctx, w: 0, h: 0, aspect: aspect || 0.6, onResize: null };
        // Keep a copy of a slow static layer and paint it back each frame. A canvas-to-canvas copy stays on the
        // GPU, unlike getImageData/putImageData, which forces a slow read back from the graphics card.
        let snapC = null;
        obj.snap = function () { snapC = snapC || document.createElement('canvas'); snapC.width = c.width; snapC.height = c.height; snapC.getContext('2d').drawImage(c, 0, 0); return snapC; };
        obj.paste = function () { if (!snapC || snapC.width !== c.width || snapC.height !== c.height) return false; ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, c.width, c.height); ctx.drawImage(snapC, 0, 0); ctx.restore(); return true; };
        function size() {
          const w = stage.clientWidth || 600;
          const hh = Math.max(minH || 260, Math.round(w * obj.aspect));
          const dpr = window.devicePixelRatio || 1;
          c.width = Math.round(w * dpr); c.height = Math.round(hh * dpr);
          c.style.height = hh + 'px';
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          obj.w = w; obj.h = hh;
          if (obj.onResize) obj.onResize();
        }
        size();
        const ro = new ResizeObserver(function () { if (Math.abs((stage.clientWidth || 0) - obj.w) > 1) size(); });
        ro.observe(stage);
        cleanups.push(function () { ro.disconnect(); });
        return obj;
      },
      slider: function (o) {
        const id = 'lab-' + ch.id + '-' + (lab.id ? lab.id + '-' : '') + o.id;
        const out = h('output', { for: id });
        const inp = h('input', { type: 'range', id: id, min: o.min, max: o.max, step: o.step || (o.max - o.min) / 100, value: o.value });
        const fmt = o.format || function (v) { return PB.fmt(v, 3) + (o.unit ? ' ' + o.unit : ''); };
        const ctl = h('div', { class: 'ctl' }, [h('label', { for: id }, [h('span', { html: o.label }), out]), inp]);
        const s = { get value() { return parseFloat(inp.value); }, set value(v) { inp.value = v; out.textContent = fmt(parseFloat(inp.value)); } };
        out.textContent = fmt(parseFloat(inp.value));
        inp.addEventListener('input', function () { out.textContent = fmt(parseFloat(inp.value)); if (o.onChange) o.onChange(parseFloat(inp.value)); });
        controls.appendChild(ctl);
        return s;
      },
      select: function (o) {
        const id = 'lab-' + ch.id + '-' + o.id;
        const sel = h('select', { id: id });
        o.options.forEach(function (op) { sel.appendChild(h('option', { value: op[0], text: op[1] })); });
        sel.value = o.value;
        sel.addEventListener('change', function () { if (o.onChange) o.onChange(sel.value); });
        controls.appendChild(h('div', { class: 'ctl' }, [h('label', { for: id }, [h('span', { html: o.label })]), sel]));
        return { get value() { return sel.value; } };
      },
      check: function (o) {
        const id = 'lab-' + ch.id + '-' + o.id;
        const inp = h('input', { type: 'checkbox', id: id });
        inp.checked = !!o.value;
        inp.addEventListener('change', function () { if (o.onChange) o.onChange(inp.checked); });
        controls.appendChild(h('label', { class: 'ctl-check', for: id }, [inp, h('span', { html: o.label })]));
        return { get value() { return inp.checked; } };
      },
      buttons: function (list) {
        const row = h('div', { class: 'ctl-btns' });
        list.forEach(function (b) { row.appendChild(h('button', { class: 'btn small' + (b.primary ? ' primary' : ''), type: 'button', text: b.label, onclick: b.onClick })); });
        controls.appendChild(row);
        return row;
      },
      readout: function () {
        const box = h('div', { class: 'readout', 'aria-live': 'off' });
        controls.appendChild(box);
        return function (rows) {
          box.innerHTML = '';
          rows.forEach(function (r) { box.appendChild(h('div', {}, [h('span', { html: r[0] }), h('b', { html: r[1] })])); });
        };
      },
      loop: function (fn) {
        loops.push(fn);
        if (rafId == null) {
          const tick = function (t) {
            rafId = requestAnimationFrame(tick);
            if (!visible) { last = t; return; }
            let dt = last == null ? 0.016 : (t - last) / 1000;
            last = t;
            dt = Math.min(dt, 0.05);
            loops.forEach(function (f) { f(dt); });
          };
          rafId = requestAnimationFrame(tick);
        }
      },
      onDestroy: function (fn) { cleanups.push(fn); }
    };
    const io = new IntersectionObserver(function (es) { visible = es[0].isIntersecting; });
    io.observe(stage);
    const mark = function () { if (!lab.figure && PB.markLab(ch.id)) {} wrap.removeEventListener('pointerdown', mark); wrap.removeEventListener('input', mark); };
    wrap.addEventListener('pointerdown', mark);
    wrap.addEventListener('input', mark);
    activeLabs.push(function () { if (rafId != null) cancelAnimationFrame(rafId); io.disconnect(); cleanups.forEach(function (f) { f(); }); });
    return { el: wrap, start: function () {
      const sim = PB.sims[lab.sim];
      if (!sim) { stage.appendChild(h('p', { class: 'empty', text: 'This lab failed to load.' })); return; }
      try { sim(api, lab.params || {}); } catch (e) { console.error(e); stage.appendChild(h('p', { class: 'empty', text: 'This lab hit an error: ' + e.message })); }
      typeset(wrap);
    } };
  }

  /* ---------- Views ---------- */
  let currentActive = 'home';
  function setView(nodes, active) {
    destroyLabs();
    currentActive = active;
    pctCache = null;
    main.innerHTML = '';
    nodes.forEach(function (n) { if (n) main.appendChild(n); });
    renderSidebar(active);
    renderSubjectTabs();
    setDrawer(false);
  }

  function chapterGrid(chs) {
    const grid = h('div', { class: 'ch-grid' });
    chs.forEach(function (c) {
      const st = PB.chapterStats(c), open = !PB.isUnlocked || PB.isUnlocked(c), passed = PB.isPassed && PB.isPassed(c);
      const miss = open ? [] : PB.missingPrereqs(c);
      const card = h('a', { class: 'ch-card' + (open ? '' : ' locked') + (passed ? ' passed' : ''), href: '#ch-' + c.id }, [
        h('div', { class: 'num', text: 'Chapter ' + c.num + (passed ? ' · passed ✓' : '') }),
        open ? ring(st.progress, 42) : h('span', { class: 'lock-ring', text: '🔒' }),
        h('h3', { text: c.title }),
        open ? h('div', { class: 'meta' }, [stars(st.stars), h('span', { text: st.solved + '/' + st.total + ' solved' }), h('span', { text: st.earned + ' pts' })])
          : h('div', { class: 'meta' }, [h('span', { text: 'Needs: ' + miss.map(function (m) { return (m.subject !== c.subject ? PB.subject(m.subject).name + ' · ' : '') + m.title; }).join(', ') })])
      ]);
      if (open && PB.cardBadge) PB.cardBadge(c, card);
      grid.appendChild(card);
    });
    return grid;
  }
  function subjectStats(sid) {
    const chs = PB.chaptersOf(sid);
    let units = 0, done = 0, probs = 0, solved = 0;
    chs.forEach(function (c) { const st = PB.chapterStats(c); units += st.total + st.sections; done += st.solved + st.read; probs += st.total; solved += st.solved; });
    return { chapters: chs.length, progress: units ? done / units : 0, problems: probs, solved: solved, labs: chs.reduce(function (a, c) { return a + (c.labs || []).length; }, 0) };
  }

  function viewHome() {
    if (PB.views && PB.views.home) return PB.views.home();
    if (PB.syncGames) PB.syncGames();
    const L = PB.levelInfo();
    const all = PB.allProblems();
    const solvedN = Object.keys(S().solved).length;
    const cont = S().lastChapter && PB.chapter(S().lastChapter) ? PB.chapter(S().lastChapter) : PB.chapters[0];
    const nBadges = Object.keys(S().badges).length;
    const wrap = h('div', { class: 'wrap-wide' });

    const hero = h('section', { class: 'home-hero' }, [
      h('div', {}, [
        h('div', { class: 'eyebrow', text: PB.SUBJECTS.length + ' subjects · ' + PB.chapters.length + ' chapters · ' + all.length + ' scored problems · ' + PB.chapters.reduce(function (a, c) { return a + (c.labs || []).length; }, 0) + ' labs · 3 games' }),
        h('h1', { text: 'Learn the idea. Run the lab. Earn the points.', style: 'margin-top:10px' }),
        h('p', { class: 'lede', html: 'Mathematics, physics, chemistry, biology, astronomy and computing in one place, each taught chapter by chapter with interactive labs and scored problems that climb to olympiad level. Each science comes with a game where your knowledge pays off, and everything feeds one level, one streak and one set of badges.' }),
        h('div', { class: 'hero-cta' }, [
          h('a', { class: 'btn primary', href: '#ch-' + cont.id, text: (S().lastChapter ? 'Continue: ' : 'Start: ') + PB.subject(cont.subject).name + ' ' + cont.num + '. ' + cont.title }),
          h('a', { class: 'btn', href: '#gym', text: 'Practice gym' }),
          h('a', { class: 'btn', href: '#arena', text: 'Problem arena' }),
          h('a', { class: 'btn ghost', href: '#formulas', text: 'Formula sheet' })
        ])
      ]),
      h('a', { class: 'profile-card', href: '#profile', style: 'text-decoration:none;color:inherit' }, [
        h('div', { class: 'big-level' }, [h('span', { class: 'n', text: L.level }), h('span', {}, [h('div', { class: 'eyebrow', text: 'Level' }), h('div', { class: 't', text: L.title })])]),
        h('div', { class: 'xpbar lg', html: '<span style="width:' + Math.round(L.frac * 100) + '%"></span>' }),
        h('div', { class: 'hud-xp', text: S().xp + ' XP' + (L.next ? ' · ' + (L.next - S().xp) + ' to level ' + (L.level + 1) : ' · top level') }),
        h('div', { class: 'stat-row' }, [
          h('div', { class: 'stat' }, [h('b', { text: solvedN + '/' + all.length }), h('span', { text: 'solved' })]),
          h('div', { class: 'stat' }, [h('b', { html: PB.streakAlive() + 'd' }), h('span', { text: 'streak' })]),
          h('div', { class: 'stat' }, [h('b', { text: nBadges + '/' + PB.BADGES.length }), h('span', { text: 'badges' })])
        ])
      ])
    ]);
    wrap.appendChild(hero);
    if (PB.homeTop) PB.homeTop(wrap);

    wrap.appendChild(h('div', { class: 'section-head' }, [h('h2', { text: 'Subjects' }), h('p', { text: 'Rings show reading plus problems completed.' })]));
    const sg = h('div', { class: 'subj-grid' });
    PB.SUBJECTS.forEach(function (sub) {
      const st = subjectStats(sub.id);
      sg.appendChild(h('div', { class: 'subj-card subj-' + sub.id }, [
        h('a', { class: 'subj-main', href: '#' + sub.id }, [
          h('span', { class: 'subj-badge', text: sub.mark }),
          h('div', {}, [h('h3', { text: sub.name }), h('p', { text: st.chapters + ' chapters · ' + st.labs + ' labs · ' + st.solved + '/' + st.problems + ' solved' })]),
          ring(st.progress, 42)
        ]),
        sub.game ? h('a', { class: 'subj-game', href: '#game-' + sub.id, html: '▶ Play <strong>' + sub.game.name + '</strong>' }) : h('a', { class: 'subj-game', href: '#solver', html: '∑ Open the <strong>Equation board</strong>' })
      ]));
    });
    wrap.appendChild(sg);

    const dp = PB.dailyProblem();
    if (dp) {
      const dch = PB.chapter(dp.chapter);
      const done = S().solved[dp.id];
      wrap.appendChild(h('section', { class: 'daily' }, [
        h('div', { class: 'daily-badge', html: '<b>×2</b>points' }),
        h('div', {}, [h('div', { class: 'eyebrow', text: "Today's challenge · " + PB.subject(dch.subject).name }), h('h3', { text: dch.num + '.' + dp.num + '  ' + (dp.title || 'Problem') }), h('p', { text: done ? 'Solved today. A new challenge appears tomorrow.' : dch.title + ' · ' + LEVEL_NAME[dp.level] + ' · ' + dp.points * 2 + ' points while it lasts.' })]),
        h('a', { class: 'btn ' + (done ? '' : 'primary'), href: '#ch-' + dch.id + '--problems', 'data-focus': dp.id, text: done ? 'Review' : 'Take it on', onclick: function () { pendingFocus = dp.id; } })
      ]));
    }

    if (PB.homeExtras) PB.homeExtras(wrap);
    wrap.appendChild(h('div', { class: 'section-head' }, [h('h2', { text: 'How scoring works' })]));
    const tbl = h('div', { class: 'table-wrap' });
    tbl.innerHTML = '<table class="prose" style="font-size:14px;margin:0;width:100%"><thead><tr><th>Tier</th><th>Base points</th><th>What it tests</th></tr></thead><tbody>' +
      '<tr><td><span class="chip concept">Concept</span></td><td><span class="pts">10</span></td><td>Do you understand the idea? Quick multiple choice.</td></tr>' +
      '<tr><td><span class="chip core">Core</span></td><td><span class="pts">20</span></td><td>Textbook-standard problems.</td></tr>' +
      '<tr><td><span class="chip olympiad">Olympiad</span></td><td><span class="pts">40</span></td><td>Multi-step problems in the style of national and international olympiads.</td></tr>' +
      '</tbody></table><p style="color:var(--ink-2);font-size:13.5px;margin:10px 0 0">Each hint costs 25% of the base points. A wrong numerical answer costs 15%, a wrong multiple-choice answer 34%. A problem never drops below 20% while you keep trying. Viewing the solution forfeits the problem. The daily challenge pays double, every badge adds 25 XP, and each section read or lab explored adds 5 XP. Three daily quests pay bonus XP, the practice gym pays for streaks of correct drills (combo multiplier up to ×3), and correct answers in the games’ quiz schools earn 2 XP each.</p>';
    wrap.appendChild(tbl);
    setView([wrap], 'home');
  }

  function viewSubject(sid) {
    const sub = PB.subject(sid);
    S().subject = sid; PB.save();
    if (PB.syncGames) PB.syncGames();
    const st = subjectStats(sid);
    const wrap = h('div', { class: 'wrap-wide' });
    wrap.appendChild(h('header', { class: 'subj-head subj-' + sid }, [
      h('span', { class: 'subj-badge lg', text: sub.mark }),
      h('div', {}, [
        h('div', { class: 'eyebrow', text: st.chapters + ' chapters · ' + st.labs + ' labs · ' + st.problems + ' scored problems' }),
        h('h1', { text: sub.name }),
        h('p', { class: 'lede', text: sub.blurb })
      ]),
      ring(st.progress, 64)
    ]));
    if (PB.subjectHeadExtras) PB.subjectHeadExtras(sid, wrap);
    if (sub.game && PB.gameCard) wrap.appendChild(PB.gameCard(sub));
    if (!st.chapters) wrap.appendChild(h('p', { class: 'empty', text: 'Chapters for this subject are on their way.' }));
    sub.parts.forEach(function (part) {
      const chs = PB.chaptersOf(sid).filter(function (c) { return c.part === part; });
      if (!chs.length) return;
      wrap.appendChild(h('div', { class: 'part-label', text: part }));
      wrap.appendChild(chapterGrid(chs));
    });
    setView([wrap], sid);
    window.scrollTo(0, 0);
  }

  let pendingFocus = null;
  function viewChapter(id, tab) {
    const ch = PB.chapter(id);
    if (!ch) return viewHome();
    S().subject = ch.subject;
    if (PB.isUnlocked && !PB.isUnlocked(ch)) { const lv = PB.lockView(ch); setView([lv], ch.id); typeset(lv); window.scrollTo(0, 0); return; }
    S().lastChapter = ch.id; PB.save();
    tab = tab || 'learn';
    const wrap = h('div', { class: 'wrap' });
    const st = PB.chapterStats(ch);
    const head = h('header', { class: 'ch-head subj-' + ch.subject }, [
      h('div', { class: 'ch-art', 'aria-hidden': 'true', text: PB.subject(ch.subject).glyph || PB.subject(ch.subject).mark }),
      h('div', { class: 'eyebrow', html: (PB.bookOf ? '<a href="#book-' + ch.book + '">' + PB.bookOf(ch).icon + ' ' + ch.part + '</a> · Module ' + ch.module + ' of ' + PB.bookOf(ch).chapters.length + ' · ' + PB.subject(ch.subject).name : '<a href="#' + ch.subject + '">' + PB.subject(ch.subject).name + '</a> · Chapter ' + ch.num + ' · ' + ch.part) }),
      h('h1', { text: ch.title }),
      h('p', { class: 'lede', html: ch.subtitle }),
      h('div', { class: 'ch-progress' }, [
        stars(st.stars),
        h('span', { text: st.read + '/' + st.sections + ' sections read' }),
        h('span', { text: st.solved + '/' + st.total + ' problems solved' }),
        h('span', { class: 'pts', text: st.earned + ' / ' + st.possible + ' pts' })
      ])
    ]);
    if (PB.chapterHeadExtras) PB.chapterHeadExtras(ch, head);
    wrap.appendChild(head);
    const tabs = h('nav', { class: 'tabs', 'aria-label': 'Chapter sections' });
    [['learn', 'Learn', st.sections], ['lab', 'Lab', (ch.labs || []).length], ['problems', 'Problems', st.total], ['formulas', ch.subject === 'computing' ? 'Cheat sheet' : 'Formulas', (ch.formulas || []).length]].forEach(function (t) {
      tabs.appendChild(h('a', { class: 'tab' + (tab === t[0] ? ' active' : ''), href: '#ch-' + ch.id + (t[0] === 'learn' ? '' : '--' + t[0]) }, [t[1], h('span', { class: 'count', text: String(t[2]) })]));
    });
    wrap.appendChild(tabs);
    const content = h('div');
    wrap.appendChild(content);
    const labStarts = [];

    if (tab === 'learn') {
      if (PB.chapterIntro) PB.chapterIntro(ch, content);
      if (ch.goals && ch.goals.length) {
        const toc = h('div', { class: 'toc' }, [h('div', { class: 'eyebrow', text: 'In this chapter' })]);
        const ol = h('ol');
        ch.sections.forEach(function (s, i) {
          const done = S().read[ch.id + ':' + i];
          ol.appendChild(h('li', {}, [h('a', { href: '#ch-' + ch.id, onclick: function (e) { e.preventDefault(); const t = document.getElementById('sec-' + i); if (t) t.scrollIntoView({ behavior: 'smooth' }); }, html: s.title }), done ? h('span', { class: 'done', text: '✓ read' }) : null]));
        });
        toc.appendChild(ol);
        toc.appendChild(h('p', { style: 'margin:10px 0 0;font-size:14px;color:var(--ink-2)', html: '<strong>Goals:</strong> ' + ch.goals.join(' · ') }));
        content.appendChild(toc);
      }
      ch.sections.forEach(function (s, i) {
        const sec = h('section', { class: 'section prose' });
        sec.appendChild(h('h2', { id: 'sec-' + i, html: '<span class="sec-num">' + ch.num + '.' + (i + 1) + '</span><span>' + s.title + '</span>' }));
        sec.appendChild(h('div', { html: s.html }));
        if (PB.enhanceSection) PB.enhanceSection(ch, i, sec, labStarts);
        const done = !!S().read[ch.id + ':' + i];
        const btn = h('button', { class: 'btn small' + (done ? ' done' : ''), type: 'button', text: done ? '✓ Read' : 'Mark as read (+5 XP)', onclick: function () {
          if (PB.markRead(ch.id, i)) { btn.className = 'btn small done'; btn.textContent = '✓ Read'; }
        } });
        sec.appendChild(h('div', { class: 'read-row' }, [btn]));
        content.appendChild(sec);
      });
      content.appendChild(h('div', { class: 'hero-cta' }, [
        h('a', { class: 'btn primary', href: '#ch-' + ch.id + '--problems', text: 'Go to the problems' }),
        (ch.labs || []).length ? h('a', { class: 'btn', href: '#ch-' + ch.id + '--lab', text: 'Open the lab' }) : null
      ]));
    } else if (tab === 'lab') {
      (ch.labs || []).forEach(function (lab) { const m = mountLab(ch, lab); content.appendChild(m.el); labStarts.push(m.start); });
      if (!(ch.labs || []).length) content.appendChild(h('p', { class: 'empty', text: 'No lab in this chapter.' }));
      if (PB.labTabExtras) PB.labTabExtras(ch, content);
    } else if (tab === 'problems') {
      const end = PB.endProblems ? PB.endProblems(ch) : ch.problems;
      const endSolved = end.filter(function (p) { return S().solved[p.id]; }).length;
      content.appendChild(h('div', { class: 'section-head', style: 'margin-top:8px' }, [h('h2', { text: 'End-of-chapter problems' }), h('p', { text: endSolved + ' of ' + end.length + ' solved · the hardest problems, drawing on the whole chapter' })]));
      const list = h('div', { class: 'prob-list' });
      end.forEach(function (p) { list.appendChild(problemCard(p, { onChange: function () { renderSidebar(ch.id); } })); });
      content.appendChild(list);
      const place = PB.checkPlacement ? PB.checkPlacement(ch) : [];
      const inText = place.reduce(function (a, l) { return a + l.length; }, 0);
      if (inText) {
        const box = h('section', { class: 'in-text-index' }, [h('h3', { text: 'Practice in the text' }), h('p')]);
        box.lastChild.textContent = inText + ' more problems sit inside the sections they practise' + (PB.isPassed(ch) ? '.' : '; passing the chapter needs ' + PB.passNeeds(ch).join(' and ') + '.');
        const ol = h('ol');
        place.forEach(function (l, i) {
          if (!l.length) return;
          const done = l.filter(function (p) { return S().solved[p.id]; }).length;
          ol.appendChild(h('li', { value: String(i + 1) }, [h('a', { href: '#ch-' + ch.id, onclick: function () { PB.pendingSection = i; }, html: ch.sections[i].title }), h('small', { text: ' · ' + done + ' / ' + l.length + ' solved · ' + ['concept', 'core', 'olympiad'].map(function (lv) { const k = l.filter(function (p) { return p.level === lv; }).length; return k ? k + ' ' + lv : ''; }).filter(Boolean).join(', ') })]));
        });
        box.appendChild(ol);
        content.appendChild(box);
      }
    } else if (tab === 'formulas') {
      content.appendChild(formulaBlock(ch, false));
    }

    const sibs = PB.chaptersOf(ch.subject), i = sibs.indexOf(ch);
    const prev = sibs[i - 1], next = sibs[i + 1];
    wrap.appendChild(h('nav', { class: 'ch-nav', 'aria-label': 'Previous and next chapter' }, [
      prev ? h('a', { href: '#ch-' + prev.id }, [h('small', { text: '← Chapter ' + prev.num }), prev.title]) : null,
      next ? h('a', { class: 'next', href: '#ch-' + next.id }, [h('small', { text: 'Chapter ' + next.num + ' →' }), next.title]) : null
    ]));
    setView([wrap], ch.id);
    labStarts.forEach(function (f) { f(); });
    typeset(content); typeset(head);
    if (pendingFocus) {
      const el = document.getElementById('prob-' + pendingFocus);
      pendingFocus = null;
      if (el) setTimeout(function () { el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 60);
    } else if (PB.pendingSection != null && tab === 'learn') {
      const sid = 'sec-' + PB.pendingSection; PB.pendingSection = null;
      setTimeout(function () { const el = document.getElementById(sid); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 80);
    } else window.scrollTo(0, 0);
  }

  function formulaBlock(ch, withTitle) {
    const b = h('section', { class: 'formula-block' });
    if (withTitle) b.appendChild(h('h3', {}, [h('span', { class: 'prob-id', text: String(ch.num).padStart(2, '0') }), h('a', { href: '#ch-' + ch.id, text: ch.title })]));
    const list = h('div', { class: 'formula-list' });
    (ch.formulas || []).forEach(function (f) {
      if (f[2]) { const pre = h('pre', { class: 'm code-m', 'data-lang': f[2], text: f[1] }); list.appendChild(h('div', { class: 'formula' }, [h('span', { html: f[0] }), pre])); }
      else list.appendChild(h('div', { class: 'formula' }, [h('span', { html: f[0] }), h('div', { class: 'm', html: '$' + f[1] + '$' })]));
    });
    b.appendChild(list);
    return b;
  }

  function viewFormulas() {
    const wrap = h('div', { class: 'wrap-wide' }, [
      h('div', { class: 'eyebrow', text: 'Reference' }), h('h1', { text: 'Formula sheet', style: 'font-size:34px;margin-top:6px' }),
      h('p', { class: 'lede', text: 'Every key result in the book, one block per chapter. Knowing where a formula comes from matters more than memorising it: each one is derived in its chapter.' }),
      h('div', { class: 'hero-cta' }, PB.SUBJECTS.map(function (sub) { return h('a', { class: 'btn small', href: '#formulas', text: sub.name, onclick: function (e) { e.preventDefault(); const t = document.getElementById('f-' + sub.id); if (t) t.scrollIntoView({ behavior: 'smooth' }); } }); }))
    ]);
    const consts = h('section', { class: 'formula-block', style: 'margin-top:22px' }, [h('h3', { text: 'Constants used in this book' })]);
    const cl = h('div', { class: 'formula-list' });
    [['Gravitational field at Earth\u2019s surface', 'g = 9.8\\ \\mathrm{m\\,s^{-2}}'], ['Gravitational constant', 'G = 6.674\\times10^{-11}\\ \\mathrm{N\\,m^2\\,kg^{-2}}'], ['Speed of light', 'c = 2.998\\times10^{8}\\ \\mathrm{m/s}'],
      ['Elementary charge', 'e = 1.602\\times10^{-19}\\ \\mathrm{C}'], ['Electron mass', 'm_e = 9.109\\times10^{-31}\\ \\mathrm{kg}'], ['Proton mass', 'm_p = 1.673\\times10^{-27}\\ \\mathrm{kg}'],
      ['Planck constant', 'h = 6.626\\times10^{-34}\\ \\mathrm{J\\,s}'], ['Boltzmann constant', 'k_B = 1.381\\times10^{-23}\\ \\mathrm{J/K}'], ['Avogadro constant', 'N_A = 6.022\\times10^{23}\\ \\mathrm{mol^{-1}}'],
      ['Gas constant', 'R = 8.314\\ \\mathrm{J\\,mol^{-1}K^{-1}}'], ['Coulomb constant', 'k = \\tfrac{1}{4\\pi\\varepsilon_0} = 8.988\\times10^{9}\\ \\mathrm{N\\,m^2C^{-2}}'], ['Vacuum permittivity', '\\varepsilon_0 = 8.854\\times10^{-12}\\ \\mathrm{F/m}'],
      ['Vacuum permeability', '\\mu_0 = 4\\pi\\times10^{-7}\\ \\mathrm{T\\,m/A}'], ['Stefan–Boltzmann', '\\sigma = 5.670\\times10^{-8}\\ \\mathrm{W\\,m^{-2}K^{-4}}'], ['Electron-volt', '1\\ \\mathrm{eV} = 1.602\\times10^{-19}\\ \\mathrm{J}'],
      ['Atomic mass unit', '1\\ \\mathrm{u} = 931.5\\ \\mathrm{MeV}/c^2'], ['Earth', 'M_E = 5.97\\times10^{24}\\ \\mathrm{kg},\\ R_E = 6.37\\times10^{6}\\ \\mathrm{m}'], ['hc', 'hc = 1240\\ \\mathrm{eV\\,nm}']
    ].forEach(function (f) { cl.appendChild(h('div', { class: 'formula' }, [h('span', { text: f[0] }), h('div', { class: 'm', html: '$' + f[1] + '$' })])); });
    consts.appendChild(cl);
    wrap.appendChild(consts);
    PB.SUBJECTS.forEach(function (sub) {
      const chs = PB.chaptersOf(sub.id);
      if (!chs.length) return;
      wrap.appendChild(h('h2', { class: 'formula-subject', id: 'f-' + sub.id, text: sub.name }));
      chs.forEach(function (c) { wrap.appendChild(formulaBlock(c, true)); });
    });
    setView([wrap], 'formulas');
    typeset(wrap);
    window.scrollTo(0, 0);
  }

  const arenaState = { subject: 'all', level: 'all', status: 'all', chapter: 'all', shown: 12 };
  function viewArena() {
    const wrap = h('div', { class: 'wrap' }, [
      h('div', { class: 'eyebrow', text: 'Every problem in one place' }), h('h1', { text: 'Problem arena', style: 'font-size:34px;margin-top:6px' }),
      h('p', { class: 'lede', text: 'Filter by tier, chapter or status and work through problems in any order. Olympiad problems are where the real points are.' })
    ]);
    const filters = h('div', { class: 'prob-filters', style: 'margin-top:20px' });
    function seg(key, opts) {
      const s = h('div', { class: 'seg', role: 'group' });
      opts.forEach(function (o) { s.appendChild(h('button', { type: 'button', class: arenaState[key] === o[0] ? 'on' : '', 'aria-pressed': arenaState[key] === o[0] ? 'true' : 'false', text: o[1], onclick: function () { arenaState[key] = o[0]; arenaState.shown = 12; viewArena(); } })); });
      return s;
    }
    filters.appendChild(seg('subject', [['all', 'All sciences']].concat(PB.SUBJECTS.map(function (x) { return [x.id, x.name]; }))));
    filters.appendChild(seg('level', [['all', 'All tiers'], ['concept', 'Concept'], ['core', 'Core'], ['olympiad', 'Olympiad']]));
    filters.appendChild(seg('status', [['all', 'Any status'], ['open', 'Unsolved'], ['solved', 'Solved']]));
    const sel = h('select', { class: 'filter-select', id: 'arena-chapter', 'aria-label': 'Chapter', onchange: function () { arenaState.chapter = sel.value; arenaState.shown = 12; viewArena(); } });
    sel.appendChild(h('option', { value: 'all', text: 'All chapters' }));
    PB.chapters.forEach(function (c) { if (arenaState.subject === 'all' || c.subject === arenaState.subject) sel.appendChild(h('option', { value: c.id, text: PB.subject(c.subject).name + ' ' + c.num + '. ' + c.title })); });
    if (arenaState.chapter !== 'all' && arenaState.subject !== 'all' && PB.chapter(arenaState.chapter).subject !== arenaState.subject) arenaState.chapter = 'all';
    sel.value = arenaState.chapter;
    filters.appendChild(sel);
    wrap.appendChild(filters);
    const ps = PB.allProblems().filter(function (p) {
      if (arenaState.subject !== 'all' && PB.chapter(p.chapter).subject !== arenaState.subject) return false;
      if (arenaState.level !== 'all' && p.level !== arenaState.level) return false;
      if (arenaState.chapter !== 'all' && p.chapter !== arenaState.chapter) return false;
      if (PB.isUnlocked && !PB.isUnlocked(PB.chapter(p.chapter))) return false;
      const st = PB.status(p);
      if (arenaState.status === 'open' && (st === 'solved' || st === 'revealed')) return false;
      if (arenaState.status === 'solved' && st !== 'solved') return false;
      return true;
    });
    const pts = ps.reduce(function (a, p) { return a + (S().solved[p.id] ? 0 : (S().revealed[p.id] ? 0 : PB.available(p))); }, 0);
    wrap.appendChild(h('p', { style: 'color:var(--ink-2);font-size:14px;margin:0 0 14px', text: ps.length + ' problems match · ' + pts + ' points still on the table' }));
    const list = h('div', { class: 'prob-list' });
    ps.slice(0, arenaState.shown).forEach(function (p) { list.appendChild(problemCard(p, { showChapter: true })); });
    if (!ps.length) list.appendChild(h('p', { class: 'empty', text: 'No problems match these filters. Widen a filter to see more.' }));
    wrap.appendChild(list);
    if (ps.length > arenaState.shown) {
      wrap.appendChild(h('div', { class: 'hero-cta', style: 'justify-content:center' }, [h('button', { class: 'btn', type: 'button', text: 'Show 12 more (' + (ps.length - arenaState.shown) + ' left)', onclick: function () {
        const from = arenaState.shown; arenaState.shown += 12;
        ps.slice(from, arenaState.shown).forEach(function (p) { list.appendChild(problemCard(p, { showChapter: true })); });
        if (arenaState.shown >= ps.length) this.parentNode.remove(); else this.textContent = 'Show 12 more (' + (ps.length - arenaState.shown) + ' left)';
      } })]));
    }
    const y = window.scrollY;
    setView([wrap], 'arena');
    window.scrollTo(0, y);
  }

  function viewProfile() {
    const L = PB.levelInfo();
    const all = PB.allProblems();
    const solved = Object.keys(S().solved).map(PB.problem).filter(Boolean);
    const wrap = h('div', { class: 'wrap' }, [
      h('div', { class: 'eyebrow', text: 'Your progress' }), h('h1', { text: 'Level & badges', style: 'font-size:34px;margin-top:6px' })
    ]);
    const card = h('div', { class: 'profile-card', style: 'margin-top:18px' }, [
      h('div', { class: 'big-level' }, [h('span', { class: 'n', text: L.level }), h('span', {}, [h('div', { class: 'eyebrow', text: 'Level' }), h('div', { class: 't', text: L.title })])]),
      h('div', { class: 'xpbar lg', html: '<span style="width:' + Math.round(L.frac * 100) + '%"></span>' }),
      h('div', { class: 'stat-row' }, [
        h('div', { class: 'stat' }, [h('b', { text: S().xp }), h('span', { text: 'total XP' })]),
        h('div', { class: 'stat' }, [h('b', { text: solved.filter(function (p) { return p.level === 'olympiad'; }).length + '/' + all.filter(function (p) { return p.level === 'olympiad'; }).length }), h('span', { text: 'olympiad solved' })]),
        h('div', { class: 'stat' }, [h('b', { text: (S().streak.best || 0) + 'd' }), h('span', { text: 'best streak' })])
      ])
    ]);
    wrap.appendChild(card);
    if (PB.profileExtras) PB.profileExtras(wrap);
    wrap.appendChild(h('div', { class: 'section-head' }, [h('h2', { text: 'Badges' }), h('p', { text: Object.keys(S().badges).length + ' of ' + PB.BADGES.length + ' earned' })]));
    const grid = h('div', { class: 'badge-grid' });
    PB.BADGES.forEach(function (b) {
      const got = S().badges[b.id];
      grid.appendChild(h('div', { class: 'badge' + (got ? ' earned' : '') }, [h('div', { class: 'medal', text: b.mark }), h('div', {}, [h('h3', { text: b.name }), h('p', { text: b.desc })])]));
    });
    wrap.appendChild(grid);
    wrap.appendChild(h('div', { class: 'section-head' }, [h('h2', { text: 'Level ladder' })]));
    const lad = h('div', { class: 'level-ladder' });
    PB.LEVELS.forEach(function (lv, i) {
      lad.appendChild(h('div', { class: 'ladder-row' + (i + 1 === L.level ? ' cur' : '') + (S().xp < lv.xp ? ' locked' : '') }, [h('span', { class: 'n', text: 'LV ' + (i + 1) }), h('span', { text: lv.title }), h('span', { class: 'x', text: lv.xp + ' XP' })]));
    });
    wrap.appendChild(lad);
    wrap.appendChild(h('div', { class: 'section-head' }, [h('h2', { text: 'Move or reset progress' }), h('p', { text: 'Progress lives in this browser only.' })]));
    const ta = h('textarea', { id: 'progress-data', 'aria-label': 'Progress data', placeholder: 'Press Export to get your progress as text, or paste exported text here and press Import.' });
    const msg = h('p', { style: 'font-size:13.5px;color:var(--ink-2);margin:8px 0 0' });
    const tools = h('div', { class: 'data-tools' }, [
      h('button', { class: 'btn small', type: 'button', text: 'Export', onclick: function () {
        ta.value = PB.exportProgress(); ta.select();
        if (navigator.clipboard) navigator.clipboard.writeText(ta.value).then(function () { msg.textContent = 'Copied to the clipboard. Paste it into Import on another device.'; }, function () { msg.textContent = 'Text selected. Copy it to move your progress.'; });
        else msg.textContent = 'Text selected. Copy it to move your progress.';
      } }),
      h('button', { class: 'btn small', type: 'button', text: 'Import', onclick: function () {
        try { PB.importProgress(ta.value); applyTheme(); msg.textContent = 'Progress imported.'; renderHUD(); viewProfile(); } catch (e) { msg.textContent = 'Import failed: ' + (e.message || 'the text could not be read') + ' Paste the full export and try again.'; }
      } }),
      h('button', { class: 'btn small warn', type: 'button', text: 'Reset all progress', onclick: function () {
        msg.innerHTML = '';
        msg.append('This erases all XP, solved problems and badges. ', h('button', { class: 'btn small warn', type: 'button', text: 'Erase everything', onclick: function () { PB.resetProgress(); renderHUD(); viewProfile(); } }), ' ', h('button', { class: 'btn small', type: 'button', text: 'Cancel', onclick: function () { msg.textContent = ''; } }));
      } }),
      ta
    ]);
    wrap.appendChild(tools);
    wrap.appendChild(msg);
    setView([wrap], 'profile');
    window.scrollTo(0, 0);
  }

  /* ---------- Router ---------- */
  PB.route = function () { route(); };
  function route() {
    const hs = decodeURIComponent((location.hash || '').replace(/^#/, ''));
    if (PB.views && PB.views[hs || 'home']) return PB.views[hs || 'home']();
    if (!hs || hs === 'home') return viewHome();
    if (hs === 'arena') return viewArena();
    if (hs === 'formulas') return viewFormulas();
    if (hs === 'profile') return viewProfile();
    if (PB.subject(hs)) return viewSubject(hs);
    if (PB.views && PB.views[hs]) return PB.views[hs]();
    if (hs.indexOf('ch-') === 0) {
      const rest = hs.slice(3).split('--');
      return viewChapter(rest[0], rest[1]);
    }
    viewHome();
  }
  window.addEventListener('hashchange', route);
  if (window.matchMedia) {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onMq = function () { if (!S().theme) { renderHUD(); PB.emit({ type: 'theme' }); } };
    if (mq.addEventListener) mq.addEventListener('change', onMq);
  }
  applyTheme();
  PB.checkBadges();
  renderHUD();
  route();
  PB.problemCard = problemCard;
  PB.ring = ring;
  PB.mountLab = mountLab;
  /* Hooks for extra views (such as the equation board in solver.js) */
  PB.h = h;
  PB.typeset = typeset;
  PB.setView = setView;
  PB.onViewDestroy = function (fn) { activeLabs.push(fn); };
  PB.toast = toast;
})();
