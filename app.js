'use strict';
/* 가계부 · 월급날 예산을 나눠 두고 남은 돈을 보는 방식
   - 지출은 분류(식사, 쇼핑 등)를 고르고, 어느 예산에서 뺄지 골라요.
   - 수입도 적을 수 있고, 원하면 예산에 더할 수 있어요.
   - 고정지출은 매달 며칠 또는 이번 달만으로 적어 두고, 홈에서 눌러 바로 적어요.
   기록은 이 기기의 브라우저(localStorage)에만 저장돼요. */

const KEY = 'gagyebu.v1';
const PALETTE = ['job', 'meet', 'lecture', 'otk', 'club', 'basic'];
const WEEK = ['일요일', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일'];
const FIXED_TYPE = 'fixed'; // 늘 있는 '고정지출' 지출 분류

const ICON = {
  gear: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
  prev: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
  next: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>',
  x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>'
};

/* ---------- 기본값 ---------- */
const DEFAULT_CATS = [['식비', 200000], ['생필품', 100000], ['약속', 200000], ['경조사', 100000], ['여유비', 100000]];
// [분류 이름, 기본으로 뺄 예산 이름]
const DEFAULT_OUT = [['식사', '식비'], ['카페·간식', '식비'], ['장보기', '식비'], ['생활용품', '생필품'], ['쇼핑', '여유비'], ['교통', '여유비'], ['서비스', '여유비'], ['모임', '약속'], ['선물·경조', '경조사'], ['기타', '여유비']];
const DEFAULT_IN = ['월급', '용돈', '부수입', '환급', '기타 수입'];

function defaultTypes(cats) {
  const byName = Object.fromEntries(cats.map((c) => [c.name, c.id]));
  const typeBudget = { [FIXED_TYPE]: '' };
  const out = DEFAULT_OUT.map(([name, budget], i) => {
    const t = { id: uid(), name, color: PALETTE[i % PALETTE.length] };
    if (byName[budget]) typeBudget[t.id] = byName[budget];
    return t;
  });
  const inc = DEFAULT_IN.map((name) => ({ id: uid(), name, color: 'job' }));
  return { out, inc, typeBudget };
}
function defaults() {
  const categories = DEFAULT_CATS.map(([name, budget]) => ({ id: uid(), name, budget }));
  const t = defaultTypes(categories);
  return {
    v: 2, startDay: 1, categories, fixed: [], entries: [], deleted: {}, setRev: 0,
    outTypes: t.out, inTypes: t.inc, typeBudget: t.typeBudget,
    last: { out: null, in: null }
  };
}

/* ---------- 저장 ---------- */
function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaults();
    return normalize(JSON.parse(raw)) || defaults();
  } catch (e) { return defaults(); }
}
function normalize(d) {
  if (!d || typeof d !== 'object' || !Array.isArray(d.categories) || !Array.isArray(d.entries)) return null;
  const toInt = (n) => Math.max(0, Math.round(Number(n) || 0));
  const isDate = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
  const types = (list, color) => (Array.isArray(list) ? list : []).filter((t) => t && t.id && t.name && t.id !== FIXED_TYPE).map((t, i) => ({
    id: String(t.id), name: String(t.name).slice(0, 12),
    color: PALETTE.includes(t.color) ? t.color : (color || PALETTE[i % PALETTE.length])
  }));
  const categories = d.categories.filter((c) => c && c.id && c.name).map((c) => ({
    id: String(c.id), name: String(c.name).slice(0, 20), budget: toInt(c.budget)
  }));
  let outTypes = types(d.outTypes);
  let inTypes = types(d.inTypes, 'job');
  let typeBudget = d.typeBudget && typeof d.typeBudget === 'object' ? { ...d.typeBudget } : {};
  // 예전 기록(분류가 없던 때)에는 기본 분류를 넣어 줘요
  if (!outTypes.length || !inTypes.length) {
    const t = defaultTypes(categories);
    if (!outTypes.length) { outTypes = t.out; typeBudget = { ...t.typeBudget, ...typeBudget }; }
    if (!inTypes.length) inTypes = t.inc;
  }
  for (const k of Object.keys(typeBudget)) typeBudget[k] = String(typeBudget[k] ?? '');
  if (!(FIXED_TYPE in typeBudget)) typeBudget[FIXED_TYPE] = '';
  return {
    v: 2,
    startDay: Math.min(28, Math.max(1, toInt(d.startDay) || 1)),
    categories,
    fixed: (Array.isArray(d.fixed) ? d.fixed : []).filter((f) => f && f.name).map((f) => {
      const once = f.repeat === 'once' && isDate(f.period);
      return {
        id: String(f.id || uid()), name: String(f.name).slice(0, 30), amount: toInt(f.amount),
        repeat: once ? 'once' : 'monthly', period: once ? f.period : null,
        day: !once && f.day ? Math.min(31, Math.max(1, toInt(f.day))) : null
      };
    }),
    entries: d.entries.filter((e) => e && e.id && isDate(e.date) && toInt(e.amount) > 0).map((e) => ({
      id: String(e.id), kind: e.kind === 'in' ? 'in' : 'out', date: e.date, amount: toInt(e.amount),
      type: String(e.type || ''), typeName: String(e.typeName || ''),
      cat: String(e.cat || ''), catName: String(e.catName || ''),
      fixedId: e.fixedId ? String(e.fixedId) : '',
      memo: String(e.memo || '').slice(0, 100), at: Number(e.at) || 0, u: Number(e.u) || 0
    })).filter((e) => !(d.deleted && d.deleted[e.id])),
    outTypes, inTypes, typeBudget,
    deleted: d.deleted && typeof d.deleted === 'object' ? { ...d.deleted } : {},
    setRev: Number(d.setRev) || 0,
    last: { out: d.last && d.last.out ? String(d.last.out) : null, in: d.last && d.last.in ? String(d.last.in) : null }
  };
}
let data = load();
// silent: 서버에서 받은 걸 저장할 때는 다시 올리지 않아요
function save(silent) {
  try { localStorage.setItem(KEY, JSON.stringify(data)); if (!silent) window.dispatchEvent(new CustomEvent('budget-saved')); }
  catch (e) { const el = document.getElementById('sheet-error'); if (el) el.textContent = '저장하지 못했어요. 브라우저 저장 공간을 확인해 주세요.'; }
}
function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }

