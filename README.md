# Kit vi xử lý ATmega324P

Mô phỏng kit thí nghiệm vi xử lý ATmega324P (Microcontroller Development Board 2.0.0) chạy hoàn toàn trên trình duyệt: cắm dây, viết hợp ngữ AVR, nạp `.hex`, đo bằng máy hiện sóng 2 kênh, VOM và terminal nối tiếp.

## Chạy

Trang tĩnh, không cần cài đặt hay build. Mở `index.html` bằng trình duyệt, hoặc đưa cả thư mục lên GitHub Pages, Vercel.

Trên Vercel: Framework Preset chọn **Other**, để trống Build Command và Output Directory.

## Các file

| File | Nội dung |
|---|---|
| `index.html`, `style.css` | Khung trang và giao diện |
| `core.js` | CPU ATmega324P và ngoại vi: timer, USART, ADC, SPI, TWI, ngắt, EEPROM, watchdog |
| `asm.js`, `defs.js` | Assembler cú pháp AVRASM2, dịch ngược, đọc Intel HEX, bảng tên thanh ghi |
| `kit.js` | Header, dây nối và các khối trên kit |
| `mods.js` | Thẻ SD, cảm ứng TFT, module ngoài: servo, HC-SR04, rơ-le, DHT11, động cơ bước |
| `board.js`, `font.js` | Vẽ bo mạch, đèn, LCD, dây |
| `scope.js` | Máy hiện sóng |
| `labs.js` | Các bài LAB: dây nối, code mẫu, điều cần quan sát |
| `app.js` | Nối giao diện với phần mô phỏng |

Muốn thêm hoặc sửa bài lab thì sửa `labs.js`. Dây ghi dạng `J5>J37` (cáp 8 dây) hoặc `J5.0>J56.0` (một dây).

## Giới hạn

- Không dịch code C, chỉ nhận hợp ngữ hoặc file `.hex`.
- Phần điện chỉ tính mức áp, dòng qua LED/ULN2803/buzzer và pull-up. Không tính nhiễu, sụt áp nguồn hay thời gian lên của cạnh do tụ ký sinh.
- Servo, HC-SR04, rơ-le, DHT11, động cơ bước và thạch anh 32,768 kHz không có trên kit thật.
- Encoder motor 330 xung/vòng và thông số động cơ là giá trị giả định.
- Bài lưu trong trình duyệt của từng máy, không đồng bộ.
