/* 반편성 프로 웹 — 계산 부분 (화면과 무관, Node에서도 실행 가능)
   PC용 v0.4.2의 자료 형식(.cpro)·점수 계산·번호 규칙·병합 규칙과 같게 맞췄다. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CP = factory();
})(typeof self !== 'undefined' ? self : this, function () {
'use strict';
const APP_ID = 'ClassPro', FORMAT_VERSION = 1;
const GENDERS = ['남', '여'], LEVELS = ['상', '중', '하'], CARE_LABELS = ['', '1단계', '2단계'];
const REL_LABELS = { sep_hard: '절대 분리', sep_soft: '가급적 분리', together: '가급적 함께' };
const GROUP_LABELS = { twin: '쌍둥이', clique: '무리' };
const WISH_LABELS = { '': '미정', together: '함께', separate: '분리', any: '상관없음' };
const IMPORTANCE_LABELS = ['반영 안 함', '낮음', '보통', '높음'];
const CRITERIA = [['size', '학급 인원', 3], ['gender', '성비', 3], ['level', '학력 수준', 2], ['ace', '에이스(리더)', 2],
  ['care', '생활지도 유의', 3], ['learn', '학습 지원 필요', 2], ['special', '특수교육 대상', 3], ['multi', '다문화', 2],
  ['old_class', '이전 반 고루 섞기', 2], ['area', '주거지 고루 섞기', 2], ['sep_soft', '가급적 분리', 2],
  ['together', '가급적 함께', 2], ['friend', '친한 친구 1명 보장', 2], ['clique', '무리 분산', 2], ['same_name', '동명이인 분리', 3]];
const RULE_TAGS = ['지체부자유', '한부모가정', '복지대상'];
const LEAVING_NUMBER = [['include', '가나다순에 그대로 포함'], ['last', '맨 끝 번호로'], ['none', '번호를 매기지 않음']];
const SORT_KEYS = [['level', '학력 수준 (상 → 중 → 하)'], ['birth', '생년월일'], ['name', '가나다순'], ['area', '주거지 (신입생용)']];
const GANADA = '가나다라마바사아자차카타파하';
const BOOL_KEYS = ['ace', 'learn', 'special', 'multi', 'leaving'];
const BOOL_LABELS = { ace: '에이스', learn: '학습지원', special: '특수', multi: '다문화', leaving: '전출예정' };
const TRUE_WORDS = new Set(['✓', 't', 'v', '○', '✔', '예', '●', 'o', '체크', 'true', '유', '◯', 'y', '해당', '1', '네', 'yes', '있음']);
const HARD = 100000;
const BASE_WEIGHTS = { size: 30, gender: 20, level: 6, ace: 8, care: 8, learn: 6, special: 15, multi: 6, old_class: 2, area: 3,
  leaving: 3, tag: 6, sep_soft: 40, together: 15, friend: 25, clique: 30, same_name: 40 };
const FACTOR = [0, 0.4, 1, 2.5];
/* PC용보다 반복을 늘렸다(웹 엔진이 더 빨라 같은 시간에 더 많이 찾아본다) */
const EFFORT = { fast: 80000, normal: 300000, thorough: 1200000 };
const EFFORT_LABELS = [['fast', '빠르게'], ['normal', '보통'], ['thorough', '정밀하게']];

const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
function cmpArr(a, b) { for (let i = 0; i < a.length; i++) { const c = Array.isArray(a[i]) ? cmpArr(a[i], b[i]) : cmp(a[i], b[i]); if (c) return c; } return 0; }
const by = f => (x, y) => cmpArr(f(x), f(y));
const isDigits = s => /^\d+$/.test(s);
const classKey = l => { const t = String(l == null ? '' : l).trim(); return isDigits(t) ? [0, parseInt(t, 10), ''] : [1, 0, t]; };
const classCmp = by(classKey);
const uniq = a => [...new Set(a)];
const num = (v, d) => { const n = Number(v); return Number.isFinite(n) ? n : d; };
function hex(n) { const a = new Uint8Array(Math.ceil(n / 2)); crypto.getRandomValues(a); return [...a].map(x => x.toString(16).padStart(2, '0')).join('').slice(0, n); }
const newId = () => hex(10);

/* ---------- 자료 ---------- */
const student = o => Object.assign({ id: newId(), old_class: '', old_no: 0, name: '', gender: '', birth: '', area: '', level: '', ace: false, care: 0,
  learn: false, special: false, multi: false, leaving: false, tags: [], friends: [], memo: '', pin: null, new_class: null, locked: false, fixed_no: null }, o);
const relation = o => Object.assign({ id: newId(), kind: 'sep_soft', a: '', b: '', note: '', owner: '' }, o);
const group = o => Object.assign({ id: newId(), kind: 'clique', name: '', members: [], max_per_class: 2, wish: '', owner: '' }, o);
const tagDef = o => Object.assign({ id: newId(), name: '', importance: 2 }, o);
const defaultImportance = () => Object.fromEntries(CRITERIA.map(c => [c[0], c[2]]));
const settings = o => Object.assign({ new_class_count: 4, naming: 'num', special_weight: 1, class_adjust: [], sort_key: 'level', clique_max_default: 2,
  number_by_gender: false, number_mode: 'mixed', number_start: 1, boy_start: 1, girl_start: 0, leaving_number: 'include', importance: defaultImportance() }, o);
