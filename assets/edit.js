import { Store, TYPES, ls, esc, okTopic, makeSigner, now, addDays, toMin, fromMin, clock, fmtT, weekday, dayMonth,
  dayLabel, countText, endMin, byTime, typeOf, typeName, pairSend } from './common.js';

const $ = (id) => document.getElementById(id);
const TIMES = ['09:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00', '17:00'];
const DURS = [[30, 'نص ساعة'], [60, 'ساعة'], [90, 'ساعة ونص'], [120, 'ساعتين'], [180, '3 ساعات'], ['other', 'أخرى']];
const PLACES = ['قاعة الاجتماعات', 'أونلاين', 'عند العميل'];

/* ---------- key + board from the private link ---------- */
const h = new URLSearchParams(location.hash.slice(1));
if (h.get('k') && okTopic(h.get('t'))) { ls.set('ed:k', h.get('k')); ls.set('ed:t', h.get('t')); }
const topic = ls.get('ed:t');
const sign = okTopic(topic) && ls.get('ed:k') ? await makeSigner(ls.get('ed:k')) : null;

if (!sign) {
  $('locked').hidden = false;
  $('st').textContent = 'بدون صلاحية';
  $('st').classList.add('off');
  $('view').hidden = true;
} else {
  $('app').hidden = false;
  start();
}

