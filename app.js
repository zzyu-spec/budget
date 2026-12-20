'use strict';
/* 가계부 · 월급날 예산을 나눠 두고 남은 돈을 보는 방식
   - 지출은 분류(식사, 쇼핑 등)를 고르고, 어느 예산에서 뺄지 골라요.
   - 수입도 적을 수 있고, 원하면 예산에 더할 수 있어요.
   - 지출은 매달 반복할 수 있어요. 반복 지출은 홈의 고정지출에 모이고, 그날이 되면 저절로 적혀요.
   기록은 이 기기의 브라우저(localStorage)에만 저장돼요. */

const KEY = 'gagyebu.v1';
const PALETTE = ['red', 'coral', 'amber', 'gold', 'olive', 'leaf', 'job', 'club', 'sky', 'lecture', 'indigo', 'otk', 'plum', 'meet', 'pink', 'mocha', 'slate', 'basic']; // 고를 수 있는 18색
// 처음 넣는 색 순서 (회색 빼고 17색). 앞 11개는 예전과 같아요
const AUTO = ['meet', 'lecture', 'job', 'amber', 'otk', 'club', 'coral', 'sky', 'olive', 'plum', 'mocha', 'red', 'indigo', 'leaf', 'pink', 'gold', 'slate'];
const autoColor = (i) => AUTO[((i % AUTO.length) + AUTO.length) % AUTO.length];
// 아직 안 쓴 색을 먼저 골라요 (다 썼으면 순서대로)
function freeColor(used, start = 0) {
  for (let k = 0; k < AUTO.length; k++) { const c = autoColor(start + k); if (!used.has(c)) return c; }
  return autoColor(start + used.size);
}
const COLOR_SET = 3; // 1: 카테고리마다 색, 2·3: 한 목록 안에서 색이 겹치지 않게, 회색 고정지출에도 색 (혜준 님 2026-12-21)
const WEEK = ['일요일', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일'];
const BASE_TYPE = '기타'; // 지울 수 없는 기본 카테고리
const FIXED_TYPE = 'fixed'; // 늘 있는 '고정지출' 지출 분류
const EVERY_MAX = 36; // 반복 주기: 1이면 매달, 12면 매년, 그 밖은 사용자화(N달마다)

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
// 혜준 님이 정한 지출 분류 (2026-12-20). '고정지출'은 따로 늘 있어요.
const DEFAULT_OUT = [['식사', '식비'], ['간식', '식비'], ['장보기', '식비'], ['생활용품', '생필품'], ['쇼핑', '여유비'], ['교통', '여유비'], ['서비스', '여유비'], ['선물·경조', '경조사'], ['여가', '여유비'], ['교육', '여유비'], ['의료·건강', '여유비'], ['커미션', '여유비'], ['게임', '여유비'], ['기타', '여유비']];
const TYPE_SET = 3; // 2: 지출 분류 새 목록, 3: 수입 분류 새 목록
// 예전 분류 → 새 분류 (위플에서 가져온 이름 포함)
const OUT_ALIAS = {
  '식사': '식사', '식비': '식사', '술': '식사',
  '카페·간식': '간식', '간식': '간식',
  '장보기': '장보기', '생활용품': '생활용품',
  '쇼핑': '쇼핑', '미용': '쇼핑',
  '교통': '교통', '교통비': '교통',
  '서비스': '서비스', 'Structured': '서비스',
  '선물·경조': '선물·경조', '선물': '선물·경조', '경조사': '선물·경조',
  '여가': '여가', '여가/취미': '여가', '모임': '여가', '동아리': '여가', '언림': '여가',
  '교육': '교육', '의료·건강': '의료·건강', '의료/건강': '의료·건강',
  '커미션': '커미션', '게임': '게임', '기타': '기타', '기본': '기타', '후원': '기타'
};
// 분류 이름(과 메모)으로 새 분류 이름 고르기. Apple은 메모를 보고 기기면 쇼핑, 나머지는 서비스
function mapOutName(name, memo) {
  const n = String(name || '').trim();
  if (n === 'Apple') return /맥북|아이폰|아이패드|에어팟|애플워치|macbook|iphone|ipad|airpods/i.test(String(memo || '')) ? '쇼핑' : '서비스';
  return OUT_ALIAS[n] || 'out:' + n;
}
const typeIdFor = (name) => 't2-' + hashStr(name);
// 혜준 님이 정한 수입 분류 (2026-12-20)
const DEFAULT_IN = ['월급', '알바', '용돈', '커미션', '환급', '기타'];
const IN_ALIAS = {
  '월급': '월급', '알바': '알바', '용돈': '용돈', '커미션': '커미션',
  '환급': '환급', '교통비': '환급', '기타': '기타', '기타 수입': '기타', '부수입': '기타', '이월': '기타'
};
const inTypeIdFor = (name) => 'i3-' + hashStr(name);

function defaultTypes(cats) {
  const byName = Object.fromEntries(cats.map((c) => [c.name, c.id]));
  const typeBudget = { [FIXED_TYPE]: '' };
  const out = DEFAULT_OUT.map(([name, budget], i) => {
    const t = { id: typeIdFor(name), name, color: autoColor(i) };
    if (byName[budget]) typeBudget[t.id] = byName[budget];
    return t;
  });
  const inc = DEFAULT_IN.map((name, i) => ({ id: inTypeIdFor(name), name, color: autoColor(i + 2) }));
  return { out, inc, typeBudget };
}
function defaults() {
  const categories = DEFAULT_CATS.map(([name, budget]) => ({ id: uid(), name, budget }));
  const t = defaultTypes(categories);
  return {
    v: 2, typeSet: TYPE_SET, nameSet: 1, paySet: 1, startDay: 1, categories, fixed: [], entries: [], deleted: {}, setRev: 0,
    outTypes: t.out, inTypes: t.inc, typeBudget: t.typeBudget,
    pays: [],
    last: { out: null, in: null, payOut: '', payIn: '' }
  };
}

/* ---------- 날짜 도우미 (불러오기 전에 필요해요) ---------- */
const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const today = () => { const t = new Date(); return new Date(t.getFullYear(), t.getMonth(), t.getDate()); };

/* ---------- 저장 ---------- */
function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return normalize(defaults());
    return normalize(JSON.parse(raw)) || defaults();
  } catch (e) { return defaults(); }
}
function normalize(d) { const n = normalizeBase(d); return n ? migrateColors(migratePays(migrateNames(migrateTypes(n)))) : n; }
/* 카테고리·결제수단에 한 번, 순서대로 서로 다른 색을 넣어요 (회색으로 보이는 게 없게). 어느 기기에서 해도 같게 */
function migrateColors(d) {
  if ((d.colorSet || 0) >= COLOR_SET) return d;
  if ((d.colorSet || 0) >= 1) return dedupeColors(d);
  const all = [...d.outTypes];
  let at = d.fixedIndex;
  if (!(at >= 0 && at <= all.length)) { const h = all.findIndex((t) => t.name === '의료·건강'); at = h < 0 ? all.length : h + 1; }
  all.splice(at, 0, null);
  let fixedColor = 'basic';
  const outTypes = [];
  all.forEach((t, i) => { if (t) outTypes.push({ ...t, color: autoColor(i) }); else fixedColor = autoColor(i); });
  const inTypes = d.inTypes.map((t, i) => ({ ...t, color: autoColor(i + 2) }));
  const pays = d.pays.map((x, i) => ({ ...x, color: autoColor(i + 1) }));
  return dedupeColors({ ...d, colorSet: 1, outTypes, inTypes, pays, fixedColor });
}
/* 한 목록(지출 카테고리·수입 카테고리·결제수단) 안에서 같은 색이 두 번 나오면, 뒤쪽 것을 안 쓴 색으로 바꿔요.
   먼저 나온 색(직접 고른 색 포함)은 그대로 둬요 */
function dedupeColors(d) {
  let changed = false;
  const fix = (items, start) => { const used = new Set(); return items.map((t) => { if (!t) return t; let c = t.color; if (!PALETTE.includes(c) || used.has(c)) { c = freeColor(used, start); changed = true; } used.add(c); return c === t.color ? t : { ...t, color: c }; }); };
  const all = [...d.outTypes];
  let at = d.fixedIndex;
  if (!(at >= 0 && at <= all.length)) { const h = all.findIndex((t) => t.name === '의료·건강'); at = h < 0 ? all.length : h + 1; }
  all.splice(at, 0, { id: FIXED_TYPE, color: d.fixedColor === 'basic' ? '' : d.fixedColor }); // 회색은 예전 기본값이라 새 색을 넣어요
  const outAll = fix(all, 0);
  const fixed = outAll.find((t) => t.id === FIXED_TYPE);
  const outTypes = outAll.filter((t) => t.id !== FIXED_TYPE);
  const inTypes = fix(d.inTypes, 2), pays = fix(d.pays, 1);
  return { ...d, colorSet: COLOR_SET, outTypes, inTypes, pays, fixedColor: fixed.color, setRev: changed ? Math.max(d.setRev || 0, Date.now()) : d.setRev };
}
/* 위플에서 가져온 기록(id가 w로 시작)은 다 체크카드로 (혜준 님 2026-12-20). 한 번만, 어느 기기에서 해도 같게 */
function migratePays(d) {
  if ((d.paySet || 0) >= 1) return d;
  const id = 'p1-' + hashStr('체크카드');
  const pays = d.pays.some((x) => x.id === id) ? d.pays : [...d.pays, { id, name: '체크카드' }];
  let hit = 0;
  const entries = d.entries.map((e) => (e.id[0] === 'w' && !e.pay ? (hit++, { ...e, pay: id, payName: '체크카드' }) : e));
  return { ...d, paySet: 1, pays: hit ? pays : d.pays, entries, setRev: hit ? Math.max(d.setRev || 0, Date.now()) : d.setRev };
}
/* 예전에는 이름 칸이 없어서 메모에 이름을 적었어요 (위플에서 온 건 '내역 · 메모').
   한 번만 ' · ' 앞은 이름으로, 뒤는 메모로 나눠요. */