/* ---------- 날짜 ---------- */
const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const today = () => { const t = new Date(); return new Date(t.getFullYear(), t.getMonth(), t.getDate()); };
function periodStartOf(date) {
  const s = data.startDay;
  if (date.getDate() >= s) return new Date(date.getFullYear(), date.getMonth(), s);
  return new Date(date.getFullYear(), date.getMonth() - 1, s);
}
function periodOf(start) {
  const end = new Date(start.getFullYear(), start.getMonth() + 1, start.getDate() - 1);
  return { start, end, from: ymd(start), to: ymd(end) };
}
function shiftPeriod(start, n) { return new Date(start.getFullYear(), start.getMonth() + n, data.startDay); }
function periodLabel(p) { return `${p.start.getMonth() + 1}월`; }
function periodRange(p) {
  const y1 = p.start.getFullYear(), y2 = p.end.getFullYear();
  return `${y1}년 ${p.start.getMonth() + 1}월 ${p.start.getDate()}일 ~ ${y2 !== y1 ? y2 + '년 ' : ''}${p.end.getMonth() + 1}월 ${p.end.getDate()}일`;
}
// 고정지출이 이 기간 안에 나가는 날짜 (날짜가 없으면 null)
function fixedDate(f, p) {
  if (!f.day) return null;
  for (let m = 0; m <= 1; m++) {
    const y = p.start.getFullYear(), mo = p.start.getMonth() + m;
    const last = new Date(y, mo + 1, 0).getDate();
    const d = new Date(y, mo, Math.min(f.day, last));
    if (ymd(d) >= p.from && ymd(d) <= p.to) return d;
  }
  return null;
}

/* ---------- 계산 ---------- */
const won = (n) => Math.round(n).toLocaleString('ko-KR');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function entriesIn(p) { return data.entries.filter((e) => e.date >= p.from && e.date <= p.to); }
function catOf(id) { return data.categories.find((c) => c.id === id); }
function outTypesAll() { return [...data.outTypes, { id: FIXED_TYPE, name: '고정지출', color: 'basic' }]; }
function typeOf(id, kind) { return (kind === 'in' ? data.inTypes : outTypesAll()).find((t) => t.id === id); }
function typeLabel(e) {
  const t = typeOf(e.type, e.kind);
  if (t) return { name: t.name, color: t.color };
  if (e.typeName) return { name: e.typeName, color: 'basic' };
  // 분류가 없던 예전 지출은 예산 이름으로 보여 줘요
  const c = catOf(e.cat);
  return { name: e.kind === 'in' ? '수입' : (c ? c.name : (e.catName || '기타')), color: e.kind === 'in' ? 'job' : 'basic' };
}
function catLabel(e) { const c = catOf(e.cat); return c ? c.name : e.catName; }
function fixedIn(p) { return data.fixed.filter((f) => f.repeat === 'monthly' || f.period === p.from); }
function stats(p) {
  const list = entriesIn(p);
  const used = {};   // 예산마다 쓴 돈(지출 - 예산에 더한 수입)
  let spent = 0, spentAll = 0, income = 0, added = 0;
  const byType = {};
  for (const e of list) {
    if (e.kind === 'in') {
      income += e.amount;
      if (e.cat) { added += e.amount; used[e.cat] = (used[e.cat] || 0) - e.amount; }
    } else {
      spentAll += e.amount;
      if (e.cat) { spent += e.amount; used[e.cat] = (used[e.cat] || 0) + e.amount; }
      const t = typeLabel(e);
      byType[t.name] = byType[t.name] || { amount: 0, color: t.color };
      byType[t.name].amount += e.amount;
    }
  }
  const budget = data.categories.reduce((s, c) => s + c.budget, 0);
  return { list, used, spent, spentAll, income, added, budget, left: budget + added - spent, byType };
}
function pct(used, total) {
  if (total <= 0) return used > 0 ? 100 : 0;
  return Math.max(0, Math.round((used / total) * 100));
}

/* ---------- 화면 ---------- */
const app = document.getElementById('app');
let route = 'home';
let viewStart = periodStartOf(today());
let showAllTypes = false;

