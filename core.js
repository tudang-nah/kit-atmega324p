/* ATmega324P: CPU + ngoại vi, tính theo từng chu kỳ máy.
   Thời gian đo bằng số chu kỳ xung nhịp (cyc). Chân ra/vào nối với mạch ngoài qua onPort() và setPin(). */
(function (root) {
'use strict';
const INF = Infinity;
const SREG = 0x5f, SPL = 0x5d, SPH = 0x5e;
// mã lệnh nội bộ
const O = {};
('NOP MOVW MUL MULS MULSU FMUL FMULS FMULSU CPC SBC ADD CPSE CP SUB ADC AND EOR OR MOV CPI SBCI SUBI ORI ANDI ' +
 'LDDZ LDDY STDZ STDY LDS LDZP LDMZ LPMZ LPMZP LDYP LDMY LDX LDXP LDMX POP STS STZP STMZ STYP STMY STX STXP STMX PUSH ' +
 'COM NEG SWAP INC ASR LSR ROR BSET BCLR RET RETI SLEEP BREAK WDR LPM0 SPM IJMP ICALL DEC JMP CALL ADIW SBIW ' +
 'CBI SBIC SBI SBIS IN OUT RJMP RCALL LDI BRBS BRBC BLD BST SBRC SBRS ILL').split(' ').forEach((n, i) => { O[n] = i; });

function decode(w) {
  const d5 = (w >> 4) & 31, r5 = (w & 15) | ((w >> 5) & 16), d4 = 16 + ((w >> 4) & 15), K = ((w >> 4) & 0xf0) | (w & 15);
  const hi = w >> 10;
  if (w === 0) return [O.NOP, 0, 0];
  if ((w & 0xff00) === 0x0100) return [O.MOVW, ((w >> 4) & 15) * 2, (w & 15) * 2];
  if ((w & 0xff00) === 0x0200) return [O.MULS, 16 + ((w >> 4) & 15), 16 + (w & 15)];
  if ((w & 0xff00) === 0x0300) return [[O.MULSU, O.FMUL, O.FMULS, O.FMULSU][((w >> 6) & 2) | ((w >> 3) & 1)], 16 + ((w >> 4) & 7), 16 + (w & 7)];
  switch (hi) {
    case 1: return [O.CPC, d5, r5]; case 2: return [O.SBC, d5, r5]; case 3: return [O.ADD, d5, r5];
    case 4: return [O.CPSE, d5, r5]; case 5: return [O.CP, d5, r5]; case 6: return [O.SUB, d5, r5]; case 7: return [O.ADC, d5, r5];
    case 8: return [O.AND, d5, r5]; case 9: return [O.EOR, d5, r5]; case 10: return [O.OR, d5, r5]; case 11: return [O.MOV, d5, r5];
  }
  switch (w >> 12) {
    case 3: return [O.CPI, d4, K]; case 4: return [O.SBCI, d4, K]; case 5: return [O.SUBI, d4, K];
    case 6: return [O.ORI, d4, K]; case 7: return [O.ANDI, d4, K]; case 14: return [O.LDI, d4, K];
    case 8: case 10: {
      const q = (w & 7) | ((w >> 7) & 0x18) | ((w >> 8) & 0x20);
      return [w & 0x200 ? (w & 8 ? O.STDY : O.STDZ) : (w & 8 ? O.LDDY : O.LDDZ), d5, q];
    }
    case 12: return [O.RJMP, 0, ((w & 0xfff) << 20) >> 20];
    case 13: return [O.RCALL, 0, ((w & 0xfff) << 20) >> 20];
    case 11: return [w & 0x800 ? O.OUT : O.IN, d5, 0x20 + ((w & 15) | ((w >> 5) & 0x30))];
    case 15: {
      const k = ((w << 22) >> 25);
      if ((w & 0x0c00) === 0) return [O.BRBS, w & 7, k];
      if ((w & 0x0c00) === 0x400) return [O.BRBC, w & 7, k];
      if (w & 8) return [O.ILL, 0, 0];
      return [[O.BLD, O.BST, O.SBRC, O.SBRS][(w >> 9) & 3], d5, w & 7];
    }
    case 9: {
      const s = w & 0x0f00, n = w & 15;
      if ((w & 0xfe00) === 0x9000) {
        const m = { 0: O.LDS, 1: O.LDZP, 2: O.LDMZ, 4: O.LPMZ, 5: O.LPMZP, 9: O.LDYP, 10: O.LDMY, 12: O.LDX, 13: O.LDXP, 14: O.LDMX, 15: O.POP };
        return n in m ? [m[n], d5, 0] : [O.ILL, 0, 0];
      }
      if ((w & 0xfe00) === 0x9200) {
        const m = { 0: O.STS, 1: O.STZP, 2: O.STMZ, 9: O.STYP, 10: O.STMY, 12: O.STX, 13: O.STXP, 14: O.STMX, 15: O.PUSH };
        return n in m ? [m[n], d5, 0] : [O.ILL, 0, 0];
      }
      if ((w & 0xfe00) === 0x9400) {
        if ((w & 0xff8f) === 0x9408) return [O.BSET, (w >> 4) & 7, 0];
        if ((w & 0xff8f) === 0x9488) return [O.BCLR, (w >> 4) & 7, 0];
        const sp = { 0x9508: O.RET, 0x9518: O.RETI, 0x9588: O.SLEEP, 0x9598: O.BREAK, 0x95a8: O.WDR, 0x95c8: O.LPM0, 0x95e8: O.SPM, 0x9409: O.IJMP, 0x9509: O.ICALL };
        if (w in sp) return [sp[w], 0, 0];
        if ((w & 0xe) === 0xc) return [O.JMP, 0, 0];
        if ((w & 0xe) === 0xe) return [O.CALL, 0, 0];
        const m = { 0: O.COM, 1: O.NEG, 2: O.SWAP, 3: O.INC, 5: O.ASR, 6: O.LSR, 7: O.ROR, 10: O.DEC };
        return n in m ? [m[n], d5, 0] : [O.ILL, 0, 0];
      }
      if (s === 0x600 || s === 0x700) return [s === 0x600 ? O.ADIW : O.SBIW, 24 + ((w >> 4) & 3) * 2, (w & 15) | ((w >> 2) & 0x30)];
      if (s >= 0x800 && s <= 0xb00) return [[O.CBI, O.SBIC, O.SBI, O.SBIS][(s >> 8) & 3], 0x20 + ((w >> 3) & 31), w & 7];
      if (w & 0x0c00) return [O.MUL, d5, r5];
    }
  }
  return [O.ILL, 0, 0];
}

/* ---------- Timer/Counter ---------- */
class Timer {
  constructor(c, n) {
    this.c = c; this.n = n; this.w = n === 1 ? 16 : 8; this.MAX = n === 1 ? 0xffff : 0xff;
    this.ps = n === 2 ? [0, 1, 8, 32, 64, 128, 256, 1024] : [0, 1, 8, 64, 256, 1024, -1, -2];
    this.pin = [[[1, 3], [1, 4]], [[3, 5], [3, 4]], [[3, 7], [3, 6]]][n]; // OCnA, OCnB: [port, bit]
    this.reset();
  }
  reset() {
    this.cnt = 0; this.up = true; this.last = this.c.cyc || 0; this.cs = 0; this.div = 0; this.wgm = 0;
    this.kind = 0; this.topSrc = 0; this.com = [0, 0]; this.oc = [0, 0]; this.ocr = [0, 0]; this.ocrBuf = [0, 0]; this.icr = 0;
    this.flags = 0; this.mask = 0; this.upd = 0; this.setMode();
  }
  // kind: 0 đếm lên thường, 1 CTC, 2 fast PWM, 3 phase correct
  setMode() {
    const g = this.wgm;
    if (this.w === 8) {
      this.kind = [0, 3, 1, 2, 0, 3, 0, 2][g]; this.topSrc = [0, 0, 1, 0, 0, 1, 0, 1][g]; this.fix = 0xff; this.upd = 0;
    } else {
      this.kind = [0, 3, 3, 3, 1, 2, 2, 2, 3, 3, 3, 3, 1, 0, 2, 2][g];
      this.topSrc = [0, 0, 0, 0, 1, 0, 0, 0, 2, 1, 2, 1, 2, 0, 2, 1][g];
      this.fix = [0xffff, 0xff, 0x1ff, 0x3ff, 0, 0xff, 0x1ff, 0x3ff][g] || 0xffff;
      this.upd = g === 8 || g === 9 ? 1 : 0;
    }
    if (this.kind < 2) { this.up = true; this.ocr[0] = this.ocrBuf[0]; this.ocr[1] = this.ocrBuf[1]; }
    if (this.kind === 2) this.up = true;
  }
  top() { return this.topSrc === 1 ? this.ocr[0] : this.topSrc === 2 ? this.icr : this.fix; }
  sync() {
    const now = this.c.now();
    if (this.div > 0 && now > this.last) {
      const pb = this.c.preBase[this.n === 2 ? 1 : 0];
      const k = Math.floor((now - pb) / this.div) - Math.floor((this.last - pb) / this.div);
      if (k > 0) this.adv(k);
    }
    this.last = now;
  }
  steps() { // số xung đếm tới sự kiện kế tiếp
    const c = this.cnt, t = this.top(), [a, b] = this.ocr;
    if (this.kind === 3) {
      if (this.up) { let m = Math.max(t, c); if (a >= c && a < m) m = a; if (b >= c && b < m) m = b; return m - c + 1; }
      let m = 0; if (a <= c && a > m) m = a; if (b <= c && b > m) m = b; return c - m + 1;
    }
    let m = this.MAX; if (t >= c && t < m) m = t; if (a >= c && a < m) m = a; if (b >= c && b < m) m = b;
    return m - c + 1;
  }
  adv(k) {
    while (k > 0) {
      const s = this.steps();
      if (k < s) { this.cnt += this.up ? k : -k; return; }
      k -= s; this.cnt += this.up ? s - 1 : 1 - s; this.edge();
    }
  }
  edge() { // đúng một xung đếm tại điểm đặc biệt
    const c = this.cnt, t = this.top(); let f = 0;
    for (let i = 0; i < 2; i++) if (c === this.ocr[i]) { f |= 2 << i; this.match(i); }
    if (this.kind === 3) {
      if (this.up) {
        if (c >= t) { this.up = false; this.cnt = Math.max(0, c - 1); if (!this.upd) this.load(); if (this.topSrc === 2) f |= 0x20; if (t === 0) { this.up = true; f |= 1; } }
        else this.cnt = c + 1;
      } else if (c === 0) { this.up = true; this.cnt = Math.min(1, t); f |= 1; if (this.upd) this.load(); } else this.cnt = c - 1;
    } else if (c === t && this.kind) {
      this.cnt = 0; if (this.topSrc === 2) f |= 0x20;
      if (this.kind === 2) { f |= 1; this.load(); this.bottom(); }
    } else if (c === this.MAX) { this.cnt = 0; f |= 1; } else this.cnt = c + 1;
    this.set(f);
  }
  set(f) {
    if (!f) return;
    const add = f & ~this.flags; this.flags |= f; this.c.irqDirty = true;
    if (this.c.adts && add) this.c.adcTrig(this.n === 0 ? (add & 2 ? 3 : 0) || (add & 1 ? 4 : 0) : this.n === 1 ? (add & 4 ? 5 : 0) || (add & 1 ? 6 : 0) : 0);
  }
  load() { this.ocr[0] = this.ocrBuf[0]; this.ocr[1] = this.ocrBuf[1]; }
  comOn(i) {
    const m = this.com[i]; if (!m) return 0;
    if (this.kind >= 2 && m === 1) {
      const ok = i === 0 && (this.w === 8 ? this.topSrc === 1 : [9, 14, 15, 11].includes(this.wgm)); return ok ? 1 : 0;
    }
    return m;
  }
  match(i, force) {
    const m = this.comOn(i); if (!m) return; let v = this.oc[i];
    if (this.kind < 2) v = m === 1 ? v ^ 1 : m === 2 ? 0 : 1;
    else if (this.kind === 2) v = m === 1 ? v ^ 1 : m === 2 ? 0 : 1;
    else {
      const o = this.ocr[i], t = this.top();
      if (m === 1) v ^= 1;
      else if (o >= t) v = m === 2 ? 1 : 0;
      else if (o === 0) v = m === 2 ? 0 : 1;
      else v = (m === 2) === this.up ? 0 : 1;
    }
    if (v !== this.oc[i]) { this.oc[i] = v; this.out(i); }
  }
  bottom() {
    for (let i = 0; i < 2; i++) { const m = this.comOn(i); if (m > 1) { const v = m === 2 ? 1 : 0; if (v !== this.oc[i]) { this.oc[i] = v; this.out(i); } } }
  }
  out(i) { const [p, b] = this.pin[i]; this.c.override(p, b, this.comOn(i) ? this.oc[i] : -1); }
  sched() {
    const need = this.div > 0 && (this.mask || this.comOn(0) || this.comOn(1) || (this.c.adts && this.n < 2));
    if (!need) { this.c.setEv(this.n, INF); return; }
    const pb = this.c.preBase[this.n === 2 ? 1 : 0];
    this.c.setEv(this.n, pb + (Math.floor((this.last - pb) / this.div) + this.steps()) * this.div);
  }
  ext() { this.sync(); this.adv(1); this.sched(); }
  regs(base, tifr, timsk) {
    const c = this.c, t = this, W = c.wh, R = c.rh, d = c.data;
    const cfg = f => v => { t.sync(); f(v); t.setMode(); t.out(0); t.out(1); t.sched(); c.irqDirty = true; };
    W[base] = cfg(v => { d[base] = v & 0xf3; t.com = [v >> 6, (v >> 4) & 3]; t.wgm = (t.wgm & ~3) | (v & 3); });
    W[base + 1] = cfg(v => {
      if (t.w === 8) { t.wgm = (t.wgm & 3) | ((v >> 1) & 4); if (t.kind < 2) { if (v & 0x80) t.match(0); if (v & 0x40) t.match(1); } d[base + 1] = v & 0x0f; }
      else { t.wgm = (t.wgm & 3) | ((v >> 1) & 12); d[base + 1] = v & 0xdf; }
      t.cs = v & 7; t.div = t.n === 2 ? c.t2div(t.cs) : t.ps[t.cs];
    });
    R[tifr] = () => { t.sync(); t.sched(); return t.flags; };
    W[tifr] = v => { t.sync(); t.flags &= ~v; t.sched(); c.irqDirty = true; };
    W[timsk] = v => { t.sync(); t.mask = v; d[timsk] = v; t.sched(); c.irqDirty = true; };
    if (t.w === 8) {
      R[base + 2] = () => { t.sync(); t.sched(); return t.cnt; };
      W[base + 2] = v => { t.sync(); t.cnt = v; t.sched(); };
      [0, 1].forEach(i => { W[base + 3 + i] = v => { t.sync(); d[base + 3 + i] = v; t.ocrBuf[i] = v; if (t.kind < 2) t.ocr[i] = v; t.sched(); }; });
    } else {
      W[base + 2] = v => { t.sync(); if (t.kind < 2) { if (v & 0x80) t.match(0); if (v & 0x40) t.match(1); } };
      const w16 = (a, set) => { W[a + 1] = v => { c.tmp = v; }; W[a] = v => { t.sync(); set((c.tmp << 8) | v); t.sched(); }; };
      w16(base + 4, v => { t.cnt = v; });
      R[base + 4] = () => { t.sync(); t.sched(); c.tmp = t.cnt >> 8; return t.cnt & 255; }; R[base + 5] = () => c.tmp;
      w16(base + 6, v => { t.icr = v; }); R[base + 6] = () => { c.tmp = t.icr >> 8; return t.icr & 255; }; R[base + 7] = () => c.tmp;
      [0, 1].forEach(i => {
        const a = base + 8 + 2 * i; w16(a, v => { t.ocrBuf[i] = v; if (t.kind < 2) t.ocr[i] = v; });
        R[a] = () => t.ocrBuf[i] & 255; R[a + 1] = () => t.ocrBuf[i] >> 8;
      });
    }
  }
}

/* ---------- USART: phát và lấy mẫu từng bit trên chân thật ---------- */
class Usart {
  constructor(c, n) {
    this.c = c; this.n = n; this.b = n ? 0xc8 : 0xc0; this.rxp = n ? 2 : 0; this.txp = n ? 3 : 1; this.evT = 3 + n * 2; this.evR = 4 + n * 2; this.reset();
    const { wh: W, rh: R, data: d } = c, b = this.b, u = this;
    R[b] = () => (u.fifo.length ? 0x80 : 0) | (u.txc ? 0x40 : 0) | (u.buf === null ? 0x20 : 0) | (u.fifo.length && u.fifo[0].fe ? 0x10 : 0) | (u.dor ? 8 : 0) | (u.fifo.length && u.fifo[0].pe ? 4 : 0) | (d[b] & 3);
    W[b] = v => { d[b] = v & 3; if (v & 0x40) u.txc = false; c.irqDirty = true; };
    W[b + 1] = v => {
      const o = d[b + 1]; d[b + 1] = v & 0xfd; c.irqDirty = true;
      if (!(v & 0x10)) { u.fifo = []; u.rs = null; c.setEv(u.evR, INF); }
      if ((v ^ o) & 0x18) { if (!(v & 8)) { u.sh = null; u.buf = null; c.setEv(u.evT, INF); } u.conf(); c.pinCfg(); }
    };
    R[b + 1] = () => (d[b + 1] & 0xfd) | (u.fifo.length && u.fifo[0].v & 256 ? 2 : 0);
    W[b + 2] = v => { d[b + 2] = v; u.conf(); };
    W[b + 5] = v => { d[b + 5] = v & 15; }; W[b + 4] = v => { d[b + 4] = v; };
    R[b + 6] = () => { const f = u.fifo.shift(); u.dor = false; c.irqDirty = true; if (f) u.lastRx = f.v & 255; return u.lastRx; };
    W[b + 6] = v => {
      if (!(d[b + 1] & 8)) { c.warn('txen' + n, `Ghi UDR${n} khi TXEN${n}=0: byte bị bỏ.`); return; }
      if (u.buf !== null) { c.warn('udre' + n, `Ghi UDR${n} khi UDRE${n}=0: byte cũ bị mất. Phải chờ UDRE${n}=1.`); return; }
      const x = v | (d[b + 1] & 1 ? 256 : 0);
      if (u.sh || u.mode() === 1) u.buf = x; else u.start(x, c.now());
      c.irqDirty = true;
    };
  }
  reset() { this.fifo = []; this.buf = null; this.sh = null; this.txc = false; this.dor = false; this.lastRx = 0; this.line = 1; this.rs = null; }
  bit() { const d = this.c.data, b = this.b; return ((((d[b + 5] & 15) << 8) | d[b + 4]) + 1) * (d[b] & 2 ? 8 : 16); }
  fmt() { const d = this.c.data, b = this.b, k = ((d[b + 2] >> 1) & 3) | (d[b + 1] & 4); return { n: [5, 6, 7, 8, 8, 8, 8, 9][k], par: (d[b + 2] >> 4) & 3, st: d[b + 2] & 8 ? 2 : 1 }; }
  mode() { return this.c.data[this.b + 2] >> 6; }
  xp() { return this.n ? [3, 4] : [1, 0]; }
  half() { const d = this.c.data, b = this.b; return (((d[b + 5] & 15) << 8) | d[b + 4]) + 1; }
  conf() { // XCK chạy liên tục khi là master đồng bộ
    const c = this.c, d = c.data, b = this.b, m = this.mode(), [p, q] = this.xp(), out = (d[0x21 + 3 * p] >> q) & 1, pol = d[b + 2] & 1; this.mst = m === 1 && !!out;
    if (m === 1 && out && d[b + 1] & 0x18) { if (c.ev[12 + this.n] === INF) { this.ck = 0; c.override(p, q, 0); c.setEv(12 + this.n, c.now() + this.half()); } } else { c.setEv(12 + this.n, INF); if (m === 3) { if (!this.sh) c.override(p, q, pol); } else c.override(p, q, -1); }
  }
  clk(t) { const c = this.c; if (this.mode() === 3) { this.mspi(t); return; } this.ck ^= 1; const [p, q] = this.xp(); c.setEv(12 + this.n, t + this.half()); c.override(p, q, this.ck); this.edge(this.ck); }
  xck(l) { if (this.mode() === 1 && !this.mst) this.edge(l); }
  edge(l) { // UCPOL=0: đổi dữ liệu ở cạnh lên, lấy mẫu ở cạnh xuống
    const c = this.c, d = c.data, b = this.b; if (!!l !== !!(d[b + 2] & 1)) { if (d[b + 1] & 8) { if (this.sh && this.i >= this.sh.length) { this.sh = null; if (this.buf === null) this.txc = true; c.irqDirty = true; } if (!this.sh && this.buf !== null) { this.frame(this.buf); this.buf = null; c.irqDirty = true; } this.line = this.sh ? this.sh[this.i++] : 1; c.pinCfg(); } }
    else if (d[b + 1] & 0x10) { const v = (c.pinIn[3] >> this.rxp) & 1; if (!this.rs) { if (!v) this.rs = { i: 0, v: 0, p: 0 }; } else this.rxBit(-1); }
  }
  mspi(t) { const s = this.sh, c = this.c, d = c.data, r = d[this.b + 2], pol = r & 1, pha = (r >> 1) & 1, lsb = r & 4, [p, q] = this.xp(), put = k => { this.line = (s.v >> (lsb ? k : 7 - k)) & 1; c.pinCfg(); }; if (!s) { c.setEv(12 + this.n, INF); return; }
    if (s.i >= 16) { if (d[this.b + 1] & 0x10) { if (this.fifo.length < 2) this.fifo.push({ v: s.r }); else this.dor = true; } this.sh = null; c.irqDirty = true; if (this.buf !== null) { const x = this.buf; this.buf = null; this.start(x, t); } else { this.txc = true; c.setEv(12 + this.n, INF); } return; }
    const lead = !(s.i & 1), k = s.i >> 1; if (lead === !pha) s.r |= ((c.pinIn[3] >> this.rxp) & 1) << (lsb ? k : 7 - k); else if (pha) put(k); s.i++; c.override(p, q, lead ? pol ^ 1 : pol); if (!lead && !pha && s.i < 16) put(s.i >> 1); c.setEv(12 + this.n, s.i >= 16 ? t + 1 : t + this.half()); }
  start(x, t) {
    const m = this.mode(); if (m === 3) { this.sh = { v: x & 255, r: 0, i: 0 }; const r = this.c.data[this.b + 2]; if (!(r & 2)) { this.line = (x >> (r & 4 ? 0 : 7)) & 1; this.c.pinCfg(); } this.c.setEv(12 + this.n, t + this.half()); return; }
    if (m === 1) { this.buf = x; return; }
    this.frame(x); this.txBit(t);
  }
  frame(x) {
    const f = this.fmt(), s = [0]; let p = 0;
    for (let i = 0; i < f.n; i++) { const q = (x >> i) & 1; p ^= q; s.push(q); }
    if (f.par > 1) s.push(f.par === 3 ? p ^ 1 : p);
    for (let i = 0; i < f.st; i++) s.push(1);
    this.sh = s; this.i = 0;
  }
  txBit(t) { // gọi ở đầu mỗi bit
    if (this.i < this.sh.length) { this.line = this.sh[this.i++]; this.c.pinCfg(); this.c.setEv(this.evT, t + this.bit()); return; }
    this.sh = null; this.c.irqDirty = true;
    if (this.buf !== null) { const x = this.buf; this.buf = null; this.start(x, t); } else { this.txc = true; this.c.setEv(this.evT, INF); }
  }
  rxEdge(l, t) { if (!l && !this.rs && !this.mode() && this.c.data[this.b + 1] & 0x10) { this.rs = { i: -1, v: 0, p: 0 }; this.c.setEv(this.evR, t + this.bit() / 2); } }
  rxBit(t) {
    const l = (this.c.pinIn[3] >> this.rxp) & 1, r = this.rs, f = this.fmt(), nx = q => { if (t >= 0) this.c.setEv(this.evR, q); }; if (!r) { this.c.setEv(this.evR, INF); return; }
    if (r.i < 0) { if (l) { this.rs = null; this.c.setEv(this.evR, INF); return; } } else if (r.i < f.n) { r.v |= l << r.i; r.p ^= l; } else if (f.par > 1 && r.i === f.n) r.pe = l !== (f.par === 3 ? r.p ^ 1 : r.p);
    else {
      if (this.fifo.length < 2) this.fifo.push({ v: r.v, fe: !l, pe: !!r.pe }); else { this.dor = true; this.c.warn('dor' + this.n, `USART${this.n} tràn bộ đệm nhận (DOR${this.n}=1): chương trình đọc UDR${this.n} không kịp.`); }
      if (!l) this.c.warn('fe' + this.n, `USART${this.n} lỗi khung (FE${this.n}=1): kiểm tra lại baud rate hai bên.`);
      this.rs = null; this.c.irqDirty = true; this.c.setEv(this.evR, INF); return;
    }
    r.i++; nx(t + this.bit());
  }
}

/* ---------- CPU ---------- */
class AVR {
  constructor() {
    this.hz = 8e6; this.flash = new Uint16Array(16384).fill(0xffff); this.data = new Uint8Array(0x900); this.ee = new Uint8Array(1024).fill(0xff);
    this.op = new Uint8Array(16384); this.A = new Uint8Array(16384); this.B = new Int16Array(16384);
    this.cyc = 0; this.evNow = -1; this.jtagFuse = true; this.bp = null; this.halt = false; this.onPort = () => {}; this.onWarn = () => {}; this.analog = () => 0; this.vref = () => 5;
    this.ev = new Float64Array(16).fill(INF); this.nextEvt = INF; this.q = [];
    this.rh = new Array(256).fill(null); this.wh = new Array(256).fill(null); this.warned = new Set();
    this.drive = [0, 0, 0, 0]; this.val = [0, 0, 0, 0]; this.pull = [0, 0, 0, 0]; this.pinIn = [0, 0, 0, 0]; this.pinOld = [0, 0, 0, 0]; this.pinT = [-9, -9, -9, -9];
    this.preBase = [0, 0]; this.T = [0, 1, 2].map(n => new Timer(this, n)); this.U = [0, 1].map(n => new Usart(this, n));
    this.hooks(); this.reset(true);
  }
  now() { return this.evNow >= 0 ? this.evNow : this.cyc; }
  warn(k, m) { if (!this.warned.has(k)) { this.warned.add(k); this.onWarn(k, m); } }
  load(words) { this.flash.fill(0xffff); this.flash.set(words.subarray ? words.subarray(0, 16384) : words); for (let i = 0; i < 16384; i++) { const [o, a, b] = decode(this.flash[i]); this.op[i] = o; this.A[i] = a; this.B[i] = b; } }
  reset(por) {
    const d = this.data; if (por) for (let i = 0; i < 0x900; i++) d[i] = i < 32 || i > 255 ? (Math.random() * 256) | 0 : 0;
    const mc = por ? 1 : 2; this.por = por && this.cold ? this.cyc + 0.065 * this.hz : 0; d.fill(0, 0x20, 0x100);
    d[SPL] = 0xff; d[SPH] = 0x08; this.pc = this.bootrst ? this.bootAt() : 0; this.pbuf = new Uint16Array(64).fill(0xffff); this.spmT = -99; this.t2n = 0; this.sl = null; this.spiTx = 0; this.tsl = { ph: '' }; this.sleep = false; this.halt = false; this.irqDirty = false; this.irqV = 0; this.hold = false; this.tmp = 0;
    this.jtd = false; this.jtdT = -9; this.ext = 0; this.pcf = 0; this.ov = [0, 0, 0, 0].map(() => new Int8Array(8).fill(-1)); this.adts = false; this.adc = { on: false, busy: false, first: true, v: 0, lock: false, flag: false }; this.adcOut = 0;
    this.spi = null; this.spif = false; this.spiRead = false; this.tw = { st: 0xf8, busy: false, steps: [], sda: 1, scl: 1, started: false, mode: '' }; this.aco = 0; this.wdt = 0; this.wdif = 0; this.eeT = 0; this.eeM = -9;
    this.ev.fill(INF); this.nextEvt = INF; this.T.forEach(t => t.reset()); this.U.forEach(u => { u.reset(); d[u.b + 2] = 6; }); d[0x54] = mc; this.setEv(15, this.q.length ? this.q[0].t : INF);
    this.warned.clear(); this.pinCfg();
  }
  // hàng đợi sự kiện
  setEv(i, t) { this.ev[i] = t; let m = INF; const e = this.ev; for (let k = 0; k < 16; k++) if (e[k] < m) m = e[k]; this.nextEvt = m; }
  at(t, f) { const q = this.q, e = { t, f }; let i = q.length; while (i > 0 && q[i - 1].t > t) i--; q.splice(i, 0, e); this.setEv(15, q[0].t); return e; }
  cancel(e) { const i = this.q.indexOf(e); if (i >= 0) { this.q.splice(i, 1); this.setEv(15, this.q.length ? this.q[0].t : INF); } }
  service() {
    while (this.nextEvt <= this.cyc) {
      const t = this.nextEvt; let i = 0; while (this.ev[i] !== t) i++;
      this.evNow = t;
      if (i < 3) { const x = this.T[i]; x.sync(); x.sched(); if (this.ev[i] <= t) this.setEv(i, t + 1); }
      else if (i === 3 || i === 5) this.U[(i - 3) >> 1].txBit(t);
      else if (i === 4 || i === 6) this.U[(i - 4) >> 1].rxBit(t);
      else if (i === 7) this.adcDone(t);
      else if (i === 8) this.spiStep(t);
      else if (i === 9) this.twStep(t);
      else if (i === 10) { this.data[0x3f] &= ~2; this.irqDirty = true; this.setEv(10, INF); }
      else if (i === 11) this.wdtHit(t);
      else if (i === 12 || i === 13) this.U[i - 12].clk(t);
      else if (i === 14) { this.data[0x57] &= ~0x1f; this.irqDirty = true; this.setEv(14, INF); }
      else if (i === 15) { const e = this.q.shift(); this.setEv(15, this.q.length ? this.q[0].t : INF); e.f(t); }
      else this.setEv(i, INF);
    }
    this.evNow = -1;
  }
  // Timer2 chạy từ thạch anh 32,768 kHz ở TOSC1/TOSC2 hoặc xung ngoài ở TOSC1 (EXCLK)
  t2div(cs) { const k = this.T ? this.T[2].ps[cs] : 0, a = this.data[0xb6]; if (!(a & 0x20)) return k; return a & 0x40 ? -3 : this.xtal32 ? k * this.hz / 32768 : 0; }
  t2upd() { const t = this.T[2]; t.sync(); t.div = this.t2div(t.cs); if (this.data[0xb6] & 0x20 && !(this.data[0xb6] & 0x40) && !this.xtal32) this.warn('as2', 'Timer2: AS2=1 nhưng chưa có thạch anh 32,768 kHz ở PC6–PC7 nên Timer2 đứng yên. Bật thạch anh ở tab Module ngoài.'); t.sched(); this.portOut(2); }
  // chân I/O
  override(p, b, v) { if (this.ov[p][b] !== v) { this.ov[p][b] = v; this.portOut(p); } }
  pinCfg() { for (let p = 0; p < 4; p++) this.portOut(p); }
  jtagOn() { return this.jtagFuse && !this.jtd; }
  portOut(p) {
    const d = this.data, ddr = d[0x21 + 3 * p], port = d[0x22 + 3 * p]; let dr = ddr, v = port, pu = port & ~ddr; const ov = this.ov[p];
    for (let b = 0; b < 8; b++) if (ov[b] >= 0) v = (v & ~(1 << b)) | (ov[b] << b);
    if (p === 3) for (const u of this.U) {
      const c = d[u.b + 1];
      if (c & 8) { dr |= 1 << u.txp; pu &= ~(1 << u.txp); v = (v & ~(1 << u.txp)) | (u.line << u.txp); }
      if (c & 0x10) { dr &= ~(1 << u.rxp); pu = (pu & ~(1 << u.rxp)) | (port & (1 << u.rxp)); }
    }
    if (p === 1 && d[0x4c] & 0x40) { const ms = d[0x4c] & 0x10; dr &= ~(ms ? 0x40 : 0xb0); if (!ms && (this.pinIn[1] & 0x10)) dr &= ~0x40; pu |= port & (ms ? 0x40 : 0xb0); }
    if (p === 2) {
      if (d[0xbc] & 4) { const T = this.tw; dr = (dr & ~3) | (T.scl ? 0 : 1) | (T.sda ? 0 : 2); v &= ~3; pu = (pu & ~3) | (port & 3 & ~dr); }
      if (this.jtagOn()) { dr &= ~0x3c; pu |= 0x3c; }
      if (d[0xb6] & 0x20) { dr &= ~0xc0; pu &= ~0xc0; }
    }
    if (d[0x55] & 0x10) pu = 0;
    if (dr !== this.drive[p] || ((v ^ this.val[p]) & dr) || pu !== this.pull[p]) {
      const ch = (dr ^ this.drive[p]) | ((v ^ this.val[p]) & 255) | (pu ^ this.pull[p]);
      this.drive[p] = dr; this.val[p] = v; this.pull[p] = pu; this.onPort(p, ch);
    } else this.val[p] = v;
  }
  setPin(p, b, l) {
    const m = 1 << b, o = this.pinIn[p]; if (((o >> b) & 1) === l) return;
    const t = this.now(), d = this.data; if (this.pinT[p] !== t) { this.pinOld[p] = o; this.pinT[p] = t; }
    this.pinIn[p] = l ? o | m : o & ~m;
    if (d[0x68] & (1 << p) && d[p === 3 ? 0x73 : 0x6b + p] & m) { this.pcf |= 1 << p; this.irqDirty = true; } else if (d[p === 3 ? 0x73 : 0x6b + p] & m) this.pcf |= 1 << p;
    const ex = p === 3 && b === 2 ? 0 : p === 3 && b === 3 ? 1 : p === 1 && b === 2 ? 2 : -1;
    if (ex >= 0) { const s = (d[0x69] >> (2 * ex)) & 3; if (s === 1 || (s === 2 && !l) || (s === 3 && l)) { this.ext |= 1 << ex; if (ex === 0 && this.adts) this.adcTrig(2); } this.irqDirty = true; }
    if (p === 1 && b < 2) { const T = this.T[b]; if (T.div === (l ? -2 : -1)) T.ext(); }
    if (p === 3) {
      if (b === 0) this.U[0].rxEdge(l, t); else if (b === 2) this.U[1].rxEdge(l, t);
      else if (b === 6 && ((d[0x81] >> 6) & 1) === l) { const T = this.T[1]; T.sync(); if (T.topSrc !== 2) T.icr = T.cnt; T.set(0x20); T.sched(); }
    }
    if (p === 1 && (b === 2 || b === 3)) this.acoUpd();
    if (p === 1 && (b === 4 || b === 7) && (d[0x4c] & 0x50) === 0x40) this.spiSlave(b, l);
    if (p === 1 && b === 0) this.U[0].xck(l, t); else if (p === 3 && b === 4) this.U[1].xck(l, t);
    if (p === 2 && b < 2 && d[0xbc] & 4) this.twSlave(b, l);
    if (p === 2 && b === 6 && l && (d[0xb6] & 0x60) === 0x60) { const T = this.T[2], k = T.ps[T.cs]; if (k && ++this.t2n % k === 0) T.ext(); }
  }
  acoUpd() {
    const d = this.data; if (d[0x50] & 0x80) return; const a = (d[0x50] & 0x40 ? 1.1 : this.analog(1, 2)) > this.analog(1, 3) ? 1 : 0;
    if (a !== this.aco) { this.aco = a; const s = d[0x50] & 3; if (s === 0 || (s === 2 && !a) || (s === 3 && a)) { d[0x50] |= 0x10; this.irqDirty = true; } }
  }
  readPin(p, t) { return t < this.pinT[p] + 1 ? this.pinOld[p] : this.pinIn[p]; } // bộ đồng bộ trễ 1 chu kỳ: cần NOP sau OUT
  hooks() {
    const { rh: R, wh: W, data: d } = this;
    for (let p = 0; p < 4; p++) {
      const a = 0x20 + 3 * p; R[a] = () => this.readPin(p, this.now()); W[a] = v => { d[a + 2] ^= v; this.portOut(p); };
      W[a + 1] = v => { d[a + 1] = v; if (p === 1 || p === 3) this.U.forEach(u => { if (u.mode() === 1) u.conf(); }); this.portOut(p); }; W[a + 2] = v => { d[a + 2] = v; this.portOut(p); };
    }
    this.T[0].regs(0x44, 0x35, 0x6e); this.T[1].regs(0x80, 0x36, 0x6f); this.T[2].regs(0xb0, 0x37, 0x70);
    W[0xb6] = v => { d[0xb6] = v & 0x60; this.t2upd(); };
    W[0x43] = v => { if (v & 1) { this.T[0].sync(); this.T[1].sync(); this.preBase[0] = this.now(); this.T[0].sched(); this.T[1].sched(); } if (v & 2) { this.T[2].sync(); this.preBase[1] = this.now(); this.T[2].sched(); } d[0x43] = v & 0x80; };
    R[0x3c] = () => this.ext; W[0x3c] = v => { this.ext &= ~v; this.irqDirty = true; }; R[0x3b] = () => this.pcf; W[0x3b] = v => { this.pcf &= ~v; this.irqDirty = true; };
    for (const a of [0x3d, 0x68, 0x69, 0x6b, 0x6c, 0x6d, 0x73]) W[a] = v => { d[a] = v; this.irqDirty = true; };
    W[0x55] = v => { const j = !!(v & 0x80), t = this.now(); if (t - this.jtdT <= 4 && this.jtdV === j) { this.jtd = j; } this.jtdT = t; this.jtdV = j; d[0x55] = v & 0x7e | (this.jtd ? 0x80 : 0); this.pinCfg(); };
    W[0x57] = v => { d[0x57] = (v & 0xbf) | (d[0x57] & 0x40); this.spmT = this.now(); this.irqDirty = true; };
    W[0x54] = v => { d[0x54] &= v; };
    // EEPROM trong
    W[0x3f] = v => {
      const t = this.now(), a = ((d[0x42] & 3) << 8) | d[0x41]; let r = (d[0x3f] & 2) | (v & 0x38);
      if (v & 1 && !(d[0x3f] & 2)) { d[0x40] = this.ee[a]; this.cyc += 4; }
      if (v & 4) { this.eeM = t; r |= 4; }
      if (v & 2 && !(d[0x3f] & 2)) { if (t - this.eeM <= 6) { this.ee[a] = d[0x40]; r = (r | 2) & ~4; this.setEv(10, t + 0.0034 * this.hz); } else this.warn('eempe', 'EEPE được ghi mà chưa set EEMPE trong 4 chu kỳ trước đó: EEPROM không ghi.'); }
      d[0x3f] = r; this.irqDirty = true;
    };
    R[0x3f] = () => { if (d[0x3f] & 4 && this.now() - this.eeM > 4) d[0x3f] &= ~4; return d[0x3f]; };
    // ADC
    W[0x7a] = v => {
      const A = this.adc, was = d[0x7a] & 0x80; d[0x7a] = v & 0xaf; if (v & 0x10) A.flag = false; this.irqDirty = true;
      if (!(v & 0x80)) { A.busy = false; A.first = true; this.setEv(7, INF); } else if (!was) A.first = true;
      this.adts = !!(v & 0xa0) && (v & 0x20) && (d[0x7b] & 7) > 0;
      if (v & 0x40 && v & 0x80 && !A.busy) this.adcStart(this.now());
    };
    R[0x7a] = () => (d[0x7a] & 0xaf) | (this.adc.busy ? 0x40 : 0) | (this.adc.flag ? 0x10 : 0);
    W[0x7b] = v => { d[0x7b] = v & 0x47; this.adts = !!(d[0x7a] & 0x20) && (v & 7) > 0; };
    R[0x78] = () => { this.adc.lock = true; return this.adcOut & 255; }; R[0x79] = () => { this.adc.lock = false; return this.adcOut >> 8; };
    // SPI
    W[0x4c] = v => { d[0x4c] = v; if (!(v & 0x40)) this.spi = null; this.spiIdle(); this.irqDirty = true; this.portOut(1); };
    W[0x4d] = v => { d[0x4d] = v & 1; }; R[0x4d] = () => { this.spiRead = this.spif; return (this.spif ? 0x80 : 0) | d[0x4d]; };
    R[0x4e] = () => { if (this.spiRead) this.spif = false; return this.spiRx || 0; };
    W[0x4e] = v => {
      if (this.spiRead) this.spif = false; const c = d[0x4c]; if (!(c & 0x40)) return;
      if (c & 0x10 && !(d[0x24] & 0x10) && !((this.pinIn[1] >> 4) & 1)) { d[0x4c] &= ~0x10; this.spif = true; this.irqDirty = true; this.portOut(1); this.warn('ss', 'SPI: chân SS (PB4) đang là ngõ vào mức 0 nên MSTR tự bị xóa. Đặt PB4 làm ngõ ra trước khi bật SPI master.'); return; }
      if (!(c & 0x10)) { this.spiTx = v; if (this.sl && !this.sl.n && !(c & 4)) { this.sl.tx = v; this.sl.nw = false; this.override(1, 6, (v >> (c & 0x20 ? 0 : 7)) & 1); } return; } if (this.spi) return;
      const div = [4, 16, 64, 128][c & 3] >> (d[0x4d] & 1);
      this.spi = { v, r: 0, i: 0, h: div / 2, cpol: (c >> 3) & 1, cpha: (c >> 2) & 1, lsb: c & 0x20 };
      if (!this.spi.cpha) this.spiPut(); this.setEv(8, this.now() + this.spi.h);
    };
    // TWI
    W[0xbc] = v => {
      const T = this.tw; const old = d[0xbc]; d[0xbc] = (old & 0x80) | (v & 0x75);
      if ((old ^ v) & 4) { T.sda = T.scl = 1; T.steps = []; T.busy = false; T.started = false; this.portOut(2); }
      if (v & 0x80) { d[0xbc] &= 0x7f; if (v & 4) this.twGo(v); }
      this.irqDirty = true;
    };
    R[0xb9] = () => (this.tw.st & 0xf8) | (d[0xb9] & 3); W[0xb9] = v => { d[0xb9] = v & 3; };
    R[0x50] = () => { this.acoUpd(); return (d[0x50] & 0xdf) | (this.aco << 5); }; W[0x50] = v => { d[0x50] = (v & 0xcf) | (v & 0x10 ? 0 : d[0x50] & 0x10); this.irqDirty = true; };
    W[0x60] = v => { d[0x60] = v & 0x7f; if (v & 0x80) this.wdif = 0; this.wdr(); }; R[0x60] = () => d[0x60] | (this.wdif ? 0x80 : 0);
  }
  wdr() { const v = this.data[0x60]; this.setEv(11, v & 0x48 ? this.now() + (2048 << ((v & 7) | ((v >> 2) & 8))) / 128e3 * this.hz : INF); }
  wdtHit(t) { const d = this.data; if (d[0x60] & 0x40) { this.wdif = 1; this.irqDirty = true; if (d[0x60] & 8) d[0x60] &= ~0x40; this.wdr(); } else { this.evNow = -1; this.reset(false); d[0x54] = 8; this.onWarn('wdt', 'Watchdog tràn: MCU tự reset.'); } }
  // ADC
  adcClk() { return [2, 2, 4, 8, 16, 32, 64, 128][this.data[0x7a] & 7]; }
  adcStart(t) {
    const A = this.adc, k = this.adcClk(), hz = this.hz / k; A.busy = true; A.mux = this.data[0x7c];
    if (hz > 1.05e6) this.warn('adcclk', `Xung ADC ${(hz / 1e6).toFixed(1)} MHz quá nhanh (nên 50–200 kHz). Ở 8 MHz chọn prescaler 64 hoặc 128.`);
    this.setEv(7, t + (A.first ? 25 : 13) * k); A.first = false;
  }
  adcTrig(k) { if (k && this.adts && (this.data[0x7b] & 7) === k && this.data[0x7a] & 0x80 && !this.adc.busy) this.adcStart(this.now()); }
  adcDone(t) {
    const d = this.data, A = this.adc, m = A.mux & 31, ref = [this.vref(), 5, 1.1, 2.56][A.mux >> 6], hz = this.hz / this.adcClk(), ch = k => this.analog(0, k); let v, diff = true, g = 1, p, n;
    if (m < 8) { v = ch(m); diff = false; } else if (m === 30) { v = 1.1; diff = false; } else if (m === 31) { v = 0; diff = false; }
    else if (m < 16) { n = m & 4 ? 2 : 0; p = n + (m & 1); g = m & 2 ? 200 : 10; } else if (m < 24) { p = m - 16; n = 1; } else { p = m - 24; n = 2; }
    const ns = (Math.random() + Math.random() - 1) * (0.35 + Math.max(0, hz / 2e5 - 1) * 0.6); let r;
    if (diff) r = Math.max(-512, Math.min(511, Math.floor((ch(p) - ch(n)) * g * 512 / ref + ns))) & 1023;
    else r = Math.max(0, Math.min(1023, Math.floor(v * 1024 / ref + 0.5 * ns)));
    if (!A.lock) this.adcOut = d[0x7c] & 0x20 ? r << 6 : r;
    A.last = r; A.busy = false; A.flag = true; this.irqDirty = true; this.setEv(7, INF);
    if (d[0x7a] & 0x20 && (d[0x7b] & 7) === 0) this.adcStart(t);
  }
  // SPI slave: nhận xung SCK từ ngoài, SS (PB4) mức 0
  spiSlave(b, l) {
    const c = this.data[0x4c], pol = (c >> 3) & 1, pha = (c >> 2) & 1, S = this.sl || (this.sl = { n: 0, r: 0 }), lsb = c & 0x20, put = () => this.override(1, 6, (S.tx >> (lsb ? S.k : 7 - S.k)) & 1);
    if (b === 4) { S.n = S.r = S.k = 0; S.tx = this.spiTx || 0; if (!l && !pha) put(); this.portOut(1); return; }
    if (this.pinIn[1] & 0x10) return; const lead = l !== pol;
    if (lead !== !!pha) { const v = (this.pinIn[1] >> 5) & 1; S.r |= v << (lsb ? S.n : 7 - S.n); if (++S.n === 8) { this.spiRx = S.r; this.spif = true; this.spiRead = false; this.irqDirty = true; S.n = S.r = S.k = 0; S.nw = true; } }
    else { if (pha) { if (S.nw || !S.n) { S.tx = this.spiTx || 0; S.nw = false; S.k = 0; } else S.k = S.n; } else { S.k = S.n; if (S.nw) { S.tx = this.spiTx || 0; S.nw = false; } } put(); }
  }
  // SPI master
  spiIdle() { const c = this.data[0x4c]; if (c & 0x40 && c & 0x10) { if (!this.spi) this.override(1, 7, (c >> 3) & 1); if (this.ov[1][5] < 0) this.override(1, 5, 1); } else { this.override(1, 7, -1); this.override(1, 5, -1); } if ((c & 0x50) !== 0x40) this.override(1, 6, -1); }
  spiPut() { const s = this.spi, k = s.i >> 1; this.override(1, 5, (s.v >> (s.lsb ? k : 7 - k)) & 1); }
  spiStep(t) {
    const s = this.spi; if (!s) { this.setEv(8, INF); return; }
    if (s.i >= 16) { this.spi = null; this.spiRx = s.r; this.spif = true; this.spiRead = false; this.irqDirty = true; this.setEv(8, INF); return; }
    const lead = !(s.i & 1), smp = lead !== !!s.cpha;
    if (!smp && s.cpha) { this.spiPut(); }
    if (smp) { const b = (this.pinIn[1] >> 6) & 1, k = s.i >> 1; s.r |= b << (s.lsb ? k : 7 - k); }
    s.i++; this.override(1, 7, lead ? s.cpol ^ 1 : s.cpol);
    if (!smp && !s.cpha && s.i < 16) this.spiPut();
    this.setEv(8, s.i >= 16 ? t + 1 : t + s.h);
  }
  // TWI master, từng phần tư chu kỳ SCL
  twGo(v) {
    const X = this.tsl; if (X.hold) { X.hold = false; X.me = true; if (X.ph === 'tx') { X.o = this.data[0xbb]; this.tw.sda = X.o >> 7; this.portOut(2); } this.tw.scl = 1; this.portOut(2); X.me = false; return; }
    if (!(v & 0x30) && !this.tw.started) return;
    const T = this.tw, S = T.steps = [], d = this.data; T.busy = true; const P = (sda, scl, f) => S.push([sda, scl, f]);
    if (v & 0x10) { P(0, 0); P(0, 1); P(1, 1, () => { d[0xbc] &= ~0x10; T.started = false; T.st = 0xf8; T.busy = false; }); if (!(v & 0x20)) { this.twRun(); return; } }
    if (v & 0x20) { const rep = T.started && !(v & 0x10); P(1, T.scl); P(1, 1); P(0, 1); P(0, 0, () => { T.started = true; T.mode = 'sla'; this.twDone(rep ? 0x10 : 0x08); }); this.twRun(); return; }
    if (!T.started) { T.busy = false; return; }
    if (T.mode === 'mr') {
      let r = 0; for (let i = 7; i >= 0; i--) { P(1, 0); P(1, 0); P(1, 1); P(1, 1, () => { r |= this.sdaIn() << i; }); }
      const ack = v & 0x40 ? 0 : 1; P(ack, 0); P(ack, 0); P(ack, 1); P(ack, 1); P(ack, 0, () => { d[0xbb] = r; this.twDone(ack ? 0x58 : 0x50); });
    } else {
      const x = d[0xbb], sla = T.mode === 'sla'; let a = 1; for (let i = 7; i >= 0; i--) { const b = (x >> i) & 1; P(null, 0); P(b, 0); P(b, 1); P(b, 1); }
      P(null, 0); P(1, 0); P(1, 1); P(1, 1, () => { a = this.sdaIn(); }); P(1, 0, () => { if (sla) { T.mode = x & 1 ? 'mr' : 'mt'; this.twDone(x & 1 ? (a ? 0x48 : 0x40) : a ? 0x20 : 0x18); if (a) this.warn('twnack', `TWI: không thiết bị nào trả ACK cho địa chỉ 0x${x.toString(16)}. Kiểm tra dây SCL (PC0), SDA (PC1).`); } else this.twDone(a ? 0x30 : 0x28); });
    }
    this.twRun();
  }
  // TWI slave: địa chỉ trong TWAR, TWEA=1. Giữ SCL thấp tới khi chương trình xóa TWINT
  twSlave(b, l) {
    const T = this.tw, S = this.tsl, d = this.data, scl = this.pinIn[2] & 1, sda = (this.pinIn[2] >> 1) & 1; if (T.busy || T.started) return; const P = v => { T.sda = v; this.portOut(2); };
    if (b === 1) { if (scl && !S.me) { if (!l) { S.ph = 'addr'; S.n = 0; S.b = 0; } else if (S.ph) { const w = S.on; S.ph = ''; S.on = false; if (w === 'rx') { T.st = 0xa0; d[0xbc] |= 0x80; this.irqDirty = true; } } } return; }
    if (!S.ph) return;
    if (l) { if (S.ph === 'addr' || S.ph === 'rx') { if (S.n < 8) S.b = ((S.b << 1) | sda) & 255; S.n++; } else if (S.ph === 'tx') { if (S.n === 8) S.ak = sda; S.n++; } return; }
    const stop = st => { T.st = st; T.scl = 0; S.hold = true; d[0xbc] |= 0x80; this.irqDirty = true; this.portOut(2); }; S.me = true;
    if (S.ph === 'addr') { if (S.n === 8) { const gc = S.b === 0 && d[0xba] & 1; if (d[0xbc] & 0x40 && (gc || (((S.b >> 1) ^ (d[0xba] >> 1)) & ~(d[0xbd] >> 1) & 127) === 0)) { S.gc = gc; S.rd = S.b & 1; P(0); } else S.ph = ''; } else if (S.n === 9) { P(1); d[0xbb] = S.b; S.n = 0; S.b = 0; S.ph = S.on = S.rd ? 'tx' : 'rx'; stop(S.rd ? 0xa8 : S.gc ? 0x70 : 0x60); } }
    else if (S.ph === 'rx') { if (S.n === 8) { S.ea = d[0xbc] & 0x40; if (S.ea) P(0); } else if (S.n === 9) { P(1); d[0xbb] = S.b; S.n = 0; S.b = 0; stop((S.ea ? 0x80 : 0x88) + (S.gc ? 0x10 : 0)); if (!S.ea) S.ph = ''; } }
    else if (S.ph === 'tx') { if (S.n < 8) { if (S.n) P((S.o >> (7 - S.n)) & 1); } else if (S.n === 8) P(1); else { S.n = 0; stop(S.ak ? 0xc0 : 0xb8); if (S.ak) S.ph = ''; } }
    S.me = false;
  }
  sdaIn() { return (this.pinIn[2] >> 1) & 1; }
  twRun() { this.setEv(9, this.now() + 1); }
  twDone(s) { this.tw.st = s; this.tw.busy = false; this.data[0xbc] |= 0x80; this.irqDirty = true; }
  twStep(t) {
    const T = this.tw, s = T.steps.shift(), d = this.data; if (!s) { this.setEv(9, INF); return; }
    if (s[1] === 0) { T.scl = 0; this.portOut(2); if (s[0] !== null) T.sda = s[0]; } else if (s[0] !== null) T.sda = s[0]; if (s[1] === 1) T.scl = 1; this.portOut(2);
    if (s[2]) s[2](); const per = 16 + 2 * d[0xb8] * [1, 4, 16, 64][d[0xb9] & 3]; this.setEv(9, T.steps.length ? t + per / 4 : INF);
  }
  /* Vector ngắt: ưu tiên theo số thứ tự */
  scan() {
    this.irqDirty = false; const d = this.data, im = d[0x3d], T = this.T, U = this.U; let v = 0;
    const ic = d[0x69], low = (this.ext & im) | (!(ic & 3) && im & 1 && !(this.pinIn[3] & 4) ? 1 : 0) | (!(ic & 12) && im & 2 && !(this.pinIn[3] & 8) ? 2 : 0) | (!(ic & 48) && im & 4 && !(this.pinIn[1] & 4) ? 4 : 0), pc = this.pcf & d[0x68];
    if (low) v = low & 1 ? 1 : low & 2 ? 2 : 3; else if (pc) v = pc & 1 ? 4 : pc & 2 ? 5 : pc & 4 ? 6 : 7; else if (this.wdif && d[0x60] & 0x40) v = 8;
    else {
      const t2 = T[2].flags & T[2].mask, t1 = T[1].flags & T[1].mask, t0 = T[0].flags & T[0].mask, ur = u => { const c = d[u.b + 1]; return c & 0x80 && u.fifo.length ? 1 : c & 0x20 && u.buf === null ? 2 : c & 0x40 && u.txc ? 3 : 0; }; let k;
      if (t2 & 7) v = t2 & 2 ? 9 : t2 & 4 ? 10 : 11; else if (t1 & 0x27) v = t1 & 0x20 ? 12 : t1 & 2 ? 13 : t1 & 4 ? 14 : 15; else if (t0 & 7) v = t0 & 2 ? 16 : t0 & 4 ? 17 : 18;
      else if (d[0x4c] & 0x80 && this.spif) v = 19; else if ((k = ur(U[0]))) v = 19 + k; else if ((d[0x50] & 0x18) === 0x18) v = 23; else if (this.adc.flag && d[0x7a] & 8) v = 24;
      else if (d[0x3f] & 8 && !(d[0x3f] & 2)) v = 25; else if ((d[0xbc] & 0x81) === 0x81) v = 26; else if ((d[0x57] & 0x81) === 0x80) v = 27; else if ((k = ur(U[1]))) v = 27 + k;
    }
    this.irqV = v;
  }
  ack(v) {
    const T = this.T, d = this.data;
    if (v < 4) this.ext &= ~(1 << (v - 1)); else if (v < 8) this.pcf &= ~(1 << (v - 4)); else if (v === 8) this.wdif = 0;
    else if (v < 12) T[2].flags &= ~[2, 4, 1][v - 9]; else if (v === 12) T[1].flags &= ~0x20; else if (v < 16) T[1].flags &= ~[2, 4, 1][v - 13]; else if (v < 19) T[0].flags &= ~[2, 4, 1][v - 16];
    else if (v === 19) this.spif = false; else if (v === 22) this.U[0].txc = false; else if (v === 30) this.U[1].txc = false; else if (v === 23) d[0x50] &= ~0x10; else if (v === 24) this.adc.flag = false;
    this.irqDirty = true;
  }
  sp() { return this.data[SPL] | (this.data[SPH] << 8); }
  setSp(s) { this.data[SPL] = s & 255; this.data[SPH] = (s >> 8) & 255; }
  pushPc(pc) { let s = this.sp(); this.wr(s, pc & 255); this.wr(s - 1, pc >> 8); this.setSp(s - 2); if (s < 0x102) this.warn('stk', 'Stack tràn xuống dưới SRAM (SP < 0x0100). Kiểm tra PUSH/POP, CALL/RET có cân nhau không.'); }
  bootAt() { return [0x3800, 0x3c00, 0x3e00, 0x3f00][this.bootsz || 0]; }
  setWord(i, w) { this.flash[i] = w; const [o, a, b] = decode(w); this.op[i] = o; this.A[i] = a; this.B[i] = b; }
  spm(pc) {
    const d = this.data, c = d[0x57] & 0x1f, z = ((d[30] | (d[31] << 8)) >> 1) & 0x3fff, pg = z & ~63; if (this.cyc - this.spmT > 8 || !(c & 1)) return;
    if (pc < this.bootAt()) { this.warn('spm', `SPM chỉ có tác dụng khi chạy trong vùng bootloader (từ 0x${this.bootAt().toString(16).toUpperCase()}). Đặt đoạn ghi flash bằng .org ở đó.`); d[0x57] &= ~0x1f; return; }
    if (c === 1) { this.pbuf[z & 63] = d[0] | (d[1] << 8); d[0x57] &= ~1; return; } if (c === 0x11) { d[0x57] &= ~0x51; this.pbuf.fill(0xffff); return; }
    if (c === 3) for (let i = 0; i < 64; i++) this.setWord(pg + i, 0xffff); else if (c === 5) { for (let i = 0; i < 64; i++) this.setWord(pg + i, this.flash[pg + i] & this.pbuf[i]); this.pbuf.fill(0xffff); } else { d[0x57] &= ~0x1f; return; }
    if (pg < 0x3800) d[0x57] |= 0x40; else this.cyc += Math.round(0.004 * this.hz); this.setEv(14, this.cyc + 0.004 * this.hz);
  }
  popPc() { const s = this.sp(); if (s + 2 > 0x8ff) this.warn('stku', 'RET khi stack rỗng: SP vượt RAMEND. Có thể thiếu CALL hoặc PUSH/POP lệch nhau.'); const h = this.rd(s + 1), l = this.rd(s + 2); this.setSp(s + 2); return ((h << 8) | l) & 0x3fff; }
  rd(a) { if (a < 256) { const h = this.rh[a]; if (h && a >= 32) return h(); return this.data[a]; } if (a < 0x900) return this.data[a]; this.warn('ram', `Đọc ngoài SRAM (địa chỉ 0x${a.toString(16)}).`); return 0; }
  wr(a, v) { if (a < 256) { const h = a >= 32 && this.wh[a]; if (h) { h(v); return; } this.data[a] = v; return; } if (a < 0x900) this.data[a] = v; else this.warn('ram', `Ghi ngoài SRAM (địa chỉ 0x${a.toString(16)}).`); }
  run(limit) {
    while (this.cyc < limit) {
      if (this.cyc >= this.nextEvt) this.service();
      if (this.irqDirty) this.scan();
      if (this.irqV && !this.hold) {
        this.sleep = this.sleep && !(this.data[SREG] & 0x80);
        if (this.data[SREG] & 0x80) { const v = this.irqV; this.ack(v); this.pushPc(this.pc); this.data[SREG] &= 0x7f; this.pc = v * 2 + (this.data[0x55] & 2 ? this.bootAt() : 0); this.cyc += 4; continue; }
      }
      this.hold = false;
      if (this.por > this.cyc) { this.cyc = Math.max(this.cyc + 1, Math.min(limit, this.por, this.nextEvt)); continue; } // chờ khởi động 65 ms (cầu chì SUT)
      if (this.sleep) { this.cyc = Math.max(this.cyc + 1, Math.min(limit, this.nextEvt)); continue; }
      if (this.bp && this.bp[this.pc] && this.skip !== this.pc) { this.halt = true; this.skip = this.pc; return true; }
      this.skip = -1; this.step1();
      if (this.halt) return true;
    }
    return false;
  }
  stepOne() { this.skip = this.pc; const c = this.cyc; const bp = this.bp; this.bp = null; this.halt = false; this.run(c + 1); this.bp = bp; if (this.cyc >= this.nextEvt) this.service(); }
  skipNext() { const o = this.op[this.pc]; const n = o === 67/*JMP*/ || o === 68/*CALL*/ || o === 28/*LDS*/ || o === 39/*STS*/ ? 2 : 1; this.pc += n; this.cyc += n; }
  step1() {
    const d = this.data, pc = this.pc & 0x3fff, a = this.A[pc], b = this.B[pc]; this.pc = pc + 1; let r, x, y, s;
    switch (this.op[pc]) {
      case 0/*NOP*/: this.cyc++; break;
      case 1/*MOVW*/: d[a] = d[b]; d[a + 1] = d[b + 1]; this.cyc++; break;
      case 2/*MUL*/: r = d[a] * d[b]; this.mul(r, 0); break;
      case 3/*MULS*/: r = ((d[a] << 24) >> 24) * ((d[b] << 24) >> 24); this.mul(r, 0); break;
      case 4/*MULSU*/: r = ((d[a] << 24) >> 24) * d[b]; this.mul(r, 0); break;
      case 5/*FMUL*/: this.mul(d[a] * d[b], 1); break;
      case 6/*FMULS*/: this.mul(((d[a] << 24) >> 24) * ((d[b] << 24) >> 24), 1); break;
      case 7/*FMULSU*/: this.mul(((d[a] << 24) >> 24) * d[b], 1); break;
      case 12/*CP*/: this.sub(d[a], d[b], 0, 0); this.cyc++; break;
      case 8/*CPC*/: this.sub(d[a], d[b], d[SREG] & 1, 1); this.cyc++; break;
      case 19/*CPI*/: this.sub(d[a], b & 255, 0, 0); this.cyc++; break;
      case 13/*SUB*/: d[a] = this.sub(d[a], d[b], 0, 0); this.cyc++; break;
      case 9/*SBC*/: d[a] = this.sub(d[a], d[b], d[SREG] & 1, 1); this.cyc++; break;
      case 21/*SUBI*/: d[a] = this.sub(d[a], b & 255, 0, 0); this.cyc++; break;
      case 20/*SBCI*/: d[a] = this.sub(d[a], b & 255, d[SREG] & 1, 1); this.cyc++; break;
      case 10/*ADD*/: case 14/*ADC*/:
        x = d[a]; y = d[b]; r = x + y + (this.op[pc] === 14/*ADC*/ ? d[SREG] & 1 : 0); s = r & 255; d[a] = s;
        this.flagsAdd(x, y, s, r); this.cyc++; break;
      case 15/*AND*/: r = d[a] &= d[b]; this.logic(r); this.cyc++; break;
      case 23/*ANDI*/: r = d[a] &= b; this.logic(r); this.cyc++; break;
      case 17/*OR*/: r = d[a] |= d[b]; this.logic(r); this.cyc++; break;
      case 22/*ORI*/: r = d[a] |= b; this.logic(r); this.cyc++; break;
      case 16/*EOR*/: r = d[a] ^= d[b]; this.logic(r); this.cyc++; break;
      case 18/*MOV*/: d[a] = d[b]; this.cyc++; break;
      case 79/*LDI*/: d[a] = b; this.cyc++; break;
      case 11/*CPSE*/: this.cyc++; if (d[a] === d[b]) this.skipNext(); break;
      case 48/*COM*/: r = d[a] = 255 - d[a]; this.logic(r); d[SREG] |= 1; this.cyc++; break;
      case 49/*NEG*/: x = d[a]; r = d[a] = (-x) & 255; s = d[SREG] & 0xc0; if (r) s |= 1; else s |= 2; if (r & 128) s |= 4; if (r === 128) s |= 8; if ((r | x) & 8) s |= 32; if (((s >> 2) ^ (s >> 3)) & 1) s |= 16; d[SREG] = s; this.cyc++; break;
      case 50/*SWAP*/: x = d[a]; d[a] = (x << 4) | (x >> 4); this.cyc++; break;
      case 51/*INC*/: r = d[a] = (d[a] + 1) & 255; this.nzv(r, r === 128); this.cyc++; break;
      case 66/*DEC*/: r = d[a] = (d[a] - 1) & 255; this.nzv(r, r === 127); this.cyc++; break;
      case 52/*ASR*/: x = d[a]; r = d[a] = (x >> 1) | (x & 128); this.shr(r, x & 1); break;
      case 53/*LSR*/: x = d[a]; r = d[a] = x >> 1; this.shr(r, x & 1); break;
      case 54/*ROR*/: x = d[a]; r = d[a] = (x >> 1) | ((d[SREG] & 1) << 7); this.shr(r, x & 1); break;
      case 55/*BSET*/: d[SREG] |= 1 << a; if (a === 7) this.hold = true; this.cyc++; break;
      case 56/*BCLR*/: d[SREG] &= ~(1 << a); this.cyc++; break;
      case 57/*RET*/: this.pc = this.popPc(); this.cyc += 4; break;
      case 58/*RETI*/: this.pc = this.popPc(); this.cyc += 4; d[SREG] |= 128; this.hold = true; break;
      case 59/*SLEEP*/: this.cyc++; if (d[0x53] & 1) this.sleep = true; break;
      case 60/*BREAK*/: this.cyc++; this.halt = true; break;
      case 61/*WDR*/: this.cyc++; if (d[0x60] & 0x48) this.wdr(); break;
      case 62/*LPM0*/: d[0] = this.pm(d[30] | (d[31] << 8)); this.cyc += 3; break;
      case 31/*LPMZ*/: d[a] = this.pm(d[30] | (d[31] << 8)); this.cyc += 3; break;
      case 32/*LPMZP*/: x = d[30] | (d[31] << 8); d[a] = this.pm(x); this.setw(30, x + 1); this.cyc += 3; break;
      case 64/*IJMP*/: this.pc = d[30] | (d[31] << 8); this.cyc += 2; break;
      case 65/*ICALL*/: this.pushPc(this.pc); this.pc = d[30] | (d[31] << 8); this.cyc += 3; break;
      case 67/*JMP*/: this.pc = this.flash[pc + 1] & 0x3fff; this.cyc += 3; break;
      case 68/*CALL*/: this.pushPc(pc + 2); this.pc = this.flash[pc + 1] & 0x3fff; this.cyc += 4; break;
      case 77/*RJMP*/: this.pc = (pc + 1 + b) & 0x3fff; this.cyc += 2; break;
      case 78/*RCALL*/: this.pushPc(pc + 1); this.pc = (pc + 1 + b) & 0x3fff; this.cyc += 3; break;
      case 80/*BRBS*/: if (d[SREG] & (1 << a)) { this.pc = (pc + 1 + b) & 0x3fff; this.cyc += 2; } else this.cyc++; break;
      case 81/*BRBC*/: if (!(d[SREG] & (1 << a))) { this.pc = (pc + 1 + b) & 0x3fff; this.cyc += 2; } else this.cyc++; break;
      case 69/*ADIW*/: x = d[a] | (d[a + 1] << 8); r = (x + b) & 0xffff; this.setw(a, r); this.fw(r, !(x & 0x8000) && r & 0x8000, !(r & 0x8000) && x & 0x8000); break;
      case 70/*SBIW*/: x = d[a] | (d[a + 1] << 8); r = (x - b) & 0xffff; this.setw(a, r); this.fw(r, x & 0x8000 && !(r & 0x8000), r & 0x8000 && !(x & 0x8000)); break;
      case 75/*IN*/: r = this.rd(b); d[a] = r; this.cyc++; break;
      case 76/*OUT*/: this.cyc++; if (b === SREG) { if (d[a] & 128 && !(d[b] & 128)) this.hold = true; d[b] = d[a]; } else this.wr(b, d[a]); break;
      case 73/*SBI*/: this.cyc += 2; x = 1 << b; this.wr(a, FLAG[a] ? x : (this.rh[a] ? this.rd(a) : d[a]) | x); break;
      case 71/*CBI*/: this.cyc += 2; x = 1 << b; if (!FLAG[a]) this.wr(a, d[a] & ~x); break;
      case 72/*SBIC*/: r = this.rd(a); this.cyc++; if (!(r & (1 << b))) this.skipNext(); break;
      case 74/*SBIS*/: r = this.rd(a); this.cyc++; if (r & (1 << b)) this.skipNext(); break;
      case 84/*SBRC*/: this.cyc++; if (!(d[a] & (1 << b))) this.skipNext(); break;
      case 85/*SBRS*/: this.cyc++; if (d[a] & (1 << b)) this.skipNext(); break;
      case 82/*BLD*/: x = 1 << b; d[a] = d[SREG] & 64 ? d[a] | x : d[a] & ~x; this.cyc++; break;
      case 83/*BST*/: d[SREG] = d[a] & (1 << b) ? d[SREG] | 64 : d[SREG] & ~64; this.cyc++; break;
      case 28/*LDS*/: this.cyc++; d[a] = this.rd(this.flash[pc + 1]); this.pc = pc + 2; this.cyc++; break;
      case 39/*STS*/: this.cyc += 2; this.pc = pc + 2; this.wrs(this.flash[pc + 1], d[a]); break;
      case 24/*LDDZ*/: this.ld(a, (d[30] | (d[31] << 8)) + b); break;
      case 25/*LDDY*/: this.ld(a, (d[28] | (d[29] << 8)) + b); break;
      case 35/*LDX*/: this.ld(a, d[26] | (d[27] << 8)); break;
      case 36/*LDXP*/: x = d[26] | (d[27] << 8); this.ld(a, x); this.setw(26, x + 1); break;
      case 33/*LDYP*/: x = d[28] | (d[29] << 8); this.ld(a, x); this.setw(28, x + 1); break;
      case 29/*LDZP*/: x = d[30] | (d[31] << 8); this.ld(a, x); this.setw(30, x + 1); break;
      case 37/*LDMX*/: x = ((d[26] | (d[27] << 8)) - 1) & 0xffff; this.setw(26, x); this.ld(a, x); break;
      case 34/*LDMY*/: x = ((d[28] | (d[29] << 8)) - 1) & 0xffff; this.setw(28, x); this.ld(a, x); break;
      case 30/*LDMZ*/: x = ((d[30] | (d[31] << 8)) - 1) & 0xffff; this.setw(30, x); this.ld(a, x); break;
      case 26/*STDZ*/: this.cyc += 2; this.wrs((d[30] | (d[31] << 8)) + b, d[a]); break;
      case 27/*STDY*/: this.cyc += 2; this.wrs((d[28] | (d[29] << 8)) + b, d[a]); break;
      case 44/*STX*/: this.cyc += 2; this.wrs(d[26] | (d[27] << 8), d[a]); break;
      case 45/*STXP*/: this.cyc += 2; x = d[26] | (d[27] << 8); y = d[a]; this.setw(26, x + 1); this.wrs(x, y); break;
      case 42/*STYP*/: this.cyc += 2; x = d[28] | (d[29] << 8); y = d[a]; this.setw(28, x + 1); this.wrs(x, y); break;
      case 40/*STZP*/: this.cyc += 2; x = d[30] | (d[31] << 8); y = d[a]; this.setw(30, x + 1); this.wrs(x, y); break;
      case 46/*STMX*/: this.cyc += 2; x = ((d[26] | (d[27] << 8)) - 1) & 0xffff; y = d[a]; this.setw(26, x); this.wrs(x, y); break;
      case 43/*STMY*/: this.cyc += 2; x = ((d[28] | (d[29] << 8)) - 1) & 0xffff; y = d[a]; this.setw(28, x); this.wrs(x, y); break;
      case 41/*STMZ*/: this.cyc += 2; x = ((d[30] | (d[31] << 8)) - 1) & 0xffff; y = d[a]; this.setw(30, x); this.wrs(x, y); break;
      case 47/*PUSH*/: this.cyc += 2; s = this.sp(); this.wr(s, d[a]); this.setSp(s - 1); if (s < 0x101) this.warn('stk', 'Stack tràn xuống dưới SRAM (SP < 0x0100). Kiểm tra PUSH/POP có cân nhau không.'); break;
      case 38/*POP*/: this.cyc += 2; s = this.sp() + 1; this.setSp(s); if (s > 0x8ff) this.warn('stku', 'POP khi stack rỗng: SP vượt RAMEND.'); d[a] = s < 0x900 ? this.rd(s) : 0; break;
      case 63/*SPM*/: this.cyc += 4; this.spm(pc); break;
      default: this.cyc++; if (this.flash[pc] === 0xffff) this.warn('empty', `PC chạy vào vùng flash trống (0x${pc.toString(16)}). Chương trình thiếu vòng lặp cuối (RJMP) hoặc chưa nạp code.`); else this.warn('ill', `Mã lệnh không hợp lệ 0x${this.flash[pc].toString(16)} tại 0x${pc.toString(16)}.`);
    }
  }
  wrs(a, v) { if (a === SREG) { if (v & 128 && !(this.data[a] & 128)) this.hold = true; this.data[a] = v; } else this.wr(a & 0xffff, v); }
  pm(a) { const m = this.data[0x57]; if (m & 0x61) { if ((m & 0x21) === 0x21 && this.cyc - this.spmT <= 8) return [0x1e, 0x9d, 0x95, 0xff, 0x11][a & 7] ?? 0xff; if (m & 0x40 && (a >> 1) < 0x3800) return 0xff; } const w = this.flash[(a >> 1) & 0x3fff]; return a & 1 ? w >> 8 : w & 255; }
  setw(r, v) { this.data[r] = v & 255; this.data[r + 1] = (v >> 8) & 255; }
  ld(a, x) { this.cyc++; this.data[a] = this.rd(x & 0xffff); this.cyc++; }
  mul(r, f) { r &= 0xffff; let s = this.data[SREG] & 0xfc; if (r & 0x8000) s |= 1; if (f) r = (r << 1) & 0xffff; if (!r) s |= 2; this.setw(0, r); this.data[SREG] = s; this.cyc += 2; }
  sub(x, y, c, keepZ) {
    const r = (x - y - c) & 255, d = this.data, o = d[SREG]; let s = o & 0xc0;
    if (r === 0) s |= keepZ ? o & 2 : 2; const k = (~x & y) | (y & r) | (r & ~x); if (k & 128) s |= 1; if (k & 8) s |= 32;
    if (r & 128) s |= 4; if (((x & ~y & ~r) | (~x & y & r)) & 128) s |= 8; if (((s >> 2) ^ (s >> 3)) & 1) s |= 16; d[SREG] = s; return r;
  }
  flagsAdd(x, y, s, r) { const d = this.data, k = (x & y) | (x & ~s) | (y & ~s); let f = d[SREG] & 0xc0; if (r > 255) f |= 1; if (!s) f |= 2; if (s & 128) f |= 4; if (k & 8) f |= 32; if ((x ^ s) & (y ^ s) & 128) f |= 8; if (((f >> 2) ^ (f >> 3)) & 1) f |= 16; d[SREG] = f; }
  logic(r) { const d = this.data; let s = d[SREG] & 0xe1; if (!r) s |= 2; if (r & 128) s |= 0x14; d[SREG] = s; }
  nzv(r, v) { const d = this.data; let s = d[SREG] & 0xe1; if (!r) s |= 2; if (r & 128) s |= 4; if (v) s |= 8; if (((s >> 2) ^ (s >> 3)) & 1) s |= 16; d[SREG] = s; }
  shr(r, c) { const d = this.data; let s = d[SREG] & 0xe0; if (c) s |= 1; if (!r) s |= 2; if (r & 128) s |= 4; if (((s >> 2) ^ s) & 1) s |= 8; if (((s >> 2) ^ (s >> 3)) & 1) s |= 16; d[SREG] = s; this.cyc++; }
  fw(r, v, c) { const d = this.data; let s = d[SREG] & 0xe0; if (c) s |= 1; if (!r) s |= 2; if (r & 0x8000) s |= 4; if (v) s |= 8; if (((s >> 2) ^ (s >> 3)) & 1) s |= 16; d[SREG] = s; this.cyc += 2; }
}
const FLAG = new Uint8Array(256); for (const a of [0x20, 0x23, 0x26, 0x29, 0x35, 0x36, 0x37, 0x3b, 0x3c]) FLAG[a] = 1;
root.AVR = AVR; root.AVROP = O; root.avrDecode = decode;
if (typeof module !== 'undefined') module.exports = { AVR, O, decode };
})(typeof window !== 'undefined' ? window : globalThis);
