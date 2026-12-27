(function () {
'use strict';
var APP = document.documentElement.dataset.app, CRYPTO = APP === 'crypto';
var DISK = window.DISK || null, SAMPLE = !!(DISK && DISK.sample);
var KEY = 'coffer.' + APP + '.', CODE = /^([A-Za-z0-9-]{20,64})\.([A-Za-z0-9_-]{43})$/, MAX = 2e6;
var STALE_MIN = 90, TZ = 'Asia/Jerusalem', NY = 'America/New_York';
var S = { d: null, v: null, sig: '', problem: '', range: 'week', reading: false, prices: {}, pricesAt: 0, open: {}, shown: {}, live: [], loaded: false, code: '', codeMsg: '', update: null, install: null, seen: {} };
function keep(k, v) { try { if (v === undefined) return localStorage.getItem(KEY + k); if (v === null) return localStorage.removeItem(KEY + k); localStorage.setItem(KEY + k, v); return true; } catch (e) { return null; } }
function h(tag, a) {
  var e = document.createElement(tag), i;
  for (i in a || {}) { if (a[i] == null || a[i] === false) continue; if (i.slice(0, 2) === 'on') e.addEventListener(i.slice(2), a[i]); else if (i === 'style') e.style.cssText = a[i]; else e.setAttribute(i, a[i] === true ? '' : a[i]); }
  add(e, Array.prototype.slice.call(arguments, 2)); return e;
}
function add(e, k) { if (k == null || k === false || k === '') return; if (Array.isArray(k)) k.forEach(function (x) { add(e, x); }); else e.appendChild(k.nodeType ? k : document.createTextNode(String(k))); }
function s(tag, a) { var e = document.createElementNS('http://www.w3.org/2000/svg', tag), i; for (i in a || {}) e.setAttribute(i, a[i]); for (i = 2; i < arguments.length; i++) if (arguments[i]) e.appendChild(arguments[i]); return e; }
function L(fn) { var w = h('span', { 'class': 'live' }, fn()); S.live.push(function () { w.replaceChildren(); add(w, fn()); }); return w; }
function arr(x) { if (x == null || x === '') return []; if (Array.isArray(x)) return x; if (typeof x === 'object' && Array.isArray(x.value) && 'Count' in x) return x.value; return [x]; }
function objs(x) { return arr(x).filter(function (o) { return o && typeof o === 'object'; }); }
function num(x) { if (x == null || x === '' || typeof x === 'boolean') return null; x = Number(x); return isFinite(x) ? x : null; }
function ts(x) { if (!x) return null; var m = /^\/Date\((-?\d+)/.exec(x), t = m ? +m[1] : Date.parse(x); return isFinite(t) ? t : null; }
function curve(c) { c = arr(c); if (c.length && !Array.isArray(c[0])) c = [c]; return c.map(function (p) { return [ts(p[0]), num(p[1])]; }).filter(function (p) { return p[0] != null && p[1] != null; }); }
function sign(x) { x = Math.round((x || 0) * 100) / 100; return x > 0 ? 1 : x < 0 ? -1 : 0; }
function group(x, d) { return Math.abs(x).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }); }
function N(t, c) { return h('span', { 'class': 'n' + (c ? ' ' + c : ''), dir: 'ltr' }, t); }
var DASH = '\u2013', MINUS = '\u2212';
function money(x) { x = num(x); return N(x == null ? DASH : (sign(x) < 0 ? MINUS : '') + '$' + group(x, 2)); }
function price(x) { x = num(x); if (x == null) return N(DASH); var a = Math.abs(x); return N('$' + (a >= 1 || a === 0 ? group(a, 2) : a.toLocaleString('en-US', { maximumSignificantDigits: 4 }))); }
function qty(x) { x = num(x); return N(x == null ? DASH : Math.abs(x).toLocaleString('en-US', { maximumSignificantDigits: 5 })); }
function pct(x, d) { x = num(x); return N(x == null ? DASH : (sign(x) < 0 ? MINUS : '') + group(x, d == null ? 2 : d) + '%'); }
function shard(g) { return s('svg', { viewBox: '0 0 11 12', 'aria-hidden': 'true' }, g > 0 ? s('path', { d: 'M5.5 0 11 12 5.5 8.8 0 12Z', fill: 'currentColor' }) : g < 0 ? s('path', { d: 'M5.5 12 11 0 5.5 3.2 0 0Z', fill: 'currentColor' }) : s('path', { d: 'M1 5h9v2H1Z', fill: 'currentColor' })); }
function chg(x, kind, second) {
  x = num(x); if (x == null) return N(DASH, 'soft');
  var g = sign(x), sg = g > 0 ? '+' : g < 0 ? MINUS : '';
  function f(v, k) { return k === '$' ? sg + '$' + group(v, 2) : sg + group(v, 2) + '%'; }
  second = num(second);
  return h('span', { 'class': 'chg ' + (g > 0 ? 'up' : g < 0 ? 'down' : 'flat'), dir: 'ltr' }, shard(g), h('span', { 'class': 'sr' }, g > 0 ? 'רווח ' : g < 0 ? 'הפסד ' : 'ללא שינוי '), f(x, kind || '%') + (second == null ? '' : ' (' + f(second, '%') + ')'));
}
function txt(t) {
  if (t == null) return []; t = String(typeof t === 'object' ? JSON.stringify(t) : t);
  var out = [], last = 0, m, re = /(^|[\s(])([+\-\u2212]?\$?\d[\d,.]*\d%?|[+\-\u2212]?\$?\d%?)/g;
  while ((m = re.exec(t))) { var at = m.index + m[1].length; out.push(t.slice(last, at), h('span', { 'class': 'x', dir: 'ltr' }, m[2].replace(/^-/, MINUS))); last = at + m[2].length; }
  out.push(t.slice(last)); return out;
}
var fmts = {};
function fmt(t, o, z) { var k = JSON.stringify(o) + (z || ''); fmts[k] = fmts[k] || new Intl.DateTimeFormat('he-IL', Object.assign({ timeZone: z || TZ, hourCycle: 'h23' }, o)); return fmts[k].format(t); }
function clock(t) { return fmt(t, { hour: '2-digit', minute: '2-digit' }); }
function dayKey(t, z) { return fmt(t, { year: 'numeric', month: '2-digit', day: '2-digit' }, z); }
function when(x) { var t = typeof x === 'number' ? x : ts(x); if (t == null) return 'לא ידוע'; return dayKey(t) === dayKey(Date.now()) ? 'היום ' + clock(t) : fmt(t, { weekday: 'short', day: 'numeric', month: 'numeric' }) + ' ' + clock(t); }
function ago(min) {
  if (min == null) return 'לא ידוע'; min = Math.max(0, Math.round(min));
  if (min < 1) return 'ממש עכשיו'; if (min === 1) return 'לפני דקה'; if (min < 60) return 'לפני ' + min + ' דקות';
  var u = Math.round(min / 60); if (u === 1) return 'לפני שעה'; if (u === 2) return 'לפני שעתיים'; if (u < 24) return 'לפני ' + u + ' שעות';
  u = Math.round(u / 24); return u === 1 ? 'לפני יום' : u === 2 ? 'לפני יומיים' : 'לפני ' + u + ' ימים';
}
function sym(x) { x = String(x == null ? '' : x); return CRYPTO ? x.replace(/(?!^)USDT$/, '') : x; }
var RISK = { low: ['סיכון נמוך', 1], medium: ['סיכון בינוני', 2], high: ['סיכון גבוה', 3], veryhigh: ['סיכון גבוה מאוד', 4] };
var SIDE = { 'long': 'קנייה', 'short': 'שורט', call: 'אופציית Call', put: 'אופציית Put', spread: 'ספרד' };
var EXPLAIN = {
  'long': 'מרוויח כשהמחיר עולה.',
  'short': 'שורט: מרוויח כשהמחיר יורד, ומפסיד כשהוא עולה.',
  call: 'Call: אופציה שמרוויחה אם המחיר עולה מספיק לפני תאריך הסיום. ההפסד הגדול ביותר הוא הסכום ששולם.',
  put: 'Put: אופציה שמרוויחה אם המחיר יורד מספיק לפני תאריך הסיום. ההפסד הגדול ביותר הוא הסכום ששולם.',
  spread: 'ספרד: קונים אופציה אחת ומוכרים אחרת. הרווח וההפסד מוגבלים מראש.',
  leverage: 'מינוף: מסחר בסכום גדול מהכסף שבחשבון. גם הרווח וגם ההפסד גדלים בהתאם.'
};
var ACTION = { buy: 'קנייה', sell: 'מכירה', 'short': 'פתיחת שורט', cover: 'סגירת שורט', liquidation: 'סגירה כפויה' };
var TRACK = 'חשבון מעקב, לא נכלל בסכום';
var FRACTION = 'חלק מחוזה, לא אפשרי במסחר אמיתי';
function isOpt(o) { return o.estimated === true || /^(call|put|spread)$/.test(o.side) || o.account === 'options'; }
function flags(o) { return [isOpt(o) && h('span', { 'class': 'est' }, 'מחיר משוער'), o.fractional === true && h('span', { 'class': 'est' }, FRACTION)]; }
function read(raw) {
  if (raw.app && raw.app !== APP) throw new Error('data of another app: ' + raw.app);
  var d = Object.assign({}, raw);
  d.accounts = objs(raw.accounts).map(function (a) { return Object.assign({}, a, { curve: curve(a.curve), equity: num(a.equity) }); });
  d.positions = objs(raw.positions); d.trades = objs(raw.trades); d.feed = objs(raw.feed); d.leaders = objs(raw.leaders);
  d.curve = curve(raw.curve); d.total = raw.total || {}; d.stats = raw.stats || {}; d.health = raw.health || {}; d.target = raw.target || null;
  var boss = d.accounts.filter(function (a) { return a.id === 'portfolio'; })[0] || {}, ids = {};
  d.accounts = d.accounts.filter(function (a) { return a.id !== 'portfolio'; }); d.past = raw.past || boss.past || null; d.lessons = raw.lessons || boss.lessons || [];
  d.accounts.forEach(function (a) { ids[a.id] = 1; a.pos = objs(a.positions).concat(d.positions.filter(function (p) { return p.account === a.id; })); a.closed = objs(a.recentTrades).concat(d.trades.filter(function (p) { return p.account === a.id; })); });
  function own(p) { return !ids[p.account]; } d.positions = d.positions.filter(own); d.trades = d.trades.filter(own); d.feed = d.feed.filter(own);
  d.start = num(d.total.start) || num(d.stats.deposited) || num(d.total.deposited) || 1000;
  if (num(d.total.equity) == null) throw new Error('total.equity is missing');
  d.startEach = num(raw.startEach) || 1000; d.at = ts(raw.updated);
  return d;
}
function shift(eq, pc, dlt) { var base = pc == null ? null : eq / (1 + pc / 100); return base ? ((eq + dlt) / base - 1) * 100 : pc; }
function over() { return !!S.d && S.d.weekOver === true; }
function reprice(list) {
  if (over()) return { pos: list, sum: 0, any: false };
  var sum = 0, any = false, pos = list.map(function (p) {
    var lp = num(S.prices[p.livePriceSymbol]), old = num(p.price), q = num(p.qty), val = num(p.value);
    if (!S.pricesAt || !(lp > 0) || !(old > 0) || q == null || val == null || Math.abs(lp / old - 1) > .25 || S.d.at > S.pricesAt) return p;
    var sg = num(p.sideSign) || (p.side === 'short' ? -1 : 1), mult = num(p.multiplier) || 1;
    var nv = Math.max(0, val + sg * Math.abs(q) * mult * (lp - old)), dl = nv - val, pnl = num(p.pnl) || 0, pp = num(p.pnlPct);
    var cost = pp && pnl ? pnl / pp * 100 : Math.abs(q * mult * (num(p.entry) || old));
    sum += dl; any = true;
    return Object.assign({}, p, { price: lp, value: nv, pnl: pnl + dl, pnlPct: cost ? (pnl + dl) / cost * 100 : pp });
  });
  return { pos: pos, sum: sum, any: any };
}
function revalue(d) {
  var m = reprice(d.positions), sum = m.sum, v = Object.assign({}, d, { positions: m.pos }), t = d.total, st = d.stats, E = num(t.equity), stamp = S.pricesAt;
  function tail(c, e) { return c.length ? c.concat([[Math.max(stamp, c[c.length - 1][0]), e]]) : c; }
  v.accounts = d.accounts.map(function (a) {
    var r = reprice(a.pos), x = r.sum; if (!r.any || a.equity == null) return a;
    return Object.assign({}, a, { pos: r.pos, equity: a.equity + x, dayPct: shift(a.equity, num(a.dayPct), x), weekPct: shift(a.equity, num(a.weekPct), x), curve: tail(a.curve, a.equity + x) });
  });
  if (!m.any) return v;
  v.total = Object.assign({}, t, { equity: E + sum, dayPct: shift(E, num(t.dayPct), sum), weekPct: shift(E, num(t.weekPct), sum) });
  v.curve = tail(d.curve, E + sum);
  function plus(k) { return num(st[k]) == null ? st[k] : num(st[k]) + sum; }
  v.stats = Object.assign({}, st, { equity: plus('equity'), pnl: plus('pnl'), unrealized: plus('unrealized'), invested: plus('invested') });
  if (num(st.pnlPct) != null) v.stats.pnlPct = v.stats.pnl / (num(st.deposited) || d.start) * 100;
  if (num(st.investedPct) != null && v.stats.equity) v.stats.investedPct = v.stats.invested / v.stats.equity * 100;
  return v;
}
function nySession(now) { var p = fmt(now, { hour: '2-digit', minute: '2-digit' }, NY).split(':'), m = +p[0] * 60 + +p[1], wd = new Intl.DateTimeFormat('en-US', { timeZone: NY, weekday: 'short' }).format(now); return wd !== 'Sat' && wd !== 'Sun' && m >= 570 && m < 960; }
function market(d) { if (CRYPTO) return { open: true }; var now = Date.now(), nx = ts(d.nextOpen), inS = SAMPLE || nySession(now), next = nx > now ? nx : null; if (d.marketOpen) return { open: inS, next: next }; return nx && nx <= now && inS ? { open: true, since: nx } : { open: false, next: next }; }
function ageMin(d) { var up = d.at != null ? (Date.now() - d.at) / 6e4 : null, a = num(d.health.dataAgeMin); return up == null ? a : Math.max(0, up) + (a || 0); }
function stale(d) { if (d.weekOver === true) return false; var a = ageMin(d), m = market(d); if (a == null || a <= STALE_MIN || !m.open) return false; return m.since ? Date.now() - m.since > STALE_MIN * 6e4 : true; }
function isLive() { return !over() && S.pricesAt && Date.now() - S.pricesAt < 35000; }
function spark(c, g) {
  var W = 64, H = 30, v = c.map(function (p) { return p[1]; }), e = s('svg', { 'class': 'spark ' + (g > 0 ? 'up' : g < 0 ? 'down' : 'flat'), viewBox: '0 0 64 30', 'aria-hidden': 'true', preserveAspectRatio: 'none' });
  if (v.length < 2) { e.appendChild(s('path', { d: 'M0 15H64' })); return e; }
  var st = Math.max(1, Math.floor(v.length / 40)); v = v.filter(function (_, i) { return i % st === 0 || i === v.length - 1; });
  var a = Math.min.apply(0, v), b = Math.max.apply(0, v), r = b - a || 1;
  e.appendChild(s('path', { d: 'M' + v.map(function (y, i) { return (i / (v.length - 1) * W).toFixed(1) + ' ' + (b === a ? 15 : 2 + (b - y) / r * (H - 4)).toFixed(1); }).join('L') })); return e;
}
function slice(c, range, dayPct, start) {
  if (!c.length) return { pts: c, base: start }; var last = c[c.length - 1], i = 0;
  if (range === 'day') { var z = CRYPTO ? 'UTC' : NY, k = dayKey(last[0], z); i = c.length - 1; while (i > 0 && dayKey(c[i - 1][0], z) === k) i--; i = Math.max(0, i - 1); return { pts: c.slice(i), base: num(dayPct) != null ? last[1] / (1 + dayPct / 100) : c[i][1] }; }
  if (range === 'three') { var from = last[0] - 3 * 864e5; while (i < c.length - 2 && c[i][0] < from) i++; return { pts: c.slice(i), base: i ? c[i][1] : start }; }
  return { pts: c, base: start };
}
function chart(get, height, onRead) {
  var box = h('div', { 'class': 'chart', tabindex: '0', role: 'slider', 'aria-label': 'קו השווי לאורך הזמן. חיצים ימינה ושמאלה לקריאת נקודות', 'data-key': 'chart', style: 'height:' + height + 'px' }), at = null, geo = null;
  function draw() {
    var w = box.clientWidth, g = get(), p = g.pts; if (!w || p.length < 2) return;
    var st = Math.max(1, Math.floor(p.length / Math.min(400, w))); p = p.filter(function (_, i) { return i % st === 0 || i === p.length - 1; });
    var v = p.map(function (x) { return x[1]; }).concat(g.base), lo = Math.min.apply(0, v), hi = Math.max.apply(0, v), pad = 20, right = w - 22, r = hi - lo;
    function X(i) { return i / (p.length - 1) * right; } function Y(y) { return r ? pad + (hi - y) / r * (height - 2 * pad) : height / 2; }
    geo = { p: p, right: right, base: g.base };
    if (at != null) at = Math.min(at, p.length - 1);
    var i = at == null ? p.length - 1 : at, dir = sign(p[i][1] / g.base * 100 - 100), x = X(i), y = Y(p[i][1]);
    box.className = 'chart ' + (dir > 0 ? 'up' : dir < 0 ? 'down' : 'flat');
    box.setAttribute('aria-valuemin', 0); box.setAttribute('aria-valuemax', p.length - 1); box.setAttribute('aria-valuenow', i); box.setAttribute('aria-valuetext', when(p[i][0]) + ', $' + group(p[i][1], 2));
    var d = dir < 0 ? 'M0 7 6.5 -7 0 -3.2 -6.5 -7Z' : dir > 0 ? 'M0 -7 6.5 7 0 3.2 -6.5 7Z' : 'M-5 -5H5V5H-5Z';
    box.replaceChildren(s('svg', { viewBox: '0 0 ' + w + ' ' + height, 'aria-hidden': 'true' },
      s('line', { 'class': 'base', x1: 0, x2: w, y1: Y(g.base), y2: Y(g.base) }),
      at != null && s('line', { 'class': 'cur', x1: x, x2: x, y1: 0, y2: height }),
      s('path', { 'class': 'ln', d: 'M' + p.map(function (q, j) { return X(j).toFixed(1) + ' ' + Y(q[1]).toFixed(1); }).join('L') }),
      s('path', { 'class': 'pt', d: d, transform: 'translate(' + x + ' ' + y + ')' })));
  }
  function go(i) { at = i; S.reading = i != null; draw(); onRead(i == null ? null : { t: geo.p[at][0], v: geo.p[at][1], base: geo.base }); }
  function move(e) { if (!geo || (e.pointerType !== 'mouse' && !box.hasPointerCapture(e.pointerId))) return; var x = e.clientX - box.getBoundingClientRect().left; go(Math.max(0, Math.min(geo.p.length - 1, Math.round(x / geo.right * (geo.p.length - 1))))); }
  function end() { if (at != null) go(null); }
  box.addEventListener('pointerdown', function (e) { try { box.setPointerCapture(e.pointerId); } catch (x) {} move(e); });
  box.addEventListener('pointermove', move); box.addEventListener('pointerup', function (e) { if (e.pointerType !== 'mouse') end(); }); box.addEventListener('pointercancel', end); box.addEventListener('pointerleave', end); box.addEventListener('blur', end);
  box.addEventListener('keydown', function (e) { if (!geo) return; var n = geo.p.length, k = e.key, i = at == null ? n - 1 : at; if (k === 'ArrowLeft') i -= 1; else if (k === 'ArrowRight') i += 1; else if (k === 'Home') i = 0; else if (k === 'End') i = n - 1; else if (k === 'Escape') return end(); else return; e.preventDefault(); go(Math.max(0, Math.min(n - 1, i))); });
  new ResizeObserver(draw).observe(box); S.live.push(function () { if (at == null) draw(); });
  return box;
}
function valueBlock(pick, label, height) {
  var rdv = null, big = h('p', { 'class': 'big' }), rd = h('p', { 'class': 'hide' });
  function show() { var x = rdv ? rdv.v : pick().equity, p = group(x || 0, 2).split('.'); big.replaceChildren(N([(x < 0 ? MINUS : '') + '$' + p[0], h('small', null, '.' + p[1])])); }
  show(); S.live.push(show);
  var chBox = h('div', null, L(function () { var p = pick(); function usd(pc) { pc = num(pc); return pc == null ? null : p.equity - p.equity / (1 + pc / 100); }
    return h('dl', { 'class': 'changes' }, h('dt', null, 'היום'), h('dd', null, chg(usd(p.dayPct), '$', p.dayPct)), h('dt', null, 'השבוע'), h('dd', null, chg(usd(p.weekPct), '$', p.weekPct))); }));
  function get() { var p = pick(); return slice(p.curve, S.range, p.dayPct, p.start); }
  var c = pick().curve.length < 2 ? h('div', { 'class': 'nochart' }, 'הקו יופיע אחרי העדכונים הראשונים.') : chart(get, height, function (r) {
    rdv = r; show(); rd.className = r ? '' : 'hide'; chBox.className = r ? 'hide' : '';
    if (r) rd.replaceChildren(h('span', { 'class': 'soft' }, when(r.t)), h('br'), chg(r.v - r.base, '$', (r.v / r.base - 1) * 100));
  });
  var rg = h('div', { 'class': 'ranges', role: 'group', 'aria-label': 'טווח זמן' }, [['day', 'יום'], ['three', '3 ימים'], ['week', 'שבוע']].map(function (x) {
    return h('button', { type: 'button', 'data-key': 'r-' + x[0], 'aria-pressed': String(S.range === x[0]), onclick: function () { S.range = x[0]; rg.childNodes.forEach(function (b) { b.setAttribute('aria-pressed', String(b === this)); }, this); tick(); } }, x[1]); }));
  return [label, big, h('div', { 'class': 'under' }, chBox, rd), c, rg];
}
function facts(list, cls) { return h('dl', { 'class': 'facts' + (cls ? ' ' + cls : '') }, list.filter(Boolean).map(function (f) { return h('div', { 'class': f[2] || null }, h('dt', null, f[0]), h('dd', null, f[1])); })); }
function risk(r) { var x = RISK[r]; if (!x) return null; return h('span', { 'class': 'risk' }, s.apply(0, ['svg', { viewBox: '0 0 19 12', 'aria-hidden': 'true' }].concat([1, 2, 3, 4].map(function (i) { return s('rect', { x: (i - 1) * 5, y: 12 - i * 3, width: 4, height: i * 3, 'class': i <= x[1] ? 'on' : '' }); }))), x[0]); }
function fold(key, head, body) { var d = h('details', { open: !!S.open[key], ontoggle: function () { S.open[key] = d.open; } }, h('summary', { 'data-key': key }, head), h('div', { 'class': 'more' }, body)); return h('li', null, d); }
function limited(key, list, n, make, empty) {
  if (!list.length) return h('p', { 'class': 'empty' }, empty);
  var show = S.shown[key] || n, left = list.length - show;
  return [h('ul', { 'class': 'rows' }, list.slice(0, show).map(make)), left > 0 && h('button', { type: 'button', 'class': 'btn', 'data-key': 'more-' + key, onclick: function () { S.shown[key] = show + 20; render(); } }, left === 1 ? 'להציג עוד אחת' : 'להציג עוד ' + Math.min(20, left))];
}
function accName(id) { var a = S.d.accounts.find(function (x) { return x.id === id; }); return a && a.name_he || (id === 'portfolio' ? 'התיק הראשי' : id) || ''; }
function outlook(p) {
  var x = num(p.outlookPct), k = num(p.outlookProb); if (k != null && k > 1) k /= 100; if (x == null && k == null) return null;
  return [h('span', null, 'תחזית לשבוע ', x == null ? DASH : N((sign(x) > 0 ? '+' : sign(x) < 0 ? MINUS : '') + group(x, 1) + '%')), k != null && h('span', null, 'סיכוי ', pct(k * 100, 0))];
}
function sub(a, b) { var e = h('p', { 'class': 'meta sub' }, a, b); return e.childNodes.length ? e : null; }
function position(p, acc) {
  var inAccount = acc != null, i = (inAccount ? S.d.accounts[acc].pos : S.d.positions).indexOf(p), now = function () { return (inAccount ? S.v.accounts[acc].pos : S.v.positions)[i] || p; };
  return fold('p|' + [p.account, p.symbol, p.side, p.openedAt].join('|') + (inAccount ? '|a' : ''), h('div', { 'class': 'row' },
    h('div', { 'class': 'a' }, h('div', null, h('span', { 'class': 't' }, sym(p.symbol)), ' ', h('span', { 'class': 'soft' }, SIDE[p.side] || p.side)), p.horizon_he && h('p', { 'class': 'meta' }, h('span', null, 'להחזיק ', txt(p.horizon_he)))),
    h('div', { 'class': 'b' }, L(function () { return money(now().value); }), L(function () { return chg(now().pnl, '$', now().pnlPct); })), sub(outlook(p), flags(p))),
    [p.why_he && h('p', null, txt(p.why_he)), h('p', { 'class': 'soft' }, EXPLAIN[p.side], p.account === 'leverage' || num(p.leverage) > 1 ? ' ' + EXPLAIN.leverage : ''),
      facts([!inAccount && ['חלק מהתיק', L(function () { return pct(now().value / S.v.total.equity * 100, 0); })], p.scout && ['מי הציע', accName(p.scout)], p.name && p.name !== p.symbol && ['שם', String(p.name)], ['מחיר כניסה', price(p.entry)], [isOpt(p) ? 'מחיר עכשיו (מחיר משוער)' : 'מחיר עכשיו', L(function () { return price(now().price); })], ['כמות', qty(p.qty)], num(p.stop) != null && ['יוצאים אם מגיע ל', price(p.stop)], ['נפתחה', when(p.openedAt)]])]);
}
function trade(t) {
  return fold('t|' + [t.account, t.symbol, t.openedAt, t.closedAt].join('|'), h('div', { 'class': 'row' },
    h('div', { 'class': 'a' }, h('div', null, h('span', { 'class': 't' }, sym(t.symbol)), ' ', h('span', { 'class': 'soft' }, SIDE[t.side] || t.side)), h('div', { 'class': 'meta' }, h('span', null, 'נסגרה ' + when(t.closedAt)), flags(t))),
    h('div', { 'class': 'b' }, chg(t.pnl, '$', t.pnlPct))),
    [t.why_he && h('p', null, txt(t.why_he)), facts([['כניסה', price(t.entry)], ['יציאה', price(t.exit)], ['נפתחה', when(t.openedAt)]])]);
}
function order(o) {
  return fold('f|' + [o.time, o.account, o.symbol, o.action].join('|'), h('div', { 'class': 'row' },
    h('div', { 'class': 'a' }, h('div', null, h('span', { 'class': 't' }, ACTION[o.action] || o.action), ' ', h('span', null, sym(o.symbol))), h('div', { 'class': 'meta' }, h('span', null, when(o.time)), flags(o))),
    h('div', { 'class': 'b' }, money(o.amount), num(o.pnl) != null && chg(o.pnl, '$'))),
    [o.why_he && h('p', null, txt(o.why_he)), facts([[isOpt(o) ? 'מחיר (מחיר משוער)' : 'מחיר', price(o.price)], ['כמות', qty(o.qty)], ['עמלה', money(o.fee)]])]);
}
function freshness() {
  return L(function () {
    var d = S.d;
    if (over()) return h('p', { 'class': 'now' }, h('i'), 'השבוע הסתיים. תוצאה סופית');
    if (isLive()) return h('p', { 'class': 'now on' }, h('i'), h('b', null, stale(d) ? 'מחירים חיים' : 'חי'));
    return h('p', { 'class': 'now' }, h('i'), S.pricesAt && S.pricesAt > (d.at || 0) ? 'מחירים מ־' + clock(S.pricesAt) : d.at ? 'עודכן ' + when(d.at) : 'זמן עדכון לא ידוע');
  });
}
function warnings() {
  return L(function () {
    var d = S.d, out = [];
    if (S.problem) out.push(h('div', { 'class': 'note', role: 'status' }, h('strong', null, 'העדכון האחרון לא התקבל'), (S.problem === 'refused' ? 'הקובץ החדש לא עבר את בדיקת האבטחה ולא מוצג. ' : '') + 'מוצגים הנתונים מ־' + when(d.at) + '. ננסה שוב בעוד דקה.'));
    if (stale(d)) out.push(h('div', { 'class': 'note', role: 'status' }, h('strong', null, 'הנתונים לא מעודכנים'), 'העדכון האחרון היה ' + ago(ageMin(d)) + '. כדאי לבדוק שהמחשב דולק ומחובר לאינטרנט.'));
    return out;
  });
}
function setCode(text) { var m = /(?:^|#c=)([A-Za-z0-9-]{20,64}\.[A-Za-z0-9_-]{43})\s*$/.exec(String(text || '').trim()); if (!m) return false; if (m[1] !== keep('code')) forget(); keep('code', m[1]); return true; }
function forget() { ['code', 'last', 'seen'].forEach(function (k) { keep(k, null); }); S.d = S.v = null; S.sig = ''; S.seen = {}; S.problem = ''; S.prices = {}; S.pricesAt = 0; }
function connectForm() {
  var has = keep('code');
  function save(e) { e.preventDefault(); if (setCode(S.code)) { S.code = ''; S.codeMsg = 'הקוד נשמר. מחפשים נתונים.'; load(); } else S.codeMsg = 'הקוד לא שלם. צריך להדביק את כל הקוד או את כל הקישור.'; render(); }
  return h('form', { 'class': 'code', onsubmit: save }, h('label', { 'for': 'code' }, has ? 'להחליף קוד חיבור' : 'להדביק כאן את קוד החיבור או את הקישור'),
    h('div', null, h('input', { id: 'code', 'data-key': 'code', type: 'text', dir: 'ltr', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', value: S.code, oninput: function () { S.code = this.value; } }), h('button', { type: 'submit', 'data-key': 'save' }, 'לשמור')),
    h('p', { role: 'status', 'class': 'soft' }, S.codeMsg));
}
function installed() { return matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; }
function installHelp() {
  if (DISK || installed()) return null; var ios = /iPhone|iPad/.test(navigator.userAgent) || (/Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1);
  return [h('h2', null, 'להתקין בטלפון'), S.install ? h('button', { type: 'button', 'class': 'main', 'data-key': 'install', onclick: function () { var p = S.install; S.install = null; p.prompt(); render(); } }, 'להתקין את האפליקציה') : h('p', { 'class': 'soft' }, ios ? 'בספארי: לחיצה על שיתוף, ואז "הוספה למסך הבית". באפליקציה שהותקנה צריך להדביק את קוד החיבור פעם אחת.' : 'בתפריט של הדפדפן לבחור "התקנת האפליקציה" או "הוספה למסך הבית".')];
}
function connection() {
  if (DISK) return null; var c = keep('code');
  return [h('h2', null, 'חיבור'), h('p', { 'class': 'soft' }, c ? 'מחובר. הקוד שמור רק במכשיר הזה.' : 'לא מחובר.'), connectForm(),
    c && h('button', { type: 'button', 'class': 'btn', 'data-key': 'forget', onclick: function () { if (S.sure) { S.sure = false; forget(); S.codeMsg = 'הקוד נמחק מהמכשיר.'; failed('nochannel'); render(); } else { S.sure = true; this.textContent = 'למחוק? לחיצה נוספת תמחק'; } } }, 'מחיקת הקוד מהמכשיר')];
}
function goal(d) {
  var w = d.target && num(d.target.weekPct); if (!w) return null;
  return L(function () { var x = num(S.v.total.weekPct) || 0, k = Math.max(0, Math.min(1, x / w));
    return h('div', { 'class': 'goal' }, h('p', null, h('span', null, 'יעד לשבוע ', pct(w)), h('span', { 'class': 'soft' }, x >= w ? 'הושג' : x <= 0 ? 'עוד לא התקדם' : ['עברנו ', pct(k * 100, 0), ' מהדרך'])), h('div', { 'class': 'track', 'aria-hidden': 'true' }, h('i', { style: 'width:' + k * 100 + '%' }))); });
}
function home(d) {
  var pos = d.positions.slice().sort(function (a, b) { return (num(b.value) || 0) - (num(a.value) || 0); });
  return h('main', { 'class': 'home' }, h('h1', { 'class': 'sr', tabindex: '-1' }, 'בית'), h('div', { 'class': 'full' }, warnings(), d.total.halted === true && h('div', { 'class': 'note bad' }, h('strong', null, 'התיק נעצר'), h('p', null, 'הוא ירד מתחת לגבול שנקבע, ולכן הכול נמכר. לא ייפתחו עסקאות חדשות עד שתחליטו להמשיך.'), d.total.why_he && h('p', { 'class': 'soft', style: 'margin-top:6px' }, txt(d.total.why_he)))),
    h('section', null, valueBlock(function () { return { equity: num(S.v.total.equity), dayPct: S.v.total.dayPct, weekPct: S.v.total.weekPct, curve: S.v.curve, start: d.start }; }, h('div', { 'class': 'label' }, h('span', { 'class': 'soft' }, 'שווי התיק'), freshness()), 210), goal(d),
      !CRYPTO && L(function () { var m = market(d); return h('p', { 'class': 'now' + (m.open ? ' on' : ''), style: 'margin-top:22px' }, h('i'), m.open ? 'הבורסה בניו יורק פתוחה' : 'הבורסה בניו יורק סגורה' + (m.next ? '. תיפתח ' + fmt(m.next, { weekday: 'long', day: 'numeric', month: 'numeric' }) + ' ב־' + clock(m.next) : '')); })),
    h('aside', null, h('h2', { 'class': 'prob' }, 'מה מחזיקים עכשיו', h('span', { 'class': 'cap' }, num(d.maxPositions) ? pos.length + ' מתוך ' + num(d.maxPositions) : String(pos.length))), limited('pos', pos, 4, function (p) { return position(p); }, 'אין כרגע פוזיציות פתוחות. כל הכסף במזומן.')));
}
function manager(d) {
  var m = d.manager && typeof d.manager === 'object' ? d.manager : null, lv = m && RISK[m.riskLevel], ex = m && num(m.exposurePct), acts = m ? objs(m.actions).sort(function (a, b) { return (ts(b.time) || 0) - (ts(a.time) || 0); }) : [];
  return h('section', { 'class': 'boss' }, h('h2', null, 'המנהל'), m ? [h('p', { 'class': 'say' }, txt(m.status_he || 'עוד לא נכתב סיכום.')),
    h('p', { 'class': 'meta', style: 'margin-top:6px' }, lv ? risk(m.riskLevel) : m.riskLevel != null && m.riskLevel !== '' && h('span', null, 'רמת סיכון: ', txt(m.riskLevel)), ex != null && h('span', null, 'חשיפה לשוק ', pct(ex, 0))),
    limited('acts', acts, 3, function (a) { return h('li', { 'class': 'item' }, h('p', { 'class': 't' }, txt(a.action_he)), h('p', { 'class': 'meta' }, h('span', null, when(a.time)), a.account && h('span', null, accName(a.account))), a.why_he && h('p', { 'class': 'soft', style: 'margin-top:4px' }, txt(a.why_he))); }, 'עוד לא היה צורך להתערב.')] : h('p', { 'class': 'empty' }, 'המנהל עוד לא דיווח. הסיכום יופיע אחרי הריצה הראשונה.'));
}
function lessons(a, title) {
  var l = objs(a.lessons).sort(function (x, y) { return (ts(y.time) || 0) - (ts(x.time) || 0); });
  return [h('h2', null, title), limited('les-' + a.id, l, 3, function (x) {
    return h('li', { 'class': 'item' }, h('div', { 'class': 'prob' }, h('span', null, h('span', { 'class': 't' }, sym(x.symbol)), ' ', h('span', { 'class': 'soft' }, x.worked === true ? 'עבד' : x.worked === false ? 'לא עבד' : '')), chg(x.pnl, '$')), h('p', null, txt(x.why_he)), x.next_he && h('p', { 'class': 'soft', style: 'margin-top:4px' }, 'לפעם הבאה: ', txt(x.next_he)), h('p', { 'class': 'meta', style: 'margin-top:4px' }, when(x.time)));
  }, 'אחרי העסקה הראשונה שתיסגר יופיע כאן מה עבד ומה לא.')];
}
function lab(d, id) {
  var l = objs(d.lab).filter(function (x) { return x.account === id; });
  return [h('h2', null, 'גרסאות בניסוי'), l.length > 0 && h('p', { 'class': 'soft' }, 'רצות לצד הסוכן על סכום דמיוני נפרד. הן לא נספרות בשווי הכולל.'), limited('lab-' + id, l, 4, function (x) { var n = num(x.trades) || 0;
    return h('li', { 'class': 'item' }, h('div', { 'class': 'prob' }, h('span', { 'class': 't' }, String(x.id)), chg(x.weekPct)), h('p', null, txt(x.why_he)), facts([num(x.versus) != null && ['לעומת הגרסה הנוכחית', chg(x.versus)], ['שווי', money(x.equity)], ['הירידה הגדולה ביותר', pct(num(x.maxFallPct) == null ? null : Math.abs(x.maxFallPct))], ['עסקאות שנסגרו', [N(String(n)), x.ready !== true && h('span', { 'class': 'soft' }, ', מעט מדי כדי להחליט')]], ['התחילה', when(x.since)]]));
  }, 'אין כרגע גרסאות אחרות בניסוי.')];
}
function agents(d) {
  return h('main', null, h('h1', { tabindex: '-1', style: 'margin-bottom:14px' }, 'סוכנים'), warnings(), manager(d), h('h2', null, 'הצוות'), h('p', { 'class': 'soft' }, 'שישה סוכנים בודקים כל אחד דרך אחרת ומציעים עסקאות למנהל. האחוזים הם מתחילת השבוע.'), h('p', { 'class': 'est', style: 'margin-top:4px' }, TRACK),
    d.accounts.length ? h('ul', { 'class': 'rows' }, d.accounts.map(function (a, i) {
      return h('li', null, h('a', { 'class': 'row', href: '#agents/' + encodeURIComponent(a.id), 'data-key': 'a-' + a.id }, h('div', { 'class': 'a' }, h('div', { 'class': 't' }, a.name_he || a.id), h('div', { 'class': 'meta' }, risk(a.risk), a.halted === true && h('span', { 'class': 'tag' }, 'נעצר'))), L(function () { var x = S.v.accounts[i]; return spark(x.curve, sign(x.weekPct)); }), h('div', { 'class': 'b', style: 'min-width:82px' }, L(function () { return chg(S.v.accounts[i].weekPct); }))));
    })) : h('p', { 'class': 'empty' }, 'עדיין אין נתונים על הסוכנים.'));
}
function pastTest(p) {
  return [h('h2', null, 'מבחן על מחירי העבר'), p ? [h('p', { 'class': 't' }, p.passed === false ? 'לא עבר' : p.passed === true ? 'עבר' : 'אין תוצאה'), p.note_he && h('p', { 'class': 'lead' }, txt(p.note_he)),
      facts([p.period && ['תקופה', h('span', { dir: 'auto' }, String(p.period))], ['תשואה ממוצעת לשנה', chg(p.yearPct)], ['הירידה הגדולה ביותר', pct(num(p.maxFallPct) == null ? null : Math.abs(p.maxFallPct))], ['עסקאות ברווח', pct(p.winPct, 0)], ['מספר עסקאות', num(p.trades) == null ? DASH : N(group(p.trades, 0))]]), h('p', { 'class': 'soft' }, 'תוצאות העבר לא מבטיחות את העתיד.')] : h('p', { 'class': 'empty' }, 'עוד אין תוצאות מבחן.')];
}
function agent(d, id) {
  var i = d.accounts.findIndex(function (x) { return x.id === id; }), a = d.accounts[i]; if (!a) return agents(d);
  var p = a.past, pos = a.pos, tr = a.closed, pf = num(a.profitFactor), n = num(a.trades) || 0;
  return h('main', null, h('a', { 'class': 'back', href: '#agents', 'data-key': 'back' }, s('svg', { viewBox: '0 0 9 14', 'aria-hidden': 'true' }, s('path', { d: 'M1.5 1 7.5 7l-6 6' })), 'כל הסוכנים'), warnings(),
    h('h1', { tabindex: '-1' }, a.name_he || a.id), h('p', { 'class': 'meta', style: 'margin:4px 0 14px' }, risk(a.risk), h('span', { 'class': 'est' }, TRACK)),
    a.halted === true && h('div', { 'class': 'note bad' }, h('strong', null, 'הסוכן נעצר'), 'הוא הפסיד יותר מהגבול שנקבע לו, ולכן לא יפתח עסקאות חדשות.'),
    p && p.passed === false && h('div', { 'class': 'note' }, h('strong', null, 'לא עבר את מבחן העבר'), 'על מחירי העבר הכלל הזה לא הוכיח את עצמו. הוא נשאר בניסוי כדי לראות מה קורה בזמן אמת.'),
    valueBlock(function () { var x = S.v.accounts[i]; return { equity: x.equity || 0, dayPct: x.dayPct, weekPct: x.weekPct, curve: x.curve, start: d.startEach }; }, h('div', { 'class': 'label' }, h('span', { 'class': 'soft' }, 'שווי החשבון'), freshness()), 150),
    h('h2', null, 'מה הוא עושה'), a.does_he && h('p', null, txt(a.does_he)), !a.does_he && !a.why_he && h('p', { 'class': 'empty' }, 'עוד לא נכתב תיאור.'), a.why_he && h('p', { 'class': 'lead' }, txt(a.why_he)),
    h('h2', null, 'מה הוא מחזיק'), limited('pos-' + id, pos, 10, function (x) { return position(x, i); }, 'אין לו כרגע פוזיציות פתוחות.'),
    h('h2', null, 'עסקאות שנסגרו'), limited('tr-' + id, tr, 5, trade, 'עוד לא נסגרו עסקאות השבוע.'),
    n > 0 && facts([['נסגרו ברווח', [N(String(num(a.wins) || 0)), ' מתוך ', N(String(n))]], pf != null && ['רווח על כל דולר הפסד', money(pf)], ['הירידה הגדולה ביותר', pct(Math.abs(num(a.maxFallPct) || 0))], num(a.cash) != null && ['מזומן פנוי', money(a.cash)]]),
    lessons(a, 'מה למדתי'), lab(d, id),
    pastTest(p));
}
var DIR = { up: ['עלייה', 1], down: ['ירידה', -1], flat: ['יציב', 0] };
function dirTag(x) { var d = DIR[x]; return d && h('span', { 'class': 'chg ' + (d[1] > 0 ? 'up' : d[1] < 0 ? 'down' : 'flat'), dir: 'rtl' }, shard(d[1]), d[0]); }
function link(u) { try { u = new URL(String(u)); if (u.protocol === 'https:' || u.protocol === 'http:') return u.href; } catch (e) {} return null; }
function source(url, name) { var u = link(url), host = u && new URL(u).hostname.replace(/^www\./, ''), label = name && !link(name) ? String(name) : host; if (!label) return null; return u ? h('a', { 'class': 'src', href: u, target: '_blank', rel: 'noopener noreferrer' }, 'מקור: ' + label) : h('p', { 'class': 'meta' }, 'מקור: ' + label); }
function marketView(d) {
  var x = d.insight && typeof d.insight === 'object' ? d.insight : null, out = [], a = ts(d.weekStart), z = ts(d.weekEnd), today = dayKey(Date.now()).split('.').reverse().join('-');
  if (x) {
    out.push(h('p', { 'class': 'prob', style: 'margin-top:14px' }, h('span', { 'class': 't', style: 'font-size:20px' }, txt(x.mood_he || (DIR[x.mood] || [''])[0])), dirTag(x.mood)), x.summary_he && h('p', { style: 'margin-top:8px' }, txt(x.summary_he)), ts(x.made) && h('p', { 'class': 'meta', style: 'margin-top:8px' }, 'הסקירה נכתבה ' + when(x.made)));
  } else out.push(h('p', { 'class': 'empty' }, 'הסקירה הבאה עוד לא מוכנה. בינתיים אפשר לראות מי מוביל.'));
  out.push(h('h2', null, CRYPTO ? 'המטבעות החזקים' : 'הסקטורים החזקים'), limited('lead', d.leaders, 6, function (l) {
    return h('li', { 'class': 'row' }, h('div', { 'class': 'a' }, h('div', { 'class': 't' }, l.name_he || sym(l.symbol)), h('div', { 'class': 'meta' }, l.name_he && h('span', null, sym(l.symbol)), h('span', null, 'חודש ', chg(l.monthPct)))), h('div', { 'class': 'b' }, chg(l.weekPct), h('span', { 'class': 'meta' }, 'שבוע')));
  }, 'עוד אין דירוג.'));
  if (x) {
    if (objs(x.sectors).length) out.push(h('h2', null, 'מה מניע את השוק'), h('ul', { 'class': 'rows' }, objs(x.sectors).map(function (q) { return h('li', { 'class': 'item' }, h('div', { 'class': 'prob' }, h('span', { 'class': 't' }, txt(q.name_he)), dirTag(q.direction)), h('p', { 'class': 'soft' }, txt(q.why_he))); })));
    if (objs(x.forecast).length) out.push(h('h2', null, 'הערכה קדימה'), h('p', { 'class': 'soft' }, 'סיכוי משוער, לא הבטחה.'), h('ul', { 'class': 'rows' }, objs(x.forecast).map(function (q) { var p = num(q.probability); if (p != null && p > 1) p /= 100;
      return h('li', { 'class': 'item' }, h('div', { 'class': 'prob' }, h('span', { 'class': 't' }, txt(q.horizon_he)), p != null && h('span', { style: 'flex:none' }, h('span', { 'class': 'soft' }, 'סיכוי '), pct(p * 100, 0))), q.direction === 'flat' ? h('span', { 'class': 'soft' }, 'בלי כיוון ברור') : dirTag(q.direction), p != null && h('div', { 'class': 'track', 'aria-hidden': 'true' }, h('i', { style: 'width:' + Math.max(0, Math.min(1, p)) * 100 + '%' })), h('p', { 'class': 'soft', style: 'margin-top:8px' }, txt(q.why_he))); })));
    var ev = objs(x.events).filter(function (e) { var t = ts(e.date); return t != null && (a == null || t >= a - 864e5) && (z == null || t <= z + 864e5); }).sort(function (p, q) { return ts(p.date) - ts(q.date); });
    out.push(h('h2', null, 'השבוע ביומן'), limited('ev', ev, 6, function (e) { var imp = { high: 'השפעה גדולה', medium: 'השפעה בינונית', low: 'השפעה קטנה' }[e.impact], past = String(e.date).slice(0, 10) < today;
      return h('li', { 'class': 'item' }, h('div', { 'class': 't' }, txt(e.title_he)), h('div', { 'class': 'meta' }, h('span', null, fmt(ts(e.date), { weekday: 'long', day: 'numeric', month: 'numeric' }, 'UTC') + (e.timeIsrael ? ' ' + e.timeIsrael : '')), imp && h('span', { 'class': e.impact === 'high' ? 'tag' : null }, imp), past && h('span', null, 'כבר היה')), e.expect_he && h('p', { 'class': 'soft', style: 'margin-top:4px' }, txt(e.expect_he)), source(e.source, e.source)); }, 'אין השבוע אירועים מיוחדים ביומן.'));
    if (objs(x.news).length) out.push(h('h2', null, 'חדשות'), limited('news', objs(x.news), 6, function (q) { return h('li', { 'class': 'item' }, h('div', { 'class': 't', dir: 'auto', style: 'text-align:right' }, txt(q.title_he)), q.impact_he && h('p', { 'class': 'soft', style: 'margin-top:4px' }, txt(q.impact_he)), source(q.url, q.source)); }));
  }
  return h('main', null, h('h1', { tabindex: '-1' }, 'שוק'), warnings(), out);
}
function best(x) { if (x && typeof x === 'object') return h('span', null, sym(x.symbol), ' ', chg(x.pnl, '$')); return chg(x, '$'); }
function dataView(d) {
  var st = d.stats, has = num(st.equity) != null, k = num(st.closedTrades) || 0, none = 'עוד אין', errs = arr(d.health.errors), bad = errs.length > 0 || d.health.ok === false;
  function live(f) { return L(function () { return f(S.v.stats); }); }
  function usd(x) { return chg(x, '$'); }
  var feedH = h('h2', { tabindex: '-1' }, 'קניות ומכירות');
  return h('main', null, h('h1', { tabindex: '-1' }, 'נתונים'), h('div', { 'class': 'label', style: 'margin:2px 0 8px;align-items:center' }, freshness(), h('button', { type: 'button', 'class': 'btn', 'data-key': 'jump', onclick: function () { feedH.scrollIntoView(); feedH.focus({ preventScroll: true }); } }, 'לקניות ומכירות')), warnings(),
    has ? [
      facts([['כסף התחלתי (דמיוני)', money(st.deposited)], ['רווח והפסד שנסגרו', usd(st.realized)], ['רווח והפסד פתוחים', live(function (v) { return usd(v.unrealized); })], ['שווי עכשיו', live(function (v) { return money(v.equity); }), 'sum'], ['שינוי מההתחלה', live(function (v) { return chg(v.pnl, '$', v.pnlPct); }), 'sum'],
        !CRYPTO && num(st.pnlExOptions) != null && ['השינוי בלי אופציות', usd(st.pnlExOptions)]], 'lined'),
      !CRYPTO && num(st.pnlExOptions) != null && h('p', { 'class': 'meta' }, 'מחירי האופציות הם הערכה, לכן התוצאה מוצגת גם בלעדיהן.'),
      h('p', { 'class': 'meta' }, h('span', null, 'עמלות ', money(st.fees)), CRYPTO && h('span', null, 'מימון ', money(st.funding)), h('span', null, 'כבר כלול בחישוב')),
      h('h2', null, 'איפה הכסף'), live(function (v) { return h('div', { 'class': 'track', style: 'margin:10px 0 6px;height:8px', 'aria-hidden': 'true' }, h('i', { style: 'width:' + Math.max(0, Math.min(100, num(v.investedPct) || 0)) + '%' })); }),
      facts([['מושקע', live(function (v) { return [money(v.invested), ' ', h('span', { 'class': 'soft' }, '(', pct(v.investedPct, 0), ')')]; })], ['מזומן', money(st.cash)], ['פוזיציות פתוחות', N(String(num(st.openPositions) || 0))]]),
      h('h2', null, 'עסקאות שנסגרו'),
      facts([['כמה נסגרו', N(String(k))], ['נסגרו ברווח', num(st.winPct) == null ? none : pct(st.winPct, 0)], ['רווח ממוצע', k ? usd(st.avgWin) : none], ['הפסד ממוצע', k ? usd(-Math.abs(num(st.avgLoss) || 0)) : none], ['העסקה הטובה ביותר', k ? best(st.bestTrade) : none], ['העסקה הגרועה ביותר', k ? best(st.worstTrade) : none], ['רווח על כל דולר הפסד', num(st.profitFactor) == null ? none : money(st.profitFactor)], ['הירידה הגדולה ביותר', pct(num(st.maxFallPct) == null ? null : Math.abs(st.maxFallPct))]])
    ] : h('p', { 'class': 'empty' }, 'הסיכום יופיע אחרי הריצה הראשונה של המנוע.'),
    d.lessons.length > 0 && lessons({ id: 'portfolio', lessons: d.lessons }, 'מה התיק לימד אותנו'), d.past && pastTest(d.past),
    h('h2', null, 'הסוכנים'), h('p', { 'class': 'est' }, TRACK), h('ul', { 'class': 'rows' }, d.accounts.map(function (a, i) { var n = num(a.trades) || 0; return h('li', null, h('a', { 'class': 'row', href: '#agents/' + encodeURIComponent(a.id), 'data-key': 'd-' + a.id }, h('div', { 'class': 'a' }, h('div', { 'class': 't' }, a.name_he || a.id), h('div', { 'class': 'meta' }, n === 0 ? 'עוד לא נסגרו עסקאות' : n === 1 ? 'עסקה אחת נסגרה' : n + ' עסקאות נסגרו', a.halted === true && h('span', { 'class': 'tag' }, 'נעצר'))), h('div', { 'class': 'b' }, L(function () { return money(S.v.accounts[i].equity); }), L(function () { var x = S.v.accounts[i]; return x.equity == null ? null : chg(x.equity - d.startEach, '$', x.weekPct); })))); })),
    h('h2', null, 'הסוכנים לפי רמת סיכון'), h('p', { 'class': 'soft' }, 'השינוי הממוצע השבוע בכל רמה.'), h('ul', { 'class': 'rows' }, Object.keys(RISK).filter(function (r) { return d.accounts.some(function (a) { return a.risk === r; }); }).map(function (r) { return h('li', { 'class': 'row', style: 'min-height:52px' }, h('div', { 'class': 'a' }, risk(r)), L(function () { var q = S.v.accounts.filter(function (a) { return a.risk === r && num(a.weekPct) != null; }); return chg(q.length ? q.reduce(function (t, a) { return t + num(a.weekPct); }, 0) / q.length : null); })); })),
    feedH, limited('feed', d.feed, 10, order, 'עוד לא בוצעו קניות או מכירות.'),
    h('h2', null, 'תקינות'), h('p', { 'class': bad ? 'tag' : null }, bad ? 'הייתה תקלה בריצה האחרונה.' : 'הריצה האחרונה עברה בלי תקלות.'),
    facts([['ריצה אחרונה', when(d.health.lastRun)], ['גיל הנתונים', L(function () { return ago(ageMin(S.d)); })], CRYPTO && ['מחירים חיים', L(function () { return over() ? 'השבוע הסתיים' : isLive() ? 'מתעדכנים' : S.pricesAt ? 'נעצרו ב־' + clock(S.pricesAt) : d.positions.length ? 'לא זמינים כרגע' : 'אין פוזיציות לעדכן'; })], ['תקלות', N(String(errs.length))], document.documentElement.dataset.v && ['גרסת האפליקציה', N(document.documentElement.dataset.v)]]),
    errs.length > 0 && h('ul', { 'class': 'rows' }, errs.map(function (e) { return h('li', { 'class': 'item soft', dir: 'auto' }, String(typeof e === 'object' ? JSON.stringify(e) : e)); })), connection(), installHelp());
}
var TABS = [['home', 'בית', 'M4 11 12 4l8 7M6 10v10h12V10'], ['agents', 'סוכנים', 'M12 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM5 20c.6-4 3.3-6 7-6s6.4 2 7 6'], ['market', 'שוק', 'M4 20V4M4 20h16M8 15l4-4 3 2 5-6'], ['data', 'נתונים', 'M5 6h14M5 12h14M5 18h9']];
function logo() { var e = h('span', { 'class': 'logo', 'aria-hidden': 'true' }); e.innerHTML = mark7(APP); return e; }
function route() { var r = location.hash.slice(1).split('/'), t = r[0] === 'check' ? 'data' : r[0], id = ''; try { id = decodeURIComponent(r[1] || ''); } catch (e) {} return { tab: TABS.some(function (x) { return x[0] === t; }) ? t : 'home', id: id }; }
function render(nav) {
  var root = document.getElementById('app'), r = route(), d = S.d, y = scrollY, f = document.activeElement && document.activeElement.getAttribute('data-key'), view;
  S.live = []; S.reading = false;
  if (!d && !DISK && S.loaded) view = h('main', { 'class': 'wait' }, logo(), S.problem === 'nochannel' ? [h('h1', { tabindex: '-1' }, 'חיבור לנתונים'), h('p', null, 'צריך להדביק את הקוד פעם אחת. אחר כך האפליקציה מתעדכנת לבד.')] : S.problem === 'refused' ? [h('h1', { tabindex: '-1' }, 'הנתונים לא נפתחו'), h('p', null, 'הקובץ שהתקבל לא מתאים לקוד הזה, ולכן הוא לא מוצג. כדאי להדביק שוב את הקישור.')] : S.problem ? [h('h1', { tabindex: '-1' }, 'לא התקבלו נתונים'), h('p', null, 'ננסה שוב בעוד דקה. כדאי לבדוק את החיבור לאינטרנט.')] : [h('h1', { tabindex: '-1' }, 'עדיין אין נתונים'), h('p', null, 'הנתונים יופיעו כאן אחרי העדכון הבא. האפליקציה בודקת לבד כל דקה.')], connectForm(), installHelp());
  else if (!d) view = h('main', { 'class': 'wait' }, logo(), h('h1', { tabindex: '-1' }, !S.loaded ? 'טוען נתונים' : S.problem === 'bad' ? 'קובץ הנתונים לא תקין' : 'עדיין אין נתונים'), S.loaded && h('p', null, S.problem === 'bad' ? 'ננסה לקרוא אותו שוב בעוד דקה.' : 'הנתונים יופיעו כאן אחרי הריצה הראשונה. הדף בודק לבד כל דקה.'));
  else view = r.tab === 'agents' ? (r.id ? agent(d, r.id) : agents(d)) : r.tab === 'market' ? marketView(d) : r.tab === 'data' ? dataView(d) : home(d);
  root.replaceChildren(); add(root, [S.update && h('button', { type: 'button', 'class': 'update', 'data-key': 'update', onclick: function () { S.go = true; S.update.postMessage('go'); } }, 'עדכון מוכן. לחיצה תפעיל אותו'), SAMPLE && h('div', { 'class': 'sample' }, 'נתוני דוגמה'),
    h('header', { 'class': 'top' }, h('div', { 'class': 'brand', dir: 'ltr' }, logo(), h('span', null, 'Coffer ', h('span', null, CRYPTO ? 'Crypto' : 'Stocks'))), h('span', { 'class': 'pretend' }, 'כסף דמיוני')),
    h('nav', { 'class': 'tabs', 'aria-label': 'ראשי' }, TABS.map(function (t) { return h('a', { href: '#' + t[0], 'data-key': 'tab-' + t[0], 'aria-current': r.tab === t[0] ? 'page' : null }, s('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }, s('path', { d: t[2] })), t[1]); })), view]);
  tick();
  if (nav) { scrollTo(0, 0); var t = root.querySelector('h1'); if (t) t.focus({ preventScroll: true }); }
  else { scrollTo(0, y); if (f) { var e = Array.prototype.find.call(root.querySelectorAll('[data-key]'), function (q) { return q.getAttribute('data-key') === f; }); if (e) e.focus({ preventScroll: true }); } }
}
function tick() { if (!S.d) return; S.v = revalue(S.d); S.live.forEach(function (f) { f(); }); }
function take(raw) {
  var sig, d, was = S.problem, first = !S.d;
  if (S.reading) return;                       
  S.loaded = true;
  if (!raw || typeof raw !== 'object') return failed('bad');
  try { sig = JSON.stringify(raw); if (sig !== S.sig) d = read(raw); } catch (e) { console.error(e); failed('bad'); return false; }
  S.problem = ''; S.codeMsg = '';
  if (!d) return was ? render() : tick();
  S.d = d; S.sig = sig; S.v = revalue(d); render(); if (first) prices(); return true;
}
function failed(kind) { if (S.reading) return; var ch = S.problem !== kind || !S.loaded; S.loaded = true; S.problem = kind; if (ch) render(); else tick(); }
function missing() { failed('missing'); }
function load() { if (!DISK) return channel(); if (SAMPLE && S.d) return S.reading || tick(); DISK.load(APP, take, missing); }
function get(url) { var ab = new AbortController(), to = setTimeout(function () { ab.abort(); }, 20000); return fetch(url, { signal: ab.signal, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' }).then(function (r) {
  if (!r.ok || !r.body) throw new Error('http ' + r.status); var rd = r.body.getReader(), dec = new TextDecoder(), out = '', n = 0;
  return rd.read().then(function step(x) { if (x.done) return out + dec.decode(); n += x.value.length; if (n > MAX) { ab.abort(); throw new Error('too big'); } out += dec.decode(x.value, { stream: true }); return rd.read().then(step); });
}).finally(function () { clearTimeout(to); }); }
function bytes(b) { b = atob(b.replace(/-/g, '+').replace(/_/g, '/')); var u = new Uint8Array(b.length), i; for (i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; }
function no(why) { var e = new Error(why); e.refused = true; return e; }
function unseal(text, code) {
  var x = null, C = crypto.subtle, H = { name: 'HMAC', hash: 'SHA-256' }, enc = new TextEncoder(), iv, ct, mac, all;
  return Promise.resolve().then(function () {
    try { x = JSON.parse(text); if (x.v !== 1) throw 0; iv = bytes(x.iv); ct = bytes(x.ct); mac = bytes(x.mac); if (iv.length !== 16 || mac.length !== 32 || !ct.length || ct.length % 16) throw 0; } catch (e) { throw no('not an encrypted file'); }
    all = new Uint8Array(16 + ct.length); all.set(iv); all.set(ct, 16);
    return C.importKey('raw', bytes(CODE.exec(code)[2]), H, false, ['sign']);
  }).then(function (k) { return Promise.all([C.sign('HMAC', k, enc.encode('enc')), C.sign('HMAC', k, enc.encode('mac'))]); })
    .then(function (k) { return C.importKey('raw', k[1], H, false, ['verify']).then(function (m) { return C.verify('HMAC', m, mac, all); }).then(function (ok) { if (!ok) throw no('signature'); return C.importKey('raw', k[0], 'AES-CBC', false, ['decrypt']); }); })
    .then(function (k) { return C.decrypt({ name: 'AES-CBC', iv: iv }, k, ct); })
    .then(function (p) { var raw; try { raw = JSON.parse(new TextDecoder().decode(p)); } catch (e) { throw no('content'); } if (!raw || raw.app !== APP || ts(raw.updated) == null) throw no('content'); return raw; });
}
var polling = false;
function channel() {
  var c = keep('code'); if (!c || !CODE.test(c)) return S.d || failed('nochannel'); if (polling || S.reading) return; polling = true;
  function same() { return keep('code') === c; }
  get('https://ntfy.sh/' + CODE.exec(c)[1] + '/json?poll=1&since=3h').then(function (t) {
    var list = [], refused = false; t.split('\n').forEach(function (l) { var m; try { m = JSON.parse(l); } catch (e) { return; } var u = m && m.attachment && m.attachment.url; if (typeof u === 'string' && u.indexOf('https://ntfy.sh/file/') === 0) list.push({ time: num(m.time) || 0, id: String(m.id), url: u, n: list.length }); });
    list.sort(function (a, b) { return b.time - a.time || b.n - a.n; }); list = list.slice(0, 3);
    return (function next(i) {
      var m = list[i]; if (!m) return refused ? failed('refused') : quiet();
      if (S.seen[m.id] === 'ok') return refused ? failed('refused') : quiet(); if (S.seen[m.id] === 'bad') { refused = true; return next(i + 1); }
      return get(m.url).then(function (j) { return unseal(j, c).then(function (raw) {
        if (!same()) return; var at = ts(raw.updated), last = num(keep('seen')) || 0;
        if (at < last || (S.d && at === last)) { S.seen[m.id] = 'ok'; return refused ? failed('refused') : quiet(); }
        if (take(raw)) { S.seen[m.id] = 'ok'; keep('seen', String(at)); keep('last', j); if (refused) failed('refused'); }
      }, function (e) { if (!e.refused && e.name !== 'OperationError') throw e; S.seen[m.id] = 'bad'; refused = true; return next(i + 1); }); });
    })(0);
  }).catch(function (e) { if (same()) failed(e && e.refused ? 'refused' : 'net'); }).then(function () { polling = false; if (!same()) channel(); });
}
function quiet() { if (S.reading) return; var ch = S.problem || !S.loaded; S.loaded = true; S.problem = ''; if (ch) render(); else tick(); }
var busy = false;
function prices() {
  if (!CRYPTO || !S.d || over() || busy || document.hidden) return;
  if (SAMPLE) { if (DISK.prices && !S.reading) { S.prices = DISK.prices(); S.pricesAt = Date.now(); tick(); } return; }
  var list = S.d.accounts.reduce(function (l, a) { return l.concat(a.pos); }, S.d.positions).map(function (p) { return p.livePriceSymbol; }).filter(function (x, i, a) { return typeof x === 'string' && /^[A-Z0-9]{2,20}$/.test(x) && a.indexOf(x) === i; });
  if (!list.length) { if (!S.reading) tick(); return; }
  busy = true; var ab = new AbortController(), to = setTimeout(function () { ab.abort(); }, 8000);
  fetch('https://data-api.binance.vision/api/v3/ticker/price?symbols=' + encodeURIComponent(JSON.stringify(list)), { signal: ab.signal, cache: 'no-store', credentials: 'omit' })
    .then(function (r) { if (!r.ok) throw 0; return r.json(); })
    .then(function (j) { var o = {}; j.forEach(function (x) { var p = num(x.price); if (p > 0) o[x.symbol] = p; }); if (!list.every(function (q) { return o[q]; })) throw 0; S.prices = o; S.pricesAt = Date.now(); })
    .catch(function () {}).then(function () { clearTimeout(to); busy = false; if (!S.reading) tick(); });
}
var ic = document.createElement('link'); ic.rel = 'icon'; ic.href = 'data:image/svg+xml,' + encodeURIComponent(mark7(APP)); document.head.appendChild(ic);
function fromLink() { if (location.hash.slice(0, 3) !== '#c=') return false; var ok = !DISK && setCode(location.hash); history.replaceState(null, '', location.pathname + location.search + '#home'); return ok; }
fromLink();
addEventListener('hashchange', function () { if (fromLink()) load(); render(true); });
if (!DISK) {
  addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); S.install = e; if (S.loaded && !S.reading) render(); });
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').then(function (reg) {
      function ready() { if (reg.waiting && navigator.serviceWorker.controller) { S.update = reg.waiting; if (!S.reading) render(); } }
      ready(); reg.addEventListener('updatefound', function () { var w = reg.installing; if (w) w.addEventListener('statechange', function () { if (w.state === 'installed') ready(); }); });
      document.addEventListener('visibilitychange', function () { if (!document.hidden) reg.update().catch(function () {}); });
    }).catch(function (e) { console.warn('sw', e); });
    navigator.serviceWorker.addEventListener('controllerchange', function () { if (S.go) location.reload(); });
  }
}
document.addEventListener('visibilitychange', function () { if (!document.hidden) { load(); prices(); } });
setInterval(function () { if (!document.hidden) load(); }, 60000); setInterval(prices, 10000);
render();
(function () { var c = !DISK && keep('code'), old = c && keep('last'); if (!old || !CODE.test(c)) return load(); unseal(old, c).then(function (raw) { if (!S.d) take(raw); }, function () { keep('last', null); }).then(load); })();
})();
