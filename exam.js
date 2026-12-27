/* Thi thử: ngân hàng đề theo bài ôn tập thí nghiệm, bài giải mẫu và phần tự chấm.
   Bộ chấm dựng một kit riêng với dây và code của người thi, rồi bấm nút, xoay biến trở, gửi ký tự và đọc đèn, LCD, xung.
   Nó chỉ nhìn linh kiện nên dùng PORT nào cũng được, trừ khi đề nói rõ. */
(function (root) {
'use strict';
const LABS = root.LABS || require('./labs.js'), { HEAD, DELAY, LCD, UART, ADC } = LABS.lib;

/* ================= Khung code cho bài giải ================= */
// quét LED 7 đoạn bằng ngắt Timer1 mỗi 2,5 ms; cờ GPIOR0.0 = đủ 1 s, GPIOR0.1 = đủ 20 ms
const F7 = (P, main) => HEAD(`.org OC1Aaddr
    rjmp T1_ISR
`) + `; J34 <- PORT${P}, /LE0 <- PC0, /LE1 <- PC1
.dseg
BUF: .byte 4               ; số hiện trên LED0..LED3, 16 = tắt
.cseg
    ser  r16
    out  DDR${P}, r16
    ldi  r16, 0x03
    out  DDRC, r16
    ldi  r16, 16
    sts  BUF, r16
    sts  BUF+1, r16
    sts  BUF+2, r16
    sts  BUF+3, r16
    clr  r23               ; LED đang quét
    clr  r24               ; r25:r24 đếm 400 lần 2,5 ms = 1 s
    clr  r25
    ldi  r16, high(19999)  ; Timer1 CTC, 20000 chu kỳ = 2,5 ms
    sts  OCR1AH, r16
    ldi  r16, low(19999)
    sts  OCR1AL, r16
    ldi  r16, (1<<WGM12)|(1<<CS10)
    sts  TCCR1B, r16
    ldi  r16, (1<<OCIE1A)
    sts  TIMSK1, r16
${main}
;--- Quét một LED mỗi lần ngắt
T1_ISR:
    push r16
    in   r16, SREG
    push r16
    push r17
    push XL
    push XH
    push ZL
    push ZH
    ser  r16
    out  PORT${P}, r16        ; tắt LED cũ để không bị bóng mờ
    sbi  PORTC, 1
    cbi  PORTC, 1
    ldi  XH, high(BUF)
    ldi  XL, low(BUF)
    add  XL, r23
    ld   r17, X
    ldi  ZH, high(SEG<<1)
    ldi  ZL, low(SEG<<1)
    add  ZL, r17
    clr  r16
    adc  ZH, r16
    lpm  r16, Z
    out  PORT${P}, r16        ; chốt mã 7 đoạn
    sbi  PORTC, 0
    cbi  PORTC, 0
    ldi  ZH, high(CTL<<1)
    ldi  ZL, low(CTL<<1)
    add  ZL, r23
    clr  r16
    adc  ZH, r16
    lpm  r16, Z
    out  PORT${P}, r16        ; bật LED mới
    sbi  PORTC, 1
    cbi  PORTC, 1
    inc  r23
    andi r23, 0x03
    adiw r24, 1
    mov  r16, r24
    andi r16, 0x07
    brne TI1
    sbi  GPIOR0, 1         ; 8 x 2,5 = 20 ms
TI1:
    cpi  r24, low(400)
    ldi  r16, high(400)
    cpc  r25, r16
    brne TI2
    clr  r24
    clr  r25
    sbi  GPIOR0, 0         ; 1 s
TI2:
    pop  ZH
    pop  ZL
    pop  XH
    pop  XL
    pop  r17
    pop  r16
    out  SREG, r16
    pop  r16
    reti
SEG: .db 0xC0,0xF9,0xA4,0xB0,0x99,0x92,0x82,0xF8,0x80,0x90,0x88,0x83,0xC6,0xA1,0x86,0x8E,0xFF,0xFF
CTL: .db 0x0E,0x0D,0x0B,0x07
`;
const PUT2 = `
;--- R18 (0-99) ra LED1 (chục) và LED0 (đơn vị)
PUT2:
    push r18
    clr  r16
P21:
    cpi  r18, 10
    brlo P22
    subi r18, 10
    inc  r16
    rjmp P21
P22:
    sts  BUF+1, r16
    sts  BUF, r18
    pop  r18
    ret
`;
const PUT4 = `
;--- R19:R18 (0-9999) ra LED3..LED0, đổi nhị phân sang BCD bằng phép trừ
PUT4:
    clr  r16
P41:
    cpi  r18, low(1000)
    ldi  r17, high(1000)
    cpc  r19, r17
    brlo P42
    subi r18, low(1000)
    sbci r19, high(1000)
    inc  r16
    rjmp P41
P42:
    sts  BUF+3, r16
    clr  r16
P43:
    cpi  r18, 100
    ldi  r17, 0
    cpc  r19, r17
    brlo P44
    subi r18, 100
    sbci r19, 0
    inc  r16
    rjmp P43
P44:
    sts  BUF+2, r16
    clr  r16
P45:
    cpi  r18, 10
    brlo P46
    subi r18, 10
    inc  r16
    rjmp P45
P46:
    sts  BUF+1, r16
    sts  BUF, r18
    ret
`;
const BTN = `
;--- Gọi mỗi 20 ms: R17 có bit = 1 ở nút vừa được nhấn (lấy mẫu 20 ms là chống rung)
BTN:
    in   r16, PINB
    mov  r17, r20          ; R20 = trạng thái lần trước
    mov  r20, r16
    com  r16
    and  r17, r16
    ret
`;
const VOLT = out => `
;--- R25:R24 = ADC -> x,xx vôn. V x 100 = ADC x 500 / 1024 = ADC x 125 / 256
VOLT:
    ldi  r16, 125
    mul  r24, r16
    mov  r18, r1
    mul  r25, r16
    clr  r19
    add  r18, r0
    adc  r19, r1           ; r19:r18 = 0..499
    ldi  r17, '0'
VO1:
    cpi  r18, 100
    ldi  r16, 0
    cpc  r19, r16
    brlo VO2
    subi r18, 100
    sbci r19, 0
    inc  r17
    rjmp VO1
VO2:
    rcall ${out}
    ldi  r17, ','
    rcall ${out}
    ldi  r17, '0'
VO3:
    cpi  r18, 10
    brlo VO4
    subi r18, 10
    inc  r17
    rjmp VO3
VO4:
    rcall ${out}
    mov  r17, r18
    subi r17, -'0'
    rjmp ${out}
`;
const STR = (at, name) => `    ldi  r17, ${at}
    rcall LCD_CMD
    ldi  ZH, high(${name}<<1)
    ldi  ZL, low(${name}<<1)
    rcall LCD_STR
`;
const DB = (n, s) => `${n}: .db "${s}", 0${s.length % 2 ? '' : ', 0'}\n`;
const S7 = P => [`${P}>J34`, 'J6.0>J82.0', 'J6.1>J82.1'], U0 = ['J8.0>J85.0', 'J8.1>J85.1'], VR = 'J86.0>J5.0';
const EVERY = (bit, body) => `    sei
LOOP:
    sbis GPIOR0, ${bit}
    rjmp LOOP
    cbi  GPIOR0, ${bit}
${body}    rjmp LOOP
`;

/* ================= Công cụ chấm ================= */
const MAP = { 0x3f: '0', 6: '1', 0x5b: '2', 0x4f: '3', 0x66: '4', 0x6d: '5', 0x7d: '6', 0x7c: '6', 7: '7', 0x27: '7', 0x7f: '8', 0x6f: '9', 0x67: '9', 0x77: 'A', 0x39: 'C', 0x5e: 'd', 0x79: 'E', 0x71: 'F', 0: ' ' };
class Rig {
  constructor(o, D, prog) {
    const cpu = this.cpu = new D.AVR(); cpu.hz = o.hz || 8e6; cpu.jtagFuse = o.jtag !== false; cpu.bootsz = o.bootsz | 0; cpu.bootrst = !!o.bootrst; const k = this.k = new D.Kit(cpu); this.notes = new Map(); this.rx = ''; this.bad = 0; this.prog = prog || (() => {}); this.y = 0; this.sim = 0;
    k.onWarn = (a, m) => { if (this.notes.size < 6) this.notes.set(a, m); }; k.pc.onByte = (b, fe) => { this.rx += String.fromCharCode(b); if (fe) this.bad++; };
    for (const [a, b] of o.wires) k.addWire(a, b); Object.assign(k.jmp, o.jmp || {}); k.setDip(0); cpu.load(o.words); k.attach('ch1', 'J56.0'); k.env.vr1 = 0.5; k.setPower(true);
  }
  async run(s) { const c = this.cpu, end = c.cyc + s * c.hz; while (c.cyc < end) { c.run(Math.min(end, c.cyc + 8e4)); this.k.frame(c.cyc); const n = Date.now(); if (n - this.y > 24) { this.prog(c.cyc / c.hz); await new Promise(r => setTimeout(r, 0)); this.y = Date.now(); } } }
  async duty(list, s) { const t0 = this.cpu.cyc; list.forEach(l => l.take(t0, t0)); await this.run(s); return list.map(l => l.take(t0, this.cpu.cyc)); }
  async bar() { const b = await this.duty(this.k.bl, .03); return b.reduce((a, v, i) => a | (v > .25 ? 1 << i : 0), 0); }
  async seg(s = .05) { const b = await this.duty(this.k.sg, s), mx = Math.max(...b); let o = ''; for (let g = 3; g >= 0; g--) { let v = 0; for (let i = 0; i < 7; i++) if (b[g * 8 + i] > Math.max(.03, mx * .3)) v |= 1 << i; o += MAP[v] ?? '?'; } return o; }
  async num() { const s = (await this.seg()).trim(); return /^\d+$/.test(s) ? +s : NaN; }
  lcd() { return [this.k.lcd.text(0), this.k.lcd.text(1)]; }
  async press(n, hold = .12, gap = .15) { this.k.press('SW' + n, true, true); await this.run(hold); this.k.press('SW' + n, false, true); await this.run(gap); }
  send(c) { this.k.pc.send(c.charCodeAt(0)); }
  vr(v) { this.k.env.vr1 = v; this.k.refreshAnalog(); return this.k.D.get('VR1').an(); }
  // các giá trị ổn định theo thời gian: [[t, v], ...]
  async track(read, dur, stop) { const o = [], t0 = this.cpu.cyc; let p, pt = 0; while (this.cpu.cyc - t0 < dur * this.cpu.hz) { const t = (this.cpu.cyc - t0) / this.cpu.hz, v = await read(); if (v === v && v === p && (!o.length || o[o.length - 1][1] !== v)) { o.push([pt, v]); if (stop && stop(o)) break; } if (v !== p) pt = t; p = v; } return o; }
  edges() { const P = this.k.pr.ch1, M = P.T.length - 1, up = [], dn = []; for (let i = Math.max(1, P.n - 4000); i < P.n; i++) { const a = P.V[(i - 1) & M], b = P.V[i & M]; if (!(a > 2.5) && b > 2.5) up.push(P.T[i & M]); else if (a > 2.5 && b < 2.5) dn.push(P.T[i & M]); } return { up, dn }; }
  async wave(max) { // tần số, duty của xung ở TEST1; chờ tới khi đủ 3 cạnh lên
    const t0 = this.cpu.cyc; for (;;) { await this.run(Math.min(.25, max / 4)); const e = this.edges(), up = e.up.filter(t => t > t0); if (up.length > 2) { const n = up.length - 1, T = (up[n] - up[0]) / n; let hi = 0, c = 0; for (let i = 0; i < n; i++) { const d = e.dn.find(t => t > up[i] && t < up[i + 1]); if (d) { hi += d - up[i]; c++; } } return { f: this.cpu.hz / T, d: hi / c / T * 100 }; } if (this.cpu.cyc - t0 > max * this.cpu.hz) return { f: 0, d: 0 }; } }
}
const vn = (v, d = 2) => Number.isFinite(v) ? v.toFixed(d).replace('.', ',') : 'không đọc được', near = (a, b, tol) => Math.abs(a - b) <= tol, C = (p, ok, t, got = '') => ({ p, ok: !!ok, t, got });
const steps = o => { const g = o.slice(1).map((e, i) => i ? e[0] - o[i][0] : 0).slice(1); return g.length ? { m: g.reduce((a, b) => a + b, 0) / g.length, w: Math.max(...g) - Math.min(...g), n: g.length } : { m: NaN, w: 9, n: 0 }; };
const seq = o => o.map(e => e[1]).slice(0, 14).join(', ') || 'không có số nào ổn định', pop = v => { let n = 0; for (; v; v &= v - 1) n++; return n; }, b8 = v => v.toString(2).padStart(8, '0'), pick = a => a[Math.random() * a.length | 0], show = s => '"' + s.replace(/[^ -~]/g, '·') + '"';
const VRS = [.12, .55, .9];

/* ================= Ngân hàng đề ================= */
const G = ['Tạo xung, xuất port', 'LED 7 đoạn', 'LCD', 'ADC', 'Cổng nối tiếp'], Q = [];
const q = (g, id, t, d, need, w, sol, check, par) => Q.push({ g, id, t, d, need, w, sol, check, par });
const say = (f, p) => typeof f === 'function' ? f(p) : f;

q(0, 'bar', 'Bar LED sáng dần rồi tắt dần', ['8 LED của Bar LED sáng thêm từng LED một cho tới khi sáng hết, sau đó tắt bớt từng LED một cho tới khi tắt hết, rồi lặp lại.', 'Mỗi lần xuất cách nhau 0,5 s.'], ['Bar LED (J37)'], ['J5>J37'], () => HEAD() + `    ser  r16
    out  DDRA, r16
    clr  r20
LOOP:
    ldi  r21, 8
UP: sec                    ; dịch thêm một bit 1 vào
    rol  r20
    rcall XUAT
    dec  r21
    brne UP
    ldi  r21, 8
DN: lsr  r20               ; bớt một bit 1
    rcall XUAT
    dec  r21
    brne DN
    rjmp LOOP
XUAT:
    out  PORTA, r20
    ldi  r16, 250
    rcall DELAY_MS
    ldi  r16, 250
    rjmp DELAY_MS
` + DELAY, async r => {
  const o = await r.track(() => r.bar(), 17.5), n = o.map(e => pop(e[1])), run = v => { const m = v / (v & -v || 1); return !v || (m & (m + 1)) === 0; }; let up = 0, dn = 0, bu = 0, bd = 0; for (let i = 1; i < n.length; i++) { if (n[i] === n[i - 1] + 1) bu = Math.max(bu, ++up); else up = 0; if (n[i] === n[i - 1] - 1) bd = Math.max(bd, ++dn); else dn = 0; } const s = steps(o), k = o.every(e => run(e[1]));
  return [C(4, bu >= 7 && n.includes(8) && k, 'Sáng dần từng LED tới đủ 8 LED', `số LED sáng: ${n.slice(0, 18).join(' ') || 'không đổi'}`), C(3, bd >= 7 && n.includes(8) && k, 'Tắt dần từng LED tới hết'), C(3, s.n > 3 && near(s.m, .5, .04) && s.w < .3, 'Mỗi bước 0,5 s', s.n ? `${vn(s.m)} s` : 'không có bước nào')]; });

q(0, 'tan', 'Xung vuông chỉnh tần số bằng nút', ['Tạo xung vuông đưa ra TEST1.', 'SW0 tăng, SW1 giảm tần số trong khoảng 0,5 Hz đến 10 Hz.', 'Tới giới hạn thì giữ nguyên, không vượt quá.'], ['TEST1 (J56)', 'SW0, SW1 (J16)'], ['J8.5>J56.0', 'J7.0>J16.0', 'J7.1>J16.1'], () => HEAD() + `; f = R21 x 0,5 Hz (R21 = 1..20), xung ra OC1A (PD5)
    sbi  DDRD, 5
    ldi  r16, 0x03
    out  PORTB, r16        ; pull-up cho hai nút
    ldi  r16, (1<<COM1A0)
    sts  TCCR1A, r16       ; đảo OC1A mỗi lần khớp
    ldi  r16, (1<<WGM12)|(1<<CS12)
    sts  TCCR1B, r16       ; CTC, chia 256 -> 31250 Hz
    ser  r20
    ldi  r21, 4            ; bắt đầu ở 2 Hz
    rcall NAP
LOOP:
    ldi  r16, 20
    rcall DELAY_MS
    rcall BTN
    sbrc r17, 0
    rjmp TANG
    sbrs r17, 1
    rjmp LOOP
    cpi  r21, 1
    breq LOOP
    dec  r21
    rcall NAP
    rjmp LOOP
TANG:
    cpi  r21, 20
    breq LOOP
    inc  r21
    rcall NAP
    rjmp LOOP
NAP:                       ; OCR1A = 31250 / R21 - 1, tra bảng
    ldi  ZH, high(BANG<<1)
    ldi  ZL, low(BANG<<1)
    mov  r16, r21
    dec  r16
    lsl  r16
    add  ZL, r16
    clr  r16
    adc  ZH, r16
    lpm  r18, Z+
    lpm  r19, Z
    sts  OCR1AH, r19
    sts  OCR1AL, r18
    clr  r16
    sts  TCNT1H, r16       ; đếm lại từ 0 để không trượt qua OCR1A
    sts  TCNT1L, r16
    ret
BANG: .dw ${Array.from({ length: 20 }, (_, i) => Math.round(31250 / (i + 1)) - 1).join(',')}
` + BTN + DELAY, async r => {
  const a = await r.wave(9); if (!a.f) return [C(10, false, 'Có xung vuông ở TEST1', 'không thấy xung')]; const go = async (n, ok) => { let w = a; for (let i = 0; i < 12; i++) { for (let k = 0; k < 4; k++) await r.press(n, .22, .12); r.k.pr.ch1.n = 0; w = await r.wave(9); if (ok(w.f)) break; } for (let k = 0; k < 3; k++) await r.press(n, .22, .12); r.k.pr.ch1.n = 0; return r.wave(9); };
  const hi = await go(0, f => f > 9), lo = await go(1, f => f && f < .56), u = await (async () => { for (let k = 0; k < 6; k++) await r.press(0, .3, .3); r.k.pr.ch1.n = 0; return r.wave(9); })();
  return [C(2, a.f >= .45 && a.f <= 10.6 && near(a.d, 50, 6), 'Có xung vuông trong khoảng 0,5–10 Hz', `${vn(a.f)} Hz, duty ${vn(a.d, 0)}%`), C(2, hi.f > a.f * 1.05 || a.f > 9.4, 'Nhấn SW0 thì tần số tăng'), C(2, near(hi.f, 10, .8), 'Tăng tối đa tới 10 Hz rồi giữ', `${vn(hi.f)} Hz`), C(2, near(lo.f, .5, .05), 'Nhấn SW1 giảm tới 0,5 Hz rồi giữ', `${vn(lo.f)} Hz`), C(2, u.f > lo.f * 1.05, 'Tăng lại được sau khi chạm giới hạn', `${vn(u.f)} Hz`)]; });

const HOW = { a: 'dùng vòng lặp lệnh, không dùng timer', b: 'dùng timer', c: 'dùng ngắt timer' };
q(0, 'xung', p => `Tạo xung ${p.f} Hz, duty ${p.d}%, ${HOW[p.m]}`, p => [`Tạo xung có tần số ${p.f} Hz, độ rộng xung (mức 1) bằng ${p.d}% chu kỳ, đưa ra TEST1.`, `Cách làm bắt buộc: ${HOW[p.m]}.`, 'Đo bằng máy hiện sóng. Sai số cho phép: tần số 2%, duty 2%.'], ['TEST1 (J56)'], ['J5.0>J56.0'], p => {
  const T = 8e6 / p.f, on = Math.round(T * p.d / 100), n1 = Math.round((on - 3) / 4), n2 = Math.round((T - on - 5) / 4), head = `; T = ${T} chu kỳ máy, mức 1 = ${on} chu kỳ, 8 MHz\n`;
  if (p.m === 'a') return HEAD() + head + `    sbi  DDRA, 0
LOOP:
    sbi  PORTA, 0
    ldi  r24, low(${n1})
    ldi  r25, high(${n1})
D1: sbiw r24, 1            ; mỗi vòng 4 chu kỳ
    brne D1
    cbi  PORTA, 0
    ldi  r24, low(${n2})
    ldi  r25, high(${n2})
D2: sbiw r24, 1
    brne D2
    rjmp LOOP
`;
  const set = `    ldi  r16, high(${on - 1})
    sts  OCR1AH, r16
    ldi  r16, low(${on - 1})
    sts  OCR1AL, r16
    ldi  r16, (1<<WGM12)|(1<<CS10)
    sts  TCCR1B, r16       ; Timer1 CTC, không chia
`;
  if (p.m === 'b') return HEAD() + head + `    sbi  DDRA, 0
    sbi  PORTA, 0
` + set + `LOOP:
    ldi  r18, low(${T - on - 1})
    ldi  r19, high(${T - on - 1})
    rcall CHO              ; hết mức 1
    cbi  PORTA, 0
    ldi  r18, low(${on - 1})
    ldi  r19, high(${on - 1})
    rcall CHO              ; hết mức 0
    sbi  PORTA, 0
    rjmp LOOP
CHO:                       ; chờ khớp rồi nạp thời gian của đoạn kế tiếp
    sbis TIFR1, OCF1A
    rjmp CHO
    sbi  TIFR1, OCF1A
    sts  OCR1AH, r19
    sts  OCR1AL, r18
    ret
`;
  return HEAD(`.org OC1Aaddr
    rjmp T1_ISR
`) + head + `    sbi  DDRA, 0
    sbi  PORTA, 0
` + set + `    ldi  r16, (1<<OCIE1A)
    sts  TIMSK1, r16
    sei
LOOP:
    rjmp LOOP
T1_ISR:                    ; đảo mức rồi nạp thời gian của mức mới
    push r16
    in   r16, SREG
    push r16
    sbi  PINA, 0
    sbic PORTA, 0
    rjmp CAO
    ldi  r16, high(${T - on - 1})
    sts  OCR1AH, r16
    ldi  r16, low(${T - on - 1})
    sts  OCR1AL, r16
    rjmp XONG
CAO:
    ldi  r16, high(${on - 1})
    sts  OCR1AH, r16
    ldi  r16, low(${on - 1})
    sts  OCR1AL, r16
XONG:
    pop  r16
    out  SREG, r16
    pop  r16
    reti
`; }, async (r, p) => {
  const w = await r.wave(.5), d = r.cpu.data, tm = [0x45, 0x81, 0xb1].some(a => d[a] & 7); let I = false; for (let i = 0; i < 12; i++) { await r.run(.0007); I = I || !!(d[0x5f] & 0x80); } const ti = [0x6e, 0x6f, 0x70].some(a => d[a] & 0x27) && I, ok = w.f && (p.m === 'a' ? !tm : p.m === 'b' ? tm : tm && ti);
  return [C(4, near(w.f, p.f, p.f * .02), `Tần số ${p.f} Hz`, w.f ? `${vn(w.f, 1)} Hz` : 'không thấy xung'), C(3, w.f && near(w.d, p.d, 2), `Duty ${p.d}%`, `${vn(w.d, 1)}%`), C(3, ok, 'Đúng cách làm: ' + HOW[p.m], ti ? 'có ngắt timer' : tm ? 'timer chạy, không có ngắt' : 'không timer nào chạy')]; }, () => ({ f: pick([500, 1000, 2000]), d: pick([20, 25, 30, 40, 60, 75]), m: pick(['a', 'b', 'c']) }));

q(1, 's4', p => `Hiện ${p.n} lên 4 LED 7 đoạn`, p => [`Hiện số ${p.n} lên 4 LED 7 đoạn, LED3 bên trái là hàng nghìn.`, 'Cả 4 LED phải sáng rõ, đều nhau, không chớp, không mờ.'], ['LED 7 đoạn (J34, J82)'], S7('J5'), p => F7('A', [...p.n].map((c, i) => `    ldi  r16, ${c}\n    sts  BUF+${3 - i}, r16\n`).join('') + `    sei
LOOP:
    rjmp LOOP
`), async (r, p) => {
  await r.run(.1); const s = await r.seg(.1), D = Array.from({ length: 10 }, () => 0), b = []; for (let i = 0; i < 10; i++) { const x = await r.duty(r.k.sg, .02); b.push([0, 1, 2, 3].map(g => Math.max(...x.slice(g * 8, g * 8 + 7)))); } void D; const m = [0, 1, 2, 3].map(g => b.reduce((a, x) => a + x[g], 0) / 10), lo = Math.min(...m), hi = Math.max(...m), fl = b.some(x => x.some((v, g) => v < m[g] * .5));
  return [C(5, s === p.n, `Hiện đúng ${p.n}`, `đọc được ${show(s)}`), C(2.5, lo > .05 && hi - lo < hi * .25, '4 LED sáng đều nhau', `thời gian sáng ${m.slice().reverse().map(v => vn(v * 100, 0) + '%').join(', ')}`), C(2.5, lo > .05 && !fl, 'Không chớp: mỗi LED được quét lại trong 20 ms')]; }, () => ({ n: String(1000 + Math.random() * 9000 | 0) }));

q(1, 'dem9', 'Đếm 0 đến 9, mỗi giây một lần', ['Đếm từ 0 đến 9 rồi quay lại 0, hiện lên một LED 7 đoạn.', 'Mỗi lần đếm cách nhau 1 s.'], ['LED 7 đoạn (J34, J82)'], S7('J5'), () => F7('A', `    clr  r18
    sts  BUF, r18
` + EVERY(0, `    inc  r18
    cpi  r18, 10
    brne GHI
    clr  r18
GHI:
    sts  BUF, r18
`)), async r => {
  const o = await r.track(() => r.num(), 12.6), v = o.map(e => e[1]), s = steps(o); const good = v.length > 3 && v.every((x, i) => !i || x === (v[i - 1] + 1) % 10);
  return [C(5, good, 'Đếm tăng từng đơn vị', seq(o)), C(2, good && v.some((x, i) => i && x === 0 && v[i - 1] === 9), 'Tới 9 thì về 0'), C(3, good && near(s.m, 1, .03), 'Mỗi lần cách nhau 1 s', `${vn(s.m)} s`)]; });

q(1, 'dem59', 'Đếm lên rồi xuống 0 ↔ 59 giây', ['Đếm giây từ 0 lên 59, sau đó đếm ngược từ 59 về 0, rồi lặp lại.', 'Hiện lên 2 LED 7 đoạn, mỗi lần cách nhau 1 s.'], ['LED 7 đoạn (J34, J82)'], S7('J5'), () => F7('A', `    clr  r18
    ldi  r21, 1            ; hướng đếm: 1 = lên, 0xFF = xuống
    rcall PUT2
` + EVERY(0, `    add  r18, r21
    rcall PUT2
    cpi  r18, 59
    breq DAO
    tst  r18
    breq DAO
    rjmp LOOP
DAO:
    neg  r21               ; tới đầu mút thì đổi hướng
`) + PUT2), async r => {
  let o = await r.track(() => r.num(), 5); if (o.length > 2) o = o.concat((await r.track(() => r.num(), 118)).map(([t, v]) => [t + 5, v])).filter((e, i, a) => !i || e[1] !== a[i - 1][1]); const v = o.map(e => e[1]), a = v.indexOf(59), up = v.length > 3 && v.slice(0, a < 0 ? v.length : a + 1).every((x, i, z) => !i || x === z[i - 1] + 1), z = a < 0 ? -1 : v.indexOf(0, a), rest = a < 0 ? [] : v.slice(a, z < 0 ? undefined : z + 1).filter((x, i, y) => !i || x !== y[i - 1]), s = steps(o.slice(0, 20));
  return [C(3, up, 'Đếm lên từng giây', seq(o)), C(3, a > 0 && Math.max(...v) === 59 && rest.length > 3 && rest.every((x, i) => !i || x === rest[i - 1] - 1), 'Tới 59 thì đếm xuống', a < 0 ? 'không tới 59' : rest.slice(0, 5).join(', ')), C(1, z > 0 && v[z + 1] === 1, 'Về 0 thì đếm lên lại'), C(3, up && near(s.m, 1, .03), 'Mỗi lần cách nhau 1 s', `${vn(s.m)} s`)]; });

q(1, 'r7', p => `Hiện giá trị của R7 (đang là ${p.n})`, p => [`Trong chương trình, nạp sẵn giá trị ${p.n} vào thanh ghi R7.`, 'Đọc R7 (nhị phân), đổi sang thập phân rồi hiện lên 3 LED 7 đoạn.', 'Chương trình phải đọc R7 liên tục: khi chấm, R7 sẽ bị đổi sang số khác lúc đang chạy.'], ['LED 7 đoạn (J34, J82)'], S7('J5'), p => F7('A', `    ldi  r16, ${p.n}
    mov  r7, r16
` + EVERY(1, `    mov  r18, r7
    clr  r19
    rcall PUT4
    ldi  r16, 16
    sts  BUF+3, r16        ; không dùng hàng nghìn
`) + PUT4), async (r, p) => {
  await r.run(.3); const a = await r.num(), o = [], t = [7, 98, 255].filter(x => x !== p.n); for (const v of t) { r.cpu.data[7] = v; await r.run(.5); o.push(await r.num()); } const n = o.filter((x, i) => x === t[i]).length;
  return [C(5, a === p.n, `Hiện đúng ${p.n}`, `đọc được ${Number.isFinite(a) ? a : 'không rõ số'}`), C(5, n === t.length, 'Đổi R7 thì số hiện theo', t.map((v, i) => `R7 = ${v}: ${Number.isFinite(o[i]) ? o[i] : 'không rõ'}`).join(', '))]; }, () => ({ n: 101 + Math.random() * 150 | 0 }));

q(1, 'nut', 'Đếm và hiện số lần nhấn nút', ['Đếm số lần nhấn SW0, hiện lên LED 7 đoạn hàng chục và hàng đơn vị.', 'Phải chống rung: mỗi lần nhấn chỉ tăng đúng 1.'], ['SW0 (J16)', 'LED 7 đoạn (J34, J82)'], [...S7('J5'), 'J7.0>J16.0'], () => F7('A', `    sbi  PORTB, 0          ; pull-up cho SW0
    ser  r20
    clr  r18
    rcall PUT2
` + EVERY(1, `    rcall BTN
    sbrs r17, 0
    rjmp LOOP
    inc  r18
    cpi  r18, 100
    brne GHI
    clr  r18
GHI:
    rcall PUT2
`) + BTN + PUT2), async r => {
  await r.run(.3); const z = await r.num(); await r.press(0); const a = await r.num(); for (let i = 0; i < 7; i++) await r.press(0, .1 + Math.random() * .1); const b = await r.num(); for (let i = 0; i < 16; i++) await r.press(0, .1); const c = await r.num();
  return [C(2, z === 0, 'Ban đầu hiện 0', `${z}`), C(3, a > z && a < 9, 'Nhấn SW0 thì số tăng', `sau 1 lần: ${a}`), C(3, b === 8, 'Mỗi lần nhấn tăng đúng 1 dù nút bị rung', `sau 8 lần: ${b}`), C(2, c === 24, 'Đếm qua hàng chục', `sau 24 lần: ${c}`)]; });

q(1, 'vol', 'Volume số 8 mức', ['SW0 tăng, SW1 giảm mức volume trong khoảng 0 đến 8, tới giới hạn thì giữ nguyên.', 'Phải chống rung: mỗi lần nhấn chỉ đổi đúng 1 mức.', 'Bar LED sáng số LED bằng mức volume, LED 7 đoạn hàng đơn vị hiện mức đó.'], ['SW0, SW1 (J16)', 'Bar LED (J37)', 'LED 7 đoạn (J34, J82)'], [...S7('J5'), 'J7.0>J16.0', 'J7.1>J16.1', 'J8>J37'], () => F7('A', `    ldi  r16, 0x03
    out  PORTB, r16        ; pull-up cho SW0, SW1
    ser  r20
    out  DDRD, r20         ; bar LED
    clr  r18
    rcall HIEN
` + EVERY(1, `    rcall BTN
    sbrc r17, 0
    rjmp TANG
    sbrs r17, 1
    rjmp LOOP
    tst  r18
    breq LOOP
    dec  r18
    rcall HIEN
    rjmp LOOP
TANG:
    cpi  r18, 8
    breq LOOP
    inc  r18
    rcall HIEN
`) + `HIEN:                      ; R18 ra LED0 và thanh LED
    sts  BUF, r18
    clr  r16
    mov  r17, r18
H1: tst  r17
    breq H2
    sec
    rol  r16               ; thêm một LED sáng
    dec  r17
    rjmp H1
H2: out  PORTD, r16
    ret
` + BTN), async r => {
  await r.run(.3); const rd = async () => [await r.num(), await r.bar()], pr = async (n, k) => { for (let i = 0; i < k; i++) await r.press(n); return rd(); }; const a = await pr(1, 10), b = await pr(0, 3), c = await pr(0, 8), d = await pr(1, 2), T = [a, b, c, d], t = ([x, y]) => `số ${Number.isFinite(x) ? x : '?'}, bar ${pop(y)} LED`;
  return [C(3, b[0] === a[0] + 3, 'SW0 tăng từng mức', t(b)), C(2, c[0] === 8, 'Tối đa là 8 rồi giữ', t(c)), C(2, d[0] === c[0] - 2 && a[0] === 0, 'SW1 giảm từng mức, thấp nhất là 0', t(d)), C(3, T.every(([x, y]) => x === pop(y)) && b[1] !== a[1], 'Bar LED khớp với số', T.map(t).join('; '))]; });

q(1, 'tang', 'Chọn tầng thang máy bằng SW0–SW7', ['Nhấn SW0…SW7 để chọn tầng 0…7.', 'Hiện số tầng lên 2 LED 7 đoạn hàng chục và hàng đơn vị. Nhả nút ra vẫn giữ số tầng.'], ['SW0–SW7 (J16)', 'LED 7 đoạn (J34, J82)'], [...S7('J5'), 'J7>J16'], () => F7('A', `    ser  r16
    out  PORTB, r16        ; pull-up cho 8 nút
    clr  r18
    rcall PUT2
` + EVERY(1, `    in   r16, PINB
    cpi  r16, 0xFF
    breq LOOP              ; không nhấn: giữ số cũ
    clr  r18
TIM:                       ; tìm bit đang ở mức 0
    lsr  r16
    brcc THAY
    inc  r18
    rjmp TIM
THAY:
    rcall PUT2
`) + PUT2), async r => {
  await r.run(.3); const o = [], T = [3, 0, 7, 1, 6, 2, 5, 4]; let two = 0; for (const n of T) { await r.press(n, .2, .3); o.push(await r.num()); if ((await r.seg()).endsWith('0' + n)) two++; } const n = o.filter((x, i) => x === T[i]).length;
  return [C(8, n === 8, 'Mỗi nút hiện đúng số tầng và giữ khi nhả', T.map((x, i) => `SW${x}: ${Number.isFinite(o[i]) ? o[i] : '?'}`).join(', ')), C(2, two === 8, 'Hiện đủ 2 chữ số (00 đến 07)')]; });

q(1, 'bam', 'Đồng hồ thể thao 0 đến 59 giây', ['Bật nguồn thì hiện 0 và đứng yên.', 'SW0 = START: bắt đầu đếm, mỗi giây tăng 1. SW1 = STOP: dừng và giữ số.', 'Qua 59 thì về 0.'], ['SW0, SW1 (J16)', 'LED 7 đoạn (J34, J82)'], [...S7('J5'), 'J7.0>J16.0', 'J7.1>J16.1'], () => F7('A', `    ldi  r16, 0x03
    out  PORTB, r16        ; pull-up cho SW0, SW1
    clr  r18
    clr  r21               ; R21 = 1: đang chạy
    rcall PUT2
    sei
LOOP:
    sbic PINB, 0
    rjmp NUT1
    tst  r21
    brne NUT1
    ldi  r21, 1            ; START: tính tròn giây từ lúc bấm
    cli
    clr  r24
    clr  r25
    cbi  GPIOR0, 0
    sei
NUT1:
    sbis PINB, 1
    clr  r21               ; STOP
    sbis GPIOR0, 0
    rjmp LOOP
    cbi  GPIOR0, 0
    tst  r21
    breq LOOP
    inc  r18
    cpi  r18, 60
    brne GHI
    clr  r18
GHI:
    rcall PUT2
    rjmp LOOP
` + PUT2), async r => {
  await r.run(.3); const a = await r.num(); await r.run(1.6); const b = await r.num(); await r.press(0); const o = await r.track(() => r.num(), 5.2), v = o.map(e => e[1]), s = steps(o); await r.press(1); const c = await r.num(); await r.run(2.3); const d = await r.num(); await r.press(0); const p = await r.track(() => r.num(), 3.2); let w = null; if (p.length > 2) w = await r.track(() => r.num(), 64, x => x.length > 1 && x[x.length - 1][1] === 0 && x[x.length - 2][1] !== 1);
  const up = v.length > 3 && v.every((x, i) => !i || x === v[i - 1] + 1);
  return [C(1.5, a === 0 && b === 0, 'Chưa bấm START thì đứng ở 0', `${a}, ${b}`), C(2, up, 'SW0 bắt đầu đếm', seq(o)), C(1.5, up && near(s.m, 1, .04), 'Mỗi giây tăng 1', `${vn(s.m)} s`), C(2, up && c === d, 'SW1 dừng và giữ số', `${c}, sau 2 s: ${d}`), C(1.5, up && p.length > 2, 'SW0 chạy tiếp được sau khi dừng', seq(p)), C(1.5, !!w && w.length > 1 && w[w.length - 1][1] === 0 && w[w.length - 2][1] === 59, 'Qua 59 thì về 0', w && w.length > 1 ? `${w[w.length - 2][1]} rồi ${w[w.length - 1][1]}` : '')]; });

q(2, 'giua', p => `Hiện "${p.s}" ra giữa LCD`, p => [`Hiện dòng chữ ${p.s} ra giữa một dòng của LCD 16x2.`, 'Dòng còn lại để trống. LCD dùng giao tiếp 4 bit.'], ['LCD (J33)'], ['J5>J33'], p => HEAD() + `    rcall LCD_INIT
` + STR(`0x80 + ${(16 - p.s.length) >> 1}`, 'CHU') + `HERE:
    rjmp HERE
` + DB('CHU', p.s) + LCD('A') + DELAY, async (r, p) => {
  await r.run(.6); const l = r.lcd(), k = l.findIndex(x => x.includes(p.s)), at = k < 0 ? -1 : l[k].indexOf(p.s), m = (16 - p.s.length) / 2;
  return [C(5, k >= 0, `Có chữ ${p.s}`, l.map(show).join(' / ')), C(3, k >= 0 && Math.abs(at - m) < 1, 'Nằm giữa dòng', at < 0 ? '' : `bắt đầu ở cột ${at + 1}, cần cột ${Math.floor(m) + 1}${m % 1 ? ' hoặc ' + (Math.ceil(m) + 1) : ''}`), C(2, k >= 0 && !l[k].replace(p.s, '').trim() && !l[1 - k].trim(), 'Không có chữ thừa')]; }, () => ({ s: pick(['TN VXL', 'BACH KHOA', 'ATMEGA324P', 'KIEM TRA', 'NHOM 03']) }));

q(2, 'ten', 'Hiện tên và MSSV lên LCD', ['Dòng 1: họ tên, không dấu.', 'Dòng 2: MSSV: rồi tới mã số sinh viên, ít nhất 7 chữ số.'], ['LCD (J33)'], ['J5>J33'], () => HEAD() + `    rcall LCD_INIT
` + STR('0x80', 'TEN') + STR('0xC0', 'MSSV') + `HERE:
    rjmp HERE
` + DB('TEN', 'Nguyen Van A') + DB('MSSV', 'MSSV: 2400001') + LCD('A') + DELAY, async r => {
  await r.run(.6); const l = r.lcd(); return [C(5, /[A-Za-z]{2,}/.test(l[0]) && !/[^ -~]/.test(l[0]), 'Dòng 1 là họ tên', show(l[0])), C(5, /MSSV *:? *\d{7,}/i.test(l[1]), 'Dòng 2 là MSSV và mã số', show(l[1]))]; });

q(2, 'port', 'Hiện giá trị Port A lên LCD', ['Đọc 8 bit ở Port A (nối với DIP switch), hiện lên LCD theo mẫu:', 'Dòng 1: Binary: xxxxxxxx (8 bit, PA7 trước)', 'Dòng 2: Decimal: yyy', 'Gạt DIP switch thì số trên LCD đổi theo.'], ['DIP switch (J41) nối Port A (J5)', 'LCD (J33)'], ['J5>J41', 'J7>J33'], () => HEAD() + `    clr  r16
    out  DDRA, r16
    ser  r16
    out  PORTA, r16        ; pull-up cho DIP switch
    rcall LCD_INIT
` + STR('0x80', 'M1') + STR('0xC0', 'M2') + `LOOP:
    in   r19, PINA
    ldi  r17, 0x88         ; sau chữ "Binary: "
    rcall LCD_CMD
    ldi  r21, 8
BIT:
    ldi  r17, '0'
    lsl  r19               ; đưa bit cao nhất ra cờ C
    brcc B0
    ldi  r17, '1'
B0: rcall LCD_DATA
    dec  r21
    brne BIT
    in   r20, PINA
    ldi  r17, 0xC9         ; sau chữ "Decimal: "
    rcall LCD_CMD
    ldi  r18, 100
    rcall CHU_SO
    ldi  r18, 10
    rcall CHU_SO
    mov  r17, r20
    subi r17, -'0'
    rcall LCD_DATA
    ldi  r16, 50
    rcall DELAY_MS
    rjmp LOOP
CHU_SO:                    ; in thương R20 / R18, giữ lại số dư
    ldi  r17, '0'
CS1:
    cp   r20, r18
    brlo CS2
    sub  r20, r18
    inc  r17
    rjmp CS1
CS2:
    rjmp LCD_DATA
` + DB('M1', 'Binary: ') + DB('M2', 'Decimal: ') + LCD('B') + DELAY, async r => {
  let b = 0, d = 0, f = 0, last = ''; const seen = new Set(), T = [0x00, 0xa5, 0x3c, 0xfe, 0x7f]; for (const v of T) { r.k.setDip(v); await r.run(.9); const l = r.lcd(), x = r.cpu.pinIn[0], m = /([01]{8})/.exec(l[0]), n = /(\d+)\D*$/.exec(l[1]); seen.add(x); if (m && m[1] === b8(x)) b++; if (n && +n[1] === x) d++; if (/binary/i.test(l[0]) && /decimal/i.test(l[1])) f++; last = `PINA = ${b8(x)} (${x}), LCD: ${l.map(show).join(' / ')}`; }
  const k = seen.size > 3; return [C(2, f === 5, 'Đúng mẫu hai dòng'), C(1, k && b + d > 0, 'Gạt DIP switch thì Port A đổi theo', k ? '' : 'Port A không đổi khi gạt DIP'), C(3.5, k && b === 5, 'Đúng số nhị phân', `${b}/5 lần`), C(3.5, k && d === 5, 'Đúng số thập phân', `${d}/5 lần. ${last}`)]; });

const adcCheck = (read, tol, name) => async r => { const o = []; for (const v of VRS) { const V = r.vr(v), x = V / 5 * 1024; await r.run(1.3); o.push([Math.min(1023, x), await read(r)]); } const g = o.filter(([x, y]) => near(x, y, tol)).length, ch = new Set(o.map(e => e[1])).size > 2, t = o.map(([x, y]) => `cần ${Math.round(x)}, hiện ${Number.isFinite(y) ? y : 'không rõ'}`).join('; '); return [C(3, ch && o[2][1] > o[0][1], `${name} tăng khi xoay VR1 lên`), C(5, g === 3, 'Đúng giá trị ở cả 3 mức thử (sai số ±3)', t), C(2, g >= 1, 'Đúng ở ít nhất một mức')]; };
q(3, 'adc7', 'Hiện giá trị ADC ra LED 7 đoạn', ['Đọc biến trở VR1 bằng ADC 10 bit, điện áp tham chiếu 5 V (AVCC).', 'Đổi kết quả nhị phân sang BCD rồi hiện số 0 đến 1023 lên 4 LED 7 đoạn.', 'Xoay VR1 thì số đổi theo.'], ['VR1 (J86)', 'LED 7 đoạn (J34, J82)'], [...S7('J7'), VR], () => F7('B', `    ldi  r16, (1<<REFS0)   ; AVCC, kênh ADC0
    sts  ADMUX, r16
    ldi  r16, (1<<ADEN)|(1<<ADPS2)|(1<<ADPS1)
    sts  ADCSRA, r16       ; chia 64 -> 125 kHz
` + EVERY(1, `    inc  r22               ; mỗi 0,2 s đọc một lần cho số đỡ nhảy
    cpi  r22, 10
    brlo LOOP
    clr  r22
    lds  r16, ADCSRA
    ori  r16, (1<<ADSC)
    sts  ADCSRA, r16
CHO:
    lds  r16, ADCSRA
    sbrc r16, ADSC
    rjmp CHO
    lds  r18, ADCL
    lds  r19, ADCH
    rcall PUT4
`) + PUT4), adcCheck(r => r.num(), 3, 'Số trên LED'));

q(3, 'adclcd', 'Hiện giá trị ADC ra LCD', ['Đọc biến trở VR1 bằng ADC 10 bit, điện áp tham chiếu 5 V (AVCC).', 'Hiện giá trị thập phân 0 đến 1023 lên LCD, ví dụ ADC: 0512.', 'Xoay VR1 thì số đổi theo. Trên LCD chỉ có một con số.'], ['VR1 (J86)', 'LCD (J33)'], ['J7>J33', VR], () => HEAD() + `    rcall LCD_INIT
` + STR('0x80', 'M1') + `LOOP:
    ldi  r17, 0x85
    rcall LCD_CMD
    ldi  r16, 0            ; kênh 0
    rcall ADC_READ
    ldi  ZH, high(MU10<<1)
    ldi  ZL, low(MU10<<1)
    ldi  r21, 4
SO: lpm  r18, Z+           ; lần lượt chia cho 1000, 100, 10, 1
    lpm  r19, Z+
    ldi  r17, '0'
S1: cp   r24, r18
    cpc  r25, r19
    brlo S2
    sub  r24, r18
    sbc  r25, r19
    inc  r17
    rjmp S1
S2: rcall LCD_DATA
    dec  r21
    brne SO
    ldi  r16, 200
    rcall DELAY_MS
    rjmp LOOP
MU10: .dw 1000, 100, 10, 1
` + DB('M1', 'ADC: ') + ADC + LCD('B') + DELAY, adcCheck(r => { const m = r.lcd().join(' ').match(/\d+/g); return m ? +m[m.length - 1] : NaN; }, 3, 'Số trên LCD'));

q(3, 'adcbar', 'Hiện 8 bit ADC ra Bar LED', ['Đọc biến trở VR1 bằng ADC, điện áp tham chiếu 5 V (AVCC).', 'Hiện giá trị nhị phân 8 bit (8 bit cao của kết quả) ra Bar LED, LED 7 là bit cao nhất.'], ['VR1 (J86)', 'Bar LED (J37)'], ['J7>J37', VR], () => HEAD() + `    ser  r16
    out  DDRB, r16
    ldi  r16, (1<<REFS0)|(1<<ADLAR)
    sts  ADMUX, r16        ; canh trái: ADCH là 8 bit cao
LOOP:
    ldi  r16, (1<<ADEN)|(1<<ADSC)|(1<<ADPS2)|(1<<ADPS1)
    sts  ADCSRA, r16
CHO:
    lds  r16, ADCSRA
    sbrc r16, ADSC
    rjmp CHO
    lds  r16, ADCH
    out  PORTB, r16
    ldi  r16, 50
    rcall DELAY_MS
    rjmp LOOP
` + DELAY, async r => { const o = []; for (const v of [.08, .33, .62, .95]) { const V = r.vr(v); await r.run(.5); o.push([Math.min(255, V / 5 * 256), await r.bar()]); } const g = o.filter(([x, y]) => near(Math.floor(x), y, 1)).length; return [C(3, o.every((e, i) => near(e[0], e[1], 24) && (!i || e[1] > o[i - 1][1])), 'Bar LED tăng theo khi xoay VR1 lên'), C(7, g === 4, 'Đúng 8 bit ở cả 4 mức thử (sai số ±1)', o.map(([x, y]) => `cần ${b8(Math.floor(x))}, hiện ${b8(y)}`).join('; '))]; });

const volts = (o, tol) => o.filter(([x, y]) => near(x, y, tol)).length, vtxt = o => o.map(([x, y]) => `thật ${vn(x)} V, hiện ${vn(y)}`).join('; ');
q(3, 'vlcd', 'Vôn kế hiện lên LCD', ['Đo điện áp của VR1 bằng ADC kênh 0, hiện lên LCD theo mẫu:', 'Dòng 1: Dien ap:', 'Dòng 2: V0 = x,xx VDC', 'Sai số cho phép 0,02 V.'], ['VR1 (J86) nối PA0 (J5)', 'LCD (J33)'], ['J7>J33', VR], () => HEAD() + `    rcall LCD_INIT
` + STR('0x80', 'M1') + STR('0xC0', 'M2') + `LOOP:
    ldi  r16, 0
    rcall ADC_READ
    ldi  r17, 0xC5         ; sau chữ "V0 = "
    rcall LCD_CMD
    rcall VOLT
    ldi  r16, 200
    rcall DELAY_MS
    rjmp LOOP
` + DB('M1', 'Dien ap:') + DB('M2', 'V0 =      VDC') + VOLT('LCD_DATA') + ADC + LCD('B') + DELAY, async r => { const o = []; let f = 0, l; for (const v of VRS) { const V = r.vr(v); await r.run(1.3); l = r.lcd(); const m = /V0 *= *(\d)[.,](\d\d) *VDC/i.exec(l[1]); if (m && /dien ap/i.test(l[0])) f++; const n = /(\d)[.,](\d\d)/.exec(l.join(' ')); o.push([V, n ? +n[1] + n[2] / 100 : NaN]); } const g = volts(o, .021); return [C(3, f === 3, 'Đúng mẫu hai dòng', l.map(show).join(' / ')), C(2, new Set(o.map(e => e[1])).size > 2, 'Số đổi khi xoay VR1'), C(5, g === 3, 'Đúng điện áp ở cả 3 mức thử', vtxt(o))]; });

q(4, 'chuoi', 'Truyền chuỗi "AVR => PC" lên máy tính', ['Truyền chuỗi AVR => PC từ kit lên máy tính qua cổng nối tiếp.', 'Tốc độ 9600 bps, 8 bit dữ liệu, không parity, 1 stop bit.'], ['UART (J85)'], U0, () => HEAD() + `    rcall UART_INIT
LOOP:
    ldi  ZH, high(CHUOI<<1)
    ldi  ZL, low(CHUOI<<1)
GUI:
    lpm  r17, Z+
    tst  r17
    breq NGHI
    rcall UART_TX
    rjmp GUI
NGHI:
    ldi  r16, 250          ; mỗi 0,25 s gửi lại một lần
    rcall DELAY_MS
    rjmp LOOP
CHUOI: .db "AVR => PC", 13, 10, 0
` + UART + DELAY, async r => { await r.run(1.5); return [C(3, r.rx.length > 0, 'Máy tính nhận được dữ liệu', show(r.rx.slice(0, 24))), C(5, r.rx.includes('AVR => PC'), 'Đúng chuỗi AVR => PC'), C(2, r.rx.includes('AVR => PC') && !r.bad && !/[^\x07-\x0d -~]/.test(r.rx), 'Đúng 9600 bps, không có ký tự rác', r.bad ? `${r.bad} byte lỗi khung` : '')]; });

const recv = async (r, T, f) => { await r.run(.3); const o = []; for (const c of T) { r.rx = ''; r.send(c); await r.run(.4); o.push(await f(c)); } return o; }, all = (T, o, f) => T.every((c, i) => f(c, o[i]));
q(4, 'so', 'Nhận số 0–9 từ máy tính', ['Nhận các ký tự 0 đến 9 gõ từ bàn phím máy tính, 9600 bps 8N1.', 'Hiện giá trị vừa nhận (0 đến 9) dạng nhị phân lên Bar LED và lên LED 7 đoạn hàng đơn vị.'], ['UART (J85)', 'Bar LED (J37)', 'LED 7 đoạn (J34, J82)'], [...S7('J5'), ...U0, 'J7>J37'], () => F7('A', `    ser  r16
    out  DDRB, r16         ; bar LED
    rcall UART_INIT
    sei
LOOP:
    rcall UART_RX
    subi r17, '0'          ; ASCII -> số
    cpi  r17, 10
    brsh LOOP              ; không phải 0-9 thì bỏ
    out  PORTB, r17
    sts  BUF, r17
    rjmp LOOP
` + UART), async r => { const T = [...'5093817'], o = await recv(r, T, async () => [await r.bar(), await r.num()]); return [C(5, all(T, o, (c, x) => x[0] === +c), 'Bar LED hiện đúng giá trị nhị phân', T.map((c, i) => `${c}: ${b8(o[i][0])}`).join(', ')), C(5, all(T, o, (c, x) => x[1] === +c), 'LED 7 đoạn hiện đúng số', T.map((c, i) => `${c}: ${Number.isFinite(o[i][1]) ? o[i][1] : '?'}`).join(', '))]; });

q(4, 'kytu', 'Nhận ký tự, hiện lên Bar LED và LCD, phát lại', ['Nhận một ký tự từ bàn phím máy tính, 9600 bps 8N1.', 'Hiện mã ASCII dạng nhị phân lên Bar LED, hiện ký tự đó lên LCD.', 'Phát ngược ký tự đó về máy tính.'], ['UART (J85)', 'Bar LED (J37)', 'LCD (J33)'], ['J5>J33', 'J7>J37', ...U0], () => HEAD() + `    ser  r16
    out  DDRB, r16         ; bar LED
    rcall LCD_INIT
    rcall UART_INIT
LOOP:
    rcall UART_RX
    rcall UART_TX          ; phát lại
    out  PORTB, r17
    mov  r20, r17
    ldi  r17, 0x80         ; về đầu dòng 1
    rcall LCD_CMD
    mov  r17, r20
    rcall LCD_DATA
    rjmp LOOP
` + UART + LCD('A') + DELAY, async r => { const T = [...'Q#7z'], o = await recv(r, T, async () => [await r.bar(), r.lcd().join('|'), r.rx]); return [C(3.5, all(T, o, (c, x) => x[0] === c.charCodeAt(0)), 'Bar LED hiện đúng mã ASCII', T.map((c, i) => `${c}: ${b8(o[i][0])}`).join(', ')), C(3.5, all(T, o, (c, x) => x[1].includes(c)), 'LCD hiện ký tự vừa nhận', show(o[3][1])), C(3, all(T, o, (c, x) => x[2] === c), 'Phát lại đúng ký tự', o.map(x => show(x[2])).join(' '))]; });

q(4, 'hex', 'Nhận ký tự, hiện mã hex ASCII', ['Nhận ký tự từ bàn phím máy tính, 9600 bps 8N1.', 'Hiện giá trị nhị phân vừa nhận lên Bar LED.', 'Hiện mã hex ASCII lên 2 LED 7 đoạn hàng chục và hàng đơn vị, ví dụ K hiện 4b.'], ['UART (J85)', 'Bar LED (J37)', 'LED 7 đoạn (J34, J82)'], [...S7('J5'), ...U0, 'J7>J37'], () => F7('A', `    ser  r16
    out  DDRB, r16         ; bar LED
    rcall UART_INIT
    sei
LOOP:
    rcall UART_RX
    out  PORTB, r17
    mov  r16, r17
    andi r16, 0x0F
    sts  BUF, r16          ; 4 bit thấp
    swap r17
    andi r17, 0x0F
    sts  BUF+1, r17        ; 4 bit cao
    rjmp LOOP
` + UART), async r => { const T = [...'A9KoM~'], hx = c => c.charCodeAt(0).toString(16).toUpperCase(), o = await recv(r, T, async c => { const s = await r.seg(); let h = s.trim().toUpperCase(); if (/B$/.test(hx(c))) h = h.replace(/6$/, 'B'); return [await r.bar(), h]; }); return [C(4, all(T, o, (c, x) => x[0] === c.charCodeAt(0)), 'Bar LED hiện đúng mã nhị phân', T.map((c, i) => `${c}: ${b8(o[i][0])}`).join(', ')), C(6, all(T, o, (c, x) => x[1].replace(/^0+(?=..)/, '') === hx(c)), 'LED 7 đoạn hiện đúng mã hex', T.map((c, i) => `${c} (${hx(c)}): ${o[i][1] || 'tắt'}`).join(', '))]; });

q(4, 'vpc', 'Gửi điện áp đo được lên máy tính', ['Đo điện áp của VR1 ở kênh 0 của ADC (0 đến 5 V).', 'Mỗi giây gửi giá trị x,xx (0,00 đến 4,99) lên máy tính, 9600 bps 8N1, xuống dòng sau mỗi lần gửi.', 'Sai số cho phép 0,02 V.'], ['VR1 (J86) nối PA0 (J5)', 'UART (J85)'], [VR, ...U0], () => HEAD() + `    rcall UART_INIT
LOOP:
    ldi  r16, 0
    rcall ADC_READ
    rcall VOLT
    ldi  r17, 13
    rcall UART_TX
    ldi  r17, 10
    rcall UART_TX
    ldi  r21, 4            ; 4 x 250 ms = 1 s
CHO:
    ldi  r16, 250
    rcall DELAY_MS
    dec  r21
    brne CHO
    rjmp LOOP
` + VOLT('UART_TX') + ADC + UART + DELAY, async r => { const o = []; let nl = true, per = 0; for (const v of VRS) { const V = r.vr(v); await r.run(1.2); r.rx = ''; await r.run(3.05); const m = r.rx.match(/\d[.,]\d\d/g) || []; per += m.length; nl = nl && /\d[.,]\d\d[^\r\n]*[\r\n]/.test(r.rx); const s = m[m.length - 1]; o.push([V, s ? +s.replace(',', '.') : NaN]); } const g = volts(o, .021); return [C(2, o.some(e => e[1] === e[1]), 'Máy tính nhận được số dạng x,xx', show(r.rx.slice(0, 20))), C(5, g === 3, 'Đúng điện áp ở cả 3 mức thử', vtxt(o)), C(2, per >= 8 && per <= 10, 'Mỗi giây gửi một lần', `${per} lần trong 9 s`), C(1, nl, 'Có xuống dòng')]; });

/* ================= Giao tiếp với trang ================= */
const get = id => Q.find(x => x.id === id), make = (id, p) => { const x = get(id); p = p || (x.par ? x.par() : {}); return { id, p, g: x.g, t: say(x.t, p), d: say(x.d, p), need: x.need, w: x.w, sol: () => say(x.sol, p).trim() + '\n' }; };
async function grade(id, p, o, D, prog) { const r = new Rig(o, D, prog), c = await get(id).check(r, p); const s = c.reduce((a, x) => a + (x.ok ? x.p : 0), 0); return { c, score: Math.round(s * 10) / 10, notes: [...r.notes.values()].concat(r.k.diagnose()).slice(0, 5), sim: r.cpu.cyc / r.cpu.hz }; }
root.EXAM = { G, list: Q.map(x => ({ id: x.id, g: x.g, t: x.par ? { xung: 'Tạo xung tần số f, duty d', s4: 'Hiện một số lên 4 LED 7 đoạn', r7: 'Hiện giá trị của R7', giua: 'Hiện chữ ra giữa LCD' }[x.id] : x.t })), make, grade, Rig }; if (typeof module !== 'undefined') module.exports = root.EXAM;
})(typeof window !== 'undefined' ? window : globalThis);
