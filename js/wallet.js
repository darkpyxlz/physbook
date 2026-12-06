/* Scibook wallet and variable rewards.
   - Two currencies: coins (staked on lab predictions, earned everywhere) and gems (streak freezes, bigger rewards).
   - Mystery boxes: a random reward from a table, so rewards are not fully predictable.
   - Critical insight: a hard problem solved first try, without hints or the guide, sometimes drops a box.
     Chance rises with difficulty, there is a daily cap so it stays special, and a pity counter guarantees one
     eventually so long dry spells do not happen. */
(function () {
  'use strict';
  const h = PB.h, S = () => PB.S;
  function W() {
    const s = S();
    if (!s.wallet) {
      const r = s.rpg || {};
      // One-time conversion of the old RPG currencies.
      s.wallet = { coins: Math.round((r.gold || 0) + 40 * (r.keys || 0) + 10 * (r.frags || 0)), gems: r.gems || 0, boxes: 0, crit: {}, pity: 0, crits: 0 };
      PB.save();
    }
    return s.wallet;
  }
  const NAME = { coins: 'coins', gems: 'gems' }, ICON = { coins: '◉', gems: '💎' };
  /* Coins live in the wallet that Scibook shares with Meridian, Cytos, ChemCorp and Firmament
     (/wallet/coins.js, one record for the whole site). Scibook is the only place that creates coins;
     the games spend them. Gems stay here. Without the shared wallet (the script missing, as in a copy
     served on its own) coins stay in this save as before, and move over once it is back. */
  const C = () => (window.Coins && window.Coins.canMint && window.Coins.canMint() ? window.Coins : null);
  const label = (why) => (why ? String(why).charAt(0).toUpperCase() + String(why).slice(1) : 'Scibook reward');
  PB.wallet = {
    coins: () => (C() ? C().balance() : W().coins),
    gems: () => W().gems,
    shared: () => !!C(),
    // key: names a one-time reward, so that it pays at most once, even after a reset. Returns what was paid.
    give: function (kind, n, why, quiet, key) {
      if (kind === 'gold') kind = 'coins';
      if (kind !== 'coins' && kind !== 'gems') return 0;
      let got = n;
      if (kind === 'coins' && C()) got = C().mint(n, label(why), key ? 'scibook:' + key : undefined);
      else { W()[kind] += n; PB.save(); }
      if (PB.renderHUD) PB.renderHUD();
      if (got > 0 && !quiet && PB.toast) PB.toast('<span class="tx">' + ICON[kind] + ' +' + got + '</span> ' + NAME[kind] + (why ? ' · ' + why : ''), 'badge-t');
      return got;
    },
    spend: function (kind, n, what) {
      if (kind === 'coins' && C()) {
        const ok = C().spend(n, what || 'Scibook');
        if (ok && PB.renderHUD) PB.renderHUD();
        return ok;
      }
      if (W()[kind] < n) return false;
      W()[kind] -= n; PB.save(); if (PB.renderHUD) PB.renderHUD(); return true;
    }
  };

  /* ---------- Mystery boxes ---------- */
  const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  function roll(tier) {
    const prem = tier === 'premium', x = Math.random();
    if (x < 0.03) return { big: true, label: 'Jackpot!', rewards: [['coins', prem ? 1000 : 400], ['gems', prem ? 100 : 40]] };
    if (x < 0.13) return { label: 'Double XP boost', rewards: [['boost', 1]].concat(prem ? [['gems', rnd(10, 20)]] : []) };
    if (x < 0.20 && (S().loop || {}).freezes < 2) return { label: 'Streak freeze', rewards: [['freeze', 1]] };
    if (x < 0.50) return { label: 'Gems', rewards: [['gems', prem ? rnd(20, 50) : rnd(5, 15)]] };
    return { label: 'Coins', rewards: [['coins', prem ? rnd(180, 420) : rnd(50, 140)]] };
  }
  function apply(rewards, why, key) {
    let coins = null;
    rewards.forEach((r) => {
      if (r[0] === 'boost') { if (PB.grantBoost) PB.grantBoost(r[1], why); }
      else if (r[0] === 'freeze') { const l = S().loop || (S().loop = {}); l.freezes = Math.min(2, (l.freezes || 0) + r[1]); PB.save(); }
      else if (r[0] === 'coins') coins = (coins || 0) + (PB.wallet.give('coins', r[1], why, true, key) || 0);
      else PB.wallet.give(r[0], r[1], why, true);
    });
    if (PB.renderHUD) PB.renderHUD();
    return coins;
  }
  // key: names a one-time box (a level, a streak milestone...), whose coins can pay only once
  PB.openBox = function (tier, why, key) {
    const res = roll(tier); W().boxes++; PB.save();
    const coins = apply(res.rewards, why || 'mystery box', key);
    // a box whose coins were paid once already (before a reset) has nothing new to show
    const shown = coins === null ? res.rewards : res.rewards.map((r) => (r[0] === 'coins' ? ['coins', coins] : r)).filter((r) => r[0] !== 'coins' || r[1] > 0);
    if (PB.rewardModal && shown.length) PB.rewardModal({ icon: '🎁', eyebrow: (tier === 'premium' ? 'Premium mystery box' : 'Mystery box') + (why ? ' · ' + why : ''), title: res.label, rewards: shown, big: !!res.big, button: 'Nice' });
    return res;
  };

  /* ---------- Critical insight ---------- */
  const CHANCE = { concept: 0.03, core: 0.08, olympiad: 0.18 }, DAILY_CAP = 3, PITY = 14;
  PB.on(function (ev) {
    if (ev.type !== 'answer' || !ev.ok || !ev.p) return;
    const sol = S().solved[ev.p.id];
    if (!sol || !sol.clean || (S().guided && S().guided[ev.p.id]) || (S().hints && S().hints[ev.p.id])) return;
    const w = W(), d = PB.today();
    w.crit[d] = w.crit[d] || 0;
    if (w.crit[d] >= DAILY_CAP) return;
    w.pity++;
    if (Math.random() < (CHANCE[ev.p.level] || 0.05) * (1 + (PB.gearPerk ? PB.gearPerk('box') : 0)) || w.pity >= PITY) {
      w.pity = 0; w.crit[d]++; w.crits++;
      PB.save();
      setTimeout(() => {
        if (PB.toast) PB.toast('<span class="tx">✨ Critical insight</span> a clean first-try solve dropped a box!', 'badge-t');
        PB.openBox(ev.p.level === 'olympiad' ? 'premium' : 'common', 'critical insight', 'crit:' + d + ':' + w.crit[d]);
      }, 700);
    } else PB.save();
  });
  /* Shared dashboard row for the play features (campaign, raid, cards, journal, wild). */
  PB.playRow = function (wrap) {
    let row = wrap.querySelector('.today.play-row');
    if (!row) { row = h('div', { class: 'today play-row' }); wrap.appendChild(row); }
    return row;
  };

  /* ---------- The shared wallet: moving in, live updates, export and import ---------- */
  // Coins saved here before the shared wallet (or earned while it was missing) move into it once. The key
  // names this save and how many moves it has made, so a second tab or a reload can never move them twice.
  function migrate() {
    const c = C(), w = W();
    if (!c || !(w.coins > 0)) return;
    const key = 'scibook:carry:' + (S().created || 0) + ':' + (w.moved || 0);
    c.mint(w.coins, 'Coins saved in Scibook before the shared wallet', key);
    if (!c.minted(key)) return;
    w.moved = (w.moved || 0) + 1; w.coins = 0; PB.save();
  }
  // Coins spent in a game, or earned in another tab, show in the header and the menu at once.
  if (window.Coins) window.Coins.on(function () { if (PB.emit) PB.emit({ type: 'gold' }); });

  // Two copies of the wallet, combined so that nothing is lost and nothing is paid twice: the larger
  // earned and spent totals, every one-time reward either has paid, and both histories.
  function merge(a, b) {
    const out = { v: 1, earned: Math.max(a.earned || 0, b.earned || 0), spent: Math.max(a.spent || 0, b.spent || 0), keys: Object.assign({}, b.keys || {}, a.keys || {}), byApp: {}, log: [] };
    [a.byApp || {}, b.byApp || {}].forEach((m) => Object.keys(m).forEach((k) => { out.byApp[k] = Math.max(out.byApp[k] || 0, m[k] || 0); }));
    const seen = {};
    (a.log || []).concat(b.log || []).sort((x, y) => (y.at || 0) - (x.at || 0)).forEach((e) => {
      const id = [e.type, e.at, e.amount, e.label].join('|');
      if (!seen[id] && out.log.length < 200) { seen[id] = 1; out.log.push(e); }
    });
    return out;
  }
  // An export carries the shared wallet, so coins move to another device with the rest of your progress.
  const exportPlain = PB.exportProgress, importPlain = PB.importProgress;
  PB.exportProgress = function () {
    const c = C();
    if (!c) return exportPlain();
    const obj = JSON.parse(exportPlain());
    obj.coinsWallet = c.snapshot();
    return JSON.stringify(obj);
  };
  PB.importProgress = function (txt) {
    const obj = JSON.parse(txt);
    const snap = obj && typeof obj === 'object' ? obj.coinsWallet : null;
    if (snap) delete obj.coinsWallet;
    importPlain(JSON.stringify(obj));
    const c = C();
    if (c && snap && typeof snap === 'object') c.restore(merge(c.snapshot(), snap));
    migrate();
  };
  W();
  migrate();
})();
