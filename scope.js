/* Máy hiện sóng số 2 kênh, bố cục theo loại dùng trong phòng thí nghiệm. */
(function (root) {
'use strict';
const TB = [50e-9, 100e-9, 250e-9, 500e-9, 1e-6, 2.5e-6, 5e-6, 10e-6, 25e-6, 50e-6, 100e-6, 250e-6, 500e-6, 1e-3, 2.5e-3, 5e-3, 10e-3, 25e-3, 50e-3, 0.1, 0.25, 0.5, 1], VD = [0.1, 0.2, 0.5, 1, 2, 5, 10], NB = 1 << 17, M = NB - 1;
const si = (v, u, d = 3) => { if (!isFinite(v)) return '---'; const a = Math.abs(v); const [k, p] = a >= 1e6 ? [1e6, 'M'] : a >= 1e3 ? [1e3, 'k'] : a >= 1 || a === 0 ? [1, ''] : a >= 1e-3 ? [1e-3, 'm'] : a >= 1e-6 ? [1e-6, 'µ'] : [1e-9, 'n']; const x = v / k; return (Math.abs(x) >= 100 ? x.toFixed(Math.max(0, d - 2)) : Math.abs(x) >= 10 ? x.toFixed(d - 1) : x.toFixed(d)).replace('.', ',') + ' ' + p + u; };
class Scope {
  constructor(cv, kit) { this.cv = cv; this.g = cv.getContext('2d'); this.k = kit; this.def(); this.froz = null; this.hold = null; this.meas = {}; }
  def() { this.run = true; this.ch = [{ on: true, v: 4, pos: 0 }, { on: false, v: 4, pos: -3 }]; this.tb = 11; this.h = 0; this.trig = { src: 0, lvl: 2.5, slope: 1, mode: 'auto' }; this.single = false; this.cur = false; this.cx = [0.3, 0.7]; this.last = null; this.state = 'Auto'; }
  hz() { return this.k.cpu.hz; }
  src(i) { return this.froz ? this.froz[i] : this.k.pr[i ? 'ch2' : 'ch1']; }
  stop() { if (this.froz) return; this.froz = ['ch1', 'ch2'].map(n => { const p = this.k.pr[n]; return { T: p.T.slice(), V: p.V.slice(), n: p.n, v: p.v, pin: p.pin }; }); this.fnow = this.k.cpu.cyc; }
  go(on) { this.run = on; if (on) { this.froz = null; this.last = null; } else this.stop(); }
  // chỉ số của cạnh cuối cùng có thời điểm <= t
  find(p, t) { let lo = Math.max(0, p.n - NB), hi = p.n; while (lo < hi) { const m = (lo + hi) >> 1; if (p.T[m & M] <= t) lo = m + 1; else hi = m; } return lo - 1; }
  trigger(now, W) {
    const p = this.src(this.trig.src), L = this.trig.lvl, up = this.trig.slope, tail = W * (0.5 - this.h / 10); let i = this.find(p, now - tail); const lo = Math.max(1, p.n - NB + 1); let c = 0;
    for (; i >= lo && c < 60000; i--, c++) { const a = p.V[(i - 1) & M], b = p.V[i & M]; if (a !== a || b !== b) continue; if (up ? a < L && b >= L : a > L && b <= L) return p.T[i & M]; } return null;
  }
  render() {
    const { cv, g } = this, W = cv.width, H = cv.height, now = this.froz ? this.fnow : this.k.cpu.cyc, win = TB[this.tb] * 10 * this.hz(), pw = this.k.power || true; const roll = TB[this.tb] >= 0.1 && this.trig.mode === 'auto'; let t0 = null; const lead = win * (0.5 + this.h / 10);
    if (this.froz && this.last !== null) t0 = this.last - lead;
    else { const tr = roll ? null : this.trigger(now, win); if (tr !== null && (this.trig.mode !== 'auto' || now - tr < Math.max(2 * win, 0.15 * this.hz()))) { this.last = tr; t0 = tr - lead; this.state = 'Trig’d'; if (this.single && now - tr >= win * 0.5) { this.single = false; this.go(false); this.state = 'Stop'; this.onStop && this.onStop(); } } else if (this.trig.mode === 'auto') { this.last = null; t0 = now - win; this.state = roll ? 'Roll' : 'Auto'; } else { this.state = 'Ready'; if (this.last !== null) t0 = this.last - lead; } }
    if (!this.run) this.state = 'Stop';
    const L = 0, Tt = 22, B = 40, w = W, h = H - Tt - B, dx = w / 10, dy = h / 8; g.fillStyle = '#05070a'; g.fillRect(0, 0, W, H); g.strokeStyle = '#2c343c'; g.lineWidth = 1; g.beginPath(); for (let i = 0; i <= 10; i++) { g.moveTo(Math.round(L + i * dx) + .5, Tt); g.lineTo(Math.round(L + i * dx) + .5, Tt + h); } for (let i = 0; i <= 8; i++) { g.moveTo(L, Math.round(Tt + i * dy) + .5); g.lineTo(L + w, Math.round(Tt + i * dy) + .5); } g.stroke();
    g.strokeStyle = '#6b7683'; g.beginPath(); for (let i = 0; i <= 50; i++) { const x = L + i * dx / 5; g.moveTo(x, Tt + h / 2 - 3); g.lineTo(x, Tt + h / 2 + 3); } for (let i = 0; i <= 40; i++) { const y = Tt + i * dy / 5; g.moveTo(w / 2 - 3, y); g.lineTo(w / 2 + 3, y); } g.stroke();
    const cols = ['#ffe11a', '#35c3ff']; this.meas = {}; g.save(); g.beginPath(); g.rect(L, Tt, w, h); g.clip();
    if (t0 !== null) for (let c = 1; c >= 0; c--) if (this.ch[c].on) this.trace(c, t0, win, L, Tt, w, h, dy, cols[c], now);
    g.restore();
    const f = Math.round(12 * (W / 620) * 10) / 10 > 15 ? 15 : Math.max(11, 12 * W / 620); g.font = `600 ${f}px "Be Vietnam Pro",sans-serif`; g.textBaseline = 'middle';
    // mốc 0V, mức trigger
    for (let c = 0; c < 2; c++) if (this.ch[c].on) { const y = Tt + h / 2 - this.ch[c].pos * dy; g.fillStyle = cols[c]; g.beginPath(); g.moveTo(0, y - 6); g.lineTo(9, y); g.lineTo(0, y + 6); g.fill(); g.fillStyle = '#05070a'; g.font = `700 8px sans-serif`; g.fillText(c + 1, 1, y + .5); }
    g.font = `600 ${f}px "Be Vietnam Pro",sans-serif`; const ts = this.ch[this.trig.src], ty = Tt + h / 2 - ts.pos * dy - this.trig.lvl / VD[ts.v] * dy; g.fillStyle = cols[this.trig.src]; g.beginPath(); g.moveTo(w, ty - 6); g.lineTo(w - 10, ty); g.lineTo(w, ty + 6); g.fill(); const tx = w * (0.5 + this.h / 10); g.fillStyle = '#ff9d1a'; g.beginPath(); g.moveTo(tx - 6, Tt); g.lineTo(tx + 6, Tt); g.lineTo(tx, Tt + 9); g.fill();
    g.textAlign = 'left'; g.fillStyle = this.state === 'Stop' ? '#ff5a4a' : '#4ade80'; g.fillText('● ' + this.state, 6, 11); g.fillStyle = '#9aa7b5'; g.textAlign = 'right'; g.fillText(`Trễ ${si(-this.h * TB[this.tb], 's', 2)}`, w - 6, 11);
    // chân màn hình
    const y1 = H - B + 11, y2 = H - 9; g.textAlign = 'left'; if (this.ch[0].on) { g.fillStyle = cols[0]; g.fillText(`CH1 ${si(VD[this.ch[0].v], 'V', 2)}`, 6, y1); } if (this.ch[1].on) { g.fillStyle = cols[1]; g.fillText(`CH2 ${si(VD[this.ch[1].v], 'V', 2)}`, w * 0.23, y1); } g.fillStyle = '#e7edf3'; g.fillText(`M ${si(TB[this.tb], 's', 2)}`, w * 0.46, y1); g.fillStyle = cols[this.trig.src]; g.textAlign = 'right'; g.fillText(`CH${this.trig.src + 1} ${this.trig.slope ? '↑' : '↓'} ${si(this.trig.lvl, 'V', 2)}`, w - 6, y1);
    const m = this.measure(this.trig.src); this.meas = m; g.fillStyle = '#e7edf3'; g.fillText(m.f ? si(m.f, 'Hz', 5) : '< 1 Hz', w - 6, y2); g.textAlign = 'left';
    if (this.cur && t0 !== null) { g.strokeStyle = '#fff'; g.setLineDash([5, 4]); g.lineWidth = 1; this.cx.forEach(x => { g.beginPath(); g.moveTo(x * w, Tt); g.lineTo(x * w, Tt + h); g.stroke(); }); g.setLineDash([]); const d = Math.abs(this.cx[1] - this.cx[0]) * TB[this.tb] * 10; g.fillStyle = '#fff'; g.fillText(`Δt ${si(d, 's')}   1/Δt ${si(1 / d, 'Hz')}`, 6, y2); } void pw;
  }
  trace(c, t0, win, L, Tt, w, h, dy, col, now) {
    const { g } = this, p = this.src(c), ch = this.ch[c], vy = v => Tt + h / 2 - ch.pos * dy - v / VD[ch.v] * dy, hz = this.hz(), X = t => L + (t - t0) / win * w; let i = this.find(p, t0); let v = i >= 0 && i >= p.n - NB ? p.V[i & M] : NaN; const j1 = this.find(p, t0 + win), cnt = j1 - i, xe = Math.min(L + w, X(now)); g.strokeStyle = col; g.lineWidth = 1.8; g.lineJoin = 'round'; const nz = () => (Math.random() - .5) * 1.1;
    const hum = t => 0.35 * Math.sin(2 * Math.PI * 50 * t / hz + c) + 0.12 * Math.sin(2 * Math.PI * 150 * t / hz) + 0.1; g.beginPath();
    const px = win / hz / w; if (px < 2.5e-9 && cnt < 200) { // thấy được sườn xung: thời gian lên ~7 ns, có dao động nhỏ
      let k = i, lt = -1e9, a = v, b = v; for (let x = 0; x <= w; x += 1) { const t = t0 + x / w * win; while (k < j1 && p.T[(k + 1) & M] <= t) { k++; a = b; b = p.V[k & M]; lt = p.T[k & M]; } const s = (t - lt) / hz * 1e9; const y = b !== b ? hum(t) : a !== a ? b : b + (a - b) * Math.exp(-s / 3.2) + (b - a) * 0.09 * Math.exp(-s / 28) * Math.sin(s / 6.5) * (s > 6 ? 1 : 0); if (X(t) > xe) break; x ? g.lineTo(x, vy(y) + nz() * .5) : g.moveTo(x, vy(y)); } g.stroke(); return; }
    if (cnt > 2500) { const lo = new Float32Array(w | 0).fill(1e9), hi = new Float32Array(w | 0).fill(-1e9); for (let k = Math.max(i, p.n - NB, 0); k <= j1; k++) { const x = Math.max(0, Math.min((w | 0) - 1, X(p.T[k & M]) | 0)), q = p.V[k & M]; if (q < lo[x]) lo[x] = q; if (q > hi[x]) hi[x] = q; if (k > 0) { const z = p.V[(k - 1) & M]; if (z < lo[x]) lo[x] = z; if (z > hi[x]) hi[x] = z; } } g.globalAlpha = .75; for (let x = 0; x < lo.length; x++) if (hi[x] > -1e8) { g.moveTo(x + .5, vy(lo[x]) + 1); g.lineTo(x + .5, vy(hi[x]) - 1); } g.stroke(); g.globalAlpha = 1; return; }
    let x = L, first = true; const seg = (xa, xb, v) => { if (v !== v) { for (let q = xa; q <= xb; q += 2) { const y = vy(hum(t0 + (q - L) / w * win)); first ? g.moveTo(q, y) : g.lineTo(q, y); first = false; } return; } const y = vy(v); first ? g.moveTo(xa, y) : g.lineTo(xa, y); first = false; if (xb - xa > 6) { for (let q = xa + 3; q < xb; q += 4) g.lineTo(q, y + nz()); } g.lineTo(xb, y); };
    for (let k = i + 1; k <= j1; k++) { const nx = X(p.T[k & M]); seg(x, nx, v); v = p.V[k & M]; x = nx; } if (xe > x) seg(x, xe, v); g.stroke();
  }
  measure(c) { // từ các cạnh gần nhất
    const p = this.src(c), hz = this.hz(), now = this.froz ? this.fnow : this.k.cpu.cyc, o = { v: p.v }; const lim = now - Math.max(TB[this.tb] * 10, 0.2) * hz * 2, up = [], dn = []; let mx = -9, mn = 9, k = p.n - 1; const lo = Math.max(0, p.n - NB + 1);
    if (p.v === p.v) { mx = mn = p.v; } for (let n = 0; k >= lo + 1 && n < 4000; k--, n++) { const t = p.T[k & M], b = p.V[k & M], a = p.V[(k - 1) & M]; if (t < lim && up.length > 1) break; if (now - t > 2.5 * hz) break; if (b === b) { mx = Math.max(mx, b); mn = Math.min(mn, b); } if (a === a) { mx = Math.max(mx, a); mn = Math.min(mn, a); } if (a < 2.5 && b >= 2.5) up.push(t); else if (a >= 2.5 && b < 2.5) dn.push(t); }
    if (mx >= mn) { o.max = mx; o.min = mn; o.pp = mx - mn; } if (up.length > 1) { o.T = (up[0] - up[up.length - 1]) / (up.length - 1) / hz; o.f = 1 / o.T; const u = up[1], d = dn.find(q => q < up[0] && q > u) ?? dn.filter(q => q > u).pop(); if (d) { o.hi = (d - u) / hz; o.lo = (up[0] - d) / hz; o.duty = o.hi / (up[0] - u) * hz * 100; } } return o;
  }
  autoset() { this.def(); this.ch[0].on = !!this.k.pr.ch1.pin; this.ch[1].on = this.k.pr.ch2.pin && this.k.pr.ch2.n > 3 && this.k.pr.ch2.v === this.k.pr.ch2.v; this.froz = null; let s = 0, m = this.measure(0); if (!m.f && this.ch[1].on) { s = 1; m = this.measure(1); } this.trig.src = s; if (this.ch[1].on) { this.ch[0].pos = 1; this.ch[1].pos = -3; } else this.ch[0].pos = -1; if (m.f) { const w = 3 / m.f / 10; let i = TB.findIndex(t => t >= w); this.tb = i < 0 ? TB.length - 1 : i; } if (m.pp > 0.2) this.trig.lvl = Math.round((m.max + m.min) / 2 * 20) / 20; }
}
root.SCOPE = { Scope, TB, VD, si };
})(window);