function migrateNames(d) {
  if ((d.nameSet || 0) >= 1) return d;
  const entries = d.entries.map((e) => {
    if (e.name || !e.memo) return e;
    const i = e.memo.indexOf(' · ');
    return i < 0 ? { ...e, name: e.memo.slice(0, 40), memo: '' } : { ...e, name: e.memo.slice(0, i).slice(0, 40), memo: e.memo.slice(i + 3) };
  });
  return { ...d, entries, nameSet: 1 };
}
function normalizeBase(d) {
  if (!d || typeof d !== 'object' || !Array.isArray(d.categories) || !Array.isArray(d.entries)) return null;
  const toInt = (n) => Math.max(0, Math.round(Number(n) || 0));
  const isDate = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
  const types = (list, color) => (Array.isArray(list) ? list : []).filter((t) => t && t.id && t.name && t.id !== FIXED_TYPE).map((t, i) => ({
    id: String(t.id), name: String(t.name).slice(0, 12),
    color: PALETTE.includes(t.color) ? t.color : (color || autoColor(i))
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
    typeSet: Number(d.typeSet) || 0, nameSet: Number(d.nameSet) || 0, paySet: Number(d.paySet) || 0, colorSet: Number(d.colorSet) || 0,
    fixedColor: PALETTE.includes(d.fixedColor) ? d.fixedColor : 'basic', // '고정지출' 카테고리 색
    startDay: 1, // 한 달은 늘 1일부터 (혜준 님 2026-12-20)
    categories,
    // 반복 지출 (고정지출). start·end는 'YYYY-MM', 그 사이 달마다 day일에 저절로 적혀요
    fixed: (Array.isArray(d.fixed) ? d.fixed : []).filter((f) => f && f.name).map((f) => {
      const ym = (x) => (typeof x === 'string' && /^\d{4}-\d{2}$/.test(x) ? x : null);
      let start = ym(f.start), end = ym(f.end);
      if (f.repeat === 'once' && isDate(f.period)) { start = end = f.period.slice(0, 7); } // 예전 '이번 달만'
      if (!start) start = ymd(today()).slice(0, 7);
      if (end && end < start) end = start;
      return {
        id: String(f.id || uid()), name: String(f.name).slice(0, 30), amount: toInt(f.amount),
        day: f.day ? Math.min(31, Math.max(1, toInt(f.day))) : 1,
        every: Math.min(EVERY_MAX, Math.max(1, Math.round(Number(f.every) || 1))), // 몇 달마다 (12면 매년)
        start, end, type: f.type ? String(f.type) : FIXED_TYPE, cat: f.cat ? String(f.cat) : '', pay: f.pay ? String(f.pay) : ''
      };
    }),
    entries: d.entries.filter((e) => e && e.id && isDate(e.date) && toInt(e.amount) > 0).map((e) => ({
      id: String(e.id), kind: e.kind === 'in' ? 'in' : 'out', date: e.date, amount: toInt(e.amount),
      type: String(e.type || ''), typeName: String(e.typeName || ''),
      cat: String(e.cat || ''), catName: String(e.catName || ''),
      fixedId: e.fixedId ? String(e.fixedId) : '',
      pay: String(e.pay || ''), payName: String(e.payName || ''),
      name: String(e.name || '').slice(0, 40), memo: String(e.memo || '').slice(0, 100), at: Number(e.at) || 0, u: Number(e.u) || 0
    })).filter((e) => !(d.deleted && d.deleted[e.id])),
    outTypes, inTypes, typeBudget,
    fixedIndex: Number.isInteger(d.fixedIndex) ? d.fixedIndex : -1, // '고정지출' 분류 자리 (-1이면 의료·건강 다음)
    deleted: d.deleted && typeof d.deleted === 'object' ? { ...d.deleted } : {},
    setRev: Number(d.setRev) || 0,
    // 결제수단: 혜준 님이 직접 만드는 카드·통장 이름
    pays: (Array.isArray(d.pays) ? d.pays : []).filter((x) => x && x.id && x.name).map((x, i) => ({ id: String(x.id), name: String(x.name).slice(0, 20), color: PALETTE.includes(x.color) ? x.color : autoColor(i) })),
    last: { out: d.last && d.last.out ? String(d.last.out) : null, in: d.last && d.last.in ? String(d.last.in) : null,
      payOut: d.last && d.last.payOut ? String(d.last.payOut) : '', payIn: d.last && d.last.payIn ? String(d.last.payIn) : '' }
  };
}
let data = load();
// 분류를 새 목록으로 바꾼 직후면 바로 저장해 둬요
try { const raw = JSON.parse(localStorage.getItem(KEY) || 'null'); if (raw && ((raw.typeSet || 0) < TYPE_SET || (raw.nameSet || 0) < 1 || (raw.paySet || 0) < 1 || (raw.colorSet || 0) < COLOR_SET)) save(true); } catch (e) { /* 그냥 둬요 */ }
// silent: 서버에서 받은 걸 저장할 때는 다시 올리지 않아요
function save(silent) {
  try { localStorage.setItem(KEY, JSON.stringify(data)); if (!silent) window.dispatchEvent(new CustomEvent('budget-saved')); }
  catch (e) { const el = document.getElementById('sheet-error'); if (el) el.textContent = '저장에 실패했습니다. 브라우저 저장 공간을 확인해 주세요.'; }
}
function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }

/* ---------- 날짜 ---------- */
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
/* ---------- 계산 ---------- */
const won = (n) => Math.round(n).toLocaleString('ko-KR');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function entriesIn(p) { return data.entries.filter((e) => e.date >= p.from && e.date <= p.to); }
function catOf(id) { return data.categories.find((c) => c.id === id); }
function payOf(id) { return id ? data.pays.find((x) => x.id === id) : null; }
function payColor(e) { const x = payOf(e.pay); return x ? x.color : 'basic'; }
function payLabel(e) { const x = payOf(e.pay); return x ? x.name : (e.pay ? e.payName : ''); }
// '고정지출'은 의료·건강 다음에 보여요 (혜준 님이 말한 순서)
function outTypesAll() {
  const list = [...data.outTypes];
  let i = data.fixedIndex;
  if (!(i >= 0 && i <= list.length)) { const h = list.findIndex((t) => t.name === '의료·건강'); i = h < 0 ? list.length : h + 1; }
  list.splice(i, 0, { id: FIXED_TYPE, name: '고정지출', color: data.fixedColor || 'basic' });
  return list;
}
/* 분류를 새 목록으로 한 번 바꿔요. 어느 기기에서 해도 같은 결과가 나오게 분류 id를 이름으로 만들어요.
   지출은 목록에 없는 분류를 '기타'로, 수입도 목록에 없는 분류를 '기타'로 옮겨요. */
function migrateTypes(d) {
  const from = d.typeSet || 0;
  if (from >= TYPE_SET) return d;
  if (from < 2) d = migrateOut(d);
  if (from < 3) d = migrateIn(d);
  return { ...d, typeSet: TYPE_SET, setRev: Math.max(d.setRev || 0, Date.now()) };
}
function migrateOut(d) {
  const byName = Object.fromEntries(d.categories.map((c) => [c.name, c.id]));
  const oldTypes = new Map(d.outTypes.map((t) => [t.id, t]));
  const outTypes = DEFAULT_OUT.map(([name], i) => {
    const same = d.outTypes.find((t) => t.name === name);
    return { id: typeIdFor(name), name, color: same ? same.color : autoColor(i) };
  });
  const idOf = Object.fromEntries(outTypes.map((t) => [t.name, t.id]));
  const target = (name, memo) => { const m = mapOutName(name, memo); return idOf[m] ? m : '기타'; };
  // 분류마다 쓰던 예산은 옮겨 가요 (먼저 나온 것), 없으면 기본 예산
  const typeBudget = { [FIXED_TYPE]: d.typeBudget[FIXED_TYPE] ?? '' };
  for (const t of d.outTypes) {
    const n = target(t.name, '');
    const v = d.typeBudget[t.id];
    if (v !== undefined && !(idOf[n] in typeBudget)) typeBudget[idOf[n]] = v;
  }
  for (const [name, budget] of DEFAULT_OUT) if (!(idOf[name] in typeBudget) && byName[budget]) typeBudget[idOf[name]] = byName[budget];
  const entries = d.entries.map((e) => {
    if (e.kind !== 'out' || e.type === FIXED_TYPE) return e;
    const old = oldTypes.get(e.type);
    const name = old ? old.name : e.typeName;
    if (!name && !old) return e;
    const n = target(name, e.memo);
    return { ...e, type: idOf[n], typeName: n };
  });
  const lastOld = d.last && d.last.out ? oldTypes.get(d.last.out) : null;
  return {
    ...d, outTypes, typeBudget, entries,
    last: { ...d.last, out: lastOld ? idOf[target(lastOld.name, '')] : (d.last && d.last.out) }
  };
}
function migrateIn(d) {
  const oldTypes = new Map(d.inTypes.map((t) => [t.id, t]));
  const inTypes = DEFAULT_IN.map((name, i) => ({ id: inTypeIdFor(name), name, color: autoColor(i + 2) }));
  const idOf = Object.fromEntries(inTypes.map((t) => [t.name, t.id]));
  const target = (name) => IN_ALIAS[String(name || '').trim()] || '기타';
  const entries = d.entries.map((e) => {
    if (e.kind !== 'in') return e;
    const old = oldTypes.get(e.type);
    const name = old ? old.name : e.typeName;
    if (!name && !old) return e;
    const n = target(name);
    return { ...e, type: idOf[n], typeName: n };
  });
  const lastOld = d.last && d.last.in ? oldTypes.get(d.last.in) : null;
  return { ...d, inTypes, entries, last: { ...d.last, in: lastOld ? idOf[target(lastOld.name)] : (d.last && d.last.in) } };
}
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
const monthOf = (p) => p.from.slice(0, 7);
const addMonths = (m, n) => { const [y, mo] = m.split('-').map(Number); const t = y * 12 + (mo - 1) + n; return `${Math.floor(t / 12)}-${pad((t % 12) + 1)}`; };
const monthsBetween = (a, b) => { const [y1, m1] = a.split('-').map(Number), [y2, m2] = b.split('-').map(Number); return (y2 - y1) * 12 + (m2 - m1); };
const everyLabel = (n) => (n === 12 ? '매년' : n === 1 ? '매월' : `${n}개월마다`);
// '매달 20일', '3달마다 20일', '매년 3월 20일'
// 주기 고르기: 매달 / 매년 / 사용자화(직접 적는 N달마다)
function cycleSelect(n) {
  const kind = n === 1 ? '1' : n === 12 ? '12' : 'custom';
  return `<label class="field"><span>주기</span><select name="every">
      <option value="1"${kind === '1' ? ' selected' : ''}>매월</option>
      <option value="12"${kind === '12' ? ' selected' : ''}>매년</option>
      <option value="custom"${kind === 'custom' ? ' selected' : ''}>사용자화</option>
    </select></label>`;
}
function cycleCustom(n) {
  const on = n !== 1 && n !== 12;
  return `<label class="field every-n"${on ? '' : ' hidden'}><span>반복 주기 <small>1~${EVERY_MAX}개월</small></span><div class="amount-wrap day"><input name="everyN" type="text" inputmode="numeric" maxlength="2" placeholder="3" value="${on ? n : ''}"><span aria-hidden="true">개월</span></div></label>`;
}
function readEvery(fd) {
  const v = String(fd.get('every') || '1');
  if (v !== 'custom') return v === '12' ? 12 : 1;
  const n = digits(fd.get('everyN'));
  if (n < 1 || n > EVERY_MAX) { sheetError.textContent = `반복 주기는 1~${EVERY_MAX}개월 사이로 입력해 주세요.`; return 0; }
  return n;
}
function cycleText(f) { return f.every === 12 ? `매년 ${monthName(f.start)} ${f.day}일` : `${everyLabel(f.every)} ${f.day}일`; }
const monthName = (m) => `${Number(m.slice(5))}월`;
function fixedIn(p) { const m = monthOf(p); return data.fixed.filter((f) => f.start <= m && (!f.end || m <= f.end) && monthsBetween(f.start, m) % (f.every || 1) === 0); }
function dayIn(m, day) { const [y, mo] = m.split('-').map(Number); return new Date(y, mo - 1, Math.min(day || 1, new Date(y, mo, 0).getDate())); }
/* 반복 지출: 시작한 달부터 오늘까지, 그날이 지났는데 아직 안 적힌 달이 있으면 적어 둬요.
   id를 반복 id + 달로 만들어서 두 기기가 같이 적어도 하나로 합쳐져요. u는 1이라 손으로 고친 쪽이 늘 이겨요. */
function ensureRepeats() {
  const t = today(), nowM = ymd(t).slice(0, 7);
  let added = 0;
  for (const f of data.fixed) {
    if (!f.amount) continue; // 금액이 미정이면 직접 적을 때까지 기다려요
    const last = f.end && f.end < nowM ? f.end : nowM;
    let m = f.start;
    for (let i = 0; m <= last && i < 120; i++, m = addMonths(m, f.every || 1)) {
      const d = dayIn(m, f.day);
      if (d > t) continue;
      const id = `r-${f.id}-${m}`;
      if (data.deleted[id] || data.entries.some((e) => e.fixedId === f.id && e.date.slice(0, 7) === m)) continue;
      const tp = typeOf(f.type, 'out') ? f.type : FIXED_TYPE;
      const c = catOf(f.cat);
      data.entries.push({
        id, kind: 'out', date: ymd(d), amount: f.amount, name: f.name, memo: '', type: tp, typeName: typeOf(tp, 'out').name,
        cat: c ? c.id : '', catName: c ? c.name : '', pay: payOf(f.pay) ? f.pay : '', payName: payOf(f.pay) ? payOf(f.pay).name : '', fixedId: f.id, at: d.getTime(), u: 1
      });
      added++;
    }
  }
  if (added) save();
}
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
let dayFilter = null; // 달력에서 고른 날 'YYYY-MM-DD'
let statKind = 'out'; // 통계: out(지출 분류) / in(수입 분류) / pay(결제수단)
let typeFilter = null; // 가계부 탭에서 고른 지출 분류 이름 (null이면 다 보기)

const cloud = () => window.budgetCloud || { state: 'loading' };
const LOCAL_KEY = 'budget:local'; // 로그인 없이 사용
function render() {
  route = location.hash === '#list' ? 'list' : location.hash === '#stats' ? 'stats' : location.hash === '#login' ? 'login' : 'home';
  const st = cloud().state;
  if (st === 'signedOut' && !localStorage.getItem(LOCAL_KEY)) route = 'login';
  if (route === 'login' && st === 'signedIn') route = 'home';
  document.querySelector('.tabbar').hidden = route === 'login';
  document.querySelectorAll('.tabbar a').forEach((a) => {
    if (a.dataset.tab === route) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  const typing = document.activeElement && document.activeElement.closest && document.activeElement.closest('#login-form');
  if (route === 'login' && typing) { const err = document.getElementById('login-error'); if (err) err.textContent = cloud().error || ''; return; }
  if (route !== 'login') ensureRepeats();
  app.innerHTML = route === 'list' ? renderList() : route === 'stats' ? renderStats() : route === 'login' ? renderLogin() : renderHome();
}

function renderLogin() {
  const c = cloud();
  return `
    <header class="head"><div><p>하루결 계정 로그인</p><h1>가계부</h1></div></header>
    <form class="card login" id="login-form" novalidate>
      <label class="field"><span>이메일</span><input name="email" type="email" autocomplete="username" inputmode="email" autocapitalize="off" required></label>
      <label class="field"><span>비밀번호</span><input name="password" type="password" autocomplete="current-password" required></label>
      <p id="login-error" class="form-error" aria-live="polite" aria-atomic="true">${esc(c.error || '')}</p>
      <button class="btn primary" type="submit"${c.state === 'loading' ? ' disabled' : ''}>로그인</button>
    </form>
    <button type="button" class="link-btn center" data-action="skip-login">로그인 없이 사용</button>`;
}

function renderFixed(p, list) {
  const items = fixedIn(p);
  const head = `<div class="row"><h2 id="fx-h">고정지출</h2><button type="button" class="link-btn" data-action="add-repeat">추가</button></div>`;
  if (!items.length) {
    return `<section class="section" aria-labelledby="fx-h">${head}
      <button type="button" class="empty empty-btn" data-action="add-repeat">등록된 고정지출이 없습니다.</button>
    </section>`;
  }
  const m = monthOf(p);
  let paidTotal = 0, total = 0, unknown = 0;
  const rows = items.map((f) => ({ f, d: dayIn(m, f.day) }))
    .sort((a, b) => a.d - b.d)
    .map(({ f, d }) => {
      const paid = list.find((e) => e.kind === 'out' && e.fixedId === f.id);
      const amt = paid ? paid.amount : f.amount;
      if (paid) paidTotal += paid.amount;
      if (amt) total += amt; else unknown++;
      const until = f.end ? ` · ${monthName(f.end)}까지` : '';
      const note = paid ? `${ICON.check}${parse(paid.date).getDate()}일 결제${until}` : `${cycleText(f)}${until}`;
      const money = amt ? `${won(amt)}원` : '?원';
      return `<button type="button" class="fixed-row${paid ? ' paid' : ''}" data-fixed="${esc(f.id)}" aria-label="${esc(f.name)} ${amt ? money : '금액 미정'}, ${paid ? '결제 완료' : cycleText(f)}${until ? ', ' + monthName(f.end) + '까지' : ''}, 눌러서 편집">
        <span class="fx-name"><span>${esc(f.name)}</span><small class="num">${note}</small></span>
        <b class="num${amt ? '' : ' tbd'}">${money}</b>
      </button>`;
    }).join('');
  return `<section class="section" aria-labelledby="fx-h">${head}
    <div class="card cats">
      <div class="fx-sum"><span class="muted">결제 <b class="num">${won(paidTotal)}원</b></span><span class="muted">${esc(periodLabel(p))} 합계 <span class="num">${won(total)}원</span>${unknown ? ` <span class="num">+ ?원 ${unknown}건</span>` : ''}</span></div>
      ${rows}
    </div>
  </section>`;
}

function renderHome() {
  const t = today();
  const p = periodOf(viewStart);
  const isNow = ymd(viewStart) === ymd(periodStartOf(t));
  const isPast = p.end < t;
  const s = stats(p);
  const total = s.budget + s.added;
  const usedPct = pct(s.spent, total);
  const daysLeft = Math.round((p.end - t) / 86400000) + 1;
  const over = s.left < 0;

  let daily = '';
  if (over) {
    daily = `<p class="daily row"><span>예산 초과</span><b class="num">${won(-s.left)}원</b></p>`;
  } else if (total > 0 && isNow) {
    daily = `<p class="daily row"><span>일일 사용 가능 금액 <small class="num">남은 ${daysLeft}일</small></span><b class="num">${won(Math.floor(s.left / daysLeft))}원</b></p>`;
  } else if (total > 0 && isPast) {
    daily = `<p class="daily row"><span>최종 잔액</span><b class="num">${won(s.left)}원</b></p>`;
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
        ${isNow ? `<p>${t.getFullYear()}년 ${t.getMonth() + 1}월 ${t.getDate()}일 ${WEEK[t.getDay()]}</p>`
          : `<p>${p.start.getFullYear()}년 <button type="button" class="back-now" data-action="this-month">이번 달</button></p>`}
        <h1>${periodLabel(p)}</h1>
      </div>
      <div class="head-actions">
        <button type="button" class="icon-btn" data-action="prev" aria-label="지난달">${ICON.prev}</button>
        <button type="button" class="icon-btn" data-action="next" aria-label="다음 달">${ICON.next}</button>
      </div>
    </header>

    <section class="card summary" aria-labelledby="sum-h">
      <div class="title">
        <h2 id="sum-h">남은 예산</h2>
        <p class="muted">${esc(periodRange(p))}</p>
      </div>
      <p class="big${over ? ' over' : ''}"><b class="num">${won(Math.abs(s.left))}</b><span>원 ${over ? '초과' : '남음'}</span></p>
      <div class="bar" role="img" aria-label="예산의 ${usedPct}% 씀"><i class="${usedPct > 100 ? 'over' : ''}" style="width:${Math.min(100, usedPct)}%"></i></div>
      <div class="row muted"><span>지출 <b class="num">${won(s.spent)}원</b></span><span>예산 <span class="num">${won(total)}원</span></span></div>
      ${daily}
    </section>

    <section class="section" aria-labelledby="cat-h">
      <div class="row"><h2 id="cat-h">예산별 잔액</h2><button type="button" class="link-btn" data-action="settings" data-page="budget">예산 편집</button></div>
      ${cats ? `<div class="card cats">${cats}</div>` : `<p class="empty">등록된 예산이 없습니다.</p>`}
    </section>
    ${renderFixed(p, s.list)}`;
}

// 결제수단별로 나간 돈. 결제수단을 하나도 안 만들었으면 안 보여요
function payBreakdown(list) {
  if (!data.pays.length) return '';
  const by = new Map();
  for (const e of list) { if (e.kind !== 'out') continue; const n = payLabel(e) || '미지정'; by.set(n, (by.get(n) || 0) + e.amount); }
  if (!by.size) return '';
  const order = [...data.pays.map((x) => x.name).filter((n) => by.has(n)), ...[...by.keys()].filter((n) => !data.pays.some((x) => x.name === n))];
  return `<div class="pay-sum" aria-label="결제수단별 지출">${order.map((n) => `<div class="row"><span class="muted">${esc(n)}</span><span class="num">${won(by.get(n))}원</span></div>`).join('')}</div>`;
}
/* 달력: 날마다 들어온 돈(초록)과 나간 돈(빨강). 분류를 고르면 그 분류만 더해요 */
function renderCalendar(p, list) {
  const sum = {};
  for (const e of list) { const d = sum[e.date] || (sum[e.date] = { in: 0, out: 0 }); d[e.kind === 'in' ? 'in' : 'out'] += e.amount; }
  const t = ymd(today());
  const first = p.start, lead = first.getDay();
  const days = p.end.getDate();
  const cells = [];
  for (let i = 0; i < lead; i++) { const d = new Date(first.getFullYear(), first.getMonth(), i - lead + 1); cells.push(`<span class="cal-day out-month" aria-hidden="true"><span class="cal-n">${d.getDate()}</span></span>`); }
  for (let n = 1; n <= days; n++) {
    const d = new Date(first.getFullYear(), first.getMonth(), n), key = ymd(d), v = sum[key];
    const wd = d.getDay();
    const fmt = (x) => { const w = won(x); return `<span class="cal-v">${w}</span>`; };
    const label = `${n}일${v && v.in ? `, 수입 ${won(v.in)}원` : ''}${v && v.out ? `, 지출 ${won(v.out)}원` : ''}`;
    cells.push(`<button type="button" class="cal-day${wd === 0 ? ' sun' : wd === 6 ? ' sat' : ''}${key === t ? ' today' : ''}${key === dayFilter ? ' on' : ''}" data-action="pick-day" data-day="${key}" aria-pressed="${key === dayFilter}" aria-label="${label}">
      <span class="cal-n num">${n}</span>${v && v.in ? `<span class="num inc${won(v.in).length >= 8 ? ' long' : ''}">${fmt(v.in)}</span>` : ''}${v && v.out ? `<span class="num out${won(v.out).length >= 8 ? ' long' : ''}">${fmt(v.out)}</span>` : ''}</button>`);
  }
  const tail = (7 - (cells.length % 7)) % 7;
  for (let i = 1; i <= tail; i++) cells.push(`<span class="cal-day out-month" aria-hidden="true"><span class="cal-n">${i}</span></span>`);
  return `<section class="card cal" aria-label="${esc(periodLabel(p))} 달력">
    <div class="cal-week" aria-hidden="true"><span class="sun">일</span><span>월</span><span>화</span><span>수</span><span>목</span><span>금</span><span class="sat">토</span></div>
    <div class="cal-grid">${cells.join('')}</div>
  </section>`;
}

// 날마다 묶은 기록 목록 (가계부·통계 탭이 같이 써요)
function renderGroups(list, emptyHtml) {
  const groups = [];
  for (const e of list.slice().sort((a, b) => (a.date === b.date ? b.at - a.at : a.date < b.date ? 1 : -1))) {
    const last = groups[groups.length - 1];
    if (last && last.date === e.date) last.items.push(e); else groups.push({ date: e.date, items: [e] });
  }
  if (!groups.length) return emptyHtml;
  return groups.map((g) => {
    const d = parse(g.date);
    const out = g.items.reduce((a, e) => a + (e.kind === 'in' ? 0 : e.amount), 0);
    const inc = g.items.reduce((a, e) => a + (e.kind === 'in' ? e.amount : 0), 0);
    const sum = [inc ? `<span class="inc">+${won(inc)}원</span>` : '', out ? `-${won(out)}원` : ''].filter(Boolean).join(' ');
    return `<section class="day-group" aria-label="${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일">
      <div class="day-head"><span><span class="num">${d.getDate()}일</span> ${WEEK[d.getDay()]}</span><span class="num">${sum}</span></div>
      <div class="card entries">${g.items.map((e) => {
        const t = typeLabel(e);
        const c = catLabel(e);
        const sub = e.kind === 'in' ? (c ? `${c}에 추가` : '') : (c ? `${c}에서` : '');
        const title = e.name || e.memo || t.name;
        const small = [e.name ? e.memo : '', payLabel(e), sub].filter(Boolean).join(' · ');
        return `<button type="button" class="entry" data-entry="${esc(e.id)}" aria-label="${e.kind === 'in' ? '수입' : '지출'} ${esc(t.name)} ${esc(title)} ${won(e.amount)}원${small ? ', ' + esc(small) : ''} 편집">
          <span class="chip c-${t.color}">${esc(t.name)}</span>
          <span class="memo"><span>${esc(title)}</span>${small ? `<small>${esc(small)}</small>` : ''}</span>
          <b class="num${e.kind === 'in' ? ' inc' : ''}">${e.kind === 'in' ? '+' : ''}${won(e.amount)}원</b>
        </button>`;
      }).join('')}</div>
    </section>`;
  }).join('');
}
function monthHead(p, isNow, title) {
  return `<header class="head">
      <div>
        ${isNow ? `<p>${p.start.getFullYear()}년 ${title}</p>` : `<p>${p.start.getFullYear()}년 <button type="button" class="back-now" data-action="this-month">이번 달</button></p>`}
        <h1>${periodLabel(p)}</h1>
      </div>
      <div class="head-actions">
        <button type="button" class="icon-btn" data-action="prev" aria-label="지난달">${ICON.prev}</button>
        <button type="button" class="icon-btn" data-action="next" aria-label="다음 달">${ICON.next}</button>
      </div>
    </header>`;
}

function renderList() {
  const p = periodOf(viewStart);
  const s = stats(p);
  const isNow = ymd(viewStart) === ymd(periodStartOf(today()));
  if (dayFilter && (dayFilter < p.from || dayFilter > p.to)) dayFilter = null;
  const list = dayFilter ? s.list.filter((e) => e.date === dayFilter) : s.list;
  const empty = dayFilter ? `<p class="empty">해당 날짜의 내역이 없습니다.</p>`
    : `<p class="empty">${isNow ? '내역이 없습니다.' : '이 달의 내역이 없습니다.'}</p>`;
  return `
    ${monthHead(p, isNow, '가계부')}
    <section class="card month-total" aria-label="${esc(periodRange(p))} 수입과 지출">
      <span class="muted">${esc(periodRange(p))}</span>
      <div class="io">
        <div><span class="muted">수입</span><b class="num inc">${won(s.income)}원</b></div>
        <div><span class="muted">지출</span><b class="num out">${won(s.spentAll)}원</b></div>
      </div>
      ${payBreakdown(s.list)}
      <div class="row muted net"><span>수입 - 지출</span><b class="num">${s.income - s.spentAll < 0 ? '-' : ''}${won(Math.abs(s.income - s.spentAll))}원</b></div>
    </section>
    ${renderCalendar(p, s.list)}
    ${dayFilter ? `<div class="filter-bar"><div class="filter-chips"><button type="button" class="filter-chip" data-action="day-clear" aria-label="${parse(dayFilter).getDate()}일 필터 해제">${parse(dayFilter).getMonth() + 1}월 ${parse(dayFilter).getDate()}일${ICON.x}</button></div><span class="muted num">${won(list.reduce((a, e) => a + (e.kind === 'in' ? 0 : e.amount), 0))}원 · ${list.length}건</span></div>` : ''}
    ${renderGroups(list, empty)}`;
}

/* 통계: 지출 분류 / 수입 분류 / 결제수단을 원형 그래프로 */
function ringSvg(parts, total, label) {
  const R = 70, C = 2 * Math.PI * R;
  let at = 0;
  const gap = parts.length > 1 ? 2.5 : 0;
  const arcs = parts.map((x, i) => {
    const len = total ? (x.amount / total) * C : 0;
    const seg = `<circle cx="90" cy="90" r="${R}" class="ring-seg" style="stroke:var(--${x.color}-dot)" stroke-dasharray="${Math.max(0, len - gap)} ${C}" stroke-dashoffset="${-at}"/>`;
    at += len; return seg;
  }).join('');
  return `<div class="ring-wrap"><svg viewBox="0 0 180 180" class="ring" role="img" aria-label="${esc(label)} 원형 그래프">
      <circle cx="90" cy="90" r="${R}" class="ring-bg"/>
      <g transform="rotate(-90 90 90)">${arcs}</g>
    </svg>
    <div class="ring-center"><span class="muted">${esc(label)}</span><b class="num">${won(total)}원</b></div></div>`;
}
function renderStats() {
  const p = periodOf(viewStart);
  const s = stats(p);
  const isNow = ymd(viewStart) === ymd(periodStartOf(today()));
  const kind = statKind;
  const pick = kind === 'in' ? s.list.filter((e) => e.kind === 'in') : s.list.filter((e) => e.kind === 'out');
  const keyOf = (e) => (kind === 'pay' ? (payLabel(e) || '미지정') : typeLabel(e).name);
  const by = new Map();
  for (const e of pick) { const k = keyOf(e); const v = by.get(k) || { amount: 0, n: 0, color: kind === 'pay' ? payColor(e) : typeLabel(e).color }; v.amount += e.amount; v.n++; by.set(k, v); }
  const rows = [...by.entries()].map(([name, v]) => ({ name, ...v })).sort((a, b) => b.amount - a.amount);
  const total = rows.reduce((a, r) => a + r.amount, 0);
  const parts = rows.map((r) => ({ color: r.color, amount: r.amount })); // 카테고리마다 고른 색
  if (typeFilter && !by.has(typeFilter)) typeFilter = null;
  const label = kind === 'in' ? '수입' : '지출';
  const title = kind === 'in' ? '수입 내역' : kind === 'pay' ? '결제수단별 지출' : '지출 내역';
  const seg = `<div class="seg three" role="group" aria-label="통계 종류">
      <button type="button" data-action="stat-kind" data-kind="out" aria-pressed="${kind === 'out'}">지출</button>
      <button type="button" data-action="stat-kind" data-kind="in" aria-pressed="${kind === 'in'}">수입</button>
      <button type="button" data-action="stat-kind" data-kind="pay" aria-pressed="${kind === 'pay'}">결제수단</button>
    </div>`;
  const listRows = rows.map((r) => {
    const pc = total ? ((r.amount / total) * 100).toFixed(1) : '0.0';
    return `<button type="button" class="stat-row${typeFilter === r.name ? ' on' : ''}" data-action="filter-type" data-name="${esc(r.name)}" aria-pressed="${typeFilter === r.name}" aria-label="${esc(r.name)} ${won(r.amount)}원 ${pc}퍼센트, 눌러서 ${typeFilter === r.name ? '전체 보기' : '이 항목만 보기'}">
      <i class="dot" style="background:var(--${r.color}-dot)"></i><span class="stat-name">${esc(r.name)}</span><span class="muted num">${pc}%</span><b class="num">${won(r.amount)}원</b></button>`;
  }).join('');
  const shown = typeFilter ? pick.filter((e) => keyOf(e) === typeFilter) : [];
  return `
    ${monthHead(p, isNow, '통계')}
    ${seg}
    ${rows.length ? `<section class="card stat-card" aria-labelledby="st-h">
      <h2 id="st-h" class="stat-title">${title}</h2>
      ${ringSvg(parts, total, label)}
      <div class="stat-list">${listRows}</div>
    </section>` : `<p class="empty">이 달의 ${kind === 'in' ? '수입' : '지출'} 내역이 없습니다.</p>`}
    ${typeFilter ? `<div class="filter-bar"><div class="filter-chips"><button type="button" class="filter-chip" data-action="filter-clear" aria-label="${esc(typeFilter)}필터 해제">${esc(typeFilter)}${ICON.x}</button></div><span class="muted num">${won(shown.reduce((a, e) => a + e.amount, 0))}원 · ${shown.length}건</span></div>
      ${renderGroups(shown, '')}` : ''}`;
}

/* ---------- 시트 ---------- */
const sheet = document.getElementById('sheet');
const sheetForm = document.getElementById('sheet-form');
const sheetTitle = document.getElementById('sheet-title');
const sheetBody = document.getElementById('sheet-body');
const sheetError = document.getElementById('sheet-error');
const sheetDelete = document.getElementById('sheet-delete');
const sheetBack = document.getElementById('sheet-back');
const sheetActions = sheet.querySelector('.sheet-actions');
let settingsPage = null;
let mode = null;
let editing = null;
let editingRule = null; // 고치는 반복 지출
let repKeep = null;
let pendingImport = null;

function openSheet(title, html, m, opt = {}) {
  if (mode !== 'entry' || m !== 'entry') repKeep = null;
  mode = m;
  settingsPage = opt.page || null;
  sheetBack.hidden = !opt.back;
  sheetActions.hidden = !!opt.noActions;
  sheetTitle.textContent = title;
  sheetBody.innerHTML = html;
  sheetError.textContent = '';
  sheetDelete.hidden = !((m === 'entry' && editing) || (m === 'rule' && editingRule));
  sheetDelete.dataset.armed = '';
  sheetDelete.textContent = '삭제';
  if (!sheet.open) sheet.showModal();
  sheet.scrollTop = 0;
}
function closeSheet() { if (sheet.open) sheet.close(); mode = null; editing = null; editingRule = null; }

/* 기록 시트
   opts.keep: 지출/수입을 바꿀 때 이미 적은 금액·날짜·메모를 남겨 둬요
   opts.preset: 고정지출을 눌러 열 때 미리 채울 값 */
function openEntry(id, kind, opts = {}) {
  if (id) editing = data.entries.find((e) => e.id === id) || null;
  const e = editing;
  const pre = opts.preset || null;
  const k = kind || (e ? e.kind : 'out');
  const types = k === 'in' ? data.inTypes : outTypesAll();
  const v = opts.keep || (e ? { amount: won(e.amount), date: e.date, name: e.name || '', memo: e.memo }
    : pre ? { amount: pre.amount ? won(pre.amount) : '', date: pre.date, name: pre.name || '', memo: pre.memo || '' } : { amount: '', date: ymd(today()), name: '', memo: '' });
  const sameKind = e && e.kind === k;
  const selType = sameKind ? e.type : pre ? pre.type : (typeOf(data.last[k], k) ? data.last[k] : (types[0] && types[0].id));
  let typeChips = types.map((t) => `<label><input type="radio" name="type" value="${esc(t.id)}"${t.id === selType ? ' checked' : ''}><span><i class="cdot c-${t.color}"></i>${esc(t.name)}</span></label>`).join('');
  if (sameKind && e.type && !typeOf(e.type, k)) typeChips += `<label><input type="radio" name="type" value="${esc(e.type)}" checked><span>${esc(e.typeName || '기타')}</span></label>`;

  let selCat;
  if (sameKind) selCat = e.cat;
  else if (k === 'out' && pre && pre.cat !== undefined) selCat = catOf(pre.cat) ? pre.cat : '';
  else if (k === 'out') {
    const mapped = data.typeBudget[selType];
    selCat = mapped !== undefined && (mapped === '' || catOf(mapped)) ? mapped : ((data.categories[0] && data.categories[0].id) || '');
  } else selCat = '';
  let catChips = data.categories.map((c) => `<label><input type="radio" name="cat" value="${esc(c.id)}"${c.id === selCat ? ' checked' : ''}><span>${esc(c.name)}</span></label>`).join('');
  if (sameKind && e.cat && !catOf(e.cat)) catChips += `<label><input type="radio" name="cat" value="${esc(e.cat)}" checked><span>${esc(e.catName || '기타')}</span></label>`;
  catChips += `<label><input type="radio" name="cat" value=""${selCat ? '' : ' checked'}><span>선택 안 함</span></label>`;
  const lastPay = k === 'in' ? data.last.payIn : data.last.payOut;
  const selPay = opts.keep && opts.keep.pay !== undefined ? opts.keep.pay : sameKind ? e.pay : pre && pre.pay !== undefined ? pre.pay : (payOf(lastPay) ? lastPay : '');
  const payExtra = sameKind && e.pay && !payOf(e.pay) ? `<label><input type="radio" name="pay" value="${esc(e.pay)}" checked><span>${esc(e.payName || '삭제된 결제수단')}</span></label>` : '';
  const fixedId = e ? e.fixedId : (pre ? pre.fixedId : '');
  const rule = fixedId ? data.fixed.find((f) => f.id === fixedId) : null;
  const repLocked = selType === FIXED_TYPE; // 고정지출은 늘 반복이에요
  const repOn = repLocked || !!(opts.keep ? opts.keep.repeat : (pre && pre.repeat));
  const keepEvery = opts.keep && Number(opts.keep.every) > 0 ? Number(opts.keep.every) : 1;
  const repeatHtml = k !== 'out' ? '' : rule
    ? `<p class="rep-note">${cycleText(rule)} <button type="button" class="link-btn inline" data-action="open-rule" data-id="${esc(rule.id)}">반복 편집</button></p>`
    : `<div class="field rep${repLocked ? ' locked' : ''}">
        <span>반복</span>
        <div class="seg mini" role="group" aria-label="반복">
          <button type="button" data-action="rep-off" aria-pressed="${!repOn}">안 함</button>
          <button type="button" data-action="rep-on" aria-pressed="${repOn}">반복</button>
        </div>
        <input type="hidden" name="repeat" value="${repOn ? '1' : ''}">
        <div class="rep-more"${repOn ? '' : ' hidden'}>
          <div class="field-row">
            ${cycleSelect(keepEvery)}
            <label class="field"><span>종료 월 <small>선택</small></span><input name="end" type="month" value="${esc(opts.keep ? opts.keep.end || '' : '')}"></label>
          </div>
          ${cycleCustom(keepEvery)}
        </div>
      </div>`;

  openSheet(e ? '내역 편집' : (k === 'in' ? '수입 기록' : '지출 기록'), `
    <div class="seg" role="group" aria-label="구분">
      <button type="button" data-action="kind-out" aria-pressed="${k === 'out'}">지출</button>
      <button type="button" data-action="kind-in" aria-pressed="${k === 'in'}">수입</button>
    </div>
    <input type="hidden" name="kind" value="${k}">
    <input type="hidden" name="fixedId" value="${esc(k === 'out' && rule ? fixedId : '')}">
    <div class="field-row name-amt">
      <label class="field"><span>${k === 'in' ? '수입명' : '지출명'}</span><input name="name" type="text" maxlength="40" autocomplete="off" placeholder="${k === 'in' ? '예: 12월 월급' : '예: 점심'}" value="${esc(v.name || '')}"></label>
      <label class="field"><span>금액</span>
        <div class="amount-wrap"><input id="f-amount" name="amount" type="text" inputmode="numeric" autocomplete="off" placeholder="0" value="${esc(v.amount)}"><span aria-hidden="true">원</span></div>
      </label>
    </div>
    <fieldset class="field"><legend>카테고리</legend><div class="opt-grid">${typeChips}</div></fieldset>
    <fieldset class="field"><legend>예산</legend><div class="opt-grid" id="cat-chips">${catChips}</div></fieldset>
    <fieldset class="field"><legend>${k === 'in' ? '입금 수단' : '결제수단'}</legend>${payChips(selPay, payExtra)}</fieldset>
    <div class="field-row">
      <label class="field"><span>날짜</span><input name="date" type="date" value="${esc(v.date)}"></label>
      <label class="field"><span>메모</span><input name="memo" type="text" maxlength="100" placeholder="선택" value="${esc(v.memo)}"></label>
    </div>
    ${repeatHtml}`, 'entry');
  if (!e && !opts.keep && !pre) setTimeout(() => document.getElementById('f-amount')?.focus(), 60);
}

// 반복 지출 고치기: 금액·분류·예산·날짜·이름·끝나는 달
function openRule(id) {
  const f = data.fixed.find((x) => x.id === id);
  if (!f) return;
  editing = null; editingRule = f;
  const types = outTypesAll();
  const selType = typeOf(f.type, 'out') ? f.type : FIXED_TYPE;
  const typeChips = types.map((t) => `<label><input type="radio" name="type" value="${esc(t.id)}"${t.id === selType ? ' checked' : ''}><span><i class="cdot c-${t.color}"></i>${esc(t.name)}</span></label>`).join('');
  const selCat = catOf(f.cat) ? f.cat : '';
  const catChips = data.categories.map((c) => `<label><input type="radio" name="cat" value="${esc(c.id)}"${c.id === selCat ? ' checked' : ''}><span>${esc(c.name)}</span></label>`).join('')
    + `<label><input type="radio" name="cat" value=""${selCat ? '' : ' checked'}><span>선택 안 함</span></label>`;
  const p = periodOf(viewStart);
  const m = monthOf(p);
  const paid = entriesIn(p).find((e) => e.fixedId === f.id);
  openSheet('고정지출 편집', `
    <div class="field-row name-amt">
      <label class="field"><span>지출명</span><input name="name" type="text" maxlength="30" value="${esc(f.name)}"></label>
      <label class="field"><span>금액</span>
        <div class="amount-wrap"><input id="f-amount" name="amount" type="text" inputmode="numeric" autocomplete="off" placeholder="?" value="${f.amount ? esc(won(f.amount)) : ''}"><span aria-hidden="true">원</span></div>
      </label>
    </div>
    ${paid ? `<button type="button" class="btn ghost small" data-action="open-paid" data-id="${esc(paid.id)}">${esc(monthName(m))} 내역 보기</button>`
      : `<button type="button" class="btn ghost small" data-action="record-rule" data-id="${esc(f.id)}">${esc(monthName(m))} 금액 입력</button>`}
    <div class="field-row">
      ${cycleSelect(f.every)}
      <label class="field"><span>결제일</span><div class="amount-wrap day"><input name="day" type="text" inputmode="numeric" maxlength="2" value="${f.day}"><span aria-hidden="true">일</span></div></label>
    </div>
    ${cycleCustom(f.every)}
    <label class="field"><span>종료 월 <small>선택</small></span><input name="end" type="month" value="${esc(f.end || '')}"></label>
    <fieldset class="field"><legend>카테고리</legend><div class="opt-grid">${typeChips}</div></fieldset>
    <fieldset class="field"><legend>예산</legend><div class="opt-grid">${catChips}</div></fieldset>
    <fieldset class="field"><legend>결제수단</legend>${payChips(payOf(f.pay) ? f.pay : '')}</fieldset>
`, 'rule');
}
function submitRule() {
  const f = editingRule;
  if (!f) return true;
  const fd = new FormData(sheetForm);
  const name = String(fd.get('name') || '').trim().slice(0, 30);
  const amount = digits(fd.get('amount'));
  const day = digits(fd.get('day'));
  const end = String(fd.get('end') || '');
  if (!name) { sheetError.textContent = '지출명을 입력해 주세요.'; return false; }
  if (day < 1 || day > 31) { sheetError.textContent = '결제일은 1~31일 사이로 입력해 주세요.'; return false; }
  if (end && !/^\d{4}-\d{2}$/.test(end)) { sheetError.textContent = '종료 월을 다시 선택해 주세요.'; return false; }
  if (end && end < f.start) { sheetError.textContent = `종료 월은 시작 월(${f.start.slice(0, 4)}년 ${monthName(f.start)}) 이후로 선택해 주세요.`; return false; }
  const every = readEvery(fd);
  if (!every) return false;
  Object.assign(f, { name, amount, day, every, end: end || null, type: String(fd.get('type') || FIXED_TYPE), cat: String(fd.get('cat') || ''), pay: readPay(fd) });
  if (f.end) dropAfter(f.id, f.end);
  data.setRev = Date.now();
  save();
  return true;
}
// 끝나는 달 뒤에 반복으로 적힌 기록 지우기
function dropAfter(fid, endM) {
  const now = Date.now();
  data.entries = data.entries.filter((e) => {
    if (e.fixedId !== fid || e.date.slice(0, 7) <= endM) return true;
    data.deleted[e.id] = now; return false;
  });
}

// 결제수단 고르기 칩 + 새로 추가
function payChips(sel, extra) {
  if (!extra && !payOf(sel) && sel !== null) sel = data.pays[0] ? data.pays[0].id : ''; // 안 고르면 첫 결제수단
  let html = data.pays.map((x) => `<label><input type="radio" name="pay" value="${esc(x.id)}"${x.id === sel ? ' checked' : ''}><span><i class="cdot c-${x.color}"></i>${esc(x.name)}</span></label>`).join('');
  if (extra) html += extra;
  html += `<button type="button" class="chip-add" data-action="pay-new">+ 추가</button>`;
  return `<div class="opt-grid" id="pay-chips">${html}</div>
    <div class="pay-new" hidden><input name="newPay" type="text" maxlength="20" autocomplete="off" placeholder="예: 신한카드, 토스 통장" aria-label="새 결제수단 이름"><button type="button" class="btn ghost small" data-action="pay-new-cancel">취소</button></div>`;
}
// 시트에 적은 새 결제수단이 있으면 만들고 그 id를, 없으면 고른 id를 돌려줘요
function readPay(fd) {
  const nn = String(fd.get('newPay') || '').trim().slice(0, 20);
  if (nn) {
    const same = data.pays.find((x) => x.name === nn);
    if (same) return same.id;
    const x = { id: uid(), name: nn, color: freeColor(new Set(data.pays.map((p) => p.color)), 1) }; data.pays.push(x); data.setRev = Date.now(); return x.id;
  }
  return String(fd.get('pay') || '');
}
function catRow(c) {
  return `<div class="edit-row" data-sort-item data-id="${c ? esc(c.id) : ''}">
    <button type="button" class="grip" aria-label="끌어서 순서 변경"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 8h14M5 12h14M5 16h14"/></svg></button>
    <input type="text" data-k="name" maxlength="20" placeholder="예산 이름" aria-label="예산 이름" value="${c ? esc(c.name) : ''}">
    <input type="text" data-k="budget" inputmode="numeric" class="num" placeholder="금액(원)" aria-label="한 달 예산" value="${c && c.budget ? won(c.budget) : ''}">
    <button type="button" class="x" data-action="remove-row" aria-label="이 예산 지우기">${ICON.x}</button>
  </div>`;
}
function payEdit(x, col0) {
  const col = x ? x.color : (col0 || autoColor(1));
  return `<span class="type-edit" data-sort-item data-id="${x ? esc(x.id) : ''}" data-color="${col}"><button type="button" class="grip" aria-label="끌어서 순서 변경"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 8h14M5 12h14M5 16h14"/></svg></button><button type="button" class="swatch c-${col}" data-action="pick-color" aria-label="색상 선택" aria-expanded="false"><i></i></button><input type="text" data-k="name" maxlength="20" placeholder="예: 신한카드" aria-label="결제수단 이름" value="${x ? esc(x.name) : ''}"><button type="button" class="x" data-action="remove-type" aria-label="이 결제수단 지우기">${ICON.x}</button></span>`;
}
function fixedLockRow() {
  const col = data.fixedColor || 'basic';
  return `<span class="type-edit lock" data-sort-item data-id="${FIXED_TYPE}" data-color="${col}"><button type="button" class="grip" aria-label="끌어서 순서 변경"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 8h14M5 12h14M5 16h14"/></svg></button><button type="button" class="swatch c-${col}" data-action="pick-color" aria-label="색상 선택" aria-expanded="false"><i></i></button><input type="text" value="고정지출" aria-label="고정지출" disabled><span class="x-space" aria-hidden="true"></span></span>`;
}
function typeChipEdit(t, col0) {
  const col = t ? t.color : (col0 || autoColor(0));
  // '기타'는 기본 카테고리라 지울 수 없어요 (혜준 님 2026-12-21)
  if (t && t.name === BASE_TYPE) return `<span class="type-edit lock" data-sort-item data-id="${esc(t.id)}" data-color="${col}"><button type="button" class="grip" aria-label="끌어서 순서 변경"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 8h14M5 12h14M5 16h14"/></svg></button><button type="button" class="swatch c-${col}" data-action="pick-color" aria-label="색상 선택" aria-expanded="false"><i></i></button><input type="text" data-k="name" value="${BASE_TYPE}" aria-label="${BASE_TYPE} (기본 카테고리)" disabled><small>기본 카테고리</small></span>`;
  return `<span class="type-edit" data-sort-item data-id="${t ? esc(t.id) : ''}" data-color="${col}"><button type="button" class="grip" aria-label="끌어서 순서 변경"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 8h14M5 12h14M5 16h14"/></svg></button><button type="button" class="swatch c-${col}" data-action="pick-color" aria-label="색상 선택" aria-expanded="false"><i></i></button><input type="text" data-k="name" maxlength="12" placeholder="새 카테고리" aria-label="카테고리 이름" value="${t ? esc(t.name) : ''}"><button type="button" class="x" data-action="remove-type" aria-label="이 카테고리 삭제">${ICON.x}</button></span>`;
}
/* 색 고르기: 동그라미를 누르면 그 줄 아래에 12색이 펼쳐져요 */
const COLOR_NAMES = { red: '레드', coral: '오렌지', amber: '머스터드', gold: '옐로', olive: '올리브', leaf: '그린', job: '에메랄드', club: '틸', sky: '스카이', lecture: '블루', indigo: '인디고', otk: '퍼플', plum: '마젠타', meet: '로즈', pink: '핑크', mocha: '브라운', slate: '슬레이트', basic: '그레이' };
function togglePalette(item) {
  const open = sheetBody.querySelector('.palette');
  const was = sheetBody.querySelector('.type-edit.picking');
  if (open) open.remove();
  if (was) { was.classList.remove('picking'); was.querySelector('.swatch')?.setAttribute('aria-expanded', 'false'); }
  if (!item || item === was) return;
  item.classList.add('picking');
  item.querySelector('.swatch').setAttribute('aria-expanded', 'true');
  const cur = item.dataset.color;
  item.insertAdjacentHTML('afterend', `<div class="palette" role="group" aria-label="색상">${PALETTE.map((k) => `<button type="button" class="swatch c-${k}" data-action="set-color" data-color="${k}" aria-label="${COLOR_NAMES[k]}" aria-pressed="${k === cur}"><i></i></button>`).join('')}</div>`);
}
/* 설정: 첫 화면은 목록, 누르면 칸마다 따로 열려요 */
const THEME_KEY = 'budget:theme';
const THEMES = [['system', '시스템 설정'], ['light', '라이트'], ['dark', '다크']];
function themeNow() { const t = localStorage.getItem(THEME_KEY); return t === 'light' || t === 'dark' ? t : 'system'; }
function applyTheme(t) {
  const root = document.documentElement;
  if (t === 'light' || t === 'dark') root.dataset.theme = t; else delete root.dataset.theme;
  const dark = t === 'dark' || (t === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute('content', dark ? '#0E1120' : '#F3F4F8'));
}
applyTheme(themeNow());
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => applyTheme(themeNow()));

function setRow(page, title, detail) {
  return `<button type="button" class="set-row" data-action="set-page" data-page="${page}"><span>${esc(title)}</span><span class="muted">${esc(detail)}</span>${ICON.next}</button>`;
}
function openSettings(page) {
  editing = null;
  const c = cloud();
  if (!page) {
    const budgetSum = data.categories.reduce((a, x) => a + x.budget, 0);
    const theme = THEMES.find(([k]) => k === themeNow())[1];
    openSheet('설정', `
      <div class="set-list">
        ${setRow('account', '계정', c.state === 'signedIn' ? (c.email || '로그인됨') : '로그인 안 함')}
        ${setRow('budget', '예산', `${data.categories.length}개 · ${won(budgetSum)}원`)}
        ${setRow('out', '지출 카테고리', `${data.outTypes.length + 1}개`)}
        ${setRow('in', '수입 카테고리', `${data.inTypes.length}개`)}
        ${setRow('pay', '결제수단', data.pays.length ? `${data.pays.length}개` : '없음')}
      </div>
      <div class="set-list">
        ${setRow('theme', '화면 모드', theme)}
      </div>`, 'settings', { noActions: true });
    return;
  }
  const sub = (title, html, opt = {}) => openSheet(title, html, 'settings', { back: true, page, ...opt });
  if (page === 'account') {
    sub('계정', c.state === 'signedIn'
      ? `<div class="account"><span><b>${esc(c.email)}</b><small>${esc(c.sync || '')}</small></span><button type="button" class="btn ghost small" data-action="logout">로그아웃</button></div>`
      : `<button type="button" class="btn primary small" data-action="go-login">하루결 계정으로 로그인</button>`, { noActions: true });
  } else if (page === 'budget') {
    sub('예산', `
      <div class="edit-head" aria-hidden="true"><span></span><span>이름</span><span>한 달 예산</span></div>
      <div id="cat-rows" class="set-group">${data.categories.map(catRow).join('')}</div>
      <button type="button" class="add-row" data-action="add-cat">+ 예산 추가</button>`);
  } else if (page === 'out') {
    sub('지출 카테고리', `
      <div id="out-types" class="type-edits sort-list">${outTypesAll().map((t) => t.id === FIXED_TYPE ? fixedLockRow() : typeChipEdit(t)).join('')}</div>
      <button type="button" class="add-row" data-action="add-type" data-list="out-types">+ 카테고리 추가</button>`);
  } else if (page === 'pay') {
    sub('결제수단', `
      <div id="pay-list" class="type-edits sort-list">${data.pays.map((x) => payEdit(x)).join('')}</div>
      <button type="button" class="add-row" data-action="add-pay">+ 결제수단 추가</button>`);
  } else if (page === 'in') {
    sub('수입 카테고리', `
      <div id="in-types" class="type-edits sort-list">${data.inTypes.map((t) => typeChipEdit(t)).join('')}</div>
      <button type="button" class="add-row" data-action="add-type" data-list="in-types">+ 카테고리 추가</button>`);
  } else if (page === 'theme') {
    const t = themeNow();
    sub('화면 모드', `
      <div class="seg three" role="group" aria-label="화면 모드">${THEMES.map(([k, label]) => `<button type="button" data-action="theme" data-theme="${k}" aria-pressed="${k === t}">${label}</button>`).join('')}</div>`, { noActions: true });
  } else if (page === 'backup') {
    sub('백업', `
      <div class="backup">
        <button type="button" class="btn ghost small" data-action="export">내보내기</button>
        <button type="button" class="btn ghost small" data-action="import">가져오기</button>
      </div>
      <div id="import-confirm" class="import-confirm" hidden>
        <p id="import-msg"></p>
        <button type="button" class="btn primary small" data-action="import-apply">이 파일로 적용</button>
      </div>`, { noActions: true });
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
  const repeatNew = kind === 'out' && fd.get('repeat') === '1' && !String(fd.get('fixedId') || '');
  if (!amount && !repeatNew) { sheetError.textContent = '금액을 입력해 주세요.'; document.getElementById('f-amount').focus(); return false; }
  if (!type) { sheetError.textContent = '카테고리를 선택해 주세요.'; return false; }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { sheetError.textContent = '날짜를 선택해 주세요.'; return false; }
  const t = typeOf(type, kind);
  const c = catOf(cat);
  const memo = String(fd.get('memo') || '').trim().slice(0, 100);
  const name = String(fd.get('name') || '').trim().slice(0, 40);
  const pay = readPay(fd);
  const fields = {
    kind, amount, date, name, memo, type, cat, pay, payName: payOf(pay) ? payOf(pay).name : (editing && pay === editing.pay ? editing.payName : ''),
    fixedId: kind === 'out' ? String(fd.get('fixedId') || '') : '',
    typeName: t ? t.name : (editing ? editing.typeName : ''),
    catName: c ? c.name : (cat && editing ? editing.catName : '')
  };
  // 반복을 켜면 이 날짜를 시작으로 매달 같은 날에 적는 고정지출을 만들어요
  if (repeatNew) {
    const end = String(fd.get('end') || '');
    const start = date.slice(0, 7);
    if (end && !/^\d{4}-\d{2}$/.test(end)) { sheetError.textContent = '종료 월을 다시 선택해 주세요.'; return false; }
    if (end && end < start) { sheetError.textContent = '종료 월은 날짜와 같은 달이거나 이후로 선택해 주세요.'; return false; }
    const every = readEvery(fd);
    if (!every) return false;
    const rule = { id: uid(), name: (name || (t ? t.name : '고정지출')).slice(0, 30), amount, every, day: parse(date).getDate(), start, end: end || null, type, cat, pay };
    data.fixed.push(rule);
    fields.fixedId = rule.id;
    if (!name) fields.name = rule.name;
    data.setRev = Date.now();
    if (!amount) { save(); return true; } // 금액 미정: 반복만 만들고 기록은 나중에
  }
  if (editing) Object.assign(editing, fields, { u: Date.now() });
  else data.entries.push({ id: uid(), at: Date.now(), u: Date.now(), ...fields });
  if (type !== FIXED_TYPE) data.last[kind] = type;
  data.last[kind === 'in' ? 'payIn' : 'payOut'] = pay;
  if (kind === 'out') data.typeBudget[type] = cat; // 다음에 이 분류를 고르면 같은 예산이 먼저 골라져요
  save();
  return true;
}

function readTypes(listId, old, color) {
  const out = [];
  let i = 0;
  for (const el of sheetBody.querySelectorAll(`#${listId} .type-edit`)) {
    const picked = PALETTE.includes(el.dataset.color) ? el.dataset.color : '';
    if (el.dataset.id === FIXED_TYPE) { readTypes.fixedAt = out.length; if (picked) data.fixedColor = picked; continue; }
    const name = el.querySelector('input').value.trim();
    if (!name) continue;
    const prev = old.find((t) => t.id === el.dataset.id);
    out.push({ id: prev ? prev.id : uid(), name, color: picked || (prev ? prev.color : (color || freeColor(new Set(out.map((x) => x.color))))) });
  }
  return out;
}

function submitSettings() {
  let cats = data.categories, outTypes = data.outTypes, inTypes = data.inTypes;
  if (sheetBody.querySelector('#cat-rows')) {
    cats = [];
    for (const row of sheetBody.querySelectorAll('#cat-rows .edit-row')) {
      const name = row.querySelector('[data-k=name]').value.trim();
      const budget = digits(row.querySelector('[data-k=budget]').value);
      if (!name && !budget) continue;
      if (!name) { sheetError.textContent = '이름이 없는 예산이 있습니다.'; row.querySelector('[data-k=name]').focus(); return false; }
      const old = catOf(row.dataset.id);
      cats.push({ id: old ? old.id : uid(), name, budget });
    }
  }
  if (sheetBody.querySelector('#out-types')) {
    readTypes.fixedAt = -1;
    outTypes = readTypes('out-types', data.outTypes);
    data.fixedIndex = readTypes.fixedAt;
    if (!outTypes.length) { sheetError.textContent = '지출 카테고리는 1개 이상 필요합니다.'; return false; }
  }
  if (sheetBody.querySelector('#pay-list')) {
    const pays = [];
    for (const el of sheetBody.querySelectorAll('#pay-list .type-edit')) {
      const name = el.querySelector('input').value.trim().slice(0, 20);
      if (!name) continue;
      const prev = payOf(el.dataset.id);
      const picked = PALETTE.includes(el.dataset.color) ? el.dataset.color : '';
      pays.push({ id: prev ? prev.id : uid(), name, color: picked || (prev ? prev.color : freeColor(new Set(pays.map((x) => x.color)), 1)) });
    }
    for (const e of data.entries) { const x = payOf(e.pay); if (x) e.payName = x.name; } // 지운 결제수단도 이름은 남겨요
    data.pays = pays;
  }
  if (sheetBody.querySelector('#in-types')) {
    inTypes = readTypes('in-types', data.inTypes);
    if (!inTypes.length) { sheetError.textContent = '수입 카테고리는 1개 이상 필요합니다.'; return false; }
  }
  // '기타'는 늘 있어요
  if (!outTypes.some((t) => t.name === BASE_TYPE)) outTypes = [...outTypes, { id: typeIdFor(BASE_TYPE), name: BASE_TYPE, color: freeColor(new Set(outTypes.map((t) => t.color))) }];
  if (!inTypes.some((t) => t.name === BASE_TYPE)) inTypes = [...inTypes, { id: inTypeIdFor(BASE_TYPE), name: BASE_TYPE, color: freeColor(new Set(inTypes.map((t) => t.color)), 2) }];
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
  data.setRev = Date.now();
  save();
  return true;
}

/* ---------- 이벤트 ---------- */
sheetForm.addEventListener('submit', (ev) => {
  ev.preventDefault();
  const ok = mode === 'entry' ? submitEntry() : mode === 'settings' ? submitSettings() : mode === 'rule' ? submitRule() : true;
  if (ok && mode === 'settings') { render(); openSettings(); return; } // 저장하면 설정 목록으로 돌아가요
  if (ok) { closeSheet(); render(); }
});
// 지우기는 한 번 더 눌러야 해요 (브라우저 확인 창 없이)
sheetDelete.addEventListener('click', () => {
  if (!editing && !editingRule) return;
  if (sheetDelete.dataset.armed !== '1') {
    sheetDelete.dataset.armed = '1';
    sheetDelete.textContent = '한 번 더 누르면 삭제됩니다';
    return;
  }
  if (mode === 'rule') {
    // 반복만 지워요. 이미 적힌 기록은 남아요
    const id = editingRule.id;
    data.fixed = data.fixed.filter((f) => f.id !== id);
    data.setRev = Date.now();
  } else {
    data.deleted[editing.id] = Date.now();
    data.entries = data.entries.filter((e) => e !== editing);
  }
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
    const el = sheetForm.elements;
    // 수입 화면에는 반복이 없어서, 지출에서 고른 반복은 따로 들고 있다가 돌아오면 다시 넣어요
    if (el.repeat) repKeep = { repeat: el.repeat.value === '1', every: el.every.value === 'custom' ? (digits(el.everyN.value) || 2) : el.every.value, end: el.end.value };
    const keep = { amount: el.amount.value, date: el.date.value, name: el.namedItem('name').value, memo: el.memo.value, pay: (sheetBody.querySelector('#pay-chips input:checked') || {}).value || '', ...(repKeep || {}) };
    openEntry(null, k, { keep });
  }
  else if (a === 'set-page') { openSettings(btn.dataset.page); }
  else if (a === 'set-menu') { openSettings(); }
  else if (a === 'theme') {
    const t = btn.dataset.theme;
    if (t === 'system') localStorage.removeItem(THEME_KEY); else localStorage.setItem(THEME_KEY, t);
    applyTheme(t);
    sheetBody.querySelectorAll('[data-action=theme]').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
  }
  else if (a === 'rep-on' || a === 'rep-off') { setRepeat(a === 'rep-on'); sheetForm.elements.repeat.dataset.touched = '1'; }
  else if (a === 'open-rule') { openRule(btn.dataset.id); } // 시트를 닫지 않고 내용만 바꿔요 (닫으면 close 이벤트가 상태를 지워요)
  else if (a === 'open-paid') { editingRule = null; editing = null; openEntry(btn.dataset.id); }
  else if (a === 'record-rule') {
    const f = data.fixed.find((x) => x.id === btn.dataset.id);
    if (!f) return;
    const m = monthOf(periodOf(viewStart)), t = today();
    let d = dayIn(m, f.day); if (m === ymd(t).slice(0, 7) && d > t) d = t;
    editingRule = null; editing = null;
    openEntry(null, 'out', { preset: { amount: f.amount, date: ymd(d), name: f.name, memo: '', type: typeOf(f.type, 'out') ? f.type : FIXED_TYPE, cat: f.cat, pay: payOf(f.pay) ? f.pay : '', fixedId: f.id } });
    if (!f.amount) setTimeout(() => document.getElementById('f-amount')?.focus(), 60);
  }
  else if (a === 'add-cat') { document.getElementById('cat-rows').insertAdjacentHTML('beforeend', catRow(null)); document.querySelector('#cat-rows .edit-row:last-child input').focus(); }
  else if (a === 'add-type') { const list = document.getElementById(btn.dataset.list); const used = new Set([...list.querySelectorAll('.type-edit')].map((el) => el.dataset.color)); list.insertAdjacentHTML('beforeend', typeChipEdit(null, freeColor(used, btn.dataset.list === 'in-types' ? 2 : 0))); list.lastElementChild.querySelector('input').focus(); }
  else if (a === 'remove-row') { btn.closest('.edit-row').remove(); }
  else if (a === 'remove-type') { sheetBody.querySelector('.palette')?.remove(); btn.closest('.type-edit').remove(); }
  else if (a === 'pick-color') { togglePalette(btn.closest('.type-edit')); }
  else if (a === 'set-color') {
    const item = sheetBody.querySelector('.type-edit.picking');
    if (item) { const k = btn.dataset.color; item.dataset.color = k; item.querySelector('.swatch').className = `swatch c-${k}`; }
    togglePalette(null);
  }
  else if (a === 'add-pay') { const list = document.getElementById('pay-list'); const used = new Set([...list.querySelectorAll('.type-edit')].map((el) => el.dataset.color)); list.insertAdjacentHTML('beforeend', payEdit(null, freeColor(used, 1))); list.lastElementChild.querySelector('input').focus(); }
  else if (a === 'pay-new') { const box = sheetBody.querySelector('.pay-new'); box.hidden = false; btn.hidden = true; box.querySelector('input').focus(); }
  else if (a === 'pay-new-cancel') { const box = sheetBody.querySelector('.pay-new'); box.querySelector('input').value = ''; box.hidden = true; sheetBody.querySelector('[data-action=pay-new]').hidden = false; }
  else if (a === 'export') { exportData(); }
  else if (a === 'go-login') { localStorage.removeItem(LOCAL_KEY); closeSheet(); location.hash = '#login'; render(); }
  else if (a === 'logout') {
    if (btn.dataset.armed !== '1') { btn.dataset.armed = '1'; btn.textContent = '한 번 더 누르면 로그아웃됩니다'; return; }
    localStorage.removeItem(LOCAL_KEY); closeSheet(); cloud().signOut && cloud().signOut();
  }
  else if (a === 'import') { document.getElementById('import-file').click(); }
  else if (a === 'import-apply' && pendingImport) {
    data = pendingImport; pendingImport = null; data.setRev = Date.now(); for (const e of data.entries) e.u = Date.now(); save(); closeSheet(); viewStart = periodStartOf(today()); render();
  }
});
/* 순서 바꾸기: ≡를 누른 채 위아래로 끌어요 (터치·마우스 같이). 화살표 키로도 돼요 */
sheet.addEventListener('pointerdown', (ev) => {
  const grip = ev.target.closest('.grip');
  if (!grip) return;
  if (sheetBody.querySelector('.palette')) togglePalette(null); // 끌기 전에 색 고르기는 닫아요
  const row = grip.closest('[data-sort-item]'), list = row && row.parentElement;
  if (!list) return;
  ev.preventDefault();
  // 줄을 옮기면 포인터 잡기가 풀려서, 문서 전체에서 움직임을 받아요
  row.classList.add('dragging');
  let timer = null, lastY = ev.clientY;
  const place = () => {
    const items = [...list.children].filter((c) => c !== row && c.hasAttribute('data-sort-item'));
    const before = items.find((it) => { const r = it.getBoundingClientRect(); return lastY < r.top + r.height / 2; });
    if (before) { if (row.nextElementSibling !== before) list.insertBefore(row, before); }
    else if (items.length && list.lastElementChild !== row) items[items.length - 1].after(row);
  };
  const move = (e) => {
    lastY = e.clientY; place();
    const r = sheet.getBoundingClientRect();
    clearInterval(timer);
    const edge = lastY < r.top + 70 ? -10 : lastY > r.bottom - 110 ? 10 : 0;
    if (edge) timer = setInterval(() => { sheet.scrollTop += edge; place(); }, 30);
  };
  const up = () => {
    clearInterval(timer); row.classList.remove('dragging');
    document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', up); document.removeEventListener('pointercancel', up);
  };
  document.addEventListener('pointermove', move); document.addEventListener('pointerup', up); document.addEventListener('pointercancel', up);
});
sheet.addEventListener('keydown', (ev) => {
  const grip = ev.target.closest && ev.target.closest('.grip');
  if (!grip || (ev.key !== 'ArrowUp' && ev.key !== 'ArrowDown')) return;
  ev.preventDefault();
  const row = grip.closest('[data-sort-item]');
  if (ev.key === 'ArrowUp' && row.previousElementSibling) row.previousElementSibling.before(row);
  if (ev.key === 'ArrowDown' && row.nextElementSibling) row.nextElementSibling.after(row);
  grip.focus();
});
sheet.addEventListener('close', () => { mode = null; editing = null; editingRule = null; pendingImport = null; });
function setRepeat(on) {
  const box = sheetBody.querySelector('.rep');
  if (!box) return;
  box.querySelector('[data-action=rep-off]').setAttribute('aria-pressed', String(!on));
  box.querySelector('[data-action=rep-on]').setAttribute('aria-pressed', String(on));
  sheetForm.elements.repeat.value = on ? '1' : '';
  box.querySelector('.rep-more').hidden = !on;
}
// 지출 분류를 고르면 그 분류에 늘 쓰던 예산이 먼저 골라져요
sheet.addEventListener('change', (ev) => {
  const el = ev.target;
  if (el.name === 'every') {
    const box = sheetBody.querySelector('.every-n');
    if (box) { box.hidden = el.value !== 'custom'; if (!box.hidden) box.querySelector('input').focus(); }
    return;
  }
  if (mode !== 'entry' || el.name !== 'type' || sheetForm.elements.kind.value !== 'out') return;
  // '고정지출'을 고르면 반복을 매달로 켜 둬요 (직접 바꾼 적이 없을 때만)
  const rep = sheetForm.elements.repeat;
  const box = sheetBody.querySelector('.rep');
  if (rep && box) {
    const lock = el.value === FIXED_TYPE;
    box.classList.toggle('locked', lock);
    if (lock) setRepeat(true);
    else if (!rep.dataset.touched) setRepeat(false);
  }
  const cat = data.typeBudget[el.value];
  if (cat === undefined) return;
  const r = Array.from(sheetBody.querySelectorAll('#cat-chips input')).find((i) => i.value === cat);
  if (r) r.checked = true;
});
// 금액 칸은 적는 대로 쉼표를 넣어요
sheet.addEventListener('input', (ev) => {
  const el = ev.target;
  if (el.name === 'newPay' && el.value.trim()) sheetBody.querySelectorAll('#pay-chips input').forEach((r) => { r.checked = false; });
  if (el.name === 'day' || el.name === 'everyN') { el.value = String(digits(el.value) || '').slice(0, 2); }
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
  if (fx) { openRule(fx.dataset.fixed); return; }
  const btn = ev.target.closest('[data-action]');
  if (!btn) return;
  const a = btn.dataset.action;
  if (a === 'settings') openSettings(btn.dataset.page);
  else if (a === 'skip-login') { localStorage.setItem(LOCAL_KEY, '1'); location.hash = '#home'; render(); }
  else if (a === 'toggle-types') { showAllTypes = !showAllTypes; render(); }
  else if (a === 'filter-type') {
    const n = btn.dataset.name; typeFilter = typeFilter === n ? null : n; render();
    if (typeFilter) document.querySelector('.filter-bar')?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }
  else if (a === 'filter-clear') { typeFilter = null; render(); }
  else if (a === 'stat-kind') { statKind = btn.dataset.kind; typeFilter = null; render(); }
  else if (a === 'open-settings-tab') { openSettings(); }
  else if (a === 'pick-day') {
    dayFilter = dayFilter === btn.dataset.day ? null : btn.dataset.day; render();
    if (dayFilter) document.querySelector('.filter-bar')?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }
  else if (a === 'day-clear') { dayFilter = null; render(); }
  else if (a === 'add-repeat') {
    editing = null;
    const p = periodOf(viewStart), t = today();
    const date = t >= p.start && t <= p.end ? t : p.start;
    openEntry(null, 'out', { preset: { amount: '', date: ymd(date), name: '', memo: '', type: FIXED_TYPE, fixedId: '', repeat: true } });
    setTimeout(() => document.getElementById('f-amount')?.focus(), 60);
  }
  else if (a === 'this-month') { viewStart = periodStartOf(today()); dayFilter = null; render(); }
  else if (a === 'prev') { viewStart = shiftPeriod(viewStart, -1); render(); }
  else if (a === 'next') { viewStart = shiftPeriod(viewStart, 1); render(); }
});
document.getElementById('add-btn').addEventListener('click', () => { editing = null; openEntry(null, 'out'); });
document.querySelector('.tabbar [data-action=open-settings-tab]').addEventListener('click', () => openSettings());
window.addEventListener('hashchange', () => { render(); window.scrollTo(0, 0); }); // 보던 달은 홈·가계부가 같이 써요
window.addEventListener('storage', (ev) => { if (ev.key === KEY) { data = load(); render(); } });
app.addEventListener('submit', (ev) => {
  if (ev.target.id !== 'login-form') return;
  ev.preventDefault();
  const f = ev.target;
  const email = f.email.value.trim(), password = f.password.value;
  const err = document.getElementById('login-error');
  if (!email || !password) { err.textContent = '이메일과 비밀번호를 입력해 주세요.'; return; }
  if (!window.budgetCloud) { err.textContent = '로그인 기능을 불러오지 못했습니다. 인터넷 연결을 확인해 주세요.'; return; }
  const b = f.querySelector('button[type=submit]'); b.disabled = true; b.textContent = '로그인 중…';
  cloud().signIn(email, password).then((ok) => {
    if (ok) { location.hash = '#home'; document.activeElement && document.activeElement.blur && document.activeElement.blur(); render(); }
    else { b.disabled = false; b.textContent = '로그인'; err.textContent = cloud().error || '로그인에 실패했습니다.'; }
  });
});
window.addEventListener('budget-cloud', () => { if (!sheet.open) render(); else if (mode === 'settings') { const el = sheetBody.querySelector('.account small'); if (el) el.textContent = cloud().sync || ''; } });
window.addEventListener('storage', (ev) => { if (ev.key === THEME_KEY) applyTheme(themeNow()); });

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
    document.getElementById('import-msg').textContent = `이 파일에는 내역 ${next.entries.length}건이 있습니다. 적용하면 현재 내역이 파일 내용으로 바뀝니다.`;
    box.hidden = false;
    box.querySelector('button').focus();
  } catch (e) {
    sheetError.textContent = '불러올 수 없는 파일입니다. 가계부에서 저장한 백업 파일인지 확인해 주세요.';
  }
});

function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }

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
/* 새 버전이 올라가 있으면 화면으로 돌아올 때 알아서 새로고침해요 (적는 중이면 기다려요) */
const MY_VER = (document.querySelector('script[src^="app.js"]') || {}).src?.match(/v=(\d+)/)?.[1];
let verChecking = false;
async function checkNewVersion() {
  if (verChecking || !MY_VER || location.protocol !== 'https:') return;
  verChecking = true;
  try {
    const html = await (await fetch('index.html', { cache: 'no-store' })).text();
    const v = html.match(/app\.js\?v=(\d+)/)?.[1];
    if (v && v !== MY_VER) { if (!sheet.open) location.reload(); else sheet.addEventListener('close', () => location.reload(), { once: true }); }
  } catch (e) { /* 인터넷이 없으면 다음에 다시 봐요 */ }
  verChecking = false;
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkNewVersion(); });
setTimeout(checkNewVersion, 3000);
