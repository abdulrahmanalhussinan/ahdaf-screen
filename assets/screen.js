import { Store, ls, esc, okTopic, now, addDays, toMin, clock, fmtT, weekday, dayMonth, fullDate, hijri, dayLabel,
  durText, countText, endMin, byTime, typeOf, typeName, pairListen, DEPS, depName, isTask, isSched, taskVisible, taskText, eomPhoto, quoteOf } from './common.js';

const $ = (id) => document.getElementById(id);
const stage = $('stage');
const ICON = {
  pin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>',
  team: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="3.2"/><path d="M3 19.5c.6-3.3 3-5.2 6-5.2s5.4 1.9 6 5.2"/><path d="M16 5.2a3 3 0 0 1 0 5.6M18 14.6c1.6.7 2.6 2.4 3 4.9"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12.5l5 5L20 6.5"/></svg>',
  tasks: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6h11M9 12h11M9 18h11"/><path d="M3.5 6l1.2 1.2L7 5M3.5 12l1.2 1.2L7 11M3.5 18l1.2 1.2L7 17"/></svg>',
  cal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>',
};

/* ---------- fit the 1920×1080 board to any screen ---------- */
function fit() {
  const s = Math.min(innerWidth / 1920, innerHeight / 1080);
  stage.style.transform = `translate(${(innerWidth - 1920 * s) / 2}px, ${(innerHeight - 1080 * s) / 2}px) scale(${s})`;
}
addEventListener('resize', fit);
fit();

/* ---------- which board: #t=… in the link, else the one paired before ---------- */
function readTopic() {
  const t = new URLSearchParams(location.hash.slice(1)).get('t');
  if (okTopic(t)) { ls.set('scr:topic', t); return t; }
  const saved = ls.get('scr:topic');
  return okTopic(saved) ? saved : null;
}

/* ---------- clock ---------- */
let lastMin = -1;
function tick() {
  const n = now();
  const c = clock(`${String(n.h).padStart(2, '0')}:${String(n.m).padStart(2, '0')}`);
  $('hm').textContent = c.hm;
  $('ap').textContent = c.ap;
  $('dname').textContent = weekday(n.date);
  $('gdate').textContent = fullDate(n.date);
  $('hdate').textContent = hijri(n.date);
  if (n.min !== lastMin || n.sec % 20 === 0) { lastMin = n.min; draw(); }
  // fresh page once a night so updates to the screen itself arrive
  if (n.h === 4 && n.m === 0 && performance.now() > 120e3) location.reload();
}

/* ---------- board ---------- */
let store = null;

function meta(it) {
  const out = [];
  if (it.pl) out.push(`<span>${ICON.pin}${esc(it.pl)}</span>`);
  if (it.w) out.push(`<span>${ICON.team}${esc(it.w)}</span>`);
  return out.length ? `<div class="hero-meta">${out.join('')}</div>` : '';
}
const tag = (it) => `<span class="tag" style="--c:${typeOf(it.k).c}">${esc(typeName(it))}</span>`;
const timeBig = (t) => { const c = clock(t); return `<bdi class="hm">${c.hm}</bdi><span class="ap">${c.ap}</span>`; };

/* ---------- two pages on one screen: the schedule and the tasks board ---------- */
let view = new URLSearchParams(location.hash.slice(1)).get('v') === 'tasks' ? 'tasks' : 'sched';
function setView(v) {
  view = v;
  const p = new URLSearchParams(location.hash.slice(1));
  if (v === 'tasks') p.set('v', 'tasks'); else p.delete('v');
  history.replaceState(null, '', location.pathname + location.search + (p.toString() ? '#' + p : '')); // survives a reload
  $('vSched').hidden = v !== 'sched';
  $('vTasks').hidden = v !== 'tasks';
  $('what').textContent = v === 'tasks' ? 'آخر المهام' : 'جدول الفريق';
  $('switch').innerHTML = v === 'tasks' ? `${ICON.cal}الجدول من هنا` : `${ICON.tasks}المهام من هنا`;
  draw();
}
$('switch').addEventListener('click', () => setView(view === 'tasks' ? 'sched' : 'tasks'));
function draw() { if (!store) return; showEom(); showQuote(); (view === 'tasks' ? renderTasks : render)(); }

