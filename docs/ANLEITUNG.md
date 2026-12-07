# Hướng dẫn cài đặt & sử dụng (Anleitung)

Trang web gồm 3 phần:

| Phần | Ở đâu | Ai sửa |
|---|---|---|
| Trang web (giao diện) | GitHub Pages (miễn phí) | Gần như không bao giờ cần sửa |
| Bảng giá, chỗ trống mỗi giờ, giờ mở cửa | **Google Sheet** | Nhân viên, hằng ngày |
| Lịch hẹn | **Google Calendar** | Tự động + nhân viên |

Khách đặt lịch → Apps Script kiểm tra còn chỗ → tạo sự kiện trong Google Calendar → ghi vào tab "Buchungen" → gửi e-mail xác nhận cho khách (nếu khách nhập e-mail).

---

## A. Cài đặt lần đầu (khoảng 15 phút, chỉ làm một lần)

### 1. Tạo lịch riêng cho tiệm (khuyên dùng)
1. Mở https://calendar.google.com bằng tài khoản Google **của tiệm**.
2. Bên trái: **Lịch khác → + → Tạo lịch mới**, đặt tên `Nagelstudio Termine`.
3. Vào **Cài đặt lịch đó → Tích hợp lịch** → copy **ID lịch** (dạng `...@group.calendar.google.com`).
4. Chia sẻ lịch này với điện thoại của nhân viên nếu muốn (Cài đặt → Chia sẻ với người cụ thể).

### 2. Tạo Google Sheet
1. Mở https://sheets.new (cùng tài khoản tiệm). Đặt tên `Nagelstudio Website`.
2. Menu **Erweiterungen / Tiện ích → Apps Script**.
3. Xóa hết code có sẵn, dán toàn bộ nội dung file [`apps-script/Code.gs`](../apps-script/Code.gs). Bấm 💾 Lưu.
4. (Tùy chọn) Biểu tượng ⚙️ **Projekteinstellungen** → bật "appsscript.json im Editor anzeigen", rồi dán nội dung [`apps-script/appsscript.json`](../apps-script/appsscript.json).
5. Quay lại Sheet, tải lại trang (F5). Sẽ thấy menu mới **💅 Nagelstudio** → bấm **Tabellen einrichten**.
   Google sẽ hỏi quyền (Sheet, Calendar, gửi mail) → chọn tài khoản → *Erweitert → Zu … wechseln (unsicher)* → *Zulassen*. Đây là script của chính bạn nên an toàn.
6. Tab **Einstellungen**: dán **ID lịch** ở bước 1 vào dòng `Kalender-ID`. Kiểm tra địa chỉ, số điện thoại, giờ mở cửa.

### 3. Đưa script lên làm "Web-App"
1. Trong Apps Script: **Bereitstellen → Neue Bereitstellung** → bánh răng ⚙️ → **Web-App**.
2. *Ausführen als*: **Ich** (tài khoản tiệm). *Zugriff*: **Jeder** (Anyone).
3. Bấm **Bereitstellen** → copy **URL der Web-App** (dạng `https://script.google.com/macros/s/.../exec`).
4. Mở URL đó trong trình duyệt: phải thấy chữ `{"ok":true, ...}` → thành công.

> ⚠️ Mỗi khi **sửa code** trong Apps Script, phải vào **Bereitstellen → Bereitstellungen verwalten → ✏️ → Version: Neue Version → Bereitstellen**, nếu không web vẫn chạy code cũ. (Sửa **Sheet** thì **không** cần làm gì — web cập nhật ngay.)

### 4. Nối trang web với script
1. Trên GitHub, mở file `assets/js/config.js` → ✏️ Edit.
2. Dán URL vào: `API_URL: "https://script.google.com/macros/s/.../exec"` → **Commit changes**.
3. Khi `API_URL` để trống, web chạy **chế độ demo** (giá mẫu, không lưu gì) — tiện để xem thử.

### 5. Bật GitHub Pages (đưa web lên mạng miễn phí)
1. Repo → **Settings → Pages** → *Source*: **Deploy from a branch** → Branch `main`, thư mục `/ (root)` → Save.
2. Sau 1–2 phút web có địa chỉ `https://jesso0312.github.io/NailsWebsite/`.
3. Muốn tên miền riêng (vd. `na-nails-merseburg.de`): mua domain (~1 €/tháng), rồi nhập vào ô *Custom domain* ở cùng trang.

