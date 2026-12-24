/* Assembler cú pháp AVRASM2 (Microchip Studio) cho ATmega324P + disassembler + đọc/ghi Intel HEX. */
(function (root) {
'use strict';
const DEFS = root.M324DEFS || (typeof require !== 'undefined' ? require('./defs.js') : '');
class AsmErr extends Error {}
const err = m => { throw new AsmErr(m); };

/* ---- Biểu thức ---- */
const TOK = /\s*(?:(0x[0-9a-f_]+|\$[0-9a-f_]+|0b[01_]+|\d[\d_]*(?:\.\d+)?)|('(?:\\.|[^\\])')|([a-z_.][\w.]*)|(<<|>>|<=|>=|==|!=|&&|\|\||[-+*\/%&|^~!<>()?:,]))/iy;
function lex(s) {
  const out = []; TOK.lastIndex = 0; let p = 0; s = s.trimEnd();
  while (p < s.length) {
    TOK.lastIndex = p; const m = TOK.exec(s); if (!m) err(`Không hiểu ký tự "${s.slice(p).trim()[0]}" trong biểu thức`);
    p = TOK.lastIndex;
    if (m[1] !== undefined) {
      const t = m[1].replace(/_/g, '').toLowerCase(); let v;
      if (t.startsWith('0x')) v = parseInt(t.slice(2), 16); else if (t[0] === '$') v = parseInt(t.slice(1), 16); else if (t.startsWith('0b')) v = parseInt(t.slice(2), 2);
      else if (t.includes('.')) v = parseFloat(t); else if (/^0[0-7]+$/.test(t)) v = parseInt(t, 8); else v = parseInt(t, 10);
      out.push({ n: v });
    } else if (m[2]) out.push({ n: chr(m[2].slice(1, -1)) });
    else if (m[3]) out.push({ id: m[3] }); else out.push({ o: m[4] });
  }
  return out;
}
const ESC = { n: 10, r: 13, t: 9, 0: 0, a: 7, b: 8, f: 12, v: 11, '\\': 92, "'": 39, '"': 34 };
const chr = s => s[0] === '\\' ? (ESC[s[1]] ?? s.charCodeAt(1)) : s.charCodeAt(0);
const PREC = [['||'], ['&&'], ['|'], ['^'], ['&'], ['==', '!='], ['<', '<=', '>', '>='], ['<<', '>>'], ['+', '-'], ['*', '/', '%']];
const FN = {
  low: v => v & 255, high: v => (v >> 8) & 255, byte1: v => v & 255, byte2: v => (v >> 8) & 255, byte3: v => (v >> 16) & 255, byte4: v => (v >>> 24) & 255, lwrd: v => v & 65535, hwrd: v => (v >>> 16) & 65535,
  page: v => (v >> 16) & 63, exp2: v => 2 ** v, log2: v => Math.floor(Math.log2(v)), int: v => Math.trunc(v), frac: v => v - Math.trunc(v), abs: v => Math.abs(v), q7: v => Math.round(v * 128), q15: v => Math.round(v * 32768)
};
function evalExpr(src, look, pc) {
  const t = lex(src); let i = 0; if (!t.length) err('Thiếu toán hạng');
  const isO = o => t[i] && t[i].o === o, eat = o => { if (!isO(o)) err(`Thiếu "${o}" trong biểu thức "${src.trim()}"`); i++; };
  function prim() {
    const k = t[i++]; if (!k) err(`Biểu thức "${src.trim()}" chưa đủ`);
    if ('n' in k) return k.n;
    if (k.o === '(') { const v = tern(); eat(')'); return v; }
    if (k.o === '-') return -prim(); if (k.o === '+') return prim(); if (k.o === '~') return ~prim(); if (k.o === '!') return prim() ? 0 : 1;
    if (k.id) {
      const L = k.id.toLowerCase();
      if (isO('(') && L === 'defined') { i++; const q = t[i++]; eat(')'); return look(q.id, true) === undefined ? 0 : 1; }
      if (isO('(') && FN[L]) { i++; const v = tern(); eat(')'); return FN[L](v); }
      if (L === 'pc') return pc; return look(k.id);
    }
    err(`Biểu thức "${src.trim()}" sai cú pháp`);
  }
  function bin(l) {
    if (l === PREC.length) return prim();
    let a = bin(l + 1);
    while (t[i] && PREC[l].includes(t[i].o)) {
      const o = t[i++].o, b = bin(l + 1);
      switch (o) {
        case '||': a = a || b ? 1 : 0; break; case '&&': a = a && b ? 1 : 0; break; case '|': a |= b; break; case '^': a ^= b; break; case '&': a &= b; break;
        case '==': a = a === b ? 1 : 0; break; case '!=': a = a !== b ? 1 : 0; break; case '<': a = a < b ? 1 : 0; break; case '<=': a = a <= b ? 1 : 0; break; case '>': a = a > b ? 1 : 0; break; case '>=': a = a >= b ? 1 : 0; break;
        case '<<': a = b > 31 ? 0 : a * 2 ** b | 0; break; case '>>': a >>= b; break; case '+': a += b; break; case '-': a -= b; break; case '*': a *= b; break;
        case '/': if (!b) err('Chia cho 0'); a = Number.isInteger(a) && Number.isInteger(b) ? Math.trunc(a / b) : a / b; break; case '%': a %= b; break;
      }
    }
    return a;
  }
  function tern() { const c = bin(0); if (isO('?')) { i++; const a = tern(); eat(':'); const b = tern(); return c ? a : b; } return c; }
  const v = tern(); if (i < t.length) err(`Thừa "${t[i].o || t[i].id || t[i].n}" trong "${src.trim()}"`); return v;
}

function splitArgs(s) {
  const o = []; let d = 0, q = null, c = '';
  for (let i = 0; i < s.length; i++) {
    const h = s[i]; if (q) { c += h; if (h === '\\') c += s[++i] ?? ''; else if (h === q) q = null; continue; }
    if (h === '"' || (h === "'" && /^'(\\.|[^\\])'/.test(s.slice(i)))) { q = h; c += h; if (h === "'") { c += s[++i]; if (s[i] === '\\') c += s[++i]; } continue; }
    if (h === '(') d++; if (h === ')') d--; if (h === ',' && d === 0) { o.push(c.trim()); c = ''; } else c += h;
  }
  if (c.trim() || o.length) o.push(c.trim()); return o;
}
function strip(l, st) { // bỏ chú thích ; // và /* */
  let o = '', q = null;
  for (let i = 0; i < l.length; i++) {
    if (st.block) { if (l[i] === '*' && l[i + 1] === '/') { st.block = false; i++; o += ' '; } continue; }
    const h = l[i]; if (q) { o += h; if (h === '\\') o += l[++i] ?? ''; else if (h === q) q = null; continue; }
    if (h === '"') { q = h; o += h; continue; }
    if (h === "'") { const m = /^'(\\.|[^\\])'/.exec(l.slice(i)); if (m) { o += m[0]; i += m[0].length - 1; continue; } }
    if (h === ';' || (h === '/' && l[i + 1] === '/')) break; if (h === '/' && l[i + 1] === '*') { st.block = true; i++; continue; } o += h;
  }
  return o;
}

/* ---- Bảng lệnh ---- */
const RR = { add: 0x0c00, adc: 0x1c00, sub: 0x1800, sbc: 0x0800, and: 0x2000, or: 0x2800, eor: 0x2400, mov: 0x2c00, cp: 0x1400, cpc: 0x0400, cpse: 0x1000, mul: 0x9c00 };
const RK = { cpi: 0x3000, sbci: 0x4000, subi: 0x5000, ori: 0x6000, sbr: 0x6000, andi: 0x7000, ldi: 0xe000 };
const R1 = { com: 0x9400, neg: 0x9401, swap: 0x9402, inc: 0x9403, asr: 0x9405, lsr: 0x9406, ror: 0x9407, dec: 0x940a, pop: 0x900f, push: 0x920f };
const Z0 = { nop: 0, ret: 0x9508, reti: 0x9518, sleep: 0x9588, break: 0x9598, wdr: 0x95a8, spm: 0x95e8, ijmp: 0x9409, icall: 0x9509, sec: 0x9408, sez: 0x9418, sen: 0x9428, sev: 0x9438, ses: 0x9448, seh: 0x9458, set: 0x9468, sei: 0x9478, clc: 0x9488, clz: 0x9498, cln: 0x94a8, clv: 0x94b8, cls: 0x94c8, clh: 0x94d8, clt: 0x94e8, cli: 0x94f8 };
const BR = { brcs: [0, 0], brlo: [0, 0], breq: [0, 1], brmi: [0, 2], brvs: [0, 3], brlt: [0, 4], brhs: [0, 5], brts: [0, 6], brie: [0, 7], brcc: [1, 0], brsh: [1, 0], brne: [1, 1], brpl: [1, 2], brvc: [1, 3], brge: [1, 4], brhc: [1, 5], brtc: [1, 6], brid: [1, 7] };
const IOB = { cbi: 0x9800, sbic: 0x9900, sbi: 0x9a00, sbis: 0x9b00 }, RB = { bld: 0xf800, bst: 0xfa00, sbrc: 0xfc00, sbrs: 0xfe00 };
const TWO = new Set(['jmp', 'call', 'lds', 'sts']);
const ALL = new Set([...Object.keys(RR), ...Object.keys(RK), ...Object.keys(R1), ...Object.keys(Z0), ...Object.keys(BR), ...Object.keys(IOB), ...Object.keys(RB), ...TWO, 'movw', 'muls', 'mulsu', 'fmul', 'fmuls', 'fmulsu', 'cbr', 'ser', 'lsl', 'rol', 'tst', 'clr', 'adiw', 'sbiw', 'in', 'out', 'rjmp', 'rcall', 'brbs', 'brbc', 'bset', 'bclr', 'ld', 'ldd', 'st', 'std', 'lpm']);

let BASE = null;
function base() {
  if (BASE) return BASE; BASE = { sym: new Map(), reg: new Map() }; const late = [];
  for (const kv of DEFS.trim().split(/\s+/)) {
    const [k, v] = kv.split('='), K = k.toLowerCase();
    if (/^r\d+$/.test(v)) BASE.reg.set(K, +v.slice(1)); else if (v[0] === '$') BASE.sym.set(K, parseInt(v.slice(1), 16)); else if (/^\d+$/.test(v)) BASE.sym.set(K, +v); else late.push([K, v.toLowerCase()]);
  }
  for (const [k, v] of late) if (BASE.sym.has(v)) BASE.sym.set(k, BASE.sym.get(v)); return BASE;
}

function assemble(text) {
  const B = base(), errors = [], warnings = [], raw = text.replace(/\r/g, '').split('\n'), lines = [];
  { const st = { block: false }; for (let i = 0; i < raw.length; i++) { let s = strip(raw[i], st), k = i; while (/\\\s*$/.test(s) && i + 1 < raw.length) s = s.replace(/\\\s*$/, ' ') + strip(raw[++i], st); lines.push({ s, n: k + 1 }); } }
  // Bước 1: macro + biên dịch có điều kiện, sinh danh sách mục
  const sym = new Map(B.sym), reg = new Map(B.reg), macros = new Map(), items = [], late = new Map(), defines = new Map([['__atmega324p__', '1']]);
  let seg = 'c'; const loc = { c: 0, d: 0x100, e: 0 }; let mId = 0, stop = false; const symLine = new Map();
  const E = (n, m) => { if (errors.length < 60) errors.push({ line: n, msg: m }); };
  const look = scope => (id, soft) => {
    const k = id.toLowerCase(); if (scope && sym.has(scope + k)) return sym.get(scope + k); if (sym.has(k)) return sym.get(k);
    if (late.has(k)) { const l = late.get(k); if (l.busy) err(`.equ ${id} tự tham chiếu`); l.busy = true; try { return evalExpr(l.x, look(l.scope), 0); } finally { l.busy = false; } }
    if (soft) return undefined; if (reg.has(k) || /^r\d+$/.test(k)) err(`"${id}" là thanh ghi, chỗ này cần hằng số`);
    err(`Chưa định nghĩa "${id}"`);
  };
  const conds = [], on = () => conds.every(c => c.on);
  function proc(list, scope, args, depth, at) {
    for (let li = 0; li < list.length && !stop; li++) {
      const { n } = list[li]; let s = list[li].s; const ln = at || n;
      if (args) s = s.replace(/@(\d)/g, (_, d) => args[+d] ?? '');
      s = s.trim(); if (!s) continue;
      try {
        let m;
        if ((m = /^[.#]\s*(ifdef|ifndef|if|elif|elseif|else|endif)\b\s*(.*)$/i.exec(s))) {
          const d = m[1].toLowerCase(), x = m[2].trim(), top = conds[conds.length - 1];
          const has = q => sym.has(q.toLowerCase()) || late.has(q.toLowerCase()) || defines.has(q.toLowerCase());
          if (d === 'endif') { if (!conds.length) err('.endif thừa'); conds.pop(); }
          else if (d === 'else') { if (!top) err('.else không có .if'); top.on = !top.done; top.done = true; }
          else if (d === 'elif' || d === 'elseif') { const v = !top.done && !!evalExpr(x, look(scope), loc.c); top.on = v; top.done = top.done || v; }
          else { const par = on(); const v = par && (d === 'ifdef' ? has(x) : d === 'ifndef' ? !has(x) : !!evalExpr(x, look(scope), loc.c)); conds.push({ on: v, done: v || !par }); }
          continue;
        }
        if (!on()) continue;
        if ((m = /^#\s*(\w+)\s*(.*)$/.exec(s))) { if (m[1] === 'define') { const q = /^(\w+)\s*(.*)$/.exec(m[2]); if (q) { defines.set(q[1].toLowerCase(), q[2]); if (q[2]) { reg.has(q[2].toLowerCase()) || /^r\d+$/i.test(q[2]) ? reg.set(q[1].toLowerCase(), regNo(q[2])) : late.set(q[1].toLowerCase(), { x: q[2], scope }); } } } continue; }
        while ((m = /^([a-z_][\w]*)\s*:/i.exec(s))) {
          const k = m[1].toLowerCase(), key = (scope || '') + k;
          if (symLine.has(key)) err(`Nhãn "${m[1]}" bị trùng (đã có ở dòng ${symLine.get(key)})`);
          if (!scope && reg.has(k)) warnings.push({ line: ln, msg: `Nhãn "${m[1]}" trùng tên thanh ghi` });
          if (ALL.has(k)) warnings.push({ line: ln, msg: `Nhãn "${m[1]}" trùng tên lệnh` });
          sym.set(key, loc[seg]); symLine.set(key, ln); s = s.slice(m[0].length).trim();
        }
        if (!s) continue;
        if (s[0] === '.') { dir(s, list, () => li, v => { li = v; }, scope, ln); continue; }
        m = /^([a-z_][\w]*)\s*(.*)$/i.exec(s); if (!m) err(`Không hiểu dòng "${s}"`);
        const op = m[1].toLowerCase();
        if (macros.has(op) ) { if (depth > 30) err('Macro lồng quá sâu'); proc(macros.get(op), `m${++mId}$`, splitArgs(m[2]), depth + 1, ln); continue; }
        if (!ALL.has(op)) err(/^[a-z_]\w*\s*$/i.test(s) ? `Không có lệnh "${m[1]}". Nếu là nhãn thì thiếu dấu ":"` : `Không có lệnh "${m[1]}"`);
        if (seg !== 'c') err('Lệnh phải nằm trong .cseg');
        const w = TWO.has(op) ? 2 : 1; items.push({ t: 'i', op, a: splitArgs(m[2]), pc: loc.c, n: ln, scope, w }); loc.c += w;
      } catch (e) { if (e instanceof AsmErr) E(ln, e.message); else throw e; }
    }
  }
  function regNo(x) { const k = (x || '').trim().toLowerCase(); if (reg.has(k)) return reg.get(k); const m = /^r(\d+)$/.exec(k); if (m && +m[1] < 32) return +m[1]; err(x ? `"${x}" không phải thanh ghi R0–R31` : 'Thiếu thanh ghi'); }
  function dir(s, list, gi, si, scope, ln) {
    const m = /^\.(\w+)\s*(.*)$/.exec(s), d = m[1].toLowerCase(), x = m[2].trim(); let q;
    switch (d) {
      case 'cseg': seg = 'c'; return; case 'dseg': seg = 'd'; return; case 'eseg': seg = 'e'; return;
      case 'include': if (!/324/i.test(x)) warnings.push({ line: ln, msg: `Bỏ qua .include ${x}: chỉ có sẵn m324padef.inc` }); return;
      case 'device': case 'list': case 'nolist': case 'listmac': case 'overlap': case 'nooverlap': case 'csegsize': return;
      case 'exit': stop = true; return;
      case 'message': case 'warning': warnings.push({ line: ln, msg: x }); return; case 'error': err(x);
      case 'org': loc[seg] = evalExpr(x, look(scope), loc[seg]); if (seg === 'c' && loc.c > 0x3fff) err('.org vượt quá 0x3FFF (flash 16K word)'); if (seg === 'd' && loc.d < 0x100) warnings.push({ line: ln, msg: '.org trong .dseg nhỏ hơn 0x0100 sẽ đè lên thanh ghi' }); return;
      case 'align': { const v = evalExpr(x, look(scope), loc[seg]); if (seg === 'c') { if (loc.c) loc.c = Math.ceil(loc.c * 2 / v) * v; } else loc[seg] = Math.ceil(loc[seg] / v) * v; return; } // AVRASM2 căn theo byte rồi gán lại thành địa chỉ word, giữ nguyên cho khớp .hex
      case 'def': q = /^([a-z_]\w*)\s*=\s*(\w+)$/i.exec(x); if (!q) err('Viết .def TÊN = Rn'); reg.set(q[1].toLowerCase(), regNo(q[2])); return;
      case 'undef': reg.delete(x.toLowerCase()); return;
      case 'equ': case 'set': {
        q = /^([a-z_]\w*)\s*=\s*(.+)$/i.exec(x); if (!q) err(`Viết .${d} TÊN = giá trị`); const k = q[1].toLowerCase(); if (d === 'equ' && symLine.has(k)) err(`"${q[1]}" đã được định nghĩa ở dòng ${symLine.get(k)}`);
        if (d === 'equ') symLine.set(k, ln); try { sym.set(k, evalExpr(q[2], look(scope), loc.c)); } catch (e) { if (!(e instanceof AsmErr) || d === 'set') throw e; sym.delete(k); late.set(k, { x: q[2], scope }); items.push({ t: 'q', k, n: ln }); } return;
      }
      case 'byte': if (seg === 'c') err('.byte chỉ dùng trong .dseg hoặc .eseg'); loc[seg] += evalExpr(x, look(scope), 0); return;
      case 'db': case 'dw': case 'dd': {
        const a = splitArgs(x), sz = d === 'db' ? 1 : d === 'dw' ? 2 : 4; let n = 0; if (!a.length) err(`.${d} chưa có dữ liệu`);
        for (const v of a) if (v[0] === '"') n += str(v).length * sz; else n += sz;
        if (seg === 'd') err(`.${d} không dùng trong .dseg, hãy dùng .byte`);
        if (seg === 'c') { if (n & 1) warnings.push({ line: ln, msg: '.db có số byte lẻ, thêm 1 byte 0 phía sau' }); items.push({ t: 'd', sz, a, pc: loc.c, n: ln, scope }); loc.c += (n + 1) >> 1; } else { items.push({ t: 'e', sz, a, pc: loc.e, n: ln, scope }); loc.e += n; } return;
      }
      case 'macro': { const k = x.toLowerCase().split(/\s/)[0], b = []; let i = gi() + 1; while (i < list.length && !/^\s*\.(endm|endmacro)\b/i.test(list[i].s)) b.push(list[i++]); if (i >= list.length) err('.macro thiếu .endmacro'); macros.set(k, b); si(i); return; }
      case 'endm': case 'endmacro': err('.endmacro thừa');
      default: err(`Không có chỉ dẫn ".${m[1]}"`);
    }
  }
  function str(v) { const o = []; if (v.length < 2 || v[v.length - 1] !== '"') err('Chuỗi thiếu dấu "'); for (let i = 1; i < v.length - 1; i++) o.push(v[i] === '\\' ? ESC[v[++i]] ?? v.charCodeAt(i) : v.charCodeAt(i) & 255); return o; }
  proc(lines, '', null, 0, 0); if (conds.length) E(lines.length, 'Thiếu .endif');
  // Bước 2: sinh mã
  const words = new Uint16Array(16384).fill(0xffff), used = new Uint8Array(16384), map = new Int32Array(16384).fill(0), eep = [];
  const put = (pc, w, n) => { if (pc > 0x3fff) err('Chương trình vượt quá 32 KB flash'); if (used[pc]) err(`Mã bị chồng lên địa chỉ 0x${pc.toString(16)} (kiểm tra .org)`); used[pc] = 1; words[pc] = w; map[pc] = n; };
  for (const it of items) {
    try {
      const L = look(it.scope), ev = x => evalExpr(x, L, it.pc);
      if (it.t === 'q') { L(it.k); continue; }
      if (it.t === 'd' || it.t === 'e') {
        const b = []; for (const v of it.a) { if (v[0] === '"') { for (const c of str(v)) for (let i = 0; i < it.sz; i++) b.push(i ? 0 : c); } else { const k = Math.trunc(ev(v)), lim = 2 ** (8 * it.sz); if (k >= lim || k < -lim / 2) warnings.push({ line: it.n, msg: `Giá trị ${v} vượt ${8 * it.sz} bit` }); for (let i = 0; i < it.sz; i++) b.push(Math.floor(k / 2 ** (8 * i)) & 255); } }
        if (it.t === 'e') { b.forEach((v, i) => { eep[it.pc + i] = v; }); continue; } if (b.length & 1) b.push(0);
        for (let i = 0; i < b.length; i += 2) put(it.pc + (i >> 1), b[i] | (b[i + 1] << 8), 0); continue;
      }
      const w = enc(it, ev); put(it.pc, w[0], it.n); if (w.length > 1) put(it.pc + 1, w[1], 0);
    } catch (e) { if (e instanceof AsmErr) E(it.n, e.message); else throw e; }
  }
  function enc(it, ev) {
    const { op, a, pc } = it, need = k => { if (a.length !== k) err(`${op.toUpperCase()} cần ${k} toán hạng, đang có ${a.length}`); }, d5 = r => r << 4, rr = (d, r) => (d << 4) | (r & 15) | ((r & 16) << 5);
    const hi = r => { if (r < 16) err(`${op.toUpperCase()} chỉ dùng được R16–R31 (đang dùng R${r})`); return r - 16; };
    const K = x => { const v = Math.trunc(ev(x)); if (v > 255 || v < -128) warnings.push({ line: it.n, msg: `Hằng số ${x} = ${v} vượt 8 bit, bị cắt còn ${v & 255}` }); return v & 255; };
    const bit = x => { const v = ev(x); if (v < 0 || v > 7) err(`Số bit phải từ 0 đến 7 (đang là ${v})`); return v; };
    if (op in Z0 && !(op === 'spm' && a.length)) { need(0); return [Z0[op]]; }
    if (op in RR) { need(2); return [RR[op] | rr(regNo(a[0]), regNo(a[1]))]; }
    if (op in R1) { need(1); return [R1[op] | d5(regNo(a[0]))]; }
    if (op in RK || op === 'cbr') { need(2); const d = hi(regNo(a[0])); let k = K(a[1]); if (op === 'cbr') k = 255 - k; return [(op === 'cbr' ? 0x7000 : RK[op]) | ((k & 0xf0) << 4) | (d << 4) | (k & 15)]; }
    if (op === 'ser') { need(1); return [0xef0f | (hi(regNo(a[0])) << 4)]; }
    if (op === 'lsl' || op === 'rol' || op === 'tst' || op === 'clr') { need(1); const r = regNo(a[0]); return [{ lsl: 0x0c00, rol: 0x1c00, tst: 0x2000, clr: 0x2400 }[op] | rr(r, r)]; }
    if (op === 'movw') { need(2); const p = x => { const v = x.split(':'); const r = regNo(v[v.length - 1]); if (r & 1) err('MOVW cần cặp thanh ghi bắt đầu bằng số chẵn'); return r >> 1; }; return [0x0100 | (p(a[0]) << 4) | p(a[1])]; }
    if (op === 'muls') { need(2); return [0x0200 | (hi(regNo(a[0])) << 4) | hi(regNo(a[1]))]; }
    if (/^(mulsu|fmul)/.test(op)) { need(2); const f = x => { const r = regNo(x); if (r < 16 || r > 23) err(`${op.toUpperCase()} chỉ dùng R16–R23`); return r - 16; }; return [0x0300 | { mulsu: 0, fmul: 8, fmuls: 0x80, fmulsu: 0x88 }[op] | (f(a[0]) << 4) | f(a[1])]; }
    if (op === 'adiw' || op === 'sbiw') { need(2); const x = a[0].split(':'), al = { x: 26, y: 28, z: 30 }, l = x[x.length - 1].toLowerCase(), r = al[l] ?? regNo(l); if (![24, 26, 28, 30].includes(r)) err(`${op.toUpperCase()} chỉ dùng R24, R26 (X), R28 (Y), R30 (Z)`); const k = ev(a[1]); if (k < 0 || k > 63) err('Hằng số phải từ 0 đến 63'); return [(op === 'adiw' ? 0x9600 : 0x9700) | (((r - 24) >> 1) << 4) | (k & 15) | ((k & 48) << 2)]; }
    if (op in IOB) { need(2); const A = ev(a[0]); if (A < 0 || A > 31) err(`${op.toUpperCase()} chỉ dùng cho thanh ghi I/O địa chỉ 0x00–0x1F. ${a[0]} ở 0x${A.toString(16)}: dùng ${A < 64 ? 'IN/OUT' : 'LDS/STS'} kèm ORI/ANDI`); return [IOB[op] | (A << 3) | bit(a[1])]; }
    if (op in RB) { need(2); return [RB[op] | d5(regNo(a[0])) | bit(a[1])]; }
    if (op === 'in' || op === 'out') { need(2); const [r, x] = op === 'in' ? [regNo(a[0]), a[1]] : [regNo(a[1]), a[0]], A = ev(x); if (A < 0 || A > 63) err(`${op.toUpperCase()} chỉ dùng cho địa chỉ I/O 0x00–0x3F. ${x} ở 0x${A.toString(16)}: dùng ${op === 'in' ? 'LDS' : 'STS'}`); return [(op === 'in' ? 0xb000 : 0xb800) | ((A & 48) << 5) | d5(r) | (A & 15)]; }
    if (op === 'bset' || op === 'bclr') { need(1); return [(op === 'bset' ? 0x9408 : 0x9488) | (bit(a[0]) << 4)]; }
    if (op === 'rjmp' || op === 'rcall') { need(1); const k = ev(a[0]) - pc - 1; if (k < -2048 || k > 2047) err(`${op.toUpperCase()} tới ${a[0]} xa quá ±2K word, dùng ${op === 'rjmp' ? 'JMP' : 'CALL'}`); return [(op === 'rjmp' ? 0xc000 : 0xd000) | (k & 0xfff)]; }
    if (op in BR || op === 'brbs' || op === 'brbc') { let c, s, t; if (op in BR) { need(1); [c, s] = BR[op]; t = a[0]; } else { need(2); c = op === 'brbs' ? 0 : 1; s = bit(a[0]); t = a[1]; } const k = ev(t) - pc - 1; if (k < -64 || k > 63) err(`${op.toUpperCase()} tới ${t} quá xa (${k} word, chỉ được −64…+63). Đảo điều kiện rồi dùng RJMP`); return [(c ? 0xf400 : 0xf000) | ((k & 127) << 3) | s]; }
    if (op === 'jmp' || op === 'call') { need(1); const k = ev(a[0]); return [op === 'jmp' ? 0x940c : 0x940e, k & 0xffff]; }
    if (op === 'lds') { need(2); return [0x9000 | d5(regNo(a[0])), chkMem(ev(a[1]), a[1], it)]; } if (op === 'sts') { need(2); return [0x9200 | d5(regNo(a[1])), chkMem(ev(a[0]), a[0], it)]; }
    if (op === 'lpm') { if (!a.length || !a[0]) return [0x95c8]; need(2); const z = a[1].replace(/\s/g, '').toLowerCase(); if (z !== 'z' && z !== 'z+') err('LPM Rd, Z hoặc LPM Rd, Z+'); return [(z === 'z' ? 0x9004 : 0x9005) | d5(regNo(a[0]))]; }
    if (op === 'spm') return [0x95e8];
    if (/^(ldd?|std?)$/.test(op)) {
      need(2); const st = op[0] === 's', r = regNo(a[st ? 1 : 0]), p = a[st ? 0 : 1].replace(/\s/g, ''), P = p.toUpperCase(), b = st ? 0x200 : 0;
      const T = { X: 0x900c, 'X+': 0x900d, '-X': 0x900e, 'Y+': 0x9009, '-Y': 0x900a, 'Z+': 0x9001, '-Z': 0x9002, Y: 0x8008, Z: 0x8000 }; if (P in T) return [T[P] | b | d5(r)];
      const m = /^([YZ])\+(.+)$/i.exec(p); if (m) { const q = ev(m[2]); if (q < 0 || q > 63) err('Độ dời q phải từ 0 đến 63'); return [0x8000 | (m[1].toUpperCase() === 'Y' ? 8 : 0) | b | d5(r) | (q & 7) | ((q & 24) << 7) | ((q & 32) << 8)]; }
      err(`Kiểu địa chỉ "${p}" không hợp lệ (dùng X, Y, Z, X+, -X, Y+q…)`);
    }
    err(`Chưa hỗ trợ lệnh ${op}`);
  }
  function chkMem(v, x, it) {
    const k = x.trim().toLowerCase(); if (v < 0x60 && B.sym.has(k) && B.sym.get(k) === v && !/^\d/.test(k)) warnings.push({ line: it.n, msg: `${x} là địa chỉ I/O 0x${v.toString(16).padStart(2, '0')}. LDS/STS cần địa chỉ bộ nhớ: dùng ${it.op === 'lds' ? 'IN' : 'OUT'} hoặc ${x}+0x20` }); return v & 0xffff;
  }
  let size = 0, last = 0; for (let i = 0; i < 16384; i++) if (used[i]) { size++; last = i + 1; }
  errors.sort((a, b) => a.line - b.line); return { ok: !errors.length, errors, warnings, words: words.slice(0, last), used: used.slice(0, last), size: size * 2, map, eep, sym };
}

/* ---- Intel HEX ---- */
function parseHex(t) {
  const b = new Uint8Array(32768).fill(255); let n = 0, base = 0;
  for (const l of t.split(/\r?\n/)) {
    if (!l.trim()) continue; if (l[0] !== ':') throw new Error('File không phải Intel HEX'); const v = l.slice(1).match(/../g).map(x => parseInt(x, 16)); if (v.reduce((a, c) => a + c, 0) & 255) throw new Error('Sai checksum trong file HEX');
    const [len, h, lo, ty] = v; if (ty === 0) for (let i = 0; i < len; i++) { const a = base + ((h << 8) | lo) + i; if (a < 32768) { b[a] = v[4 + i]; n = Math.max(n, a + 1); } } else if (ty === 2) base = ((v[4] << 8) | v[5]) << 4; else if (ty === 4) base = ((v[4] << 8) | v[5]) * 65536; else if (ty === 1) break;
  }
  const w = new Uint16Array((n + 1) >> 1); for (let i = 0; i < w.length; i++) w[i] = b[2 * i] | (b[2 * i + 1] << 8); return w;
}
/* ---- Disassembler ---- */
function disasm(w, w2, pc) {
  const x = v => '0x' + v.toString(16).toUpperCase().padStart(2, '0'), d = (w >> 4) & 31, r = (w & 15) | ((w >> 5) & 16), h = 16 + ((w >> 4) & 15), K = ((w >> 4) & 240) | (w & 15);
  for (const [n, c] of Object.entries(Z0)) if (w === c) return n.toUpperCase();
  for (const [n, c] of Object.entries(RR)) if ((w & 0xfc00) === c) { if (d === r) { const q = { add: 'LSL', adc: 'ROL', and: 'TST', eor: 'CLR' }[n]; if (q) return `${q} R${d}`; } return `${n.toUpperCase()} R${d}, R${r}`; }
  for (const [n, c] of Object.entries(RK)) if (n !== 'sbr' && (w & 0xf000) === c) return `${n.toUpperCase()} R${h}, ${x(K)}`;
  if ((w & 0xfe0e) === 0x940c || (w & 0xfe0e) === 0x940e) return `${w & 2 ? 'CALL' : 'JMP'} ${x(w2)}`; if ((w & 0xfe0f) === 0x9000) return `LDS R${d}, ${x(w2)}`; if ((w & 0xfe0f) === 0x9200) return `STS ${x(w2)}, R${d}`;
  if ((w & 0xe000) === 0xc000) return `${w & 0x1000 ? 'RCALL' : 'RJMP'} ${x((pc + 1 + (((w & 0xfff) << 20) >> 20)) & 0x3fff)}`;
  for (const [n, c] of Object.entries(R1)) if ((w & 0xfe0f) === c) return `${n.toUpperCase()} R${d}`;
  for (const [n, c] of Object.entries(IOB)) if ((w & 0xff00) === c) return `${n.toUpperCase()} ${x((w >> 3) & 31)}, ${w & 7}`; for (const [n, c] of Object.entries(RB)) if ((w & 0xfe08) === c) return `${n.toUpperCase()} R${d}, ${w & 7}`;
  if ((w & 0xf000) === 0xb000) { const A = x((w & 15) | ((w >> 5) & 48)); return w & 0x800 ? `OUT ${A}, R${d}` : `IN R${d}, ${A}`; }
  if ((w & 0xf800) === 0xf000) { const c = w & 0x400 ? 1 : 0, s = w & 7, n = Object.keys(BR).find(k => BR[k][0] === c && BR[k][1] === s); return `${n.toUpperCase()} ${x((pc + 1 + ((w << 22) >> 25)) & 0x3fff)}`; }
  if ((w & 0xfe00) === 0x9600) return `${w & 256 ? 'SBIW' : 'ADIW'} R${24 + 2 * ((w >> 4) & 3)}, ${(w & 15) | ((w >> 2) & 48)}`; if ((w & 0xff00) === 0x0100) return `MOVW R${2 * ((w >> 4) & 15)}, R${2 * (w & 15)}`;
  if ((w & 0xd000) === 0x8000) { const q = (w & 7) | ((w >> 7) & 24) | ((w >> 8) & 32), p = `${w & 8 ? 'Y' : 'Z'}+${q}`; return w & 512 ? `STD ${p}, R${d}` : `LDD R${d}, ${p}`; }
  const P = { 1: 'Z+', 2: '-Z', 9: 'Y+', 10: '-Y', 12: 'X', 13: 'X+', 14: '-X' }[w & 15]; if ((w & 0xfc00) === 0x9000) { if (w & 512) { if (P) return `ST ${P}, R${d}`; } else if ((w & 15) === 4) return `LPM R${d}, Z`; else if ((w & 15) === 5) return `LPM R${d}, Z+`; else if (P) return `LD R${d}, ${P}`; } if (w === 0x95c8) return 'LPM';
  return `.DW ${x(w)}`;
}
const api = { assemble, parseHex, disasm, evalExpr }; root.ASM = api; if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