let quoteShown;
function showQuote() {
  const q = quoteOf(store);
  const key = q ? q.q + '|' + (q.by || '') : '';
  if (key === quoteShown) return;
  quoteShown = key;
  $('quote').hidden = !q;
  if (!q) return;
  const p = $('qt');
  p.textContent = '«' + q.q + '»';
  if (q.by) { const by = document.createElement('span'); by.className = 'by'; by.textContent = '  — ' + q.by; p.append(' ', by); }
  // longer sayings get a smaller size so they still fit in two lines
  let size = 29;
  p.style.fontSize = size + 'px';
  while (p.scrollHeight > p.clientHeight + 2 && size > 18) { size -= 2; p.style.fontSize = size + 'px'; }
}

/* employee of the month: round photo top right, «موظف الشهر» fixed under it */
let eomShown;
function showEom() {
  const src = eomPhoto(store);
  if (src === eomShown) return;
  eomShown = src;
  $('eomImg').hidden = !src;
  $('eomMark').hidden = !!src;
  if (src) $('eomImg').src = src;
}

function renderTasks() {
  const cols = DEPS.map((d) => ({ key: d.k, n: d.n, items: [] }));
  for (const t of store.items().filter(taskVisible)) {
    const name = depName(t);
    let c = cols.find((c) => (t.dep === 'other' ? c.key === 'other' && c.n === name : c.key === t.dep));
    if (!c) cols.push((c = { key: 'other', n: name, items: [] }));
    c.items.push(t);
  }
  const card = (t) => `<div class="tk${t.p >= 100 ? ' fin' : ''}"><div class="tt">${esc(t.ti)}</div>
    <div class="tm"><span class="who">${esc(t.w || '')}</span><span class="pc"><bdi dir="ltr">${t.p >= 100 ? '✓ ' : ''}${t.p}%</bdi></span></div>
    <div class="tb"><i style="width:${t.p}%"></i></div></div>`;
  const board = $('board');
  board.innerHTML = cols.map((c, i) => {
    c.items.sort((a, b) => (a.p >= 100) - (b.p >= 100) || b.v - a.v); // newest first, finished at the bottom
    const avg = c.items.length ? Math.round(c.items.reduce((s, t) => s + t.p, 0) / c.items.length) : null;
    const fin = c.items.filter((t) => t.p >= 100).length;
    return `<section class="dep${i === 0 ? ' main' : ''}">
      <div class="dep-h"><b>${esc(c.n)}</b><span>${c.items.length ? taskText(c.items.length) : ''}${fin ? ` · خلصت ${fin}` : ''}</span></div>
      <div class="dep-p"><span class="num"><bdi dir="ltr">${avg == null ? '—' : `${avg}<small>%</small>`}</bdi></span><span class="lbl">نسبة الإنجاز</span></div>
      <div class="pbar"><i style="width:${avg || 0}%"></i></div>
      <div class="tl">${c.items.length ? c.items.map(card).join('') : '<div class="none">ما فيه مهام</div>'}</div>
    </section>`;
  }).join('');
  for (const tl of board.querySelectorAll('.tl')) {
    const cards = [...tl.querySelectorAll('.tk')];
    const more = document.createElement('div');
    more.className = 'more';
    let hidden = 0;
    while (tl.scrollHeight > tl.clientHeight + 1 && cards.length > 1) {
      cards.pop().remove(); hidden++;
      more.textContent = `+ ${taskText(hidden)}`;
      if (!more.isConnected) tl.appendChild(more);
    }
  }
}

