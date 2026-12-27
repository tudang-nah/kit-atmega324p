/* Các bài thí nghiệm: dây nối, jumper, code mẫu, điều cần quan sát.
   Dây: "J5>J37" = bus 8 dây; "J5.0>J56.0" = 1 dây; "J7.0>J13.0x4" = 4 dây liên tiếp. */
(function (root) {
'use strict';
const HEAD = (vec = '') => `.include "m324padef.inc"
.org 0x0000
    rjmp MAIN
${vec}.org 0x0040
MAIN:
    ldi  r16, high(RAMEND)
    out  SPH, r16
    ldi  r16, low(RAMEND)
    out  SPL, r16
`;
const DELAY = `
;--- Trễ R16 mili giây, Fosc = 8 MHz -------------------
; mỗi vòng DM1 = 8000 chu kỳ = 1 ms
DELAY_MS:
    push r17
    push r18
DM1:
    ldi  r17, 11
    ldi  r18, 98
DM2:
    dec  r18
    brne DM2
    dec  r17
    brne DM2
    dec  r16
    brne DM1
    pop  r18
    pop  r17
    ret
`;
const SEG7P = (P = 'A') => `
;--- Hiện số R18 lên LED thứ R17 (0 = LED ngoài cùng phải)
; J34 <- PORT${P}, /LE0 <- PC0 (chốt đoạn), /LE1 <- PC1 (chốt chọn LED)
SHOW:
    push r16
    ldi  r16, 0xFF
    out  PORT${P}, r16        ; tắt cả 4 LED trước để không bị bóng mờ
    sbi  PORTC, 1
    cbi  PORTC, 1
    ldi  ZH, high(SEG<<1)
    ldi  ZL, low(SEG<<1)
    add  ZL, r18
    clr  r16
    adc  ZH, r16
    lpm  r16, Z
    out  PORT${P}, r16        ; mã 7 đoạn (anode chung: 0 = sáng)
    sbi  PORTC, 0
    cbi  PORTC, 0
    ldi  ZH, high(CTL<<1)
    ldi  ZL, low(CTL<<1)
    add  ZL, r17
    clr  r16
    adc  ZH, r16
    lpm  r16, Z
    out  PORT${P}, r16        ; chọn LED
    sbi  PORTC, 1
    cbi  PORTC, 1
    pop  r16
    ret
SEG: .db 0xC0,0xF9,0xA4,0xB0,0x99,0x92,0x82,0xF8,0x80,0x90,0x88,0x83,0xC6,0xA1,0x86,0x8E
CTL: .db 0x0E,0x0D,0x0B,0x07
`;
const SEG7 = SEG7P();
const LCD = p => `
;--- LCD 4 bit trên PORT${p}: P${p}0=RS P${p}1=RW P${p}2=E P${p}4..7=DB4..7
.equ LCDP = PORT${p}
.equ LCDD = DDR${p}
LCD_INIT:
    ldi  r16, 0xFF
    out  LCDD, r16
    clr  r16
    out  LCDP, r16
    clt
    ldi  r16, 20
    rcall DELAY_MS         ; chờ LCD khởi động sau cấp nguồn
    ldi  r17, 0x30
    rcall LCD_NIB
    ldi  r16, 5
    rcall DELAY_MS
    ldi  r17, 0x30
    rcall LCD_NIB
    ldi  r16, 1
    rcall DELAY_MS
    ldi  r17, 0x30
    rcall LCD_NIB
    ldi  r16, 1
    rcall DELAY_MS
    ldi  r17, 0x20         ; chuyển sang 4 bit
    rcall LCD_NIB
    ldi  r16, 1
    rcall DELAY_MS
    ldi  r17, 0x28         ; 4 bit, 2 dòng, 5x8
    rcall LCD_CMD
    ldi  r17, 0x0C         ; bật hiển thị, tắt con trỏ
    rcall LCD_CMD
    ldi  r17, 0x06
    rcall LCD_CMD
LCD_CLR:
    ldi  r17, 0x01
    rcall LCD_CMD
    ldi  r16, 2
    rjmp DELAY_MS          ; lệnh xóa cần 1,52 ms
LCD_CMD:                   ; gửi lệnh R17
    clt
    rjmp LCD_BYTE
LCD_DATA:                  ; gửi ký tự R17
    set
LCD_BYTE:
    push r17
    rcall LCD_NIB
    pop  r17
    push r17
    swap r17
    rcall LCD_NIB
    pop  r17
    ldi  r16, 100          ; ~62 us
LB1:
    nop
    nop
    dec  r16
    brne LB1
    ret
LCD_NIB:                   ; xuất nibble cao của R17, cờ T = RS
    andi r17, 0xF0
    bld  r17, 0
    out  LCDP, r17
    nop
    sbi  LCDP, 2
    nop
    cbi  LCDP, 2
    ret
LCD_STR:                   ; chuỗi trong flash, Z trỏ tới, kết thúc bằng 0
    lpm  r17, Z+
    tst  r17
    breq LS1
    rcall LCD_DATA
    rjmp LCD_STR
LS1:
    ret
`;
const NUM = (out) => `
;--- Đổi R20 (0-255) thành 3 chữ số ASCII rồi gọi ${out}
PUT_NUM:
    ldi  r17, '0'
PN1:
    cpi  r20, 100
    brlo PN2
    subi r20, 100
    inc  r17
    rjmp PN1
PN2:
    rcall ${out}
    ldi  r17, '0'
PN3:
    cpi  r20, 10
    brlo PN4
    subi r20, 10
    inc  r17
    rjmp PN3
PN4:
    rcall ${out}
    mov  r17, r20
    subi r17, -'0'
    rjmp ${out}
`;
const UART = `
;--- USART0: 9600 8N1 ở 8 MHz (UBRR = 51, sai số +0,16%)
UART_INIT:
    clr  r16
    sts  UBRR0H, r16
    ldi  r16, 51
    sts  UBRR0L, r16
    ldi  r16, (1<<RXEN0)|(1<<TXEN0)
    sts  UCSR0B, r16
    ldi  r16, (1<<UCSZ01)|(1<<UCSZ00)
    sts  UCSR0C, r16
    ret
UART_TX:                   ; phát R17
    lds  r16, UCSR0A
    sbrs r16, UDRE0
    rjmp UART_TX
    sts  UDR0, r17
    ret
UART_RX:                   ; chờ nhận vào R17
    lds  r16, UCSR0A
    sbrs r16, RXC0
    rjmp UART_RX
    lds  r17, UDR0
    ret
`;
const ADC = `
;--- Đọc kênh ADC trong R16, kết quả R25:R24
ADC_READ:
    ori  r16, (1<<REFS0)   ; VREF = AVCC = 5 V
    sts  ADMUX, r16
    ldi  r16, (1<<ADEN)|(1<<ADSC)|(1<<ADPS2)|(1<<ADPS1)
    sts  ADCSRA, r16       ; prescaler 64 -> 125 kHz
AD1:
    lds  r16, ADCSRA
    sbrc r16, ADSC
    rjmp AD1
    lds  r24, ADCL         ; phải đọc ADCL trước
    lds  r25, ADCH
    ret
`;
const S7 = ['J5>J34', 'J6.0>J82.0', 'J6.1>J82.1'], U0 = ['J8.0>J85.0', 'J8.1>J85.1'], SC1 = p => p + '>J56.0';

const L = [];
const lab = (g, id, t, w, code, see, o = {}) => L.push({ g, id, t, w, code: code.trim() + '\n', see, ...o });

let G = 'Bắt đầu';
lab(G, 'demo', 'Chạy thử: vôn kế LED 7 đoạn + PWM theo VR1', ['J86.0>J5.0', 'J7>J34', 'J6.0>J82.0', 'J6.1>J82.1', 'J8.7>J56.0', 'J8.7>J12.6', 'J8.1>J85.1'], HEAD(`.org OC1Aaddr
    rjmp T1_ISR
`) + `; ADC0 <- VR1 · LED 7 đoạn: J34 <- PORTB, /LE0 <- PC0, /LE1 <- PC1
; OC2A (PD7) phát PWM ra TEST1 và LED_0 · TXD0 gửi kết quả lên máy tính
.dseg
BUF: .byte 4               ; mã 7 đoạn của 4 LED
.cseg
    ser  r16
    out  DDRB, r16
    ldi  r16, 0x03
    out  DDRC, r16
    ldi  r16, 0b10000010
    out  DDRD, r16
    ldi  r16, (1<<COM2A1)|(1<<WGM21)|(1<<WGM20)
    sts  TCCR2A, r16       ; Timer2: fast PWM, 8 MHz / 64 / 256 = 488 Hz
    ldi  r16, (1<<CS22)
    sts  TCCR2B, r16
    ldi  r16, high(39999)  ; Timer1: ngắt mỗi 5 ms để quét LED
    sts  OCR1AH, r16
    ldi  r16, low(39999)
    sts  OCR1AL, r16
    ldi  r16, (1<<WGM12)|(1<<CS10)
    sts  TCCR1B, r16
    ldi  r16, (1<<OCIE1A)
    sts  TIMSK1, r16
    rcall UART_INIT
    clr  r15               ; LED đang quét
    ldi  r16, 0xC1
    sts  BUF, r16          ; LED0 hiện chữ U
    sei
LOOP:
    ldi  r16, 0
    rcall ADC_READ
    mov  r16, r25          ; độ rộng xung = ADC / 4
    mov  r17, r24
    lsr  r16
    ror  r17
    lsr  r16
    ror  r17
    sts  OCR2A, r17
; V x 100 = ADC x 125 / 256
    ldi  r18, 125
    mul  r24, r18
    mov  r19, r1
    mul  r25, r18
    add  r19, r0
    clr  r20
    adc  r20, r1
    clr  r21               ; vôn
V1: cpi  r19, low(100)
    ldi  r16, high(100)
    cpc  r20, r16
    brlo V2
    subi r19, low(100)
    sbci r20, high(100)
    inc  r21
    rjmp V1
V2: clr  r22               ; phần mười
V3: cpi  r19, 10
    brlo V4
    subi r19, 10
    inc  r22
    rjmp V3
V4: mov  r18, r21
    rcall CODE7
    andi r16, 0x7F         ; bật dấu chấm
    sts  BUF+3, r16
    mov  r18, r22
    rcall CODE7
    sts  BUF+2, r16
    mov  r18, r19
    rcall CODE7
    sts  BUF+1, r16
    mov  r17, r21          ; gửi "x.xx V" lên Terminal
    rcall DIGIT
    ldi  r17, '.'
    rcall UART_TX
    mov  r17, r22
    rcall DIGIT
    mov  r17, r19
    rcall DIGIT
    ldi  r17, 13
    rcall UART_TX
    ldi  r17, 10
    rcall UART_TX
    ldi  r16, 200
    rcall DELAY_MS
    rjmp LOOP
DIGIT:
    subi r17, -'0'
    rjmp UART_TX
CODE7:                     ; R18 (0-9) -> mã 7 đoạn trong R16
    ldi  ZH, high(SEG<<1)
    ldi  ZL, low(SEG<<1)
    add  ZL, r18
    clr  r16
    adc  ZH, r16
    lpm  r16, Z
    ret
T1_ISR:
    push r16
    in   r16, SREG
    push r16
    push r17
    push ZL
    push ZH
    ldi  r16, 0x0F         ; tắt LED cũ
    out  PORTB, r16
    sbi  PORTC, 1
    cbi  PORTC, 1
    ldi  ZH, high(BUF)
    ldi  ZL, low(BUF)
    add  ZL, r15
    ld   r16, Z
    out  PORTB, r16        ; chốt mã đoạn
    sbi  PORTC, 0
    cbi  PORTC, 0
    ldi  ZH, high(CTL<<1)
    ldi  ZL, low(CTL<<1)
    add  ZL, r15
    clr  r17
    adc  ZH, r17
    lpm  r16, Z
    out  PORTB, r16        ; bật LED mới
    sbi  PORTC, 1
    cbi  PORTC, 1
    inc  r15
    ldi  r16, 3
    and  r15, r16
    pop  ZH
    pop  ZL
    pop  r17
    pop  r16
    out  SREG, r16
    pop  r16
    reti
SEG: .db 0xC0,0xF9,0xA4,0xB0,0x99,0x92,0x82,0xF8,0x80,0x90
CTL: .db 0x0E,0x0D,0x0B,0x07
` + UART + ADC + DELAY, 'Xoay núm VR1 trên kit: số vôn trên LED 7 đoạn, độ rộng xung trên máy hiện sóng và độ sáng LED_0 đổi theo cùng lúc.', { scope: { tb: 500e-6 } });
/* ================= LAB 1-1 ================= */
G = 'LAB 1-1 · Port, DIP switch, LED';
lab(G, '1.1.1', 'Bài 1: DIP switch ra bar LED', ['J5>J41', 'J7>J37'], HEAD() + `    clr  r16
    out  DDRA, r16         ; PORTA là ngõ vào
    ser  r16
    out  PORTA, r16        ; bật pull-up nội (kit không có pull-up ngoài)
    out  DDRB, r16         ; PORTB là ngõ ra
LOOP:
    in   r17, PINA
    com  r17               ; switch ON kéo chân xuống 0, đảo lại để LED sáng
    out  PORTB, r17
    rjmp LOOP`, 'Gạt từng cần DIP switch: LED tương ứng sáng khi ON, tắt khi OFF. Bỏ dòng OUT PORTA (tắt pull-up) sẽ thấy chân bị thả nổi, LED nháy loạn.', { dip: 0b00100101 });
lab(G, '1.1.2', 'Bài 2: DIP switch + 5 ra bar LED', ['J5>J41', 'J7>J37'], HEAD() + `    clr  r16
    out  DDRA, r16
    ser  r16
    out  PORTA, r16
    out  DDRB, r16
LOOP:
    in   r17, PINA
    com  r17
    subi r17, -5           ; cộng 5
    out  PORTB, r17
    rjmp LOOP`, 'DIP = 0 thì bar LED hiện 5 (0000 0101).', { dip: 3 });
lab(G, '1.1.3', 'Bài 3: tích 2 nibble, không dấu', ['J5>J41', 'J7>J37'], HEAD() + `    clr  r16
    out  DDRA, r16
    ser  r16
    out  PORTA, r16
    out  DDRB, r16
LOOP:
    in   r17, PINA
    mov  r18, r17
    andi r17, 0x0F         ; nibble thấp
    swap r18
    andi r18, 0x0F         ; nibble cao
    mul  r17, r18          ; R1:R0 = tích
    out  PORTB, r0
    rjmp LOOP`, 'PINA đọc 1 khi switch OFF. Gạt ON riêng DIP7: PINA = 0111 1111, PORTB = 7 × 15 = 105.', { dip: 0x80 });
lab(G, '1.1.4', 'Bài 4: tích 2 nibble, có dấu', ['J5>J41', 'J7>J37'], HEAD() + `    clr  r16
    out  DDRA, r16
    ser  r16
    out  PORTA, r16
    out  DDRB, r16
LOOP:
    in   r17, PINA
    mov  r18, r17
    andi r18, 0xF0         ; nibble cao nằm ở 4 bit cao
    asr  r18               ; dịch phải số học 4 lần để mở rộng dấu
    asr  r18
    asr  r18
    asr  r18
    swap r17
    andi r17, 0xF0
    asr  r17
    asr  r17
    asr  r17
    asr  r17
    muls r17, r18
    out  PORTB, r0
    rjmp LOOP`, 'PINA = 0111 1111: 7 × (−1) = −7, bar LED hiện 1111 1001 (0xF9).', { dip: 0x80 });
lab(G, '1.1.5', 'Bài 5: 1 nút, 1 LED trên cùng PORTA', ['J5.0>J16.0', 'J5.1>J12.6'], HEAD() + `    sbi  DDRA, 1           ; PA1 xuất ra LED
    cbi  DDRA, 0           ; PA0 đọc nút
    sbi  PORTA, 0          ; pull-up cho nút
LOOP:
    sbis PINA, 0           ; nút nhấn thì PINA0 = 0
    rjmp ON
    cbi  PORTA, 1
    rjmp LOOP
ON:
    sbi  PORTA, 1
    rjmp LOOP`, 'Nhấn giữ SW0: LED_0 sáng. Nhả ra: tắt.');
/* ================= LAB 1-2 ================= */
G = 'LAB 1-2 · Trễ bằng lệnh, thanh ghi dịch';
lab(G, '1.2.1', 'Bài 1: xung từ SBI/CBI trên PA0', [SC1('J5.0')], `.include "m324padef.inc"
.org 0x0000
    ldi  r16, 0x01
    out  DDRA, r16
START:
    sbi  PORTA, PINA0      ; 2 chu kỳ
    cbi  PORTA, PINA0      ; 2 chu kỳ
    rjmp START             ; 2 chu kỳ`, 'f = 8 MHz / 6 = 1,333 MHz. Mức 1 dài 2 chu kỳ = 250 ns, mức 0 dài 4 chu kỳ = 500 ns.', { scope: { tb: 250e-9 } });
lab(G, '1.2.2b', 'Bài 2a: xung vuông 1 kHz', [SC1('J5.0')], HEAD() + `    sbi  DDRA, 0
LOOP:
    sbi  PORTA, 0
    rcall DELAY_500US
    cbi  PORTA, 0
    rcall DELAY_500US
    rjmp LOOP
; 500 us = 4000 chu kỳ
DELAY_500US:
    ldi  r17, 6
    ldi  r18, 48
D1: dec  r18
    brne D1
    dec  r17
    brne D1
    ret`, 'Máy hiện sóng đọc khoảng 1 kHz. Đếm chu kỳ RCALL/RET/SBI để tính sai số rồi chỉnh R18.', { scope: { tb: 250e-6 } });
lab(G, '1.2.2c', 'Bài 2c: chớp tắt LED mỗi 1 s', ['J5.0>J12.6'], HEAD() + `    sbi  DDRA, 0
LOOP:
    sbi  PINA, 0           ; ghi 1 vào PINx = đảo PORTx
    rcall DELAY_1S
    rjmp LOOP
DELAY_1S:
    ldi  r19, 4
D1S:
    ldi  r16, 250
    rcall DELAY_MS
    dec  r19
    brne D1S
    ret
` + DELAY, 'LED_0 sáng 1 s, tắt 1 s.');
lab(G, '1.2.3', 'Bài 3: 74HC595 sáng dần, tắt dần', ['J7.0>J13.0x4', 'J36>J37'], HEAD() + `; PB0 = /CLR, PB1 = CLK, PB2 = LATCH, PB3 = DSI
    ldi  r16, 0x0F
    out  DDRB, r16
    cbi  PORTB, 0          ; xóa thanh ghi dịch
    sbi  PORTB, 0
    clr  r20
LOOP:
    ldi  r21, 8
ON:                        ; sáng dần từ trái sang phải
    sec
    ror  r20
    rcall OUT595
    dec  r21
    brne ON
    ldi  r21, 8
OFF:                       ; tắt dần từ trái sang phải
    clc
    ror  r20
    rcall OUT595
    dec  r21
    brne OFF
    rjmp LOOP
OUT595:                    ; dịch R20 ra, MSB trước, rồi chốt
    mov  r18, r20
    ldi  r19, 8
O1: cbi  PORTB, 3
    sbrc r18, 7
    sbi  PORTB, 3
    sbi  PORTB, 1
    cbi  PORTB, 1
    lsl  r18
    dec  r19
    brne O1
    sbi  PORTB, 2
    cbi  PORTB, 2
    ldi  r16, 250
    rcall DELAY_MS
    ldi  r16, 250
    rjmp DELAY_MS
` + DELAY, 'Bar LED sáng dần từ trái qua phải rồi tắt dần, mỗi bước 500 ms.');
/* ================= LAB 2-1 ================= */
G = 'LAB 2-1 · LED 7 đoạn';
lab(G, '2.1.1c', 'Bài 1c: DELAY_MS, xung 100 Hz', [SC1('J7.0')], HEAD() + `    sbi  DDRB, 0
LOOP:
    sbi  PORTB, 0
    ldi  r16, 5
    rcall DELAY_MS
    cbi  PORTB, 0
    ldi  r16, 5
    rcall DELAY_MS
    rjmp LOOP
` + DELAY, 'Chu kỳ 10 ms, tần số 100 Hz.', { scope: { tb: 2.5e-3 } });
const blink = ms => HEAD() + `    ser  r16
    out  DDRA, r16
    ldi  r16, 0x03
    out  DDRC, r16
LOOP:
    ldi  r17, 0
    ldi  r18, 1            ; số 1 trên LED0
    rcall SHOW
    ldi  r16, ${ms}
    rcall DELAY_MS
    ldi  r16, 0xFF         ; tắt LED
    out  PORTA, r16
    sbi  PORTC, 1
    cbi  PORTC, 1
    ldi  r16, ${ms}
    rcall DELAY_MS
    rjmp LOOP
` + SEG7 + DELAY;
lab(G, '2.1.1d', 'Bài 1d: chớp số 1 mỗi 250 ms', S7, blink(250), 'Thấy rõ LED0 chớp tắt. Sửa 250 thành 40 (câu e): chớp nhanh hơn nhưng vẫn thấy nháy; dưới khoảng 10 ms mắt thấy sáng liên tục.');
const scan = ms => HEAD() + `    ser  r16
    out  DDRA, r16
    ldi  r16, 0x03
    out  DDRC, r16
LOOP:
    ldi  r17, 0            ; LED0 hiện 1, LED1 hiện 2, ...
    ldi  r18, 1
NEXT:
    rcall SHOW
    ldi  r16, ${ms}
    rcall DELAY_MS
    inc  r17
    inc  r18
    cpi  r17, 4
    brne NEXT
    rjmp LOOP
` + SEG7 + DELAY;
lab(G, '2.1.2a', 'Bài 2a: quét 4 LED, mỗi LED 40 ms', S7, scan(40), 'Các số 1–4 chạy lần lượt, chưa đứng yên: tần số quét chỉ 6,25 Hz.');
lab(G, '2.1.2b', 'Bài 2b: quét 4 LED, mỗi LED 5 ms', S7, scan(5), 'Thấy 4321 đứng yên (LED0 bên phải là số 1). Đề yêu cầu 10 ms: tần số quét 25 Hz, còn hơi nháy. Đổi số trong LDI R16 để so sánh.');
/* ================= LAB 2-2 ================= */
G = 'LAB 2-2 · LCD và nút nhấn';
lab(G, '2.2.1', 'Bài 1: hiện chữ lên LCD', ['J5>J33'], HEAD() + `    rcall LCD_INIT
    ldi  r17, 0x80         ; đầu dòng 1
    rcall LCD_CMD
    ldi  ZH, high(MSG1<<1)
    ldi  ZL, low(MSG1<<1)
    rcall LCD_STR
    ldi  r17, 0xC0         ; đầu dòng 2
    rcall LCD_CMD
    ldi  ZH, high(MSG2<<1)
    ldi  ZL, low(MSG2<<1)
    rcall LCD_STR
HERE:
    rjmp HERE
MSG1: .db "TN VXL-AVR", 0, 0
MSG2: .db "Nhom: 03", 0, 0
` + LCD('A') + DELAY, 'Dòng 1: TN VXL-AVR. Dòng 2: Nhom: 03. Gạt J65 sang OFF rồi ON: LCD mất nội dung cho tới khi reset lại MCU.');
const cnt = db => HEAD() + `    ser  r16
    out  DDRB, r16         ; bar LED
    cbi  DDRD, 2           ; nút ở PD2
    sbi  PORTD, 2          ; pull-up
    rcall LCD_INIT
    clr  r21               ; số lần nhấn
SHOWN:
    out  PORTB, r21
    ldi  r17, 0x80
    rcall LCD_CMD
    ldi  ZH, high(MSG<<1)
    ldi  ZL, low(MSG<<1)
    rcall LCD_STR
    mov  r20, r21
    rcall PUT_NUM
WAITP:
    sbic PIND, 2           ; chờ nhấn
    rjmp WAITP
${db ? `    ldi  r16, 20
    rcall DELAY_MS         ; chờ hết rung rồi đọc lại
    sbic PIND, 2
    rjmp WAITP
` : ''}    inc  r21
WAITR:
    sbis PIND, 2           ; chờ nhả
    rjmp WAITR
${db ? `    ldi  r16, 20
    rcall DELAY_MS
    sbis PIND, 2
    rjmp WAITR
` : ''}    rjmp SHOWN
MSG: .db "So lan: ", 0, 0
` + LCD('A') + NUM('LCD_DATA') + DELAY;
lab(G, '2.2.2d', 'Bài 2d: đếm nút, không chống rung', ['J5>J33', 'J7>J37', 'J8.2>J16.0', 'J8.2>J56.0'], cnt(false), 'Nhấn SW0 một lần nhưng số đếm có lúc nhảy 2, 3 vì tiếp điểm rung. Bấm Single trên máy hiện sóng, trigger cạnh xuống, để bắt đoạn rung.', { scope: { tb: 1e-3, slope: 0, mode: 'normal' } });
lab(G, '2.2.2e', 'Bài 2e: đếm nút, có chống rung', ['J5>J33', 'J7>J37', 'J8.2>J16.0', 'J8.2>J56.0'], cnt(true), 'Mỗi lần nhấn SW0 số đếm tăng đúng 1.', { scope: { tb: 1e-3, slope: 0, mode: 'normal' } });
/* ================= LAB 3 ================= */
G = 'LAB 3 · Timer';
lab(G, '3.1', 'Bài 1: Timer0 tạo trễ 1 ms, xung 500 Hz', [SC1('J5.0')], HEAD() + `    sbi  DDRA, 0
LOOP:
    sbi  PINA, 0           ; đảo PA0
    rcall DELAY_1MS
    rjmp LOOP
; prescaler 64: 1 xung đếm = 8 us, 1 ms = 125 xung
DELAY_1MS:
    ldi  r16, 256-125
    out  TCNT0, r16
    ldi  r16, (1<<CS01)|(1<<CS00)
    out  TCCR0B, r16
W1: sbis TIFR0, TOV0       ; chờ tràn
    rjmp W1
    sbi  TIFR0, TOV0       ; xóa cờ bằng cách ghi 1
    clr  r16
    out  TCCR0B, r16       ; dừng timer
    ret`, 'Khoảng 500 Hz, mỗi nửa chu kỳ khoảng 1 ms.', { scope: { tb: 250e-6 } });
lab(G, '3.2a', 'Bài 2a: 64 µs, Timer0 Normal mode', [SC1('J5.0')], HEAD() + `    sbi  DDRA, 0
    clr  r16
    out  TCCR0A, r16       ; Normal mode
    ldi  r16, (1<<CS00)    ; không chia: 1 xung đếm = 0,125 us
    out  TCCR0B, r16
; tràn sau 256 xung = 32 us, không nạp lại TCNT0 nên không cộng dồn sai số
LOOP:
    sbis TIFR0, TOV0
    rjmp LOOP
    sbi  TIFR0, TOV0
    sbi  PINA, 0
    rjmp LOOP`, 'Chu kỳ trung bình 64 µs (15,625 kHz). Nếu trong vòng lặp có nạp lại TCNT0 = 0 thì chu kỳ dài thêm, khoảng 67 µs như nhóm đo được trên kit.', { scope: { tb: 10e-6 } });
lab(G, '3.2b', 'Bài 2b: 64 µs, Timer1 CTC, ngõ ra OC1A', [SC1('J8.5')], HEAD() + `    sbi  DDRD, 5           ; OC1A = PD5
    ldi  r16, high(255)
    sts  OCR1AH, r16       ; ghi byte cao trước
    ldi  r16, low(255)
    sts  OCR1AL, r16
    ldi  r16, (1<<COM1A0)  ; đảo OC1A khi khớp
    sts  TCCR1A, r16
    ldi  r16, (1<<WGM12)|(1<<CS10)
    sts  TCCR1B, r16
HERE:
    rjmp HERE              ; phần cứng tự phát xung`, 'Đúng 15,625 kHz, nửa chu kỳ 32,0 µs, không rung cạnh vì phần cứng tự đảo chân.', { scope: { tb: 10e-6 } });
lab(G, '3.3', 'Bài 3: Timer1 quét LED hiện 0123, 50 Hz', S7, HEAD(`.org OC1Aaddr
    rjmp T1_ISR
`) + `    ser  r16
    out  DDRA, r16
    ldi  r16, 0x03
    out  DDRC, r16
    ldi  r16, high(39999)  ; 4 LED x 50 Hz = 200 Hz = 5 ms
    sts  OCR1AH, r16
    ldi  r16, low(39999)
    sts  OCR1AL, r16
    ldi  r16, (1<<WGM12)|(1<<CS10)
    sts  TCCR1B, r16
    ldi  r16, (1<<OCIE1A)
    sts  TIMSK1, r16
    clr  r17
    sei
HERE:
    rjmp HERE
T1_ISR:
    push r16
    in   r16, SREG
    push r16
    ldi  r18, 3            ; LED3 hiện 0, LED0 hiện 3
    sub  r18, r17
    rcall SHOW
    inc  r17
    andi r17, 0x03
    pop  r16
    out  SREG, r16
    pop  r16
    reti
` + SEG7, '4 LED hiện 0123 đứng yên. Chương trình chính rảnh hoàn toàn, việc quét nằm trong ngắt.');
lab(G, '3.4d', 'Bài 4d: Timer0 đếm nút nhấn ở chân T0', ['J7.0>J16.0', 'J5>J37'], HEAD() + `    ser  r16
    out  DDRA, r16         ; bar LED
    cbi  DDRB, 0           ; T0 = PB0
    sbi  PORTB, 0          ; pull-up
    rcall INIT_TIMER
LOOP:
    in   r17, TCNT0
    out  PORTA, r17
    rjmp LOOP
INIT_TIMER:                ; counter, đếm cạnh xuống ở T0
    clr  r16
    out  TCCR0A, r16
    out  TCNT0, r16
    ldi  r16, (1<<CS02)|(1<<CS01)
    out  TCCR0B, r16
    ret`, 'Mỗi lần nhấn SW0 bar LED tăng. Phần cứng đếm cả xung rung nên đôi khi nhảy nhiều hơn 1. Tắt "Rung phím" để thấy đếm đúng.');
lab(G, '3.4e', 'Bài 4e: số đếm Timer0 ra LED 7 đoạn', [...S7, 'J7.0>J16.0'], HEAD() + `    ser  r16
    out  DDRA, r16
    ldi  r16, 0x03
    out  DDRC, r16
    cbi  DDRB, 0
    sbi  PORTB, 0
    ldi  r16, (1<<CS02)|(1<<CS01)
    out  TCCR0B, r16
LOOP:
    in   r20, TCNT0        ; tách trăm, chục, đơn vị
    clr  r22
    clr  r21
H1: cpi  r20, 100
    brlo T1
    subi r20, 100
    inc  r22
    rjmp H1
T1: cpi  r20, 10
    brlo U1
    subi r20, 10
    inc  r21
    rjmp T1
U1: ldi  r17, 0
    mov  r18, r20
    rcall DISP
    mov  r18, r21
    rcall DISP
    mov  r18, r22
    rcall DISP
    ldi  r18, 0
    rcall DISP
    rjmp LOOP
DISP:
    rcall SHOW
    inc  r17
    ldi  r16, 4
    rjmp DELAY_MS
` + SEG7 + DELAY, 'LED 7 đoạn hiện 0000, tăng theo số lần nhấn SW0.');
/* ================= LAB 4 ================= */
G = 'LAB 4 · UART';
lab(G, '4.1d', 'Bài 1d: nhận một ký tự rồi phát lại', [...U0, 'J8.1>J56.0'], HEAD() + `    rcall UART_INIT
LOOP:
    rcall UART_RX
    rcall UART_TX
    rjmp LOOP
` + UART, 'Gõ vào Terminal: ký tự được gửi trả lại. Đổi baud của Terminal sang 4800 để xem hiện tượng sai khung. Trên máy hiện sóng thấy được từng bit của ký tự ở chân TXD0.', { tab: 'term', scope: { tb: 250e-6, slope: 0, mode: 'normal' }, send: 'Hello AVR' });
lab(G, '4.1f', 'Bài 1f: nhận chữ số, hiện ra bar LED', [...U0, 'J5>J37'], HEAD() + `    ser  r16
    out  DDRA, r16
    rcall UART_INIT
LOOP:
    rcall UART_RX
    cpi  r17, '0'
    brlo LOOP
    cpi  r17, '9'+1
    brsh LOOP
    subi r17, '0'
    out  PORTA, r17
    rjmp LOOP
` + UART, 'Gửi ký tự 7: bar LED hiện 0000 0111. Ký tự ngoài 0–9 bị bỏ qua.', { tab: 'term', send: '7' });
lab(G, '4.2', 'Bài 2: NUM_TRANSFER, đếm 0–255 mỗi giây', U0, HEAD() + `    rcall UART_INIT
    clr  r22
LOOP:
    mov  r16, r22
    rcall NUM_TRANSFER
    ldi  r21, 4
W1: ldi  r16, 250
    rcall DELAY_MS
    dec  r21
    brne W1
    inc  r22
    rjmp LOOP
NUM_TRANSFER:              ; truyền R16 dạng thập phân rồi xuống dòng
    mov  r20, r16
    rcall PUT_NUM
    ldi  r17, 13
    rcall UART_TX
    ldi  r17, 10
    rjmp UART_TX
` + UART + NUM('UART_TX') + DELAY, 'Terminal in 000, 001, 002… mỗi giây một dòng.', { tab: 'term' });
lab(G, '4.3', 'Bài 3: đếm nút, gửi lên máy tính', [...U0, 'J5.0>J16.0'], HEAD() + `    cbi  DDRA, 0
    sbi  PORTA, 0
    rcall UART_INIT
    clr  r22
LOOP:
    sbic PINA, 0
    rjmp LOOP
    ldi  r16, 20
    rcall DELAY_MS
    sbic PINA, 0
    rjmp LOOP
    inc  r22
    mov  r20, r22
    rcall PUT_NUM
    ldi  r17, 13
    rcall UART_TX
    ldi  r17, 10
    rcall UART_TX
REL:
    sbis PINA, 0
    rjmp REL
    ldi  r16, 20
    rcall DELAY_MS
    rjmp LOOP
` + UART + NUM('UART_TX') + DELAY, 'Nhấn SW0: Terminal in số lần nhấn.', { tab: 'term' });
lab(G, '4.4', 'Bài 4: Timer0 đếm nút, gửi khi thay đổi', [...U0, 'J7.0>J16.0'], HEAD() + `    cbi  DDRB, 0
    sbi  PORTB, 0
    rcall INIT_TIMER
    rcall UART_INIT
    clr  r22               ; giá trị lần đọc trước
LOOP:
    in   r20, TCNT0
    cp   r20, r22
    breq LOOP
    mov  r22, r20
    rcall PUT_NUM
    ldi  r17, 13
    rcall UART_TX
    ldi  r17, 10
    rcall UART_TX
    rjmp LOOP
INIT_TIMER:
    clr  r16
    out  TCCR0A, r16
    ldi  r16, (1<<CS02)|(1<<CS01)
    out  TCCR0B, r16
    ret
` + UART + NUM('UART_TX'), 'Nhấn SW0: chỉ khi TCNT0 đổi mới có dòng mới.', { tab: 'term' });
/* ================= LAB 5-1 ================= */
G = 'LAB 5-1 · ADC và cảm biến';
lab(G, '5.1.1c', 'Bài 1c: gửi 0x55 ADCH ADCL 0xFF mỗi 1 s', [...U0, 'J86.0>J5.0', 'J86.0>J56.0'], HEAD() + `    rcall UART_INIT
LOOP:
    ldi  r16, 0            ; kênh ADC0
    rcall ADC_READ
    ldi  r17, 0x55
    rcall UART_TX
    mov  r17, r25
    rcall UART_TX
    mov  r17, r24
    rcall UART_TX
    ldi  r17, 0xFF
    rcall UART_TX
    ldi  r21, 4
W1: ldi  r16, 250
    rcall DELAY_MS
    dec  r21
    brne W1
    rjmp LOOP
` + UART + ADC + DELAY, 'Bật HEX trong Terminal. Xoay VR1, đo TR1 bằng VOM, so với ADC × 5 / 1024. VR1 có điện trở 1K nối tiếp nên áp thấp nhất là 0,45 V.', { tab: 'term', hex: true, scope: { tb: 1e-3, v1: 1 } });
lab(G, '5.1.1e', 'Bài 1e: vôn kế hiện lên LCD', ['J86.0>J5.0', 'J86.0>J56.0', 'J7>J33'], HEAD() + `    rcall LCD_INIT
    ldi  r17, 0x82
    rcall LCD_CMD
    ldi  ZH, high(MSG<<1)
    ldi  ZL, low(MSG<<1)
    rcall LCD_STR
LOOP:
    ldi  r16, 0
    rcall ADC_READ
; V x 100 = ADC x 500 / 1024 = ADC x 125 / 256
    ldi  r18, 125
    mul  r24, r18
    mov  r19, r1
    mul  r25, r18
    add  r19, r0
    clr  r20
    adc  r20, r1           ; R20:R19 = 0..499
    ldi  r17, 0xC3
    rcall LCD_CMD
    ldi  r17, '0'          ; hàng đơn vị vôn
V1: cpi  r19, low(100)
    ldi  r16, high(100)
    cpc  r20, r16
    brlo V2
    subi r19, low(100)
    sbci r20, high(100)
    inc  r17
    rjmp V1
V2: rcall LCD_DATA
    ldi  r17, '.'
    rcall LCD_DATA
    ldi  r17, '0'
V3: cpi  r19, 10
    brlo V4
    subi r19, 10
    inc  r17
    rjmp V3
V4: rcall LCD_DATA
    mov  r17, r19
    subi r17, -'0'
    rcall LCD_DATA
    ldi  r17, ' '
    rcall LCD_DATA
    ldi  r17, 'V'
    rcall LCD_DATA
    ldi  r16, 200
    rcall DELAY_MS
    rjmp LOOP
MSG: .db "Dien ap ADC0", 0, 0
` + ADC + LCD('B') + DELAY, 'Xoay VR1: LCD hiện điện áp từ 0,45 đến 4,99 V.');
lab(G, '5.1.2', 'Bài 2: nhiệt kế MCP9701 lên LCD', ['J86.2>J5.0', 'J86.2>J56.0', 'J7>J33'], HEAD() + `    rcall LCD_INIT
LOOP:
    ldi  r16, 0
    rcall ADC_READ
; MCP9701: V = 0,4 + 0,0195 x T
; T = (ADC x 4,883 mV - 400) / 19,5 = (ADC - 82) / 4 (gần đúng)
    subi r24, low(82)
    sbci r25, high(82)
    brcc OK1
    clr  r24
    clr  r25
OK1:
    mov  r21, r24          ; 2 bit cuối = phần lẻ 0,25 độ
    andi r21, 0x03
    lsr  r25
    ror  r24
    lsr  r25
    ror  r24
    ldi  r17, 0x80
    rcall LCD_CMD
    ldi  ZH, high(MSG<<1)
    ldi  ZL, low(MSG<<1)
    rcall LCD_STR
    mov  r20, r24
    rcall PUT_NUM
    ldi  r17, '.'
    rcall LCD_DATA
    ldi  r20, 25
    mul  r21, r20
    mov  r20, r0
    ldi  r17, '0'
F1: cpi  r20, 10
    brlo F2
    subi r20, 10
    inc  r17
    rjmp F1
F2: rcall LCD_DATA
    ldi  r17, 0xDF         ; ký hiệu độ
    rcall LCD_DATA
    ldi  r17, 'C'
    rcall LCD_DATA
    ldi  r16, 250
    rcall DELAY_MS
    rjmp LOOP
MSG: .db "T = ", 0, 0
` + ADC + LCD('B') + NUM('LCD_DATA') + DELAY, 'Kéo thanh Nhiệt độ ở mục Linh kiện: LCD thay đổi theo. Độ phân giải với VREF = 5 V là 0,25 °C.', { tab: 'env' });
/* ================= LAB 5-2 ================= */
G = 'LAB 5-2 · Ngắt timer, ngắt UART';
const L52 = uart => HEAD(`.org OC0Aaddr
    rjmp T0_ISR
${uart ? `.org URXC0addr
    rjmp RX_ISR
` : ''}`) + `    ldi  r16, 0b0000${uart ? 1 : 0}101
    out  DDRA, r16         ; PA0 xung, PA2 LED${uart ? ', PA3 LED' : ''}
    sbi  PORTA, 1          ; pull-up cho nút ở PA1
    ldi  r16, (1<<WGM01)   ; CTC
    out  TCCR0A, r16
    ldi  r16, 62           ; (62+1) x 64 / 8 MHz = 504 us
    out  OCR0A, r16
    ldi  r16, (1<<CS01)|(1<<CS00)
    out  TCCR0B, r16
    ldi  r16, (1<<OCIE0A)
    sts  TIMSK0, r16
${uart ? `    ldi  r16, 51           ; 9600 baud
    sts  UBRR0L, r16
    ldi  r16, (1<<RXCIE0)|(1<<RXEN0)
    sts  UCSR0B, r16
` : ''}    sei
LOOP:                      ; chương trình chính chỉ lo nút và LED
    sbis PINA, 1
    rjmp ON
    cbi  PORTA, 2
    rjmp LOOP
ON: sbi  PORTA, 2
    rjmp LOOP
T0_ISR:                    ; xuất xung trong ngắt
    sbi  PINA, 0
    reti
${uart ? `RX_ISR:                    ; 'B' bật LED PA3, 'T' tắt
    push r17
    in   r17, SREG
    push r17
    lds  r17, UDR0
    cpi  r17, 'B'
    brne R1
    sbi  PORTA, 3
R1: cpi  r17, 'T'
    brne R2
    cbi  PORTA, 3
R2: pop  r17
    out  SREG, r17
    pop  r17
    reti
` : ''}`;
lab(G, '5.2.1', 'Bài 1: xung 1 kHz bằng ngắt + nút + LED', [SC1('J5.0'), 'J5.1>J16.0', 'J5.2>J12.6'], L52(false), 'Xung khoảng 992 Hz (timer 8 bit, prescaler 64). Nhấn SW0: LED_0 sáng mà xung không bị ngắt quãng. Muốn đúng 1 kHz: prescaler 8 kèm đếm phụ, hoặc dùng Timer1.', { scope: { tb: 250e-6 } });
lab(G, '5.2.2', 'Bài 2: thêm ngắt nhận UART', [SC1('J5.0'), 'J5.1>J16.0', 'J5.2>J12.6', 'J5.3>J12.7', 'J8.0>J85.0'], L52(true), 'Gửi B: LED_1 sáng, gửi T: tắt. Xung ở PA0 vẫn chạy đều.', { tab: 'term', scope: { tb: 250e-6 }, send: 'B' });
/* ================= Ôn thi / mở rộng ================= */
G = 'Mở rộng · các khối khác trên kit';
lab(G, 'x.key', 'Bàn phím 4x4, mã phím ra LED 7 đoạn', [...S7, 'J8>J17'], HEAD() + `    ser  r16
    out  DDRA, r16
    ldi  r16, 0x03
    out  DDRC, r16
    ldi  r16, 0x0F         ; PD0-3 cột (ra), PD4-7 hàng (vào)
    out  DDRD, r16
    ldi  r18, 0
LOOP:
    rcall KEY
    cpi  r23, 0xFF
    breq SKIP
    mov  r18, r23          ; giữ mã phím cuối
SKIP:
    ldi  r17, 0
    rcall SHOW
    ldi  r16, 5
    rcall DELAY_MS
    rjmp LOOP
KEY:                       ; R23 = hàng x 4 + cột, 0xFF = không nhấn
    ldi  r22, 0b11111110   ; kéo cột 0 xuống
    ldi  r24, 0
K1: out  PORTD, r22
    nop
    nop
    in   r16, PIND
    clr  r23
    sbrs r16, 4
    rjmp KF
    ldi  r23, 4
    sbrs r16, 5
    rjmp KF
    ldi  r23, 8
    sbrs r16, 6
    rjmp KF
    ldi  r23, 12
    sbrs r16, 7
    rjmp KF
    sec
    rol  r22               ; sang cột kế
    inc  r24
    cpi  r24, 4
    brne K1
    ldi  r23, 0xFF
    ret
KF: add  r23, r24
    ret
` + SEG7 + DELAY, 'Nhấn phím M_SW0…M_SW15: LED0 hiện 0…F.');
lab(G, 'x.mx', 'LED ma trận 8x8: chữ A', ['J8>J38', 'J7.0>J15.0x4'], HEAD(`.org OC1Aaddr
    rjmp T1_ISR
`) + `; J15: PB0=/CLR PB1=CLK PB2=LATCH PB3=DSI (hàng), J38 <- PORTD (cột)
    ser  r16
    out  DDRD, r16
    ldi  r16, 0x0F
    out  DDRB, r16
    sbi  PORTB, 0          ; /CLR = 1
    ldi  r16, high(9999)   ; 1,25 ms mỗi cột, 100 Hz cả hình
    sts  OCR1AH, r16
    ldi  r16, low(9999)
    sts  OCR1AL, r16
    ldi  r16, (1<<WGM12)|(1<<CS10)
    sts  TCCR1B, r16
    ldi  r16, (1<<OCIE1A)
    sts  TIMSK1, r16
    clr  r21               ; chỉ số cột
    ldi  r22, 0x80         ; COL_7 là cột trái nhất
    sei
HERE:
    rjmp HERE
T1_ISR:
    ldi  ZH, high(FONT<<1)
    ldi  ZL, low(FONT<<1)
    add  ZL, r21
    clr  r16
    adc  ZH, r16
    lpm  r18, Z
    out  PORTD, r16        ; tắt cột trước khi đổi hàng
    ldi  r19, 8
S1: cbi  PORTB, 3
    sbrc r18, 7
    sbi  PORTB, 3
    sbi  PORTB, 1
    cbi  PORTB, 1
    lsl  r18
    dec  r19
    brne S1
    sbi  PORTB, 2
    cbi  PORTB, 2
    out  PORTD, r22        ; bật cột
    lsr  r22
    inc  r21
    cpi  r21, 8
    brne T1E
    clr  r21
    ldi  r22, 0x80
T1E:
    reti
FONT: .db 0b11111100, 0b00010010, 0b00010001, 0b00010001, 0b00010010, 0b11111100, 0, 0`, 'LED ma trận hiện chữ A. Sửa bảng FONT để vẽ hình khác (bit 0 là hàng trên cùng).');
lab(G, 'x.pwm', 'PWM Timer0 chỉnh tốc độ motor bằng VR1', ['J7.3>J28.0', 'J7.0>J28.2', 'J7.1>J28.1', 'J86.0>J5.0', 'J7.3>J56.0', 'J28.4>J56.2'], HEAD() + `; PB3 = OC0A -> ENA, PB0 -> CTR_1, PB1 -> CTR_2
    ldi  r16, 0b00001011
    out  DDRB, r16
    sbi  PORTB, 0          ; CTR_1 = 1, CTR_2 = 0: quay thuận
    ldi  r16, (1<<COM0A1)|(1<<WGM01)|(1<<WGM00)
    out  TCCR0A, r16       ; fast PWM, không đảo
    ldi  r16, (1<<CS01)|(1<<CS00)
    out  TCCR0B, r16       ; 8 MHz / 64 / 256 = 488 Hz
    ldi  r16, (1<<REFS0)|(1<<ADLAR)
    sts  ADMUX, r16        ; canh trái, chỉ cần ADCH
LOOP:
    ldi  r16, (1<<ADEN)|(1<<ADSC)|(1<<ADPS2)|(1<<ADPS1)
    sts  ADCSRA, r16
W1: lds  r16, ADCSRA
    sbrc r16, ADSC
    rjmp W1
    lds  r16, ADCH
    out  OCR0A, r16
    rjmp LOOP`, 'CH1 là PWM ở ENA, CH2 là encoder kênh A. Xoay VR1: độ rộng xung đổi, motor nhanh chậm theo.', { tab: 'env', scope: { tb: 1e-3, ch2: true } });
lab(G, 'x.ee', 'EEPROM 25AA1024 qua SPI, đọc lại ra LCD', ['J5>J33', 'J7.4>J80.0', 'J7.5>J80.1', 'J7.7>J80.2', 'J7.6>J80.3'], HEAD() + `; PB4=/CS PB5=MOSI PB6=MISO PB7=SCK
    rcall LCD_INIT
    ldi  r16, 0b10110000
    out  DDRB, r16
    sbi  PORTB, 4
    ldi  r16, (1<<SPE0)|(1<<MSTR0)|(1<<SPR00)
    out  SPCR0, r16        ; mode 0, 500 kHz
; --- ghi chuỗi vào địa chỉ 0 ---
    cbi  PORTB, 4
    ldi  r17, 0x06         ; WREN
    rcall SPI
    sbi  PORTB, 4
    cbi  PORTB, 4
    ldi  r17, 0x02         ; WRITE
    rcall ADDR0
    ldi  ZH, high(MSG<<1)
    ldi  ZL, low(MSG<<1)
W1: lpm  r17, Z+
    mov  r20, r17
    rcall SPI
    tst  r20
    brne W1
    sbi  PORTB, 4
BUSY:                      ; chờ WIP = 0
    cbi  PORTB, 4
    ldi  r17, 0x05
    rcall SPI
    rcall SPI
    sbi  PORTB, 4
    sbrc r17, 0
    rjmp BUSY
; --- đọc lại, in ra LCD ---
    cbi  PORTB, 4
    ldi  r17, 0x03         ; READ
    rcall ADDR0
R1: rcall SPI
    tst  r17
    breq DONE
    rcall LCD_DATA
    rjmp R1
DONE:
    sbi  PORTB, 4
HERE:
    rjmp HERE
ADDR0:                     ; gửi lệnh R17 và 24 bit địa chỉ 0
    rcall SPI
    clr  r17
    rcall SPI
    clr  r17
    rcall SPI
    clr  r17
SPI:                       ; truyền và nhận 1 byte qua R17
    out  SPDR0, r17
S1: in   r16, SPSR0
    sbrs r16, SPIF0
    rjmp S1
    in   r17, SPDR0
    ret
MSG: .db "HCMUT EEPROM OK", 0
` + LCD('A') + DELAY, 'LCD hiện chuỗi được ghi vào rồi đọc lại từ EEPROM. Dữ liệu còn nguyên khi tắt nguồn kit.');
lab(G, 'x.rtc', 'Đồng hồ MCP79401 qua I2C, ngắt 1 Hz', ['J5>J33', 'J6.0>J79.1', 'J6.1>J79.2', 'J8.2>J79.0'], HEAD(`.org INT0addr
    rjmp SEC_ISR
`) + `; PC0=SCL PC1=SDA, MFP phát 1 Hz vào INT0 (PD2)
    rcall LCD_INIT
    ldi  r16, 32           ; SCL = 8 MHz / (16 + 2 x 32) = 100 kHz
    sts  TWBR, r16
    ldi  r17, 0x07         ; CONTROL: SQWEN = 1, 1 Hz
    ldi  r18, 0x40
    rcall RTC_WR
    ldi  r17, 0x02         ; giờ
    ldi  r18, 0x10
    rcall RTC_WR
    ldi  r17, 0x01         ; phút
    ldi  r18, 0x30
    rcall RTC_WR
    ldi  r17, 0x00         ; giây + bit ST = 1 cho chạy
    ldi  r18, 0x80
    rcall RTC_WR
    ldi  r16, (1<<ISC01)   ; cạnh xuống
    sts  EICRA, r16
    ldi  r16, (1<<INT0)
    out  EIMSK, r16
    sbi  PORTD, 2
    set
    sei
LOOP:
    tst  r22
    breq LOOP
    clr  r22
    ldi  r17, 0x84
    rcall LCD_CMD
    ldi  r17, 0x02
    rcall RTC_RD
    rcall BCD
    ldi  r17, ':'
    rcall LCD_DATA
    ldi  r17, 0x01
    rcall RTC_RD
    rcall BCD
    ldi  r17, ':'
    rcall LCD_DATA
    ldi  r17, 0x00
    rcall RTC_RD
    andi r18, 0x7F         ; bỏ bit ST
    rcall BCD
    rjmp LOOP
SEC_ISR:
    ldi  r22, 1
    reti
BCD:                       ; in 2 chữ số BCD trong R18
    mov  r17, r18
    swap r17
    andi r17, 0x0F
    subi r17, -'0'
    push r18
    rcall LCD_DATA
    pop  r17
    andi r17, 0x0F
    subi r17, -'0'
    rjmp LCD_DATA
RTC_WR:                    ; ghi R18 vào thanh ghi R17
    rcall I2C_START
    ldi  r16, 0xDE
    rcall I2C_TX
    mov  r16, r17
    rcall I2C_TX
    mov  r16, r18
    rcall I2C_TX
I2C_STOP:
    ldi  r16, (1<<TWINT)|(1<<TWSTO)|(1<<TWEN)
    sts  TWCR, r16
P1: lds  r16, TWCR
    sbrc r16, TWSTO
    rjmp P1
    ret
RTC_RD:                    ; đọc thanh ghi R17 vào R18
    rcall I2C_START
    ldi  r16, 0xDE
    rcall I2C_TX
    mov  r16, r17
    rcall I2C_TX
    rcall I2C_START        ; start lặp lại
    ldi  r16, 0xDF
    rcall I2C_TX
    ldi  r16, (1<<TWINT)|(1<<TWEN)   ; đọc 1 byte, trả NACK
    rcall I2C_GO
    lds  r18, TWDR
    rjmp I2C_STOP
I2C_START:
    ldi  r16, (1<<TWINT)|(1<<TWSTA)|(1<<TWEN)
    rjmp I2C_GO
I2C_TX:
    sts  TWDR, r16
    ldi  r16, (1<<TWINT)|(1<<TWEN)
I2C_GO:
    sts  TWCR, r16
G1: lds  r16, TWCR
    sbrs r16, TWINT
    rjmp G1
    ret
` + LCD('A') + DELAY, 'LCD hiện 10:30:00 rồi chạy từng giây theo xung MFP của RTC.');
/* ================= Module ngoài, thẻ SD ================= */
G = 'Mở rộng · thẻ SD, cảm ứng, module ngoài';
lab(G, 'y.servo', 'Servo SG90 theo VR1, xung 50 Hz từ Timer1', ['J8.5>J21.0', 'J8.5>J56.0', 'J86.0>J5.0'], HEAD() + `; OC1A (PD5) -> SERVO, ADC0 <- VR1
    sbi  DDRD, 5
    ldi  r16, high(19999)  ; 20 ms, 1 xung đếm = 1 us (prescaler 8)
    sts  ICR1H, r16
    ldi  r16, low(19999)
    sts  ICR1L, r16
    ldi  r16, (1<<COM1A1)|(1<<WGM11)
    sts  TCCR1A, r16
    ldi  r16, (1<<WGM13)|(1<<WGM12)|(1<<CS11)
    sts  TCCR1B, r16       ; fast PWM, TOP = ICR1
LOOP:
    ldi  r16, 0
    rcall ADC_READ
    mov  r18, r24          ; độ rộng xung = 500 + 2 x ADC (us)
    mov  r19, r25
    lsl  r18
    rol  r19
    subi r18, low(-500)
    sbci r19, high(-500)
    sts  OCR1AH, r19
    sts  OCR1AL, r18
    ldi  r16, 20
    rcall DELAY_MS
    rjmp LOOP
` + ADC + DELAY, 'Xoay VR1: cần servo ở tab Module ngoài quay theo. Máy hiện sóng cho thấy xung 0,5–2,5 ms lặp lại mỗi 20 ms.', { tab: 'mod', scope: { tb: 2.5e-3 } });
lab(G, 'y.sonar', 'Đo khoảng cách HC-SR04, hiện lên LCD', ['J5>J33', 'J8.2>J21.1', 'J8.6>J21.2', 'J8.6>J56.0'], HEAD() + `; PD2 -> TRIG, PD6 (ICP1) <- ECHO, LCD ở PORTA
    sbi  DDRD, 2
    cbi  DDRD, 6
    rcall LCD_INIT
LOOP:
    clr  r16
    sts  TCCR1A, r16
    ldi  r16, (1<<ICES1)|(1<<CS11)   ; bắt cạnh lên, 1 us mỗi xung đếm
    sts  TCCR1B, r16
    ldi  r16, (1<<ICF1)
    out  TIFR1, r16
    sbi  PORTD, 2          ; TRIG 10 us
    ldi  r16, 27
T1: dec  r16
    brne T1
    cbi  PORTD, 2
W1: sbis TIFR1, ICF1       ; chờ cạnh lên của ECHO
    rjmp W1
    lds  r18, ICR1L
    lds  r19, ICR1H
    ldi  r16, (1<<CS11)    ; đổi sang bắt cạnh xuống
    sts  TCCR1B, r16
    ldi  r16, (1<<ICF1)
    out  TIFR1, r16
W2: sbis TIFR1, ICF1
    rjmp W2
    lds  r24, ICR1L
    lds  r25, ICR1H
    sub  r24, r18          ; R25:R24 = độ rộng ECHO (us)
    sbc  r25, r19
    clr  r20               ; chia 58 ra cm
D1: sbiw r24, 58
    brcs D2
    inc  r20
    brne D1
    dec  r20               ; quá 255 cm thì giữ 255
D2: mov  r21, r20
    ldi  r17, 0x80
    rcall LCD_CMD
    ldi  ZH, high(MSG<<1)
    ldi  ZL, low(MSG<<1)
    rcall LCD_STR
    mov  r20, r21
    rcall PUT_NUM
    ldi  r17, 'c'
    rcall LCD_DATA
    ldi  r17, 'm'
    rcall LCD_DATA
    ldi  r16, 100
    rcall DELAY_MS
    rjmp LOOP
MSG: .db "Cach: ", 0, 0
` + LCD('A') + NUM('LCD_DATA') + DELAY, 'Kéo thanh khoảng cách ở tab Module ngoài: LCD hiện số cm. Máy hiện sóng đo được độ rộng ECHO, cứ 58 µs là 1 cm.', { tab: 'mod', scope: { tb: 1e-3 } });
lab(G, 'y.sd', 'Đọc file trong thẻ SD, gửi lên Terminal', [...U0, 'J7.4>J81.0', 'J7.5>J81.1', 'J7.7>J81.2', 'J7.6>J81.3'], HEAD() + `; PB4=/CS PB5=DI PB7=CLK PB6=DO. Thẻ có sẵn file HELLO.TXT nằm ở sector 49
    rcall UART_INIT
    ldi  r16, 0b10110000
    out  DDRB, r16
    sbi  PORTB, 4
    sbi  PORTB, 6          ; pull-up cho DO
    ldi  r16, (1<<SPE0)|(1<<MSTR0)|(1<<SPR10)
    out  SPCR0, r16        ; 125 kHz lúc khởi động thẻ
    ldi  r20, 10           ; ít nhất 74 xung khi /CS = 1
I1: ldi  r17, 0xFF
    rcall SPI
    dec  r20
    brne I1
    ldi  ZH, high(CMD0<<1)
    ldi  ZL, low(CMD0<<1)
    rcall CMD              ; về chế độ SPI, trả 0x01
    ldi  ZH, high(CMD8<<1)
    ldi  ZL, low(CMD8<<1)
    rcall CMD
I2: ldi  ZH, high(CMD55<<1)
    ldi  ZL, low(CMD55<<1)
    rcall CMD
    ldi  ZH, high(ACMD41<<1)
    ldi  ZL, low(ACMD41<<1)
    rcall CMD
    tst  r17               ; lặp tới khi thẻ sẵn sàng (0x00)
    brne I2
    ldi  r16, (1<<SPE0)|(1<<MSTR0)
    out  SPCR0, r16        ; tăng lên 2 MHz
    ldi  ZH, high(CMD17<<1)
    ldi  ZL, low(CMD17<<1)
    rcall CMD
R1: ldi  r17, 0xFF         ; chờ token 0xFE
    rcall SPI
    cpi  r17, 0xFE
    brne R1
R2: ldi  r17, 0xFF         ; in tới khi gặp byte 0
    rcall SPI
    tst  r17
    breq HERE
    rcall UART_TX
    rjmp R2
HERE:
    rjmp HERE
CMD:                       ; gửi 6 byte ở Z, R17 = byte trả lời
    sbi  PORTB, 4
    ldi  r17, 0xFF
    rcall SPI
    cbi  PORTB, 4
    ldi  r20, 6
C1: lpm  r17, Z+
    rcall SPI
    dec  r20
    brne C1
C2: ldi  r17, 0xFF
    rcall SPI
    sbrc r17, 7            ; bit 7 = 0 là byte trả lời
    rjmp C2
    ret
SPI:
    out  SPDR0, r17
S1: in   r16, SPSR0
    sbrs r16, SPIF0
    rjmp S1
    in   r17, SPDR0
    ret
CMD0:   .db 0x40, 0, 0, 0, 0, 0x95
CMD8:   .db 0x48, 0, 0, 0x01, 0xAA, 0x87
CMD55:  .db 0x77, 0, 0, 0, 0, 0x01
ACMD41: .db 0x69, 0x40, 0, 0, 0, 0x01
CMD17:  .db 0x51, 0, 0, 0, 49, 0x01
` + UART, 'Terminal in nội dung file HELLO.TXT. Đổi số 49 trong CMD17 thành 0 để đọc boot sector.', { tab: 'term' });

G = 'Tự làm';
lab(G, 'x.free', 'Bắt đầu trống, tự nối dây và viết code', [], `.include "m324padef.inc"
.org 0x0000
    rjmp MAIN
.org 0x0040
MAIN:
    ldi  r16, high(RAMEND)
    out  SPH, r16
    ldi  r16, low(RAMEND)
    out  SPL, r16

LOOP:
    rjmp LOOP`, 'Kéo từ chân này sang chân kia để cắm dây.');

function wires(spec) { // "J5>J37", "J5.0>J56.0", "J7.0>J13.0x4"
  const o = []; for (const s of spec) { const m = /^(\w+)(?:\.(\d))?>(\w+)(?:\.(\d))?(?:x(\d))?$/.exec(s), n = m[2] === undefined ? 8 : +(m[5] || 1), a = +(m[2] || 0), b = +(m[4] || 0); for (let i = 0; i < n; i++) if (!(m[1] === 'J5' || 1) || !(m[3] === 'J33' && b + i === 3)) o.push([`${m[1]}.${a + i}`, `${m[3]}.${b + i}`, n > 1 ? i : -1]); } return o;
}
root.LABS = { list: L, wires, lib: { HEAD, DELAY, LCD, UART, ADC } }; if (typeof module !== 'undefined') module.exports = root.LABS;
})(typeof window !== 'undefined' ? window : globalThis);