function project(o) {
  return Object.assign({ app: APP_ID, version: FORMAT_VERSION, grade_id: hex(32), school: '', year: new Date().getFullYear() + 1, grade: 5, old_classes: [],
    settings: settings(), tag_defs: [], students: [], relations: [], groups: [], candidates: [], done_classes: [], merged_classes: [], editor_class: '',
    sanitized: false, log: [] }, o);
}
const pickInto = (base, o) => { for (const k of Object.keys(base)) if (o && k in o) base[k] = o[k]; return base; };
function fromDict(d) {
  if (!d || typeof d !== 'object' || d.app !== APP_ID) throw new Error('반편성 프로 파일이 아닙니다.');
  if (num(d.version, 0) > FORMAT_VERSION) throw new Error('더 최신 버전의 반편성 프로로 만든 파일입니다. 이 화면을 새로고침한 뒤 다시 열어 주세요.');
  const raw = d.settings || {}, p = pickInto(project(), d);
  p.version = FORMAT_VERSION;
  const st = pickInto(settings(), raw), imp = defaultImportance();
  for (const [k, v] of Object.entries(raw.importance || {})) if (k in imp) imp[k] = Math.trunc(num(v, 2));
  st.importance = imp;
  if (!('number_mode' in raw) || !['mixed', 'split'].includes(st.number_mode)) st.number_mode = st.number_by_gender ? 'split' : 'mixed';
  p.settings = st;
  const arr = (a, f) => (Array.isArray(a) ? a : []).map(x => pickInto(f(), x));
  p.tag_defs = arr(d.tag_defs, tagDef); p.students = arr(d.students, student); p.relations = arr(d.relations, relation); p.groups = arr(d.groups, group);
  for (const k of ['candidates', 'done_classes', 'merged_classes', 'old_classes', 'log']) if (!Array.isArray(p[k])) p[k] = [];
  return p;
}
const clone = p => JSON.parse(JSON.stringify(p));
const newGrade = p => p.grade + 1;
const title = p => `${p.year}학년도 ${newGrade(p)}학년 반편성`;
function className(p, i) {
  if (i == null || i < 0) return '미배정';
  if (p.settings.naming === 'ganada' && i < GANADA.length) return GANADA[i] + '반';
  return (i + 1) + '반';
}
const K_ = p => p.settings.new_class_count;
const range = n => Array.from({ length: Math.max(0, n) }, (_, i) => i);
const classNames = p => range(K_(p)).map(i => className(p, i));
const oldClassLabel = c => (c === '' ? '반 없음' : isDigits(c) ? c + '반' : c);
function oldLabel(s) { const a = []; if (s.old_class) a.push(oldClassLabel(s.old_class)); if (s.old_no) a.push(s.old_no + '번'); return a.join(' '); }
function label(s) { const o = oldLabel(s); return (s.name || '(이름 없음)') + (o ? `(${o})` : ''); }
const index = p => new Map(p.students.map(s => [s.id, s]));
const oldOrder = s => [classKey(s.old_class), s.old_no, s.name];
const sortedStudents = p => [...p.students].sort(by(oldOrder));
const validClass = (p, c) => c != null && c >= 0 && c < K_(p);
const classAdjust = p => { const n = K_(p), a = (p.settings.class_adjust || []).slice(0, n).map(v => Math.trunc(num(v, 0))); while (a.length < n) a.push(0); return a; };
const specialWeight = p => Math.max(1, num(p.settings.special_weight || 1, 1));
function refreshOld(p) { p.old_classes = uniq(p.students.map(s => s.old_class).filter(Boolean)).sort(classCmp); }
function cleanup(p) {
  const ids = new Set(p.students.map(s => s.id)), tags = new Set(p.tag_defs.map(t => t.id));
  for (const s of p.students) {
    s.friends = uniq(s.friends).filter(f => ids.has(f) && f !== s.id);
    s.tags = uniq(s.tags).filter(t => tags.has(t));
    if (s.pin != null && !validClass(p, s.pin)) s.pin = null;
    if (s.new_class != null && !validClass(p, s.new_class)) { s.new_class = null; s.locked = false; }
    if (s.new_class == null) s.fixed_no = null;
  }
  p.settings.class_adjust = classAdjust(p);
  p.relations = p.relations.filter(r => ids.has(r.a) && ids.has(r.b) && r.a !== r.b);
  p.groups = p.groups.filter(g => { g.members = uniq(g.members).filter(m => ids.has(m)); return g.members.length >= 2; });
}
function addLog(p, t) { const d = new Date(), z = n => String(n).padStart(2, '0'); p.log.push(`${z(d.getMonth() + 1)}-${z(d.getDate())} ${z(d.getHours())}:${z(d.getMinutes())} ${t}`); p.log = p.log.slice(-300); }
function sanitize(p) {
  const c = fromDict(clone(p));
  for (const s of c.students) Object.assign(s, { level: '', ace: false, care: 0, learn: false, special: false, multi: false, leaving: false, tags: [], friends: [], memo: '', pin: null, birth: '', area: '' });
  Object.assign(c, { relations: [], groups: [], tag_defs: [], candidates: [], log: [], sanitized: true });
  return c;
}

/* ---------- 칸 값 ---------- */
const normClass = v => { const t = String(v || '').trim(), m = /\d+/.exec(t); if (m) return String(parseInt(m[0], 10)); return t.endsWith('반') && t.length > 1 ? t.slice(0, -1) : t; };
const normNo = v => { const m = /\d+/.exec(String(v || '')); return m ? parseInt(m[0], 10) : 0; };
const normGender = v => { const t = String(v || '').trim().toLowerCase(); if (t.startsWith('남') || ['m', 'male', 'boy'].includes(t)) return '남'; if (t.startsWith('여') || ['f', 'female', 'girl'].includes(t)) return '여'; return ''; };
const normBirth = v => { const d = String(v || '').replace(/\D/g, ''); return d.length === 8 ? `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}` : String(v || '').trim(); };
const isBool = k => BOOL_KEYS.includes(k) || k.startsWith('tag:');
const getCheck = (s, k) => (k.startsWith('tag:') ? s.tags.includes(k.slice(4)) : !!s[k]);
function setCheck(s, k, on) {
  if (k.startsWith('tag:')) { const t = k.slice(4); s.tags = s.tags.filter(x => x !== t); if (on) s.tags.push(t); }
  else s[k] = !!on;
}
function setAny(p, s, key, text) {
  text = String(text == null ? '' : text).trim();
  if (isBool(key)) return setCheck(s, key, TRUE_WORDS.has(text.toLowerCase()));
  switch (key) {
    case 'old_class': s.old_class = normClass(text); refreshOld(p); break;
    case 'old_no': s.old_no = normNo(text); break;
    case 'name': case 'area': case 'memo': s[key] = text; break;
    case 'gender': s.gender = normGender(text); break;
    case 'birth': s.birth = normBirth(text); break;
    case 'level': s.level = LEVELS.includes(text[0]) ? text[0] : ''; break;
    case 'care': s.care = ['1', '2'].includes(text[0]) ? +text[0] : 0; break;
    case 'pin': { const n = classNames(p); let i = n.indexOf(text); if (i < 0) i = n.indexOf(text + '반'); s.pin = i < 0 ? null : i; }
  }
}

/* ---------- 명렬표 읽기 ---------- */
const FIELD_KEYS = ['grade', 'old_class', 'old_no', 'name', 'gender', 'birth', 'area'];
const FIELD_LABELS = { grade: '학년', old_class: '반', old_no: '번호', name: '이름', gender: '성별', birth: '생년월일', area: '주거지 (신입생용)' };
const HINTS = { grade: ['학년'], old_class: ['반', '학급', '반명'], old_no: ['번호', '번', '출석번호'], name: ['이름', '성명', '학생명', '학생이름', '학생성명'],
  gender: ['성별', '성'], birth: ['생년월일', '생일', '출생일'], area: ['주거지', '거주지', '주소', '통학구역', '아파트', '마을'] };