function render() {
  const n = now(), today = n.date;
  const all = store.items().filter(isSched);
  const timed = all.filter((it) => it.k !== 'notice');
  const todays = timed.filter((it) => it.d === today).sort(byTime);
  const state = (it) => (!it.t ? 'day' : endMin(it) <= n.min ? 'past' : toMin(it.t) <= n.min ? 'now' : 'next');

  /* hero: happening now › next today › all-day today › next coming day */
  const ongoing = todays.filter((it) => state(it) === 'now');
  const nextToday = todays.filter((it) => state(it) === 'next');
  const future = timed.filter((it) => it.d > today && it.d <= addDays(today, 30)).sort(byTime);
  const hero = $('hero');
  let h = ongoing[0] || nextToday[0] || todays.find((it) => !it.t) || future[0];
  if (!h) {
    hero.className = 'hero empty';
    hero.innerHTML = `<img class="mark" src="assets/mark-white.svg" alt="">
      <p class="big">ما فيه مواعيد جاية</p>
      <p class="small">أول ما ينضاف موعد يطلع هنا على طول</p>
      <div class="tagline">نربط الإبداع بالهدف</div>`;
  } else {
    const st = h.d === today ? state(h) : 'later';
    let pill = 'التالي', cls = '', foot = '';
    if (st === 'now') {
      const s = toMin(h.t), e = endMin(h);
      pill = 'الحين'; cls = 'now';
      foot = `<div class="cd">باقي <b>${durText(e - n.min)}</b></div><div class="bar"><i style="width:${Math.min(100, ((n.min - s) / (e - s)) * 100)}%"></i></div>`;
    } else if (st === 'next') {
      const left = toMin(h.t) - n.min;
      if (left <= 15) { pill = 'قرّب'; cls = 'soon'; }
      foot = `<div class="cd">يبدأ بعد <b>${durText(left)}</b></div>`;
    } else if (st === 'day') {
      pill = 'اليوم';
      foot = `<div class="cd">طول اليوم</div>`;
    } else {
      foot = `<div class="cd">${dayLabel(h.d, today)} · <b>${esc(dayMonth(h.d))}</b>${h.t ? ` الساعة <b><bdi>${fmtT(h.t)}</bdi></b>` : ''}</div>`;
    }
    const time = h.t
      ? `<div class="hero-time">${timeBig(h.t)}${h.e ? `<span class="to">إلى <bdi>${fmtT(h.e)}</bdi></span>` : ''}</div>`
      : `<div class="hero-time"><span class="allday">طول اليوم</span></div>`;
    const after = st === 'now' ? nextToday[0] || (ongoing[1] && ongoing[1] !== h ? ongoing[1] : null) : st === 'next' ? nextToday[1] : null;
    hero.className = 'hero';
    hero.innerHTML = `<img class="mark" src="assets/mark-white.svg" alt="">
      <div class="hero-top"><span class="pill ${cls}">${pill}</span>${tag(h)}<span class="hero-day">${dayLabel(h.d, today)}</span></div>
      ${time}
      <h1 class="hero-title" id="htitle">${esc(h.ti)}</h1>
      ${meta(h)}
      <div class="hero-foot">${foot}</div>
      ${after ? `<div class="hero-after">بعده <b><bdi>${fmtT(after.t)}</bdi></b><span class="ti">${esc(after.ti)}</span></div>` : ''}`;
    fitTitle();
  }

  /* today's list: finished ones fold into one line */
  const list = $('list');
  const past = todays.filter((it) => state(it) === 'past');
  const rest = todays.filter((it) => state(it) !== 'past');
  $('tcount').textContent = todays.length ? countText(todays.length) : '';
  if (!todays.length) {
    list.innerHTML = `<div class="quiet">ما فيه شي مسجل اليوم</div>`;
  } else {
    let html = '';
    if (past.length) html += `<div class="done">${ICON.check}خلص ${countText(past.length)}${rest.length ? '' : ' · خلصت مواعيد اليوم'}</div>`;
    const shown = rest.length ? rest : past.slice(-4);
    html += shown.map((it) => row(it, rest.length ? state(it) : 'past')).join('');
    list.innerHTML = html;
    // drop rows from the end until the column fits, then say how many are left
    const rows = [...list.querySelectorAll('.row')];
    let hidden = 0;
    const more = document.createElement('div');
    more.className = 'more';
    while (list.scrollHeight > list.clientHeight + 1 && rows.length > 1) {
      rows.pop().remove(); hidden++;
      more.textContent = `+ ${countText(hidden)} بعد`;
      if (!more.isConnected && rest.length) list.appendChild(more);
    }
  }

  /* coming days */
  const groups = [];
  for (const it of future) {
    let g = groups[groups.length - 1];
    if (!g || g.d !== it.d) { if (groups.length === 4) break; groups.push((g = { d: it.d, items: [] })); }
    g.items.push(it);
  }
  $('days').innerHTML = `<div class="lbl"><b>الأيام<br>الجاية</b></div>` + (groups.length
    ? groups.map((g) => `<div class="day"><div class="dh"><b>${dayLabel(g.d, today)}</b><span>${esc(dayMonth(g.d))}</span></div>
        ${g.items.slice(0, 2).map((it) => `<div class="it"><i><bdi>${it.t ? fmtT(it.t) : 'طول اليوم'}</bdi></i><em>${esc(it.ti)}</em></div>`).join('')}
        ${g.items.length > 2 ? `<div class="plus">+ ${countText(g.items.length - 2)}</div>` : ''}</div>`).join('')
    : `<div class="day none">ما فيه مواعيد مسجلة للأيام الجاية</div>`);

  /* announcements for today */
  const notes = all.filter((it) => it.k === 'notice' && it.d === today).sort(byTime).map((it) => it.ti);
  setTicker(notes.join('     ◆     '));
}

