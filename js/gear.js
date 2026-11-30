/* Scibook lab equipment (#gear): where coins are spent.
   - Pull, gacha style, for real scientific instruments. Two banners: a featured banner that rotates every
     three days (one legendary and three epic instruments on rate-up) and the permanent standard banner.
   - Every rule is shown on the page. Pity: an epic or better at least every 10 pulls; a legendary at most every
     55 (the chance climbs from pull 41); on the featured banner, half of all legendaries are the featured one and
     after a miss the next legendary is guaranteed to be it. Pity carries over when the banner changes.
   - Equip one instrument at each of six stations, one per subject. Each instrument adds bonus XP in its subject;
     epic and legendary ones add a perk: more coins, gems on clean solves, more critical insights, more combo XP,
     longer Double XP boosts, better lab-prediction payouts or luckier collection cards.
   - Duplicates raise an instrument from Mk I to Mk V, which strengthens it; after Mk V they are recycled for coins.
   - Rare pulls can also be supplies: Double XP charges, streak freezes, coin and gem pouches.
   - Pull tickets: ten to start, one for every day you reach your daily goal, or traded for gems. */
(function () {
  'use strict';
  const h = PB.h, S = () => PB.S;
  const DAY = 86400000;
  const SUBS = ['maths', 'physics', 'chemistry', 'biology', 'astronomy', 'computing'];
  const STATION = { maths: 'Maths desk', physics: 'Physics bench', chemistry: 'Fume cupboard', biology: 'Biology bench', astronomy: 'Observatory', computing: 'Workstation' };
  const TIER = { 3: 'Rare', 4: 'Epic', 5: 'Legendary' };
  const MK = ['', 'Mk I', 'Mk II', 'Mk III', 'Mk IV', 'Mk V'];
  const XP_PCT = { 3: [4, 5, 6, 7, 8], 4: [7, 8, 10, 12, 14], 5: [12, 14, 17, 20, 24] };
  const PERKS = {
    coins: { 4: [5, 6, 7, 8, 10], 5: [12, 14, 17, 20, 24], name: 'Coins', text: (v) => '+' + v + '% coins from everything you earn' },
    gems: { 4: [4, 5, 6, 7, 8], 5: [10, 12, 14, 17, 20], name: 'Gems', text: (v) => v + '% chance of +1 💎 on every first-try solve' },
    box: { 4: [15, 18, 22, 26, 30], 5: [40, 48, 56, 64, 80], name: 'Insight', text: (v) => 'Critical insights (mystery boxes for clean solves) ' + v + '% more likely' },
    combo: { 4: [15, 18, 22, 26, 30], 5: [40, 48, 56, 64, 80], name: 'Combo', text: (v) => '+' + v + '% combo bonus XP' },
    boost: { 4: [3, 3, 4, 5, 6], 5: [8, 9, 11, 13, 16], name: 'Boost', text: (v) => 'Double XP boosts last ' + v + ' minutes longer' },
    stake: { 4: [20, 25, 30, 35, 40], 5: [50, 60, 70, 80, 100], name: 'Prediction', text: (v) => 'Right lab predictions pay back ×' + fmtX(2 + v / 100) + ' your stake (normally ×2)' },
    card: { 4: [5, 6, 7, 8, 10], 5: [12, 14, 17, 20, 24], name: 'Card luck', text: (v) => v + '% chance a collection card drops one rarity higher' }
  };
  const fmtX = (x) => String(Math.round(x * 100) / 100);
  const PRICE = { featured: 100, standard: 80 };
  const TICKET_GEMS = 50, TEN_TICKETS_GEMS = 450, RECYCLE = { 3: 15, 4: 60, 5: 300 }, START_TICKETS = 10;
  const BASE5 = 0.016, SOFT5 = 40, STEP5 = 0.07, HARD5 = 55, BASE4 = 0.10, HARD4 = 10, PERIOD = 3;

  /* ---------- Icons: 64 × 64 line drawings, strokes in the text colour ---------- */
  const f1 = (x) => Math.round(x * 10) / 10;
  const V = (n) => 'var(--gi-' + n + ')';
  const F = (c, o) => ' fill="' + c + '"' + (o != null ? ' fill-opacity="' + o + '"' : '');
  const W = (w) => ' stroke-width="' + w + '"';
  const K = (c) => ' stroke="' + c + '"';
  const NS = ' stroke="none"';
  const P = (d, a) => '<path d="' + d + '"' + (a || '') + '/>';
  const C = (cx, cy, r, a) => '<circle cx="' + f1(cx) + '" cy="' + f1(cy) + '" r="' + r + '"' + (a || '') + '/>';
  const R = (x, y, w, hh, rx, a) => '<rect x="' + f1(x) + '" y="' + f1(y) + '" width="' + f1(w) + '" height="' + f1(hh) + '"' + (rx ? ' rx="' + rx + '"' : '') + (a || '') + '/>';
  const E = (cx, cy, rx, ry, a) => '<ellipse cx="' + f1(cx) + '" cy="' + f1(cy) + '" rx="' + rx + '" ry="' + ry + '"' + (a || '') + '/>';
  const T = (x, y, s, size, fill) => '<text x="' + x + '" y="' + y + '" font-size="' + size + '" text-anchor="middle" stroke="none" fill="' + (fill || 'currentColor') + '" font-family="JetBrains Mono, ui-monospace, monospace" font-weight="700">' + s + '</text>';
  const polar = (cx, cy, r, deg) => [cx + r * Math.cos(deg * Math.PI / 180), cy + r * Math.sin(deg * Math.PI / 180)];
  const seg = (cx, cy, r1, r2, deg, a) => { const p = polar(cx, cy, r1, deg), q = polar(cx, cy, r2, deg); return P('M' + f1(p[0]) + ' ' + f1(p[1]) + 'L' + f1(q[0]) + ' ' + f1(q[1]), a); };
  const SVG = (inner) => '<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + inner + '</svg>';

  const ICONS = {
    compass: () => P('M32 4v7', W(3)) + C(32, 15, 4.5, F(V('brass'))) + P('M29.5 19L16 54') + P('M16 54l-1 4', W(1.6)) + P('M34.5 19L45 46') + P('M45 46l4 10', W(4.5) + K(V('wood'))) + P('M49 56l1 3', W(1.6)) + P('M8 60Q32 46 57 60', K(V('red')) + W(1.8) + ' stroke-dasharray="3 4"'),
    protractor: () => { let s = P('M6 48A26 26 0 0 1 58 48Z', F(V('glass'))); for (let a = 180; a <= 360; a += 15) s += seg(32, 48, a % 45 === 0 ? 18 : 22, 26, a, W(1.3)); return s + C(32, 48, 1.8, F('currentColor')) + P('M32 48L52 33', K(V('red')) + W(2.4)) + P('M42 48A10 10 0 0 0 40 42', W(1.6)); },
    abacus: () => { let s = R(8, 9, 48, 46, 3, F(V('wood'), 0.22) + W(3)) + P('M8 22H56', W(2.6)); [3, 1, 4, 1, 5].forEach((d, i) => { const x = 16 + i * 8, col = i % 2 ? V('brass') : V('red'); s += P('M' + x + ' 10V54', W(1.2)); s += E(x, d >= 5 ? 18.5 : 14, 3.6, 2.3, F(col) + W(1.2)); const up = d % 5; for (let k = 0; k < 4; k++) s += E(x, k < up ? 26.5 + k * 5 : 50.5 - (3 - k) * 5, 3.6, 2.3, F(col) + W(1.2)); }); return s; },
    setsquare: () => { let s = P('M10 55V9L56 55Z', F(V('glass'))) + P('M18 47V29L36 47Z'); for (let x = 14; x <= 52; x += 4) s += P('M' + x + ' 55v' + (x % 8 === 6 ? -5 : -3), W(1.2)); return s + P('M10 49h6v6', W(1.4)); },
    'slide-rule': () => { let s = R(3, 21, 58, 22, 2, F(V('paper'))) + R(3, 28, 58, 8, 0, F(V('steel'), 0.45) + W(1.2)); for (let k = 1; k <= 10; k++) { const x = f1(6 + 50 * Math.log10(k)); s += P('M' + x + ' 21v' + (k === 1 || k === 10 ? 5 : 3), W(1.1)) + P('M' + x + ' 43v' + (k === 1 || k === 10 ? -5 : -3), W(1.1)); const y = f1(6 + 15.05 + 50 * Math.log10(k)); if (y < 60) s += P('M' + y + ' 36v-3', W(1.1)); } return s + R(27, 16, 9, 32, 2, F(V('glass'))) + P('M31.5 16V48', K(V('red')) + W(1.4)); },
    planimeter: () => P('M36 42C38 26 58 22 59 37C60 52 40 56 36 42Z', F(V('green'), 0.18) + W(1.5) + ' stroke-dasharray="3 3"') + C(10, 52, 5.5, F(V('steel'))) + C(10, 52, 1.5, F('currentColor')) + P('M10 52L25 18', W(2.6)) + P('M25 18L59 37', W(2.6)) + C(30, 21, 5, F(V('brass'))) + P('M30 21l3-2', W(1.3)) + C(59, 37, 2.4, F(V('red'))),
    pascaline: () => { let s = R(6, 20, 52, 30, 3, F(V('brass'), 0.55)) + R(6, 12, 52, 9, 2, F(V('wood'))); '01642'.split('').forEach((d, i) => { s += R(9 + i * 10, 14, 6.5, 5, 1, F(V('paper')) + W(1)) + T(12.3 + i * 10, 18.2, d, 4.6); const cx = 12.3 + i * 10; s += C(cx, 35, 4.3, F(V('paper')) + W(1.4)); for (let k = 0; k < 6; k++) { const p = polar(cx, 35, 2.8, k * 60 + 15); s += C(p[0], p[1], 0.7, F('currentColor') + NS); } }); return s + P('M10 50v3M54 50v3'); },
    stopwatch: () => { let s = R(28, 5, 8, 6, 1.5, F(V('steel'))) + P('M32 11v4') + P('M47 19l4-4', W(3)) + C(32, 37, 21, F(V('paper')) + W(2.6)); for (let i = 0; i < 12; i++) s += seg(32, 37, i % 3 ? 17 : 15, 19.5, i * 30, W(1.3)); return s + P('M32 37L32 21', K(V('red')) + W(2)) + P('M32 37L41 42', W(2.2)) + C(32, 37, 2, F('currentColor')); },
    'spring-balance': () => { let s = C(32, 6, 3) + P('M32 9v3') + R(24, 12, 16, 30, 3, F(V('glass'))) + P('M32 14l-5 2.5l10 3l-10 3l10 3l-10 3l10 3l-5 2', W(1.5)); for (let y = 16; y <= 38; y += 4) s += P('M36.5 ' + y + 'h3', W(1.1)); return s + P('M27 34h10', K(V('red')) + W(2)) + P('M32 34V49') + C(32, 51, 2) + P('M24 54h16l3 7H21Z', F(V('steel'))); },
    multimeter: () => { let s = R(14, 5, 36, 54, 6, F(V('gold'), 0.75) + W(2.4)) + R(19, 10, 26, 13, 2, F(V('paper'))) + T(32, 20.2, '9.81', 8) + C(32, 35, 8.5, F(V('steel'))) + P('M32 35L37.5 29.5', W(2.4)); for (let k = 0; k < 8; k++) { const p = polar(32, 35, 11.5, k * 45 - 90); s += C(p[0], p[1], 0.9, F('currentColor') + NS); } return s + C(22, 51, 2.6, F(V('red'))) + C(32, 51, 2.6, F('currentColor')) + C(42, 51, 2.6, F('currentColor')); },
    'bar-magnet': () => '<g transform="rotate(-28 32 32)">' + P('M10 22C18 6 46 6 54 22', W(1.4) + ' stroke-dasharray="2 3"') + P('M10 42C18 58 46 58 54 42', W(1.4) + ' stroke-dasharray="2 3"') + P('M3 32h5M56 32h5', W(1.4)) + R(10, 25, 22, 14, 0, F(V('red')) + NS) + R(32, 25, 22, 14, 0, F(V('blue')) + NS) + R(10, 25, 44, 14, 1.5, W(2.4)) + T(21, 35.5, 'N', 9, '#fff') + T(43, 35.5, 'S', 9, '#fff') + '</g>',
    oscilloscope: () => R(5, 11, 54, 40, 4, F(V('steel'), 0.5) + W(2.4)) + R(9, 15, 32, 26, 2, F(V('screen'))) + P('M17 15V41M25 15V41M33 15V41M9 21.5H41M9 28H41M9 34.5H41', K(V('trace')) + W(0.5) + ' opacity=".35"') + P('M10 28C13 18 16 18 18 28S23 38 26 28S31 18 34 28S39 38 40 31', K(V('trace')) + W(1.8)) + C(50, 21, 4, F(V('paper'))) + P('M50 21l2-2.5', W(1.3)) + C(50, 33, 4, F(V('paper'))) + P('M50 33l-2.5-2', W(1.3)) + R(10, 44, 6, 3, 1, F('currentColor')) + R(19, 44, 6, 3, 1, F('currentColor')) + C(50, 45, 1.8, F(V('red'))) + P('M11 51v4M53 51v4'),
    'cloud-chamber': () => R(8, 12, 48, 36, 3, F(V('glass'))) + P('M11 19h42M11 25h42', W(1) + ' stroke-dasharray="1 3" opacity=".5"') + P('M22 40L13 24M22 40L27 22M22 40L36 30', W(3.2) + ' opacity=".55"') + C(22, 40, 2.6, F(V('red'))) + P('M42 15q3 3 0 6t1 6t-2 6t3 5', W(1.3)) + P('M51 13L45 46', W(1) + ' opacity=".7"') + R(5, 47, 54, 9, 2, F(V('chip'))),
    'faraday-ring': () => { let s = C(32, 26, 16, K(V('steel')) + W(8)) + C(32, 26, 20) + C(32, 26, 12); for (let a = 145; a <= 215; a += 14) s += seg(32, 26, 11, 21, a, K(V('brass')) + W(2.4)); for (let a = -35; a <= 35; a += 14) s += seg(32, 26, 11, 21, a, K(V('brass')) + W(2.4)); return s + P('M14.5 37L12 50H19M25 50H28L23 38', W(1.5)) + P('M19 46v8', W(2)) + P('M23 48v4', W(3)) + P('M49.5 37L50 45', W(1.5)) + C(50, 52, 7, F(V('paper'))) + P('M45 54A5.5 5.5 0 0 1 55 54', W(1)) + P('M50 53L53.5 48.5', K(V('red')) + W(1.8)); },
    bunsen: () => P('M27 49H14q-6 0-6 6v5', K(V('orange')) + W(3.2)) + P('M32 3C23 13 25 22 32 26C39 22 41 13 32 3Z', F('#6fa8ff', 0.5) + K('#6fa8ff') + W(1.2)) + P('M32 11C29 17 29.5 21.5 32 24.5C34.5 21.5 35 17 32 11Z', F('#2f5fe0', 0.85) + NS) + R(28, 26, 8, 26, 1, F(V('steel'))) + R(26, 42, 12, 6, 1.5, F(V('brass'))) + C(32, 45, 1.4, F('currentColor')) + P('M18 59h28l-4-7H22Z', F(V('steel'))),
    'conical-flask': () => P('M17 44H47L52 54Q53 58 49 58H15Q11 58 12 54Z', F(V('pink'), 0.85) + NS) + P('M27 8V24L12 54Q11 58 15 58H49Q53 58 52 54L37 24V8', F(V('glass'))) + P('M24.5 8H39.5', W(3)) + P('M20 38h4M18.5 42h3', W(1.2)) + P('M40 30L44 38', K('#fff') + W(1.6) + ' opacity=".7"'),
    burette: () => { let s = R(28, 3, 8, 43, 1.6, F(V('glass'))) + R(28.8, 13, 6.4, 32.6, 0, F(V('liquid'), 0.7) + NS) + P('M28.8 13Q32 15 35.2 13', W(1.2)); for (let y = 7; y <= 43; y += 4) s += P('M28 ' + y + 'h' + (y % 8 === 7 ? 4 : 2.5), W(1.1)); return s + R(22, 46, 20, 4.5, 2.2, F(V('red'))) + R(30, 45, 4, 6.5, 1) + P('M30 51L31.2 57h1.6L34 51', F(V('glass'))) + P('M32 59.5q-2 3 0 4q2-1 0-4z', F(V('liquid')) + W(1)); },
    'sep-funnel': () => R(27, 3, 10, 6, 1.5, F(V('steel'))) + P('M20.5 31C22 37 27 42 32 45.5C37 42 42 37 43.5 31Z', F(V('liquid'), 0.75) + NS) + P('M22.6 21C20.6 24.5 20.2 28 20.5 31H43.5C43.8 28 43.4 24.5 41.4 21Z', F(V('gold'), 0.6) + NS) + P('M28 9V14C18 20 16 34 32 46C48 34 46 20 36 14V9', F(V('glass'))) + P('M20.5 31H43.5', W(1.2) + ' stroke-dasharray="2 2"') + P('M32 46V61') + R(25, 49, 14, 4, 2, F(V('red'))),
    rotavap: () => P('M5 42H31V55Q31 58 28 58H8Q5 58 5 55Z', F(V('liquid'), 0.4)) + C(18, 41, 8.5, F(V('glass'))) + P('M10 44A8.5 8.5 0 0 0 26 44Z', F(V('gold'), 0.55) + NS) + P('M23.5 35.5L36 23', W(3)) + R(32, 15, 13, 10, 2, F(V('steel')) + ' transform="rotate(-45 38.5 20)"') + R(43, 3, 11, 30, 3, F(V('glass'))) + P('M45.5 7h6l-6 4h6l-6 4h6l-6 4h6l-6 4h6', K(V('blue')) + W(1.3)) + P('M48.5 33V38') + C(48.5, 45, 7, F(V('glass'))) + P('M41.6 47A7 7 0 0 0 55.4 47Z', F(V('liquid'), 0.6) + NS) + P('M40 60H60M50 60V52', W(2.4)),
    nmr: () => P('M6 14V48A14 5 0 0 0 34 48V14', F(V('steel'), 0.55)) + E(20, 14, 14, 5, F(V('steel'))) + E(20, 13.5, 3.5, 1.4, F('currentColor')) + P('M6 26A14 5 0 0 0 34 26M6 38A14 5 0 0 0 34 38', W(1.3)) + P('M10 52v6M30 52v6M7 58h26', W(2)) + P('M38 54H61', W(1.4)) + P('M39 54h3l1-12l1 12h3l1-5l1 5h2l1-24l1 24h3l.8-8l.8 8h3', K(V('blue')) + W(1.4)),
    kaliapparat: () => { const B = [[17, 46, 7.5], [24, 31, 5.5], [32, 47, 7.5], [40, 31, 5.5], [47, 46, 7.5]]; let s = P('M8 5V36Q8 45 17 46L24 31L32 47L40 31L47 46Q56 45 56 36V5', W(2)); B.forEach(([x, y, r]) => { s += C(x, y, r, F(V('glass'))) + P('M' + (x - r) + ' ' + y + 'A' + r + ' ' + r + ' 0 0 0 ' + (x + r) + ' ' + y + 'Z', F(V('liquid'), 0.6) + NS) + C(x, y, r); }); return s; },
    'hand-lens': () => R(-4, 2, 8, 24, 3, F(V('wood')) + ' transform="translate(38 38) rotate(-45)"') + C(26, 26, 16.5, F(V('glass'))) + P('M16 33C15 22 24 15 35 17C36 28 27 35 16 33Z', F(V('green'), 0.75)) + P('M16 33L33 19M22 28l-1-5M22 28l5 1M27 24l-1-5M27 24l5 1', W(1.1)) + C(26, 26, 16.5, W(3.2)) + P('M15 21A12 12 0 0 1 21 14', K('#fff') + W(2) + ' opacity=".8"'),
    'petri-dish': () => P('M5 31V36A27 13 0 0 0 59 36V31', F(V('glass'))) + E(32, 31, 27, 13, F('#efd98f', 0.75)) + [[24, 29, 3.4, '#fbf6e8'], [37, 26, 2.4, '#e8b25a'], [43, 33, 3.8, '#fbf6e8'], [29, 36, 2.2, '#d76d8d'], [19, 34, 1.7, '#e8b25a'], [47, 26.5, 1.6, '#fbf6e8'], [33, 31.5, 1.4, '#d76d8d']].map((c) => C(c[0], c[1], c[2], F(c[3]) + W(1))).join('') + E(32, 31, 27, 13, W(2.2)),
    micropipette: () => R(28.5, 2.5, 7, 6, 2, F(V('blue'))) + P('M30.5 8.5v3M33.5 8.5v3', W(1.6)) + R(25, 11, 14, 27, 6, F(V('steel'), 0.65)) + R(28, 16, 8, 7, 1, F(V('paper'))) + T(32, 21.6, '200', 4.6) + P('M39 15q7 1 5 9', W(2.4)) + P('M29 38L31 47h2L35 38', F(V('steel'), 0.65)) + P('M30.4 47L32 61L33.6 47Z', F('#f3e58c', 0.9)) + P('M31.4 55L32 61L32.6 55Z', F(V('liquid')) + NS),
    quadrat: () => { let s = P('M8 46L23 24H57L44 46Z', F(V('green'), 0.25) + NS); [0.25, 0.5, 0.75].forEach((t) => { s += P('M' + f1(23 + 34 * t) + ' 24L' + f1(8 + 36 * t) + ' 46', W(1)) + P('M' + f1(23 - 15 * t) + ' ' + f1(24 + 22 * t) + 'L' + f1(57 - 13 * t) + ' ' + f1(24 + 22 * t), W(1)); }); s += P('M8 46L23 24H57L44 46Z', K(V('wood')) + W(3.2)); [[28, 37, V('red')], [37, 31, V('gold')], [46, 36, '#fff'], [20, 42, V('gold')], [32, 29, V('red')]].forEach((p) => { s += P('M' + p[0] + ' ' + (p[1] + 1.5) + 'v3', K(V('green')) + W(1.2)) + C(p[0], p[1], 1.7, F(p[2]) + W(0.9)); }); return s + P('M5 55l2-5l2 5M53 57l2-5l2 5M28 59l2-5l2 5', K(V('green')) + W(1.6)); },
    centrifuge: () => { let s = C(32, 32, 26, F(V('steel'), 0.35) + W(2.6)) + C(32, 32, 19, F(V('steel'), 0.55)); for (let i = 0; i < 6; i++) { const a = i * 60 + 30, p = polar(32, 32, 12.5, a), q = polar(32, 32, 16, a); s += E(p[0], p[1], 3.2, 6, F(V('glass')) + ' transform="rotate(' + (a - 90) + ' ' + f1(p[0]) + ' ' + f1(p[1]) + ')"') + C(q[0], q[1], 1.6, F(V('red'), 0.8) + NS); } return s + C(32, 32, 4, F(V('steel'))) + C(32, 32, 1.5, F('currentColor')) + P('M6 20A28 28 0 0 1 18 8', W(1.6) + ' stroke-dasharray="3 3"') + P('M58 44A28 28 0 0 1 46 56', W(1.6) + ' stroke-dasharray="3 3"'); },
    pcr: () => { let s = P('M9 30L15 11H56L55 30', F(V('steel'), 0.3)) + R(7, 30, 50, 27, 4, F(V('steel'), 0.55)); for (let i = 0; i < 8; i++) s += P('M' + f1(13 + i * 5.2) + ' 24h3.4l-1.7 6z', F('#f3e58c') + W(1.1)); return s + R(11, 37, 20, 11, 1.5, F(V('screen'))) + T(21, 44.8, '95°C', 6, V('trace')) + P('M36 37C40 37 40 47 44 47S48 37 52 37M36 47C40 47 40 37 44 37S48 47 52 47', K(V('blue')) + W(1.8)) + P('M37 38v8M44 38v8M51 38v8', W(1)); },
    'swan-flask': () => { const d = 'M24 31C24 18 30 12 36 18C40 22 40 30 46 30C52 30 54 22 58 8'; return P(d, W(7)) + P(d, K('var(--gi-hollow)') + W(4)) + C(43.5, 29.4, 0.9, F(V('wood')) + NS) + C(45.6, 30, 0.9, F(V('wood')) + NS) + C(44.6, 29.9, 0.7, F(V('wood')) + NS) + C(24, 44, 14.5, F(V('glass'))) + P('M10.3 47A14.5 14.5 0 0 0 37.7 47Z', F(V('gold'), 0.55) + NS) + C(24, 44, 14.5, W(2.4)) + R(20.6, 28.5, 6.8, 3.5, 0, F('var(--gi-hollow)') + NS); },
    planisphere: () => { let s = C(32, 32, 27, F('#1d2b55') + W(2.4)); for (let i = 0; i < 36; i++) s += seg(32, 32, i % 3 ? 24 : 22.5, 27, i * 10, K('#cfd8ff') + W(1)); s += E(32, 30, 17, 14.5, F('#0b1330') + K('#cfd8ff') + W(1.4)); s += P('M21 25L25.5 23.5L30 24.5L33.5 27L34.5 32.5L41 33L42.5 27L33.5 27', K('#8fa2e8') + W(0.8)); [[21, 25], [25.5, 23.5], [30, 24.5], [33.5, 27], [34.5, 32.5], [41, 33], [42.5, 27], [32, 30], [24, 35], [38, 20], [27, 39]].forEach((p, i) => { s += C(p[0], p[1], i === 7 ? 1.5 : i > 7 ? 0.6 : 1.1, F('#fff') + NS); }); return s; },
    binoculars: () => R(9, 22, 17, 31, 6, F(V('steel'), 0.7)) + R(38, 22, 17, 31, 6, F(V('steel'), 0.7)) + R(12, 11, 11, 12, 3, F(V('steel'))) + R(41, 11, 11, 12, 3, F(V('steel'))) + R(26, 28, 12, 9, 2, F(V('steel'))) + R(28.5, 18, 7, 10, 2.5, F(V('paper'))) + P('M30 21h4M30 24h4', W(1)) + E(17.5, 53, 7.5, 2.8, F(V('glass'))) + E(46.5, 53, 7.5, 2.8, F(V('glass'))) + P('M13 47v-12M42 47v-12', K('#fff') + W(1.6) + ' opacity=".55"'),
    sundial: () => { let s = C(53, 11, 5, F(V('gold'))) + P('M53 2.5v2M53 17.5v2M44.5 11h2M59.5 11h2M47 5l1.4 1.4M59 5l-1.4 1.4', K(V('gold')) + W(1.4)) + P('M6 43V47A26 11 0 0 0 58 47V43', F(V('paper'))) + E(32, 43, 26, 11, F(V('paper'))); [195, 215, 235, 255, 285, 305, 325, 345].forEach((a) => { s += P('M32 44L' + f1(32 + 22 * Math.cos(a * Math.PI / 180)) + ' ' + f1(44 + 9.5 * Math.sin(a * Math.PI / 180)), W(1) + ' opacity=".7"'); }); return s + P('M32 44L13 40', W(3) + ' opacity=".3"') + P('M32 44L32 23L47 43Z', F(V('brass'))); },
    spectroscope: () => { const cols = ['#e53935', '#fb8c00', '#fdd835', '#43a047', '#1e88e5', '#3949ab', '#8e24aa']; let s = ''; cols.forEach((c, i) => { s += P('M34 30L61 ' + f1(11 + i * 6.4), K(c) + W(3.2)); }); return s + '<g transform="rotate(-10 20 32)">' + R(4, 26, 30, 12, 3, F(V('steel'), 0.7)) + R(1, 28.5, 4, 7, 1, F('currentColor')) + P('M14 26v12', W(1.2)) + '</g>' + P('M-1 38L3 37', K(V('gold')) + W(2)); },
    sextant: () => { let s = P('M32 7L13 46A43.4 43.4 0 0 0 51 46Z', F(V('brass'), 0.35)); for (let a = 66; a <= 114; a += 4) s += seg(32, 7, 39.5, 43.4, a, W(1)); return s + P('M40 26q8 4 6 14', K(V('wood')) + W(3)) + P('M22 31L38 23', K(V('steel')) + W(5)) + P('M32 7L41 49', W(2.8)) + R(38, 46, 7, 5, 1, F(V('steel'))) + R(28, 4, 8, 6, 1, F(V('glass'))) + R(16.5, 21, 5, 9, 1, F(V('glass'))); },
    dobsonian: () => P('M14 59H44L41 40H17Z', F(V('wood'), 0.8)) + P('M9 59H49', W(2.4)) + '<g transform="rotate(38 29 41)">' + R(21.5, 6, 15, 46, 2.5, F(V('paper'))) + R(21.5, 6, 15, 4, 1, F('currentColor')) + R(36.5, 15, 3, 5, 1, F(V('steel'))) + R(18.5, 12, 3, 10, 1.5, F(V('steel'))) + '</g>' + C(29, 41, 5.5, F(V('steel'))) + C(29, 41, 1.5, F('currentColor')),
    'galileo-scope': () => C(46, 10, 5, F('#e3b77a')) + P('M41.4 8.5h9.2M41.4 11.5h9.2', K('#b07a3a') + W(1)) + [36, 39.5, 52.5, 57].map((x, i) => C(x, 10, i % 2 ? 1 : 1.3, F('currentColor') + NS)).join('') + '<g transform="rotate(-32 32 40)">' + R(4, 36.5, 52, 7, 2, F(V('wood'))) + R(4, 35.5, 5, 9, 1, F(V('brass'))) + R(51, 35, 6, 10, 1.5, F(V('brass'))) + P('M18 36.5v7M30 36.5v7M42 36.5v7', K(V('brass')) + W(1.2)) + '</g>',
    'rubber-duck': () => P('M4 60q4-3 8 0t8 0t8 0t8 0t8 0t8 0t8 0', K(V('liquid')) + W(1.8)) + P('M10 41C10 53 22 58 34 58C47 58 57 50 56 37C51 41 45 41 41 37C38 34 31 35 25 35C17 35 10 36 10 41Z', F('#f6c21c')) + C(29, 24, 10.5, F('#f6c21c')) + P('M19.5 25.5C14 25 11 27 11 28.8C14 30.6 19 30.4 21 29Z', F('#f08a24')) + C(28, 21, 1.7, F('currentColor') + NS) + P('M30 44C36 49 45 48 49 42', W(2)),
    'punched-card': () => { let s = P('M14 14H58V50H6V22Z', F(V('paper'))); for (let c = 0; c < 12; c++) for (let r = 0; r < 8; r++) if ((c * 7 + r * 13) % 5 === 0 || (c * 3 + r) % 11 === 0) s += R(9.5 + c * 4, 20 + r * 3.7, 1.6, 2.6, 0.3, F('#3a3226') + NS); return s; },
    floppy: () => P('M9 7H49L56 14V57H9Z', F(V('blue'), 0.8)) + R(20, 7, 23, 17, 1.5, F(V('steel'))) + R(33, 10, 5.5, 11, 1, F('currentColor') + NS) + R(15, 31, 35, 24, 1.5, F(V('paper'))) + P('M19 37h27M19 42h27M19 47h18', W(1.1) + ' opacity=".6"') + R(11.5, 51, 3, 3.2, 0.5, F('currentColor')),
    ethernet: () => P('M32 44C32 52 26 56 10 58', K(V('blue')) + W(6)) + P('M25 37H39L37 46H27Z', F(V('blue'))) + ['#f08a24', '#f08a24', '#4aa560', '#3f86d8', '#3f86d8', '#4aa560', '#8a5a2b', '#8a5a2b'].map((c, i) => P('M' + f1(24.6 + i * 2.1) + ' 36V23', K(c) + W(1.3))).join('') + R(22, 14, 20, 23, 2.5, F(V('glass'))) + [0, 1, 2, 3, 4, 5, 6, 7].map((i) => P('M' + f1(24.6 + i * 2.1) + ' 15v5', K(V('brass')) + W(1.1))).join(''),
    sbc: () => { let s = R(5, 13, 50, 38, 3, F(V('green'), 0.85)); [[9, 17], [51, 17], [9, 47], [51, 47]].forEach((p) => { s += C(p[0], p[1], 1.8, F('var(--gi-hollow)')); }); for (let i = 0; i < 9; i++) s += R(13.5 + i * 3.6, 15.4, 2.2, 2.2, 0, F(V('brass')) + NS) + R(13.5 + i * 3.6, 18.6, 2.2, 2.2, 0, F(V('brass')) + NS); return s + P('M34 34H37M27 41V47M23 41V47M41 40V46', K(V('gold')) + W(0.9)) + R(20, 27, 14, 14, 1.5, F(V('chip'))) + T(27, 36, 'CPU', 4.2, '#cfd3dc') + R(37, 28, 7, 12, 1, F(V('chip'))) + R(50, 25, 11, 8, 1, F(V('steel'))) + R(50, 36, 11, 8, 1, F(V('steel'))); },
    'server-rack': () => { let s = R(13, 3, 38, 57, 3, F(V('steel'), 0.45)); for (let i = 0; i < 6; i++) { const y = 7 + i * 8.6; s += R(16, y, 32, 6.6, 1.2, F(V('paper'), 0.9) + W(1.4)) + P('M19 ' + f1(y + 2) + 'h9M19 ' + f1(y + 4.6) + 'h9', W(0.9)) + C(41.5, y + 3.3, 1.2, F(i % 2 ? V('trace') : V('blue')) + NS) + C(45, y + 3.3, 1.2, F(V('trace')) + NS); } return s + P('M17 60v2.5M47 60v2.5', W(2.4)); },
    'difference-engine': () => { let s = R(4, 51, 50, 8, 2, F(V('wood'))) + R(4, 5, 50, 5, 1.5, F(V('steel'))); for (let c = 0; c < 4; c++) { const x = 11 + c * 12.5; s += P('M' + x + ' 10V51', W(1.4)); for (let k = 0; k < 7; k++) s += E(x, 15 + k * 5.5, 5, 1.9, F(V('brass')) + W(1.3)); } return s + P('M54 32H59V40', W(2.4)) + C(59, 41.5, 1.8, F('currentColor')); }
  };
  const CRATE = '<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" aria-hidden="true"><path d="M10 22L32 12L54 22V46L32 56L10 46Z" fill="currentColor" fill-opacity=".08"/><path d="M10 22L32 32L54 22M32 32V56"/><path d="M21 17L43 27" opacity=".6"/><text x="32" y="47" font-size="14" text-anchor="middle" fill="currentColor" stroke="none" font-weight="800">?</text></svg>';

  /* ---------- The instruments ----------
     r: 3 rare, 4 epic, 5 legendary · perk: see PERKS · ch: the chapter where it is used */
  const I = (id, n, sub, r, perk, ch, d) => ({ id: id, n: n, sub: sub, r: r, perk: perk, ch: ch, d: d });
  const ITEMS = [
    I('compass', 'Drawing compass', 'maths', 3, null, 'math-geometry', 'With a compass and a straightedge alone you can bisect any angle, draw a regular hexagon and construct √2. You can never trisect a general angle or square the circle: both were proved impossible in the 1800s.'),
    I('protractor', 'Protractor', 'maths', 3, null, 'math-trig', 'Splitting a full turn into 360 degrees goes back to Babylonian astronomers, who counted in base 60. In calculus we measure angles in radians instead, where a full turn is 2π.'),
    I('abacus', 'Abacus', 'maths', 3, null, 'math-numbertheory', 'Each rod is one place value. On this Chinese suanpan the upper beads count five and the lower beads count one; a skilled user adds and subtracts as fast as someone with a calculator. These beads read 3 1 4 1 5.'),
    I('setsquare', 'Set square', 'maths', 3, null, 'math-space', 'Slide a set square along a ruler to draw parallel lines, or against its edge to draw perpendiculars. In vector language, two lines are perpendicular exactly when the dot product of their directions is zero.'),
    I('slide-rule', 'Slide rule', 'maths', 4, 'coins', 'math-functions', 'Its scales are marked at distances proportional to log x, so sliding one along the other adds logarithms, and log a + log b = log ab multiplies. Engineers relied on slide rules for 300 years, including on the Apollo missions, until pocket calculators arrived in the 1970s.'),
    I('planimeter', 'Planimeter', 'maths', 4, 'combo', 'math-vectorcalc', 'Run the tracer once round the edge of any shape and the measuring wheel records its area. It works because of Green’s theorem: an integral round a closed curve equals an integral over the region inside.'),
    I('pascaline', 'Pascal’s calculator', 'maths', 5, 'coins', 'math-sequences', 'Blaise Pascal built it in 1642, aged 19, to help his father add up taxes. Turning a wheel past 9 tipped the next wheel on by one: the first machine to carry digits by itself. The windows on this one read 01642.'),

    I('stopwatch', 'Stopwatch', 'physics', 3, null, 'oscillations', 'Starting and stopping by hand adds about 0.1 to 0.2 s of reaction time to each reading. To time a pendulum, time twenty swings and divide: the error is shared out twenty ways.'),
    I('spring-balance', 'Spring balance', 'physics', 3, null, 'elasticity', 'It reads a force from how far a spring stretches. Hooke’s law, F = kx, makes the scale evenly spaced, as long as the spring is never stretched past its elastic limit.'),
    I('multimeter', 'Multimeter', 'physics', 3, null, 'circuits', 'Measures voltage, current and resistance. As a voltmeter it goes in parallel and has a huge resistance; as an ammeter it goes in series and has almost none, so either way it barely changes the circuit it measures.'),
    I('bar-magnet', 'Bar magnet', 'physics', 3, null, 'magnetism', 'Snap it in half and you get two smaller magnets, each with a north and a south pole. Nobody has ever found a single isolated pole, which is why magnetic field lines always close on themselves.'),
    I('oscilloscope', 'Oscilloscope', 'physics', 4, 'boost', 'induction', 'Plots voltage against time, so you can see a signal’s shape: read off its period and peak value, or the phase lag between the current and the voltage in an AC circuit.'),
    I('cloud-chamber', 'Cloud chamber', 'physics', 4, 'box', 'nuclear', 'Alcohol vapour above a very cold plate is ready to condense, so every charged particle passing through leaves a trail of droplets: short thick tracks for alpha particles, thin wiggly ones for electrons and long straight ones for cosmic-ray muons.'),
    I('faraday-ring', 'Faraday’s induction ring', 'physics', 5, 'boost', 'induction', 'On 29 August 1831 Michael Faraday wound two coils on opposite sides of an iron ring. Switching the current in one on or off sent a brief pulse through the other: a changing magnetic flux induces an EMF. Every generator and transformer works this way.'),

    I('bunsen', 'Bunsen burner', 'chemistry', 3, null, 'chem-thermo', 'Opening the air hole mixes air into the gas before it burns, turning a sooty yellow flame into a much hotter blue one, about 1500 °C just above the inner cone. Robert Bunsen used its clean flame to study the colours that elements give off.'),
    I('conical-flask', 'Conical flask', 'chemistry', 3, null, 'chem-titration', 'Its sloping sides let you swirl a titration without splashing. This one has just reached the end point: phenolphthalein turns faint pink as soon as the acid is used up.'),
    I('burette', 'Burette', 'chemistry', 3, null, 'chem-solutions', 'Delivers a measured volume to within about 0.05 cm³. Read the bottom of the meniscus at eye level, and repeat until two titres agree to within 0.10 cm³.'),
    I('sep-funnel', 'Separating funnel', 'chemistry', 3, null, 'chem-synthesis', 'Shake two liquids that do not mix, let them settle into layers and drain the lower one through the tap. Chemists use it to wash a product, or to pull it out of water into an organic solvent.'),
    I('rotavap', 'Rotary evaporator', 'chemistry', 4, 'stake', 'chem-phases', 'Lowering the pressure lowers a solvent’s boiling point, so a rotavap boils solvent off at 30–40 °C, spinning the flask to spread the liquid in a thin film that evaporates fast.'),
    I('nmr', 'NMR spectrometer', 'chemistry', 4, 'card', 'chem-spectro', 'A superconducting magnet makes ¹H and ¹³C nuclei behave like tiny compass needles. The radio frequency each one absorbs depends on its chemical environment, so the spectrum maps a molecule’s skeleton atom by atom.'),
    I('kaliapparat', 'Liebig’s five-bulb apparatus', 'chemistry', 5, 'gems', 'chem-moles', 'Justus von Liebig’s 1831 Kaliapparat trapped the carbon dioxide from a burning sample in potash solution. Weighing the bulbs before and after gave the carbon content, and turned organic analysis into routine work. It is still the emblem of the American Chemical Society.'),

    I('hand-lens', 'Hand lens', 'biology', 3, null, 'bio-plantdiv', 'A ×10 lens shows the stomata on a leaf, the scales on a butterfly’s wing and the facets of a fly’s compound eye. Hold it close to your eye and bring the specimen up to it.'),
    I('petri-dish', 'Petri dish', 'biology', 3, null, 'bio-microbes', 'Each colony on the agar grew from a single cell, so counting colonies counts the living cells in a sample. In 1928 Alexander Fleming noticed penicillin because a mould had killed the bacteria around it on a dish like this.'),
    I('micropipette', 'Micropipette', 'biology', 3, null, 'bio-enzymes', 'Delivers volumes down to a microlitre, a millionth of a litre, by moving a piston a set distance. A fresh disposable tip for every sample stops one tube contaminating the next.'),
    I('quadrat', 'Quadrat', 'biology', 3, null, 'bio-populations', 'Drop a square frame at random points, count what grows inside and scale up: a few dozen samples estimate the population of a whole meadow.'),
    I('centrifuge', 'Centrifuge', 'biology', 4, 'box', 'bio-cells', 'Spinning tubes at thousands of g makes heavy particles settle fast: nuclei first, then mitochondria and chloroplasts, then ribosomes. Spinning harder step by step separates a cell’s parts by size and density.'),
    I('pcr', 'PCR thermocycler', 'biology', 4, 'gems', 'bio-dna', 'Heats and cools tubes over and over: about 95 °C to separate DNA strands, 55 °C for primers to bind and 72 °C for a heat-proof polymerase to copy. Each cycle doubles the target, so 30 cycles make about a billion copies.'),
    I('swan-flask', 'Pasteur’s swan-neck flask', 'biology', 5, 'box', 'bio-inquiry', 'In 1859 Louis Pasteur boiled broth in flasks with long S-shaped necks. Air could get in, but dust and microbes stuck in the bend, and the broth stayed clear for years. Tip a flask so the broth touched the neck and it soon went cloudy: life comes only from life.'),

    I('planisphere', 'Planisphere', 'astronomy', 3, null, 'astro-sphere', 'A star wheel: turn the date to the time and the window shows which constellations are up. The pivot is Polaris, which barely moves because it sits almost exactly on Earth’s axis.'),
    I('binoculars', '7 × 50 binoculars', 'astronomy', 3, null, 'astro-moon', '7 × 50 means seven times magnification and 50 mm lenses. Their wide, bright view is ideal for the Moon’s craters, Jupiter’s moons and star clusters like the Pleiades.'),
    I('sundial', 'Sundial', 'astronomy', 3, null, 'astro-time', 'The gnomon’s sloping edge points at the celestial pole, so its shadow turns 15° an hour. Sundial time and clock time can differ by up to about 16 minutes: the equation of time.'),
    I('spectroscope', 'Hand spectroscope', 'astronomy', 3, null, 'astro-spectra', 'A prism or grating spreads light into its colours. A street lamp shows a few bright lines; sunlight shows a rainbow crossed by dark lines, the fingerprints of the elements in the Sun’s atmosphere.'),
    I('sextant', 'Sextant', 'astronomy', 4, 'boost', 'astro-sphere', 'Two mirrors bring a star (or the Sun) and the horizon together in the eyepiece, so you can read the angle between them. With an accurate clock, that angle tells a navigator where they are at sea.'),
    I('dobsonian', 'Dobsonian telescope', 'astronomy', 4, 'card', 'astro-telescopes', 'A Newtonian reflector on a simple rocking box. John Dobson built them from ship portholes and cardboard tubes to show the sky to passers-by in San Francisco; big mirrors on cheap mounts brought faint galaxies within amateurs’ reach.'),
    I('galileo-scope', 'Galileo’s telescope', 'astronomy', 5, 'card', 'astro-planets', 'In 1610 Galileo turned a telescope of his own making, magnifying about 20 times, on the night sky. He saw craters on the Moon, the phases of Venus and four moons circling Jupiter: proof that not everything goes round the Earth.'),

    I('rubber-duck', 'Rubber duck', 'computing', 3, null, 'py-objects', 'Rubber duck debugging: explain your code to the duck, one line at a time. Saying out loud what each line should do is often enough to spot the one that doesn’t.'),
    I('punched-card', 'Punched card', 'computing', 3, null, 'cs-data', 'Each of the 80 columns held one character as a pattern of holes, so one card was one line of code. Programmers in the 1960s carried their programs in boxes of cards, and dropping a box was a disaster.'),
    I('floppy', 'Floppy disk', 'computing', 3, null, 'cs-shell', 'A 3½-inch floppy held 1.44 MB, about one photo from a phone today. It lives on as the save icon.'),
    I('ethernet', 'Network cable', 'computing', 3, null, 'cs-internet', 'Four twisted pairs of copper. Twisting a pair makes interference hit both wires equally, so it cancels when the receiver takes the difference. A Cat 6 cable carries up to 10 gigabits a second.'),
    I('sbc', 'Single-board computer', 'computing', 4, 'combo', 'cpp-basics', 'A whole Linux computer the size of a card: processor, memory, USB ports and rows of GPIO pins for sensors and motors. Cheap enough to build into experiments, robots and weather stations.'),
    I('server-rack', 'Server rack', 'computing', 4, 'coins', 'js-async', 'Every web page you load is answered by servers like these, stacked in data centres. Big sites spread requests across thousands of machines, so no single failure takes the site down.'),
    I('difference-engine', 'Babbage’s Difference Engine', 'computing', 5, 'combo', 'math-recurrences', 'Charles Babbage designed it in the 1820s to print mathematical tables without human error. It evaluates a polynomial using nothing but addition, by the method of finite differences. London’s Science Museum finally built his Difference Engine No. 2 in 1991, and it works to 31 digits.')
  ];
  const SUP = [
    { id: 'sup-boost', n: 'Double XP charge', r: 3, supply: 'boost', emoji: '⚡', d: 'One Double XP boost, ready to start whenever you choose (from the dashboard or the daily goal page).' },
    { id: 'sup-freeze', n: 'Streak freeze', r: 3, supply: 'freeze', emoji: '🧊', d: 'Keeps your streak alive if you miss a day. You can hold two; with two already, you get 💎 30 instead.' },
    { id: 'sup-coins', n: 'Coin pouch', r: 3, supply: 'coins', emoji: '🪙', d: '◉ 50 back in your wallet.' },
    { id: 'sup-gems', n: 'Gem pouch', r: 3, supply: 'gems', emoji: '💎', d: '💎 20.' }
  ];
  const BY = {}; ITEMS.concat(SUP).forEach((x) => { BY[x.id] = x; });
  const LEG = ITEMS.filter((x) => x.r === 5), EPIC = ITEMS.filter((x) => x.r === 4), RARE = ITEMS.filter((x) => x.r === 3).concat(SUP);

  /* ---------- Banners: the featured one changes every three days ---------- */
  const BANNERS = [
    { id: 'starry', name: 'Starry Messenger', leg: 'galileo-scope', epics: ['sextant', 'dobsonian', 'planimeter'], text: 'In 1610 Galileo published Sidereus Nuncius, “The Starry Messenger”: mountains on the Moon, countless stars in the Milky Way and four moons circling Jupiter, all seen through telescopes he made himself.' },
    { id: 'force', name: 'Lines of Force', leg: 'faraday-ring', epics: ['oscilloscope', 'cloud-chamber', 'sbc'], text: 'Faraday pictured magnetism as lines of force filling space. In 1831 his iron ring turned that picture into induction, and within months he had built the first dynamo.' },
    { id: 'analysis', name: 'The Art of Analysis', leg: 'kaliapparat', epics: ['rotavap', 'nmr', 'centrifuge'], text: 'Liebig’s five glass bulbs made it routine to find the carbon in any compound: burn it, trap the carbon dioxide and weigh. Analysis has been the backbone of chemistry ever since.' },
    { id: 'life', name: 'Life from Life', leg: 'swan-flask', epics: ['centrifuge', 'pcr', 'nmr'], text: 'Pasteur’s swan-neck flasks settled an argument that had run since Aristotle: broth only spoils when microbes reach it.' },
    { id: 'arithmetic', name: 'Arithmetic Machines', leg: 'pascaline', epics: ['slide-rule', 'planimeter', 'oscilloscope'], text: 'Long before electronics, people built machines to do their sums: Pascal’s brass wheels, the logarithms of the slide rule, the planimeter’s rolling wheel.' },
    { id: 'engines', name: 'Engines of Difference', leg: 'difference-engine', epics: ['sbc', 'server-rack', 'slide-rule'], text: 'Babbage’s engine computed tables using nothing but addition, and Ada Lovelace saw that such machines could one day work with far more than numbers.' }
  ];
  const STANDARD = { id: 'standard', name: 'Lab Supplies', text: 'The permanent banner. Every instrument can turn up here, with no featured items: cheaper pulls and a pity counter of its own.' };
  const dayNum = (d) => { d = d || new Date(); return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY); };
  function rotation(offset) {
    const p = Math.floor(dayNum() / PERIOD) + (offset || 0), n = BANNERS.length;
    const e = new Date((p + 1) * PERIOD * DAY);
    return { b: BANNERS[((p % n) + n) % n], period: p, end: new Date(e.getUTCFullYear(), e.getUTCMonth(), e.getUTCDate()) };
  }
  function left(t) {
    const ms = Math.max(0, t - Date.now()), d = Math.floor(ms / DAY), hh = Math.floor((ms % DAY) / 3600000), m = Math.floor((ms % 3600000) / 60000);
    return d ? d + 'd ' + hh + 'h' : hh ? hh + 'h ' + m + 'm' : Math.max(1, m) + 'm';
  }

  /* ---------- State ---------- */
  const give0 = PB.wallet.give;
  function G() {
    const s = S();
    if (!s.gear) {
      s.gear = { own: {}, eq: {}, tickets: START_TICKETS, pity: { f5: 0, f4: 0, s5: 0, s4: 0 }, guar5: false, guar4: false, pulls: 0, hist: [], seen: {}, stats: { xp: 0, coins: 0, gems: 0, recycled: 0 } };
      PB.save();
    }
    const g = s.gear;
    g.own = g.own || {}; g.eq = g.eq || {}; g.pity = g.pity || { f5: 0, f4: 0, s5: 0, s4: 0 }; g.hist = g.hist || []; g.seen = g.seen || {}; g.stats = g.stats || { xp: 0, coins: 0, gems: 0, recycled: 0 };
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
    if (refund) give0('coins', refund, 'garden refund', true);
    g.tickets += species;
    PB.save();
    if ((refund || species) && PB.rewardModal) setTimeout(() => PB.rewardModal({ icon: '🔬', eyebrow: 'The science garden has closed', title: 'Coins now buy lab equipment', text: 'Pull for real scientific instruments and equip them for bonus XP and perks in <a href="#gear">Lab equipment</a>. You get back what the garden cost you, minus what harvests paid, and a pull ticket for every species in your herbarium.', rewards: [refund ? ['coins', refund] : null, species ? ['ticket', species] : null].filter(Boolean), button: 'Great', big: true }), 1500);
  }

  /* ---------- Effects ---------- */
  const mkOf = (id) => Math.min(5, G().own[id] || 0);
  function equipped(sub) { const id = G().eq[sub]; return id && BY[id] && G().own[id] ? BY[id] : null; }
  const xpPct = (it, mk) => XP_PCT[it.r][(mk || mkOf(it.id) || 1) - 1];
  const perkVal = (it, mk) => (it.perk ? PERKS[it.perk][it.r][(mk || mkOf(it.id) || 1) - 1] : 0);
  function perk(type) {
    let t = 0;
    SUBS.forEach((sub) => { const it = equipped(sub); if (it && it.perk === type) t += perkVal(it); });
    if (type === 'boost') return t;
    if (type === 'combo') t = Math.min(t, 100);
    return t / 100;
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
    if (ev.type !== 'xp' || !(ev.amount > 0)) return;
    const why = String(ev.reason || '');
    if (/^Combo ×/.test(why)) { const b = sround(ev.amount * perk('combo')); if (b > 0) bonusXP(b, 'Lab gear · combo'); return; }
    if (!ALLOW.test(why)) return;
    const sub = ctx || drillCtx || (/^(Code challenge|Terminal mission)/.test(why) ? 'computing' : routeSub());
    const it = sub && equipped(sub);
    if (!it) return;
    const b = sround(ev.amount * xpPct(it) / 100);
    if (b > 0) bonusXP(b, 'Lab gear · ' + it.n);
  });
  // Coin perk: every coin you earn, except refunds and returned stakes, is topped up.
  PB.wallet.give = function (kind, n, why, quiet) {
    if ((kind === 'coins' || kind === 'gold') && n > 0 && why !== 'prediction') {
      const b = sround(n * perk('coins'));
      if (b > 0) { n += b; G().stats.coins += b; }
    }
    return give0.call(this, kind, n, why, quiet);
  };

  /* ---------- Pulling ---------- */
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const p5 = (n) => (n >= HARD5 ? 1 : n > SOFT5 ? Math.min(1, BASE5 + STEP5 * (n - SOFT5)) : BASE5);
  function rollOne(kind) {
    const g = G(), b = kind === 'featured' ? rotation().b : null, k = b ? 'f' : 's';
    g.pity[k + '5']++; g.pity[k + '4']++;
    let r = 3;
    if (Math.random() < p5(g.pity[k + '5'])) r = 5;
    else if (g.pity[k + '4'] >= HARD4 || Math.random() < BASE4) r = 4;
    if (r === 5) { g.pity[k + '5'] = 0; g.pity[k + '4'] = 0; } else if (r === 4) g.pity[k + '4'] = 0;
    let it, feat = false;
    if (r === 5) {
      if (b) { if (g.guar5 || Math.random() < 0.5) { it = BY[b.leg]; g.guar5 = false; feat = true; } else { it = pick(LEG.filter((x) => x.id !== b.leg)); g.guar5 = true; } } else it = pick(LEG);
    } else if (r === 4) {
      if (b) { if (g.guar4 || Math.random() < 0.5) { it = BY[pick(b.epics)]; g.guar4 = false; feat = true; } else { it = pick(EPIC.filter((x) => b.epics.indexOf(x.id) < 0)); g.guar4 = true; } } else it = pick(EPIC);
    } else it = pick(RARE);
    return grant(it, b ? b.id : 'standard', feat);
  }
  function grant(it, bid, feat) {
    const g = G(), res = { it: it, r: it.r, feat: feat };
    g.pulls++;
    if (it.supply) {
      if (it.supply === 'boost') { const l = S().loop2 || (S().loop2 = {}); l.boosts = (l.boosts || 0) + 1; res.note = '+1 Double XP boost'; }
      else if (it.supply === 'freeze') { const l = S().loop || (S().loop = {}); if ((l.freezes || 0) < 2) { l.freezes = (l.freezes || 0) + 1; res.note = '+1 streak freeze'; } else { give0('gems', 30, null, true); res.note = 'Freezes full: 💎 30'; } }
      else if (it.supply === 'coins') { give0('coins', 50, null, true); res.note = '◉ +50'; }
      else { give0('gems', 20, null, true); res.note = '💎 +20'; }
    } else {
      const had = g.own[it.id] || 0;
      if (had >= 5) { give0('coins', RECYCLE[it.r], null, true); g.stats.recycled += RECYCLE[it.r]; res.mk = 5; res.note = 'Mk V already: ◉ +' + RECYCLE[it.r]; }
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
  function cost(kind, count) {
    const units = count === 10 ? 9 : count, t = Math.min(G().tickets, units);
    return { tickets: t, coins: (units - t) * PRICE[kind] };
  }
  function doPull(kind, count) {
    const c = cost(kind, count);
    if (PB.wallet.coins() < c.coins) return;
    if (c.coins && !PB.wallet.spend('coins', c.coins)) return;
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

  /* ---------- Pieces of UI ---------- */
  const iconHTML = (it) => '<span class="gi">' + (it.supply ? '<span class="gi-emoji">' + it.emoji + '</span>' : SVG(ICONS[it.id]())) + '</span>';
  // o.show: draw in full colour even if not owned (banners, detail window); o.mk / o.fresh: the mark and NEW
  // flag to show instead of the current state (pull results show what each copy did).
  function tile(it, size, extra, o) {
    o = o || {};
    const mk = it.supply ? 0 : (o.mk != null ? o.mk : mkOf(it.id)), own = !!it.supply || mk > 0 || o.show;
    const fresh = o.fresh != null ? o.fresh : !it.supply && mk > 0 && G().seen[it.id] === 0;
    return h('div', { class: 'gtile r' + it.r + ' ' + (size || 'md') + (own ? '' : ' locked') + (fresh ? ' fresh' : '') + (extra ? ' ' + extra : '') }, [
      h('div', { class: 'gt-ic', html: iconHTML(it) }),
      h('div', { class: 'gt-name', text: it.n }),
      h('div', { class: 'gt-stars', text: '★'.repeat(it.r) }),
      mk ? h('span', { class: 'gt-mk', text: MK[mk] }) : null
    ]);
  }
  const fxLines = (it, mk) => [h('span', {}, [h('b', { text: '+' + xpPct(it, mk) + '% ' + PB.subject(it.sub).name.toLowerCase() + ' XP' })]), it.perk ? h('span', { text: PERKS[it.perk].text(perkVal(it, mk)) }) : null];
  function wallet() {
    const g = G(), owned = ITEMS.filter((x) => g.own[x.id]).length;
    const chip = (ic, v, lbl) => h('span', { class: 'gw' }, [ic + ' ' + v, h('small', { text: lbl })]);
    return h('div', { class: 'gear-wallet' }, [chip('◉', PB.wallet.coins(), 'coins'), chip('💎', PB.wallet.gems(), 'gems'), chip('🎟', g.tickets, g.tickets === 1 ? 'pull ticket' : 'pull tickets'), chip('🔬', owned + ' / ' + ITEMS.length, 'instruments')]);
  }
  function pityLine(kind) {
    const g = G(), k = kind === 'featured' ? 'f' : 's';
    const to5 = HARD5 - g.pity[k + '5'], to4 = HARD4 - g.pity[k + '4'];
    const parts = [h('span', {}, ['Legendary within ', h('b', { text: String(to5) }), ' pull' + (to5 === 1 ? '' : 's')]), h('span', {}, ['epic or better within ', h('b', { text: String(to4) })])];
    if (kind === 'featured') parts.push(h('span', { class: g.guar5 ? 'gb-guar' : '' }, [g.guar5 ? 'next legendary is guaranteed featured' : 'next legendary: 50% featured']));
    return h('div', { class: 'gb-pity' }, parts);
  }
  function pullButtons(kind) {
    const btn = (count) => {
      const c = cost(kind, count), ok = PB.wallet.coins() >= c.coins;
      const price = [c.tickets ? '🎟 ' + c.tickets : null, c.coins ? '◉ ' + c.coins : null].filter(Boolean).join(' + ');
      return h('button', { class: 'btn gb-pull' + (count === 10 ? ' primary' : ''), type: 'button', disabled: ok ? null : 'disabled', title: ok ? null : 'You need ◉ ' + (c.coins - PB.wallet.coins()) + ' more', onclick: () => doPull(kind, count) }, [h('b', { text: 'Pull ×' + count }), h('small', { text: price })]);
    };
    return h('div', { class: 'gb-actions' }, [btn(1), btn(10)]);
  }
  function rates(kind) {
    const b = rotation().b;
    return h('details', { class: 'gb-rates' }, [h('summary', { text: 'Odds and rules' }), h('ul', {}, [
      h('li', { text: 'Each pull: legendary 1.6%, epic 10%, rare 88.4%. From the 41st pull without a legendary the chance rises by 7 points a pull, and the 55th is always legendary: about one legendary every 32 pulls on average. The 10th pull without an epic or better is always epic or better.' }),
      kind === 'featured' ? h('li', { text: 'Half of the legendaries here are ' + BY[b.leg].n + '. If one is not, the next legendary is guaranteed to be the featured one. Half of the epics are one of the three featured epics, with the same guarantee. Pity and guarantees carry over when the banner changes.' }) : h('li', { text: 'Every legendary and epic is equally likely. This banner keeps its own pity counter.' }),
      h('li', { text: 'Rare pulls include supplies: Double XP charges, streak freezes and coin and gem pouches.' }),
      h('li', { text: 'Duplicates raise an instrument’s mark, up to Mk V, which strengthens its effects. After Mk V a duplicate is recycled for coins (rare ◉ ' + RECYCLE[3] + ', epic ◉ ' + RECYCLE[4] + ', legendary ◉ ' + RECYCLE[5] + ').' }),
      h('li', { text: 'A pull costs ◉ ' + PRICE.featured + ' on the featured banner and ◉ ' + PRICE.standard + ' on Lab Supplies; ten pulls cost nine. One ticket pays for one pull on either banner, and is used before coins.' })
    ])]);
  }
  function bannerPanel(kind) {
    if (kind === 'featured') {
      const rot = rotation(), b = rot.b, L = BY[b.leg], nx = rotation(1);
      return h('section', { class: 'gear-banner', style: '--bc: var(--s-' + L.sub + ')' }, [
        h('button', { class: 'gb-art', type: 'button', 'aria-label': 'About ' + L.n, onclick: () => show(L.id) }, [tile(L, 'xl', 'glow', { show: true })]),
        h('div', { class: 'gb-info' }, [
          h('div', { class: 'eyebrow' }, ['Featured banner · ', h('span', { class: 'gb-left', 'data-end': String(+rot.end), text: 'ends in ' + left(rot.end) })]),
          h('h2', { text: b.name }),
          h('p', { class: 'gb-blurb', text: b.text }),
          h('div', { class: 'gb-feat-lbl', text: 'Rate-up: ' + L.n + ' and three epics' }),
          h('div', { class: 'gb-feat' }, b.epics.map((id) => h('button', { class: 'gb-mini', type: 'button', onclick: () => show(id) }, [tile(BY[id], 'sm', '', { show: true })]))),
          pityLine('featured'), pullButtons('featured'), rates('featured'),
          h('div', { class: 'gb-next' }, ['Next banner: ', h('b', { text: nx.b.name }), ' (' + BY[nx.b.leg].n + '), from ' + rot.end.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })])
        ])
      ]);
    }
    return h('section', { class: 'gear-banner std', style: '--bc: var(--accent)' }, [
      h('div', { class: 'gb-art std-art' }, LEG.map((x) => h('button', { class: 'gb-mini', type: 'button', onclick: () => show(x.id) }, [tile(x, 'sm', '', { show: true })]))),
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
      const mine = ITEMS.filter((x) => x.sub === sub && g.own[x.id]).sort((a, b) => b.r - a.r || mkOf(b.id) - mkOf(a.id));
      grid.appendChild(h('div', { class: 'gs-station', style: '--bc: var(--s-' + sub + ')' }, [
        h('div', { class: 'gs-head' }, [h('span', { class: 'gs-mark', text: sj.mark }), h('b', { text: STATION[sub] }), h('small', { text: sj.name })]),
        it ? h('button', { class: 'gs-item', type: 'button', onclick: () => show(it.id) }, [tile(it, 'md'), h('div', { class: 'gs-fx' }, fxLines(it))])
          : h('div', { class: 'gs-empty', text: mine.length ? 'Empty: choose an instrument below' : 'No ' + sj.name.toLowerCase() + ' instruments yet' }),
        mine.length > 1 || (mine.length && !it) ? h('div', { class: 'gs-pick', role: 'group', 'aria-label': 'Choose the ' + STATION[sub].toLowerCase() + ' instrument' }, mine.map((x) => h('button', { class: 'gs-opt r' + x.r + (it && it.id === x.id ? ' on' : ''), type: 'button', title: x.n + ' ' + MK[mkOf(x.id)], 'aria-label': 'Equip ' + x.n, 'aria-pressed': it && it.id === x.id ? 'true' : 'false', html: iconHTML(x), onclick: () => { equip(sub, x.id); view(); } }))) : null
      ]));
    });
    const lines = [];
    SUBS.forEach((sub) => { const it = equipped(sub); if (it) lines.push('+' + xpPct(it) + '% ' + PB.subject(sub).name.toLowerCase() + ' XP'); });
    Object.keys(PERKS).forEach((k) => { const holders = SUBS.map(equipped).filter((it) => it && it.perk === k); if (holders.length) { const v = holders.reduce((a, it) => a + perkVal(it), 0); lines.push(PERKS[k].text(k === 'combo' ? Math.min(v, 100) : v) + ' (' + holders.map((x) => x.n).join(', ') + ')'); } });
    const st = g.stats;
    return h('section', { class: 'gear-sec' }, [
      h('h2', { text: 'Your lab bench' }),
      h('p', { class: 'gear-note', text: 'One instrument per station. Each gives bonus XP when you study its subject (problems, reading, labs, quick checks and drills); epic and legendary instruments also add a perk that works everywhere.' }),
      grid,
      h('div', { class: 'gear-fx' }, [h('b', { text: lines.length ? 'Active boosts' : 'No boosts yet: pull an instrument to fill a station.' }), lines.length ? h('ul', {}, lines.map((t) => h('li', { text: t }))) : null,
        st.xp || st.coins || st.gems ? h('small', { text: 'So far your equipment has earned you +' + st.xp + ' XP, ◉ ' + st.coins + ' and 💎 ' + st.gems + '.' }) : null])
    ]);
  }
  function exchange() {
    const g = G();
    const buy = (n, gems) => h('button', { class: 'btn small', type: 'button', disabled: PB.wallet.gems() >= gems ? null : 'disabled', text: '🎟 ' + n + ' for 💎 ' + gems, onclick: () => { if (!PB.wallet.spend('gems', gems)) return; g.tickets += n; PB.save(); if (PB.renderHUD) PB.renderHUD(); view(); } });
    return h('section', { class: 'gear-sec gear-xch' }, [h('h2', { text: 'Pull tickets' }), h('p', { class: 'gear-note', text: 'You have 🎟 ' + g.tickets + '. Reaching your daily goal gives one every day, and a ticket pays for one pull on either banner. You can also trade gems:' }), h('div', { class: 'gb-actions' }, [buy(1, TICKET_GEMS), buy(10, TEN_TICKETS_GEMS)])]);
  }
  function collection() {
    const g = G(), owned = ITEMS.filter((x) => g.own[x.id]).length;
    const sec = h('section', { class: 'gear-sec' }, [h('h2', { text: 'Collection · ' + owned + ' of ' + ITEMS.length + ' instruments' }), h('p', { class: 'gear-note', text: 'Every instrument is real. Open one to read what it does, where it is used in the book and what it gives at each mark.' })]);
    SUBS.forEach((sub) => {
      const list = ITEMS.filter((x) => x.sub === sub).sort((a, b) => b.r - a.r);
      sec.append(h('h3', { class: 'gc-sub', style: '--bc: var(--s-' + sub + ')', text: PB.subject(sub).mark + ' ' + STATION[sub] + ' · ' + list.filter((x) => g.own[x.id]).length + '/' + list.length }), h('div', { class: 'gear-coll' }, list.map((x) => h('button', { class: 'gc-btn', type: 'button', 'aria-label': x.n + ', ' + TIER[x.r] + (g.own[x.id] ? ', ' + MK[mkOf(x.id)] : ', not owned yet'), onclick: () => show(x.id) }, [tile(x, 'md')]))));
    });
    sec.append(h('h3', { class: 'gc-sub', text: '📦 Supplies (from rare pulls)' }), h('div', { class: 'gear-coll' }, SUP.map((x) => h('button', { class: 'gc-btn', type: 'button', onclick: () => show(x.id) }, [tile(x, 'md')]))));
    return sec;
  }
  function history() {
    const g = G();
    if (!g.hist.length) return null;
    const ago = (t) => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' d ago'; };
    const bname = (id) => (id === 'standard' ? STANDARD.name : (BANNERS.find((b) => b.id === id) || {}).name || id);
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
    const body = [h('div', { class: 'gd-top' }, [tile(it, 'lg', '', { show: true, fresh: false }), h('div', {}, [
      h('div', { class: 'eyebrow', text: TIER[it.r] + (it.supply ? ' supply' : ' · ' + PB.subject(it.sub).name + ' · ' + STATION[it.sub]) }),
      h('h2', { text: it.n + (own ? ' ' + MK[mk] : '') }),
      h('div', { class: 'gt-stars r' + it.r, text: '★'.repeat(it.r) }),
      !it.supply && !own ? h('small', { class: 'gd-locked', text: 'Not in your lab yet' }) : null
    ])]), h('p', { class: 'gd-text', text: it.d })];
    if (!it.supply) {
      const rows = [1, 2, 3, 4, 5].map((m) => h('tr', { class: m === mk ? 'on' : '' }, [h('th', { text: MK[m] }), h('td', { text: '+' + xpPct(it, m) + '% ' + PB.subject(it.sub).name.toLowerCase() + ' XP' }), it.perk ? h('td', { text: PERKS[it.perk].text(perkVal(it, m)) }) : null]));
      body.push(h('table', { class: 'gd-marks' }, [h('tbody', {}, rows)]));
      body.push(h('small', { class: 'gd-note', text: 'Each duplicate raises the mark by one.' + (own && mk < 5 ? ' ' + (5 - mk) + ' more to reach Mk V.' : '') }));
      if (ch) body.push(h('p', { class: 'gd-ch' }, ['Used in ', h('a', { href: '#ch-' + ch.id, onclick: () => { ov.remove(); document.removeEventListener('keydown', esc, true); } }, [PB.subject(ch.subject).name + ' · ' + ch.title])]));
    }
    const eq = !it.supply && own ? equipped(it.sub) : null;
    const actions = h('div', { class: 'gb-actions gd-actions' }, [
      !it.supply && own ? (eq && eq.id === it.id ? h('button', { class: 'btn', type: 'button', text: 'Unequip', onclick: () => { equip(it.sub, null); close(); } }) : h('button', { class: 'btn primary', type: 'button', text: 'Equip at the ' + STATION[it.sub].toLowerCase(), onclick: () => { equip(it.sub, it.id); close(); } })) : null,
      h('button', { class: 'btn ghost', type: 'button', text: 'Close', onclick: close })
    ]);
    body.push(actions);
    const ov = h('div', { class: 'reward-ov gear-ov', role: 'dialog', 'aria-modal': 'true', 'aria-label': it.n, onclick: (e) => { if (e.target === ov) close(); } }, [h('div', { class: 'reward-box gear-detail' }, body)]);
    document.body.appendChild(ov);
    document.addEventListener('keydown', esc, true);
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
    ov.append(h('div', { class: 'gp-title', text: (kind === 'featured' ? rotation().b.name : STANDARD.name) + ' · ' + count + ' pull' + (count > 1 ? 's' : '') }), grid, foot, skip);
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
      const news = res.filter((x) => x.isNew).length, ups = res.filter((x) => x.mk && !x.isNew && !/Mk V already/.test(x.note || '')).length, best = Math.max.apply(null, res.map((x) => x.r));
      foot.append(h('p', { class: 'gp-sum', text: [news ? news + ' new instrument' + (news > 1 ? 's' : '') : null, ups ? ups + ' upgraded' : null, best === 5 ? 'a legendary!' : best === 4 ? 'epic or better ✓' : null].filter(Boolean).join(' · ') || 'Supplies and duplicates this time.' }));
      const again = (n) => { const c = cost(kind, n), ok = PB.wallet.coins() >= c.coins; return h('button', { class: 'btn' + (n === 10 ? ' primary' : ''), type: 'button', disabled: ok ? null : 'disabled', text: 'Again ×' + n + ' · ' + ([c.tickets ? '🎟 ' + c.tickets : null, c.coins ? '◉ ' + c.coins : null].filter(Boolean).join(' + ')), onclick: () => { close(); doPull(kind, n); } }); };
      foot.append(h('div', { class: 'gb-actions' }, [h('button', { class: 'btn ghost gp-done', type: 'button', text: 'Done', onclick: close }), again(1), again(10)]));
      setTimeout(() => { const b = foot.querySelector('.gp-done'); if (b) b.focus(); }, 30);
    }
    document.addEventListener('keydown', keys, true);
    if (reduce) openAll(); else timer = setTimeout(step, 650);
  }

  /* ---------- The page ---------- */
  let tab = 'featured';
  function view() {
    const rot = rotation();
    const tabs = h('div', { class: 'gear-btabs', role: 'tablist' }, [['featured', '★ ' + rot.b.name], ['standard', STANDARD.name]].map(([k, label]) => h('button', { class: 'gear-btab' + (tab === k ? ' on' : ''), type: 'button', role: 'tab', 'aria-selected': tab === k ? 'true' : 'false', onclick: () => { tab = k; view(); } }, [h('b', { text: label }), h('small', { text: k === 'featured' ? 'featured · changes every 3 days' : 'standard · always open' })])));
    const wrap = h('div', { class: 'gear-page' }, [
      h('div', { class: 'gear-head' }, [
        h('div', { class: 'eyebrow', text: 'Spend coins · equip instruments · earn more' }),
        h('h1', { text: '🔬 Lab equipment' }),
        h('p', { class: 'lede', text: 'Pull for real scientific instruments and equip one at each of six stations. Every instrument adds bonus XP in its subject, and epic and legendary ones add a perk. The featured banner changes every three days.' }),
        wallet()
      ]),
      tabs, bannerPanel(tab), bench(), exchange(), collection(), history()
    ]);
    PB.setView([wrap], 'gear');
  }
  PB.views.gear = view;
  // Keep the countdown fresh, and redraw when the featured banner turns over.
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
    const g = G(), rot = rotation(), L = BY[rot.b.leg], pulls = g.tickets + Math.floor(PB.wallet.coins() / PRICE.featured);
    PB.playRow(wrap).appendChild(h('a', { class: 'today-card gear-card', href: '#gear', style: '--bc: var(--s-' + L.sub + ')' }, [
      h('div', { class: 'gear-card-ic', html: iconHTML(L) }),
      h('div', { class: 'eyebrow', text: '🔬 Lab equipment' }),
      h('h3', { text: rot.b.name }),
      h('small', { text: L.n + ' featured · ' + left(rot.end) + ' left' }),
      h('small', { class: 'gear-card-pulls', text: pulls ? pulls + ' pull' + (pulls === 1 ? '' : 's') + ' ready' + (g.tickets ? ' · 🎟 ' + g.tickets : '') : 'Study to earn coins for pulls' })
    ]));
  };
  const prevHead = PB.chapterHeadExtras;
  PB.chapterHeadExtras = function (ch, head) {
    if (prevHead) prevHead(ch, head);
    const it = equipped(ch.subject);
    if (it) head.appendChild(h('a', { class: 'gear-chip', href: '#gear', title: 'Your ' + STATION[ch.subject].toLowerCase() + ' instrument' }, [h('span', { class: 'gear-chip-ic', html: iconHTML(it) }), h('span', { text: it.n + ' ' + MK[mkOf(it.id)] + ' · +' + xpPct(it) + '% XP here' })]));
  };
  if (PB.BADGES) PB.BADGES.push(
    { id: 'gear1', mark: '🔬', name: 'Requisitioned', desc: 'Make your first equipment pull.', test: () => G().pulls >= 1 },
    { id: 'gearLeg', mark: '🌟', name: 'Museum Piece', desc: 'Pull a legendary instrument.', test: () => LEG.some((x) => G().own[x.id]) },
    { id: 'gearBench', mark: '🧰', name: 'Fully Equipped', desc: 'Equip an instrument at all six stations.', test: () => SUBS.every((sub) => equipped(sub)) },
    { id: 'gearMk5', mark: '⚙️', name: 'Calibrated', desc: 'Raise an instrument to Mk V.', test: () => Object.keys(G().own).some((k) => G().own[k] >= 5) },
    { id: 'gearAll', mark: '🏛', name: 'Curator', desc: 'Own every instrument.', test: () => ITEMS.every((x) => G().own[x.id]) }
  );

  PB.gear = {
    tickets: () => G().tickets,
    addTickets: (n) => { G().tickets += n; PB.save(); if (PB.renderHUD) PB.renderHUD(); },
    items: ITEMS, supplies: SUP, banners: BANNERS, rotation: rotation, equipped: equipped, perk: perk, show: show, icon: iconHTML,
    _roll: rollOne, _p5: p5
  };
  G(); migrateGarden();
})();