const norm = t => String(t == null ? '' : t).replace(/[\s.()_\-]/g, '');
function parsePasted(text) {
  return text.split(/\r\n|\r|\n/).filter(l => l.trim()).map(l => (l.includes('\t') ? l.split('\t') : l.includes(',') ? l.split(',') : l.trim().split(/\s+/)).map(c => c.trim()));
}
function detectColumns(rows) {
  const map = Object.fromEntries(FIELD_KEYS.map(k => [k, null]));
  const header = rows.slice(0, 25).findIndex(r => r.some(c => HINTS.name.includes(norm(c))));
  if (header < 0) {
    const width = Math.max(0, ...rows.slice(0, 10).map(r => r.length));
    let g = ['old_class', 'old_no', 'name', 'gender']; if (width >= 5) g = ['grade', ...g];
    g.slice(0, width).forEach((k, i) => { map[k] = i; });
    return { header, map };
  }
  const cells = rows[header].map(norm), used = new Set();
  for (const k of FIELD_KEYS) { const c = cells.findIndex((x, i) => !used.has(i) && HINTS[k].includes(x)); if (c >= 0) { map[k] = c; used.add(c); } }
  for (const k of ['name', 'gender', 'birth', 'grade', 'area']) if (map[k] == null) {
    const c = cells.findIndex((x, i) => !used.has(i) && HINTS[k].some(h => h.length >= 2 && x.includes(h)));
    if (c >= 0) { map[k] = c; used.add(c); }
  }
  return { header, map };
}
function rowsToRecords(rows, header, map, defaultClass = '', gradeFilter = null) {
  const out = []; let skipped = 0;
  const get = (r, k) => { const c = map[k]; return c == null || c >= r.length ? '' : String(r[c]).trim(); };
  for (const r of rows.slice(header + 1)) {
    if (!r.some(Boolean)) continue;
    const name = get(r, 'name');
    if (!name || HINTS.name.includes(norm(name))) { skipped++; continue; }
    if (gradeFilter && map.grade != null) { const g = normNo(get(r, 'grade')); if (g && g !== gradeFilter) { skipped++; continue; } }
    out.push({ old_class: normClass(get(r, 'old_class')) || normClass(defaultClass), old_no: normNo(get(r, 'old_no')), name, gender: normGender(get(r, 'gender')), birth: normBirth(get(r, 'birth')), area: get(r, 'area') });
  }
  return { records: out, skipped };
}
function addRecords(p, recs) {
  const key = r => JSON.stringify([r.old_class, r.old_no, r.name]), have = new Set(p.students.map(key));
  let added = 0, dup = 0;
  for (const r of recs) { if (have.has(key(r))) { dup++; continue; } have.add(key(r)); p.students.push(student(r)); added++; }
  p.students.sort(by(oldOrder)); refreshOld(p);
  return { added, dup };
}

