/* 반편성 프로 웹 — 파일 처리: .cpro(암호화) · 엑셀 · 한글(HWPX) 양식 채우기
   모든 처리는 브라우저 안에서만 한다. 서버로 보내는 코드가 없다. */
'use strict';
const CF = (() => {
const te = new TextEncoder(), td = new TextDecoder();
const esc = t => String(t == null ? '' : t).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/* ---------- .cpro : MAGIC | salt16 | nonce12 | AES-256-GCM(zlib(JSON)), 열쇠는 scrypt ---------- */
const MAGIC = new Uint8Array([...te.encode('CLASSPRO'), 1]);
const rnd = n => crypto.getRandomValues(new Uint8Array(n));
async function makeKey(pw, salt = rnd(16)) {
  if (!crypto.subtle) throw new Error('이 주소에서는 암호화를 쓸 수 없습니다. https 주소로 열어 주세요.');
  const raw = await scryptAsync(te.encode(pw), salt, { N: 32768, r: 8, p: 1, dkLen: 32 });
  return { salt, key: await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']) };
}
async function sealWith(k, project) {
  const nonce = rnd(12), body = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce, additionalData: MAGIC }, k.key, fflate.zlibSync(te.encode(JSON.stringify(project)))));
  const out = new Uint8Array(MAGIC.length + 28 + body.length); out.set(MAGIC); out.set(k.salt, MAGIC.length); out.set(nonce, MAGIC.length + 16); out.set(body, MAGIC.length + 28); return out;
}
const seal = async (project, pw) => sealWith(await makeKey(pw), project);
const isCpro = b => b.length > MAGIC.length + 28 && MAGIC.every((x, i) => b[i] === x);
class WrongPassword extends Error {}
async function open(bytes, pw) {
  if (!isCpro(bytes)) throw new Error('반편성 프로 파일(.cpro)이 아닙니다.');
  const m = MAGIC.length, k = await makeKey(pw, bytes.slice(m, m + 16)); let plain;
  try { plain = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(m + 16, m + 28), additionalData: MAGIC }, k.key, bytes.slice(m + 28))); } catch (e) { throw new WrongPassword('비밀번호가 맞지 않거나 파일이 손상되었습니다.'); }
  let d; try { d = JSON.parse(td.decode(fflate.unzlibSync(plain))); } catch (e) { throw new Error('파일 내용을 읽을 수 없습니다.'); }
  return CP.fromDict(d);
}

/* ---------- 표 파일 읽기 ---------- */
function decodeText(b) {
  if ((b[0] === 0xff && b[1] === 0xfe) || (b[0] === 0xfe && b[1] === 0xff)) return new TextDecoder(b[0] === 0xff ? 'utf-16le' : 'utf-16be').decode(b);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch (e) { return new TextDecoder('euc-kr').decode(b); }
}
const isZip = b => b[0] === 0x50 && b[1] === 0x4b, isOle = b => b[0] === 0xd0 && b[1] === 0xcf && b[2] === 0x11 && b[3] === 0xe0;
function cellText(c) {
  if (!c || c.v == null) return '';
  if (c.t === 'd' || c.v instanceof Date) return c.v.toISOString().slice(0, 10);
  if (c.t === 'n') { if (c.z && XLSX.SSF.is_date(c.z)) { const d = XLSX.SSF.parse_date_code(c.v); if (d) return `${d.y}-${String(d.m).padStart(2, '0')}-${String(d.d).padStart(2, '0')}`; } return String(c.v); }
  if (c.t === 'e') return ''; return String(c.v).trim();
}
function sheetRows(ws) {
  if (!ws || !ws['!ref']) return []; const r = XLSX.utils.decode_range(ws['!ref']), rows = [];
  const er = Math.min(r.e.r, 5000), ec = Math.min(r.e.c, 200);
  for (let y = 0; y <= er; y++) { const row = []; for (let x = 0; x <= ec; x++) row.push(cellText(ws[XLSX.utils.encode_cell({ r: y, c: x })])); rows.push(row); }
  while (rows.length && !rows[rows.length - 1].some(Boolean)) rows.pop(); return rows;
}
function parseCsv(text, sep) {
  const rows = []; let row = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) { const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; } else if (c === '"' && !cur) q = true;
    else if (c === sep) { row.push(cur.trim()); cur = ''; } else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cur.trim()); rows.push(row); row = []; cur = ''; } else cur += c; }
  if (cur || row.length) { row.push(cur.trim()); rows.push(row); } return rows;
}
function readTable(bytes, name = '') {
  if (isZip(bytes) || isOle(bytes)) {
    let wb; try { wb = XLSX.read(bytes, { type: 'array', cellNF: true, cellHTML: false, cellFormula: false }); } catch (e) { throw new Error(/password|encrypt/i.test(e.message) ? '암호가 걸린 엑셀 파일입니다. 암호를 푼 뒤 다시 넣어 주세요.' : '엑셀 파일을 읽지 못했습니다. 엑셀에서 .xlsx로 다시 저장해 보세요.'); }
    return sheetRows(wb.Sheets[wb.SheetNames[0]]);
  }
  const t = decodeText(bytes).replace(/^\ufeff/, ''), head = t.slice(0, 3000).toLowerCase();
  if (head.includes('urn:schemas-microsoft-com:office:spreadsheet')) { const wb = XLSX.read(t, { type: 'string', cellNF: true }); return sheetRows(wb.Sheets[wb.SheetNames[0]]); }
  if (head.includes('<table') || head.includes('<html')) {
    const ts = [...new DOMParser().parseFromString(t, 'text/html').querySelectorAll('table')].map(tb => [...tb.rows].map(r => [...r.cells].flatMap(c => [c.textContent.replace(/\s+/g, ' ').trim(), ...Array(Math.min(50, c.colSpan) - 1).fill('')])));
    if (!ts.length) throw new Error('파일 안에서 표를 찾지 못했습니다.'); return ts.sort((a, b) => b.length - a.length)[0];
  }
  if (!/\.(csv|txt|tsv)$/i.test(name)) throw new Error('엑셀(.xlsx, .xls) 또는 CSV 파일만 가져올 수 있습니다.');
  const rows = parseCsv(t, (head.match(/\t/g) || []).length > (head.match(/,/g) || []).length ? '\t' : ','); while (rows.length && !rows[rows.length - 1].some(Boolean)) rows.pop(); return rows;
}

