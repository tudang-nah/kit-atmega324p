/* Vẽ kit: lớp SVG tĩnh (mạch in, linh kiện), lớp canvas (đèn, màn hình), lớp dây; và vị trí các nút bấm. */
(function (root) {
'use strict';
const { HEADERS, PINS } = root.KIT;
const VB = [40, 0, 1290, 816];
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const R = (x, y, w, h, f, o = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${f}" ${o}/>`;
const C = (x, y, r, f, o = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" ${o}/>`;
const T = (x, y, s, z = 8, o = '') => `<text x="${x}" y="${y}" font-size="${z}" ${o}>${esc(s)}</text>`;
const V = (x, y, s, z = 7) => `<text transform="translate(${x} ${y}) rotate(-90)" font-size="${z}">${esc(s)}</text>`;
const mid = 'text-anchor="middle"', end = 'text-anchor="end"';

/* Các điều khiển trên kit */
const CTRL = [];
[[349, 7], [397, 6], [446, 5], [494, 4]].forEach(([x, n]) => { CTRL.push({ k: 'sw', id: 'SW' + n, x, y: 733, r: 15 }); CTRL.push({ k: 'sw', id: 'SW' + (n - 4), x, y: 779, r: 15 }); });
[599, 644, 688, 733].forEach((x, c) => [768, 722, 677, 632].forEach((y, r) => CTRL.push({ k: 'sw', id: 'K' + (r * 4 + c), x, y, r: 14, n: `M_SW${r * 4 + c} (R${r}, C${c})` })));
for (let i = 0; i < 8; i++) CTRL.push({ k: 'dip', id: i, x: 416 - i * 9.4, y: 614, w: 9.2, h: 30, n: `DIP ${i}` });
CTRL.push({ k: 'reset', id: 'RESET', x: 970, y: 551, r: 17, n: 'RESET (SW26)' }, { k: 'power', id: 'PWR', x: 241, y: 53, r: 31, n: 'Công tắc nguồn SW27' });
const JMP = [['J65', 863, 76, 'nguồn LCD'], ['J66', 421, 89, 'nguồn LED 7 đoạn'], ['J67', 836, 592, 'nguồn LED ma trận'], ['J68', 863, 260, 'nguồn TFT'], ['J69', 369, 318, 'nguồn motor']];
JMP.forEach(([id, x, y, n]) => CTRL.push({ k: 'jmp', id, x, y, w: 26, h: 16, n: `Jumper ${id}: ${n}` }));
CTRL.push({ k: 'touch', id: 'TP', x: 1054, y: 320, w: 220, h: 164, n: 'Màn cảm ứng TFT (nhấn để chạm)' });
CTRL.push({ k: 'j3', id: 'J3', x: 182, y: 198, w: 30, h: 16, n: 'Jumper J3: chọn VREF' }, { k: 'pot', id: 'vr1', x: 1186, y: 590, r: 34, n: 'VR1' }, { k: 'pot', id: 'vr2', x: 1186, y: 698, r: 34, n: 'VR2' }, { k: 'pot', id: 'vadj', x: 117, y: 200, r: 11, n: 'R7: chỉnh VADJ' });

function chip(x, y, w, h, n, v) {
  let s = ''; const L = v ? h : w, k = Math.max(2, Math.floor(L / 9)); for (let i = 0; i < k; i++) { const p = (i + 0.5) * L / k; s += v ? R(x - 3, y + p - 1.6, w + 6, 3.2, '#c9cdd1') : R(x + p - 1.6, y - 3, 3.2, h + 6, '#c9cdd1'); }
  return s + R(x, y, w, h, '#26282b', 'rx="1.5"') + R(x, y, w, 1.5, '#4a4d52') + (n ? (v ? `<text transform="translate(${x + w / 2 + 2.5} ${y + h / 2}) rotate(-90)" font-size="7" ${mid} fill="#9ea3a9">${n}</text>` : T(x + w / 2, y + h / 2 + 2.5, n, 7, mid + ' fill="#9ea3a9"')) : '');
}
const smd = (x, y, v) => v ? R(x - 3, y - 5, 6, 10, '#d9d3c4') + R(x - 3, y - 3, 6, 6, '#7b5b3f') : R(x - 5, y - 3, 10, 6, '#d9d3c4') + R(x - 3, y - 3, 6, 6, '#7b5b3f');
const cap = (x, y, r) => R(x - r, y - r, 2 * r, 2 * r, '#23262a', 'rx="4"') + C(x, y, r - 1, '#d8dbdf') + `<path d="M${x - r + 5} ${y - r * .45}a${r - 1} ${r - 1} 0 0 1 ${2 * r - 10} 0z" fill="#33363b"/>`;
const tag = (n, x, y) => R(x, y, 17, 17, '#f2f6fb') + T(x + 8.5, y + 13.3, n, 13, mid + ' fill="#1b5290" font-weight="700"');

function header(h) {
  const P = h.nodes.map((_, i) => ({ x: h.x + (h.dx || 0) * i, y: h.y + (h.dy || 0) * i })), vert = !!h.dy; let s = '';
  if (h.one === 2) { const p = P[0], g = h.nodes[0] === 'GND'; return C(p.x, p.y, 10, '#17191c') + C(p.x, p.y, 8, g ? '#2b2e33' : '#c5231b') + C(p.x, p.y, 3.4, '#e4c15a') + T(p.x - 13, p.y - 5, h.id, 7, end); }
  const x0 = Math.min(...P.map(p => p.x)), x1 = Math.max(...P.map(p => p.x)), y0 = Math.min(...P.map(p => p.y)), y1 = Math.max(...P.map(p => p.y));
  if (h.one) { const p = P[0]; s += R(p.x - 9, p.y - 5, 18, 10, '#1b1d20'); }
  else { const mx = vert ? 12.5 : 11, my = vert ? 11 : 12.5; s += R(x0 - mx, y0 - my, x1 - x0 + 2 * mx, y1 - y0 + 2 * my, '#17191c', 'rx="1.5" stroke="#3b3f45"'); const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2; s += vert ? R(x0 - mx, cy - 7, 3, 14, '#2c2f34') : R(cx - 7, y1 + my - 3, 14, 3, '#2c2f34');
    const p = P[0]; s += vert ? `<path d="M${p.x - mx - 1.5} ${p.y}l-5 -3.4v6.8z" fill="#f2f6fb"/>` : h.id === 'J53' ? '' : `<path d="M${p.x} ${p.y - my - 1.5}l-3 -5h6z" fill="#f2f6fb"/>`; }
  P.forEach((p, i) => {
    s += h.one ? C(p.x, p.y, 3.4, '#e2bd57') : vert ? C(p.x - 5, p.y, 2.7, '#e2bd57') + C(p.x + 5, p.y, 2.7, '#e2bd57') : C(p.x, p.y - 5, 2.7, '#e2bd57') + C(p.x, p.y + 5, 2.7, '#e2bd57');
    const n = h.names[i]; if (h.one) return;
    if (h.id === 'J5' || h.id === 'J6' || h.id === 'J7' || h.id === 'J8') s += T(p.x - 21.5, p.y + 3, n, 8.2, end) + T(p.x + 16, p.y + 3, h.alt[i], 7.2);
    else if (h.id === 'J56') s += T(p.x - 21.5, p.y + 2.6, n, 6.5, end); else if (vert) s += T(p.x + 15, p.y + 2.8, n.replace(/^(LCD|ADC|UART)_/, ''), 7.4);
    else if (h.id === 'J37' || h.id === 'J41') s += T(p.x, p.y + 23, i, 8.4, mid); else if (h.id === 'J55' || h.id === 'J21' || h.id === 'J23') s += ''; else if (h.id === 'J53') s += T(p.x, p.y - 15, n, 7.4, mid);
    else if (h.id === 'J13') s += T(p.x, p.y + 19.6, { LATCH: 'LAT', '/CLR': 'CLR' }[n] || n, 6, mid); else s += `<text transform="translate(${p.x + 2.6} ${p.y + 16}) rotate(-90)" font-size="7" ${end}>${esc(n)}</text>`;
  });
  const L = { J5: [746, 262], J7: [445, 262], J6: [764, 399], J8: [424, 399], J33: [866, 205], J24: [866, 414], J79: [866, 520], J56: [1100, 444], J28: [320, 232], J57: [334, 84], J13: [357, 404], J36: [370, 474], J37: [318, 550], J41: [434, 550], J12: [318, 666], J16: [434, 666], J55: [556, 550], J17: [711, 550], J34: [391.5, 230], J82: [523.5, 230], J81: [749, 138], J80: [751, 234], J15: [779, 665], J38: [779, 799], J86: [1045, 650], J85: [214, 461], J77: [157, 526], J74: [947, 771], J75: [348, 353], J83: [467, 625], J84: [467, 669] }[h.id];
  if (L) s += T(L[0], L[1], h.id === 'J86' ? 'J86 (J18)' : h.id, 7, mid); if (h.id === 'J83' || h.id === 'J84') s += T(p0(P).x, p0(P).y + 13, h.names[0], 6.6, mid); return s;
}
const p0 = P => P[0];

function staticSvg() {
  const ln = d => `<path d="${d}" fill="none" stroke="#dfe9f5" stroke-width="1.5"/>`; let s = '';
  s += `<defs><linearGradient id="gpcb" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2566ab"/><stop offset="1" stop-color="#194f8d"/></linearGradient><linearGradient id="lcdg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2d7a3b"/><stop offset="1" stop-color="#1f5d2c"/></linearGradient></defs>`;
  s += R(96, 40, 1146, 772, 'rgba(0,0,0,.28)', 'rx="8"') + R(92, 32, 1146, 774, 'url(#gpcb)', 'rx="7"');
  // đường mạch mờ
  let tr = ''; for (let i = 0; i < 8; i++) { const y = 277 + i * 11.6, z = 414 + i * 11.6; tr += `M505 ${y}L520 ${305 + i * 9}M694 ${y}L672 ${305 + i * 9}M505 ${z}L520 ${383 + i * 9}M694 ${z}L672 ${383 + i * 9}`; } s += `<path d="${tr}" stroke="#4d8bcb" stroke-width="1.6" fill="none" opacity=".55"/>`;
  s += ln('M384 34V248M384 73H698M541 34V73M698 34V248M698 150H844M844 34V526M384 248H844M94 218H384M94 374H384M384 248V526M245 374V526M94 498H208M208 498V804M245 526H208M208 526H756M844 208H1236M844 420H1236M1056 420V548M844 526H1056M1020 548H1236M326 526V804M208 646H454M454 526V708M454 708H563M563 526V804M756 526V804M756 577H1020M1020 548V804M1118 548V736M1118 656H1236M936 736H1236M936 736V804M1100 736V804M1236 736V548M94 580H208');
  [[106, 45], [833, 49], [1224, 45], [344, 172], [596, 243], [372, 347], [821, 345], [1224, 425], [225, 513], [767, 563], [1039, 538], [586, 587], [326, 620], [808, 793], [1224, 792], [108, 793], [540, 789]].forEach(([x, y]) => { s += C(x, y, 9, '#eef2f6') + C(x, y, 6.6, '#5d6a78'); });
  const sec = [['01', 96, 57], ['24', 386, 36], ['25', 543, 36], ['20', 700, 36], ['19', 846, 36], ['22', 386, 77], ['21', 700, 158], ['18', 846, 210], ['03', 96, 221], ['02', 386, 251], ['04', 137, 376], ['07', 247, 376], ['05', 96, 501], ['06', 96, 583], ['08', 210, 529], ['10', 328, 529], ['12', 456, 529], ['13', 565, 529], ['09', 210, 649], ['11', 328, 649], ['14', 758, 580], ['17', 846, 422], ['16', 1058, 422], ['15', 1022, 551]]; sec.forEach(a => { s += tag(...a); });
  const big = (x, y, t, z = 13.5) => T(x, y, t, z, 'font-weight="600"');
  s += big(276, 213, 'POWER SUPPLY') + big(386, 70, 'ISP') + big(543, 70, 'JTAG') + big(700, 70, 'SDCARD') + big(866, 50, 'LCD') + big(512, 88, 'LED7SEG') + big(700, 192, 'EEPROM', 12) + big(866, 225, 'TFT LCD', 12) + big(116, 235, 'DC MOTOR w ENCODER', 12.5) + big(405.5, 264, 'MCU', 11) + big(176, 391, 'RS232') + big(250, 523, 'SHIFT REGISTER', 9.5) + big(117, 515, 'BUZZER') + big(117, 597, 'EXPANSION') + big(231, 543, 'BARLED', 12) + big(349, 543, 'DIP SWITCH', 12) + big(477, 543, 'AND', 12) + big(586, 543, 'KEYPAD 4x4') + big(231, 663, 'LED', 12) + big(349, 663, 'SWITCH', 12) + big(866, 437, 'RTC') + big(1078, 545, 'TEST STATION', 11) + big(1024, 588, 'SENSORS', 12) + big(912, 594, 'LED MATRIX') + big(840, 550, 'RESET') + big(836, 566, 'BUTTON');
  s += T(596, 270, 'MICROCONTROLLER DEVELOPMENT BOARD', 11.4, mid + ' font-weight="700"') + T(596, 284, 'Version 2.0.0', 7.5, mid) + T(596, 507, 'HO CHI MINH CITY UNIVERSITY OF TECHNOLOGY', 8.6, mid + ' font-weight="600"') + T(596, 518, 'DEPARTMENT OF ELECTRONICS ENGINEERING', 8.6, mid + ' font-weight="600"');
  s += T(419, 382, 'PORT B', 13) + T(419, 399, '', 13) + T(720, 382, 'PORT A', 13) + T(462, 399, 'PORT D', 13) + T(690, 399, 'PORT C', 13);
  // nguồn
  s += R(124, 8, 38, 42, '#3aa657', 'rx="2"') + R(129, 14, 12, 12, '#2b7c41') + R(145, 14, 12, 12, '#2b7c41') + C(135, 38, 4, '#c9cdd1') + C(151, 38, 4, '#c9cdd1') + R(168, 10, 36, 54, '#1d1f22', 'rx="3"') + R(174, 4, 24, 8, '#101113') + cap(114, 108, 25) + cap(166, 108, 25) + cap(277, 115, 24) + R(207, 105, 34, 34, '#2b2e33') + R(207, 100, 34, 6, '#c9cdd1') + T(224, 126, 'LM2596', 6.4, mid + ' fill="#9ea3a9"') + R(142, 144, 30, 32, '#2b2e33') + R(172, 144, 7, 32, '#c9cdd1') + R(230, 172, 42, 24, '#b56d2c') + R(238, 172, 26, 24, '#50565e') + C(251, 184, 8, '#8c939b');
  s += T(286, 68, 'VIN', 9) + T(336, 68, '5V', 9) + T(182, 213, 'VREF', 6.4, mid) + T(131, 203, 'R7', 7) + T(154, 201, 'J3', 7);
  // header ISP/JTAG
  for (let i = 0; i < 8; i++) s += C(433 + i * 9, 47, 3, '#dfe6ec') + C(433 + i * 9, 47, 1.5, '#6d5a2a') + C(590 + i * 9, 47, 3, '#dfe6ec') + C(590 + i * 9, 47, 1.5, '#6d5a2a'); s += T(502, 50, 'J9', 7.4) + T(660, 50, 'J10', 7.4);
  // LED 7 đoạn
  s += chip(403, 122, 88, 28, '74HC573') + chip(403, 163, 88, 28, '74HC573') + R(510, 92, 180, 70, '#d9dce0', 'rx="2"') + R(512, 94, 176, 66, '#24272b'); ['LED3', 'LED2', 'LED1', 'LED0'].forEach((n, i) => { s += T(534 + i * 44, 171, n, 7, mid); }); for (let i = 0; i < 4; i++) s += R(522 + i * 44, 180, 9, 8, '#26282b') + smd(541 + i * 44, 184, 1) + smd(550 + i * 44, 184, 1);
  // SD, EEPROM
  s += R(761, 28, 50, 50, '#a8adb3', 'rx="2"') + R(766, 32, 40, 30, '#c9a25a') + chip(771, 162, 32, 26, '25AA');
  // LCD, TFT
  s += R(906, 58, 308, 144, 'url(#lcdg)', 'rx="3"') + R(918, 78, 284, 104, '#1a1c1f', 'rx="4"') + R(932, 92, 256, 76, '#93a62b', 'rx="2"'); for (let i = 0; i < 16; i++) s += C(944 + i * 7.6, 66, 2.3, '#e2d9b0'); [[913, 65], [1207, 65], [913, 195], [1207, 195]].forEach(([x, y]) => { s += C(x, y, 4, '#d8c98a') + C(x, y, 2.2, '#14441f'); });
  s += R(904, 228, 312, 184, '#c3201c', 'rx="3"') + R(930, 234, 256, 172, '#e4e7ea', 'rx="2"') + R(944, 238, 220, 164, '#0c0d10'); for (let i = 0; i < 14; i++) s += C(1205, 246 + i * 11.4, 2.4, '#e2bd57');
  // motor driver
  s += R(88, 246, 24, 108, '#3aa657', 'rx="2"'); for (let i = 0; i < 8; i++) s += C(100, 254 + i * 13, 4, '#246b38'); s += cap(156, 257, 19) + R(230, 272, 16, 72, '#c9cdd1') + R(238, 272, 20, 72, '#26282b') + T(248, 356, 'L298N', 7, mid) + R(140, 302, 34, 13, '#26282b') + smd(146, 332) + smd(172, 332) + smd(146, 350) + smd(172, 350) + smd(300, 256) + smd(300, 268) + smd(300, 280) + smd(300, 292);
  // RS232
  s += R(76, 380, 50, 108, '#4b4f55', 'rx="3"') + R(48, 398, 30, 72, '#b9bec4', 'rx="5"') + R(56, 406, 22, 56, '#17191c', 'rx="4"'); for (let i = 0; i < 5; i++) s += C(64, 414 + i * 10, 2, '#e2bd57'); for (let i = 0; i < 4; i++) s += C(71, 419 + i * 10, 2, '#e2bd57'); s += chip(158, 413, 27, 70, 'MAX232', 1) + T(150, 407, 'U18', 7) + smd(200, 426) + smd(200, 435) + smd(200, 444) + smd(200, 453);
  s += chip(283, 432, 70, 29, '74HC595') + T(359, 440, 'U9', 7);
  // buzzer, expansion
  s += C(117, 553, 21, '#1b1d20') + C(117, 553, 17, '#26292d') + C(117, 553, 3.4, '#07080a') + R(103, 648, 90, 92, '#2b67a5', 'stroke="#dfe9f5"') + R(124, 668, 48, 52, '#26282b', 'rx="2"'); s += T(116, 610, 'J23', 7, mid) + T(198, 610, 'X11', 6, mid) + T(116, 748, 'J21', 7, mid) + T(196, 748, 'X10', 6, mid) + T(150, 787, 'module ngoài', 7, mid);
  // bar LED, DIP, LED
  s += R(215, 600, 100, 34, '#e9e9e4', 'rx="2"'); s += R(340, 597, 86, 35, '#c5231b', 'rx="2"') + T(346, 604, 'ON', 5.6, 'fill="#fff"'); for (let i = 0; i < 8; i++) s += R(416 - i * 9.4 - 3.2, 606, 6.4, 20, '#7e120d');
  s += chip(231, 726, 74, 22, 'ULN2803'); ['LED_1', 'LED_0', 'RGB_1', 'RGB_0'].forEach((n, i) => { s += T(231 + i * 23, 803, n, 5.8, mid); });
  // AND
  s += chip(490, 630, 58, 26, '74HC08') + chip(490, 674, 58, 26, '74HC08') + T(472, 566 - 16, '', 7);
  // nút
  CTRL.filter(c => c.k === 'sw').forEach(c => { const z = c.id[0] === 'S'; s += R(c.x - 13, c.y - 12, 26, 24, '#c9cdd1', 'rx="2"') + R(c.x - 10, c.y - 10, 20, 20, '#2b2e33', 'rx="2"') + (z ? T(c.x, c.y + 24, c.id, 11, mid) : T(c.x, c.y - 15, 'M_SW' + c.id.slice(1), 6.6, mid)); });
  [599, 644, 688, 733].forEach((x, i) => { s += T(x, 795, 'C' + i, 13, mid); }); [768, 722, 677, 632].forEach((y, i) => { s += T(573, y + 5, 'R' + i, 12, mid); });
  s += R(946, 528, 48, 46, '#17191c', 'rx="2"') + smd(925, 540) + smd(925, 551) + smd(925, 562);
  // MCU module
  s += R(520, 294, 152, 160, '#2b74bd', 'rx="3" stroke="#0f3d70"'); for (let i = 0; i < 11; i++) { s += C(551 + i * 9, 301, 2, '#e2bd57') + C(551 + i * 9, 308, 2, '#e2bd57') + C(551 + i * 9, 447, 2, '#e2bd57') + C(551 + i * 9, 440, 2, '#e2bd57') + C(527, 329 + i * 9, 2, '#e2bd57') + C(534, 329 + i * 9, 2, '#e2bd57') + C(665, 329 + i * 9, 2, '#e2bd57') + C(658, 329 + i * 9, 2, '#e2bd57'); }
  for (let i = 0; i < 11; i++) s += R(570 + i * 5.2, 343, 2.4, 62, '#c9cdd1') + R(565.5, 347.6 + i * 5.2, 62, 2.4, '#c9cdd1'); s += R(569, 347, 55, 55, '#1f2124', 'rx="1.5"') + C(575, 353, 2, '#50565e') + T(596.5, 372, 'ATMEGA', 7.2, mid + ' fill="#b9bec4"') + T(596.5, 382, '324PA-AU', 7.2, mid + ' fill="#b9bec4"') + R(543, 356, 14, 36, '#c9cdd1', 'rx="7"') + T(551, 404, '8 MHz', 6.6, mid) + smd(640, 356, 1) + smd(640, 392, 1);
  // RTC, sensor
  s += chip(947, 474, 20, 18, '') + R(905, 473, 24, 8, '#c9cdd1', 'rx="4"') + C(1018, 487, 27, '#d8c07a') + C(1018, 487, 22, '#e9dca8') + T(1018, 490, 'CR1220', 7, mid + ' fill="#5b4a1c"') + R(986, 478, 10, 18, '#c79a3b') + R(1040, 478, 10, 18, '#c79a3b') + T(1018, 523, 'BT1', 7, mid);
  s += ln('M1113 459L1132 442H1148M1113 471H1134L1140 469H1148M1113 483L1132 495H1148M1113 495L1132 521H1148M1168 442H1206M1168 469H1206M1168 495H1206M1168 521H1206') + T(1186, 456, 'TEST1', 7) + T(1186, 509, 'TEST2', 7) + T(1186, 482, 'GND', 7) + T(1186, 534, 'GND', 7);
  s += chip(822, 614, 24, 70, '595', 1) + chip(822, 706, 24, 76, 'ULN2803', 1) + R(890, 604, 122, 122, '#26282b', 'rx="2"') + T(950, 738, '', 7);
  s += T(977, 749, '1-WIRE', 7, mid) + T(977, 758, 'DS18B20', 7, mid) + T(1061, 749, 'PHOTO SEN', 7, mid) + T(1061, 758, 'PT334-6B', 7, mid) + T(1142, 749, 'TEMP SEN', 7, mid) + T(1142, 758, 'MCP9701', 7, mid) + R(992, 768, 22, 18, '#eceef0', 'rx="2"') + R(1062, 768, 22, 18, '#eceef0', 'rx="2"') + C(1073, 777, 5, '#24272b') + R(1134, 768, 22, 18, '#eceef0', 'rx="2"') + `<path d="M1137 770h16v8a8 8 0 0 1 -16 0z" fill="#1b1d20"/>` + `<path d="M992 770h20v6a10 8 0 0 1 -20 0z" fill="#1b1d20"/>` + smd(1036, 777) + smd(1116, 777);
  // chiết áp
  [[590, 'VR1'], [698, 'VR2']].forEach(([y, n]) => { s += R(1146, y - 38, 86, 76, '#1f6fc4', 'rx="4"') + R(1232, y - 9, 40, 18, '#aab0b7') + R(1262, y - 26, 58, 52, '#1b1d20', 'rx="5" stroke="#6b7178" stroke-width="1"') + R(1268, y - 26, 3, 52, '#33373c') + R(1276, y - 26, 3, 52, '#33373c') + R(1284, y - 26, 3, 52, '#33373c') + T(1121.5, y + 3, n, 10.5, ''); });
  HEADERS.forEach(h => { s += header(h); });
  return `<svg viewBox="${VB.join(' ')}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" class="pcb"><g font-family="'JetBrains Mono',ui-monospace,monospace" fill="#eef5fd">${s}</g></svg>`;
}

/* ---------- Lớp động ---------- */
const SEGP = [[[2, 0], [18, 0], [15, 3], [5, 3]], [[19, 1], [19, 16], [16, 14], [16, 4]], [[19, 18], [19, 33], [16, 30], [16, 20]], [[2, 34], [18, 34], [15, 31], [5, 31]], [[1, 18], [4, 20], [4, 30], [1, 33]], [[1, 1], [4, 4], [4, 14], [1, 16]], [[3, 17], [5, 15.3], [15, 15.3], [17, 17], [15, 18.7], [5, 18.7]]];
class View {
  constructor(cv, kit) { this.cv = cv; this.g = cv.getContext('2d'); this.k = kit; this.lv = -1; this.lc = document.createElement('canvas'); this.lc.width = 16 * 6 * 4 + 4; this.lc.height = 2 * 9 * 4 + 4; this.tc = document.createElement('canvas'); this.tc.width = 240; this.tc.height = 320; this.tv = -1; this.show = false; this.hot = null; }
  size(w) { const d = Math.min(2.5, window.devicePixelRatio || 1), W = Math.min(3200, Math.round(w * d)); if (this.cv.width !== W) { this.cv.width = W; this.cv.height = Math.round(W * VB[3] / VB[2]); } }
  lcdDraw() {
    const L = this.k.lcd, g = this.lc.getContext('2d'), blink = L.D && (L.C || L.B), ph = Math.floor(performance.now() / 410) & 1; if (this.lv === L.ver && !blink && this.lpw === L.pw) return; this.lv = L.ver; this.lpw = L.pw; const W = this.lc.width, H = this.lc.height; g.fillStyle = L.pw ? '#b9d433' : '#7d8c2c'; g.fillRect(0, 0, W, H); if (!L.pw) return;
    for (let r = 0; r < 2; r++) { const row = L.row(r); for (let c = 0; c < 16; c++) {
      const X = 4 + c * 24, Y = 4 + r * 36, ch = row[c], raw = !L.N; let f = null; if (!raw && L.D) { if (ch < 16) { f = null; const o = (ch & 7) * 8; for (let y = 0; y < 8; y++) for (let x = 0; x < 5; x++) { g.fillStyle = (L.cg[o + y] >> (4 - x)) & 1 ? '#1d2a10' : '#afca30'; g.fillRect(X + x * 4, Y + y * 4, 3.6, 3.6); } } else f = root.FONTX[ch] || root.FONT57[ch - 32] || [0, 0, 0, 0, 0]; } else f = [0, 0, 0, 0, 0];
      if (f) for (let x = 0; x < 5; x++) for (let y = 0; y < 8; y++) { const on = raw ? r === 0 : (f[x] >> y) & 1; g.fillStyle = on ? (raw ? '#4a5c1c' : '#1d2a10') : '#afca30'; g.fillRect(X + x * 4, Y + y * 4, 3.6, 3.6); }
      if (blink && !raw) { const a = ((L.ac & 63) - L.shift + 40) % 40; if (a === c && (L.ac >> 6) === r) { g.fillStyle = '#1d2a10'; if (L.C) g.fillRect(X, Y + 28, 19.6, 3.6); if (L.B && ph) g.fillRect(X, Y, 19.6, 31.6); } } } }
  }
  tftDraw() { const t = this.k.tft; if (this.tv === t.ver) return; this.tv = t.ver; const g = this.tc.getContext('2d'), im = g.createImageData(240, 320), d = im.data, p = t.px; for (let i = 0; i < p.length; i++) { const v = p[i]; d[i * 4] = (v >> 8) & 248; d[i * 4 + 1] = (v >> 3) & 252; d[i * 4 + 2] = (v << 3) & 248; d[i * 4 + 3] = 255; } g.putImageData(im, 0, 0); }
  draw(st) {
    const { g, k, cv } = this, s = cv.width / VB[2]; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height); g.setTransform(s, 0, 0, s, -VB[0] * s, -VB[1] * s);
    const dot = (x, y, r, col, v) => { if (v < 0.02) return; const a = Math.min(1, Math.sqrt(v) * 1.05); g.globalAlpha = a * 0.35; g.fillStyle = col; g.beginPath(); g.arc(x, y, r * 2.1, 0, 7); g.fill(); g.globalAlpha = a; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.globalAlpha = 1; };
    const P = k.power, J = k.jmp;
    // công tắc nguồn
    g.fillStyle = '#141517'; g.beginPath(); g.arc(241, 53, 32, 0, 7); g.fill(); g.fillStyle = P ? '#e8281e' : '#8e1812'; g.beginPath(); g.arc(241, 53, 25, 0, 7); g.fill(); g.fillStyle = P ? '#ff6a55' : '#a4251c'; g.beginPath(); g.ellipse(241, P ? 46 : 60, 17, 13, 0, 0, 7); g.fill(); g.fillStyle = '#fff'; g.font = '700 13px sans-serif'; g.textAlign = 'center'; g.fillText('I', 241, 48); g.fillText('O', 241, 69);
    g.fillStyle = '#5d1a16'; [[294, 54], [341, 54], [451, 80], [928, 48], [868, 293], [868, 592], [206, 251]].forEach(([x, y]) => g.fillRect(x - 5, y - 3, 10, 6)); if (P) { dot(294, 54, 3.4, '#ff3b30', 1); dot(341, 54, 3.4, '#ff3b30', 1); dot(206, 251, 3.4, '#ff3b30', 1); dot(596, 418, 3, '#58a6ff', 1); if (J.J66) dot(451, 80, 3.4, '#ff3b30', 1); if (J.J65) dot(928, 48, 3.4, '#ff3b30', 1); if (J.J68) dot(868, 293, 3.4, '#ff3b30', 1); if (J.J67) dot(868, 592, 3.4, '#ff3b30', 1); }
    // jumper
    JMP.forEach(([id, x, y]) => { g.fillStyle = '#17191c'; g.fillRect(x - 13, y - 5, 26, 10); g.fillStyle = '#e2bd57'; for (const q of [-8, 0, 8]) g.fillRect(x + q - 1.6, y - 1.6, 3.2, 3.2); g.fillStyle = '#ffc61a'; g.fillRect(J[id] ? x - 3.5 : x - 12, y - 6.5, 15.5, 13); g.fillStyle = '#eef5fd'; g.font = '6.4px monospace'; g.fillText('OFF', x - 8, y - 9); g.fillText('ON', x + 9, y - 9); g.fillText(id, x, y + 14); });
    g.fillStyle = '#17191c'; g.fillRect(168, 193, 28, 10); g.fillStyle = '#e2bd57'; for (const q of [-8, 0, 8]) g.fillRect(182 + q - 1.6, 196.4, 3.2, 3.2); if (J.J3 !== 'OFF') { g.fillStyle = '#ffc61a'; g.fillRect(J.J3 === '5V' ? 178.5 : 170, 191.5, 15.5, 13); } g.fillStyle = '#eef5fd'; g.fillText('ADJ', 173, 190); g.fillText('5V', 191, 190);
    // chiết áp
    for (const c of CTRL) if (c.k === 'pot') { const v = k.env[c.id], a = (-135 + 270 * v) * Math.PI / 180, r = c.r; g.fillStyle = c.id === 'vadj' ? '#2d6fd0' : '#101113'; g.beginPath(); g.arc(c.x, c.y, r, 0, 7); g.fill(); g.strokeStyle = '#3f444a'; g.lineWidth = r > 20 ? 2 : 1; g.stroke(); g.fillStyle = c.id === 'vadj' ? '#e8edf3' : '#25282c'; g.beginPath(); g.arc(c.x, c.y, r * 0.72, 0, 7); g.fill(); g.strokeStyle = c.id === 'vadj' ? '#2d6fd0' : '#fff'; g.lineWidth = r > 20 ? 4 : 2; g.beginPath(); g.moveTo(c.x + Math.sin(a) * r * 0.25, c.y - Math.cos(a) * r * 0.25); g.lineTo(c.x + Math.sin(a) * r * 0.9, c.y - Math.cos(a) * r * 0.9); g.stroke(); }
    // nút, DIP, reset
    for (const c of CTRL) { if (c.k === 'sw' || c.k === 'reset') { const d = c.k === 'reset' ? st.reset : k.pressed.has(c.id); g.fillStyle = d ? '#d8a72c' : '#f1e7c0'; g.beginPath(); g.arc(c.x, c.y + (d ? 1 : 0), c.k === 'reset' ? 11 : d ? 5.6 : 6.6, 0, 7); g.fill(); g.strokeStyle = d ? '#fff' : '#8d8457'; g.lineWidth = 1.2; g.stroke(); } else if (c.k === 'dip') { const on = (k.dip >> c.id) & 1; g.fillStyle = '#fff'; g.fillRect(c.x - 2.6, on ? 607 : 617, 5.2, 8); } }
    // bar LED (0 ở bên phải)
    for (let i = 0; i < 10; i++) { const x = 220 + i * 9.3; g.fillStyle = '#c9c9c0'; g.fillRect(x, 606, 6.4, 22); if (i > 1) { const v = k.bl[9 - i].v; if (v > 0.01) { g.globalAlpha = Math.min(1, Math.sqrt(v)); g.fillStyle = '#ff2a1c'; g.fillRect(x, 606, 6.4, 22); g.globalAlpha *= 0.3; g.fillRect(x - 2, 602, 10.4, 30); g.globalAlpha = 1; } } }
    // LED đơn và RGB
    const base = (x, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, 784, 7.6, 0, 7); g.fill(); g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 1; g.stroke(); }; base(231, '#5a1512'); base(254, '#5a1512'); base(277, '#c9cdd1'); base(300, '#c9cdd1'); dot(231, 784, 7, '#ff3325', k.ld[7].v); dot(254, 784, 7, '#ff3325', k.ld[6].v);
    [[277, 3], [300, 0]].forEach(([x, o]) => { const c = [0, 1, 2].map(i => Math.sqrt(Math.min(1, k.ld[o + i].v))), m = Math.max(...c); if (m > 0.05) dot(x, 784, 7.4, `rgb(${c.map(q => Math.round(255 * q / m)).join()})`, m * m); });
    // LED 7 đoạn: digit 0 bên phải
    for (let d = 0; d < 4; d++) { g.save(); g.translate(523 + (3 - d) * 44, 103); g.transform(1, 0, -0.09, 1, 3, 0); g.scale(1.12, 1.36); for (let i = 0; i < 8; i++) { const v = Math.min(1, k.sg[d * 8 + i].v * 4), a = Math.sqrt(v); g.fillStyle = a > 0.03 ? `rgba(255,${Math.round(40 + 30 * a)},${Math.round(30 * a)},${0.12 + 0.88 * a})` : '#3a3d42'; g.beginPath(); if (i < 7) SEGP[i].forEach(([x, y], n) => n ? g.lineTo(x, y) : g.moveTo(x, y)); else g.arc(24, 33, 2.2, 0, 7); g.closePath(); g.fill(); } g.restore(); }
    // ma trận: COL_7 bên trái, ROW_0 trên cùng
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) { const x = 901 + (7 - c) * 14.3, y = 615 + r * 14.3, v = Math.min(1, k.mx[r * 8 + c].v * 8), a = Math.sqrt(v); g.fillStyle = '#e2e4e6'; g.beginPath(); g.arc(x, y, 5.6, 0, 7); g.fill(); if (a > 0.03) { g.globalAlpha = a; g.fillStyle = '#ff2618'; g.beginPath(); g.arc(x, y, 5.8, 0, 7); g.fill(); g.globalAlpha = 1; } }
    this.lcdDraw(); g.imageSmoothingEnabled = true; g.drawImage(this.lc, 936, 96, 248, 68); if (P && J.J68) { this.tftDraw(); const t = k.tft; g.save(); g.translate(944, 402); g.rotate(-Math.PI / 2); if (t.on && !t.sl) g.drawImage(this.tc, 0, 0, 164, 220); else { g.fillStyle = '#d5dbe2'; g.fillRect(0, 0, 164, 220); } g.restore(); }
    if (P && J.J68 && k.touch.p) { const [tx, ty] = k.touch.p, X = 944 + ty / 319 * 220, Y = 402 - tx / 239 * 164; g.strokeStyle = '#ff9d1a'; g.lineWidth = 2; g.beginPath(); g.arc(X, Y, 8, 0, 7); g.stroke(); }
    // mức logic trên chân
    if (this.show) for (const p of PINS.values()) { if (p.h.one === 2) continue; const n = k.net.get(p.node); if (!n || p.node[0] === 'N') continue; const c = n.f ? '#aab0b7' : n.an ? '#ffc61a' : n.l ? '#ff4133' : '#4fd0ff'; g.fillStyle = c; const v = p.h.dy, q = p.h.one ? 0 : 5; g.beginPath(); g.arc(p.x - (v ? q : 0), p.y - (v ? 0 : q), 3.3, 0, 7); g.arc(p.x + (v ? q : 0), p.y + (v ? 0 : q), 3.3, 0, 7); g.fill(); }
  }
}

/* ---------- Dây ---------- */
const COLORS = ['#e23b2e', '#f08a1c', '#f2cf2b', '#3aa657', '#2fa7e0', '#7b5bd6', '#e8e8e8', '#8a5a33', '#e36aa8', '#14b8a6'];
function geo(a, b, k = 0) { // đường cong một sợi dây, võng xuống
  const A = PINS.get(a), B = PINS.get(b), off = p => p.h.one ? [0, 0] : p.h.dy ? [5, 0] : [0, 5], [ox, oy] = off(A), [qx, qy] = off(B); let x1 = A.x, y1 = A.y, x2 = B.x, y2 = B.y; const s = x2 >= x1 ? 1 : -1; if (A.h.dy) x1 += ox * s; else y1 += oy * (y2 > y1 ? 1 : -1); if (B.h.dy) x2 -= qx * s; else y2 += qy * (y1 > y2 ? 1 : -1);
  const d = Math.hypot(x2 - x1, y2 - y1), sag = 14 + d * 0.16 + (k % 8) * 3; const c1 = [x1 + (x2 - x1) * 0.25, y1 + (y2 - y1) * 0.12 + sag], c2 = [x1 + (x2 - x1) * 0.75, y1 + (y2 - y1) * 0.88 + sag]; return [[x1, y1], c1, c2, [x2, y2]];
}
const path = g => `M${g[0].map(r1)}C${g[1].map(r1)} ${g[2].map(r1)} ${g[3].map(r1)}`, r1 = v => Math.round(v * 10) / 10;
const pt = (g, t) => { const u = 1 - t, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t; return [a * g[0][0] + b * g[1][0] + c * g[2][0] + d * g[3][0], a * g[0][1] + b * g[1][1] + c * g[2][1] + d * g[3][1]]; };
const PROBE = { ch1: ['#ffd21f', 'CH1', 1262, 440], ch2: ['#35b6ff', 'CH2', 1290, 500], red: ['#ff3b30', 'VOM+', 1262, 300], blk: ['#111315', 'COM', 1292, 340] };
function wiresSvg(kit, sel, vis) {
  let s = ''; kit.wires.forEach((w, i) => { const d = path(geo(w.a, w.b, i)); s += `<path d="${d}" stroke="rgba(0,0,0,.38)" stroke-width="5"/><path d="${d}" stroke="${w.c}" stroke-width="3.2"/>` + (w === sel ? `<path d="${d}" stroke="#fff" stroke-width="1.2" stroke-dasharray="6 5"/>` : ''); const A = PINS.get(w.a), B = PINS.get(w.b); for (const [x, y] of [geo(w.a, w.b, i)[0], geo(w.a, w.b, i)[3]]) s += `<circle cx="${x}" cy="${y}" r="3.8" fill="#17191c" stroke="${w.c}" stroke-width="1.6"/>`; void A; void B; });
  for (const [id, [c, n, X, Y]] of Object.entries(PROBE)) { const p = kit.pr[id]; if (!p.pin || !vis[id]) continue; const q = PINS.get(p.pin), d = `M${q.x} ${q.y}C${q.x + 40} ${q.y - 60} ${X - 60} ${Y - 60} ${X} ${Y}`; s += `<path d="${d}" stroke="rgba(0,0,0,.4)" stroke-width="5.4"/><path d="${d}" stroke="${id[0] === 'c' ? '#2a2d31' : c}" stroke-width="3.6"/><circle cx="${q.x}" cy="${q.y}" r="5.6" fill="${c}" stroke="#111" stroke-width="1.4"/><g transform="translate(${X} ${Y})"><rect x="-4" y="-9" width="38" height="18" rx="4" fill="${c}" stroke="#111"/><text x="15" y="4.4" font-size="11" font-weight="700" text-anchor="middle" fill="${id === 'blk' || id === 'red' ? '#fff' : '#111'}" stroke="none" font-family="sans-serif">${n}</text></g>`; }
  return s;
}
function hitWire(kit, x, y, r) { let best = null, bd = r; kit.wires.forEach((w, i) => { const g = geo(w.a, w.b, i); for (let t = 0; t <= 1; t += 0.025) { const [px, py] = pt(g, t), d = Math.hypot(px - x, py - y); if (d < bd) { bd = d; best = w; } } }); return best; }
function hitPin(x, y, r) { let best = null, bd = r; for (const p of PINS.values()) { if (/^NC/.test(p.node)) continue; const q = p.h.one ? 0 : 5, v = p.h.dy; for (const s of [-q, q]) { const d = Math.hypot(p.x + (v ? s : 0) - x, p.y + (v ? 0 : s) - y); if (d < bd) { bd = d; best = p; } } } return best; }
function hitCtrl(x, y) { for (const c of CTRL) if (c.r ? Math.hypot(c.x - x, c.y - y) <= c.r : Math.abs(c.x - x) <= c.w / 2 && Math.abs(c.y - y) <= c.h / 2) return c; return null; }
root.BOARD = { VB, CTRL, COLORS, View, staticSvg, wiresSvg, geo, path, hitWire, hitPin, hitCtrl, PROBE };
})(window);