/* ---------- 자동 편성 ---------- */
const factor = v => FACTOR[Math.min(Math.max(Math.trunc(num(v, 2)), 0), 3)];
const weight = (p, k) => BASE_WEIGHTS[k] * factor(p.settings.importance[k] ?? 2);
class Problem {
  constructor(p, students) {
    this.project = p; const S = this.students = [...(students || p.students)], K = this.K = Math.max(1, K_(p)), n = this.n = S.length;
    this.index = new Map(S.map((s, i) => [s.id, i]));
    this.dimName = []; this.dimW = []; this.target = []; this.feat = range(n).map(() => []);
    const dim = (name, w, f, pred) => {
      if (w <= 0) return; let sum = 0; const v = [];
      S.forEach((s, i) => { if (pred && !pred(s)) return; const x = f(s); if (x) { v.push([i, x]); sum += x; } });
      if (!v.length) return;
      const d = this.dimW.length; this.dimName.push(name); this.dimW.push(w); this.target.push(new Array(K).fill(sum / K)); v.forEach(([i, x]) => this.feat[i].push([d, x]));
    };
    const st = s => !s.leaving, one = f => s => (f(s) ? 1 : 0), sw = specialWeight(p), adj = classAdjust(p);
    dim('size', weight(p, 'size'), s => (s.special ? sw : 1), st);
    if (this.dimName[0] === 'size' && adj.some(Boolean)) {
      const total = this.target[0][0] * K, base = (total - adj.reduce((a, b) => a + b, 0)) / K; this.target[0] = adj.map(a => base + a);
    }
    for (const g of GENDERS) dim('gender:' + g, weight(p, 'gender'), one(s => s.gender === g), st);
    for (const l of LEVELS) dim('level:' + l, weight(p, 'level'), one(s => s.level === l));
    dim('ace', weight(p, 'ace'), one(s => s.ace));
    dim('care_load', weight(p, 'care'), s => (s.care > 0 ? s.care : 0));
    dim('care2', weight(p, 'care') * 1.5, one(s => s.care >= 2));
    for (const k of ['learn', 'special', 'multi']) dim(k, weight(p, k), one(s => s[k]));
    dim('leaving', BASE_WEIGHTS.leaving, one(s => s.leaving));
    for (const t of p.tag_defs) dim('tag:' + t.id, BASE_WEIGHTS.tag * factor(t.importance), one(s => s.tags.includes(t.id)));
    for (const c of uniq(S.map(s => s.old_class).filter(Boolean)).sort(classCmp)) dim('old:' + c, weight(p, 'old_class'), one(s => s.old_class === c));
    for (const a of uniq(S.map(s => s.area.trim()).filter(Boolean)).sort()) if (S.filter(s => s.area.trim() === a).length >= 2) dim('area:' + a, weight(p, 'area'), one(s => s.area.trim() === a));
    const pair = new Map();
    const addPair = (i, j, sep, w) => { if (i == null || j == null || i === j || w <= 0) return; const k = Math.min(i, j) + ',' + Math.max(i, j) + ',' + (sep ? 1 : 0); if (w > (pair.get(k) || 0)) pair.set(k, w); };
    const all = (m, sep, w) => { for (let x = 0; x < m.length; x++) for (let y = x + 1; y < m.length; y++) addPair(m[x], m[y], sep, w); };
    const ix = id => this.index.get(id);
    for (const r of p.relations) {
      if (r.kind === 'sep_hard') addPair(ix(r.a), ix(r.b), true, HARD);
      else if (r.kind === 'sep_soft') addPair(ix(r.a), ix(r.b), true, weight(p, 'sep_soft'));
      else if (r.kind === 'together') addPair(ix(r.a), ix(r.b), false, weight(p, 'together'));
    }
    this.unitsTogether = []; this.gMembers = []; this.gMax = []; this.gW = []; const wq = weight(p, 'clique');
    for (const g of p.groups) {
      const mem = uniq(g.members.map(ix).filter(i => i != null)); if (mem.length < 2) continue;
      if (g.kind === 'twin') { if (g.wish === 'together') { this.unitsTogether.push(mem); all(mem, false, HARD); } else if (g.wish === 'separate') all(mem, true, HARD); }
      else if (g.kind === 'clique') { const cap = Math.max(1, Math.trunc(num(g.max_per_class || 1, 1))); if (wq > 0 && mem.length > cap) { this.gMembers.push(mem); this.gMax.push(cap); this.gW.push(wq); } }
    }
    const ws = weight(p, 'same_name');
    if (ws > 0) { const m = new Map(); S.forEach((s, i) => { const k = s.name.trim(); if (k) (m.get(k) || m.set(k, []).get(k)).push(i); }); for (const v of m.values()) all(v, true, ws); }
    this.pairItems = [...pair].map(([k, w]) => { const [i, j, s] = k.split(',').map(Number); return [i, j, s === 1, w]; });
    this.pairs = range(n).map(() => []); for (const [i, j, s, w] of this.pairItems) { this.pairs[i].push([j, s, w]); this.pairs[j].push([i, s, w]); }
    this.groupsOf = range(n).map(() => []); this.gMembers.forEach((m, g) => m.forEach(i => this.groupsOf[i].push(g)));
    this.wFriend = weight(p, 'friend'); this.friends = range(n).map(() => []); this.rev = range(n).map(() => []);
    if (this.wFriend > 0) S.forEach((s, i) => { const f = uniq(s.friends.map(ix).filter(x => x != null && x !== i)); this.friends[i] = f; f.forEach(x => this.rev[x].push(i)); });
    this.pin = S.map(s => (s.pin != null && s.pin >= 0 && s.pin < K ? s.pin : -1));
  }
}
class State {
  constructor(pr, cls) {
    this.p = pr; this.cls = [...cls]; const K = pr.K; this.tot = pr.dimW.map(() => new Array(K).fill(0)); this.gcnt = pr.gMembers.map(() => new Array(K).fill(0));
    this.cls.forEach((c, i) => { for (const [d, x] of pr.feat[i]) this.tot[d][c] += x; });
    pr.gMembers.forEach((m, g) => m.forEach(i => { this.gcnt[g][this.cls[i]]++; }));
  }
  lonely(t) { const f = this.p.friends[t], c = this.cls; if (!f.length) return 0; for (let k = 0; k < f.length; k++) if (c[f[k]] === c[t]) return 0; return 1; }
  full() {
    const p = this.p, c = this.cls; let cost = 0;
    this.tot.forEach((T, d) => { let s = 0; for (let k = 0; k < T.length; k++) s += (T[k] - p.target[d][k]) ** 2; cost += p.dimW[d] * s; });
    for (const [i, j, s, w] of p.pairItems) if ((c[i] === c[j]) === s) cost += w;
    p.pin.forEach((q, i) => { if (q >= 0 && c[i] !== q) cost += HARD; });
    if (p.wFriend > 0) for (let i = 0; i < p.n; i++) cost += p.wFriend * this.lonely(i);
    this.gcnt.forEach((n, g) => { for (const x of n) cost += p.gW[g] * Math.max(0, x - p.gMax[g]); });
    return cost;
  }
  move(i, b) {
    const p = this.p, c = this.cls, a = c[i]; if (a === b) return 0;
    let d = 0; const F = p.feat[i];
    for (let k = 0; k < F.length; k++) {
      const dm = F[k][0], x = F[k][1], T = this.tot[dm], g = p.target[dm], ua = T[a] - g[a], ub = T[b] - g[b];
      d += p.dimW[dm] * ((ua - x) * (ua - x) - ua * ua + (ub + x) * (ub + x) - ub * ub); T[a] -= x; T[b] += x;
    }
    const P = p.pairs[i];
    for (let k = 0; k < P.length; k++) { const cj = c[P[k][0]], w = P[k][2]; if (cj === a) d += P[k][1] ? -w : w; else if (cj === b) d += P[k][1] ? w : -w; }
    const q = p.pin[i]; if (q >= 0) { if (a === q) d += HARD; else if (b === q) d -= HARD; }
    const G = p.groupsOf[i];
    for (let k = 0; k < G.length; k++) { const g = G[k], n = this.gcnt[g], m = p.gMax[g]; d += p.gW[g] * (Math.max(0, n[a] - 1 - m) - Math.max(0, n[a] - m) + Math.max(0, n[b] + 1 - m) - Math.max(0, n[b] - m)); n[a]--; n[b]++; }
    if (p.wFriend > 0) {
      const R = p.rev[i]; let z = this.lonely(i); for (let k = 0; k < R.length; k++) z += this.lonely(R[k]);
      c[i] = b; let y = this.lonely(i); for (let k = 0; k < R.length; k++) y += this.lonely(R[k]); d += p.wFriend * (y - z);
    } else c[i] = b;
    return d;
  }
}
function assignmentOf(p) { const m = {}; for (const s of p.students) if (validClass(p, s.new_class)) m[s.id] = s.new_class; return m; }
function applyAssignment(p, a) { for (const s of p.students) { const t = validClass(p, a[s.id]) ? a[s.id] : null; if (t !== s.new_class) s.fixed_no = null; s.new_class = t; if (t == null) s.locked = false; } }
function evaluateCost(p, a) { const S = p.students.filter(s => validClass(p, a[s.id])); if (!S.length) return 0; return new State(new Problem(p, S), S.map(s => a[s.id])).full(); }
function buildUnits(pr, keepLocked) {
  const par = range(pr.n), find = x => { while (par[x] !== x) x = par[x] = par[par[x]]; return x; };
  for (const m of pr.unitsTogether) for (const o of m.slice(1)) { const a = find(m[0]), b = find(o); if (a !== b) par[b] = a; }
  const gr = new Map(); for (let i = 0; i < pr.n; i++) { const r = find(i); (gr.get(r) || gr.set(r, []).get(r)).push(i); }
  return [...gr.values()].map(m => {
    let f = null; for (const i of m) if (pr.pin[i] >= 0) { f = pr.pin[i]; break; }
    if (f == null && keepLocked) for (const i of m) { const s = pr.students[i]; if (s.locked && s.new_class != null && s.new_class >= 0 && s.new_class < pr.K) { f = s.new_class; break; } }
    return [m, f];
  });
}
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function sortKey(s, key, r) {
  const tie = r ? r() : 0, g = GENDERS.includes(s.gender) ? GENDERS.indexOf(s.gender) : 2;
  if (key === 'birth') return [g, s.birth || '9999', tie, s.name];
  if (key === 'name') return [g, s.name, tie, ''];
  if (key === 'area') return [g, s.area.trim() || '\uffff', tie, s.name];
  return [g, { 상: 0, 중: 1, 하: 2 }[s.level] ?? 1, tie, s.name];
}
function initial(pr, units, key, r) {
  const c = new Array(pr.n).fill(0), mv = [];
  for (const [m, f] of units) if (f != null) m.forEach(i => { c[i] = f; }); else mv.push([m, sortKey(pr.students[m[0]], key, r)]);
  mv.sort((a, b) => cmpArr(a[1], b[1])).forEach(([m], pos) => { const cy = Math.floor(pos / pr.K), o = pos % pr.K, k = cy % 2 ? pr.K - 1 - o : o; m.forEach(i => { c[i] = k; }); });
  return c;
}
/* 자동 편성 1회. 조금씩 나눠 돌 수 있도록 generator로 만들었다(진행률을 내보냄). */
function* generate(p, { seed = 0, effort = 'normal', keepLocked = true, shuffle = false } = {}) {
  const pr = new Problem(p); if (!pr.n) return { assignment: {}, score: 0 };
  const rnd = rng(seed), units = buildUnits(pr, keepLocked), st = new State(pr, initial(pr, units, p.settings.sort_key, shuffle ? rnd : null));
  const mv = units.filter(u => u[1] == null).map(u => u[0]), m = mv.length, K = pr.K; let cur = st.full(), best = cur, bestCls = [...st.cls];
  if (m >= 2 && K >= 2) {
    const iters = Math.trunc((EFFORT[effort] || EFFORT.normal) * Math.max(1, pr.n / 120)), alpha = (0.05 / 40) ** (1 / iters), c = st.cls; let temp = 40;
    for (let it = 0; it < iters; it++) {
      if (it % 2000 === 0) yield it / iters;
      temp *= alpha; const u = mv[(rnd() * m) | 0], a = c[u[0]]; let d = 0;
      if (rnd() < 0.85) {
        const v = mv[(rnd() * m) | 0], b = c[v[0]]; if (a === b) continue;
        for (const i of u) d += st.move(i, b); for (const j of v) d += st.move(j, a);
        if (d <= 0 || rnd() < Math.exp(-d / temp)) cur += d; else { for (const i of u) st.move(i, a); for (const j of v) st.move(j, b); continue; }
      } else {
        const b = (rnd() * K) | 0; if (a === b) continue; for (const i of u) d += st.move(i, b);
        if (d <= 0 || rnd() < Math.exp(-d / temp)) cur += d; else { for (const i of u) st.move(i, a); continue; }
      }
      if (cur < best - 1e-9) { best = cur; bestCls = [...c]; }
    }
  }
  const assignment = {}; pr.students.forEach((s, i) => { assignment[s.id] = bestCls[i]; });
  return { assignment, score: new State(pr, bestCls).full() };
}
function drain(g, on) { let r = g.next(); while (!r.done) { if (on) on(r.value); r = g.next(); } return r.value; }
function* candidates(p, { count = 3, seed, effort, keepLocked } = {}) {
  seed = seed || 1 + Math.floor(Math.random() * 999999999); const out = [];
  for (let n = 0; n < count; n++) {
    const g = generate(p, { seed: seed + n, effort, keepLocked, shuffle: n > 0 }); let r = g.next();
    while (!r.done) { yield (n + r.value) / count; r = g.next(); }
    const a = analyze(p, r.value.assignment);
    out.push({ seed: seed + n, effort, assignment: r.value.assignment, score: Math.round(r.value.score * 10) / 10, hard: a.hard, warn: a.warn });
  }
  out.sort(by(r => [r.hard, r.score])); out.forEach((r, i) => { r.name = '후보 ' + (i + 1); }); return out;
}

