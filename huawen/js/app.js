/* 华文 HCL: word bank, flashcards (spaced repetition), tests, and comprehension / oral / writing guides.
   Data: window.HW_DATA from data/data.js (built by tools/huawen/build.py). Progress: localStorage 'huawen.progress.v1'.
   Scibook reads stats.correct from that save and pays XP for new correct answers (js/huawen.js in the main book). */
(function () {
  'use strict';
  const D = window.HW_DATA || { bank: { units: [] }, skills: [], notes: { skills: {} } };
  const KEY = 'huawen.progress.v1';
  const DAY = 864e5;
  const BOX_DAYS = [0, 1, 3, 7, 16, 35, 90];
  const $ = (s) => document.querySelector(s);
  const main = $('#main');
  const embedded = window.self !== window.top;
  if (embedded) document.body.classList.add('embedded');

  /* ---------- Save ---------- */
  function fresh() { return { srs: {}, stats: { correct: 0, answered: 0, tests: 0, best: 0, reviews: 0 }, custom: { units: [] }, notes: {}, settings: { units: [], dir: 'zh', newPerDay: 20 }, days: {} }; }
  function load() {
    try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (!s) return fresh(); const f = fresh(); return Object.assign(f, s, { stats: Object.assign(f.stats, s.stats), settings: Object.assign(f.settings, s.settings), custom: Object.assign(f.custom, s.custom) }); } catch (e) { return fresh(); }
  }
  let S = load();
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* storage unavailable */ } };
  const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };

  // Theme follows Scibook's saved choice, then the system.
  function applyTheme() {
    let t = null;
    try { t = (JSON.parse(localStorage.getItem('physbook.progress.v1') || '{}') || {}).theme; } catch (e) { /* none */ }
    if (!t) t = window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', t);
  }
  applyTheme();
  window.addEventListener('storage', (ev) => { if (ev.key === 'physbook.progress.v1') applyTheme(); });

  /* ---------- Data ---------- */
  function units() { return D.bank.units.concat(S.custom.units || []); }
  function allEntries() { const out = []; units().forEach((u) => u.entries.forEach((e) => out.push(Object.assign({ unit: u.id, unitTitle: u.title }, e)))); return out; }
  const unitById = (id) => units().find((u) => u.id === id);
  const key = (e) => e.word;
  const isLong = (e) => e.type === '好句' || e.type === '名句' || e.word.length > 8;
  // Units come in groups: 中四 单元词语 (词句百宝箱 + textbook 生字词), 中三 词语表, 专题词语 (topic lists, not part of any unit), then your own.
  const groupOf = (u) => u.group || '我的词语 My words';
  function groups() { const out = []; units().forEach((u) => { const g = groupOf(u); let x = out.find((o) => o.name === g); if (!x) { x = { name: g, units: [] }; out.push(x); } x.units.push(u); }); return out; }
  const PARTS = ['词句百宝箱', '生字词'];
  const GROUP_EN = { '中四 单元词语': 'Sec 4 · 词句百宝箱 good sentences and textbook 生字词', '中三 词语表': 'Sec 3 · word lists', '专题词语': 'Topic words (separate from the units)' };

  /* ---------- Helpers ---------- */
  function h(tag, attrs, kids) {
    const el = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach((k) => {
      const v = attrs[k];
      if (v == null || v === false) return;
      if (k === 'text') el.textContent = v; else if (k === 'html') el.innerHTML = v;
      else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v); else el.setAttribute(k, v === true ? '' : v);
    });
    (kids || []).forEach((c) => { if (c != null && c !== false) el.append(c.nodeType ? c : document.createTextNode(c)); });
    return el;
  }
  const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const esc = (s) => String(s || '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  let toastT;
  function toast(msg) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 2200); }

  // Text to speech in Mandarin, when the browser has a Chinese voice.
  let zhVoice = null;
  function pickVoice() { if (!window.speechSynthesis) return; const vs = speechSynthesis.getVoices(); zhVoice = vs.find((v) => /zh[-_]CN/i.test(v.lang)) || vs.find((v) => /^zh/i.test(v.lang)) || null; }
  if (window.speechSynthesis) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }
  function speak(text, ev) {
    if (ev) ev.stopPropagation();
    if (!window.speechSynthesis) { toast('This browser cannot read aloud.'); return; }
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text); u.lang = 'zh-CN'; u.rate = 0.85; if (zhVoice) u.voice = zhVoice;
    speechSynthesis.speak(u);
  }
  const speakBtn = (text) => h('button', { class: 'speak', type: 'button', title: '朗读 Read aloud', 'aria-label': 'Read aloud', text: '🔊', onclick: (ev) => speak(text, ev) });

  /* ---------- Spaced repetition ---------- */
  function card(k) { return S.srs[k]; }
  function isDue(k, now) { const c = card(k); return c && c.due <= (now || Date.now()); }
  function grade(k, g) {
    const now = Date.now();
    const c = S.srs[k] || { box: 0, due: now, reps: 0, lapses: 0, last: null };
    const firstToday = c.last !== today();
    if (g === 0) { c.box = 0; c.lapses++; c.due = now + 60e3; }
    else if (g === 1) { c.due = now + Math.max(0.5, BOX_DAYS[c.box] / 2) * DAY; }
    else { c.box = Math.min(BOX_DAYS.length - 1, c.box + (g === 3 ? 2 : 1)); c.due = now + BOX_DAYS[c.box] * DAY; }
    c.reps++; c.last = today();
    S.srs[k] = c;
    S.stats.reviews++;
    if (g >= 2 && firstToday) S.stats.correct++;
    bumpDay();
    save(); renderStats();
  }
  function bumpDay() { const t = today(); S.days[t] = (S.days[t] || 0) + 1; }
  function streak() { let n = 0; const d = new Date(); if (!S.days[today()]) d.setDate(d.getDate() - 1); for (;;) { const k = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); if (!S.days[k]) break; n++; d.setDate(d.getDate() - 1); } return n; }
  function known(e) { const c = card(key(e)); return c && c.box >= 3; }
  function seen(e) { return !!card(key(e)); }

  function renderStats() {
    const ent = allEntries(), due = ent.filter((e) => isDue(key(e))).length, kn = ent.filter(known).length;
    const box = $('#stats'); box.innerHTML = '';
    box.append(
      h('span', { class: 'chip', title: 'Cards due for review now' }, ['复习 ', h('b', { text: due })]),
      h('span', { class: 'chip', title: 'Cards you know well (reviewed successfully 3+ times)' }, ['掌握 ', h('b', { text: kn + '/' + ent.length })]),
      h('span', { class: 'chip opt-chip', title: 'Correct answers (each new one earns Scibook XP)' }, ['✓ ', h('b', { text: S.stats.correct })]),
      h('span', { class: 'chip opt-chip', title: 'Days in a row' }, ['🔥 ', h('b', { text: streak() })]));
  }

  /* ---------- Tabs and routing ---------- */
  const TABS = [['home', '首页', 'Home'], ['words', '词库', 'Word bank'], ['cards', '闪卡', 'Flashcards'], ['test', '测验', 'Test']]
    .concat(D.skills.map((s) => [s.id, s.title, s.titleEn])).concat([['import', '导入', 'OneNote import']]);
  function renderTabs(active) {
    const nav = $('#tabs'); nav.innerHTML = '';
    TABS.forEach((t) => nav.append(h('a', { href: '#' + t[0], class: active === t[0] ? 'active' : null, title: t[2] }, [t[1] + ' ', h('span', { class: 'muted', text: t[2] })])));
  }
  function route() {
    const hs = decodeURIComponent(location.hash.replace(/^#/, '')) || 'home';
    const [page, arg] = hs.split(':');
    renderTabs(page);
    main.innerHTML = '';
    window.scrollTo(0, 0);
    if (page === 'words') return viewWords(arg);
    if (page === 'cards') return viewCards(arg);
    if (page === 'test') return viewTest(arg);
    if (page === 'import') return viewImport();
    const sk = D.skills.find((s) => s.id === page);
    if (sk) return viewSkill(sk);
    viewHome();
  }
  window.addEventListener('hashchange', route);

  /* ---------- Home ---------- */
  function viewHome() {
    const ent = allEntries(), due = ent.filter((e) => isDue(key(e))).length;
    main.append(
      h('div', { class: 'eyebrow', text: 'Secondary 4 Higher Chinese' }),
      h('h1', { class: 'zh', text: D.bank.title || '中四高级华文' }),
      h('p', { class: 'lede', text: 'Every word and good sentence has pinyin, an English translation, its meaning in English and in Chinese, and an example sentence. Learn them with flashcards, check yourself with tests, and use the comprehension, oral and writing guides. Correct answers also earn Scibook XP.' }),
      h('div', { class: 'row' }, [
        h('a', { class: 'btn primary', href: '#cards', text: due ? '复习 Review ' + due + ' due cards' : '开始闪卡 Start flashcards' }),
        h('a', { class: 'btn', href: '#test', text: '测验 Take a 10-question test' }),
        h('a', { class: 'btn', href: 'anki/HCL-Sec4.apkg', download: true, text: '⬇ Anki deck' })]));
    if (D.bank.note) main.append(h('p', { class: 'note', text: D.bank.note }));
    groups().forEach((g) => {
    main.append(h('h2', { text: g.name + ' ' }, [h('span', { class: 'muted', style: 'font-weight:500', text: GROUP_EN[g.name] || '' })]));
    const grid = h('div', { class: 'grid' });
    g.units.forEach((u) => {
      const n = u.entries.length, kn = u.entries.filter(known).length, sn = u.entries.filter(seen).length;
      grid.append(h('a', { class: 'card link unit-card', href: '#words:' + u.id }, [
        h('div', { class: 'big', text: u.title }), h('div', { class: 'muted', text: (u.titleEn || '') }),
        h('p', { class: 'muted', text: n + ' entries · ' + sn + ' studied · ' + kn + ' known' + (u.source === 'onenote' || u.source === 'mine' ? ' · from your notes' : '') }),
        h('div', { class: 'bar' }, [h('span', { style: 'width:' + (n ? Math.round(100 * kn / n) : 0) + '%' })])]));
    });
    main.append(grid);
    });
    main.append(h('h2', { text: '技能 Skills' }));
    const g2 = h('div', { class: 'grid' });
    D.skills.forEach((s) => {
      const mine = (S.notes[s.id] || []).length + ((D.notes.skills || {})[s.id] || []).length;
      g2.append(h('a', { class: 'card link', href: '#' + s.id }, [h('h3', { text: s.icon + ' ' + s.title + ' ' + s.titleEn }), h('p', { class: 'muted', text: s.intro }), h('p', { class: 'muted', text: s.practice.length + ' practice questions · ' + mine + ' OneNote notes' })]));
    });
    main.append(g2);
  }

  /* ---------- Word bank ---------- */
  function entryEl(e, open, q) {
    const hl = (t) => { t = esc(t); if (!q) return t; const i = t.toLowerCase().indexOf(q.toLowerCase()); return i < 0 ? t : t.slice(0, i) + '<mark>' + t.slice(i, i + q.length) + '</mark>' + t.slice(i + q.length); };
    const c = card(key(e));
    const body = h('div', { class: 'word-body' }, [
      h('div', {}, [h('b', { text: '释义 (中文)' }), h('span', { class: 'zh', html: hl(e.meaningZh) })]),
      h('div', {}, [h('b', { text: 'Meaning (English)' }), h('span', { html: hl(e.meaningEn) })]),
      e.collocation ? h('div', {}, [h('b', { text: '搭配 Collocations' }), h('span', { class: 'zh', html: hl(e.collocation) })]) : null,
      h('div', { style: 'grid-column:1/-1' }, [h('b', { text: (e.ref ? '原句 Original sentence ' + e.ref : '例句 Example') }), h('span', { class: 'zh', html: hl(e.example) }), ' ', e.example ? speakBtn(e.example) : null, h('div', { class: 'muted', html: hl(e.exampleEn) })]),
      e.section ? h('div', { class: 'muted', style: 'grid-column:1/-1', text: (e.unitTitle ? e.unitTitle + ' · ' : '') + e.section }) : null]);
    body.hidden = !open;
    const el = h('div', { class: 'word' }, [
      h('div', { class: 'word-head', role: 'button', tabindex: '0', 'aria-expanded': String(!!open), onclick: () => { body.hidden = !body.hidden; el.firstChild.setAttribute('aria-expanded', String(!body.hidden)); }, onkeydown: (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); ev.currentTarget.click(); } } }, [
        h('span', { class: 'hz' + (isLong(e) ? ' long' : ''), html: hl(e.word) }), speakBtn(e.word),
        h('span', { class: 'type t-' + e.type, text: e.type }),
        h('span', { class: 'py', html: hl(e.pinyin) }), h('span', { class: 'en', html: hl(e.english) }),
        h('span', { class: 'lvl', text: c ? (c.box >= 3 ? '✓ known' : 'box ' + c.box) : '' })]),
      body]);
    return el;
  }
  function viewWords(uid) {
    main.append(h('div', { class: 'eyebrow', text: 'Reference' }), h('h1', { text: '词库 Word bank' }),
      h('p', { class: 'lede', text: 'Tap a word for its meaning in Chinese and English and an example sentence. 🔊 reads it aloud in Mandarin. Search matches the word, pinyin (with tone marks), English and meanings.' }));
    const sel = h('select', { 'aria-label': 'Unit' }, [h('option', { value: '', text: 'All lists' })].concat(groups().map((g) => h('optgroup', { label: g.name }, [h('option', { value: 'g:' + g.name, text: 'All of ' + g.name, selected: uid === 'g:' + g.name })].concat(g.units.map((u) => h('option', { value: u.id, text: u.title, selected: u.id === uid })))))));
    const part = h('select', { 'aria-label': 'List' }, [h('option', { value: '', text: 'All lists in unit' })].concat(PARTS.map((p) => h('option', { value: p, text: p }))));
    const types = h('select', { 'aria-label': 'Type' }, ['', '词语', '成语', '短语', '好句', '名句', '俗语'].map((t) => h('option', { value: t, text: t || 'All types' })));
    const qi = h('input', { type: 'search', placeholder: '搜索 Search…', 'aria-label': 'Search' });
    const openAll = h('label', { class: 'checks' }, [h('label', {}, [h('input', { type: 'checkbox' }), 'Show all details'])]);
    const list = h('div', { class: 'words' }), count = h('p', { class: 'muted' });
    const draw = () => {
      list.innerHTML = '';
      const q = qi.value.trim(), ql = q.toLowerCase();
      const inSel = (e) => !sel.value || e.unit === sel.value || (sel.value.slice(0, 2) === 'g:' && groupOf(unitById(e.unit)) === sel.value.slice(2));
      const rows = allEntries().filter((e) => inSel(e) && (!part.value || String(e.section || '').includes(part.value)) && (!types.value || e.type === types.value) &&
        (!q || [e.word, e.pinyin, e.english, e.meaningEn, e.meaningZh, e.example, e.exampleEn].some((t) => String(t || '').toLowerCase().includes(ql))));
      count.textContent = rows.length + (rows.length === 1 ? ' entry' : ' entries');
      const open = openAll.querySelector('input').checked;
      rows.forEach((e) => list.append(entryEl(e, open, q)));
    };
    [sel, part, types, openAll.querySelector('input')].forEach((x) => x.addEventListener('change', draw));
    qi.addEventListener('input', draw);
    main.append(h('div', { class: 'filters' }, [sel, part, types, qi, openAll]), count, list);
    draw();
  }

  /* ---------- Unit picker (flashcards and tests) ---------- */
  function unitPicker(onChange) {
    const ids = new Set(units().map((u) => u.id));
    let start = (S.settings.units || []).filter((id) => ids.has(id));
    if (!start.length) start = units().filter((u) => groupOf(u) === '中四 单元词语').map((u) => u.id);  // default: the Sec 4 units
    const chosen = new Set(start);
    const box = h('div', { class: 'picker' });
    const store = () => { S.settings.units = Array.from(chosen); save(); onChange && onChange(); };
    groups().forEach((g) => {
      const row = h('div', { class: 'checks' });
      const cbs = g.units.map((u) => {
        const cb = h('input', { type: 'checkbox', checked: chosen.has(u.id) });
        cb.addEventListener('change', () => { if (cb.checked) chosen.add(u.id); else chosen.delete(u.id); store(); });
        row.append(h('label', {}, [cb, u.title.replace(/^(中四|中三|专题 ·)\s*/, '')]));
        return cb;
      });
      const all = h('button', { type: 'button', class: 'btn small', text: 'All', onclick: () => { const on = !g.units.every((u) => chosen.has(u.id)); g.units.forEach((u, i) => { if (on) chosen.add(u.id); else chosen.delete(u.id); cbs[i].checked = on; }); store(); } });
      box.append(h('div', { class: 'pick-group' }, [h('b', { text: g.name }), all, row]));
    });
    // Sec 4 units hold two lists: the 词句百宝箱 items and the textbook 生字词. Choose either or both.
    const parts = new Set((S.settings.parts || PARTS).filter((p) => PARTS.includes(p)));
    if (!parts.size) PARTS.forEach((p) => parts.add(p));
    const partRow = h('div', { class: 'checks' }, PARTS.map((p) => {
      const cb = h('input', { type: 'checkbox', checked: parts.has(p) });
      cb.addEventListener('change', () => { if (cb.checked) parts.add(p); else if (parts.size > 1) parts.delete(p); else cb.checked = true; S.settings.parts = Array.from(parts); save(); onChange && onChange(); });
      return h('label', {}, [cb, p]);
    }));
    box.append(h('div', { class: 'pick-group' }, [h('b', { text: '中四 lists' }), partRow]));
    const has = (e) => chosen.has(e.unit) && (!e.section || !PARTS.some((p) => e.section.includes(p)) || PARTS.some((p) => parts.has(p) && e.section.includes(p)));
    return { el: box, ids: () => Array.from(chosen), has };
  }

  /* ---------- Flashcards ---------- */
  function viewCards() {
    main.append(h('div', { class: 'eyebrow', text: 'Spaced repetition' }), h('h1', { text: '闪卡 Flashcards' }),
      h('p', { class: 'lede', text: 'Say the answer in your head, flip the card (tap or Space), then rate yourself. Cards you find hard come back sooner; cards you know wait longer: 1, 3, 7, 16, 35 then 90 days.' }));
    const picker = unitPicker(() => start());
    const dirSeg = h('div', { class: 'seg', role: 'group', 'aria-label': 'Direction' });
    [['zh', '中 → EN'], ['en', 'EN → 中'], ['cloze', '例句填空']].forEach((d) => dirSeg.append(h('button', { type: 'button', class: S.settings.dir === d[0] ? 'on' : null, text: d[1], onclick: () => { S.settings.dir = d[0]; save(); dirSeg.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.textContent === d[1])); start(); } })));
    const stage = h('div', { class: 'fc-wrap' });
    main.append(h('div', { class: 'filters' }, [picker.el]), h('div', { class: 'row' }, [dirSeg]), stage);
    let queue = [], done = 0, onKey = null;
    function build() {
      const now = Date.now();
      const pool = allEntries().filter(picker.has);
      const due = shuffle(pool.filter((e) => isDue(key(e), now)));
      const newToday = Object.values(S.srs).filter((c) => c.first === today()).length;
      const fresh = pool.filter((e) => !seen(e)).slice(0, Math.max(0, S.settings.newPerDay - newToday));
      return due.concat(fresh);
    }
    function start() { queue = build(); done = 0; next(); }
    function next() {
      stage.innerHTML = '';
      if (!queue.length) {
        const pool = allEntries().filter(picker.has);
        const soon = pool.map((e) => card(key(e))).filter(Boolean).map((c) => c.due).sort((a, b) => a - b)[0];
        stage.append(h('div', { class: 'card', style: 'text-align:center;margin-top:14px' }, [
          h('div', { class: 'big-score', text: '🎉' }), h('h2', { text: done ? '今天的闪卡完成了！ Done for now' : 'Nothing due right now' }),
          h('p', { class: 'muted', text: (done ? done + ' cards reviewed. ' : '') + (soon ? 'Next card due ' + new Date(soon).toLocaleString() + '.' : '') }),
          h('div', { class: 'row', style: 'justify-content:center' }, [
            h('button', { class: 'btn', type: 'button', text: 'Study more new cards', onclick: () => { S.settings.newPerDay += 10; save(); start(); } }),
            h('button', { class: 'btn', type: 'button', text: 'Cram all selected (no scheduling)', onclick: () => { queue = shuffle(pool).map((e) => Object.assign({ cram: true }, e)); next(); } }),
            h('a', { class: 'btn primary', href: '#test', text: 'Take a test' })])]));
        return;
      }
      const e = queue[0];
      let dir = S.settings.dir;
      if (dir === 'cloze' && !(e.example && e.example.includes(e.word) && !isLong(e))) dir = 'zh';
      const front = h('div', { class: 'fc-face fc-front' });
      if (dir === 'zh') front.append(h('div', { class: 'eyebrow', text: e.unitTitle + ' · ' + e.type }), h('div', { class: 'hz' + (isLong(e) ? ' long' : ''), text: e.word }), h('div', { class: 'muted', text: 'What does it mean? 意思是什么？' }));
      else if (dir === 'en') front.append(h('div', { class: 'eyebrow', text: e.unitTitle + ' · ' + e.type }), h('div', { class: 'en', text: e.english }), h('p', { class: 'muted', text: e.meaningEn }), h('div', { class: 'muted', text: '用中文怎么说？' }));
      else front.append(h('div', { class: 'eyebrow', text: e.unitTitle + ' · 填空' }), h('div', { class: 'hz long', text: e.example.split(e.word).join('＿＿＿＿') }), h('p', { class: 'muted', text: e.english }));
      front.append(h('div', { class: 'hint', text: 'Tap or press Space to flip' }));
      const back = h('div', { class: 'fc-face fc-back' }, [
        h('div', { class: 'row' }, [h('span', { class: 'hz zh' + (isLong(e) ? ' long' : ''), text: e.word }), speakBtn(e.word)]),
        h('div', { class: 'py', style: 'text-align:left', text: e.pinyin }),
        h('div', { class: 'en', style: 'font-size:18px', text: e.english }),
        h('div', { class: 'kv' }, [h('b', { text: '释义' }), h('span', { class: 'zh', text: e.meaningZh })]),
        h('div', { class: 'kv' }, [h('b', { text: 'Meaning' }), e.meaningEn]),
        h('div', { class: 'kv' }, [h('b', { text: '例句' }), h('span', { class: 'zh', text: e.example }), h('div', { class: 'muted', text: e.exampleEn })])]);
      const fc = h('div', { class: 'fc', tabindex: '0', role: 'button', 'aria-label': 'Flip card' }, [h('div', { class: 'fc-inner' }, [front, back])]);
      const grades = h('div', { class: 'grades' });
      grades.hidden = true;
      const flip = () => { fc.classList.toggle('flipped'); if (fc.classList.contains('flipped')) grades.hidden = false; };
      fc.addEventListener('click', flip);
      const rate = (g) => {
        queue.shift(); done++;
        if (!e.cram) { if (!seen(e)) { S.srs[key(e)] = { box: 0, due: Date.now(), reps: 0, lapses: 0, last: null, first: today() }; } grade(key(e), g); }
        else { if (g >= 2) { S.stats.reviews++; save(); } }
        if (g === 0) queue.splice(Math.min(queue.length, 3), 0, e);
        next();
      };
      [['Again', '<1m', 0], ['Hard', 'sooner', 1], ['Good', 'next box', 2], ['Easy', 'skip ahead', 3]].forEach((b) => grades.append(h('button', { type: 'button', class: 'g' + b[2], onclick: () => rate(b[2]) }, [b[0], h('small', { text: (b[2] + 1) + ' · ' + b[1] })])));
      stage.append(h('div', { class: 'progress' }, [h('span', { text: done + ' done' }), h('span', { text: queue.length + ' to go' + (e.cram ? ' (cram)' : '') })]), fc, grades);
      if (onKey) document.removeEventListener('keydown', onKey);
      onKey = (ev) => {
        if (!document.body.contains(fc)) { document.removeEventListener('keydown', onKey); return; }
        if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return;
        if (ev.key === ' ' || ev.key === 'Enter') { ev.preventDefault(); flip(); }
        else if (!grades.hidden && /^[1-4]$/.test(ev.key)) rate(Number(ev.key) - 1);
      };
      document.addEventListener('keydown', onKey);
    }
    start();
  }

  /* ---------- Tests ---------- */
  function makeQuestions(pool, n) {
    const words = pool.filter((e) => !isLong(e)), sentences = pool.filter(isLong), all = allEntries();
    const distract = (e, field, k) => {
      const same = shuffle(all.filter((x) => x.word !== e.word && x[field] && x[field] !== e[field] && isLong(x) === isLong(e) && (x.type === e.type || isLong(e))));
      const out = []; same.forEach((x) => { if (out.length < k && !out.some((o) => o[field] === x[field])) out.push(x); });
      return out;
    };
    const kinds = [
      { id: 'meaning', label: '看词选意 Choose the meaning', ok: (e) => true, make: (e) => ({ prompt: e.word, sub: isLong(e) ? '' : e.pinyin, field: 'english' }) },
      { id: 'word', label: '看意选词 Choose the word', ok: (e) => !isLong(e), make: (e) => ({ prompt: e.english, sub: e.meaningEn, field: 'word', small: true }) },
      { id: 'zh', label: '释义选词 Which word fits this 释义?', ok: (e) => !isLong(e) && e.meaningZh, make: (e) => ({ prompt: e.meaningZh, sub: '', field: 'word', small: true }) },
      { id: 'cloze', label: '例句填空 Fill in the blank', ok: (e) => !isLong(e) && e.example && e.example.includes(e.word), make: (e) => ({ prompt: e.example.split(e.word).join('＿＿＿＿'), sub: e.exampleEn, field: 'word', small: true }) }
    ];
    // Words you get wrong or have not mastered come up more often.
    const weight = (e) => { const c = card(key(e)); return !c ? 2 : c.box < 3 ? 3 : 1; };
    const bag = []; words.concat(sentences).forEach((e) => { for (let i = 0; i < weight(e); i++) bag.push(e); });
    const picked = [], used = new Set();
    for (const e of shuffle(bag)) { if (picked.length >= n) break; if (used.has(e.word)) continue; used.add(e.word); picked.push(e); }
    return picked.map((e, i) => {
      const okKinds = kinds.filter((k) => k.ok(e));
      const k = okKinds[(i + Math.floor(Math.random() * okKinds.length)) % okKinds.length];
      const m = k.make(e);
      const ds = distract(e, m.field, 3);
      const opts = shuffle([e].concat(ds));
      return { kind: k.label, entry: e, prompt: m.prompt, sub: m.sub, small: m.small, options: opts.map((o) => o[m.field]), answer: opts.indexOf(e) };
    }).filter((q) => q.options.length >= 2);
  }

  function runQuiz(container, questions, opts) {
    let i = 0, score = 0; const missed = [];
    const t0 = Date.now();
    function show() {
      container.innerHTML = '';
      if (i >= questions.length) return finish();
      const q = questions[i];
      const card = h('div', { class: 'qcard' });
      card.append(h('div', { class: 'qkind', text: q.kind }), h('div', { class: 'qprompt' + (q.small ? ' small' : '') + ' zh', text: q.prompt }));
      if (q.sub) card.append(h('div', { class: 'qsub', text: q.sub }));
      const box = h('div', { class: 'opts' });
      let answered = false;
      q.options.forEach((o, j) => box.append(h('button', { type: 'button', class: 'opt zh', text: 'ABCD'[j] + '. ' + o, onclick: () => choose(j) })));
      const foot = h('div');
      card.append(box, foot);
      container.append(h('div', { class: 'progress' }, [h('span', { text: 'Question ' + (i + 1) + ' of ' + questions.length }), h('span', { text: score + ' correct' })]),
        h('div', { class: 'pbar' }, [h('span', { style: 'width:' + Math.round(100 * i / questions.length) + '%' })]), card);
      function choose(j) {
        if (answered) return; answered = true;
        const ok = j === q.answer;
        const btns = box.querySelectorAll('button');
        btns.forEach((b, k) => { b.disabled = true; if (k === q.answer) b.classList.add('right'); else if (k === j) b.classList.add('wrong'); });
        S.stats.answered++;
        if (ok) { score++; S.stats.correct++; } else missed.push(q);
        if (q.entry && !q.entry.cram) {
          const k = key(q.entry), c = S.srs[k];
          if (!ok) { S.srs[k] = Object.assign(c || { reps: 0, lapses: 0, first: today() }, { box: 0, due: Date.now(), last: today() }); if (c) c.lapses++; }
        }
        bumpDay(); save(); renderStats();
        const e = q.entry;
        const why = e ? h('div', { class: 'why' }, [h('b', { class: 'zh', text: e.word + ' ' }), speakBtn(e.word), ' ', h('span', { style: 'color:var(--blue)', text: isLong(e) ? '' : e.pinyin }), h('div', { text: e.english + ' — ' + e.meaningEn }), h('div', { class: 'zh', text: e.meaningZh }), h('div', { class: 'zh muted', text: '例：' + e.example })])
          : h('div', { class: 'why zh', text: (ok ? '✓ ' : '✗ ') + q.why });
        foot.append(why, h('div', { class: 'row', style: 'margin-top:12px' }, [h('span', { class: 'spacer' }), h('button', { class: 'btn primary', type: 'button', text: i + 1 < questions.length ? 'Next →' : 'See results', onclick: () => { i++; show(); } })]));
        foot.querySelector('.btn.primary').focus();
      }
    }
    function finish() {
      S.stats.tests++; if (score > S.stats.best) S.stats.best = score; save(); renderStats();
      const pct = Math.round(100 * score / questions.length);
      const res = h('div', { class: 'qcard', style: 'text-align:center' }, [
        h('div', { class: 'big-score', text: score + '/' + questions.length }),
        h('p', { text: pct === 100 ? '满分！Perfect.' : pct >= 70 ? '不错！Well done.' : '继续加油！Keep going: the missed words will come up again in flashcards.' }),
        h('p', { class: 'muted', text: 'Time ' + Math.round((Date.now() - t0) / 1000) + ' s' })]);
      if (missed.length) {
        const ml = h('div', { class: 'missed' });
        missed.forEach((q) => ml.append(h('div', { class: 'note zh', style: 'text-align:left;margin:0' }, [q.entry ? q.entry.word + ' — ' + q.entry.english : q.prompt + ' → ' + q.options[q.answer]])));
        res.append(h('h3', { text: 'To review' }), ml);
      }
      res.append(h('div', { class: 'row', style: 'justify-content:center;margin-top:14px' }, [h('button', { class: 'btn primary', type: 'button', text: 'Another test', onclick: opts.again }), h('a', { class: 'btn', href: '#cards', text: 'Flashcards' })]));
      container.append(res);
    }
    show();
  }

  function viewTest() {
    main.append(h('div', { class: 'eyebrow', text: 'Check yourself' }), h('h1', { text: '测验 Test' }),
      h('p', { class: 'lede', text: 'Ten mixed questions: choose the meaning, choose the word, match the Chinese 释义, or fill the blank in the example sentence. Words you have not mastered come up more often, and words you miss go back into flashcards.' }));
    const picker = unitPicker();
    const nSel = h('select', { 'aria-label': 'Number of questions' }, [10, 20, 30].map((n) => h('option', { value: n, text: n + ' questions' })));
    const stage = h('div', { class: 'quiz' });
    const go = () => {
      const pool = allEntries().filter(picker.has);
      if (pool.length < 4) { stage.innerHTML = ''; stage.append(h('p', { class: 'note', text: 'Choose units with at least four entries.' })); return; }
      runQuiz(stage, makeQuestions(pool, Number(nSel.value)), { again: go });
    };
    main.append(h('div', { class: 'filters' }, [picker.el]), h('div', { class: 'row', style: 'margin-bottom:14px' }, [nSel, h('button', { class: 'btn primary', type: 'button', text: '开始 Start', onclick: go })]), stage);
    go();
  }

  /* ---------- Skills: comprehension, oral, writing ---------- */
  function viewSkill(s) {
    main.append(h('div', { class: 'eyebrow', text: s.titleEn }), h('h1', { text: s.icon + ' ' + s.title + ' ' + s.titleEn }), h('p', { class: 'lede', text: s.intro }));
    const toc = h('div', { class: 'row', style: 'margin-bottom:8px' }, [h('a', { class: 'btn small', href: '#' + s.id, onclick: (ev) => { ev.preventDefault(); document.getElementById('practice').scrollIntoView({ behavior: 'smooth' }); }, text: '✎ Practice (' + s.practice.length + ')' }), h('a', { class: 'btn small', href: '#' + s.id, onclick: (ev) => { ev.preventDefault(); document.getElementById('mynotes').scrollIntoView({ behavior: 'smooth' }); }, text: '🗒 My OneNote notes' })]);
    main.append(toc);
    s.sections.forEach((sec) => {
      const box = h('section', { class: 'skill-sec' }, [h('h2', { text: sec.title })]);
      if (sec.points) box.append(h('ul', { class: 'zh' }, sec.points.map((p) => h('li', { text: p }))));
      if (sec.table) {
        const head = sec.head || ['中文', 'English', '说明 / 例子'];
        box.append(h('div', { class: 'table-scroll' }, [h('table', {}, [h('thead', {}, [h('tr', {}, head.map((t) => h('th', { text: t })))]), h('tbody', { class: 'zh' }, sec.table.map((r) => h('tr', {}, r.map((c) => h('td', { text: c })))))])]));
      }
      main.append(box);
    });
    main.append(h('h2', { id: 'practice', text: '练习 Practice' }));
    const stage = h('div', { class: 'quiz' });
    const go = () => runQuiz(stage, shuffle(s.practice).map((p) => { const order = shuffle(p.options.map((o, j) => j)); return { kind: s.title + ' 练习', prompt: p.q, small: true, options: order.map((j) => p.options[j]), answer: order.indexOf(p.answer), why: p.why }; }), { again: go });
    main.append(stage); go();
    main.append(h('h2', { id: 'mynotes', text: '我的笔记 My OneNote notes' }));
    notesBlock(s);
  }

  function notesBlock(s) {
    const imported = (D.notes.skills || {})[s.id] || [];
    const mine = S.notes[s.id] || [];
    main.append(h('p', { class: 'muted', text: 'Notes imported with tools/huawen/import_notes.py are built into the site; notes you paste here stay in this browser (Export on the Import tab moves them).' }));
    const list = h('div', { class: 'notes-list' });
    imported.forEach((n) => list.append(h('div', { class: 'note-item' }, [h('h3', { text: n.title + ' ' }), h('span', { class: 'muted', text: 'from OneNote export' + (n.source ? ': ' + n.source : '') }), h('pre', { text: n.text })])));
    mine.forEach((n, i) => list.append(h('div', { class: 'note-item' }, [h('div', { class: 'row' }, [h('h3', { text: n.title }), h('span', { class: 'muted', text: n.date }), h('span', { class: 'spacer' }), h('button', { class: 'btn small', type: 'button', text: 'Delete', onclick: () => { if (confirm('Delete this note?')) { mine.splice(i, 1); S.notes[s.id] = mine; save(); route(); } } })]), h('pre', { text: n.text })])));
    if (!imported.length && !mine.length) list.append(h('p', { class: 'note', text: 'No notes yet. Copy a page from your OneNote class notebook (Ctrl+A, Ctrl+C) and paste it below.' }));
    const title = h('input', { type: 'text', placeholder: 'e.g. 口试技巧 Term 2 notes' });
    const ta = h('textarea', { placeholder: 'Paste from OneNote here…' });
    main.append(list, h('div', { class: 'card', style: 'margin-top:12px' }, [
      h('div', { class: 'field' }, [h('label', { text: 'Title' }), title]),
      h('div', { class: 'field' }, [h('label', { text: 'Notes' }), ta]),
      h('button', { class: 'btn primary', type: 'button', text: 'Save note', onclick: () => { if (!ta.value.trim()) return toast('Paste some notes first.'); (S.notes[s.id] = mine).push({ title: title.value.trim() || 'OneNote notes', text: ta.value.trim(), date: today() }); save(); toast('Saved.'); route(); } })]));
  }

  /* ---------- Import from OneNote ---------- */
  // Same rules as tools/huawen/import_notes.py: one entry per line, fields split by tab, | ｜ or " - ".
  const HAN = /[\u3400-\u9fff]/;
  const PINYIN = /^[a-zA-ZüÜāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ\s'’·,，.]+$/;
  const TONED = /[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/;
  function parseVocab(text) {
    const out = { units: [] }; let cur = null;
    const ensure = (title) => { cur = { id: 'mine-' + Date.now().toString(36) + out.units.length, title: title, titleEn: 'From my notes', source: 'mine', entries: [] }; out.units.push(cur); };
    text.split(/\r?\n/).forEach((raw) => {
      let line = raw.replace(/^\s*(?:[-*•·▪◦]|\d+[.)、]|[（(]\d+[)）])\s*/, '').trim();
      if (!line) return;
      if (/^(单元|unit\s*\d|第[一二三四五六七八九十\d]+课)/i.test(line) && line.length < 30 && !/[|｜\t]/.test(line)) { ensure(line.replace(/[:：]$/, '')); return; }
      let parts = line.split(/\t|\s*[|｜]\s*|\s+[-–—]\s+/).map((p) => p.trim()).filter(Boolean);
      if (parts.length === 1) { const m = line.match(/^([^:：]{1,12})[:：](.+)$/); if (m) parts = [m[1].trim(), m[2].trim()];
        else { const w = line.match(/^([\u3400-\u9fff]{1,8})\s+(.+)$/);  // "勤奋 qínfèn diligent"
          if (w) { const toks = w[2].split(/\s+/), py = []; while (toks.length && PINYIN.test(toks[0]) && TONED.test(toks[0])) py.push(toks.shift()); parts = [w[1], py.join(' '), toks.join(' ')].filter(Boolean); } } }
      const word = parts[0];
      if (!HAN.test(word)) return;
      const e = { word: word, pinyin: '', type: '', english: '', meaningEn: '', meaningZh: '', example: '', exampleEn: '' };
      parts.slice(1).forEach((p) => {
        if (!e.pinyin && PINYIN.test(p) && (TONED.test(p) || /\d/.test(p))) e.pinyin = p;
        else if (!HAN.test(p)) { if (!e.english) e.english = p; else if (!e.meaningEn) e.meaningEn = p; else e.exampleEn = p; }
        else if (p.includes(word.slice(0, 2)) && /[，。！？]/.test(p) && !e.example) e.example = p;
        else if (!e.meaningZh) e.meaningZh = p; else if (!e.example) e.example = p;
      });
      e.type = word.length > 8 || /[，。！？]/.test(word) ? '好句' : word.length === 4 ? '成语' : '词语';
      if (!cur) ensure('我的词语 My words');
      cur.entries.push(e);
    });
    return out.units.filter((u) => u.entries.length);
  }

  function viewImport() {
    main.append(h('div', { class: 'eyebrow', text: 'Bring in your class notes' }), h('h1', { text: '导入 OneNote import' }),
      h('p', { class: 'lede', text: 'Add the words from your OneNote class notebook (or any list) so they appear in the word bank, flashcards and tests. Notes for comprehension, oral and writing go on those tabs.' }));
    main.append(h('div', { class: 'note' }, [h('b', { text: 'Format: ' }), 'one word per line; fields separated by a tab, | or " - ". Order does not matter much: pinyin, English and Chinese are recognised. A line such as “单元三” starts a new unit. Example:', h('pre', { class: 'zh', style: 'white-space:pre-wrap;margin:6px 0 0', text: '单元一 成长\n坚持不懈 | jiān chí bù xiè | to persevere | 坚持到底，一点也不松懈。 | 他坚持不懈地练习，终于夺冠。\n迎难而上 - to face difficulties head-on\n锲而不舍：比喻有恒心，有毅力。' })]));
    const ta = h('textarea', { placeholder: 'Paste your word list here…' });
    const preview = h('div');
    let parsed = [];
    const show = () => {
      parsed = parseVocab(ta.value); preview.innerHTML = '';
      const n = parsed.reduce((a, u) => a + u.entries.length, 0);
      if (!n) return;
      preview.append(h('p', { class: 'muted', text: n + ' entries in ' + parsed.length + ' unit(s). Missing pinyin or meanings can be filled in later by running tools/huawen/build.py on the exported file.' }));
      parsed.forEach((u) => { preview.append(h('h3', { text: u.title })); u.entries.slice(0, 8).forEach((e) => preview.append(entryEl(e, false))); if (u.entries.length > 8) preview.append(h('p', { class: 'muted', text: '… and ' + (u.entries.length - 8) + ' more' })); });
    };
    ta.addEventListener('input', show);
    main.append(h('div', { class: 'card' }, [ta, h('div', { class: 'row', style: 'margin-top:8px' }, [
      h('button', { class: 'btn primary', type: 'button', text: 'Add to my word bank', onclick: () => {
        if (!parsed.length) return toast('Nothing recognised yet.');
        const known = new Set(allEntries().map((e) => e.word));
        let added = 0;
        parsed.forEach((u) => { u.entries = u.entries.filter((e) => !known.has(e.word) && (known.add(e.word), true)); added += u.entries.length; if (u.entries.length) S.custom.units.push(u); });
        save(); toast(added + ' new entries added.'); ta.value = ''; show(); renderStats();
      } })]), preview]));

    main.append(h('h2', { text: 'My units' }));
    if (!S.custom.units.length) main.append(h('p', { class: 'muted', text: 'None yet.' }));
    S.custom.units.forEach((u, i) => main.append(h('div', { class: 'row card', style: 'margin-bottom:8px' }, [h('b', { text: u.title }), h('span', { class: 'muted', text: u.entries.length + ' entries' }), h('span', { class: 'spacer' }),
      h('button', { class: 'btn small', type: 'button', text: 'Rename', onclick: () => { const t = prompt('Unit title', u.title); if (t) { u.title = t; save(); route(); } } }),
      h('button', { class: 'btn small', type: 'button', text: 'Delete', onclick: () => { if (confirm('Delete ' + u.title + '?')) { S.custom.units.splice(i, 1); save(); route(); renderStats(); } } })])));

    main.append(h('h2', { text: 'Download' }), h('div', { class: 'row' }, [
      h('a', { class: 'btn', href: 'anki/HCL-Sec4.apkg', download: true, text: '⬇ Anki deck (.apkg)' }),
      h('a', { class: 'btn', href: 'anki/HCL-Sec4.csv', download: true, text: '⬇ CSV (Quizlet / Excel)' }),
      h('button', { class: 'btn', type: 'button', text: '⬇ My words as JSON (for import_notes.py)', onclick: () => {
        const blob = new Blob([JSON.stringify({ units: S.custom.units, notes: S.notes }, null, 1)], { type: 'application/json' });
        const a = h('a', { href: URL.createObjectURL(blob), download: 'huawen-my-notes.json' }); document.body.append(a); a.click(); a.remove();
      } })]),
      h('p', { class: 'muted', text: 'To build your own words into the Anki deck and the site for everyone, run: python3 tools/huawen/import_notes.py huawen-my-notes.json, then python3 tools/huawen/build.py.' }));

    main.append(h('h2', { text: 'Move or reset progress' }));
    const pt = h('textarea', { placeholder: 'Export copies your flashcard progress, words and notes as text; paste it on another device and press Import.', style: 'min-height:90px' });
    main.append(pt, h('div', { class: 'row', style: 'margin-top:8px' }, [
      h('button', { class: 'btn', type: 'button', text: 'Export', onclick: () => { pt.value = JSON.stringify(S); pt.select(); if (navigator.clipboard) navigator.clipboard.writeText(pt.value).then(() => toast('Copied.'), () => {}); } }),
      h('button', { class: 'btn', type: 'button', text: 'Import', onclick: () => { try { const o = JSON.parse(pt.value); if (!o || !o.srs) throw new Error('not a 华文 save'); S = Object.assign(fresh(), o); save(); toast('Imported.'); route(); renderStats(); } catch (e) { toast('Import failed: ' + e.message); } } }),
      h('button', { class: 'btn', type: 'button', text: 'Reset flashcard progress', onclick: () => { if (confirm('Erase all flashcard scheduling? Your words and notes stay.')) { S.srs = {}; save(); route(); renderStats(); } } })]));
  }

  renderStats();
  route();
})();
