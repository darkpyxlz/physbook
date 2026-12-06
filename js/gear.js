/* Scibook lab equipment (#gear): pull for real scientific instruments, equip them, level them up.
   Data (instruments, icons, banners): js/gear-items.js.
   - Pulls cost pull tickets, never coins. Tickets: ten to start, one each day you reach your daily goal, or
     💎 50 each; when tickets run short, the pull buttons make up the difference in gems.
   - Two featured banners run at a time and change every three days. Each puts one limited legendary and three
     epics on rate-up; limited legendaries appear nowhere else. The permanent Lab Supplies banner has the six
     standard legendaries. Pity and guarantees are shared by the featured banners and carry over:
     an epic or better at least every 10 pulls, a legendary at most every 55 (the chance climbs from pull 41),
     and half of featured legendaries are the banner's own, with the next guaranteed after a miss.
   - Equip one instrument at each of six stations, one per subject. Each adds bonus XP in its subject; epic and
     legendary instruments add a perk. Duplicates raise the mark (Mk I to Mk V); coins raise the level
     (Lv 1 to Lv 10). Both strengthen the effects. */
(function () {
  'use strict';
  const h = PB.h, S = () => PB.S, D = PB.GEAR;
  const DAY = 86400000;
  const SUBS = ['maths', 'physics', 'chemistry', 'biology', 'astronomy', 'computing'];
  const STATION = { maths: 'Maths desk', physics: 'Physics bench', chemistry: 'Fume cupboard', biology: 'Biology bench', astronomy: 'Observatory', computing: 'Workstation' };
  const TIER = { 3: 'Rare', 4: 'Epic', 5: 'Legendary' };
  const MK = ['', 'Mk I', 'Mk II', 'Mk III', 'Mk IV', 'Mk V'];
  const XP_PCT = { 3: [4, 5, 6, 7, 8], 4: [7, 8, 10, 12, 14], 5: [12, 14, 17, 20, 24] };
  const fmtX = (x) => String(Math.round(x * 100) / 100);
  const PERKS = {
    coins: { 4: [5, 6, 7, 8, 10], 5: [12, 14, 17, 20, 24], text: (v) => '+' + v + '% coins from everything you earn' },
    gems: { 4: [2, 3, 3, 4, 5], 5: [5, 6, 7, 8, 10], text: (v) => v + '% chance of +1 💎 on every first-try solve' },
    box: { 4: [15, 18, 22, 26, 30], 5: [40, 48, 56, 64, 80], text: (v) => 'Critical insights (mystery boxes for clean solves) ' + v + '% more likely' },
    combo: { 4: [15, 18, 22, 26, 30], 5: [40, 48, 56, 64, 80], text: (v) => '+' + v + '% combo bonus XP' },
    boost: { 4: [3, 3, 4, 5, 6], 5: [8, 9, 11, 13, 16], text: (v) => 'Double XP boosts last ' + v + ' minutes longer' },
    stake: { 4: [20, 25, 30, 35, 40], 5: [50, 60, 70, 80, 100], text: (v) => 'Right lab predictions pay back ×' + fmtX(2 + v / 100) + ' your stake (normally ×2)' },
    card: { 4: [5, 6, 7, 8, 10], 5: [12, 14, 17, 20, 24], text: (v) => v + '% chance a collection card drops one rarity higher' },
    quest: { 4: [15, 18, 22, 26, 30], 5: [40, 48, 56, 64, 80], text: (v) => '+' + v + '% XP from daily quests' },
    freeze: { 4: [5, 6, 7, 8, 10], 5: [12, 14, 17, 20, 24], text: (v) => v + '% chance of a free streak freeze each day you reach your daily goal' },
    ticket: { 4: [8, 10, 12, 14, 16], 5: [20, 24, 28, 34, 40], text: (v) => v + '% chance of a bonus pull ticket each day you reach your daily goal' },
    allxp: { 4: [1, 1.5, 2, 2.5, 3], 5: [3, 3.5, 4, 4.5, 5], text: (v) => '+' + v + '% XP in every subject' }
  };
  const TICKET_GEMS = 50, TEN_TICKETS_GEMS = 450, RECYCLE = { 3: 15, 4: 60, 5: 300 }, START_TICKETS = 10;
  const LV_MAX = 10, LV_COST = { 3: 30, 4: 60, 5: 120 }, LV_STEP = 0.05;
  const BASE5 = 0.016, SOFT5 = 40, STEP5 = 0.07, HARD5 = 55, BASE4 = 0.10, HARD4 = 10, PERIOD = 3;
  const SVG = (inner) => '<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + inner + '</svg>';
  const CRATE = '<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" aria-hidden="true"><path d="M10 22L32 12L54 22V46L32 56L10 46Z" fill="currentColor" fill-opacity=".08"/><path d="M10 22L32 32L54 22M32 32V56"/><path d="M21 17L43 27" opacity=".6"/><text x="32" y="47" font-size="14" text-anchor="middle" fill="currentColor" stroke="none" font-weight="800">?</text></svg>';

  const ITEMS = D.items, SUP = D.supplies;
  const BY = {}; ITEMS.concat(SUP).forEach((x) => { BY[x.id] = x; });
  const LEG = ITEMS.filter((x) => x.r === 5), STD_LEG = LEG.filter((x) => !x.lim), EPIC = ITEMS.filter((x) => x.r === 4), RARE = ITEMS.filter((x) => x.r === 3).concat(SUP);
  const BAN = {}; D.banners.forEach((b) => { BAN[b.id] = b; });
  const STANDARD = { id: 'standard', name: 'Lab Supplies', text: 'The permanent banner. Its legendaries are the six standard ones (no limited instruments), every epic and rare can turn up, and it keeps a pity counter of its own.' };

  /* ---------- Rotation ---------- */
  const dayNum = (d) => { d = d || new Date(); return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY); };
  function rotation(offset) {
    const p = Math.floor(dayNum() / PERIOD) + (offset || 0), n = D.periods.length, q = D.periods[((p % n) + n) % n];
    const e = new Date((p + 1) * PERIOD * DAY);
    return { period: p, pair: [BAN[q[0]], BAN[q[1]]], epics: q[2], end: new Date(e.getUTCFullYear(), e.getUTCMonth(), e.getUTCDate()) };
  }
  const bannerFor = (kind, rot) => (kind === 'a' ? (rot || rotation()).pair[0] : kind === 'b' ? (rot || rotation()).pair[1] : null);
  function nextShow(legId) {
    for (let k = 0; k <= D.periods.length; k++) {
      const r = rotation(k), b = r.pair.find((x) => x.leg === legId);
      if (b) return { banner: b, now: k === 0, from: k ? rotation(k - 1).end : null, until: r.end };
    }
    return null;
  }
  function left(t) {
    const ms = Math.max(0, t - Date.now()), d = Math.floor(ms / DAY), hh = Math.floor((ms % DAY) / 3600000), m = Math.floor((ms % 3600000) / 60000);
    return d ? d + 'd ' + hh + 'h' : hh ? hh + 'h ' + m + 'm' : Math.max(1, m) + 'm';
  }
  const dateStr = (t) => t.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });

  /* ---------- State ---------- */
  const give0 = PB.wallet.give;
  function G() {
    const s = S();
    if (!s.gear) {
      s.gear = { own: {}, eq: {}, lv: {}, tickets: START_TICKETS, pity: { f5: 0, f4: 0, s5: 0, s4: 0 }, guar5: false, guar4: false, pulls: 0, hist: [], seen: {}, stats: { xp: 0, coins: 0, gems: 0, recycled: 0 } };
      PB.save();
    }
    const g = s.gear;
    g.own = g.own || {}; g.eq = g.eq || {}; g.lv = g.lv || {}; g.pity = g.pity || { f5: 0, f4: 0, s5: 0, s4: 0 }; g.hist = g.hist || []; g.seen = g.seen || {}; g.stats = g.stats || { xp: 0, coins: 0, gems: 0, recycled: 0 };
    return g;
  }
  // The science garden used to be the coin sink. Refund what it cost (minus what harvests paid back)
  // and give a pull ticket for each species grown, then drop its save data.
  function migrateGarden() {
    const s = S();
    if (!s.garden) return;
    const gd = s.garden, g = G();
    const refund = Math.max(0, Math.round((gd.coinsOut || 0) - (gd.coinsIn || 0))), species = Object.keys(gd.herb || {}).length;
    delete s.garden;
    if (refund) give0('coins', refund, 'garden refund', true, 'garden-refund');
    g.tickets += species;
    PB.save();
    if ((refund || species) && PB.rewardModal) setTimeout(() => PB.rewardModal({ icon: '🔬', eyebrow: 'The science garden has closed', title: 'Meet the lab equipment', text: 'Pull for real scientific instruments with pull tickets and level them up with coins in <a href="#gear">Lab equipment</a>. You get back what the garden cost you, minus what harvests paid, and a pull ticket for every species in your herbarium.', rewards: [refund ? ['coins', refund] : null, species ? ['ticket', species] : null].filter(Boolean), button: 'Great', big: true }), 1500);
  }

  /* ---------- Effects ---------- */
  const r1 = (x) => Math.round(x * 10) / 10;
  const mkOf = (id) => Math.min(5, G().own[id] || 0);
  const lvOf = (id) => Math.max(1, Math.min(LV_MAX, G().lv[id] || 1));
  const lvMult = (lv) => 1 + LV_STEP * (lv - 1);
  function equipped(sub) { const id = G().eq[sub]; return id && BY[id] && G().own[id] ? BY[id] : null; }
  const xpPct = (it, mk, lv) => r1(XP_PCT[it.r][(mk || mkOf(it.id) || 1) - 1] * lvMult(lv || lvOf(it.id)));
  function perkVal(it, mk, lv) {
    if (!it.perk) return 0;
    const v = PERKS[it.perk][it.r][(mk || mkOf(it.id) || 1) - 1] * lvMult(lv || lvOf(it.id));
    return it.perk === 'boost' ? Math.round(v) : r1(v);
  }
  function perk(type) {
    let t = 0;
    SUBS.forEach((sub) => { const it = equipped(sub); if (it && it.perk === type) t += perkVal(it); });
    if (type === 'boost') return t;
    if (type === 'combo') t = Math.min(t, 100);
    return Math.min(t, 100) / 100;
  }
  PB.gearPerk = perk;
  const sround = (x) => { const fl = Math.floor(x); return fl + (Math.random() < x - fl ? 1 : 0); };
  const subOfCh = (id) => { const c = id && PB.chapter(id); return c ? c.subject : null; };
  function routeSub() { const m = /^#ch-(.+?)(--.*)?$/.exec(location.hash || ''); return m ? subOfCh(decodeURIComponent(m[1])) : null; }

  // Which subject is this XP for? Problems, sections and labs say so directly; quick checks, worked examples,
  // guided steps and predictions happen on a chapter page; gym drills announce their chapter just before paying.
  let ctx = null, drillCtx = null;
  const wrapCtx = (name, subOf) => { const o = PB[name]; if (!o) return; PB[name] = function () { const prev = ctx; ctx = subOf.apply(null, arguments); try { return o.apply(this, arguments); } finally { ctx = prev; } }; };
  wrapCtx('check', (p) => (p ? subOfCh(p.chapter) : null));
  wrapCtx('markRead', (chId) => subOfCh(chId));
  wrapCtx('markLab', (chId) => subOfCh(chId));
  const ALLOW = /^(Solved |Read a section|Explored a lab|Quick check|Worked example|Explained it|Guided step|Prediction right|Tested a prediction|Gym ×|Code challenge|Terminal mission)/;
  function bonusXP(n, why) { G().stats.xp += n; PB.save(); setTimeout(() => PB.addXP(n, why), 0); }
  PB.on((ev) => {
    if (ev.type === 'drill' && ev.chapter) { drillCtx = subOfCh(ev.chapter); setTimeout(() => { drillCtx = null; }, 0); return; }
    if (ev.type === 'answer' && ev.ok && ev.p) {
      const sol = S().solved[ev.p.id], p = perk('gems');
      if (p > 0 && sol && sol.clean && Math.random() < p) { G().stats.gems++; give0('gems', 1, 'lab equipment'); }
      return;
    }
    if (ev.type === 'goal') {
      const pf = perk('freeze'), pt = perk('ticket'), l = S().loop || (S().loop = {});
      if (pf > 0 && (l.freezes || 0) < 2 && Math.random() < pf) { l.freezes = (l.freezes || 0) + 1; if (PB.toast) PB.toast('<span class="tx">🧊 +1</span> streak freeze from your lab equipment', 'badge-t'); }
      if (pt > 0 && Math.random() < pt) { G().tickets++; if (PB.toast) PB.toast('<span class="tx">🎟 +1</span> bonus pull ticket from your lab equipment', 'badge-t'); }
      PB.save(); if (PB.renderHUD) PB.renderHUD();
      return;
    }
    if (ev.type !== 'xp' || !(ev.amount > 0)) return;
    const why = String(ev.reason || '');
    if (/^Combo ×/.test(why)) { const b = sround(ev.amount * perk('combo')); if (b > 0) bonusXP(b, 'Lab gear · combo'); return; }
    if (/^(Quest: |All daily quests)/.test(why)) { const b = sround(ev.amount * perk('quest')); if (b > 0) bonusXP(b, 'Lab gear · quests'); return; }
    if (!ALLOW.test(why)) return;
    const sub = ctx || drillCtx || (/^(Code challenge|Terminal mission)/.test(why) ? 'computing' : routeSub());
    const it = sub && equipped(sub), pct = (it ? xpPct(it) / 100 : 0) + perk('allxp');
    const b = sround(ev.amount * pct);
    if (b > 0) bonusXP(b, 'Lab gear' + (it ? ' · ' + it.n : ''));
  });
  // Coin perk: every coin you earn, except refunds and returned stakes, is topped up.
  PB.wallet.give = function (kind, n, why, quiet, key) {
    if ((kind === 'coins' || kind === 'gold') && n > 0 && why !== 'prediction') {
      const b = sround(n * perk('coins'));
      if (b > 0) { n += b; G().stats.coins += b; }
    }
    return give0.call(this, kind, n, why, quiet, key);
  };

  /* ---------- Pulling (tickets only; gems cover a shortfall) ---------- */
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const p5 = (n) => (n >= HARD5 ? 1 : n > SOFT5 ? Math.min(1, BASE5 + STEP5 * (n - SOFT5)) : BASE5);
  function rollOne(kind) {
    const g = G(), rot = rotation(), b = bannerFor(kind, rot), k = b ? 'f' : 's';
    g.pity[k + '5']++; g.pity[k + '4']++;
    let r = 3;
    if (Math.random() < p5(g.pity[k + '5'])) r = 5;
    else if (g.pity[k + '4'] >= HARD4 || Math.random() < BASE4) r = 4;
    if (r === 5) { g.pity[k + '5'] = 0; g.pity[k + '4'] = 0; } else if (r === 4) g.pity[k + '4'] = 0;
    let it, feat = false;
    if (r === 5) {
      if (b) { if (g.guar5 || Math.random() < 0.5) { it = BY[b.leg]; g.guar5 = false; feat = true; } else { it = pick(STD_LEG); g.guar5 = true; } } else it = pick(STD_LEG);
    } else if (r === 4) {
      if (b) { if (g.guar4 || Math.random() < 0.5) { it = BY[pick(rot.epics)]; g.guar4 = false; feat = true; } else { it = pick(EPIC.filter((x) => rot.epics.indexOf(x.id) < 0)); g.guar4 = true; } } else it = pick(EPIC);
    } else it = pick(RARE);
    return grant(it, b ? b.id : 'standard', feat);
  }
  function grant(it, bid, feat) {
    const g = G(), res = { it: it, r: it.r, feat: feat };
    g.pulls++;
    if (it.supply) {
      if (it.supply === 'boost') { const l = S().loop2 || (S().loop2 = {}); l.boosts = (l.boosts || 0) + 1; res.note = '+1 Double XP boost'; }
      else if (it.supply === 'freeze') { const l = S().loop || (S().loop = {}); if ((l.freezes || 0) < 2) { l.freezes = (l.freezes || 0) + 1; res.note = '+1 streak freeze'; } else { give0('gems', 10, null, true); res.note = 'Freezes full: 💎 10'; } }
      else if (it.supply === 'coins') { give0('coins', 50, 'lab equipment: coin pouch', true); res.note = '◉ +50'; }
      else { give0('gems', 8, null, true); res.note = '💎 +8'; }
    } else {
      const had = g.own[it.id] || 0;
      if (had >= 5) { give0('coins', RECYCLE[it.r], 'lab equipment: recycled ' + it.n, true); g.stats.recycled += RECYCLE[it.r]; res.mk = 5; res.note = 'Mk V already: ◉ +' + RECYCLE[it.r]; }
      else {
        g.own[it.id] = had + 1; res.mk = had + 1;
        if (!had) { res.isNew = true; g.seen[it.id] = 0; if (!equipped(it.sub)) { g.eq[it.sub] = it.id; res.equipped = true; } }
        res.note = !had ? (res.equipped ? 'New · equipped' : 'New') : MK[had] + ' → ' + MK[had + 1];
      }
    }
    g.hist.unshift([Date.now(), bid, it.id]);
    if (g.hist.length > 60) g.hist.length = 60;
    return res;
  }
  function cost(count) { const t = Math.min(G().tickets, count); return { tickets: t, gems: (count - t) * TICKET_GEMS }; }
  const priceText = (c) => [c.tickets ? '🎟 ' + c.tickets : null, c.gems ? '💎 ' + c.gems : null].filter(Boolean).join(' + ');
  function doPull(kind, count) {
    const c = cost(count);
    if (PB.wallet.gems() < c.gems) return;
    if (c.gems && !PB.wallet.spend('gems', c.gems)) return;
    G().tickets -= c.tickets;
    const res = [];
    for (let i = 0; i < count; i++) res.push(rollOne(kind));
    PB.save();
    if (PB.renderHUD) PB.renderHUD();
    if (PB.checkBadges) PB.checkBadges();
    PB.emit({ type: 'gearpull', count: count });
    reveal(res, kind, count);
  }
  function equip(sub, id) {
    const g = G();
    if (id && (!BY[id] || BY[id].sub !== sub || !g.own[id])) return;
    if (id) g.eq[sub] = id; else delete g.eq[sub];
    PB.save();
    if (PB.checkBadges) PB.checkBadges();
  }
  const lvCost = (it) => LV_COST[it.r] * lvOf(it.id);
  function levelUp(id) {
    const it = BY[id], g = G();
    if (!it || it.supply || !g.own[id] || lvOf(id) >= LV_MAX) return false;
    if (!PB.wallet.spend('coins', lvCost(it), 'Lab equipment: ' + it.n + ' to Lv ' + (lvOf(id) + 1))) return false;
    g.lv[id] = lvOf(id) + 1; PB.save();
    if (PB.renderHUD) PB.renderHUD();
    if (PB.checkBadges) PB.checkBadges();
    if (PB.toast) PB.toast('<span class="tx">▲ Lv ' + g.lv[id] + '</span> ' + it.n, 'badge-t');
    return true;
  }

  /* ---------- Pieces of UI ---------- */
  const iconHTML = (it) => '<span class="gi">' + (it.supply ? '<span class="gi-emoji">' + it.emoji + '</span>' : SVG(D.icons[it.id]())) + '</span>';
  // o.show: full colour even if not owned (banners, detail window); o.mk / o.fresh: the mark and NEW flag to show
  // instead of the current state (pull results show what each copy did).
  function tile(it, size, extra, o) {
    o = o || {};
    const mk = it.supply ? 0 : (o.mk != null ? o.mk : mkOf(it.id)), own = !!it.supply || mk > 0 || o.show, owned = !it.supply && mkOf(it.id) > 0;
    const fresh = o.fresh != null ? o.fresh : !it.supply && mk > 0 && G().seen[it.id] === 0;
    const sub = [it.lim ? 'Limited' : null, owned ? 'Lv ' + lvOf(it.id) : null].filter(Boolean).join(' · ');
    return h('div', { class: 'gtile r' + it.r + ' ' + (size || 'md') + (own ? '' : ' locked') + (fresh ? ' fresh' : '') + (it.lim ? ' lim' : '') + (extra ? ' ' + extra : '') }, [
      h('div', { class: 'gt-ic', html: iconHTML(it) }),
      h('div', { class: 'gt-name', text: it.n }),
      h('div', { class: 'gt-stars', text: '★'.repeat(it.r) }),
      sub ? h('div', { class: 'gt-sub', text: sub }) : null,
      mk ? h('span', { class: 'gt-mk', text: MK[mk] }) : null
    ]);
  }
  const fxLines = (it, mk) => [h('span', {}, [h('b', { text: '+' + xpPct(it, mk) + '% ' + PB.subject(it.sub).name.toLowerCase() + ' XP' })]), it.perk ? h('span', { text: PERKS[it.perk].text(perkVal(it, mk)) }) : null];
  function upButton(it, small) {
    const lv = lvOf(it.id);
    if (lv >= LV_MAX) return h('span', { class: 'gs-max', text: 'Lv ' + LV_MAX + ' · fully levelled' });
    const c = lvCost(it), ok = PB.wallet.coins() >= c;
    return h('button', { class: 'btn ' + (small ? 'small ' : '') + 'gs-up', type: 'button', disabled: ok ? null : 'disabled', title: ok ? null : 'You need ◉ ' + (c - PB.wallet.coins()) + ' more', text: '▲ Level up to Lv ' + (lv + 1) + ' · ◉ ' + c, onclick: () => { if (levelUp(it.id)) view(); } });
  }
  function wallet() {
    const g = G(), owned = ITEMS.filter((x) => g.own[x.id]).length;
    const chip = (ic, v, lbl) => h('span', { class: 'gw' }, [ic + ' ' + v, h('small', { text: lbl })]);
    return h('div', { class: 'gear-wallet' }, [chip('🎟', g.tickets, g.tickets === 1 ? 'pull ticket' : 'pull tickets'), chip('💎', PB.wallet.gems(), 'gems'), chip('◉', PB.wallet.coins(), 'coins for levels'), chip('🔬', owned + ' / ' + ITEMS.length, 'instruments')]);
  }
  function pityLine(kind) {
    const g = G(), k = kind === 'standard' ? 's' : 'f';
    const to5 = HARD5 - g.pity[k + '5'], to4 = HARD4 - g.pity[k + '4'];
    const parts = [h('span', {}, ['Legendary within ', h('b', { text: String(to5) }), ' pull' + (to5 === 1 ? '' : 's')]), h('span', {}, ['epic or better within ', h('b', { text: String(to4) })])];
    if (kind !== 'standard') parts.push(h('span', { class: g.guar5 ? 'gb-guar' : '' }, [g.guar5 ? 'next legendary is guaranteed to be featured' : 'next legendary: 50% featured']));
    return h('div', { class: 'gb-pity' }, parts);
  }
  function pullButtons(kind) {
    const btn = (count) => {
      const c = cost(count), ok = PB.wallet.gems() >= c.gems;
      return h('button', { class: 'btn gb-pull' + (count === 10 ? ' primary' : ''), type: 'button', disabled: ok ? null : 'disabled', title: ok ? (c.gems ? 'Uses 💎 ' + c.gems + ' for the tickets you are missing' : null) : 'You need ' + (count - c.tickets) + ' more ticket' + (count - c.tickets === 1 ? '' : 's') + ' (or 💎 ' + c.gems + ')', onclick: () => doPull(kind, count) }, [h('b', { text: 'Pull ×' + count }), h('small', { text: priceText(c) })]);
    };
    return h('div', { class: 'gb-actions' }, [btn(1), btn(10)]);
  }
  function rates(kind) {
    const b = bannerFor(kind);
    return h('details', { class: 'gb-rates' }, [h('summary', { text: 'Odds and rules' }), h('ul', {}, [
      h('li', { text: 'Each pull: legendary 1.6%, epic 10%, rare 88.4%. From the 41st pull without a legendary the chance rises by 7 points a pull, and the 55th is always legendary: about one legendary every 32 pulls on average. The 10th pull without an epic or better is always epic or better.' }),
      b ? h('li', { text: 'Half of the legendaries here are ' + BY[b.leg].n + '. The other half are one of the six standard legendaries, and then the next legendary on either featured banner is guaranteed to be featured. Half of the epics are one of the three featured epics, with the same guarantee. The two featured banners share pity, and it all carries over when the banners change.' }) : h('li', { text: 'Every standard legendary and every epic is equally likely. Limited legendaries never appear here. This banner keeps its own pity counter.' }),
      h('li', { text: 'Limited legendaries appear only on their own featured banner, which returns every 27 days.' }),
      h('li', { text: 'A pull costs one ticket on any banner; coins cannot buy pulls. Tickets: one each day you reach your daily goal, or 💎 ' + TICKET_GEMS + ' each. If you are short, the pull buttons use gems for the missing tickets.' }),
      h('li', { text: 'Rare pulls include supplies: Double XP charges, streak freezes and coin and gem pouches.' }),
      h('li', { text: 'Duplicates raise an instrument’s mark, up to Mk V; after Mk V a duplicate is recycled for coins (rare ◉ ' + RECYCLE[3] + ', epic ◉ ' + RECYCLE[4] + ', legendary ◉ ' + RECYCLE[5] + '). Coins raise its level, up to Lv ' + LV_MAX + ' (+' + Math.round(LV_STEP * 100) + '% to every effect per level).' })
    ])]);
  }
  function bannerPanel(kind) {
    if (kind !== 'standard') {
      const rot = rotation(), b = bannerFor(kind, rot), L = BY[b.leg], nx = rotation(1);
      return h('section', { class: 'gear-banner', style: '--bc: var(--s-' + L.sub + ')' }, [
        h('button', { class: 'gb-art', type: 'button', 'aria-label': 'About ' + L.n, onclick: () => show(L.id) }, [tile(L, 'xl', 'glow', { show: true })]),
        h('div', { class: 'gb-info' }, [
          h('div', { class: 'eyebrow' }, ['Featured banner · limited · ', h('span', { class: 'gb-left', 'data-end': String(+rot.end), text: 'ends in ' + left(rot.end) })]),
          h('h2', { text: b.name }),
          h('p', { class: 'gb-blurb', text: b.text }),
          h('div', { class: 'gb-feat-lbl', text: 'Rate-up: ' + L.n + ' (limited) and three epics' }),
          h('div', { class: 'gb-feat' }, rot.epics.map((id) => h('button', { class: 'gb-mini', type: 'button', onclick: () => show(id) }, [tile(BY[id], 'sm', '', { show: true })]))),
          pityLine(kind), pullButtons(kind), rates(kind),
          h('div', { class: 'gb-next' }, ['Next, from ' + dateStr(rot.end) + ': ', h('b', { text: nx.pair[0].name }), ' (' + BY[nx.pair[0].leg].n + ') and ', h('b', { text: nx.pair[1].name }), ' (' + BY[nx.pair[1].leg].n + ')'])
        ])
      ]);
    }
    return h('section', { class: 'gear-banner std', style: '--bc: var(--accent)' }, [
      h('div', { class: 'gb-art std-art' }, STD_LEG.map((x) => h('button', { class: 'gb-mini', type: 'button', onclick: () => show(x.id) }, [tile(x, 'sm', '', { show: true })]))),
      h('div', { class: 'gb-info' }, [
        h('div', { class: 'eyebrow', text: 'Standard banner · always open' }),
        h('h2', { text: STANDARD.name }),
        h('p', { class: 'gb-blurb', text: STANDARD.text }),
        pityLine('standard'), pullButtons('standard'), rates('standard')
      ])
    ]);
  }
  function bench() {
    const g = G(), grid = h('div', { class: 'gear-bench' });
    SUBS.forEach((sub) => {
      const it = equipped(sub), sj = PB.subject(sub);
      const mine = ITEMS.filter((x) => x.sub === sub && g.own[x.id]).sort((a, b) => b.r - a.r || mkOf(b.id) - mkOf(a.id) || lvOf(b.id) - lvOf(a.id));
      grid.appendChild(h('div', { class: 'gs-station', style: '--bc: var(--s-' + sub + ')' }, [
        h('div', { class: 'gs-head' }, [h('span', { class: 'gs-mark', text: sj.mark }), h('b', { text: STATION[sub] }), h('small', { text: sj.name })]),
        it ? h('button', { class: 'gs-item', type: 'button', onclick: () => show(it.id) }, [tile(it, 'md'), h('div', { class: 'gs-fx' }, fxLines(it))])
          : h('div', { class: 'gs-empty', text: mine.length ? 'Empty: choose an instrument below' : 'No ' + sj.name.toLowerCase() + ' instruments yet' }),
        it ? h('div', { class: 'gs-uprow' }, [upButton(it, true)]) : null,
        mine.length > 1 || (mine.length && !it) ? h('div', { class: 'gs-pick', role: 'group', 'aria-label': 'Choose the ' + STATION[sub].toLowerCase() + ' instrument' }, mine.map((x) => h('button', { class: 'gs-opt r' + x.r + (it && it.id === x.id ? ' on' : ''), type: 'button', title: x.n + ' ' + MK[mkOf(x.id)] + ' · Lv ' + lvOf(x.id), 'aria-label': 'Equip ' + x.n, 'aria-pressed': it && it.id === x.id ? 'true' : 'false', html: iconHTML(x), onclick: () => { equip(sub, x.id); view(); } }))) : null
      ]));
    });
    const lines = [];
    SUBS.forEach((sub) => { const it = equipped(sub); if (it) lines.push('+' + xpPct(it) + '% ' + PB.subject(sub).name.toLowerCase() + ' XP (' + it.n + ')'); });
    Object.keys(PERKS).forEach((k) => { const holders = SUBS.map(equipped).filter((it) => it && it.perk === k); if (holders.length) { const v = r1(holders.reduce((a, it) => a + perkVal(it), 0)); lines.push(PERKS[k].text(k === 'combo' ? Math.min(v, 100) : v) + ' (' + holders.map((x) => x.n).join(', ') + ')'); } });
    const st = g.stats;
    return h('section', { class: 'gear-sec' }, [
      h('h2', { text: 'Your lab bench' }),
      h('p', { class: 'gear-note', text: 'One instrument per station. Each gives bonus XP when you study its subject (problems, reading, labs, quick checks and drills); epic and legendary instruments also add a perk that works everywhere. Spend coins to level up an instrument: every level adds 5% to its effects.' }),
      grid,
      h('div', { class: 'gear-fx' }, [h('b', { text: lines.length ? 'Active boosts' : 'No boosts yet: pull an instrument to fill a station.' }), lines.length ? h('ul', {}, lines.map((t) => h('li', { text: t }))) : null,
        st.xp || st.coins || st.gems ? h('small', { text: 'So far your equipment has earned you +' + st.xp + ' XP, ◉ ' + st.coins + ' and 💎 ' + st.gems + '.' }) : null])
    ]);
  }
  function exchange() {
    const g = G();
    const buy = (n, gems) => h('button', { class: 'btn small', type: 'button', disabled: PB.wallet.gems() >= gems ? null : 'disabled', text: '🎟 ' + n + ' for 💎 ' + gems, onclick: () => { if (!PB.wallet.spend('gems', gems)) return; g.tickets += n; PB.save(); if (PB.renderHUD) PB.renderHUD(); view(); } });
    return h('section', { class: 'gear-sec gear-xch' }, [h('h2', { text: 'Pull tickets' }), h('p', { class: 'gear-note', text: 'You have 🎟 ' + g.tickets + ' and 💎 ' + PB.wallet.gems() + '. Pulls cost tickets, never coins. Reaching your daily goal gives a ticket every day; you can also trade gems:' }), h('div', { class: 'gb-actions' }, [buy(1, TICKET_GEMS), buy(10, TEN_TICKETS_GEMS)])]);
  }
  function collection() {
    const g = G(), owned = ITEMS.filter((x) => g.own[x.id]).length;
    const sec = h('section', { class: 'gear-sec' }, [h('h2', { text: 'Collection · ' + owned + ' of ' + ITEMS.length + ' instruments' }), h('p', { class: 'gear-note', text: 'Every instrument is real. Open one to read what it does, where it is used in the book and what it gives at each mark and level. Limited legendaries can only be pulled while their banner is featured.' })]);
    SUBS.forEach((sub) => {
      const list = ITEMS.filter((x) => x.sub === sub).sort((a, b) => b.r - a.r || (a.lim ? 1 : 0) - (b.lim ? 1 : 0));
      sec.append(h('h3', { class: 'gc-sub', style: '--bc: var(--s-' + sub + ')', text: PB.subject(sub).mark + ' ' + STATION[sub] + ' · ' + list.filter((x) => g.own[x.id]).length + '/' + list.length }), h('div', { class: 'gear-coll' }, list.map((x) => h('button', { class: 'gc-btn', type: 'button', 'aria-label': x.n + ', ' + TIER[x.r] + (x.lim ? ', limited' : '') + (g.own[x.id] ? ', ' + MK[mkOf(x.id)] + ', level ' + lvOf(x.id) : ', not owned yet'), onclick: () => show(x.id) }, [tile(x, 'md')]))));
    });
    sec.append(h('h3', { class: 'gc-sub', text: '📦 Supplies (from rare pulls)' }), h('div', { class: 'gear-coll' }, SUP.map((x) => h('button', { class: 'gc-btn', type: 'button', onclick: () => show(x.id) }, [tile(x, 'md')]))));
    return sec;
  }
  function history() {
    const g = G();
    if (!g.hist.length) return null;
    const ago = (t) => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' d ago'; };
    const bname = (id) => (id === 'standard' ? STANDARD.name : (BAN[id] || {}).name || id);
    return h('section', { class: 'gear-sec' }, [h('details', { class: 'gear-hist' }, [h('summary', { text: 'Pull history (last ' + Math.min(30, g.hist.length) + ' of ' + g.pulls + ')' }), h('ol', {}, g.hist.slice(0, 30).map((e) => { const it = BY[e[2]]; return it ? h('li', { class: 'r' + it.r }, [h('span', { class: 'gh-stars', text: '★'.repeat(it.r) }), h('b', { text: it.n }), h('small', { text: bname(e[1]) + ' · ' + ago(e[0]) })]) : null; }))])]);
  }

  /* ---------- Detail window ---------- */
  function show(id) {
    const it = BY[id];
    if (!it) return;
    const g = G(), mk = it.supply ? 0 : mkOf(id), own = mk > 0;
    if (own && g.seen[id] === 0) { g.seen[id] = 1; PB.save(); }
    const close = () => { ov.remove(); document.removeEventListener('keydown', esc, true); if (location.hash === '#gear') view(); };
    const esc = (e) => { if (e.key === 'Escape') { e.preventDefault(); close(); } };
    const ch = it.ch && PB.chapter(it.ch);
    let avail = null;
    if (it.r === 5 && it.lim) { const n = nextShow(it.id); avail = n ? (n.now ? 'Limited legendary: featured now on ' + n.banner.name + ', until ' + dateStr(n.until) + '.' : 'Limited legendary: only on its own banner, ' + n.banner.name + ', next from ' + dateStr(n.from) + '.') : 'Limited legendary.'; }
    else if (it.r === 5) avail = 'Standard legendary: on Lab Supplies, and whenever a featured legendary pull misses.';
    const body = [h('div', { class: 'gd-top' }, [tile(it, 'lg', '', { show: true, fresh: false }), h('div', {}, [
      h('div', { class: 'eyebrow', text: TIER[it.r] + (it.lim ? ' · limited' : '') + (it.supply ? ' supply' : ' · ' + PB.subject(it.sub).name + ' · ' + STATION[it.sub]) }),
      h('h2', { text: it.n + (own ? ' ' + MK[mk] : '') }),
      h('div', { class: 'gt-stars r' + it.r, text: '★'.repeat(it.r) + (own ? '  ·  Lv ' + lvOf(id) + ' / ' + LV_MAX : '') }),
      !it.supply && !own ? h('small', { class: 'gd-locked', text: 'Not in your lab yet' }) : null
    ])]), h('p', { class: 'gd-text', text: it.d })];
    if (avail) body.push(h('p', { class: 'gd-avail', text: avail }));
    if (!it.supply) {
      const lv = own ? lvOf(id) : 1;
      const rows = [1, 2, 3, 4, 5].map((m) => h('tr', { class: m === mk ? 'on' : '' }, [h('th', { text: MK[m] }), h('td', { text: '+' + xpPct(it, m, lv) + '% ' + PB.subject(it.sub).name.toLowerCase() + ' XP' }), it.perk ? h('td', { text: PERKS[it.perk].text(perkVal(it, m, lv)) }) : null]));
      body.push(h('table', { class: 'gd-marks' }, [h('caption', { text: 'Effects at Lv ' + lv + (lv > 1 ? ' (×' + fmtX(lvMult(lv)) + ')' : '') + '. Each duplicate raises the mark; Lv ' + LV_MAX + ' gives ×' + fmtX(lvMult(LV_MAX)) + '.' }), h('tbody', {}, rows)]));
      if (own) body.push(h('div', { class: 'gd-level' }, [upButton(it, false)]));
      if (ch) body.push(h('p', { class: 'gd-ch' }, ['Used in ', h('a', { href: '#ch-' + ch.id, onclick: () => { ov.remove(); document.removeEventListener('keydown', esc, true); } }, [PB.subject(ch.subject).name + ' · ' + ch.title])]));
    }
    const eq = !it.supply && own ? equipped(it.sub) : null;
    body.push(h('div', { class: 'gb-actions gd-actions' }, [
      !it.supply && own ? (eq && eq.id === it.id ? h('button', { class: 'btn', type: 'button', text: 'Unequip', onclick: () => { equip(it.sub, null); close(); } }) : h('button', { class: 'btn primary', type: 'button', text: 'Equip at the ' + STATION[it.sub].toLowerCase(), onclick: () => { equip(it.sub, it.id); close(); } })) : null,
      h('button', { class: 'btn ghost', type: 'button', text: 'Close', onclick: close })
    ]));
    const ov = h('div', { class: 'reward-ov gear-ov', role: 'dialog', 'aria-modal': 'true', 'aria-label': it.n, onclick: (e) => { if (e.target === ov) close(); } }, [h('div', { class: 'reward-box gear-detail' }, body)]);
    document.body.appendChild(ov);
    document.addEventListener('keydown', esc, true);
    // Levelling up inside the window redraws it in place.
    ov.addEventListener('click', (e) => { if (e.target.closest && e.target.closest('.gd-level .gs-up')) setTimeout(() => { ov.remove(); document.removeEventListener('keydown', esc, true); show(id); }, 0); });
    setTimeout(() => { const b = ov.querySelector('.gd-actions .btn'); if (b) b.focus(); }, 30);
  }

  /* ---------- Pull animation ---------- */
  function reveal(res, kind, count) {
    const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const ov = h('div', { class: 'gp-ov', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Pull results' });
    const grid = h('div', { class: 'gp-grid n' + res.length });
    const cards = res.map((x, i) => {
      const c = h('div', { class: 'gp-card r' + x.r + ' sealed', style: '--d:' + i }, [
        h('div', { class: 'gp-crate', html: CRATE }),
        h('div', { class: 'gp-face' }, [tile(x.it, res.length === 1 ? 'lg' : 'md', x.feat ? 'feat' : '', { show: true, mk: x.mk || 0, fresh: !!x.isNew }), h('div', { class: 'gp-note', text: (x.feat ? '★ Featured · ' : '') + (x.note || '') })])
      ]);
      grid.appendChild(c);
      return c;
    });
    const foot = h('div', { class: 'gp-actions' });
    const skip = h('button', { class: 'btn small gp-skip', type: 'button', text: 'Skip', onclick: () => openAll() });
    const b = bannerFor(kind);
    ov.append(h('div', { class: 'gp-title', text: (b ? b.name : STANDARD.name) + ' · ' + count + ' pull' + (count > 1 ? 's' : '') }), grid, foot, skip);
    document.body.appendChild(ov);
    let i = 0, timer = null, finished = false;
    const flip = (k) => { const c = cards[k]; if (!c.classList.contains('open')) { c.classList.remove('sealed'); c.classList.add('open'); if (res[k].r === 5) { ov.classList.add('lit5'); if (PB.celebrate) PB.celebrate(140); } } };
    function step() { if (i >= cards.length) return finish(); flip(i); const r = res[i].r; i++; timer = setTimeout(step, r === 5 ? 1000 : r === 4 ? 520 : 240); }
    function openAll() { clearTimeout(timer); for (let k = 0; k < cards.length; k++) flip(k); i = cards.length; finish(); }
    function close() { ov.remove(); document.removeEventListener('keydown', keys, true); if (location.hash === '#gear') view(); }
    function keys(e) { if (e.key === 'Escape' || e.key === 'Enter') { e.preventDefault(); if (finished) close(); else openAll(); } }
    function finish() {
      if (finished) return; finished = true;
      skip.remove();
      const news = res.filter((x) => x.isNew).length, ups = res.filter((x) => x.mk && !x.isNew && !/Mk V already/.test(x.note || '')).length, best = Math.max.apply(null, res.map((x) => x.r)), lim = res.some((x) => x.it.lim);
      foot.append(h('p', { class: 'gp-sum', text: [news ? news + ' new instrument' + (news > 1 ? 's' : '') : null, ups ? ups + ' upgraded' : null, lim ? 'a limited legendary!' : best === 5 ? 'a legendary!' : best === 4 ? 'epic or better ✓' : null].filter(Boolean).join(' · ') || 'Supplies and duplicates this time.' }));
      const again = (n) => { const c = cost(n), ok = PB.wallet.gems() >= c.gems; return h('button', { class: 'btn' + (n === 10 ? ' primary' : ''), type: 'button', disabled: ok ? null : 'disabled', text: 'Again ×' + n + ' · ' + priceText(c), onclick: () => { close(); doPull(kind, n); } }); };
      foot.append(h('div', { class: 'gb-actions' }, [h('button', { class: 'btn ghost gp-done', type: 'button', text: 'Done', onclick: close }), again(1), again(10)]));
      setTimeout(() => { const bt = foot.querySelector('.gp-done'); if (bt) bt.focus(); }, 30);
    }
    document.addEventListener('keydown', keys, true);
    if (reduce) openAll(); else timer = setTimeout(step, 650);
  }

  /* ---------- The page ---------- */
  let tab = 'a';
  function view() {
    const rot = rotation();
    const tabs = h('div', { class: 'gear-btabs', role: 'tablist' }, [['a', '★ ' + rot.pair[0].name, 'featured · ' + BY[rot.pair[0].leg].n], ['b', '★ ' + rot.pair[1].name, 'featured · ' + BY[rot.pair[1].leg].n], ['standard', STANDARD.name, 'standard · always open']].map(([k, label, small]) => h('button', { class: 'gear-btab' + (tab === k ? ' on' : ''), type: 'button', role: 'tab', 'aria-selected': tab === k ? 'true' : 'false', onclick: () => { tab = k; view(); } }, [h('b', { text: label }), h('small', { text: small })])));
    const wrap = h('div', { class: 'gear-page' }, [
      h('div', { class: 'gear-head' }, [
        h('div', { class: 'eyebrow', text: 'Pull with tickets · level up with coins · equip for boosts' }),
        h('h1', { text: '🔬 Lab equipment' }),
        h('p', { class: 'lede', text: 'Pull for real scientific instruments with pull tickets, level them up with coins and equip one at each of six stations. Every instrument adds bonus XP in its subject, and epic and legendary ones add a perk. Two featured banners run at a time, each with a limited legendary, and they change every three days.' }),
        wallet()
      ]),
      tabs, bannerPanel(tab), bench(), exchange(), collection(), history()
    ]);
    PB.setView([wrap], 'gear');
  }
  PB.views.gear = view;
  // Keep the countdown fresh, and redraw when the featured banners turn over.
  let shownPeriod = rotation().period;
  setInterval(() => {
    if (location.hash !== '#gear' || document.querySelector('.gp-ov, .gear-ov')) return;
    if (rotation().period !== shownPeriod) { shownPeriod = rotation().period; view(); return; }
    document.querySelectorAll('.gb-left[data-end]').forEach((el) => { el.textContent = 'ends in ' + left(+el.getAttribute('data-end')); });
  }, 30000);

  /* ---------- Dashboard card, chapter chip, badges ---------- */
  const prevHome = PB.homeTop;
  PB.homeTop = function (wrap) {
    if (prevHome) prevHome(wrap);
    const g = G(), rot = rotation(), pulls = g.tickets + Math.floor(PB.wallet.gems() / TICKET_GEMS);
    PB.playRow(wrap).appendChild(h('a', { class: 'today-card gear-card', href: '#gear', style: '--bc: var(--s-' + BY[rot.pair[0].leg].sub + ')' }, [
      h('div', { class: 'gear-card-ic', html: iconHTML(BY[rot.pair[0].leg]) + iconHTML(BY[rot.pair[1].leg]) }),
      h('div', { class: 'eyebrow', text: '🔬 Lab equipment' }),
      h('h3', { text: rot.pair[0].name + ' · ' + rot.pair[1].name }),
      h('small', { text: 'Limited: ' + BY[rot.pair[0].leg].n + ' and ' + BY[rot.pair[1].leg].n + ' · ' + left(rot.end) + ' left' }),
      h('small', { class: 'gear-card-pulls', text: pulls ? pulls + ' pull' + (pulls === 1 ? '' : 's') + ' ready (🎟 ' + g.tickets + (PB.wallet.gems() >= TICKET_GEMS ? ' + gems' : '') + ')' : 'Reach your daily goal for a pull ticket' })
    ]));
  };
  const prevHead = PB.chapterHeadExtras;
  PB.chapterHeadExtras = function (ch, head) {
    if (prevHead) prevHead(ch, head);
    const it = equipped(ch.subject);
    if (it) head.appendChild(h('a', { class: 'gear-chip', href: '#gear', title: 'Your ' + STATION[ch.subject].toLowerCase() + ' instrument' }, [h('span', { class: 'gear-chip-ic', html: iconHTML(it) }), h('span', { text: it.n + ' ' + MK[mkOf(it.id)] + ' Lv ' + lvOf(it.id) + ' · +' + xpPct(it) + '% XP here' })]));
  };
  if (PB.BADGES) PB.BADGES.push(
    { id: 'gear1', mark: '🔬', name: 'Requisitioned', desc: 'Make your first equipment pull.', test: () => G().pulls >= 1 },
    { id: 'gearLeg', mark: '🌟', name: 'Museum Piece', desc: 'Pull a legendary instrument.', test: () => LEG.some((x) => G().own[x.id]) },
    { id: 'gearLimited', mark: '💠', name: 'Limited Edition', desc: 'Pull a limited legendary from a featured banner.', test: () => LEG.some((x) => x.lim && G().own[x.id]) },
    { id: 'gearBench', mark: '🧰', name: 'Fully Equipped', desc: 'Equip an instrument at all six stations.', test: () => SUBS.every((sub) => equipped(sub)) },
    { id: 'gearMk5', mark: '⚙️', name: 'Calibrated', desc: 'Raise an instrument to Mk V.', test: () => Object.keys(G().own).some((k) => G().own[k] >= 5) },
    { id: 'gearLv10', mark: '🔧', name: 'Precision Engineering', desc: 'Level an instrument up to Lv 10.', test: () => Object.keys(G().lv).some((k) => G().lv[k] >= LV_MAX) },
    { id: 'gearAll', mark: '🏛', name: 'Curator', desc: 'Own every instrument.', test: () => ITEMS.every((x) => G().own[x.id]) }
  );

  PB.gear = {
    tickets: () => G().tickets,
    addTickets: (n) => { G().tickets += n; PB.save(); if (PB.renderHUD) PB.renderHUD(); },
    items: ITEMS, supplies: SUP, banners: D.banners, rotation: rotation, equipped: equipped, perk: perk, show: show, icon: iconHTML, levelUp: levelUp,
    _roll: rollOne, _p5: p5
  };
  G(); migrateGarden();
})();