/* ---------- 맞바꾸기 추천 · 조금만 다듬기 (웹에서 새로 넣은 기능) ---------- */
function liveState(p) { const S = p.students.filter(s => validClass(p, s.new_class)); const pr = new Problem(p, S); return { pr, st: new State(pr, S.map(s => s.new_class)), units: buildUnits(pr, true) }; }
const unitFree = (pr, u) => u[1] == null && u[0].every(i => pr.pin[i] < 0 && !pr.students[i].locked);
function trySwap(st, u, v) {
  const a = st.cls[u[0]], b = v ? st.cls[v[0]] : null; let d = 0;
  for (const i of u) d += st.move(i, b); for (const j of v) d += st.move(j, a);
  for (const j of v) st.move(j, b); for (const i of u) st.move(i, a); return d;
}
/* 한 학생을 다른 반 학생과 바꿀 때 점수가 어떻게 바뀌는지 좋은 순으로 */
function suggestSwaps(p, id, limit = 6) {
  const { pr, st, units } = liveState(p), i = pr.index.get(id); if (i == null) return [];
  const u = units.find(x => x[0].includes(i)); if (!unitFree(pr, u)) return [];
  const same = u[0].every(x => st.cls[x] === st.cls[i]); if (!same) return [];
  const out = [];
  for (const v of units) {
    if (v === u || !unitFree(pr, v) || v[0].length !== u[0].length) continue; const b = st.cls[v[0][0]];
    if (b === st.cls[i] || !v[0].every(x => st.cls[x] === b)) continue;
    out.push({ from: u[0].map(x => pr.students[x].id), ids: v[0].map(x => pr.students[x].id), to: b, delta: trySwap(st, u[0], v[0]) });
  }
  return out.sort((x, y) => x.delta - y.delta).slice(0, limit);
}
/* 지금 편성을 크게 흔들지 않고 가장 효과 큰 맞바꾸기부터 몇 번만 */
function refine(p, maxSwaps = 5) {
  const { pr, st, units } = liveState(p), free = units.filter(u => unitFree(pr, u) && u[0].every(x => st.cls[x] === st.cls[u[0][0]])).map(u => u[0]), steps = [];
  for (let n = 0; n < maxSwaps; n++) {
    let best = null;
    for (let x = 0; x < free.length; x++) for (let y = x + 1; y < free.length; y++) {
      const u = free[x], v = free[y]; if (u.length !== v.length || st.cls[u[0]] === st.cls[v[0]]) continue;
      const d = trySwap(st, u, v); if (!best || d < best.d) best = { d, u, v };
    }
    if (!best || best.d > -0.5) break;
    const a = st.cls[best.u[0]], b = st.cls[best.v[0]]; best.u.forEach(i => st.move(i, b)); best.v.forEach(j => st.move(j, a));
    steps.push({ a: best.u.map(i => pr.students[i].id), b: best.v.map(i => pr.students[i].id), from: a, to: b, delta: best.d });
  }
  const assignment = {}; pr.students.forEach((s, i) => { assignment[s.id] = st.cls[i]; }); return { steps, assignment };
}