function start() {
  const screenUrl = new URL('index.html#t=' + topic, location.href).href;
  const adminUrl = new URL(`edit.html#t=${topic}&k=${ls.get('ed:k')}`, location.href).href;
  $('view').href = screenUrl;

  let store;
  const f = blank();
  function blank(keepDay) {
    return { id: null, k: 'meeting', tn: '', ti: '', d: keepDay || now().date, dOther: false, t: '', tMode: '', dur: 60, e: '', pl: '', w: '' };
  }

  /* ---------- chips ---------- */
  function chips(box, list, isOn, onPick) {
    box.innerHTML = list.map(([v, label], i) => `<button type="button" class="chip${isOn(v) ? ' on' : ''}" data-i="${i}">${label}</button>`).join('');
    box.onclick = (e) => { const b = e.target.closest('.chip'); if (b) { onPick(list[+b.dataset.i][0]); paint(); } };
  }

  function paint() {
    const today = now().date;
    const notice = f.k === 'notice';
    chips($('types'), TYPES.map((t) => [t.k, `<i style="--c:${t.c === '#FFFFFF' ? '#1A033F' : t.c}"></i>${t.n}`]), (v) => v === f.k, (v) => { f.k = v; });
    $('tn').hidden = f.k !== 'other';
    $('tiLbl').textContent = notice ? 'نص الإعلان' : 'العنوان';
    $('ti').placeholder = notice ? 'مثلاً: الخميس الدوام لين الساعة 2' : 'مثلاً: اجتماع مع فريق العميل';

    const dayList = [0, 1, 2, 3, 4, 5, 6].map((n) => { const d = addDays(today, n); return [d, n < 2 ? dayLabel(d, today) : `${weekday(d)} <small>${dayMonth(d).split(' ')[0]}</small>`]; });
    dayList.push(['other', 'تاريخ ثاني']);
    chips($('days'), dayList, (v) => (v === 'other' ? f.dOther : !f.dOther && v === f.d), (v) => {
      if (v === 'other') { f.dOther = true; $('dIn').value = f.d; } else { f.dOther = false; f.d = v; }
    });
    $('dIn').hidden = !f.dOther;
    $('dIn').min = today;

    $('timeBox').hidden = $('moreBox').hidden = notice;
    const tl = TIMES.map((t) => [t, `${clock(t).hm.replace(':00', '')} ${clock(t).ap}`]);
    tl.push(['other', 'وقت ثاني'], ['allday', 'طول اليوم']);
    chips($('times'), tl, (v) => v === f.tMode, (v) => {
      f.tMode = v;
      if (v === 'other') { $('tIn').value = f.t || ''; setTimeout(() => $('tIn').focus(), 30); }
      else if (v !== 'allday') f.t = v;
    });
    $('tIn').hidden = f.tMode !== 'other';
    $('durF').hidden = f.tMode === 'allday';
    chips($('durs'), DURS, (v) => v === f.dur, (v) => { f.dur = v; if (v === 'other') { $('eIn').value = f.e || ''; } });
    $('eBox').hidden = f.dur !== 'other';

    const recent = ls.get('ed:places', []);
    const places = [...new Set([...recent, ...PLACES])].slice(0, 6);
    $('places').innerHTML = places.map((p) => `<button type="button" class="chip">${esc(p)}</button>`).join('');
    $('places').onclick = (e) => { const b = e.target.closest('.chip'); if (b) { $('pl').value = f.pl = b.textContent; } };

    const editing = !!f.id;
    $('ftitle').textContent = editing ? (notice ? 'تعديل الإعلان' : 'تعديل الموعد') : notice ? 'إعلان جديد' : 'موعد جديد';
    $('save').textContent = editing ? 'احفظ التعديل' : 'انشر على الشاشة';
    $('del').hidden = $('cancel').hidden = !editing;
  }

  // typed fields
  const bind = (id, key) => $(id).addEventListener('input', (e) => { f[key] = e.target.value; });
  bind('tn', 'tn'); bind('ti', 'ti'); bind('pl', 'pl'); bind('w', 'w');
  $('dIn').addEventListener('change', (e) => { if (e.target.value) f.d = e.target.value; });
  $('tIn').addEventListener('change', (e) => { f.t = e.target.value; });
  $('eIn').addEventListener('change', (e) => { f.e = e.target.value; });

  function fill(it) {
    Object.assign(f, blank(), { id: it.id, k: it.k, tn: it.tn || '', ti: it.ti, d: it.d, pl: it.pl || '', w: it.w || '' });
    f.dOther = it.d > addDays(now().date, 6) || it.d < now().date;
    f.t = it.t;
    f.tMode = !it.t ? (it.k === 'notice' ? '' : 'allday') : TIMES.includes(it.t) ? it.t : 'other';
    if (it.t && it.e) {
      const diff = toMin(it.e) - toMin(it.t);
      f.dur = DURS.some(([v]) => v === diff) ? diff : 'other';
      f.e = it.e;
    }
    for (const id of ['tn', 'ti', 'pl', 'w']) $(id).value = f[id];
    $('dIn').value = f.d; $('tIn').value = f.t; $('eIn').value = f.e;
    paint(); renderList();
    scrollTo({ top: 0, behavior: 'smooth' });
  }
  function reset() {
    Object.assign(f, blank(f.d));
    for (const id of ['tn', 'ti', 'pl', 'w']) $(id).value = '';
    $('err').hidden = true;
    paint(); renderList();
  }
  $('cancel').onclick = reset;

  function fail(msg) { $('err').textContent = msg; $('err').hidden = false; }

  $('save').onclick = async () => {
    $('err').hidden = true;
    const notice = f.k === 'notice';
    const ti = f.ti.trim();
    if (!ti) return fail(notice ? 'اكتب نص الإعلان' : 'اكتب عنوان الموعد'), $('ti').focus();
    if (f.k === 'other' && !f.tn.trim()) return fail('اكتب النوع'), $('tn').focus();
    if (!/^\d{4}-\d\d-\d\d$/.test(f.d)) return fail('اختر اليوم');
    let t = '', e = '';
    if (!notice) {
      if (!f.tMode) return fail('اختر الساعة، أو «طول اليوم»');
      if (f.tMode !== 'allday') {
        t = f.tMode === 'other' ? $('tIn').value : f.tMode;
        if (!/^\d\d:\d\d$/.test(t)) return fail('اكتب الساعة');
        if (f.dur === 'other') {
          e = $('eIn').value;
          if (e && toMin(e) <= toMin(t)) return fail('وقت النهاية لازم يكون بعد البداية');
        } else e = fromMin(Math.min(toMin(t) + f.dur, 23 * 60 + 59));
      }
    }
    const item = { id: f.id || Date.now().toString(36) + Math.random().toString(36).slice(2, 7), k: f.k, ti, d: f.d, t, e };
    if (f.k === 'other') item.tn = f.tn.trim();
    if (!notice && f.pl.trim()) item.pl = f.pl.trim();
    if (!notice && f.w.trim()) item.w = f.w.trim();
    if (item.pl) ls.set('ed:places', [item.pl, ...ls.get('ed:places', []).filter((p) => p !== item.pl)].slice(0, 6));

    $('save').disabled = true;
    const ok = await store.publish(item);
    $('save').disabled = false;
    toast(ok ? (f.id ? 'تعدّل على الشاشة ✓' : 'طلع على الشاشة ✓') : 'انحفظ، وبيطلع أول ما يرجع النت');
    reset();
  };

  $('del').onclick = async () => {
    const it = store.items().find((x) => x.id === f.id);
    if (!it || !confirm(`تحذف «${it.ti}» من الشاشة؟`)) return;
    const ok = await store.publish({ ...it, del: 1 });
    toast(ok ? 'انحذف من الشاشة' : 'انحذف، وبيتحدث أول ما يرجع النت');
    reset();
  };

  /* ---------- list of what's on the board ---------- */
  function renderList() {
    const n = now(), today = n.date;
    const items = store.items().filter((it) => it.d >= today).sort(byTime);
    const upcoming = items.filter((it) => !(it.d === today && it.t && endMin(it) <= n.min));
    $('cnt').textContent = upcoming.length ? countText(upcoming.length) + ' جاية' : '';
    if (!items.length) { $('list').innerHTML = `<p class="empty">الشاشة فاضية. أول موعد تضيفه يطلع عليها على طول.</p>`; return; }
    const groups = [];
    for (const it of items) { let g = groups[groups.length - 1]; if (!g || g.d !== it.d) groups.push((g = { d: it.d, items: [] })); g.items.push(it); }
    $('list').innerHTML = groups.map((g) => `<div class="grp"><div class="grp-h">${dayLabel(g.d, today)}<span>${weekday(g.d)} ${esc(dayMonth(g.d))}</span></div>
      ${g.items.map((it) => {
        const c = clock(it.t);
        const past = it.d === today && it.t && endMin(it) <= n.min;
        const t = it.k === 'notice' ? 'إعلان' : c ? `<bdi>${c.hm}</bdi><small>${c.ap}</small>` : 'طول اليوم';
        const sub = [typeName(it), it.e ? 'لين ' + fmtT(it.e) : '', it.pl, it.w].filter(Boolean).map(esc).join(' · ');
        const col = typeOf(it.k).c === '#FFFFFF' ? '#1A033F' : typeOf(it.k).c;
        return `<button type="button" class="it${past ? ' past' : ''}${it.id === f.id ? ' sel' : ''}" data-id="${esc(it.id)}"><div class="t">${t}</div><div class="c" style="--c:${col}"></div><div class="tx"><div class="ti">${esc(it.ti)}</div><div class="sub">${sub}</div></div><span class="go">‹</span></button>`;
      }).join('')}</div>`).join('');
  }
  $('list').onclick = (e) => {
    const b = e.target.closest('.it');
    const it = b && store.items().find((x) => x.id === b.dataset.id);
    if (it) fill(it);
  };

  function setStatus(on) {
    const q = store ? store.queue.length : 0;
    $('st').classList.toggle('off', on === false || q > 0);
    $('st').textContent = q ? `بانتظار الإنترنت (${q})` : on === false ? 'بدون إنترنت' : 'متصل بالشاشة';
  }

  /* ---------- pairing + links ---------- */
  async function pair(code) {
    code = String(code).replace(/\D/g, '');
    if (code.length !== 6) return toast('الرقم 6 خانات');
    const ok = await pairSend(code, topic, sign).catch(() => false);
    toast(ok ? 'انربطت الشاشة ✓' : 'ما زبط، تأكد من النت وجرب مرة ثانية');
    if (ok) $('pc').value = '';
  }
  $('pbtn').onclick = () => pair($('pc').value);
  const copy = async (text, msg) => { try { await navigator.clipboard.writeText(text); toast(msg); } catch { prompt('انسخ الرابط:', text); } };
  $('cpScreen').onclick = () => copy(screenUrl, 'انسخ رابط الشاشة ✓');
  $('cpAdmin').onclick = () => copy(adminUrl, 'انسخ رابط اللوحة ✓');

  store = new Store(topic, { sign, onChange: renderList, onStatus: setStatus });
  paint();
  store.start();
  setInterval(renderList, 60e3);
  if (/^\d{6}$/.test(h.get('pair') || '')) { pair(h.get('pair')); history.replaceState(null, '', location.pathname + `#t=${topic}&k=${ls.get('ed:k')}`); }
}

let toastT;
function toast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.add('on');
  clearTimeout(toastT);
  toastT = setTimeout(() => el.classList.remove('on'), 2600);
}
