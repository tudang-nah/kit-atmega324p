/* Mạch của kit "Microcontroller Development Board 2.0.0": header, dây cắm, nút, LED, LCD, 74HC595, RTC...
   Mỗi cụm chân nối với nhau là một net. Net tính lại điện áp mỗi khi có chân đổi trạng thái. */
(function (root) {
'use strict';
const MODS = root.MODS || require('./mods.js');
const P8 = 11.6, seq = (n, f) => Array.from({ length: n }, (_, i) => f(i));
/* ---- Header: x,y là tâm chân số 1; dx,dy bước chân; node là tên tín hiệu ---- */
const HEADERS = [
  { id: 'J5', t: 'PORT A', x: 746, y: 277, dy: P8, nodes: seq(8, i => 'PA' + i), names: seq(8, i => 'PA' + i), alt: seq(8, i => 'ADC' + i) },
  { id: 'J7', t: 'PORT B', x: 445, y: 277, dy: P8, nodes: seq(8, i => 'PB' + i), names: seq(8, i => 'PB' + i), alt: ['XCK0/T0', 'CLKO/T1', 'INT2/AIN0', 'OC0A/AIN1', 'OC0B/SS', 'MOSI', 'MISO', 'SCK'] },
  { id: 'J6', t: 'PORT C', x: 746, y: 414, dy: P8, nodes: seq(8, i => 'PC' + i), names: seq(8, i => 'PC' + i), alt: ['SCL', 'SDA', 'TCK', 'TMS', 'TDO', 'TDI', 'TOSC1', 'TOSC2'] },
  { id: 'J8', t: 'PORT D', x: 445, y: 414, dy: P8, nodes: seq(8, i => 'PD' + i), names: seq(8, i => 'PD' + i), alt: ['RXD0', 'TXD0', 'RXD1/INT0', 'TXD1/INT1', 'XCK1/OC1B', 'OC1A', 'OC2B/ICP', 'OC2A'] },
  { id: 'J33', t: 'LCD', x: 866, y: 104, dy: P8, nodes: ['LCD_RS', 'LCD_RW', 'LCD_E', 'NC33', 'LCD_D4', 'LCD_D5', 'LCD_D6', 'LCD_D7'], names: ['LCD_RS', 'LCD_R/W', 'LCD_E', 'NC', 'LCD_DB4', 'LCD_DB5', 'LCD_DB6', 'LCD_DB7'] },
  { id: 'J24', t: 'TFT LCD', x: 866, y: 313, dy: P8, nodes: ['T_IRQ', 'T_CS', 'S_DC', 'S_RST', 'S_CS', 'T_MOSI', 'T_MISO', 'T_CLK'], names: ['T_IRQ', 'T_CS', 'S_D/C', 'S_RST', 'S_CS', 'MOSI', 'MISO', 'CLK'] },
  { id: 'J79', t: 'RTC', x: 866, y: 464, dy: 12, nodes: ['RTC_MFP', 'RTC_SCL', 'RTC_SDA', 'NC79'], names: ['MFP', 'SCL', 'SDA', 'NC'] },
  { id: 'J56', t: 'Test station', x: 1100, y: 459, dy: 12, nodes: ['TEST1', 'GND', 'TEST2', 'GND'], names: ['TEST1', 'GND', 'TEST2', 'GND'] },
  { id: 'J28', t: 'DC motor', x: 330, y: 247, dy: P8, nodes: ['M_ENA', 'M_CTR2', 'M_CTR1', 'M_CHB', 'M_CHA', 'NC28a', 'NC28b', 'NC28c'], names: ['ENA_A', 'CTR_2', 'CTR_1', 'CHB', 'CHA', 'NC', 'NC', 'NC'] },
  { id: 'J57', t: 'Nguồn', x: 340, y: 98, dy: 12, nodes: ['VCC', 'VREF', 'GND', 'GND'], names: ['5V', 'VREF', 'GND', 'GND'] },
  { id: 'J13', t: '74HC595 vào', x: 335, y: 407, dx: -12, nodes: ['SR_CLR', 'SR_CLK', 'SR_LAT', 'SR_DSI'], names: ['/CLR', 'CLK', 'LATCH', 'DSI'] },
  { id: 'J36', t: '74HC595 ra', x: 358, y: 487, dx: -P8, nodes: seq(8, i => 'SRQ' + i), names: seq(8, i => 'Q' + 'ABCDEFGH'[i]) },
  { id: 'J37', t: 'Bar LED', x: 308, y: 566, dx: -P8, nodes: seq(8, i => 'BL' + i), names: seq(8, i => 'LED ' + i) },
  { id: 'J41', t: 'DIP switch', x: 424, y: 566, dx: -P8, nodes: seq(8, i => 'DIP' + i), names: seq(8, i => 'DIP ' + i) },
  { id: 'J12', t: 'LED đơn', x: 308, y: 681, dx: -P8, nodes: seq(8, i => 'LD' + i), names: ['0R', '0G', '0B', '1R', '1G', '1B', 'LED0', 'LED1'] },
  { id: 'J16', t: 'Nút nhấn', x: 424, y: 681, dx: -P8, nodes: seq(8, i => 'SW' + i), names: seq(8, i => 'SW' + i) },
  { id: 'J55', t: 'AND vào', x: 548, y: 566, dx: -P8, nodes: seq(8, i => 'AND' + i), names: [...'ABCDEFGH'] },
  { id: 'J53', t: 'AND vào', x: 548, y: 601, dx: -P8, nodes: seq(8, i => 'AND' + i), names: [...'ABCDEFGH'] },
  { id: 'J83', t: 'AND ra', x: 467, y: 633, dx: 0, one: 1, nodes: ['AOUT0'], names: ['OUT_0'] },
  { id: 'J84', t: 'AND ra', x: 467, y: 677, dx: 0, one: 1, nodes: ['AOUT1'], names: ['OUT_1'] },
  { id: 'J17', t: 'Bàn phím 4x4', x: 701, y: 566, dx: -P8, nodes: ['KC0', 'KC1', 'KC2', 'KC3', 'KR0', 'KR1', 'KR2', 'KR3'], names: ['C0', 'C1', 'C2', 'C3', 'R0', 'R1', 'R2', 'R3'] },
  { id: 'J34', t: 'LED 7 đoạn', x: 409, y: 213, dx: P8, nodes: seq(8, i => 'SEG' + i), names: seq(8, i => 'D' + i) },
  { id: 'J82', t: 'Chốt LED 7 đoạn', x: 542, y: 213, dx: 12, nodes: ['LE0', 'LE1', 'NC82a', 'NC82b'], names: ['/LE0', '/LE1', 'NC', 'NC'] },
  { id: 'J81', t: 'SD card', x: 768, y: 119, dx: 12, nodes: ['SD_CS', 'SD_DI', 'SD_CLK', 'SD_DO'], names: ['/CS', 'DI', 'CLK', 'DO'] },
  { id: 'J80', t: 'EEPROM', x: 770, y: 215, dx: 12, nodes: ['EE_CS', 'EE_DI', 'EE_CLK', 'EE_DO'], names: ['/CS', 'DI', 'CLK', 'DO'] },
  { id: 'J15', t: 'LED ma trận, 595 hàng', x: 779, y: 609, dy: 12, nodes: ['MX_CLR', 'MX_CLK', 'MX_LAT', 'MX_DSI'], names: ['/CLR', 'CLK', 'LATCH', 'DSI'] },
  { id: 'J38', t: 'LED ma trận, cột', x: 779, y: 698, dy: P8, nodes: seq(8, i => 'COL' + i), names: seq(8, i => 'COL_' + i) },
  { id: 'J86', t: 'Cảm biến (J18)', x: 1052, y: 664, dy: 13, nodes: ['VR1', 'VR2', 'TEMP', 'PHOTO'], names: ['ADC_VR1', 'ADC_VR2', 'TEMP', 'PHOTO'] },
  { id: 'J85', t: 'UART RS232', x: 214, y: 476, dy: 12, nodes: ['U_RX', 'U_TX'], names: ['UART_RX', 'UART_TX'] },
  { id: 'J77', t: 'Buzzer', x: 157, y: 534, dx: 0, one: 1, nodes: ['BUZ'], names: ['BUZZER'] },
  { id: 'J74', t: 'DS18B20', x: 965, y: 768, dx: 0, one: 1, nodes: ['OW'], names: ['1-WIRE'] },
  { id: 'J75', t: 'Dòng motor', x: 330, y: 350, dx: 0, one: 1, nodes: ['ISEN'], names: ['ISEN_A'] },
  { id: 'G1', t: 'GND', x: 622, y: 212, dx: 0, one: 1, nodes: ['GND'], names: ['GND'] },
  { id: 'G2', t: 'GND', x: 538, y: 724, dx: 0, one: 1, nodes: ['GND'], names: ['GND'] },
  { id: 'J21', t: 'Mở rộng, module ngoài', x: 102.5, y: 763, dx: 10.6, nodes: seq(10, i => 'X' + (i + 1)), names: ['SERVO', 'TRIG', 'ECHO', 'RELAY', 'DHT11', 'X6', 'X7', 'X8', 'X9', 'X10'] },
  { id: 'J23', t: 'Mở rộng, động cơ bước', x: 102.5, y: 625, dx: 10.6, nodes: seq(10, i => 'X' + (20 - i)), names: ['IN1', 'IN2', 'IN3', 'IN4', 'X16', 'X15', 'X14', 'X13', 'X12', 'X11'] },
  { id: 'TR1', t: 'Test point', x: 1158, y: 442, dx: 0, one: 2, nodes: ['TEST1'], names: ['TR1 (TEST1)'] },
  { id: 'TR2', t: 'Test point', x: 1158, y: 469, dx: 0, one: 2, nodes: ['GND'], names: ['TR2 (GND)'] },
  { id: 'TR3', t: 'Test point', x: 1158, y: 495, dx: 0, one: 2, nodes: ['TEST2'], names: ['TR3 (TEST2)'] },
  { id: 'TR4', t: 'Test point', x: 1158, y: 521, dx: 0, one: 2, nodes: ['GND'], names: ['TR4 (GND)'] }
];
const PINS = new Map();
for (const h of HEADERS) h.nodes.forEach((node, i) => PINS.set(`${h.id}.${i}`, { id: `${h.id}.${i}`, h, i, node, x: h.x + (h.dx || 0) * i, y: h.y + (h.dy || 0) * i, name: h.names[i], alt: h.alt ? h.alt[i] : '' }));

class Lamp { constructor() { this.on = 0; this.t = 0; this.acc = 0; this.v = 0; } set(on, t) { if (on !== this.on) { if (this.on) this.acc += this.on * (t - this.t); this.t = t; this.on = on; } } take(t0, t) { let a = this.acc; if (this.on) { a += this.on * (t - Math.max(this.t, t0)); this.t = t; } this.acc = 0; return t > t0 ? Math.min(1, Math.max(0, a / (t - t0))) : this.on; } }
const NB = 1 << 17;
class Probe { constructor(id) { this.id = id; this.pin = null; this.T = new Float64Array(NB); this.V = new Float32Array(NB); this.n = 0; this.v = 0; this.sum = 0; this.st = 0; }
  push(t, v) { const i = this.n++ & (NB - 1); this.T[i] = t; this.V[i] = v; this.sum += (this.v !== this.v ? 0 : this.v) * (t - this.st); this.st = t; this.v = v; }
  avg(t0, t) { const s = this.sum + (this.v !== this.v ? 0 : this.v) * (t - this.st); this.sum = 0; this.st = t; return t > t0 ? s / (t - t0) : this.v; } }

/* ---- 74HC595 ---- */
class SR595 { constructor(k, pre, out) { this.sh = 0; this.q = 0; this.clr = 0; this.out = out; const s = this; k.sink(pre + '_CLR', l => { s.clr = l; if (!l) s.sh = 0; }); k.sink(pre + '_DSI', l => { s.d = l; }); k.sink(pre + '_CLK', l => { if (l) s.sh = s.clr ? ((s.sh << 1) | (s.d ? 1 : 0)) & 255 : 0; }); k.sink(pre + '_LAT', (l, t) => { if (l && s.q !== s.sh) { s.q = s.sh; s.out(s.q, t); } }); } }

/* ---- LCD HD44780, chế độ 4 bit như trên kit (DB0–DB3 bỏ trống) ---- */
class Lcd {
  constructor(k) { this.k = k; this.rs = this.rw = 1; this.e = 0; this.db = 15; this.on(-1e9); this.pw = false; const L = this;
    k.sink('LCD_RS', l => { L.rs = l; }); k.sink('LCD_RW', l => { L.rw = l; if (!l) L.rel(); }); k.sink('LCD_E', (l, t) => L.edge(l, t));
    for (let i = 0; i < 4; i++) k.sink('LCD_D' + (4 + i), l => { L.db = (L.db & ~(1 << i)) | (l << i); }); }
  on(t) { this.dd = new Uint8Array(128).fill(32); this.cg = new Uint8Array(64); this.ac = 0; this.cgm = false; this.inc = 1; this.s = 0; this.D = this.C = this.B = 0; this.shift = 0; this.N = 0; this.DL = 1; this.hi = -1; this.busy = t + 0.01 * this.k.cpu.hz; this.rdn = 0; this.ver = (this.ver || 0) + 1; }
  rel() { for (let i = 4; i < 8; i++) this.k.drv('LCD_D' + i, 3); }
  edge(l, t) {
    if (l === this.e) return; this.e = l; if (!this.pw) return; const us = this.k.cpu.hz / 1e6;
    if (l) { this.up = t; if (this.rw) { const b = this.rs ? this.get(this.ac) : (t < this.busy ? 128 : 0) | this.ac; const n = this.DL ? b >> 4 : this.rdn ? b & 15 : b >> 4; for (let i = 0; i < 4; i++) this.k.drv('LCD_D' + (4 + i), (n >> i) & 1); } return; }
    if (this.rw) { this.rel(); if (!this.DL) { this.rdn ^= 1; if (!this.rdn && this.rs) this.step(1); } return; }
    if (t - this.up < 0.2 * us) { this.k.warn('lcde', 'LCD: xung E ngắn hơn 230 ns, LCD thật có thể không nhận. Thêm NOP giữa SBI và CBI chân E.'); }
    if (t < this.busy) { this.k.warn('lcdbusy', 'LCD: gửi lệnh/dữ liệu khi LCD còn bận nên bị bỏ qua. Sau lệnh xóa (0x01) phải chờ ≥1,52 ms, lệnh khác ≥37 µs, sau khi cấp nguồn ≥15 ms.'); return; }
    let b; if (this.DL) b = (this.db << 4) | 15; else if (this.hi < 0) { this.hi = this.db; return; } else { b = (this.hi << 4) | this.db; this.hi = -1; }
    this.busy = t + (this.rs ? 41 : b < 4 && b ? 1520 : 37) * us; this.rs ? this.put(b) : this.cmd(b); this.ver++;
  }
  get(a) { return this.cgm ? this.cg[a & 63] : this.dd[a & 127]; }
  step(d) { if (this.cgm) { this.ac = (this.ac + d) & 63; return; } let a = this.ac + d; if (this.N) { if (a === 40) a = 64; else if (a === 104) a = 0; else if (a === -1) a = 103; else if (a === 63) a = 39; } else if (a > 79) a = 0; else if (a < 0) a = 79; this.ac = a & 127; }
  put(b) { if (this.cgm) this.cg[this.ac & 63] = b & 31; else this.dd[this.ac & 127] = b; this.step(this.inc ? 1 : -1); if (this.s && !this.cgm) this.shift += this.inc ? 1 : -1; }
  cmd(b) {
    if (b & 128) { this.ac = b & 127; this.cgm = false; } else if (b & 64) { this.ac = b & 63; this.cgm = true; }
    else if (b & 32) { this.DL = (b >> 4) & 1; this.N = (b >> 3) & 1; this.hi = -1; this.rdn = 0; } else if (b & 16) { const r = b & 4 ? 1 : -1; if (b & 8) this.shift -= r; else this.step(r); }
    else if (b & 8) { this.D = (b >> 2) & 1; this.C = (b >> 1) & 1; this.B = b & 1; } else if (b & 4) { this.inc = (b >> 1) & 1; this.s = b & 1; } else if (b & 2) { this.ac = 0; this.shift = 0; this.cgm = false; } else if (b & 1) { this.dd.fill(32); this.ac = 0; this.inc = 1; this.shift = 0; this.cgm = false; }
  }
  row(r) { const o = []; for (let c = 0; c < 16; c++) o.push(this.dd[(r ? 64 : 0) + (((c + this.shift) % 40) + 40) % 40]); return o; }
  text(r) { return this.D ? String.fromCharCode(...this.row(r)) : ''; }
}

/* ---- SPI slave chung (mode 0) ---- */
class SpiDev { constructor(k, cs, ck, di, dO, h) { const s = this; s.sel = false; s.n = 0; s.in = 0; s.o = 255; s.k = k; s.dO = dO; s.h = h;
    k.sink(cs, (l, t) => { if (!l && !s.sel) { s.sel = true; s.n = 0; s.o = 255; h.start && h.start(t); s.put(); } else if (l && s.sel) { s.sel = false; h.stop && h.stop(t); if (dO) k.drv(dO, 2); } });
    k.sink(di, l => { s.d = l; }); k.sink(ck, (l, t) => { if (!s.sel) return; if (l) { s.in = ((s.in << 1) | (s.d ? 1 : 0)) & 255; if (++s.n === 8) { s.n = 0; const r = h.byte(s.in, t); s.o = r === undefined ? 255 : r; } } else s.put(); }); }
  put() { if (this.dO) this.k.drv(this.dO, (this.o >> (7 - this.n)) & 1); } }

class Eeprom { constructor(k) { this.m = new Uint8Array(131072).fill(255); this.wel = 0; this.wip = 0; const E = this; this.dev = new SpiDev(k, 'EE_CS', 'EE_CLK', 'EE_DI', 'EE_DO', {
    start() { E.n = 0; E.w = []; }, byte(b, t) { const i = E.n++; if (!i) { E.op = b; if (t < E.wip && b !== 5) { E.op = -1; k.warn('eewip', '25AA1024: đang ghi (WIP=1), lệnh bị bỏ. Đọc thanh ghi trạng thái (0x05) chờ WIP=0.'); } if (E.op === 5) return (t < E.wip ? 1 : 0) | (E.wel << 1); return 255; }
      if (E.op === 5) return (t < E.wip ? 1 : 0) | (E.wel << 1); if (i < 4) { E.a = ((E.a << 8) | b) & 0x1ffff; if (i === 3 && E.op === 3) return E.m[E.a]; return 255; }
      if (E.op === 3) { E.a = (E.a + 1) & 0x1ffff; return E.m[E.a]; } if (E.op === 2) E.w.push(b); return 255; },
    stop(t) { if (E.op === 6 && E.n === 1) E.wel = 1; else if (E.op === 4) E.wel = 0; else if (E.op === 2 && E.w.length) { if (!E.wel) { k.warn('eewel', '25AA1024: ghi mà chưa gửi lệnh WREN (0x06) nên dữ liệu bị bỏ.'); return; } const pg = E.a & ~255; E.w.forEach((v, i) => { E.m[pg | ((E.a + i) & 255)] = v; }); E.wel = 0; E.wip = t + 0.005 * k.cpu.hz; } else if (E.op === 0xc7 && E.wel) { E.m.fill(255); E.wel = 0; E.wip = t + 0.01 * k.cpu.hz; } E.op = -1; } }); } }

/* ---- RTC MCP79401 trên bus I2C ---- */
class Rtc { constructor(k) { const R = this; R.k = k; R.r = new Uint8Array(0x60); R.r[3] = 1; R.r[4] = 1; R.r[5] = 1; R.r[6] = 0x26; R.sda = R.scl = 1; R.st = 0; R.sq = 0; R.next = 0;
    k.sink('RTC_SDA', l => { if (l === R.sda) return; R.sda = l; if (R.scl && !R.my) { if (!l) { R.st = 1; R.n = 0; R.b = 0; R.first = true; } else R.st = 0; } });
    k.sink('RTC_SCL', l => { if (l === R.scl) return; R.scl = l; l ? R.rise() : R.fall(); }); }
  dr(v) { this.my = !v; this.k.drv('RTC_SDA', v ? 3 : 0); }
  rise() { if (this.st === 1 || this.st === 2) { if (this.n < 8) this.b = ((this.b << 1) | this.sda) & 255; this.n++; } else if (this.st === 3) { if (this.n === 8) this.nak = this.sda; this.n++; } }
  fall() {
    if (this.st === 1 || this.st === 2) {
      if (this.n === 8) { let a = true; if (this.st === 1) { a = (this.b & 0xfe) === 0xde; if (!a) this.st = 0; else this.rw = this.b & 1; } else if (this.first) { this.p = this.b; this.first = false; } else this.wr(this.b); if (a) this.dr(0); }
      else if (this.n === 9) { this.dr(1); this.n = 0; this.b = 0; if (this.st === 1) { this.st = this.rw ? 3 : 2; if (this.rw) this.ld(); } }
    } else if (this.st === 3) { if (this.n < 8) this.dr((this.o >> (7 - this.n)) & 1); else if (this.n === 8) this.dr(1); else { this.n = 0; if (this.nak) this.st = 0; else this.ld(); } }
  }
  ld() { this.o = this.r[this.p]; this.p = (this.p + 1) % 0x60; this.n = 0; this.dr(this.o >> 7); }
  wr(b) { const p = this.p; this.r[p] = b; if (p === 0) { const run = b >> 7; if (run && !this.run) this.next = this.k.cpu.now() + this.k.cpu.hz; this.run = run; this.r[3] = (this.r[3] & ~32) | (run << 5); this.go(); } if (p === 7) this.go(); this.p = (p + 1) % 0x60; }
  go() { if (this.ev) this.k.cpu.cancel(this.ev); this.ev = null; const c = this.r[7], hz = this.k.cpu.hz; if (!(c & 64)) this.k.drv('RTC_MFP', c & 128 ? 3 : 0); if (!this.run) return;
    const f = c & 64 ? [1, 4096, 8192, 32768][c & 3] : 1; let h = 0; const N = f * 2; const tick = t => { h++; if (c & 64) this.k.drv('RTC_MFP', h & 1 ? 0 : 3); if (h % N === 0) this.sec(); this.ev = this.k.cpu.at(t + hz / N, tick); }; this.ev = this.k.cpu.at(this.k.cpu.now() + hz / N, tick); }
  sec() { const r = this.r, inc = (i, m, lim, lo) => { let v = (r[i] & 15) + ((r[i] & m) >> 4) * 10 + 1; const c = v >= lim; if (c) v = lo; r[i] = (r[i] & ~(m | 15)) | ((v / 10 | 0) << 4) | v % 10; return c; };
    if (!inc(0, 0x70, 60, 0) || !inc(1, 0x70, 60, 0) || !inc(2, 0x30, 24, 0)) return; r[3] = (r[3] & 0x38) | ((r[3] & 7) % 7 + 1); const bcd = (v, m) => (v & 15) + ((v & m) >> 4) * 10, mo = bcd(r[5], 0x10), y = bcd(r[6], 0xf0); if (inc(4, 0x30, [31, y % 4 ? 28 : 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][mo - 1] + 1, 1) && inc(5, 0x10, 13, 1)) inc(6, 0xf0, 100, 0); }
  str() { const h = v => (v & 0x7f).toString(16).padStart(2, '0'), r = this.r; return `${h(r[2] & 0x3f)}:${h(r[1])}:${h(r[0])}  ${h(r[4] & 0x3f)}/${h(r[5] & 0x1f)}/20${r[6].toString(16).padStart(2, '0')}`; } }

/* ---- DS18B20, bus 1-Wire ---- */
class OneWire { constructor(k) { const O = this; O.k = k; O.st = 'idle'; O.l = 1; O.tq = 85; O.rom = [0x28, 0x4b, 0x7a, 0x1c, 0x05, 0, 0]; O.rom.push(O.crc(O.rom)); O.sp = [0x50, 5, 0x4b, 0x46, 0x7f, 255, 12, 16];
    k.sink('OW', (l, t) => { if (l === O.l) return; O.l = l; l ? O.rise(t) : O.fall(t); }); }
  crc(a) { let c = 0; for (let b of a) for (let i = 0; i < 8; i++) { const m = (c ^ b) & 1; c >>= 1; if (m) c ^= 0x8c; b >>= 1; } return c; }
  pull(on) { this.my = on; this.k.drv('OW', on ? 0 : 3); }
  fall(t) { if (this.my) return; this.t0 = t; const us = this.k.cpu.hz / 1e6; if (this.st === 'tx') { const b = this.out.length ? this.out[0] : 1; if (this.out.length) this.out.shift(); if (!b) { this.pull(true); this.k.cpu.at(t + 32 * us, () => this.pull(false)); } } }
  rise(t) { const us = this.k.cpu.hz / 1e6, d = (t - this.t0) / us; if (this.st === 'pres') return; if (d > 400) { this.st = 'pres'; this.k.cpu.at(t + 28 * us, () => { this.pull(true); this.k.cpu.at(t + 140 * us, () => { this.pull(false); this.st = 'rx'; this.n = 0; this.b = 0; this.ph = 0; this.sk = 0; }); }); return; }
    if (this.st === 'rx') { this.b |= (d < 20 ? 1 : 0) << this.n; if (++this.n === 8) { const b = this.b; this.n = 0; this.b = 0; this.cmd(b, t); } } }
  bits(a) { this.out = []; a.forEach(b => { for (let i = 0; i < 8; i++) this.out.push((b >> i) & 1); }); this.st = 'tx'; }
  cmd(b, t) { if (this.sk) { this.sk--; if (!this.sk) this.ph = 1; return; } if (this.ph === 0) { if (b === 0xcc) this.ph = 1; else if (b === 0x33) this.bits(this.rom); else if (b === 0x55) this.sk = 8; return; }
    if (b === 0x44) { this.k.cpu.at(t + 0.75 * this.k.cpu.hz, () => { const v = Math.round(this.k.env.temp * 16) & 0xffff; this.sp[0] = v & 255; this.sp[1] = v >> 8; }); this.st = 'idle'; } else if (b === 0xbe) this.bits([...this.sp, this.crc(this.sp)]); } }

/* ---- TFT ILI9341 240x320 (chỉ phần hiển thị) ---- */
class Tft { constructor(k) { const T = this; T.px = new Uint16Array(240 * 320); T.dc = 1; T.on = 0; T.sl = 1; T.mad = 0; T.win = [0, 239, 0, 319]; T.x = T.y = 0; T.ver = 0; k.sink('S_DC', l => { T.dc = l; }); k.sink('S_RST', l => { if (!l) { T.on = 0; T.sl = 1; T.mad = 0; T.win = [0, 239, 0, 319]; } });
    T.dev = new SpiDev(k, 'S_CS', 'T_CLK', 'T_MOSI', null, { byte(b) { if (!k.jmp.J68) return; if (!T.dc) { T.c = b; T.n = 0; if (b === 0x2c) { T.x = T.win[0]; T.y = T.win[2]; } else if (b === 0x29) T.on = 1; else if (b === 0x28) T.on = 0; else if (b === 0x11) T.sl = 0; else if (b === 0x10) T.sl = 1; T.ver++; return; }
      const i = T.n++; if (T.c === 0x2a || T.c === 0x2b) { if (i < 4) { const o = (T.c === 0x2a ? 0 : 2) + (i >> 1); T.win[o] = i & 1 ? T.win[o] | b : b << 8; } } else if (T.c === 0x36) T.mad = b; else if (T.c === 0x2c || T.c === 0x3c) { if (!(i & 1)) { T.h = b; return; } let x = T.x, y = T.y; if (T.mad & 0x20) [x, y] = [y, x]; if (T.mad & 0x40) x = 239 - x; if (T.mad & 0x80) y = 319 - y; if (x >= 0 && x < 240 && y >= 0 && y < 320) T.px[y * 240 + x] = (T.h << 8) | b; T.ver++; if (++T.x > T.win[1]) { T.x = T.win[0]; if (++T.y > T.win[3]) T.y = T.win[2]; } } } }); } }

/* ---- Terminal phía máy tính, qua MAX232 + cáp USB-Serial ---- */
class Pc { constructor(k) { const P = this; P.k = k; P.baud = 9600; P.par = 0; P.plug = true; P.q = []; P.onByte = () => {}; P.l = 1; P.rs = null; k.sink('U_TX', (l, t) => { P.l = l; if (!l && !P.rs && P.plug && k.power) { P.rs = { i: -1, v: 0 }; k.cpu.at(t + P.bit() / 2, u => P.smp(u)); } }); }
  bit() { return this.k.cpu.hz / this.baud; }
  smp(t) { const r = this.rs; if (!r) return; if (r.i < 0) { if (this.l) { this.rs = null; return; } } else if (r.i < 8) r.v |= this.l << r.i; else if (this.par && r.i === 8) { /* bỏ qua bit parity */ } else { this.rs = null; this.onByte(r.v, !this.l); return; } r.i++; this.k.cpu.at(t + this.bit(), u => this.smp(u)); }
  send(b) { if (!this.plug) return; this.q.push(b); if (!this.tx) this.next(this.k.cpu.now()); }
  next(t) { if (!this.q.length) { this.tx = false; return; } this.tx = true; const b = this.q.shift(); let p = 0; const s = [0]; for (let i = 0; i < 8; i++) { s.push((b >> i) & 1); p ^= (b >> i) & 1; } if (this.par) s.push(this.par === 1 ? p ^ 1 : p); s.push(1); let i = 0; const f = u => { if (i < s.length) { this.k.drv('U_RX', s[i++]); this.k.cpu.at(u + this.bit(), f); } else this.next(u); }; f(t); }
  reset() { this.q = []; this.tx = false; this.rs = null; } }

class Motor { constructor(k) { const M = this; M.k = k; M.i = [0, 0, 0]; M.rpm = 0; M.ang = 0; M.ph = 0; M.f = new Lamp(); M.r = new Lamp(); M.br = new Lamp(); M.t = 0; M.I = 0; k.drvA('ISEN', () => M.I); ['M_ENA', 'M_CTR1', 'M_CTR2'].forEach((n, j) => k.sink(n, (l, t) => { M.i[j] = l; M.upd(t); })); }
  upd(t) { const [e, a, b] = this.i, on = this.k.power && this.k.jmp.J69 && e; this.f.set(on && a && !b ? 1 : 0, t); this.r.set(on && b && !a ? 1 : 0, t); this.br.set(on && a === b ? 1 : 0, t); }
  tick(t0, t) { const f = this.f.take(t0, t), r = this.r.take(t0, t), b = this.br.take(t0, t), dt = (t - t0) / this.k.cpu.hz, tgt = (f - r) * 200, tau = b > 0.5 ? 0.04 : f + r > 0.02 ? 0.15 : 0.5; this.rpm += (tgt - this.rpm) * (1 - Math.exp(-dt / tau)); if (Math.abs(this.rpm) < 0.5) this.rpm = 0; this.ang += this.rpm * 6 * dt; this.I = Math.max(0, 12 * (f + r) - 11.3 * Math.abs(this.rpm) / 200) / 8 + (f + r) * 0.02; if (this.rpm && !this.ev) this.enc(t); }
  enc(t) { if (Math.abs(this.rpm) < 0.5) { this.ev = null; return; } const d = this.k.cpu.hz * 60 / (Math.abs(this.rpm) * 330 * 4); this.ev = this.k.cpu.at(t + d, u => { this.ph = (this.ph + (this.rpm > 0 ? 1 : 3)) & 3; this.k.drv('M_CHA', this.ph === 1 || this.ph === 2 ? 0 : 3); this.k.drv('M_CHB', this.ph > 1 ? 0 : 3); this.enc(u); }); } }

class Kit {
  constructor(cpu) {
    this.cpu = cpu; this.power = false; this.wires = []; this.closed = new Map(); this.sinks = new Map(); this.vs = new Map(); this.L = new Map(); const ld = (n, r, vf) => this.L.set(n, { r, vf }); for (let i = 0; i < 8; i++) { ld('BL' + i, 1500, 1.8); ld('LD' + i, 2700, 1.35); ld('COL' + i, 2700, 1.35); } ld('BUZ', 1000, 0.7); ld('X4', 1000, 0.7); this.D = new Map(); this.net = new Map(); this.jmp = { J65: true, J66: true, J67: true, J68: false, J69: true, J3: 'OFF' };
    this.dip = 0; this.pressed = new Set(); this.bounce = true; this.env = { vr1: 0.5, vr2: 0.3, temp: 28, light: 0.45, vadj: 0.6, sensor: '9701' }; this.onWarn = () => {}; this.lastT = 0; this.dirty = 0;
    this.bl = seq(8, () => new Lamp()); this.ld = seq(8, () => new Lamp()); this.sg = seq(32, () => new Lamp()); this.mx = seq(64, () => new Lamp()); this.pr = { ch1: new Probe('ch1'), ch2: new Probe('ch2'), red: new Probe('red'), blk: new Probe('blk') };
    // nguồn tín hiệu cố định
    this.D.set('GND', { v: 0 }); this.D.set('VCC', { v: 1 }); this.D.set('VREF', { v: 2 }); const E = this.env;
    this.drvA('VR1', () => 5 * (1 + 10 * E.vr1) / 11); this.drvA('VR2', () => 5 * (1 + 10 * E.vr2) / 11); this.drvA('TEMP', () => E.sensor === '9701' ? 0.4 + 0.0195 * E.temp : 0.5 + 0.01 * E.temp); this.drvA('PHOTO', () => Math.min(4.8, 0.03 + 4.7 * E.light ** 1.3));
    for (const n of ['U_TX', 'RTC_MFP', 'RTC_SCL', 'RTC_SDA', 'OW', 'EE_CS', 'SD_CS', 'LCD_RS', 'LCD_RW', 'LCD_D4', 'LCD_D5', 'LCD_D6', 'LCD_D7', 'M_CHA', 'M_CHB', 'T_CS', 'S_CS', 'T_IRQ']) this.D.set(n, { v: 3 });
    this.D.set('U_RX', { v: 1 }); for (let i = 0; i < 8; i++) this.D.set('SRQ' + i, { v: 0 }); this.D.set('AOUT0', { v: 0 }); this.D.set('AOUT1', { v: 0 });
    // thiết bị
    for (let i = 0; i < 8; i++) { this.vsink('BL' + i, (V, t) => this.bl[i].set(this.power && V > 1.8 ? Math.min(1, (V - 1.8) / 3.05) : 0, t)); this.vsink('LD' + i, (V, t) => this.ld[i].set(V > 1.42 && this.power ? 1 : 0, t)); }
    this.sr = new SR595(this, 'SR', q => { for (let i = 0; i < 8; i++) this.drv('SRQ' + i, (q >> i) & 1); });
    this.mrow = 0; this.mcol = 0; this.msr = new SR595(this, 'MX', (q, t) => { this.mrow = q; this.mxUpd(t); }); for (let i = 0; i < 8; i++) this.vsink('COL' + i, (V, t) => { const l = V > 1.42 ? 1 : 0; if (((this.mcol >> i) & 1) !== l) { this.mcol = (this.mcol & ~(1 << i)) | (l << i); this.mxUpd(t); } });
    this.segD = 0; this.le = [0, 0]; this.lat = [255, 255]; for (let i = 0; i < 8; i++) this.sink('SEG' + i, (l, t) => { this.segD = (this.segD & ~(1 << i)) | (l << i); this.sgUpd(t); }); this.sink('LE0', (l, t) => { this.le[0] = l; this.sgUpd(t); }); this.sink('LE1', (l, t) => { this.le[1] = l; this.sgUpd(t); });
    this.and = 0; for (let i = 0; i < 8; i++) this.sink('AND' + i, l => { this.and = (this.and & ~(1 << i)) | (l << i); this.drv('AOUT0', (this.and & 15) === 15 ? 1 : 0); this.drv('AOUT1', (this.and >> 4) === 15 ? 1 : 0); });
    this.lcd = new Lcd(this); this.ee = new Eeprom(this); this.rtc = new Rtc(this); this.ow = new OneWire(this); this.tft = new Tft(this); this.pc = new Pc(this); this.motor = new Motor(this); this.sd = new MODS.SdCard(this, SpiDev); this.touch = new MODS.Touch(this, SpiDev); this.mods = new MODS.Mods(this); this.buz = new Lamp(); this.bze = 0; this.vsink('BUZ', (V, t) => { const l = V > 0.9 ? 1 : 0; if (l && !this.buz.on) this.bze++; this.buz.set(l && this.power ? 1 : 0, t); });
    cpu.onPort = (p, ch) => { const a = this.mn[p]; for (let b = 0; b < 8; b++) if ((ch >> b) & 1) this.eval(a[b]); }; cpu.analog = (p, b) => this.volt(p, b); cpu.vref = () => this.vref(); cpu.onWarn = (k, m) => this.onWarn(k, m);
    this.build();
  }
  warn(k, m) { this.cpu.warn(k, m); }
  vref() { const j = this.jmp.J3; return j === '5V' ? 5 : j === 'VADJ' ? this.vadj() : 0.05; }
  vadj() { return Math.min(5, 0.41 * (17 + 200 * this.env.vadj * 0.95) / 17); }
  sink(n, f) { if (!this.sinks.has(n)) this.sinks.set(n, []); this.sinks.get(n).push({ f, l: -1 }); }
  vsink(n, f) { this.vs.set(n, [...(this.vs.get(n) || []), { f, V: -1 }]); }
  // v: 0 thấp, 1 cao, 2 thả nổi, 3 kéo lên yếu
  node(n) { let d = this.D.get(n); if (!d) { d = { v: 2 }; this.D.set(n, d); const x = this.net.get(n); if (x) x.d.push(d); } return d; }
  drv(n, v) { const d = this.node(n); if (d.v !== v) { d.v = v; const x = this.net.get(n); if (x) this.eval(x); } }
  drvA(n, f) { this.node(n).an = f; }
  build() {
    const par = new Map(), find = a => { while (par.get(a) !== a) a = par.get(a); return a; }, join = (a, b) => { a = find(a); b = find(b); if (a !== b) par.set(a, b); };
    for (const p of PINS.values()) par.set(p.node, p.node); for (let i = 0; i < 32; i++) par.set('P' + 'ABCD'[i >> 3] + (i & 7), 'P' + 'ABCD'[i >> 3] + (i & 7));
    for (const w of this.wires) join(PINS.get(w.a).node, PINS.get(w.b).node); for (const [a, b] of this.closed.values()) join(a, b); for (let i = 0; i < 8; i++) if ((this.dip >> i) & 1) join('DIP' + i, 'GND');
    const old = this.net, by = new Map(); this.net = new Map(); this.nets = []; this.mn = [[], [], [], []];
    for (const n of par.keys()) { const r = find(n); let x = by.get(r); if (!x) { x = { n: [], m: [], d: [], s: [], p: [], L: [], v: [], l: -1, V: -1, f: false }; by.set(r, x); this.nets.push(x); } x.n.push(n); this.net.set(n, x); const m = /^P([ABCD])([0-7])$/.exec(n); if (m) { const p = 'ABCD'.indexOf(m[1]); x.m.push([p, +m[2]]); this.mn[p][+m[2]] = x; } const d = this.D.get(n); if (d) x.d.push(d); const s = this.sinks.get(n); if (s) x.s.push(...s); if (this.L.has(n)) x.L.push(this.L.get(n)); if (this.vs.has(n)) x.v.push(...this.vs.get(n)); const o = old.get(n); if (o && x.l < 0) x.lp = o.l; }
    for (const w of this.wires) this.net.get(PINS.get(w.a).node).w = true;
    for (const p of Object.values(this.pr)) if (p.pin) this.net.get(PINS.get(p.pin).node).p.push(p); else if (p.v || !p.n) p.push(this.cpu.now(), NaN);
    for (const x of this.nets) this.eval(x, true);
  }
  eval(x, force) {
    let hi = 0, lo = 0, up = 0, an = null; const c = this.cpu, m = x.m, d = x.d; let V, f = false;
    if (!this.power) V = 0;
    else {
      for (let i = 0; i < m.length; i++) { const p = m[i][0], b = m[i][1]; if ((c.drive[p] >> b) & 1) { if ((c.val[p] >> b) & 1) hi++; else lo++; } else if ((c.pull[p] >> b) & 1) up++; }
      for (let i = 0; i < d.length; i++) { const k = d[i]; if (k.v === 0) lo++; else if (k.v === 1) hi++; else if (k.v === 3) up++; if (k.an) an = k; }
      x.I = 0; if (lo) { V = 0; if (hi) { this.short(x); x.I = 0.2; } } else if (hi) { V = 5; if (x.L.length) V = this.load(x, 25 / hi); } else if (an) V = an.an(); else if (up) { V = 5; if (x.L.length) V = this.load(x, 35000 / up); } else { f = true; V = x.fl ? 5 : 0; }
      if (!lo && !hi && !an && x.d.length && this.D.get('VREF') && x.n.includes('VREF')) { V = this.vref(); f = false; }
    }
    const L = V >= 2.6 ? 1 : V <= 1.6 ? 0 : x.l >= 0 ? x.l : x.lp > 0 ? 1 : 0; if (!force && V === x.V && L === x.l && f === x.f) return;
    const chg = L !== x.l; x.V = V; x.f = f; x.l = L; const t = c.now();
    for (let i = 0; i < x.p.length; i++) { const v = f ? NaN : V; const p = x.p[i]; if (!(p.v === v || (v !== v && p.v !== p.v)) || !p.n) p.push(t, v); }
    for (let i = 0; i < x.v.length; i++) if (x.v[i].V !== V) { x.v[i].V = V; x.v[i].f(V, t); }
    if (chg || force) { for (let i = 0; i < m.length; i++) c.setPin(m[i][0], m[i][1], L); const s = x.s; for (let i = 0; i < s.length; i++) if (s[i].l !== L) { s[i].l = L; s[i].f(L, t); } }
  }
  // áp trên net khi có tải (LED, ngõ vào ULN2803, cực B): nguồn 5 V qua điện trở trong Rs
  load(x, Rs) { let V = 5; for (let k = 0; k < 3; k++) { let g = 1 / Rs, s = 5 / Rs; for (const q of x.L) if (V > q.vf) { g += 1 / q.r; s += q.vf / q.r; } V = s / g; } x.I = (5 - V) / Rs; return V; }
  short(x) { if (x.sh) return; x.sh = true; const n = x.n.filter(k => k !== 'VCC'), pin = n.filter(k => /^P[A-D]\d$/.test(k) && (this.cpu.drive['ABCD'.indexOf(k[1])] >> +k[2]) & 1); const o = n.filter(k => !pin.includes(k)); this.onWarn('short' + pin.join(), pin.length ? `Đoản mạch: ${pin.join(', ')} đang xuất mức ngược với ${o.includes('GND') ? 'GND' : o.join(', ') || 'chân kia'}. Kiểm tra DDR: chân đọc nút/ngõ vào phải là input.` : `Đoản mạch giữa ${n.join(', ')}.`); }
  volt(p, b) { const x = this.mn[p][b]; if (x.f) return 0.9 + 0.35 * Math.sin(this.cpu.cyc / this.cpu.hz * 314) + Math.random() * 0.05; return x.d.some(d => d.an) && this.power ? x.V : x.V; }
  refreshAnalog() { for (const x of this.nets) if (x.d.length && x.d.some(k => k.an) || x.n.includes('VREF')) this.eval(x); }
  hum() { for (const x of this.nets) if (x.f && x.w && x.m.length) { x.fl = Math.random() < 0.5; this.eval(x); } } // chân vào thả nổi nhiễu 50 Hz
  mxUpd(t) { const on = this.power && this.jmp.J67; for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) this.mx[r * 8 + c].set(on && (this.mrow >> r) & 1 && (this.mcol >> c) & 1 ? 1 : 0, t); }
  sgUpd(t, force) { let ch = force; for (let i = 0; i < 2; i++) if (this.le[i] && this.lat[i] !== this.segD) { this.lat[i] = this.segD; ch = true; } if (!ch) return; const on = this.power && this.jmp.J66, [s, d] = this.lat; for (let g = 0; g < 4; g++) { const e = on && !((d >> g) & 1); for (let k = 0; k < 8; k++) this.sg[g * 8 + k].set(e && !((s >> k) & 1) ? 1 : 0, t); } }
  // thao tác của người dùng
  setPower(on) { if (on === this.power) return; this.power = on; const c = this.cpu; if (on) { c.q = []; this.pc.reset(); this.sd.reset(); this.mods.reset(); this.rtc.ev = null; this.motor.ev = null; this.drv('U_RX', 1); this.lat = [255, 255]; this.sr.q = this.sr.sh = 0; this.msr.q = this.msr.sh = 0; this.mrow = 0; c.cold = true; c.reset(true); this.lcdPower(); if (this.rtc.run) this.rtc.go(); } else { this.pc.reset(); this.lcd.pw = false; } this.build(); const t = c.now(); this.sgUpd(t, true); this.mxUpd(t); this.motor.upd(t); if (!on) { this.bl.concat(this.ld).forEach(l => l.set(0, t)); this.buz.set(0, t); } }
  lcdPower() { const on = this.power && this.jmp.J65; if (on && !this.lcd.pw) this.lcd.on(this.cpu.now()); this.lcd.pw = on; this.lcd.ver++; }
  setJmp(k, v) { this.jmp[k] = v; const t = this.cpu.now(); if (k === 'J65') this.lcdPower(); this.sgUpd(t, true); this.mxUpd(t); this.motor.upd(t); this.refreshAnalog(); }
  link(k, a, b) { if (a) this.closed.set(k, [a, b]); else this.closed.delete(k); this.build(); }
  press(key, down, live) {
    const [a, b] = key[0] === 'S' ? [key, 'GND'] : ['KC' + (+key.slice(1) & 3), 'KR' + (+key.slice(1) >> 2)]; if (down) this.pressed.add(key); else this.pressed.delete(key);
    (this.bt || (this.bt = {}))[key] = (this.bt[key] || 0) + 1; const id = this.bt[key], c = this.cpu, fin = () => this.link(key, down ? a : null, b);
    if (!this.bounce || !live) { fin(); return; } fin(); let t = c.cyc; const n = Math.random() * 4 | 0, us = c.hz / 1e6; let s = down;
    for (let i = 0; i < n * 2; i++) { t += (30 + Math.random() * 500) * us; const st = s = !s; c.at(t, () => { if (this.bt[key] === id) this.link(key, st ? a : null, b); }); }
  }
  setDip(v) { this.dip = v; this.build(); }
  attach(p, pin) { const x = this.pr[p]; x.pin = pin; for (const n of this.nets) n.p = n.p.filter(q => q !== x); if (pin) { const n = this.net.get(PINS.get(pin).node); n.p.push(x); x.push(this.cpu.now(), n.f ? NaN : n.V); } else x.push(this.cpu.now(), NaN); }
  addWire(a, b, col) { if (a === b || this.wires.some(w => (w.a === a && w.b === b) || (w.a === b && w.b === a))) return null; const w = { a, b, c: col }; this.wires.push(w); this.build(); return w; }
  frame(t) { const t0 = this.lastT; if (t - t0 > 0) { this.motor.tick(t0, t); this.eval(this.net.get('ISEN')); this.mods.tick((t - t0) / this.cpu.hz, t); if (t - (this.ht || 0) > this.cpu.hz * 0.009) { this.ht = t; this.hum(); } } this.lastT = t; return t0; }
  same(a, b) { return this.net.get(PINS.get(a).node) === this.net.get(PINS.get(b).node); }
  /* Soi lỗi đấu nối thường gặp */
  diagnose() {
    const o = [], c = this.cpu, d = c.data, W = new Set(); for (const w of this.wires) { W.add(PINS.get(w.a).node); W.add(PINS.get(w.b).node); } const any = r => [...W].some(n => r.test(n)), pinsOf = n => (this.net.get(n) || { m: [] }).m.map(([p, b]) => 'P' + 'ABCD'[p] + b);
    if (!this.power) o.push('Kit chưa bật nguồn (công tắc SW27 màu đỏ).');
    if (any(/^LCD_/) && !this.jmp.J65) o.push('LCD đã nối dây nhưng jumper J65 đang OFF nên LCD chưa có nguồn.'); if (any(/^(SEG|LE)\d/) && !this.jmp.J66) o.push('LED 7 đoạn đã nối dây nhưng jumper J66 đang OFF.'); if (any(/^(MX_|COL)/) && !this.jmp.J67) o.push('LED ma trận đã nối dây nhưng jumper J67 đang OFF.'); if (any(/^(S_|T_)/) && !this.jmp.J68) o.push('TFT đã nối dây nhưng jumper J68 đang OFF.'); if (any(/^M_/) && !this.jmp.J69) o.push('Motor đã nối dây nhưng jumper J69 đang OFF.');
    if (any(/^SR_/) && !W.has('SR_CLR')) o.push('74HC595 (U9): chân /CLR chưa nối. Phải kéo /CLR lên 1 thì thanh ghi mới dịch được.'); if (any(/^MX_/) && !W.has('MX_CLR')) o.push('74HC595 của LED ma trận: chân /CLR chưa nối.'); if (any(/^SEG/) && !(W.has('LE0') && W.has('LE1'))) o.push('LED 7 đoạn: cần nối cả /LE0 (chốt đoạn) và /LE1 (chốt chọn LED).'); if (any(/^LCD_D/) && !W.has('LCD_RW')) o.push('LCD: R/W chưa nối (LCD tự kéo lên 1 = đọc). Nối vào MCU hoặc GND để ghi được.');
    if (this.power && c.jtagOn()) { const u = [2, 3, 4, 5].filter(b => this.mn[2][b].w); if (u.length) o.push(`${u.map(b => 'PC' + b).join(', ')} đang bị JTAG chiếm (cầu chì JTAGEN). Ghi JTD=1 vào MCUCR hai lần liên tiếp, hoặc tắt JTAGEN ở mục Nạp.`); }
    if (this.power) { const fl = []; for (let i = 0; i < 8; i++) for (const n of ['SW' + i, 'DIP' + i, 'KR' + i]) { const x = this.net.get(n); if (x && x.f && x.w && x.m.length) fl.push(...pinsOf(n)); } if (fl.length) o.push(`${[...new Set(fl)].join(', ')} đang thả nổi. Nút và DIP trên kit không có điện trở kéo lên: bật pull-up nội bằng cách ghi PORT=1.`); }
    if (this.jmp.J3 !== 'OFF' && d[0x7a] & 0x80 && d[0x7c] >> 6) o.push('Jumper J3 đang cấp áp ngoài vào AREF trong khi REFS chọn nguồn trong. Trên kit thật có thể hỏng chip: rút J3 hoặc chọn REFS=00.'); if (this.jmp.J3 === 'OFF' && d[0x7a] & 0x80 && !(d[0x7c] >> 6)) o.push('ADC đang chọn AREF ngoài (REFS=00) nhưng jumper J3 chưa cắm.');
    if (W.has('U_TX') && !this.net.get('U_TX').m.some(([p, b]) => p === 3 && (b === 1 || b === 3))) o.push('UART: chân UART_TX trên J85 cần nối với TXD0 (PD1).'); if (W.has('U_RX') && this.net.get('U_RX').m.some(([p, b]) => p === 3 && b === 1)) o.push('UART: PD1 (TXD0) đang nối vào UART_RX. Trên J85, PD0 nối UART_RX, PD1 nối UART_TX.'); if (any(/^SD_/) && !this.sd.in) o.push('Chưa cắm thẻ vào khe SD.');
    if (c.hz < 2e6) o.push('Xung nhịp đang là 1 MHz (CKDIV8). Các bài lab tính theo 8 MHz.'); return o;
  }
}
const api = { Kit, HEADERS, PINS, Lamp }; Object.assign(root, { KIT: api }); if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