/* ---------- 균형표 · 확인할 사항 ---------- */
const fmt = x => (Math.abs(x - Math.round(x)) < 1e-9 ? String(Math.round(x)) : x.toFixed(1));
function analyze(p, assignment) {
  const K = K_(p), names = classNames(p), current = !assignment, A = assignment || assignmentOf(p), cls = new Map(), byC = range(K).map(() => []), un = [], idx = index(p);
  for (const s of p.students) if (validClass(p, A[s.id])) { cls.set(s.id, A[s.id]); byC[A[s.id]].push(s); } else un.push(s.id);
  const rows = [], issues = [];
  const row = (label, fn, { gap = 2, always = false, offsets = null, flag = true, key = '' } = {}) => {
    const values = byC.map(c => c.reduce((a, s) => a + fn(s), 0)); if (!always && !values.some(Boolean)) return;
    const adjusted = offsets ? values.map((v, i) => v - offsets[i]) : values, g = adjusted.length ? Math.max(...adjusted) - Math.min(...adjusted) : 0;
    rows.push({ label, values, adjusted, gap: g, flagged: flag && g >= gap, key });
  };
  const one = f => s => (f(s) ? 1 : 0), sw = specialWeight(p), adj = classAdjust(p), ruled = sw !== 1 || adj.some(Boolean);
  row(p.students.some(s => s.leaving) ? '인원(전출 제외)' : '인원', one(s => !s.leaving), { always: true, flag: !ruled, key: 'size' });
  if (ruled) row('기준 인원(감축·조절 반영)', s => (s.leaving ? 0 : s.special ? sw : 1), { always: true, offsets: adj.some(Boolean) ? adj : null });
  for (const g of GENDERS) row(g, one(s => s.gender === g && !s.leaving), { always: true, key: g });
  for (const l of LEVELS) row('학력 ' + l, one(s => s.level === l));
  row('에이스', one(s => s.ace)); row('생활지도 1단계', one(s => s.care === 1)); row('생활지도 2단계', one(s => s.care >= 2));
  for (const k of ['learn', 'special', 'multi', 'leaving']) row(BOOL_LABELS[k], one(s => s[k]));
  for (const t of p.tag_defs) row(t.name, one(s => s.tags.includes(t.id)));
  for (const c of uniq(p.students.map(s => s.old_class).filter(Boolean)).sort(classCmp)) row(isDigits(c) ? `이전 ${c}반` : '이전 ' + c, one(s => s.old_class === c), { gap: 3 });
  const areas = new Map(); for (const s of p.students) { const a = s.area.trim(); if (a) areas.set(a, (areas.get(a) || 0) + 1); }
  for (const a of [...areas].filter(x => x[1] >= 2).sort((x, y) => y[1] - x[1] || cmp(x[0], y[0])).slice(0, 12).map(x => x[0])) row('주거지 ' + a, one(s => s.area.trim() === a), { gap: 3 });
  const add = (level, text, students = []) => issues.push({ level, text, students }), lab = id => (idx.has(id) ? label(idx.get(id)) : '(삭제된 학생)');
  for (const r of p.relations) {
    if (!cls.has(r.a) || !cls.has(r.b)) continue; const same = cls.get(r.a) === cls.get(r.b), pair = `${lab(r.a)} – ${lab(r.b)}`, n = names[cls.get(r.a)];
    if (r.kind === 'sep_hard' && same) add('hard', `절대 분리인데 같은 반(${n}): ${pair}`, [r.a, r.b]);
    else if (r.kind === 'sep_soft' && same) add('warn', `가급적 분리인데 같은 반(${n}): ${pair}`, [r.a, r.b]);
    else if (r.kind === 'together' && !same) add('warn', `가급적 함께인데 다른 반: ${pair}`, [r.a, r.b]);
  }
  for (const g of p.groups) {
    const mem = g.members.filter(m => idx.has(m)), placed = mem.filter(m => cls.has(m)), who = mem.map(lab).join(', ');
    if (g.kind === 'twin') {
      const cs = placed.map(m => cls.get(m)), u = new Set(cs).size;
      if (!g.wish) add('warn', '쌍둥이 학부모 희망이 미정: ' + who, mem);
      else if (g.wish === 'together' && u > 1) add('hard', '쌍둥이(함께 희망)가 다른 반: ' + who, mem);
      else if (g.wish === 'separate' && u < cs.length) add('hard', '쌍둥이(분리 희망)가 같은 반: ' + who, mem);
    } else if (g.kind === 'clique') {
      const cap = Math.max(1, Math.trunc(num(g.max_per_class || 1, 1)));
      for (let c = 0; c < K; c++) { const ins = placed.filter(m => cls.get(m) === c); if (ins.length > cap) add('warn', `무리 ${g.name ? `'${g.name}' ` : ''}${ins.length}명이 ${names[c]}에 몰림(최대 ${cap}명): ${ins.map(lab).join(', ')}`, ins); }
    }
  }
  for (const s of p.students) if (validClass(p, s.pin) && cls.has(s.id) && cls.get(s.id) !== s.pin) add('hard', `반 지정(${names[s.pin]})과 다름: ${label(s)} → 현재 ${names[cls.get(s.id)]}`, [s.id]);
  if (weight(p, 'friend') > 0) for (const s of p.students) {
    if (!cls.has(s.id)) continue; const f = s.friends.filter(x => cls.has(x) && x !== s.id); if (!f.length || f.some(x => cls.get(x) === cls.get(s.id))) continue;
    add('warn', `친한 친구가 한 명도 없는 반(${names[cls.get(s.id)]}): ${label(s)} (친구: ${f.map(lab).join(', ')})`, [s.id, ...f]);
  }
  if (weight(p, 'same_name') > 0) for (let c = 0; c < K; c++) {
    const m = new Map(); for (const s of byC[c]) { const k = s.name.trim(); if (k) (m.get(k) || m.set(k, []).get(k)).push(s.id); }
    for (const [n, ids] of m) if (ids.length > 1) add(num(p.settings.importance.same_name, 2) >= 3 ? 'hard' : 'warn', `동명이인이 같은 반(${names[c]}): ${n} ${ids.length}명`, ids);
  }
  if (K > 1) for (const r of rows) if (r.flagged) { const hi = r.adjusted.indexOf(Math.max(...r.adjusted)), lo = r.adjusted.indexOf(Math.min(...r.adjusted)); add('balance', `${r.label} 차이 ${fmt(r.gap)}: ${names[hi]} ${fmt(r.values[hi])} / ${names[lo]} ${fmt(r.values[lo])}`); }
  if (un.length && cls.size) add('info', `아직 반이 없는 학생 ${un.length}명`, un);
  if (current) for (const n of numbering(p).notes) add('info', '새 번호 · ' + n);
  const o = { hard: 0, warn: 1, balance: 2, info: 3 }; issues.sort((a, b) => o[a.level] - o[b.level]);
  return { names, members: byC, rows, issues, score: cls.size ? evaluateCost(p, A) : 0, hard: issues.filter(i => i.level === 'hard').length, warn: issues.filter(i => i.level === 'warn').length, balance: issues.filter(i => i.level === 'balance').length, unassigned: un };
}
function precheck(p) {
  const block = [], notes = [], K = K_(p), idx = index(p), who = ids => ids.map(i => label(idx.get(i))).join(', ');
  if (!p.students.length) return { block: ['학생 명단이 비어 있습니다. 먼저 명렬표를 가져오거나 학생을 추가해 주세요.'], notes };
  if (K < 2) block.push('새 반 수가 2개 이상이어야 자동 편성을 할 수 있습니다.');
  const ng = p.students.filter(s => !GENDERS.includes(s.gender)).length, nl = p.students.filter(s => !LEVELS.includes(s.level)).length;
  if (ng) notes.push(`성별이 비어 있는 학생 ${ng}명 (성비 계산에서 빠집니다)`);
  if (nl && nl < p.students.length) notes.push(`학력 수준이 비어 있는 학생 ${nl}명 ('중'으로 보고 줄을 세웁니다)`);
  const pinned = id => { const s = idx.get(id); return s && validClass(p, s.pin) ? s.pin : null; };
  const hard = p.relations.filter(r => r.kind === 'sep_hard' && idx.has(r.a) && idx.has(r.b));
  for (const g of p.groups) {
    const m = g.members.filter(x => idx.has(x)); if (g.kind !== 'twin' || m.length < 2) continue; const w = who(m), pins = m.map(pinned).filter(x => x != null), up = new Set(pins).size;
    if (!g.wish) notes.push(`쌍둥이 학부모 희망이 미정입니다: ${w} (정하지 않으면 조건 없이 배정)`);
    if (g.wish === 'together' && up > 1) block.push('쌍둥이(함께 희망)인데 반 지정이 서로 다릅니다: ' + w);
    if (g.wish === 'separate' && pins.length !== up) block.push('쌍둥이(분리 희망)인데 같은 반으로 지정되어 있습니다: ' + w);
    if (g.wish === 'separate' && m.length > K) block.push('쌍둥이(분리 희망) 인원이 반 수보다 많습니다: ' + w);
    if (g.wish === 'together') for (const r of hard) if (m.includes(r.a) && m.includes(r.b)) block.push('쌍둥이(함께 희망)와 절대 분리가 겹칩니다: ' + w);
  }
  for (const r of hard) { const a = pinned(r.a); if (a != null && a === pinned(r.b)) block.push('절대 분리인데 같은 반으로 지정되어 있습니다: ' + who([r.a, r.b])); }
  const wait = p.old_classes.filter(c => !p.done_classes.includes(c)); if (p.done_classes.length && wait.length) notes.push("아직 '입력 완료' 표시가 없는 반: " + wait.map(oldClassLabel).join(', '));
  return { block, notes };
}
/* 편성 뒤 추가된 학생: 인원이 가장 적은 반, 같으면 앞 반부터 */
function placeExtra(p, list) {
  const K = K_(p), sw = specialWeight(p), adj = classAdjust(p), moving = new Set(list.map(s => s.id)), cls = new Map(), load = adj.map(a => -a), size = s => (s.leaving ? 0 : s.special ? sw : 1);
  for (const s of p.students) if (!moving.has(s.id) && validClass(p, s.new_class)) { cls.set(s.id, s.new_class); load[s.new_class] += size(s); }
  const apart = new Map(), tog = new Map(), link = (t, a, b) => { (t.get(a) || t.set(a, new Set()).get(a)).add(b); (t.get(b) || t.set(b, new Set()).get(b)).add(a); };
  for (const r of p.relations) if (r.kind === 'sep_hard') link(apart, r.a, r.b);
  for (const g of p.groups) if (g.kind === 'twin' && ['together', 'separate'].includes(g.wish)) g.members.forEach((a, x) => g.members.slice(x + 1).forEach(b => link(g.wish === 'together' ? tog : apart, a, b)));
  return list.map(s => {
    let note = '', c; const order = range(K).sort((a, b) => load[a] - load[b] || a - b), near = t => [...(t.get(s.id) || [])].filter(o => cls.has(o)).map(o => cls.get(o)), twin = near(tog), bad = new Set(near(apart));
    if (validClass(p, s.pin)) { c = s.pin; note = '반 지정'; } else if (twin.length) { c = twin[0]; note = '쌍둥이 함께 희망'; } else {
      const ok = order.filter(x => !bad.has(x)); c = ok.length ? ok[0] : order[0]; if (ok.length && c !== order[0]) note = '분리 조건 때문에 그다음으로 적은 반'; else if (!ok.length) note = '분리 조건을 지킬 반이 없음';
    }
    s.new_class = c; cls.set(s.id, c); load[c] += size(s); return { s, c, note };
  });
}
function headcount(p) {
  const r = range(K_(p)).map(c => { const m = p.students.filter(s => s.new_class === c), b = m.filter(s => s.gender === '남').length, g = m.filter(s => s.gender === '여').length; return [className(p, c), b, g, m.length - b - g, m.length]; });
  r.push(['합계', ...[1, 2, 3, 4].map(k => r.reduce((a, x) => a + x[k], 0))]); return r;
}
function numbering(p) {
  const st = p.settings, split = st.number_mode === 'split', start = Math.max(1, Math.trunc(st.number_start || 1)), bs = Math.max(0, Math.trunc(st.boy_start || 0)), gs = Math.max(0, Math.trunc(st.girl_start || 0));
  const pol = ['include', 'last', 'none'].includes(st.leaving_number) ? st.leaving_number : 'include', nums = new Map(), notes = [], names = classNames(p), ord = by(s => [s.name, s.birth, classKey(s.old_class), s.old_no]);
  for (let c = 0; c < K_(p); c++) {
    let mem = p.students.filter(s => s.new_class === c).sort(ord); if (pol === 'none') mem = mem.filter(s => !s.leaving);
    const taken = new Set(), fixed = new Set();
    for (const s of mem) { const n = Math.trunc(s.fixed_no || 0); if (n <= 0) continue; if (taken.has(n)) { notes.push(`${names[c]}: 직접 정한 번호 ${n}번이 겹쳐 ${s.name} 학생은 자동 번호를 씁니다.`); continue; } nums.set(s.id, n); taken.add(n); fixed.add(s.id); }
    let free = mem.filter(s => !fixed.has(s.id)); const late = pol === 'last' ? free.filter(s => s.leaving) : []; free = free.filter(s => !late.includes(s));
    let blocks;
    if (split) {
      const B = free.filter(s => s.gender === '남'), G = free.filter(s => s.gender === '여'), O = free.filter(s => !GENDERS.includes(s.gender));
      if (bs && gs) blocks = [[bs, B, '남학생'], [gs, G, '여학생']].sort((a, b) => a[0] - b[0]); else if (gs && !bs) blocks = [[gs, G, '여학생'], [0, B, '남학생']]; else blocks = [[bs || 1, B, '남학생'], [0, G, '여학생']];
      blocks.push([0, O, '성별 미입력']);
    } else blocks = [[start, free, '']];
    blocks.push([0, late, '전출 예정']); let last = 0;
    for (const [bg, gr, lb] of blocks) {
      let n = bg || last + 1;
      if (bg && bg <= last && gr.length) { notes.push(`${names[c]}: 앞 번호가 ${last}번까지 가서 ${lb} 시작 번호 ${bg}번과 겹칩니다. ${lb}은 ${last + 1}번부터 매깁니다.`); n = last + 1; }
      for (const s of gr) { while (taken.has(n)) n++; nums.set(s.id, n); taken.add(n); last = Math.max(last, n); n++; }
    }
  }
  return { nums, notes };
}
const numbers = p => numbering(p).nums;
function setFixedNumber(p, s, n) {
  const out = []; if (n && n > 0 && validClass(p, s.new_class)) { for (const o of p.students) if (o !== s && o.new_class === s.new_class && o.fixed_no === n) { o.fixed_no = null; out.push(o); } s.fixed_no = n; } else s.fixed_no = null; return out;
}
const members = (p, c, nums) => p.students.filter(s => s.new_class === c).sort(by(s => [nums.get(s.id) ?? 1e6, s.name]));
function flags(p, s) {
  const a = []; if (s.special) a.push('특수'); if (s.care) a.push('생활지도 ' + CARE_LABELS[Math.min(s.care, 2)]); if (s.learn) a.push('학습지원'); if (s.ace) a.push('에이스'); if (s.multi) a.push('다문화'); if (s.leaving) a.push('전출예정');
  for (const t of p.tag_defs) if (s.tags.includes(t.id)) a.push(t.name); return a;
}

