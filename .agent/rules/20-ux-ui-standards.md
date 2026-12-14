---
trigger: always_on
---

# Quy chuẩn UX/UI Hệ thống UAV-PMS (Chuẩn Kỹ thuật EVN / PMIS)

> Quy chuẩn bắt buộc áp dụng cho **mọi màn hình hiện tại và mọi tính năng/sửa đổi FE trong tương lai** tại `D:\UavPms_FEE` (trừ khi Human Owner có yêu cầu trực tiếp khác với rule này). Tài liệu tham chiếu token chi tiết: `docs/UI_DESIGN_TOKENS.md`. Mẫu chuẩn thực tế: `/projects/:id` và `/projects/new` (`/projects/:id/edit`).

## 1. Triết lý thiết kế & Bề mặt (Utility-First EVN)

- Phong cách công nghiệp doanh nghiệp nhà nước: **phẳng, rõ, mật độ hợp lý**, ưu tiên tốc độ quét thông tin và chống mỏi mắt ca dài.
- **Cấm tuyệt đối** hiệu ứng AI/startup hào nhoáng: không gradient rực, không glassmorphism, không đổ bóng nặng trên Card tĩnh, không bo góc lớn, không transition/animation thừa.
- Bề mặt phẳng: Card/Bảng dùng `background: #ffffff`, `border: 1px solid #cbd5e1`, `border-radius: 4px`, `box-shadow: none`. Nền trang dùng `#f4f6f9` (trừ màn `/gis` toàn màn hình).

## 2. Typography tiếng Việt & Số liệu

- Phông chính: `'Be Vietnam Pro'` (`--font-sans`, nạp local weight `400..800`, **không dùng `font-weight: 900`**; áp đồng bộ cho cả control chọn `.ant-select` và `.ant-select-selection-search-input`). Sentence case cho 100% nhãn, tiêu đề cột `th`, nút bấm, trạng thái, đường dẫn.
- **Cấm `text-transform: uppercase`** trên nhãn và tiêu đề cột tiếng Việt có dấu (chỉ in hoa mã định danh ASCII như `DKT-...`, `LN-...`, `HCM-...` và từ viết tắt chuyên ngành UAV, GPS, 110kV, AI, GIS).
- **Mã kỹ thuật, ngày giờ, số liệu định lượng**: dùng **`--font-sans` kèm `font-variant-numeric: tabular-nums`** (`.uav-code`, `.uav-num`, `.mono-value`, `.tabular-nums`) để đồng nhất một mặt chữ trên toàn hệ thống mà vẫn thẳng hàng cột số. **`--font-mono` (`ui-monospace, 'Cascadia Mono', 'SFMono-Regular', Consolas, monospace`) chỉ dùng riêng cho tọa độ GPS thô** (`.coord-mono`, `.gps-coords-text`). Không tải CDN font ngoài và giữ initial bundle `< 900 kB`.
- **Cỡ chữ tối thiểu**: nội dung chính, ô bảng `td`, tiêu đề cột `th`, ô nhập liệu và nút bấm **tối thiểu `13px`**; nhãn phụ / metadata / chú thích **tối thiểu `12px`** (cấm dùng cỡ chữ `< 12px`). `line-height`: tối thiểu `1.3–1.4` cho tiêu đề/nhãn, `1.5` cho văn bản mô tả nhiều dòng.

## 3. Hệ màu chuẩn EVN / ISA-101 (WCAG 2.1 AA)

