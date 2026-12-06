/* Scibook coins page (#coins).
   Coins are created only here, by learning, and kept in the wallet that Scibook shares with the games on this
   site (/wallet/coins.js): Meridian, Cytos, ChemCorp and Firmament spend them. This page shows the balance,
   where coins come from, where they can be spent and the latest changes, and adds a tile to the home page. */
(function () {
  'use strict';
  const h = PB.h;
  const C = () => (PB.wallet && PB.wallet.shared && PB.wallet.shared() ? window.Coins : null);
  // the games Scibook also embeds, by their wallet id
  const INSIDE = { cytos: '#game-biology', chemcorp: '#game-chemistry', firmament: '#game-astronomy' };
  const EARN = [
    ['🎯', 'Daily goal', '110 to 310 coins a day, depending on the goal you set'],
    ['⭐', 'Chapter stars', '160 coins for a chapter’s first star, 40 for the second, a premium mystery box for the third'],
    ['✅', 'Passing a chapter', '120 coins'],
    ['🏆', 'Mastery', '40 coins at 80% mastery, and 40 more for a mastery-challenge crown'],
    ['🔥', 'Streaks', '80 coins at 7 days, then mystery boxes'],
    ['🎁', 'Mystery boxes', 'from critical insights, level-ups, streaks and finished collections'],
    ['💻', 'Code challenges', '8, 15 or 30 coins the first time each one is accepted'],
    ['🔮', 'Predictions', 'a right prediction pays back twice your stake']
  ];
  const fmt = (n) => (window.Coins ? window.Coins.format(n) : String(n));
  const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '');
  function ago(t) {
    const s = Math.max(0, (Date.now() - t) / 1000);
    if (s < 60) return 'just now';
    if (s < 3600) return Math.floor(s / 60) + ' min ago';
    if (s < 86400) return Math.floor(s / 3600) + ' h ago';
    const d = Math.floor(s / 86400);
    return d === 1 ? 'yesterday' : d + ' days ago';
  }

  function view() {
    const wrap = h('div', { class: 'wrap coins-view' });
    wrap.appendChild(h('div', { class: 'eyebrow', text: 'Earned by learning, spent in the games' }));
    wrap.appendChild(h('h1', { text: '◉ Coins & games', style: 'font-size:36px;margin-top:6px' }));
    wrap.appendChild(h('p', { class: 'lede', text: 'Coins are earned only here, by learning. They sit in one wallet shared with Meridian, Cytos, ChemCorp and Firmament, so you can spend them in any of those games in this browser.' }));
    const c = C(), t = c ? c.totals() : null;
    if (c) {
      wrap.appendChild(h('div', { class: 'stat-row' }, [[fmt(t.balance), 'coins to spend'], [fmt(t.earned), 'earned in all'], [fmt(t.spent), 'spent in all']].map((x) => h('div', { class: 'stat' }, [h('b', { text: x[0] }), h('span', { text: x[1] })]))));
    } else {
      wrap.appendChild(h('div', { class: 'plain-box' }, [h('div', { class: 'plain-ico', text: '◉' }), h('div', {}, [
        h('div', { class: 'eyebrow', text: 'Shared wallet unavailable' }),
        h('p', { text: 'You have ' + fmt(PB.wallet.coins()) + ' coins. The shared wallet did not load, so they are kept in this save for now. They move into it the next time it loads.' })
      ])]));
    }

    wrap.appendChild(h('div', { class: 'section-head' }, [h('h2', { text: 'Spend them' }), h('p', { text: 'The same coins and the same balance in every game' })]));
    const row = h('div', { class: 'today coin-games' });
    const by = t ? t.byApp : {};
    (window.Coins ? window.Coins.apps : []).forEach((a) => {
      row.appendChild(h('div', { class: 'today-card coin-game' }, [
        h('div', { class: 'eyebrow', text: a.name }),
        h('h3', { text: cap(a.blurb) }),
        h('small', { text: by[a.id] ? fmt(by[a.id]) + ' coins spent there' : 'Nothing spent there yet' }),
        h('div', { class: 'coin-game-go' }, [
          h('a', { class: 'btn small primary', href: a.href, target: '_blank', rel: 'noopener', text: 'Open ' + a.name }),
          INSIDE[a.id] ? h('a', { class: 'btn small', href: INSIDE[a.id], text: 'Play inside Scibook' }) : null
        ])
      ]));
    });
    wrap.appendChild(row);
    wrap.appendChild(h('p', { class: 'coin-note', text: 'Here in Scibook, coins also level up lab equipment and back your predictions' + (by.scibook ? ' (' + fmt(by.scibook) + ' spent so far).' : '.') }));

    wrap.appendChild(h('div', { class: 'section-head' }, [h('h2', { text: 'Earn them' }), h('p', { text: 'Only learning creates coins' })]));
    const earn = h('div', { class: 'coin-earn' });
    EARN.forEach((e) => earn.appendChild(h('div', { class: 'coin-earn-row' }, [h('span', { class: 'coin-earn-ico', text: e[0] }), h('b', { text: e[1] }), h('span', { text: e[2] })])));
    wrap.appendChild(earn);

    if (c) {
      const list = c.history(12);
      wrap.appendChild(h('div', { class: 'section-head' }, [h('h2', { text: 'Latest' }), h('p', {}, [h('a', { href: window.Coins.links.wallet, target: '_blank', rel: 'noopener', text: 'Full history in the wallet' })])]));
      if (!list.length) wrap.appendChild(h('p', { class: 'empty', text: 'No coins yet. Reach your daily goal or earn a chapter star to get your first.' }));
      else {
        const log = h('div', { class: 'coin-log' });
        list.forEach((e) => log.appendChild(h('div', { class: 'coin-log-row ' + e.type }, [
          h('b', { text: (e.type === 'spend' ? '−' : '+') + fmt(e.amount) }),
          h('span', { text: e.label || (e.type === 'spend' ? 'Spent' : 'Earned') }),
          h('small', { text: (e.appName || 'Scibook') + ' · ' + ago(e.at) })
        ])));
        wrap.appendChild(log);
      }
    }
    PB.setView([wrap], 'coins');
  }
  PB.views = PB.views || {};
  PB.views.coins = view;

  // While this page is open, redraw it when coins change (spent in a game, or earned in another tab).
  if (window.Coins) window.Coins.on(function () {
    if (location.hash !== '#coins' || !document.querySelector('.coins-view')) return;
    const y = window.scrollY;
    view();
    window.scrollTo(0, y);
  });

  // Home tile.
  const prevHome = PB.homeTop;
  PB.homeTop = function (wrap) {
    if (prevHome) prevHome(wrap);
    if (!PB.wallet) return;
    const row = PB.playRow(wrap);
    row.appendChild(h('a', { class: 'today-card coins', href: '#coins' }, [
      h('div', { class: 'eyebrow', text: '◉ Coins & games' }),
      h('h3', { text: fmt(PB.wallet.coins()) + ' coins' }),
      h('small', { text: 'Spend them in Meridian, Cytos, ChemCorp and Firmament' })
    ]));
  };
})();