/* ---------- 병합 ---------- */
const classesIn = p => uniq(p.students.map(s => s.old_class).filter(Boolean)).sort(classCmp);
function mergeClass(M, O, oc) {
  if (M.grade_id !== O.grade_id) throw new Error('다른 학년(또는 다른 학년도)의 파일이라 병합할 수 없습니다.');
  const theirs = O.students.filter(s => s.old_class === oc); if (!theirs.length) throw new Error(`이 파일에는 ${oc}반 학생이 없습니다.`);
  const mine = index(M), ids = new Set(theirs.map(s => s.id)), removed = M.students.filter(s => s.old_class === oc && !ids.has(s.id)).length, keep = M.students.filter(s => s.old_class !== oc && !ids.has(s.id)); let added = 0, updated = 0;
  const merged = theirs.map(s => { const c = clone(s), cur = mine.get(s.id); if (cur) { c.new_class = cur.new_class; c.locked = cur.locked; c.fixed_no = cur.fixed_no; updated++; } else { c.new_class = null; c.locked = false; added++; } return c; });
  M.students = [...keep, ...merged].sort(by(oldOrder));
  const known = new Set(M.tag_defs.map(t => t.id)); for (const t of O.tag_defs) if (!known.has(t.id)) { M.tag_defs.push(clone(t)); known.add(t.id); }
  const rels = O.relations.filter(r => r.owner === oc).map(clone); M.relations = [...M.relations.filter(r => r.owner !== oc), ...rels];
  const grps = O.groups.filter(g => g.owner === oc).map(clone); M.groups = [...M.groups.filter(g => g.owner !== oc), ...grps];
  const rk = r => r.kind + '|' + [r.a, r.b].sort().join(), gk = g => g.kind + '|' + [...g.members].sort().join(), hr = new Set(M.relations.map(rk)), hg = new Set(M.groups.map(gk));
  for (const r of O.relations) if (r.owner === '' && !hr.has(rk(r)) && (ids.has(r.a) || ids.has(r.b))) { const e = { ...clone(r), owner: oc }; M.relations.push(e); rels.push(e); hr.add(rk(r)); }
  for (const g of O.groups) if (g.owner === '' && !hg.has(gk(g)) && g.members.some(m => ids.has(m))) { const e = { ...clone(g), owner: oc }; M.groups.push(e); grps.push(e); hg.add(gk(g)); }
  if (O.done_classes.includes(oc) && !M.done_classes.includes(oc)) M.done_classes.push(oc); if (!M.merged_classes.includes(oc)) M.merged_classes.push(oc);
  refreshOld(M); cleanup(M); addLog(M, `${oc}반 입력 병합 (학생 ${merged.length}명)`);
  return { students: merged.length, added, updated, removed, relations: rels.length, groups: grps.length };
}