### 6. Trước khi công bố
- Điền chỗ tô vàng trong `impressum.html` và `datenschutz.html` (tên chủ tiệm, e-mail…). Ở Đức **bắt buộc** có Impressum và Datenschutz.
- Thay **giá mẫu** trong tab *Leistungen* bằng giá thật của tiệm.
- Đặt thử một lịch, kiểm tra nó hiện trong Google Calendar.

---

## B. Nhân viên dùng hằng ngày (không cần biết code)

Mọi thứ đều sửa trong Google Sheet (có app Google Sheets trên điện thoại). Lưu là web cập nhật ngay.

### Sửa giá / thêm dịch vụ mới → tab **Leistungen**
| Kategorie | Leistung | Preis | Dauer (Min.) | Beschreibung | Anzeigen |
|---|---|---|---|---|---|
| Shellac | Shellac Hände | 25 € | 45 | Inklusive kleiner Maniküre | Ja |

- Thêm dịch vụ: thêm một dòng mới. Cùng `Kategorie` sẽ nằm chung nhóm. Nhóm mới tự có màu sơn mới ở đầu trang.
- Tạm ẩn dịch vụ: ghi `Nein` ở cột *Anzeigen*.
- Giá có thể ghi tự do: `25 €`, `ab 30 €`, `+ 5 €`, `ab 2 € / Nagel`.
- *Dauer* (phút) dùng để tính độ dài cuộc hẹn trong Calendar.

### Số chỗ trống mỗi giờ (bình thường) → tab **Plätze Woche**
| Uhrzeit | Mo | Di | Mi | Do | Fr | Sa | So |
|---|---|---|---|---|---|---|---|
| 09:00 | 3 | 3 | 3 | 3 | 3 | 3 | 0 |
| 10:00 | 3 | 3 | 3 | 3 | 3 | 3 | 0 |

Số = có bao nhiêu khách được **bắt đầu** trong giờ đó (thường = số thợ). `0` = không nhận khách online giờ đó.

### Thay đổi cho một ngày cụ thể → tab **Plätze Tage**
Ví dụ hôm nay chỉ có 1 thợ, hoặc nghỉ lễ:

| Datum | Uhrzeit | Plätze | Notiz |
|---|---|---|---|
| 12.12.2026 |  | 1 | Chỉ 1 thợ cả ngày |
| 13.12.2026 | 14:00 | 0 | Họp, không nhận khách |
| 24.12.2026 |  | 0 | Nghỉ Giáng sinh |

- Để trống *Uhrzeit* = áp dụng **cả ngày**. Có *Uhrzeit* = chỉ giờ đó (ưu tiên hơn).
- Nhanh nhất: menu **💅 Nagelstudio → Heute: alle Plätze auf 0** = hôm nay ngừng nhận lịch online.
- Ngày đã qua có thể xóa dòng cho gọn (không bắt buộc).

### Khách gọi điện đặt lịch / khách hủy
- **Khách gọi điện**: thêm cuộc hẹn trực tiếp vào lịch *Nagelstudio Termine* trong Google Calendar → web **tự trừ** một chỗ ở giờ đó.
- **Khách hủy**: xóa sự kiện trong Google Calendar → chỗ đó **tự trống lại**.
- Cách tính: chỗ trống = số trong Sheet − số cuộc hẹn **bắt đầu** trong giờ đó trong lịch.

### Đổi giờ mở cửa, địa chỉ, câu nhắc → tab **Einstellungen**
Ở đây còn có: số ngày cho đặt trước (`Tage im Voraus buchbar`, mặc định 14), đặt trước tối thiểu bao nhiêu phút (`Mindestvorlauf`, mặc định 60), e-mail tiệm muốn nhận thông báo mỗi lần có lịch mới.

### Kiểm tra nhanh
Menu **💅 Nagelstudio → Test: freie Plätze anzeigen** hiện số chỗ trống 3 ngày tới.

---

## C. Câu hỏi thường gặp
- **Tốn tiền không?** Không. GitHub Pages, Google Sheets, Apps Script, Calendar đều miễn phí. Giới hạn của Google: ~100 e-mail/ngày với tài khoản thường — đủ cho một tiệm.
- **Hai khách bấm cùng lúc giờ cuối cùng?** Script khóa và kiểm tra lại trước khi lưu; người thứ hai nhận thông báo "giờ này vừa có người đặt".
- **Web không hiện giờ trống?** Mở URL Web-App, xem lỗi trong `"error"`. Hay gặp nhất: sai `Kalender-ID`, hoặc quên tạo "Neue Version" sau khi sửa code.