function row(it, st) {
  const c = clock(it.t);
  const t = c ? `<div class="t"><bdi>${c.hm}</bdi><small>${c.ap}</small></div>` : `<div class="t day">طول اليوم</div>`;
  const sub = [typeName(it), it.pl, it.w].filter(Boolean).map(esc).join(' · ');
  return `<div class="row ${st}">${t}<div class="c" style="--c:${typeOf(it.k).c}"></div><div><div class="ti">${esc(it.ti)}</div><div class="sub">${sub}</div></div></div>`;
}

function fitTitle() {
  const el = $('htitle'), hero = $('hero');
  if (!el) return;
  // the brand mark hangs off the card on purpose, so measure the real content, not scrollHeight
  const pad = parseFloat(getComputedStyle(hero).paddingBottom) * (hero.getBoundingClientRect().height / hero.offsetHeight);
  const over = () => {
    const kids = [...hero.children].filter((c) => !c.classList.contains('mark'));
    const bottom = Math.max(...kids.map((c) => c.getBoundingClientRect().bottom));
    const foot = hero.querySelector('.hero-foot');
    const footBelowTitle = foot.getBoundingClientRect().top >= el.getBoundingClientRect().bottom - 1;
    return bottom > hero.getBoundingClientRect().bottom - pad + 1 || !footBelowTitle || el.scrollHeight > el.clientHeight + 6;
  };
  const shrink = (min) => { let size = 76; el.style.fontSize = size + 'px'; while (over() && size > min) { size -= 2; el.style.fontSize = size + 'px'; } };
  // keep the title big: give up the "بعده" line before going small
  const after = hero.querySelector('.hero-after');
  shrink(after ? 58 : 44);
  if (over() && after) { after.remove(); shrink(44); }
}

let tickText = null;
function setTicker(text) {
  const box = $('ticker');
  if (text === tickText) return;
  tickText = text;
  box.hidden = !text;
  if (!text) return;
  const span = $('tick');
  span.textContent = text;
  requestAnimationFrame(() => {
    const W = span.parentElement.clientWidth, S = span.scrollWidth;
    // Arabic crawl: enters from the left, the first word leads toward the right
    span.style.setProperty('--from', `${-S}px`);
    span.style.setProperty('--to', `${W}px`);
    span.style.setProperty('--dur', `${(W + S) / 110}s`);
  });
}

function setStatus(on) {
  const el = $('status');
  el.classList.toggle('off', on === false);
  el.textContent = on === false ? 'بدون اتصال · يعرض آخر نسخة وصلت' : 'مباشر';
}

/* ---------- pairing a new TV with a short code ---------- */
function startPairing() {
  $('pair').hidden = false;
  let stop = null;
  const fresh = () => {
    if (stop) stop();
    const code = String(Math.floor(100000 + Math.random() * 900000));
    $('pcode').textContent = code.slice(0, 3) + ' ' + code.slice(3);
    const box = $('qr');
    box.innerHTML = '';
    const url = new URL('edit.html#pair=' + code, location.href).href;
    try { new QRCode(box, { text: url, width: 420, height: 420, colorDark: '#1A033F', colorLight: '#ffffff', correctLevel: QRCode.CorrectLevel.M }); } catch {}
    stop = pairListen(code, (t) => { ls.set('scr:topic', t); location.hash = 't=' + t; });
  };
  fresh();
  setInterval(fresh, 10 * 60e3);
}

/* ---------- keep the TV awake, full screen, no cursor ---------- */
async function wake() { try { await navigator.wakeLock?.request('screen'); } catch {} }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') wake(); });
document.addEventListener('click', () => { document.documentElement.requestFullscreen?.().catch(() => {}); $('hint').style.opacity = 0; wake(); });
let idleT;
document.addEventListener('mousemove', () => { document.body.classList.remove('idle'); clearTimeout(idleT); idleT = setTimeout(() => document.body.classList.add('idle'), 3000); });
setTimeout(() => { $('hint').style.opacity = 0; }, 12000);
addEventListener('hashchange', () => location.reload());

/* ---------- go ---------- */
const topic = readTopic();
document.fonts?.ready.then(draw);
document.fonts?.addEventListener?.('loadingdone', draw);
if (!topic) {
  startPairing();
} else {
  store = new Store(topic, { onChange: draw, onStatus: setStatus });
  setView(view);
  store.start();
}
tick();
setInterval(tick, 1000);
wake();