/* ---------- 연습용 가상 학년 ---------- */
const SUR = [...'김이박최정강조윤장임한오서신권황안송류전홍고문양손배백허유남심노하곽성차주우구'];
const BOY = '가온 도윤 하준 서준 이안 주원 건우 우진 선우 연우 민재 현우 지호 준서 유준 시우 예준 은우 지후 태윤 로운 한결 다온 새벽'.split(' ');
const GIRL = '서아 하윤 지안 서윤 아린 하은 지유 수아 채원 다은 예린 소율 나은 유나 시아 윤서 아윤 하린 지우 서연 보민 라온 이솔 가을'.split(' ');
function sample(seed = 7) {
  const r = rng(seed), ri = (a, b) => a + Math.floor(r() * (b - a + 1)), ch = a => a[Math.floor(r() * a.length)], shuf = a => { for (let i = a.length - 1; i > 0; i--) { const j = ri(0, i); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const p = project({ school: '가상초등학교', grade: 5 }); p.settings.new_class_count = 5; const tag = tagDef({ name: '건강 유의' }); p.tag_defs.push(tag);
  for (let c = 1; c <= 5; c++) {
    const n = 24 + ch([-1, 0, 0, 1]), b = Math.floor(n / 2) + ri(0, 1), bn = shuf([...BOY]), gn = shuf([...GIRL]), L = [];
    for (let i = 0; i < n; i++) L.push([ch(SUR) + (i < b ? bn[i] : gn[i - b]), i < b ? '남' : '여']);
    L.sort((x, y) => cmp(x[0], y[0])).forEach(([name, gender], i) => { const lv = r(); p.students.push(student({ old_class: String(c), old_no: i + 1, name, gender, birth: `2015-${String(ri(1, 12)).padStart(2, '0')}-${String(ri(1, 28)).padStart(2, '0')}`, level: lv < 0.3 ? '상' : lv < 0.8 ? '중' : '하', ace: r() < 0.1, care: r() < 0.08 ? 2 : r() < 0.12 ? 1 : 0, learn: r() < 0.08, multi: r() < 0.06, tags: r() < 0.04 ? [tag.id] : [] })); });
  }
  const S = p.students, some = (n, same) => { const o = String(ri(1, 5)), pool = same ? S.filter(s => s.old_class === o) : S; return shuf([...pool]).slice(0, n); };
  some(3, false).forEach(s => { s.special = true; s.memo = '특수학급 시간표와 겹치지 않게 협의 필요 (예시 메모)'; }); some(2, false).forEach(s => { s.leaving = true; });
  for (const [k, n] of [['sep_hard', 4], ['sep_soft', 6], ['together', 3]]) for (let i = 0; i < n; i++) { const [a, b] = some(2, r() < 0.7); p.relations.push(relation({ kind: k, a: a.id, b: b.id, owner: a.old_class })); }
  for (const w of ['together', 'separate']) { const g = ch(GENDERS), [a, ...rest] = shuf(S.filter(s => s.gender === g && !p.groups.some(x => x.members.includes(s.id)))), b = rest.find(s => s.name.slice(1) !== a.name.slice(1) && !p.relations.some(x => [x.a, x.b].includes(a.id) && [x.a, x.b].includes(s.id)) && !S.some(x => x.name === a.name[0] + s.name.slice(1))), sn = a.name[0]; b.name = sn + b.name.slice(1); b.birth = a.birth; p.groups.push(group({ kind: 'twin', name: `${sn}○○ 쌍둥이`, members: [a.id, b.id], wish: w, owner: a.old_class })); }
  for (let i = 1; i <= 2; i++) { const o = String(i + 1), g = i === 1 ? '여' : '남', m = shuf(S.filter(s => s.old_class === o && s.gender === g)).slice(0, 4); p.groups.push(group({ kind: 'clique', name: '무리 ' + i, members: m.map(s => s.id), max_per_class: 2, owner: o })); }
  some(8, false).forEach(s => { s.friends = shuf(S.filter(x => x.old_class === s.old_class && x !== s)).slice(0, 2).map(x => x.id); });
  p.done_classes = ['1', '2', '3', '4', '5']; refreshOld(p); cleanup(p); return p;
}

return { APP_ID, GENDERS, LEVELS, CARE_LABELS, REL_LABELS, GROUP_LABELS, WISH_LABELS, IMPORTANCE_LABELS, CRITERIA, RULE_TAGS, LEAVING_NUMBER, SORT_KEYS, BOOL_KEYS, BOOL_LABELS, EFFORT_LABELS, FIELD_KEYS, FIELD_LABELS, HINTS,
  cmp, by, uniq, range, isDigits, classKey, classCmp, newId, student, relation, group, tagDef, project, settings, fromDict, clone, newGrade, title, className, classNames, oldClassLabel, oldLabel, label, index, sortedStudents, oldOrder, validClass, classAdjust, specialWeight,
  refreshOld, cleanup, addLog, sanitize, isBool, getCheck, setCheck, setAny, normClass, normNo, norm, parsePasted, detectColumns, rowsToRecords, addRecords, weight, Problem, State, evaluateCost, assignmentOf, applyAssignment, generate, drain, candidates, suggestSwaps, refine,
  fmt, analyze, precheck, placeExtra, headcount, numbering, numbers, setFixedNumber, members, flags, classesIn, mergeClass, sample };
});
