/* Scibook: the 华文 HCL module (Secondary 4 Higher Chinese words, flashcards, tests and skills guides).
   The module lives in huawen/ and also runs on its own. Its save ('huawen.progress.v1') is on the same origin,
   so Scibook reads its correct-answer count and pays 2 XP per new correct answer through PB.syncGame
   (sharing the games' daily cap). */
(function () {
  'use strict';
  const PB = window.PB, h = PB.h;
  const PATH = 'huawen/index.html';
  function read() { try { return JSON.parse(localStorage.getItem('huawen.progress.v1') || 'null'); } catch (e) { return null; } }
  PB.huawenStats = function () {
    const s = read();
    if (!s) return { started: false, correct: 0, known: 0, reviews: 0 };
    const known = Object.keys(s.srs || {}).filter(function (k) { return s.srs[k].box >= 3; }).length;
    return { started: true, correct: (s.stats && s.stats.correct) || 0, known: known, reviews: (s.stats && s.stats.reviews) || 0, studied: Object.keys(s.srs || {}).length };
  };
  PB.syncHuawen = function () {
    const st = PB.huawenStats();
    // Not started yet: count from zero, so the very first answers in the module are paid too.
    if (!st.started) { if (PB.S.gameSync.huawen == null) { PB.S.gameSync.huawen = 0; PB.save(); } return 0; }
    return PB.syncGame('huawen', st.correct);
  };

  function view(sub) {
    const st = PB.huawenStats();
    const bar = h('div', { class: 'game-bar' }, [
      h('a', { class: 'btn small ghost', href: '#library', text: '← Library' }),
      h('strong', { text: '华文 HCL' }),
      h('span', { class: 'game-bar-note', text: (st.started ? st.studied + ' words studied, ' + st.known + ' known. ' : '') + 'Each new correct answer earns 2 XP (shared daily cap of ' + PB.GAME_DAILY_CAP + ' XP with the games).' }),
      h('a', { class: 'btn small', href: PATH, target: '_blank', rel: 'noopener', text: 'Open full screen' })
    ]);
    const frame = h('iframe', { class: 'game-frame', src: PATH + (sub ? '#' + sub : ''), title: '华文 HCL', allow: 'clipboard-write' });
    PB.setView([h('div', { class: 'game-wrap' }, [bar, frame])], 'huawen');
    document.getElementById('main').classList.add('main-game');
    const timer = setInterval(PB.syncHuawen, 10000);
    PB.onViewDestroy(function () { clearInterval(timer); PB.syncHuawen(); document.getElementById('main').classList.remove('main-game'); });
  }

  // A "Languages" shelf at the end of the Library.
  PB.libraryExtras = function (wrap) {
    const st = PB.huawenStats();
    wrap.appendChild(h('div', { class: 'part-label', text: 'Languages' }));
    const g = h('div', { class: 'lib-grid' });
    g.appendChild(h('a', { class: 'lib-book subj-huawen', href: '#huawen' }, [
      h('span', { class: 'lib-spine' }), h('span', { class: 'bk-ico', text: '华' }),
      h('b', { text: '华文 HCL · 中四高级华文' }), h('small', { text: st.started ? st.studied + ' words studied · ' + st.known + ' known' : 'Word bank, flashcards, tests' }),
      h('ol', {}, ['中四 单元词语: 词句百宝箱 + 生字词 (5 units)', '中三 词语表 (4 units)', '专题词语: AI, healthy living', '闪卡 Flashcards', '测验 Tests', '阅读理解 Comprehension', '口试 Oral', '写作 Writing'].map(function (t) { return h('li', { text: t }); }))
    ]));
    wrap.appendChild(g);
  };

  PB.views = PB.views || {};
  PB.views.huawen = function () { view(); };
  ['words', 'cards', 'test', 'comprehension', 'oral', 'writing', 'import'].forEach(function (k) { PB.views['huawen-' + k] = function () { view(k); }; });
  const hs = decodeURIComponent((location.hash || '').replace(/^#/, ''));
  if (PB.views[hs] && /^huawen/.test(hs)) PB.views[hs]();
  PB.syncHuawen();
})();