const cloud = () => window.budgetCloud || { state: 'loading' };
const LOCAL_KEY = 'budget:local'; // 로그인 없이 이 기기에서만 쓰기
function render() {
  route = location.hash === '#list' ? 'list' : location.hash === '#login' ? 'login' : 'home';
  const st = cloud().state;
  if (st === 'signedOut' && !localStorage.getItem(LOCAL_KEY)) route = 'login';
  if (route === 'login' && st === 'signedIn') route = 'home';
  document.querySelector('.tabbar').hidden = route === 'login';
  document.querySelectorAll('.tabbar a').forEach((a) => {
    if (a.dataset.tab === route) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  const typing = document.activeElement && document.activeElement.closest && document.activeElement.closest('#login-form');
  if (route === 'login' && typing) { const err = document.getElementById('login-error'); if (err) err.textContent = cloud().error || ''; return; }
  app.innerHTML = route === 'list' ? renderList() : route === 'login' ? renderLogin() : renderHome();
}

function renderLogin() {
  const c = cloud();
  return `
    <header class="head"><div><p>하루결 계정으로 로그인해요</p><h1>가계부</h1></div></header>
    <form class="card login" id="login-form" novalidate>
      <label class="field"><span>이메일</span><input name="email" type="email" autocomplete="username" inputmode="email" autocapitalize="off" required></label>
      <label class="field"><span>비밀번호</span><input name="password" type="password" autocomplete="current-password" required></label>
      <p id="login-error" class="form-error" aria-live="polite" aria-atomic="true">${esc(c.error || '')}</p>
      <button class="btn primary" type="submit"${c.state === 'loading' ? ' disabled' : ''}>로그인</button>
    </form>
    <p class="muted center">로그인하면 폰·아이패드 어디서든 같은 기록을 볼 수 있어요.</p>
    <button type="button" class="link-btn center" data-action="skip-login">로그인 없이 이 기기에서만 쓰기</button>`;
}

function renderFixed(p, list) {
  const items = fixedIn(p);
  const head = `<div class="row"><h2 id="fx-h">고정지출</h2><button type="button" class="link-btn" data-action="settings" data-focus="fixed">고치기</button></div>`;
  if (!items.length) {
    return `<section class="section" aria-labelledby="fx-h">${head}
      <button type="button" class="empty empty-btn" data-action="settings" data-focus="fixed">월세나 통신비처럼 나가는 돈을 적어 두면<br>여기서 눌러 바로 기록할 수 있어요</button>
    </section>`;
  }
  const total = items.reduce((a, f) => a + f.amount, 0);
  let paidTotal = 0;
  const rows = items.map((f) => ({ f, d: fixedDate(f, p) }))
    .sort((a, b) => (a.d ? a.d.getTime() : Infinity) - (b.d ? b.d.getTime() : Infinity))
    .map(({ f, d }) => {
      const paid = list.find((e) => e.kind === 'out' && e.fixedId === f.id);
      if (paid) paidTotal += paid.amount;
      const when = f.repeat === 'once' ? '이번 달만' : (d ? `매달 ${f.day}일` : '매달');
      return `<button type="button" class="fixed-row${paid ? ' paid' : ''}" data-fixed="${esc(f.id)}" aria-label="${esc(f.name)} ${won(f.amount)}원, ${when}, ${paid ? '기록함, 눌러서 고치기' : '눌러서 기록하기'}">
        <span class="fx-name"><span>${esc(f.name)}</span><small class="num">${paid ? `${ICON.check}${parse(paid.date).getDate()}일에 냄` : when}</small></span>
        <b class="num">${won(f.amount)}원</b>
      </button>`;
    }).join('');
  return `<section class="section" aria-labelledby="fx-h">${head}
    <div class="card cats">
      <div class="fx-sum"><span class="muted">낸 돈 <b class="num">${won(paidTotal)}원</b></span><span class="muted">이번 달 <span class="num">${won(total)}원</span></span></div>
      ${rows}
    </div>
  </section>`;
}

function renderHome() {
  const t = today();
  const p = periodOf(periodStartOf(t));
  const s = stats(p);
  const total = s.budget + s.added;
  const usedPct = pct(s.spent, total);
  const daysLeft = Math.round((p.end - t) / 86400000) + 1;
  const over = s.left < 0;

  let daily = '';
  if (total > 0 && !over) {
    daily = `<p class="daily">남은 <b class="num">${daysLeft}일</b> 동안 하루 <b class="num">${won(Math.floor(s.left / daysLeft))}원</b>씩 쓸 수 있어요</p>`;
  } else if (over) {
    daily = `<p class="daily">예산보다 <b class="num">${won(-s.left)}원</b> 더 썼어요</p>`;
  }

  const cats = data.categories.map((c) => {
    const used = s.used[c.id] || 0;
    const left = c.budget - used;
    const u = pct(used, c.budget);
    return `<div class="cat">
      <div class="row"><span>${esc(c.name)}</span><b class="num${left < 0 ? ' over' : ''}">${left < 0 ? '-' : ''}${won(Math.abs(left))}원</b></div>
      <div class="cat-meter"><div class="bar thin"><i class="${u > 100 ? 'over' : ''}" style="width:${Math.min(100, u)}%"></i></div><span class="pct num">${u}%</span></div>
    </div>`;
  }).join('');

  return `
    <header class="head">
      <div>
        <p>${t.getFullYear()}년 ${t.getMonth() + 1}월 ${t.getDate()}일 ${WEEK[t.getDay()]}</p>
        <h1>이번 달</h1>
      </div>
      <div class="head-actions"><button type="button" class="icon-btn" data-action="settings" aria-label="설정">${ICON.gear}</button></div>
    </header>

    <section class="card summary" aria-labelledby="sum-h">
      <div class="title">
        <h2 id="sum-h">남은 생활비</h2>
        <p class="muted">${esc(periodRange(p))}</p>
      </div>
      <p class="big${over ? ' over' : ''}"><b class="num">${won(Math.abs(s.left))}</b><span>원 ${over ? '넘음' : '남음'}</span></p>
      <div class="bar" role="img" aria-label="예산의 ${usedPct}% 씀"><i class="${usedPct > 100 ? 'over' : ''}" style="width:${Math.min(100, usedPct)}%"></i></div>
      <div class="row muted"><span>쓴 돈 <b class="num">${won(s.spent)}원</b></span><span>예산 <span class="num">${won(total)}원</span></span></div>
      ${daily}
    </section>

    <section class="section" aria-labelledby="cat-h">
      <div class="row"><h2 id="cat-h">예산별 남은 돈</h2><button type="button" class="link-btn" data-action="settings">예산 고치기</button></div>
      ${cats ? `<div class="card cats">${cats}</div>` : `<p class="empty">아직 예산이 없어요.<br>예산 고치기에서 만들어 주세요.</p>`}
    </section>
    ${renderFixed(p, s.list)}`;
}

function renderList() {
  const p = periodOf(viewStart);
  const s = stats(p);
  const isNow = ymd(viewStart) === ymd(periodStartOf(today()));
  const list = s.list.slice().sort((a, b) => (a.date === b.date ? b.at - a.at : a.date < b.date ? 1 : -1));
  const groups = [];
  for (const e of list) {
    const last = groups[groups.length - 1];
    if (last && last.date === e.date) last.items.push(e); else groups.push({ date: e.date, items: [e] });
  }
  const allTypes = Object.entries(s.byType).sort((a, b) => b[1].amount - a[1].amount);
  const types = showAllTypes ? allTypes : allTypes.slice(0, 5);
  const more = allTypes.length > 5 ? `<button type="button" class="link-btn" data-action="toggle-types" aria-expanded="${showAllTypes}">${showAllTypes ? '접기' : `${allTypes.length - 5}개 더 보기`}</button>` : '';
  const typeCard = types.length ? `
    <section class="section" aria-labelledby="ty-h">
      <div class="row"><h2 id="ty-h">어디에 썼나요</h2>${more}</div>
      <div class="card type-grid">${types.map(([name, v]) => `
        <div class="type-row"><span class="chip c-${v.color}">${esc(name)}</span><span class="bar thin" aria-hidden="true"><i style="width:${pct(v.amount, s.spentAll)}%"></i></span><b class="num">${won(v.amount)}원</b></div>`).join('')}
      </div>
    </section>` : '';

  const body = groups.length ? groups.map((g) => {
    const d = parse(g.date);
    const out = g.items.reduce((a, e) => a + (e.kind === 'in' ? 0 : e.amount), 0);
    const inc = g.items.reduce((a, e) => a + (e.kind === 'in' ? e.amount : 0), 0);
    const sum = [inc ? `<span class="inc">+${won(inc)}원</span>` : '', out ? `-${won(out)}원` : ''].filter(Boolean).join(' ');
    return `<section class="day-group" aria-label="${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일">
      <div class="day-head"><span><span class="num">${d.getDate()}일</span> ${WEEK[d.getDay()]}</span><span class="num">${sum}</span></div>
      <div class="card entries">${g.items.map((e) => {
        const t = typeLabel(e);
        const c = catLabel(e);
        const sub = e.kind === 'in' ? (c ? `${c}에 더함` : '') : (c ? `${c}에서` : '');
        return `<button type="button" class="entry" data-entry="${esc(e.id)}" aria-label="${e.kind === 'in' ? '수입' : '지출'} ${esc(t.name)} ${won(e.amount)}원${e.memo ? ', ' + esc(e.memo) : ''} 고치기">
          <span class="chip c-${t.color}">${esc(t.name)}</span>
          <span class="memo"><span class="${e.memo ? '' : 'none'}">${esc(e.memo)}</span>${sub ? `<small>${esc(sub)}</small>` : ''}</span>
          <b class="num${e.kind === 'in' ? ' inc' : ''}">${e.kind === 'in' ? '+' : ''}${won(e.amount)}원</b>
        </button>`;
      }).join('')}</div>
    </section>`;
  }).join('') : `<p class="empty">${isNow ? '아직 적은 내역이 없어요.<br>가운데 + 버튼으로 적어 보세요.' : '이 달에는 적은 내역이 없어요.'}</p>`;

  return `
    <header class="head">
      <div>
        <p>${p.start.getFullYear()}년 가계부</p>
        <h1>${periodLabel(p)}</h1>
      </div>
      <div class="head-actions">
        <button type="button" class="icon-btn" data-action="prev" aria-label="지난달">${ICON.prev}</button>
        <button type="button" class="icon-btn" data-action="next" aria-label="다음 달"${isNow ? ' disabled' : ''}>${ICON.next}</button>
      </div>
    </header>
    <section class="card month-total" aria-label="${esc(periodRange(p))} 수입과 지출">
      <span class="muted">${esc(periodRange(p))}</span>
      <div class="io">
        <div><span class="muted">들어온 돈</span><b class="num inc">${won(s.income)}원</b></div>
        <div><span class="muted">나간 돈</span><b class="num">${won(s.spentAll)}원</b></div>
      </div>
    </section>
    ${typeCard}
    ${body}`;
}

/* ---------- 시트 ---------- */
const sheet = document.getElementById('sheet');
const sheetForm = document.getElementById('sheet-form');
const sheetTitle = document.getElementById('sheet-title');
const sheetBody = document.getElementById('sheet-body');
const sheetError = document.getElementById('sheet-error');
const sheetDelete = document.getElementById('sheet-delete');
let mode = null;
let editing = null;
let pendingImport = null;
let pendingWeple = null;

function openSheet(title, html, m) {
  mode = m;
  sheetTitle.textContent = title;
  sheetBody.innerHTML = html;
  sheetError.textContent = '';
  sheetDelete.hidden = !(m === 'entry' && editing);
  sheetDelete.dataset.armed = '';
  sheetDelete.textContent = '삭제';
  if (!sheet.open) sheet.showModal();
  sheet.scrollTop = 0;
}
function closeSheet() { if (sheet.open) sheet.close(); mode = null; editing = null; }

/* 기록 시트
   opts.keep: 지출/수입을 바꿀 때 이미 적은 금액·날짜·메모를 남겨 둬요
   opts.preset: 고정지출을 눌러 열 때 미리 채울 값 */
function openEntry(id, kind, opts = {}) {
  if (id) editing = data.entries.find((e) => e.id === id) || null;
  const e = editing;
  const pre = opts.preset || null;
  const k = kind || (e ? e.kind : 'out');
  const types = k === 'in' ? data.inTypes : outTypesAll();
  const v = opts.keep || (e ? { amount: won(e.amount), date: e.date, memo: e.memo }
    : pre ? { amount: pre.amount ? won(pre.amount) : '', date: pre.date, memo: pre.memo } : { amount: '', date: ymd(today()), memo: '' });
  const sameKind = e && e.kind === k;
  const selType = sameKind ? e.type : pre ? pre.type : (typeOf(data.last[k], k) ? data.last[k] : (types[0] && types[0].id));
  let typeChips = types.map((t) => `<label><input type="radio" name="type" value="${esc(t.id)}"${t.id === selType ? ' checked' : ''}><span>${esc(t.name)}</span></label>`).join('');
  if (sameKind && e.type && !typeOf(e.type, k)) typeChips += `<label><input type="radio" name="type" value="${esc(e.type)}" checked><span>${esc(e.typeName || '기타')}</span></label>`;

  let selCat;
  if (sameKind) selCat = e.cat;
  else if (k === 'out') {
    const mapped = data.typeBudget[selType];
    selCat = mapped !== undefined && (mapped === '' || catOf(mapped)) ? mapped : ((data.categories[0] && data.categories[0].id) || '');
  } else selCat = '';
  let catChips = data.categories.map((c) => `<label><input type="radio" name="cat" value="${esc(c.id)}"${c.id === selCat ? ' checked' : ''}><span>${esc(c.name)}</span></label>`).join('');
  if (sameKind && e.cat && !catOf(e.cat)) catChips += `<label><input type="radio" name="cat" value="${esc(e.cat)}" checked><span>${esc(e.catName || '기타')}</span></label>`;
  catChips += `<label><input type="radio" name="cat" value=""${selCat ? '' : ' checked'}><span>${k === 'in' ? '더하지 않기' : '빼지 않기'}</span></label>`;
  const fixedId = e ? e.fixedId : (pre ? pre.fixedId : '');

  openSheet(e ? '내역 고치기' : (k === 'in' ? '들어온 돈 적기' : '쓴 돈 적기'), `
    <div class="seg" role="group" aria-label="지출 또는 수입">
      <button type="button" data-action="kind-out" aria-pressed="${k === 'out'}">지출</button>
      <button type="button" data-action="kind-in" aria-pressed="${k === 'in'}">수입</button>
    </div>
    <input type="hidden" name="kind" value="${k}">
    <input type="hidden" name="fixedId" value="${esc(k === 'out' ? fixedId : '')}">
    <label class="field"><span>금액</span>
      <div class="amount-wrap"><input id="f-amount" name="amount" type="text" inputmode="numeric" autocomplete="off" placeholder="0" value="${esc(v.amount)}"><span aria-hidden="true">원</span></div>
    </label>
    <fieldset class="field"><legend>분류</legend><div class="opt-grid">${typeChips}</div></fieldset>
    <fieldset class="field"><legend>${k === 'in' ? '예산에 더할까요' : '어느 예산에서 뺄까요'}</legend><div class="opt-grid" id="cat-chips">${catChips}</div></fieldset>
    <div class="field-row">
      <label class="field"><span>날짜</span><input name="date" type="date" value="${esc(v.date)}"></label>
      <label class="field"><span>메모</span><input name="memo" type="text" maxlength="100" placeholder="선택" value="${esc(v.memo)}"></label>
    </div>`, 'entry');
  if (!e && !opts.keep && !pre) setTimeout(() => document.getElementById('f-amount')?.focus(), 60);
}

function openFixed(id) {
  const p = periodOf(periodStartOf(today()));
  const f = data.fixed.find((x) => x.id === id);
  if (!f) return;
  const paid = entriesIn(p).find((e) => e.kind === 'out' && e.fixedId === f.id);
  editing = null;
  if (paid) { openEntry(paid.id); return; }
  const d = fixedDate(f, p);
  const t = today();
  openEntry(null, 'out', { preset: { amount: f.amount, date: ymd(d && d <= t ? d : t), memo: f.name, type: FIXED_TYPE, fixedId: f.id } });
}

function catRow(c) {
  return `<div class="edit-row" data-id="${c ? esc(c.id) : ''}">
    <input type="text" data-k="name" maxlength="20" placeholder="예산 이름" aria-label="예산 이름" value="${c ? esc(c.name) : ''}">
    <input type="text" data-k="budget" inputmode="numeric" class="num" placeholder="금액(원)" aria-label="한 달 예산" value="${c && c.budget ? won(c.budget) : ''}">
    <button type="button" class="x" data-action="remove-row" aria-label="이 예산 지우기">${ICON.x}</button>
  </div>`;
}
function fixedRow(f) {
  const once = f && f.repeat === 'once';
  return `<div class="fixed-edit" data-id="${f ? esc(f.id) : ''}" data-period="${f && f.period ? esc(f.period) : ''}">
    <div class="edit-row">
      <input type="text" data-k="name" maxlength="30" placeholder="이름" aria-label="고정지출 이름" value="${f ? esc(f.name) : ''}">
      <input type="text" data-k="amount" inputmode="numeric" class="num" placeholder="금액(원)" aria-label="금액" value="${f && f.amount ? won(f.amount) : ''}">
      <button type="button" class="x" data-action="remove-fixed" aria-label="이 고정지출 지우기">${ICON.x}</button>
    </div>
    <div class="fixed-when">
      <div class="seg mini" role="group" aria-label="언제 나가나요">
        <button type="button" data-action="when-monthly" aria-pressed="${!once}">매달</button>
        <button type="button" data-action="when-once" aria-pressed="${once}">이번 달만</button>
      </div>
      <label class="day-in"${once ? ' hidden' : ''}><input type="text" data-k="day" inputmode="numeric" class="num" placeholder="날짜" aria-label="매달 나가는 날 (없으면 비워 두기)" value="${f && f.day ? f.day : ''}">일</label>
    </div>
  </div>`;
}
function typeChipEdit(t) {
  return `<span class="type-edit" data-id="${t ? esc(t.id) : ''}"><input type="text" data-k="name" maxlength="12" placeholder="새 분류" aria-label="분류 이름" value="${t ? esc(t.name) : ''}"><button type="button" class="x" data-action="remove-type" aria-label="이 분류 지우기">${ICON.x}</button></span>`;
}
function openSettings(focus) {
  editing = null;
  const c = cloud();
  const account = c.state === 'signedIn'
    ? `<div class="set-group">
      <h3>계정</h3>
      <div class="account"><span><b>${esc(c.email)}</b><small>${esc(c.sync || '')}</small></span><button type="button" class="btn ghost small" data-action="logout">로그아웃</button></div>
    </div>`
    : `<div class="set-group">
      <h3>계정</h3>
      <p class="help">로그인하지 않아서 이 기기에만 저장돼요.</p>
      <button type="button" class="btn primary small" data-action="go-login">하루결 계정으로 로그인</button>
    </div>`;
  openSheet('설정', `
    ${account}
    <div class="set-group" id="set-budget">
      <h3>예산</h3>
      <p class="help">한 달에 쓸 돈을 나눠 두는 칸이에요. 홈에서 예산마다 남은 돈을 보여 줘요.</p>
      <div class="edit-head" aria-hidden="true"><span>이름</span><span>한 달 예산</span></div>
      <div id="cat-rows" class="set-group">${data.categories.map(catRow).join('')}</div>
      <button type="button" class="add-row" data-action="add-cat">+ 예산 추가</button>
    </div>
    <div class="set-group" id="set-fixed">
      <h3>고정지출</h3>
      <p class="help">매달 나가는 돈이나 이번 달에만 나가는 돈이에요. 날짜는 없어도 돼요. 홈에서 누르면 '고정지출' 분류로 바로 적혀요.</p>
      <div id="fixed-rows" class="set-group">${data.fixed.map(fixedRow).join('')}</div>
      <button type="button" class="add-row" data-action="add-fixed">+ 고정지출 추가</button>
    </div>
    <div class="set-group">
      <h3>지출 분류</h3>
      <p class="help">식사, 쇼핑처럼 어디에 썼는지 고르는 이름이에요. '고정지출' 분류는 늘 있어요.</p>
      <div id="out-types" class="type-edits">${data.outTypes.map(typeChipEdit).join('')}</div>
      <button type="button" class="add-row" data-action="add-type" data-list="out-types">+ 분류 추가</button>
    </div>
    <div class="set-group">
      <h3>수입 분류</h3>
      <div id="in-types" class="type-edits">${data.inTypes.map(typeChipEdit).join('')}</div>
      <button type="button" class="add-row" data-action="add-type" data-list="in-types">+ 분류 추가</button>
    </div>
    <div class="set-group">
      <h3>한 달 시작일</h3>
      <label class="inline-field">매달 <input type="text" inputmode="numeric" id="f-start" class="num" value="${data.startDay}" aria-label="한 달 시작일"> 일부터 (월급날에 맞추면 좋아요)</label>
    </div>
    <div class="set-group" id="set-weple">
      <h3>위플 가계부에서 가져오기</h3>
      <p class="help">위플 가계부에서 내보낸 CSV 파일을 고르면 내역을 이 가계부에 더해요. 지금 기록은 그대로 남고, 같은 파일을 두 번 넣어도 겹치지 않아요.</p>
      <button type="button" class="btn ghost small" data-action="weple">CSV 파일 고르기</button>
      <div id="weple-confirm" class="import-confirm" hidden>
        <p id="weple-msg"></p>
        <button type="button" class="btn primary small" data-action="weple-apply">가져오기</button>
      </div>
    </div>
    <div class="set-group">
      <h3>백업</h3>
      <p class="help">기록은 이 기기의 브라우저에만 있어요. 가끔 파일로 저장해 두세요.</p>
      <div class="backup">
        <button type="button" class="btn ghost small" data-action="export">파일로 저장</button>
        <button type="button" class="btn ghost small" data-action="import">불러오기</button>
      </div>
      <div id="import-confirm" class="import-confirm" hidden>
        <p id="import-msg"></p>
        <button type="button" class="btn primary small" data-action="import-apply">이 파일로 바꾸기</button>
      </div>
    </div>`, 'settings');
  if (focus === 'fixed') {
    const el = document.getElementById('set-fixed');
    if (el) setTimeout(() => el.scrollIntoView({ block: 'start' }), 30);
  }
}

const digits = (s) => Number(String(s).replace(/[^\d]/g, '')) || 0;

function submitEntry() {
  const fd = new FormData(sheetForm);
  const kind = fd.get('kind') === 'in' ? 'in' : 'out';
  const amount = digits(fd.get('amount'));
  const type = String(fd.get('type') || '');
  const cat = String(fd.get('cat') || '');
  const date = String(fd.get('date') || '');
  if (!amount) { sheetError.textContent = '금액을 적어 주세요.'; document.getElementById('f-amount').focus(); return false; }
  if (!type) { sheetError.textContent = '분류를 골라 주세요.'; return false; }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { sheetError.textContent = '날짜를 골라 주세요.'; return false; }
  const t = typeOf(type, kind);
  const c = catOf(cat);
  const memo = String(fd.get('memo') || '').trim().slice(0, 100);
  const fields = {
    kind, amount, date, memo, type, cat,
    fixedId: kind === 'out' ? String(fd.get('fixedId') || '') : '',
    typeName: t ? t.name : (editing ? editing.typeName : ''),
    catName: c ? c.name : (cat && editing ? editing.catName : '')
  };
  if (editing) Object.assign(editing, fields, { u: Date.now() });
  else data.entries.push({ id: uid(), at: Date.now(), u: Date.now(), ...fields });
  if (type !== FIXED_TYPE) data.last[kind] = type;
  if (kind === 'out') data.typeBudget[type] = cat; // 다음에 이 분류를 고르면 같은 예산이 먼저 골라져요
  save();
  return true;
}

function readTypes(listId, old, color) {
  const out = [];
  let i = 0;
  for (const el of sheetBody.querySelectorAll(`#${listId} .type-edit`)) {
    const name = el.querySelector('input').value.trim();
    if (!name) continue;
    const prev = old.find((t) => t.id === el.dataset.id);
    out.push({ id: prev ? prev.id : uid(), name, color: prev ? prev.color : (color || PALETTE[(old.length + i++) % PALETTE.length]) });
  }
  return out;
}

function submitSettings() {
  const cats = [];
  for (const row of sheetBody.querySelectorAll('#cat-rows .edit-row')) {
    const name = row.querySelector('[data-k=name]').value.trim();
    const budget = digits(row.querySelector('[data-k=budget]').value);
    if (!name && !budget) continue;
    if (!name) { sheetError.textContent = '이름이 빈 예산이 있어요.'; row.querySelector('[data-k=name]').focus(); return false; }
    const old = catOf(row.dataset.id);
    cats.push({ id: old ? old.id : uid(), name, budget });
  }
  const fixed = [];
  const nowPeriod = periodOf(periodStartOf(today())).from;
  for (const box of sheetBody.querySelectorAll('#fixed-rows .fixed-edit')) {
    const name = box.querySelector('[data-k=name]').value.trim();
    const amount = digits(box.querySelector('[data-k=amount]').value);
    const once = box.querySelector('[data-action=when-once]').getAttribute('aria-pressed') === 'true';
    const dayRaw = digits(box.querySelector('[data-k=day]').value);
    if (!name && !amount) continue;
    if (!name) { sheetError.textContent = '이름이 빈 고정지출이 있어요.'; box.querySelector('[data-k=name]').focus(); return false; }
    if (!once && dayRaw && (dayRaw < 1 || dayRaw > 31)) { sheetError.textContent = '나가는 날은 1일에서 31일 사이로 적어 주세요.'; return false; }
    fixed.push({
      id: box.dataset.id || uid(), name, amount,
      repeat: once ? 'once' : 'monthly',
      period: once ? (box.dataset.period || nowPeriod) : null,
      day: once ? null : (dayRaw || null)
    });
  }
  const outTypes = readTypes('out-types', data.outTypes);
  const inTypes = readTypes('in-types', data.inTypes, 'job');
  if (!outTypes.length) { sheetError.textContent = '지출 분류가 하나는 있어야 해요.'; return false; }
  if (!inTypes.length) { sheetError.textContent = '수입 분류가 하나는 있어야 해요.'; return false; }
  const start = digits(document.getElementById('f-start').value);
  if (start < 1 || start > 28) { sheetError.textContent = '시작일은 1일에서 28일 사이로 적어 주세요.'; document.getElementById('f-start').focus(); return false; }
  // 지운 예산·분류의 내역은 이름을 남겨 두고 그대로 보여 줘요
  for (const e of data.entries) {
    const c = catOf(e.cat); if (c) e.catName = c.name;
    const t = typeOf(e.type, e.kind); if (t) e.typeName = t.name;
  }
  data.categories = cats;
  data.outTypes = outTypes;
  data.inTypes = inTypes;
  for (const k of Object.keys(data.typeBudget)) {
    const known = k === FIXED_TYPE || outTypes.some((t) => t.id === k);
    const v = data.typeBudget[k];
    if (!known || (v && !cats.some((c) => c.id === v))) delete data.typeBudget[k];
  }
  if (!(FIXED_TYPE in data.typeBudget)) data.typeBudget[FIXED_TYPE] = '';
  data.fixed = fixed;
  data.setRev = Date.now();
  if (data.startDay !== start) { data.startDay = start; viewStart = periodStartOf(today()); }
  save();
  return true;
}

/* ---------- 이벤트 ---------- */
sheetForm.addEventListener('submit', (ev) => {
  ev.preventDefault();
  const ok = mode === 'entry' ? submitEntry() : mode === 'settings' ? submitSettings() : true;
  if (ok) { closeSheet(); render(); }
});
// 지우기는 한 번 더 눌러야 해요 (브라우저 확인 창 없이)
sheetDelete.addEventListener('click', () => {
  if (!editing) return;
  if (sheetDelete.dataset.armed !== '1') {
    sheetDelete.dataset.armed = '1';
    sheetDelete.textContent = '한 번 더 누르면 지워요';
    return;
  }
  data.deleted[editing.id] = Date.now();
  data.entries = data.entries.filter((e) => e !== editing);
  save(); closeSheet(); render();
});
sheet.addEventListener('click', (ev) => {
  if (ev.target === sheet) { closeSheet(); return; }
  if (ev.target.closest('[data-close]')) { closeSheet(); return; }
  const btn = ev.target.closest('[data-action]');
  if (!btn) return;
  const a = btn.dataset.action;
  if (a === 'kind-out' || a === 'kind-in') {
    const k = a === 'kind-in' ? 'in' : 'out';
    if (sheetForm.elements.kind.value === k) return;
    const keep = { amount: sheetForm.elements.amount.value, date: sheetForm.elements.date.value, memo: sheetForm.elements.memo.value };
    openEntry(null, k, { keep });
  }
  else if (a === 'when-monthly' || a === 'when-once') {
    const box = btn.closest('.fixed-edit');
    const once = a === 'when-once';
    box.querySelector('[data-action=when-monthly]').setAttribute('aria-pressed', String(!once));
    box.querySelector('[data-action=when-once]').setAttribute('aria-pressed', String(once));
    box.querySelector('.day-in').hidden = once;
  }
  else if (a === 'add-cat') { document.getElementById('cat-rows').insertAdjacentHTML('beforeend', catRow(null)); document.querySelector('#cat-rows .edit-row:last-child input').focus(); }
  else if (a === 'add-fixed') { const list = document.getElementById('fixed-rows'); list.insertAdjacentHTML('beforeend', fixedRow(null)); list.lastElementChild.querySelector('input').focus(); }
  else if (a === 'add-type') { const list = document.getElementById(btn.dataset.list); list.insertAdjacentHTML('beforeend', typeChipEdit(null)); list.lastElementChild.querySelector('input').focus(); }
  else if (a === 'remove-row') { btn.closest('.edit-row').remove(); }
  else if (a === 'remove-fixed') { btn.closest('.fixed-edit').remove(); }
  else if (a === 'remove-type') { btn.closest('.type-edit').remove(); }
  else if (a === 'export') { exportData(); }
  else if (a === 'go-login') { localStorage.removeItem(LOCAL_KEY); closeSheet(); location.hash = '#login'; render(); }
  else if (a === 'logout') {
    if (btn.dataset.armed !== '1') { btn.dataset.armed = '1'; btn.textContent = '한 번 더 누르면 로그아웃'; return; }
    localStorage.removeItem(LOCAL_KEY); closeSheet(); cloud().signOut && cloud().signOut();
  }
  else if (a === 'import') { document.getElementById('import-file').click(); }
  else if (a === 'weple') { document.getElementById('weple-file').click(); }
  else if (a === 'weple-apply' && pendingWeple) {
    const n = applyWeple(pendingWeple); pendingWeple = null; save(); closeSheet(); location.hash = '#list'; render();
    showToast(`내역 ${n}개를 가져왔어요`);
  }
  else if (a === 'import-apply' && pendingImport) {
    data = pendingImport; pendingImport = null; data.setRev = Date.now(); for (const e of data.entries) e.u = Date.now(); save(); closeSheet(); viewStart = periodStartOf(today()); render();
  }
});
sheet.addEventListener('close', () => { mode = null; editing = null; pendingImport = null; pendingWeple = null; });
// 지출 분류를 고르면 그 분류에 늘 쓰던 예산이 먼저 골라져요
sheet.addEventListener('change', (ev) => {
  const el = ev.target;
  if (mode !== 'entry' || el.name !== 'type' || sheetForm.elements.kind.value !== 'out') return;
  const cat = data.typeBudget[el.value];
  if (cat === undefined) return;
  const r = Array.from(sheetBody.querySelectorAll('#cat-chips input')).find((i) => i.value === cat);
  if (r) r.checked = true;
});
// 금액 칸은 적는 대로 쉼표를 넣어요
sheet.addEventListener('input', (ev) => {
  const el = ev.target;
  if (el.id === 'f-amount' || el.dataset.k === 'budget' || el.dataset.k === 'amount') {
    const n = digits(el.value);
    el.value = n ? won(n) : '';
  }
  if (sheetError.textContent) sheetError.textContent = '';
});

app.addEventListener('click', (ev) => {
  const entry = ev.target.closest('[data-entry]');
  if (entry) { editing = null; openEntry(entry.dataset.entry); return; }
  const fx = ev.target.closest('[data-fixed]');
  if (fx) { openFixed(fx.dataset.fixed); return; }
  const btn = ev.target.closest('[data-action]');
  if (!btn) return;
  const a = btn.dataset.action;
  if (a === 'settings') openSettings(btn.dataset.focus);
  else if (a === 'skip-login') { localStorage.setItem(LOCAL_KEY, '1'); location.hash = '#home'; render(); }
  else if (a === 'toggle-types') { showAllTypes = !showAllTypes; render(); }
  else if (a === 'prev') { viewStart = shiftPeriod(viewStart, -1); render(); }
  else if (a === 'next') { viewStart = shiftPeriod(viewStart, 1); render(); }
});
document.getElementById('add-btn').addEventListener('click', () => { editing = null; openEntry(null, 'out'); });
window.addEventListener('hashchange', () => { if (location.hash === '#list') viewStart = periodStartOf(today()); render(); window.scrollTo(0, 0); });
window.addEventListener('storage', (ev) => { if (ev.key === KEY) { data = load(); render(); } });
app.addEventListener('submit', (ev) => {
  if (ev.target.id !== 'login-form') return;
  ev.preventDefault();
  const f = ev.target;
  const email = f.email.value.trim(), password = f.password.value;
  const err = document.getElementById('login-error');
  if (!email || !password) { err.textContent = '이메일과 비밀번호를 적어 주세요.'; return; }
  if (!window.budgetCloud) { err.textContent = '로그인 기능을 불러오지 못했어요. 인터넷 연결을 확인해 주세요.'; return; }
  const b = f.querySelector('button[type=submit]'); b.disabled = true; b.textContent = '로그인 중…';
  cloud().signIn(email, password).then((ok) => {
    if (ok) { location.hash = '#home'; document.activeElement && document.activeElement.blur && document.activeElement.blur(); render(); }
    else { b.disabled = false; b.textContent = '로그인'; err.textContent = cloud().error || '로그인하지 못했어요.'; }
  });
});
window.addEventListener('budget-cloud', () => { if (!sheet.open) render(); else if (mode === 'settings') { const el = sheetBody.querySelector('.account small'); if (el) el.textContent = cloud().sync || ''; } });

/* ---------- 동기화용 ---------- */
// 서버 기록과 이 기기 기록 합치기: 내역은 더 나중에 고친 쪽, 지운 내역은 지운 채로, 설정은 더 나중에 고친 쪽
function mergeData(remote, local) {
  const r = normalize(remote) || defaults(), l = normalize(local) || defaults();
  const deleted = { ...r.deleted, ...l.deleted };
  const map = new Map();
  r.entries.forEach((e) => map.set(e.id, e));
  l.entries.forEach((e) => { const x = map.get(e.id); if (!x || (e.u || 0) >= (x.u || 0)) map.set(e.id, e); });
  const base = (l.setRev || 0) >= (r.setRev || 0) ? l : r;
  return {
    ...base,
    entries: [...map.values()].filter((e) => !deleted[e.id]),
    deleted,
    last: l.last,
    setRev: Math.max(l.setRev || 0, r.setRev || 0)
  };
}
window.budgetApp = {
  get: () => JSON.parse(JSON.stringify(data)),
  replace: (next) => { const n = normalize(next); if (!n) return; data = n; save(true); if (!sheet.open) render(); },
  merge: mergeData
};
document.addEventListener('visibilitychange', () => { if (!document.hidden) render(); });

/* ---------- 백업 ---------- */
function exportData() {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = `gagyebu-backup-${ymd(today())}.json`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
document.getElementById('import-file').addEventListener('change', async (ev) => {
  const file = ev.target.files[0];
  ev.target.value = '';
  if (!file) return;
  try {
    const next = normalize(JSON.parse(await file.text()));
    if (!next) throw new Error('bad');
    pendingImport = next;
    const box = document.getElementById('import-confirm');
    if (!box) return;
    document.getElementById('import-msg').textContent = `이 파일에는 내역 ${next.entries.length}개가 있어요. 바꾸면 지금 기록은 이 파일 내용으로 바뀌어요.`;
    box.hidden = false;
    box.querySelector('button').focus();
  } catch (e) {
    sheetError.textContent = '이 파일은 불러올 수 없어요. 가계부에서 저장한 백업 파일인지 확인해 주세요.';
  }
});

/* ---------- 위플 가계부 CSV 가져오기 ----------
   열: 사용자, 거래일, 수입/지출, 금액, 분류, 하위 분류, 내역, 지불, 카드, 메모
   - 분류는 이름이 같은 분류에 넣고, 없으면 새로 만들어요.
   - 예산에서는 빼지 않아요(예산 칸은 '빼지 않기'). 필요하면 내역을 눌러 바꿔요.
   - 내역과 메모는 메모 칸에 '내역 · 메모'로 합쳐요. 지불 수단은 가져오지 않아요. */
function parseCSV(text) {
  const rows = []; let row = []; let cell = ''; let q = false;
  text = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
      else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); cell = ''; rows.push(row); row = [];
    } else cell += ch;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}
function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }
function readWeple(text) {
  const rows = parseCSV(text);
  if (!rows.length) return null;
  const h = rows[0].map((c) => c.trim());
  const col = (name) => h.indexOf(name);
  const C = { date: col('거래일'), kind: col('수입/지출'), amount: col('금액'), type: col('분류'), sub: col('하위 분류'), what: col('내역'), memo: col('메모') };
  if (C.date < 0 || C.kind < 0 || C.amount < 0) return null;
  const seen = {};
  const items = [];
  let skipped = 0;
  for (const r of rows.slice(1)) {
    const get = (i) => (i >= 0 && r[i] != null ? String(r[i]).trim() : '');
    let date = get(C.date).replace(/[./]/g, '-').slice(0, 10);
    const m = date.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (m) date = `${m[1]}-${pad(m[2])}-${pad(m[3])}`;
    const amount = digits(get(C.amount));
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !amount) { skipped++; continue; }
    const kind = get(C.kind).includes('수입') ? 'in' : 'out';
    const typeName = (get(C.type) || '기타').slice(0, 12);
    const memo = [get(C.what), get(C.memo).replace(/\s*\n\s*/g, ' ')].filter(Boolean).join(' · ').slice(0, 100);
    const key = [date, kind, amount, typeName, get(C.what), get(C.memo)].join('|');
    seen[key] = (seen[key] || 0) + 1;
    items.push({ id: 'w' + hashStr(key + '#' + seen[key]), date, kind, amount, typeName, memo });
  }
  if (!items.length) return null;
  return { items, skipped };
}
function findType(kind, name) { return (kind === 'in' ? data.inTypes : outTypesAll()).find((t) => t.name === name); }
function summarizeWeple(w) {
  const have = new Set(data.entries.map((e) => e.id));
  const fresh = w.items.filter((x) => !have.has(x.id));
  const outN = fresh.filter((x) => x.kind === 'out').length;
  const newTypes = new Set(fresh.filter((x) => !findType(x.kind, x.typeName)).map((x) => x.kind + ':' + x.typeName));
  const dates = fresh.map((x) => x.date).sort();
  return { fresh, outN, inN: fresh.length - outN, newTypes: newTypes.size, dup: w.items.length - fresh.length, from: dates[0], to: dates[dates.length - 1] };
}
function applyWeple(w) {
  const s = summarizeWeple(w);
  let i = 0;
  for (const x of s.fresh) {
    let t = findType(x.kind, x.typeName);
    if (!t) {
      t = { id: uid() + (i++), name: x.typeName, color: x.kind === 'in' ? 'job' : PALETTE[data.outTypes.length % PALETTE.length] };
      (x.kind === 'in' ? data.inTypes : data.outTypes).push(t);
    }
    data.entries.push({ id: x.id, kind: x.kind, date: x.date, amount: x.amount, type: t.id, typeName: t.name, cat: '', catName: '', fixedId: '', memo: x.memo, at: 0, u: Date.now() });
  }
  data.setRev = Date.now();
  return s.fresh.length;
}
const shortDate = (s) => { const d = parse(s); return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일`; };
document.getElementById('weple-file').addEventListener('change', async (ev) => {
  const file = ev.target.files[0];
  ev.target.value = '';
  if (!file) return;
  const box = document.getElementById('weple-confirm');
  const msg = document.getElementById('weple-msg');
  try {
    const w = readWeple(await file.text());
    if (!w) throw new Error('bad');
    const s = summarizeWeple(w);
    if (!box) return;
    if (!s.fresh.length) {
      pendingWeple = null;
      msg.textContent = `이 파일의 내역 ${w.items.length}개는 이미 다 들어 있어요.`;
      box.hidden = false; box.querySelector('button').hidden = true;
      return;
    }
    pendingWeple = w;
    const parts = [`${shortDate(s.from)}부터 ${shortDate(s.to)}까지 지출 ${s.outN}개, 수입 ${s.inN}개를 가져와요.`];
    if (s.newTypes) parts.push(`위플에서 쓰던 분류 ${s.newTypes}개가 새로 생겨요.`);
    if (s.dup) parts.push(`이미 들어 있는 ${s.dup}개는 건너뛰어요.`);
    if (w.skipped) parts.push(`날짜나 금액을 읽지 못한 ${w.skipped}줄은 빼요.`);
    parts.push('예산에서는 빼지 않고 기록만 남겨요.');
    msg.textContent = parts.join(' ');
    box.hidden = false; box.querySelector('button').hidden = false;
    box.querySelector('button').focus();
  } catch (e) {
    pendingWeple = null;
    sheetError.textContent = '이 파일은 읽을 수 없어요. 위플 가계부에서 내보낸 CSV 파일인지 확인해 주세요.';
  }
});

/* ---------- 알림 ---------- */
let toastTimer = null;
function showToast(text) {
  let el = document.getElementById('toast');
  if (!el) { el = document.createElement('div'); el.id = 'toast'; el.className = 'toast'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
  el.textContent = text; el.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.hidden = true; }, 3000);
}

render();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
