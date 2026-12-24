/* Thẻ SD, cảm ứng XPT2046 và các module ngoài cắm vào cổng mở rộng J21/J23. */
(function (root) {
'use strict';
/* ---- Thẻ SDHC 32 MB, giao tiếp SPI, định dạng sẵn FAT16 có một file ---- */
class SdCard {
  constructor(k, SpiDev) { const S = this; S.k = k; S.sec = new Map(); S.in = true; S.format(); S.reset(); S.dev = new SpiDev(k, 'SD_CS', 'SD_CLK', 'SD_DI', 'SD_DO', { start() { S.c = []; }, byte: b => S.byte(b) }); }
  reset() { this.c = []; this.o = []; this.idle = true; this.seen = false; this.try = 0; this.wr = null; this.multi = -1; this.app = false; }
  get(n) { return this.sec.get(n) || new Uint8Array(512); }
  format() { // FAT16: boot 0, FAT 1..16, thư mục gốc 17..48, dữ liệu từ 49
    this.sec.clear(); const b = new Uint8Array(512), w = (a, v) => { b[a] = v & 255; b[a + 1] = v >> 8; }, s = (d, a, t) => { for (let i = 0; i < t.length; i++) d[a + i] = t.charCodeAt(i); };
    b.set([0xeb, 0x3c, 0x90]); s(b, 3, 'MSDOS5.0'); w(11, 512); b[13] = 16; w(14, 1); b[16] = 1; w(17, 512); w(19, 65535); b[21] = 0xf8; w(22, 16); w(24, 63); w(26, 255); b[36] = 0x80; b[38] = 0x29; b.set([0x24, 0x32, 0x20, 0x26], 39); s(b, 43, 'KIT VXL    '); s(b, 54, 'FAT16   '); b[510] = 0x55; b[511] = 0xaa; this.sec.set(0, b);
    const f = new Uint8Array(512); f.set([0xf8, 0xff, 0xff, 0xff, 0xff, 0xff]); this.sec.set(1, f); const t = 'Xin chao tu the SD!\r\nATmega324P doc duoc file nay.\r\n', r = new Uint8Array(512); s(r, 0, 'KIT VXL    '); r[11] = 8; s(r, 32, 'HELLO   TXT'); r[43] = 0x20; r[58] = 2; r[60] = t.length; this.sec.set(17, r); const d = new Uint8Array(512); s(d, 0, t); this.sec.set(49, d);
  }
  data(n) { const c = this.get(n); return [0xff, 0xff, 0xfe, ...c, 0x12, 0x34]; }
  byte(b) {
    if (!this.in || !this.k.power) return 0xff; const o = this.o;
    if (this.wr) { const w = this.wr; if (!w.on) { if (b === (w.m ? 0xfc : 0xfe)) w.on = true; else if (w.m && b === 0xfd) { this.wr = null; o.push(0xff, 0, 0, 0xff); } } else { w.d.push(b); if (w.d.length === 514) { this.sec.set(w.a, Uint8Array.from(w.d.slice(0, 512))); o.push(0xe5); for (let i = 0; i < 40; i++) o.push(0); o.push(0xff); if (w.m) { w.a++; w.d = []; w.on = false; } else this.wr = null; } } return o.length ? o.shift() : 0xff; }
    if (this.c.length || (b & 0xc0) === 0x40) { this.c.push(b); if (this.c.length === 6) { const c = this.c; this.c = []; o.length = 0; this.cmd(c[0] & 63, ((c[1] << 24) | (c[2] << 16) | (c[3] << 8) | c[4]) >>> 0, c[5]); } }
    if (!o.length && this.multi >= 0) o.push(...this.data(this.multi++)); return o.length ? o.shift() : 0xff;
  }
  cmd(n, a, crc) {
    const o = this.o, r = this.idle ? 1 : 0, app = this.app; this.app = false; o.push(0xff);
    if (n === 0) { this.reset(); if (crc !== 0x95) this.k.warn('sdcrc', 'Thẻ SD: CMD0 phải có CRC = 0x95, thẻ thật sẽ không trả lời nếu sai.'); else this.o.push(0xff, 1); return; }
    if (n === 8) { this.seen = true; o.push(r, 0, 0, (a >> 8) & 15, a & 255); return; } if (n === 55) { this.app = true; o.push(r); return; } if (n === 41 && app) { if (++this.try > 2) this.idle = false; o.push(this.idle ? 1 : 0); return; } if (n === 58) { o.push(r, this.idle ? 0 : 0xc0, 0xff, 0x80, 0); return; }
    if (n === 12) { this.multi = -1; o.length = 0; o.push(0xff, 0xff, 0, 0, 0xff); return; } if (n === 59 || n === 16) { o.push(r); return; } if (n === 13) { o.push(r, 0); return; }
    if (this.idle) { this.k.warn('sdidle', `Thẻ SD: CMD${n} được gửi khi thẻ chưa khởi động xong. Lặp CMD55 + ACMD41 (0x40000000) tới khi trả về 0x00.`); o.push(5); return; }
    if ([17, 18, 24, 25].includes(n) && a >= 65536) { o.push(0x40); return; } if (n === 17) { o.push(0, ...this.data(a)); return; } if (n === 18) { o.push(0); this.multi = a; return; } if (n === 24 || n === 25) { o.push(0); this.wr = { a, d: [], on: false, m: n === 25 }; return; }
    if (n === 9 || n === 10) { o.push(0, 0xff, 0xfe, ...(n === 9 ? [0x40, 0x0e, 0, 0x32, 0x5b, 0x59, 0, 0, 0, 0x3f, 0x7f, 0x80, 0x0a, 0x40, 0, 1] : [3, 0x53, 0x44, 0x4b, 0x49, 0x54, 0x56, 0x58, 0x10, 1, 2, 3, 4, 1, 0xac, 1]), 0, 0); return; } o.push(r | 4);
  }
}
/* ---- Cảm ứng XPT2046, chung SPI với TFT ---- */
class Touch { constructor(k, SpiDev) { const T = this; T.p = null; T.k = k; T.dev = new SpiDev(k, 'T_CS', 'T_CLK', 'T_MOSI', 'T_MISO', { start() { T.n = 0; }, byte(b) { if (b & 0x80) { const c = (b >> 4) & 7, p = k.jmp.J68 ? T.p : null, r = () => Math.random() * 6 - 3; const v = c === 5 ? (p ? 200 + p[0] / 239 * 3700 + r() : 0) : c === 1 ? (p ? 200 + p[1] / 319 * 3700 + r() : 4095) : c === 3 ? (p ? 900 : 0) : c === 4 ? (p ? 1800 : 4095) : 0, q = Math.round(v) & 4095; T.v = b & 8 ? q >> 4 << 4 : q; return (T.v >> 5) & 127; } const o = (T.v << 3) & 255; T.v = 0; return o; } }); }
  set(p) { this.p = p; this.k.drv('T_IRQ', p && this.k.jmp.J68 ? 0 : 3); } }

/* ---- Module ngoài ---- */
class Servo { constructor(k) { const S = this; S.w = 0; S.a = 90; S.tg = 90; S.last = -1e12; k.sink('X1', (l, t) => { if (l) S.t0 = t; else if (S.t0) { S.w = (t - S.t0) / k.cpu.hz * 1e6; if (S.w > 380 && S.w < 2700) { S.tg = Math.max(0, Math.min(180, (S.w - 500) / 2000 * 180)); S.last = t; } } }); }
  tick(dt, t, hz) { if (t - this.last > hz * 0.1) return; const m = dt * 500; this.a += Math.max(-m, Math.min(m, this.tg - this.a)); } }
class Sonar { constructor(k) { const S = this; S.cm = 25; k.drv('X3', 0); k.sink('X2', (l, t) => { if (l) S.t0 = t; else if (S.t0 !== undefined && !S.busy) { const us = k.cpu.hz / 1e6; if (t - S.t0 < 9.5 * us) { k.warn('trig', 'HC-SR04: xung TRIG phải dài ít nhất 10 µs.'); return; } S.busy = true; k.cpu.at(t + 450 * us, u => { k.drv('X3', 1); k.cpu.at(u + (S.cm > 400 ? 38000 : S.cm * 58) * us, () => { k.drv('X3', 0); S.busy = false; }); }); } }); } }
class Dht { constructor(k) { const D = this; D.rh = 60; D.l = 1; D.my = false; k.drv('X5', 3); k.sink('X5', (l, t) => { if (l === D.l) return; D.l = l; if (D.my || D.tx) return; const us = k.cpu.hz / 1e6; if (!l) { D.t0 = t; return; } if (t - D.t0 < 17000 * us) return;
    const T = Math.max(0, Math.round(k.env.temp)), b = [Math.round(D.rh), 0, T, 0]; b.push(b.reduce((x, y) => x + y) & 255); const q = [[1, 30], [0, 80], [1, 80]]; for (const v of b) for (let i = 7; i >= 0; i--) q.push([0, 50], [1, (v >> i) & 1 ? 70 : 26]); q.push([0, 50], [1, 1]); D.tx = true; const go = u => { const s = q.shift(); if (!s) { D.tx = false; return; } k.drv('X5', s[0] ? 3 : 0); k.cpu.at(u + s[1] * us, go); }; go(t); }); } }
class Stepper { constructor(k) { const S = this; S.pos = 0; S.in = 0; S.ph = 0; S.t = 0; const PH = { 1: 0, 3: 1, 2: 2, 6: 3, 4: 4, 12: 5, 8: 6, 9: 7 }; [20, 19, 18, 17].forEach((n, i) => k.sink('X' + n, (l, t) => { S.in = (S.in & ~(1 << i)) | (l << i); const p = PH[S.in]; if (p === undefined || !k.power) return; const d = ((p - S.ph + 12) & 7) - 4; if (!d) return; if (t - S.t < 0.00055 * k.cpu.hz) { k.warn('step', 'Động cơ bước: đổi pha quá nhanh nên bị mất bước. 28BYJ-48 cần ít nhất khoảng 1 ms mỗi nửa bước.'); S.t = t; return; } S.t = t; if (Math.abs(d) < 3) S.pos += d; S.ph = p; })); } get deg() { return S2(this.pos); } }
const S2 = p => p * 360 / 4096;
class Mods { constructor(k) { this.k = k; this.servo = new Servo(k); this.sonar = new Sonar(k); this.dht = new Dht(k); this.step = new Stepper(k); this.relay = 0; this.clicks = 0; k.sink('X4', l => { const v = l && k.power ? 1 : 0; if (v !== this.relay) this.clicks++; this.relay = v; }); }
  tick(dt, t) { this.servo.tick(dt, t, this.k.cpu.hz); } reset() { this.sonar.busy = false; this.sonar.t0 = undefined; this.dht.tx = false; this.k.drv('X3', 0); this.k.drv('X5', 3); } }
const api = { SdCard, Touch, Mods }; root.MODS = api; if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