/* ---------- 엑셀 쓰기 (표 선은 모두 같은 굵기의 가는 실선 하나로) ---------- */
const colName = c => { let s = ''; c++; while (c) { c--; s = String.fromCharCode(65 + c % 26) + s; c = Math.floor(c / 26); } return s; };
const XH = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main', RNS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
/* 셀 모양 번호: 0 기본 · 1 제목칸 · 2 가운데 · 3 왼쪽(줄바꿈) · 4 큰 제목 · 5 선택 항목 제목칸 · 6 안내 글(선 없음) */
const STYLES = XH + `<styleSheet xmlns="${NS}"><fonts count="4"><font><sz val="11"/><name val="맑은 고딕"/></font><font><b/><sz val="11"/><color rgb="FF13295B"/><name val="맑은 고딕"/></font><font><b/><sz val="15"/><color rgb="FF13295B"/><name val="맑은 고딕"/></font><font><b/><sz val="11"/><color rgb="FF5F6B7A"/><name val="맑은 고딕"/></font></fonts><fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFDDE7F3"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFEEF1F5"/></patternFill></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border>${['left', 'right', 'top', 'bottom'].map(k => `<${k} style="thin"><color rgb="FF9AA7B8"/></${k}>`).join('')}<diagonal/></border></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="7"><xf xfId="0"/>${[[1, 2, 1, 'center'], [0, 0, 1, 'center'], [0, 0, 1, 'left'], [2, 0, 0, 'left'], [3, 3, 1, 'center'], [0, 0, 0, 'left']].map(([f, l, b, a], i) => `<xf xfId="0" fontId="${f}" fillId="${l}" borderId="${b}" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="${a}" vertical="center"${i === 2 ? ' wrapText="1"' : ''}/></xf>`).join('')}</cellXfs><cellStyles count="1"><cellStyle name="표준" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
/* sheets: [{name, widths, rows:[[값|{v,s}]], header:true, landscape, extra}] */
function writeXlsx(sheets) {
  const f = {}, z = s => te.encode(s);
  sheets.forEach((s, i) => {
    const body = s.rows.map((r, y) => `<row r="${y + 1}"${y === 0 && s.header ? ' ht="24" customHeight="1"' : ''}>${r.map((c, x) => { const o = c && typeof c === 'object' ? c : { v: c, s: s.header && y === 0 ? 1 : s.plain ?? 2 }, ref = colName(x) + (y + 1); return o.v === '' || o.v == null ? `<c r="${ref}" s="${o.s}"/>` : typeof o.v === 'number' ? `<c r="${ref}" s="${o.s}"><v>${o.v}</v></c>` : `<c r="${ref}" s="${o.s}" t="inlineStr"><is><t xml:space="preserve">${esc(o.v)}</t></is></c>`; }).join('')}</row>`).join('');
    f[`xl/worksheets/sheet${i + 1}.xml`] = z(XH + `<worksheet xmlns="${NS}"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView workbookViewId="0"${i ? '' : ' tabSelected="1"'}${s.header ? '' : ' showGridLines="0"'}>${s.header ? '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>' : ''}</sheetView></sheetViews><sheetFormatPr defaultRowHeight="18"/><cols>${s.widths.map((w, x) => `<col min="${x + 1}" max="${x + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${body}</sheetData>${s.extra || ''}<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="${s.landscape ? 'landscape' : 'portrait'}" fitToHeight="0"/></worksheet>`);
  });
  const titles = sheets.map((s, i) => (s.header ? `<definedName name="_xlnm.Print_Titles" localSheetId="${i}">'${esc(s.name)}'!$1:$1</definedName>` : '')).join('');
  f['xl/workbook.xml'] = z(XH + `<workbook xmlns="${NS}" xmlns:r="${RNS}"><sheets>${sheets.map((s, i) => `<sheet name="${esc(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets>${titles ? `<definedNames>${titles}</definedNames>` : ''}</workbook>`);
  f['xl/_rels/workbook.xml.rels'] = z(XH + `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((s, i) => `<Relationship Id="rId${i + 1}" Type="${RNS}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="${RNS}/styles" Target="styles.xml"/></Relationships>`);
  f['xl/styles.xml'] = z(STYLES);
  f['_rels/.rels'] = z(XH + `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${RNS}/officeDocument" Target="xl/workbook.xml"/></Relationships>`);
  f['[Content_Types].xml'] = z(XH + `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((s, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`);
  return fflate.zipSync(f);
}
const clsNo = c => (CP.isDigits(c) ? +c : c);
function rosterTemplate(grade) {
  const H = [1, 1, 1, 1, 1, 5, 5].map((s, i) => ({ v: ['학년', '반', '번호', '이름', '성별', '생년월일(선택)', '주거지(선택)'][i], s }));
  const rows = [H]; for (let i = 0; i < 300; i++) rows.push([grade || '', '', '', '', '', '', ''].map((v, x) => ({ v: x ? v : '', s: 2 })));
  const T = (v, s = 6) => [{ v, s }], ex = [[grade, 1, 1, '김가온', '남', '', ''], [grade, 1, 2, '이서아', '여', '', ''], [grade, 2, 1, '박도윤', '남', '', '']];
  return writeXlsx([
    { name: '명렬표', header: true, widths: [8, 8, 8, 14, 8, 16, 18], rows, extra: '<dataValidations count="1"><dataValidation type="list" allowBlank="1" showErrorMessage="1" errorTitle="성별" error="남 또는 여 가운데 하나를 골라 주세요." sqref="E2:E3000"><formula1>"남,여"</formula1></dataValidation></dataValidations>' },
    { name: '작성 방법', widths: [14, 10, 10, 14, 10, 16, 18], plain: 6, rows: [T('명렬표 양식 작성 방법', 4), T(''), T("1. '명렬표' 시트의 둘째 줄부터 한 줄에 한 명씩, 학년 전체 학생을 적습니다. 1반 아래에 2반, 3반을 이어서 적으면 됩니다."), T('2. 첫 줄의 제목은 고치거나 지우지 마세요.'), T(`3. '학년' 칸에는 지금(편성 전) 학년 숫자(${grade})를 적습니다. 다른 숫자가 적힌 줄은 가져올 때 빠집니다. 비워 두어도 됩니다.`), T('4. 성별은 남 또는 여로 적습니다. 성비를 맞추는 데 쓰이므로 꼭 적어 주세요.'), T('5. 생년월일과 주거지는 비워 두어도 됩니다. 주거지는 신입생을 고루 섞을 때만 씁니다.'), T(''), T('예시', 4), H, ...ex.map(r => r.map(v => ({ v, s: 2 })))] }]);
}
function exportXlsx(p, sensitive) {
  const nums = CP.numbers(p), S = p.students, placed = S.filter(s => CP.validClass(p, s.new_class)).sort(CP.by(s => [s.new_class, nums.get(s.id) ?? 1e6, s.name])), sh = [], no = s => nums.get(s.id) ?? '';
  if (!sensitive) {
    sh.push({ name: '새 반 명단', header: true, widths: [9, 9, 9, 14, 7, 10, 9, 10], rows: [['새 학년', '새 반', '새 번호', '이름', '성별', '이전 학년', '이전 반', '이전 번호'], ...placed.map(s => [CP.newGrade(p), CP.className(p, s.new_class).replace(/반$/, ''), no(s), s.name, s.gender, p.grade || '', clsNo(s.old_class), s.old_no || ''].map((v, i) => (i === 1 ? clsNo(v) : v)))] });
    sh.push({ name: '이전 반 기준', header: true, widths: [10, 9, 10, 14, 7, 9, 9], rows: [['이전 학년', '이전 반', '이전 번호', '이름', '성별', '새 반', '새 번호'], ...CP.sortedStudents(p).map(s => [p.grade || '', clsNo(s.old_class), s.old_no || '', s.name, s.gender, CP.className(p, s.new_class), no(s)])] });
    sh.push({ name: '재적수 확인', header: true, widths: [10, 8, 8, 12, 8], rows: [['반', '남', '여', '성별 미입력', '계'], ...CP.headcount(p)] });
    for (let c = 0; c < p.settings.new_class_count; c++) sh.push({ name: CP.className(p, c), header: true, widths: [9, 14, 7, 9, 10], rows: [['번호', '이름', '성별', '이전 반', '이전 번호'], ...CP.members(p, c, nums).map(s => [no(s), s.name, s.gender, clsNo(s.old_class), s.old_no || ''])] });
  } else {
    sh.push({ name: '협의용(대외비)', header: true, landscape: true, widths: [9, 9, 14, 7, 9, 10, 7, 32, 50], rows: [['새 반', '새 번호', '이름', '성별', '이전 반', '이전 번호', '학력', '특성', '메모'], ...placed.map(s => [CP.className(p, s.new_class), no(s), s.name, s.gender, clsNo(s.old_class), s.old_no || '', s.level, { v: CP.flags(p, s).join(', '), s: 3 }, { v: s.memo, s: 3 }])] });
    const a = CP.analyze(p); sh.push({ name: '균형표', header: true, widths: [26, ...a.names.map(() => 9), 8], rows: [['항목', ...a.names, '차이'], ...a.rows.map(r => [r.label, ...r.values, +r.gap.toFixed(1)])] });
    sh.push({ name: '확인할 사항', header: true, widths: [10, 100], rows: [['구분', '내용'], ...a.issues.map(i => [{ hard: '필수', warn: '확인', balance: '균형', info: '참고' }[i.level], { v: i.text, s: 3 }])] });
  }
  return writeXlsx(sh);
}

/* ---------- 엑셀 양식 채우기 : 원본의 해당 칸 값만 바꾸고 나머지(서식·매크로)는 그대로 둔다 ---------- */
const EXCEL_ROLES = [['old_class', '(찾기) 현재 반'], ['old_no', '(찾기) 현재 번호'], ['name', '(찾기) 이름'], ['new_grade', '(채움) 새 학년'], ['new_class', '(채움) 새 반'], ['new_no', '(채움) 새 번호']];
const TARGET = ['new_grade', 'new_class', 'new_no'], TWORDS = ['진급', '새', '신학년', '배정', '편성', '차년도', '다음', '내년', '익년'];
function detectExcelRoles(rows) {
  const { header } = CP.detectColumns(rows), roles = {}; if (header < 0) return { header, roles }; const H = CP.HINTS, used = new Set(), put = (c, r) => { if (!used.has(r)) { roles[c] = r; used.add(r); } };
  rows[header].forEach((raw, i) => { const c = CP.norm(raw); if (!c) return; const t = TWORDS.some(w => c.includes(w));
    if (t && c.includes('학년') && !c.includes('반') && !c.includes('번')) put(i, 'new_grade'); else if (t && c.includes('번')) put(i, 'new_no'); else if (t && (c.includes('반') || c.includes('학급'))) put(i, 'new_class');
    else if (H.name.includes(c)) put(i, 'name'); else if (H.old_class.includes(c) || ['현재반', '현반', '이전반', '현학급', '현재학급', '원반'].includes(c)) put(i, 'old_class'); else if (H.old_no.includes(c) || ['현재번호', '현번호', '이전번호', '원번호'].includes(c)) put(i, 'old_no'); });
  return { header, roles };
}
function formatClass(p, c, style) { if (!CP.validClass(p, c)) return ''; const n = CP.className(p, c); return style === 'plain' && n.endsWith('반') && n.length > 1 ? n.slice(0, -1) : n; }
const parseXml = b => { const d = new DOMParser().parseFromString(typeof b === 'string' ? b : td.decode(b), 'application/xml'); if (d.getElementsByTagName('parsererror').length) throw new Error('파일 속 문서를 읽지 못했습니다.'); return d; };
const serial = d => { const s = new XMLSerializer().serializeToString(d); return te.encode((s.startsWith('<?xml') ? '' : XH) + s); };
const byTag = (d, n) => [...d.getElementsByTagNameNS('*', n)];
function fillExcel(p, bytes, name, rows, header, roles, style) {
  const col = Object.fromEntries(Object.entries(roles).map(([c, r]) => [r, +c])); if (col.name == null) throw new Error('이름이 들어 있는 열을 골라 주세요.');
  const targets = TARGET.filter(r => col[r] != null); if (!targets.length) throw new Error("'새 반'이나 '새 번호'를 채울 열을 하나 이상 골라 주세요.");
  const nums = CP.numbers(p), rep = { filled: 0, unmatched: [], missing: [], notes: [] }, used = new Set(), writes = [], full = new Map(), part = new Map(), nm = new Map(), push = (m, k, s) => (m.get(k) || m.set(k, []).get(k)).push(s);
  for (const s of p.students) { const n = s.name.trim(); push(full, `${s.old_class}|${s.old_no}|${n}`, s); push(part, `${s.old_class}|${n}`, s); push(nm, n, s); }
  const only = a => (a && a.length === 1 ? a[0] : null);
  for (let r = header + 1; r < rows.length; r++) {
    const g = k => (col[k] == null ? '' : String(rows[r][col[k]] || '').trim()), n = g('name'); if (!n || CP.HINTS.name.includes(CP.norm(n))) continue;
    const oc = CP.normClass(g('old_class')), on = CP.normNo(g('old_no')), where = `${r + 1}번째 줄 ${[oc && oc + '반', on && on + '번', n].filter(Boolean).join(' ')}`;
    const s = only(full.get(`${oc}|${on}|${n}`)) || only(part.get(`${oc}|${n}`)) || only(nm.get(n));
    if (!s) { rep.unmatched.push(where + ': 편성 명단에서 찾지 못함'); continue; } if (used.has(s.id)) { rep.unmatched.push(where + ': 같은 학생이 양식에 두 번 나옴'); continue; }
    if (!CP.validClass(p, s.new_class)) { rep.unmatched.push(where + ': 아직 반이 정해지지 않음'); continue; }
    const v = { new_grade: String(CP.newGrade(p)), new_class: formatClass(p, s.new_class, style), new_no: String(nums.get(s.id) ?? '') }; targets.forEach(t => writes.push([r, col[t], v[t]])); used.add(s.id); rep.filled++;
  }
  rep.missing = CP.sortedStudents(p).filter(s => !used.has(s.id)).map(CP.label);
  const cv = t => (/^(0|[1-9]\d*)$/.test(t) ? +t : t);
  if (!isZip(bytes)) {
    const g = rows.map(r => [...r]); for (const [r, c, t] of writes) { while (g[r].length <= c) g[r].push(''); g[r][c] = t; } const w = Math.max(...g.map(r => r.length));
    rep.notes.push('옛 형식 양식이라 값만 옮겨 .xlsx로 저장했습니다. (서식은 빠짐) 나이스가 .xls만 받으면 엑셀에서 다시 저장해 주세요.');
    return { rep, ext: '.xlsx', bytes: writeXlsx([{ name: '양식', widths: Array(w).fill(12), rows: g.map(r => { while (r.length < w) r.push(''); return r.map(v => ({ v: cv(v), s: 2 })); }) }]) };
  }
  const z = fflate.unzipSync(bytes), wbx = parseXml(z['xl/workbook.xml']), rid = byTag(wbx, 'sheet')[0].getAttributeNS(RNS, 'id'), rels = parseXml(z['xl/_rels/workbook.xml.rels']);
  const tg = byTag(rels, 'Relationship').find(x => x.getAttribute('Id') === rid).getAttribute('Target'), path = tg.startsWith('/') ? tg.slice(1) : 'xl/' + tg, d = parseXml(z[path]), sd = byTag(d, 'sheetData')[0], ns = sd.namespaceURI;
  const merged = byTag(d, 'mergeCell').map(m => XLSX.utils.decode_range(m.getAttribute('ref'))), rowEl = new Map([...sd.children].map(r => [+r.getAttribute('r'), r])); let skip = 0, dropCalc = false;
  for (const [r, c, t] of writes) {
    if (merged.some(m => r >= m.s.r && r <= m.e.r && c >= m.s.c && c <= m.e.c && !(r === m.s.r && c === m.s.c))) { skip++; continue; }
    let R = rowEl.get(r + 1); if (!R) { R = d.createElementNS(ns, 'row'); R.setAttribute('r', r + 1); const nx = [...rowEl.keys()].filter(k => k > r + 1).sort((a, b) => a - b)[0]; sd.insertBefore(R, nx ? rowEl.get(nx) : null); rowEl.set(r + 1, R); }
    const ref = colName(c) + (r + 1); let C = [...R.children].find(x => x.getAttribute('r') === ref);
    if (!C) { C = d.createElementNS(ns, 'c'); C.setAttribute('r', ref); R.insertBefore(C, [...R.children].find(x => XLSX.utils.decode_cell(x.getAttribute('r') || 'A1').c > c) || null); R.removeAttribute('spans'); }
    if (byTag(C, 'f').length) dropCalc = true; while (C.firstChild) C.removeChild(C.firstChild); C.removeAttribute('t'); const v = cv(t); if (v === '') continue;
    if (typeof v === 'number') { const e = d.createElementNS(ns, 'v'); e.textContent = v; C.appendChild(e); } else { C.setAttribute('t', 'inlineStr'); const is = d.createElementNS(ns, 'is'), e = d.createElementNS(ns, 't'); e.textContent = v; is.appendChild(e); C.appendChild(is); }
  }
  if (skip) rep.notes.push(`병합된 칸 ${skip}곳에는 쓰지 못했습니다.`);
  z[path] = serial(d);
  if (dropCalc && z['xl/calcChain.xml']) { delete z['xl/calcChain.xml']; byTag(rels, 'Relationship').filter(x => /calcChain/.test(x.getAttribute('Target'))).forEach(x => x.remove()); z['xl/_rels/workbook.xml.rels'] = serial(rels); const ct = parseXml(z['[Content_Types].xml']); byTag(ct, 'Override').filter(x => /calcChain/.test(x.getAttribute('PartName'))).forEach(x => x.remove()); z['[Content_Types].xml'] = serial(ct); }
  return { rep, ext: /\.xlsm$/i.test(name) ? '.xlsm' : '.xlsx', bytes: fflate.zipSync(z) };
}

/* ---------- 한글(HWPX) 양식 채우기 ---------- */
const HWPX_ROLES = [['seq', '연번 (1, 2, 3 …)'], ['new_grade', '새 학년'], ['new_class', '새 반'], ['new_no', '새 번호'], ['name', '이름'], ['gender', '성별'], ['old_grade', '이전 학년'], ['old_class', '이전 반'], ['old_no', '이전 번호'], ['old_both', '이전 반-번호 (예: 3-12)'], ['birth', '생년월일']];
const GROUP_MODES = [['new', '새 반별로 (반마다 한 부씩)'], ['old', '이전 반별로 (반마다 한 부씩)'], ['all_new', '학년 전체를 한 표에 (새 반·번호 순)'], ['all_old', '학년 전체를 한 표에 (이전 반·번호 순)']];
const SECTION_ONLY = new Set(['pageNum', 'footer', 'pageNumCtrl', 'colPr', 'pageHiding', 'header', 'secPr', 'newNum']);
const kids = (e, n) => [...e.children].filter(x => x.localName === n), kid = (e, n) => [...e.children].find(x => x.localName === n) || null, deep = (e, n) => { const r = [...e.getElementsByTagNameNS('*', n)]; if (e.localName === n) r.unshift(e); return r; };
const int = (v, d = 0) => { const n = parseInt(v, 10); return Number.isFinite(n) ? n : d; };
const paraT = p => kids(p, 'run').flatMap(r => kids(r, 't')), dropCache = p => kids(p, 'linesegarray').forEach(x => x.remove());
const cellTxt = tc => { const s = kid(tc, 'subList'); return s ? kids(s, 'p').map(p => paraT(p).map(t => t.textContent).join('').trim()).filter(Boolean).join(' ') : ''; };
const mk = (el, n) => el.ownerDocument.createElementNS(el.namespaceURI, (el.prefix ? el.prefix + ':' : '') + n);
function setPara(p, text) {
  const t = paraT(p); let f = t[0]; t.slice(1).forEach(x => x.remove());
  if (!f) { let r = kids(p, 'run')[0]; if (!r) { r = mk(p, 'run'); r.setAttribute('charPrIDRef', '0'); p.insertBefore(r, p.firstChild); } f = mk(r, 't'); r.appendChild(f); }
  f.textContent = text; dropCache(p);
}
function setCell(tc, text) { const s = kid(tc, 'subList'), ps = s ? kids(s, 'p') : []; if (!ps.length) return false; setPara(ps[0], text); ps.slice(1).forEach(o => { if (paraT(o).length) setPara(o, ''); }); return true; }
class Table {
  constructor(el) { this.el = el; this.rows = kids(el, 'tr'); this.cells = new Map(); let w = 0; this.rows.forEach((tr, r) => { let x = 0; kids(tr, 'tc').forEach(tc => { const a = kid(tc, 'cellAddr'), s = kid(tc, 'cellSpan'), c = a ? int(a.getAttribute('colAddr')) : x, cs = Math.max(1, int(s && s.getAttribute('colSpan'), 1)), rs = Math.max(1, int(s && s.getAttribute('rowSpan'), 1)); this.cells.set(r + ',' + c, { r, c, cs, rs, tc }); x = c + cs; w = Math.max(w, x); }); }); this.nr = this.rows.length; this.nc = Math.max(w, int(el.getAttribute('colCnt'))); }
  list() { return [...this.cells.values()].sort((a, b) => a.r - b.r || a.c - b.c); }
  grid() { const g = CP.range(this.nr).map(() => Array(this.nc).fill('')); for (const x of this.cells.values()) g[x.r][x.c] = cellTxt(x.tc); return g; }
  sig(r) { return this.list().filter(x => x.r === r && x.rs === 1).map(x => x.c + ':' + x.cs).join(); }
  dataRows(first, limit) { if (first >= this.nr) return []; const s = this.sig(first), o = []; for (let r = first; r < this.nr; r++) { if (this.sig(r) !== s) break; o.push(r); if (limit && o.length >= limit) break; } return o; }
}
const grow = (e, a, n) => { if (e && e.getAttribute(a) != null) e.setAttribute(a, int(e.getAttribute(a)) + n); };
function addRows(el, after, count) {
  for (let k = 0; k < count; k++, after++) {
    const T = new Table(el), src = T.rows[after], h = Math.max(0, ...T.list().filter(x => x.r === after && x.rs === 1).map(x => int((kid(x.tc, 'cellSz') || { getAttribute() {} }).getAttribute('height')))), cl = src.cloneNode(true), cc = kids(cl, 'tc'), sc = kids(src, 'tc');
    for (const x of T.cells.values()) if (x.rs > 1 && x.r <= after && after <= x.r + x.rs - 1) { kid(x.tc, 'cellSpan').setAttribute('rowSpan', x.rs + 1); grow(kid(x.tc, 'cellSz'), 'height', h); if (x.r === after) cc[sc.indexOf(x.tc)].remove(); }
    kids(cl, 'tc').forEach(tc => { setCell(tc, ''); deep(tc, 'p').forEach(dropCache); }); src.after(cl);
    kids(el, 'tr').forEach((tr, r) => kids(tr, 'tc').forEach(tc => { const a = kid(tc, 'cellAddr'); if (a) a.setAttribute('rowAddr', r); }));
    if (el.getAttribute('rowCnt') != null) el.setAttribute('rowCnt', kids(el, 'tr').length); grow(kid(el, 'sz'), 'height', h);
  }
}
function openHwpx(bytes) {
  if (isOle(bytes)) throw new Error("옛 한글 형식(.hwp) 파일입니다. 한글에서 [파일 → 다른 이름으로 저장]으로 파일 형식을 'HWPX'로 바꿔 저장한 뒤 그 파일을 넣어 주세요."); if (!isZip(bytes)) throw new Error('한글 HWPX 파일이 아닙니다. (.hwpx 파일을 골라 주세요)');
  let z; try { z = fflate.unzipSync(bytes); } catch (e) { throw new Error('파일이 손상되어 읽을 수 없습니다.'); }
  if (z['META-INF/manifest.xml'] && td.decode(z['META-INF/manifest.xml']).includes('encryption-data')) throw new Error('암호가 걸렸거나 배포용으로 잠긴 문서는 채울 수 없습니다.');
  const secs = Object.keys(z).filter(n => /^Contents\/section\d+\.xml$/.test(n)).sort((a, b) => +/\d+/.exec(a.split('/')[1])[0] - +/\d+/.exec(b.split('/')[1])[0]); if (!secs.length) throw new Error('문서 본문을 찾지 못했습니다. HWPX 파일이 맞는지 확인해 주세요.');
  const tables = []; for (const sec of secs) deep(parseXml(z[sec]).documentElement, 'tbl').forEach((el, i) => { const T = new Table(el), grid = T.grid(); if (T.nr) { const first = grid.flat().find(Boolean) || ''; tables.push({ sec, index: i, grid, spans: T.list().map(({ r, c, cs, rs }) => ({ r, c, cs, rs })), label: `표 ${tables.length + 1} · ${T.nr}줄 × ${T.nc}칸 ${first.slice(0, 14)}` }); } });
  return { z, tables };
}
function headerInfo(grid, spans, h) {
  if (h < 0 || h >= grid.length) return { texts: [], depth: 1 }; const nc = grid[h].length; if (!spans || !spans.length) return { texts: [...grid[h]], depth: 1 };
  const depth = Math.max(1, Math.min(Math.max(1, ...spans.filter(s => s.r === h).map(s => s.rs)), grid.length - h)), texts = Array(nc).fill('');
  for (let l = 0; l < depth; l++) for (const s of spans) { if (s.r !== h + l || s.c >= nc) continue; const t = grid[s.r][s.c].trim(); if (t) for (let c = s.c; c < Math.min(s.c + s.cs, nc); c++) if (!texts[c].includes(t)) texts[c] = (texts[c] + ' ' + t).trim(); }
  return { texts, depth };
}
function guessRoles(texts, mode) {
  const cells = texts.map(CP.norm), roles = {}, old = ['이전', '현재', '전학년', '구학년', '원적', '현학년', '현반', '현번호', '원반'], nw = ['새', '진급', '신학년', '배정', '편성', '차년도', '다음'], NM = [...CP.HINTS.name, '학생', '아동명', '학생성명'];
  const isO = c => old.some(w => c.includes(w)), isN = c => nw.some(w => c.includes(w)), ab = c => /반|번|학급/.test(c), ho = cells.some(c => isO(c) && ab(c)), hn = cells.some(c => isN(c) && ab(c)), plainOld = hn && !ho ? true : ho && !hn ? false : ['old', 'all_old'].includes(mode), side = c => (isN(c) ? 'new' : isO(c) ? 'old' : plainOld ? 'old' : 'new');
  cells.forEach((c, i) => { if (!c) return; const l = c.toLowerCase();
    if (NM.includes(c)) roles[i] = 'name'; else if (['성별', '성', '남녀'].includes(c)) roles[i] = 'gender'; else if (['연번', '순번', '순', 'no', '일련번호'].includes(l)) roles[i] = 'seq'; else if (CP.HINTS.birth.includes(c)) roles[i] = 'birth';
    else if (c.includes('반') && c.includes('번')) { if (side(c) === 'old') roles[i] = 'old_both'; } else if (c.includes('학년') && !c.includes('반') && !c.includes('번')) roles[i] = side(c) + '_grade';
    else if (['번호', '번', '출석번호'].includes(c) || c.endsWith('번호')) roles[i] = side(c) + '_no'; else if (['반', '학급', '반명'].includes(c) || c.endsWith('반')) roles[i] = side(c) + '_class'; });
  return roles;
}
function detectHwpxRoles(t, mode) { const NM = [...CP.HINTS.name, '학생', '아동명', '학생성명'], header = t.grid.slice(0, 15).findIndex(r => r.some(c => NM.includes(CP.norm(c)))); return { header, roles: header < 0 ? {} : guessRoles(headerInfo(t.grid, t.spans, header).texts, mode) }; }
function makeGroups(p, mode, style) {
  const nums = CP.numbers(p), d = new Date(), z = n => String(n).padStart(2, '0'), placed = p.students.filter(s => CP.validClass(p, s.new_class));
  const base = { 학년도: String(p.year), 새학년: String(CP.newGrade(p)), 이전학년: String(p.grade || ''), 학교: p.school, 오늘: `${d.getFullYear()}. ${z(d.getMonth() + 1)}. ${z(d.getDate())}.`, 새반: '', 이전반: '' };
  const ctx = (m, x) => ({ ...base, 인원: String(m.length), 남: String(m.filter(s => s.gender === '남').length), 여: String(m.filter(s => s.gender === '여').length), ...x }), byNew = CP.by(s => [s.new_class, nums.get(s.id) ?? 1e6, s.name]), byOld = CP.by(CP.oldOrder);
  if (mode === 'new') return CP.range(p.settings.new_class_count).map(c => [c, placed.filter(s => s.new_class === c).sort(byNew)]).filter(x => x[1].length).map(([c, m]) => ({ key: CP.className(p, c), students: m, ctx: ctx(m, { 새반: formatClass(p, c, style) }) }));
  if (mode === 'old') return CP.uniq(p.students.map(s => s.old_class)).sort(CP.classCmp).map(c => { const m = p.students.filter(s => s.old_class === c).sort(byOld); return { key: '이전' + (CP.isDigits(c) ? c + '반' : c || '전체'), students: m, ctx: ctx(m, { 이전반: style === 'ban' && CP.isDigits(c) ? c + '반' : c }) }; });
  const m = mode === 'all_new' ? placed.sort(byNew) : [...p.students].sort(byOld); return [{ key: '전체', students: m, ctx: ctx(m, {}) }];
}
function values(p, s, seq, nums, style) {
  return { seq: String(seq), new_grade: String(CP.newGrade(p)), new_class: formatClass(p, s.new_class, style), new_no: String(nums.get(s.id) ?? ''), name: s.name, gender: CP.GENDERS.includes(s.gender) ? s.gender : '', old_grade: String(p.grade || ''), old_class: style === 'ban' && CP.isDigits(s.old_class) ? s.old_class + '반' : s.old_class, old_no: s.old_no ? String(s.old_no) : '', old_both: s.old_class && s.old_no ? `${s.old_class}-${s.old_no}` : s.old_class, birth: s.birth };
}
function fillTable(el, header, roles, list, limit) {
  const cols = {}; Object.keys(roles).map(Number).sort((a, b) => a - b).forEach(c => (cols[roles[c]] = cols[roles[c]] || []).push(c)); const nb = Math.max(0, ...Object.values(cols).map(x => x.length)), notes = []; if (!nb) throw new Error('채울 칸이 하나도 지정되지 않았습니다.');
  const blocks = CP.range(nb).map(k => Object.entries(cols).filter(([, v]) => k < v.length).map(([r, v]) => [r, v[k]])); let T = new Table(el); const depth = headerInfo(T.grid(), T.list(), header).depth; let data = T.dataRows(header + depth, limit);
  if (!data.length) throw new Error('제목 줄 아래에 학생을 채울 줄이 없습니다. 제목 줄 위치를 확인해 주세요.');
  const cap = data.length * nb; if (list.length > cap) { const ex = Math.ceil((list.length - cap) / nb); addRows(el, data[data.length - 1], ex); T = new Table(el); data = CP.range(data.length + ex).map(i => data[0] + i); notes.push(`줄이 모자라 ${ex}줄을 늘렸습니다.`); }
  let miss = 0; list.forEach((v, i) => { const b = Math.floor(i / data.length), r = data[i % data.length]; for (const [role, c] of blocks[b]) { const x = T.cells.get(r + ',' + c); if (!x || !setCell(x.tc, v[role] || '')) miss++; } }); if (miss) notes.push(`병합된 칸 등 ${miss}곳은 채우지 못했습니다.`); return notes;
}
function replaceMarkers(els, ctx) {
  const re = /\{\{\s*([^{}\s]+)\s*\}\}/g, sw = s => s.replace(re, (m, k) => (k in ctx ? ctx[k] : m));
  for (const el of els) for (const p of deep(el, 'p')) { const t = paraT(p), j = t.map(x => x.textContent).join(''); if (!j.includes('{{')) continue; const r = sw(j); if (r === j) continue; const pc = t.map(x => sw(x.textContent)); if (pc.join('') === r) t.forEach((x, i) => { x.textContent = pc[i]; }); else { t[0].textContent = r; t.slice(1).forEach(x => { x.textContent = ''; }); } dropCache(p); }
}
function zipHwpx(z) { const o = {}; if (z.mimetype) o.mimetype = [z.mimetype, { level: 0 }]; for (const k of Object.keys(z)) if (k !== 'mimetype') o[k] = z[k]; return fflate.zipSync(o); }
function fillHwpx(p, doc, table, header, roles, { group = 'new', output = 'one', style = 'plain', limit = 0 } = {}) {
  const groups = makeGroups(p, group, style); if (!groups.some(g => g.students.length)) throw new Error('채울 학생이 없습니다. 먼저 반을 편성해 주세요.');
  const nums = CP.numbers(p), rep = { filled: 0, notes: [], unmatched: [], missing: [] }, out = [];
  const block = (els, g) => { const tb = els.flatMap(e => deep(e, 'tbl')); if (table.index >= tb.length) throw new Error('양식에서 채울 표를 찾지 못했습니다.'); for (const n of fillTable(tb[table.index], header, roles, g.students.map((s, i) => values(p, s, i + 1, nums, style)), limit)) rep.notes.push(g.key + ': ' + n); replaceMarkers(els, g.ctx); rep.filled += g.students.length; };
  const finish = d => { deep(d.documentElement, 'linesegarray').forEach(x => x.remove()); return zipHwpx({ ...doc.z, [table.sec]: serial(d) }); };
  if (output === 'each' && groups.length > 1) for (const g of groups) { const d = parseXml(doc.z[table.sec]); block([...d.documentElement.children], g); out.push([g.key, finish(d)]); }
  else {
    const d = parseXml(doc.z[table.sec]), root = d.documentElement, orig = [...root.children], blocks = [orig];
    for (let i = 1; i < groups.length; i++) {
      const cl = orig.map(e => e.cloneNode(true)); for (const e of cl) { for (const x of [...e.getElementsByTagName('*')]) if (SECTION_ONLY.has(x.localName) && x.parentNode) { const par = x.parentNode; x.remove(); if (par.localName === 'ctrl' && !par.children.length) par.remove(); } deep(e, 'tbl').forEach(t => { if (t.getAttribute('id') != null) t.setAttribute('id', 1e9 + Math.floor(Math.random() * 1e9)); }); }
      const f = cl.find(e => e.localName === 'p'); if (f) f.setAttribute('pageBreak', '1'); cl.forEach(e => root.appendChild(e)); blocks.push(cl);
    }
    blocks.forEach((b, i) => block(b, groups[i])); out.push(['', finish(d)]);
  }
  if (['new', 'all_new'].includes(group)) rep.missing = CP.sortedStudents(p).filter(s => !CP.validClass(p, s.new_class)).map(CP.label); return { rep, out };
}
/* 같은 양식인지 알아보는 지문 — 제목 줄 글자만 쓰고 학생 정보는 넣지 않는다 */
const signature = (grid, h) => (h >= 0 && grid[h] ? grid[h].length + '|' + grid[h].map(CP.norm).join('|') : '');
return { esc, makeKey, sealWith, seal, open, isCpro, WrongPassword, readTable, writeXlsx, rosterTemplate, exportXlsx, EXCEL_ROLES, detectExcelRoles, fillExcel, HWPX_ROLES, GROUP_MODES, openHwpx, headerInfo, guessRoles, detectHwpxRoles, fillHwpx, signature, parseXml, colName, zip: fflate.zipSync };
})();