| Vai trò | Mã Hex | CSS Variable (`src/styles.scss`) |
|---|---|---|
| Nền trang | `#F4F6F9` | `--color-surface-app` |
| Nền Card / Bảng lẻ / Input | `#FFFFFF` | `--color-surface-panel` |
| Nền Zebra dòng chẵn | `#F8FAFC` | `--color-surface-zebra` |
| Nền Header bảng / Ô khóa | `#F1F5F9` | `--color-surface-table-header` |
| Nền Hover dòng bảng | `#EDF2FA` | `--color-surface-row-hover` |
| Viền Card / Khung bảng | `#CBD5E1` | `--color-border-default` |
| Viền ngang dòng bảng | `#D5DCE6` | `--color-border-table` |
| Viền Input / Select / Date | `#788699` | `--color-border-input` |
| Chữ chính (H1–H3, giá trị) | `#0F172A` | `--color-text-primary` |
| Chữ nội dung bảng / Ô khóa | `#1E293B` | `--color-text-body` |
| Chữ nhãn Metadata / `th` | `#475569` | `--color-text-secondary` |
| Chữ phụ / `—` / Placeholder | `#59677A` | `--color-text-muted` |
| EVN Primary / Link | `#164397` (hover `#0F3173`) | `--color-brand-primary` / `--color-brand-primary-strong` |
| Nguy hiểm (Danger) | `#B91C1C` (viền `#DC2626`) | `--color-status-danger` |

## 4. Trạng thái (Status — Không dùng Pill / Viền / Nền hộp)

- Hiển thị **CHỈ bằng chữ màu ngữ nghĩa đậm** (`font-weight: 600`, `background: transparent`, `border: none`, `padding: 0`, `cursor: default`). **Cấm** bọc pill, chip, chấm màu viền hộp hay khung viền quanh nhãn trạng thái (tránh cảm giác AI và tránh nhầm với Button).
- Bảng màu chữ: Thành công `#15803D`, Cảnh báo `#B45309`, Nguy hiểm `#B91C1C`, Thông tin `#164397` / `#1D4ED8`, Trung tính `#475569`.
- Giá trị thiếu luôn hiển thị `—`, không dùng `N/A`.

## 5. Page Header & Thứ tự Nút

- Vùng nội dung `.ops-page`: `max-width: 1600px`, căn giữa.
- **Tiêu đề H1** (`20px` Bold `#0F172A`): ưu tiên hiển thị **Tên đối tượng** (không lặp mã ngắn nếu Breadcrumb và Summary Card đã hiển thị mã đó).
- Trạng thái (dạng chữ màu) đặt ngay cạnh H1 trên cùng hàng `.page-title-row`.
- **Thứ tự nút bên phải Header**: từ trái sang phải `Quay lại danh sách` (Secondary) → `Hủy ...` (**Danger Outline**: nền `#FFFFFF`, chữ `#B91C1C`, viền `#DC2626`) → `Chỉnh sửa` (Secondary) → **duy nhất 1 nút Primary** (`#164397`) ngoài cùng bên phải. **Không** chèn vạch dọc divider giữa các nút.
- Nút Danger Solid (`#B91C1C`, chữ `#FFFFFF`) chỉ dùng bên trong Modal xác nhận phá hủy.

## 6. Metadata / Summary Card (Trang chi tiết)

- Dùng lưới **4 cột** cân đối trên Desktop (`repeat(4, minmax(0, 1fr))` ở `1024px+`, 2 cột ở màn hẹp hơn). Sắp xếp đủ bộ 4 hoặc 8 ô trường ngắn tránh hàng lẻ lệch gap.
- Tách bạch rõ các mốc ngày khi có dữ liệu: `Ngày bắt đầu` (`dd/MM/yyyy`), `Ngày kết thúc dự kiến` (`dd/MM/yyyy`), `Ngày kết thúc thực tế` (`dd/MM/yyyy` hoặc `dd/MM/yyyy HH:mm`, hiện `—` khi chưa kết thúc).
- **Mô tả / Ghi chú dài** (`.meta-item--full` / `.meta-full-section`): đặt full `100%` chiều rộng Card (`grid-column: 1 / -1`), **không giới hạn `max-width: 75ch`**, **không vẽ đường gạch ngang** `border-top` phân cách phía trên; dùng nhịp `gap` đồng đều với lưới bên trên.

## 7. Bảng dữ liệu, Tab & Chống nhảy bố cục (Zero Layout Shift)

- Toàn cục: `html { scrollbar-gutter: stable; }`. **Cấm** đặt `scrollbar-gutter: stable` lên vùng cuộn ngang của bảng (`.app-table-scroll`, `.detail-tab-stage`) để tránh tạo khoảng hụt mép phải ~15px trên header và đường kẻ dòng.
- Cấu trúc bảng chuẩn: `table-layout: fixed` (dùng `<colgroup>` khóa cột cố định, cột tên để `auto`), `th` cao `40px` nền `#F1F5F9` Sentence case, dòng `td` cao `44px`, viền ngang `1px solid #D5DCE6`, zebra `#F8FAFC` dòng chẵn, hover `#EDF2FA`, **không kẻ dọc**.
- **Căn lề theo bản chất dữ liệu (`th` luôn khớp `td`)**: văn bản tự do và mã định danh căn **trái**; dữ liệu ngắn biết trước độ dài gồm **ngày giờ (`.col-date`), số lượng / thứ tự / tỷ lệ % (`.col-num`), trạng thái (`.col-status`) và cột Thao tác (`.col-action`) bắt buộc căn GIỮA** (`text-align: center`, kết hợp `tabular-nums` cho `.col-date` và `.col-num`).
- **Bảng danh sách tinh gọn**: chỉ hiển thị thông tin nhận diện cốt lõi dạng chữ phẳng kèm cột **`Thao tác`** ngoài cùng bên phải chứa duy nhất link chữ **`Chi tiết`** (`.app-btn-action`, không dùng nút viền `.app-btn-secondary`); toàn bộ thông tin đầy đủ và thao tác nghiệp vụ đặt ở trang Chi tiết. Mã đối tượng ở cột 1 dùng `<app-entity-link>` hoặc `<a class="detail-code-link" [routerLink]>` màu `#164397`, `hover:underline` (`--font-sans` + `tabular-nums`).
- **Trang chi tiết có từ 2 danh sách con trở lên** (Đợt kiểm tra, Khu vực, Đường dây, Vị trí cột): đặt thông tin tổng quan ở trên, phía dưới gom thành **1 Card Tab ngang liền khối** (`.app-table-card.detail-tabs-card`: thanh `.detail-tab-bar` + thanh tìm kiếm/lọc `.detail-tab-toolbar` + bảng có cấu trúc cột đầy đủ nhất quán với trang danh sách chính bên ngoài). Mặc định mở Tab 1 và chỉ hiển thị bảng của tab đang chọn để trang gọn nhẹ.
- **Phân trang chống nhảy div**: mặc định **`pageSize = 20`** *(Human Owner Bu 2026-12-14)*, khóa vùng bảng bằng `.app-table-stage` hoặc `.detail-tab-stage` (`min-height: 480px`), luôn giữ `.app-pagination-footer` (`min-height: 44px`), vòng `@for` dùng `track` theo ID duy nhất. Thanh lọc/tìm kiếm đặt gọn trên **1 hàng** (`height: 36px`).

## 8. Form nhập liệu & Phân tách RBAC / Trạng thái

- Bố cục Form có bản đồ tham chiếu chia **7 : 5** trên `1024px+`, bản đồ sticky `top: 20px` bật `cooperativeGestures` tiếng Việt.
- Input / Select / DateInput trong Form cao `40px` (trong Toolbar lọc cao `36px`), `border: 1px solid #788699`, `border-radius: 4px`, focus `outline: 2px solid #164397`, lỗi viền `#DC2626` + chữ `#B91C1C`. Danh sách checkbox giới hạn `max-height: 240px; overflow-y: auto; scrollbar-gutter: stable;`.
- **RBAC**: ẩn hoàn toàn nút/chức năng nếu role không có quyền.
- **Trạng thái khóa nghiệp vụ** (ví dụ Đợt kiểm tra đang `Đang triển khai`): có 1 banner giải thích ngắn ở đầu Form; các ô/checkbox bị khóa hiển thị **nền `#F1F5F9`, viền `#CBD5E1`, chữ `#1E293B` đọc rõ nét** (`opacity: 1`). **Không** gắn thêm badge/nhãn `🔒 Đã khóa` hay `Đã chốt` lên từng ô.
- Form Footer đặt dưới cùng Form: `Hủy bỏ` (Secondary) bên trái, nút hành động chính (Primary `#164397`) bên phải.
