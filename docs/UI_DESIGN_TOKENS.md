# UI Design Tokens — UAV-PMS Frontend (EVN Technical Operations)

> Chỉ chứa chuẩn giao diện thuần UI (đồng bộ quy chuẩn EVN/PMIS v3 theo Pilot `FE-REQ-215` và `.agent/rules/20-ux-ui-standards.md`).
> Nghiệp vụ, điều hướng và phân quyền: `docs/MASTER_SYSTEM_SPEC.md`, `docs/contracts/rbac-matrix.md`.
> Thay `docs/mainflows/UAVPMS_FE_UI_Refactor_v2.0.md` (đã xóa; lịch sử ở git).

## 1. Định hướng & Triết lý

- Giao diện vận hành kỹ thuật doanh nghiệp nhà nước chuẩn **EVN / ISA-101 HMI**: phẳng, độ tương phản WCAG 2.1 AA, tối ưu quét thông tin lâu dài và **CLS = 0 (Zero Layout Shift)**.
- **Không** gradient rực, glassmorphism, đổ bóng nặng trên Card tĩnh, pill/viền quanh trạng thái (tránh cảm giác AI) hay transition/animation thừa.
- Card/Bảng phẳng: nền `#ffffff`, viền `1px solid #cbd5e1`, `border-radius: 4px`, `box-shadow: none`.
- Desktop là mục tiêu chính (`1280px–1600px+`); laptop và màn hẹp dùng cuộn ngang cho bảng, form xếp chồng, panel GIS thu gọn.

## 2. Token (nguồn: `src/styles.scss`)

Không rải mã hex rời rạc trong component mới. Dùng biến CSS tập trung tại `src/styles.scss`:

| Nhóm | Biến & Giá trị chuẩn |
|---|---|
| Thương hiệu EVN | `--color-brand-primary` (`#164397`), `--color-brand-primary-strong` (`#0f3173`), `--color-accent-tint` (`#ebf2fc`) |
| Bề mặt | `--color-surface-app` (`#f4f6f9`), `--color-surface-panel` (`#ffffff`), `--color-surface-zebra` (`#f8fafc`), `--color-surface-table-header` (`#f1f5f9`), `--color-surface-row-hover` (`#edf2fa`) |
| Viền | `--color-border-default` (`#cbd5e1`), `--color-border-table` (`#d5dce6`), `--color-border-input` (`#788699`, ≥ 3:1 WCAG 1.4.11) |
| Chữ | `--color-text-primary` (`#0f172a`), `--color-text-body` (`#1e293b`), `--color-text-secondary` (`#475569`), `--color-text-muted` (`#59677a`) |
| Trạng thái | `--color-status-success` (`#15803d`), `--color-status-warning` (`#b45309`), `--color-status-danger` (`#b91c1c`), `--color-status-info` (`#164397`), `--color-status-neutral` (`#475569`) |
| Phông chữ | `--font-sans` (`Be Vietnam Pro`), `--font-mono` (`ui-monospace, 'Cascadia Mono', 'SFMono-Regular', Consolas, monospace`) |
| Khoảng cách / Bo góc | `--space-xs` 4px · `--space-sm` 8px · `--space-md` 16px · `--space-lg` 24px · `--space-xl` 32px · `--radius-sm` 4px · `--radius-md` 4px · `--shadow-panel` `none` |

Cần token mới → thêm vào `src/styles.scss`, không định nghĩa cục bộ trong trang.

## 3. Typography & Density

- **Sentence case** cho 100% tiêu đề cột `th`, nhãn Metadata/Form, nút bấm, đường dẫn và nhãn trạng thái. **Cấm `text-transform: uppercase`** trên văn bản tiếng Việt có dấu (tránh bết/dính dấu).
- Chỉ in hoa toàn phần đối với mã kỹ thuật ASCII (`DKT-20261208-N32S`, `LN-HCM-TDUC-171`, `HCM-TNP-171-T01`) và từ viết tắt chuyên ngành (`UAV`, `GPS`, `110kV`, `AI`, `GIS`).
- Dùng `--font-sans` (`Be Vietnam Pro`, local weight `400..800`, **không dùng weight `900`**, bao gồm cả `.ant-select-selection-search-input`) kết hợp `font-variant-numeric: tabular-nums` (`.uav-code`, `.uav-num`, `.mono-value`, `.tabular-nums`) cho mã kỹ thuật, ngày giờ và số liệu định lượng. Chỉ dùng `--font-mono` (`.coord-mono`, `.gps-coords-text`) cho tọa độ GPS thô; không thêm font CDN ngoài để giữ initial bundle `< 900 kB`.
- **Cỡ chữ tối thiểu**: nội dung, ô bảng `th`/`td`, form control và button `>= 13px`; metadata/nhãn phụ `>= 12px` (không dùng `< 12px`). Chiều cao dòng: `1.3–1.4` cho tiêu đề/nhãn, `1.5` cho mô tả nhiều dòng; nhãn tiếng Việt dài xuống dòng tự nhiên, không cắt mất nghĩa.

## 4. Quiet Chrome, Header & Summary Card

- Khung trang: `PageHeader → Toolbar → FilterBar → DataTable / DetailTabs → Pagination` trong `.ops-page` (`max-width: 1600px`).
- **Page Header**:
  - H1 (`20px`, `font-weight: 700`, `#0f172a`) ưu tiên hiển thị **Tên đối tượng** (không lặp lại mã ngắn đã hiện ở Breadcrumb và Summary Card).
  - Trạng thái (dạng chữ màu §7) đặt cạnh H1.
  - Nhóm nút bên phải `.head-actions`: `Quay lại` (Secondary) → nút hủy (**Danger Outline**: nền `#ffffff`, chữ `#b91c1c`, viền `#dc2626`) → nút phụ (Secondary) → **tối đa 1 nút Primary** (`#164397`) ngoài cùng bên phải. **Không** dùng vạch dọc divider giữa các nút.
- **Metadata / Summary Card** (`.line-overview-card` / `.line-meta-grid`):
  - Lưới **4 cột** trên Desktop (`repeat(4, minmax(0, 1fr))` ở `1024px+`, 2 cột dưới `1024px`, 1 cột dưới `640px`). Cân đối số ô ngắn (4 hoặc 8 ô) tránh hàng lẻ lệch gap.
  - Tách bạch rõ mốc ngày: `Ngày bắt đầu` (`dd/MM/yyyy`), `Ngày kết thúc dự kiến` (`dd/MM/yyyy`), `Ngày kết thúc thực tế` (`dd/MM/yyyy` / `dd/MM/yyyy HH:mm`, hoặc `—`).
  - Khối `Mô tả` / `Lý do` dài dùng `.meta-item--full` / `.meta-full-section` (`grid-column: 1 / -1`): trải **100% chiều rộng Card**, **không `max-width: 75ch`**, **không vẽ `border-top`**.
- **Form & Khóa nghiệp vụ**:
  - Form có bản đồ chia **7 : 5** (`1024px+`), bản đồ sticky `top: 20px` bật `cooperativeGestures` tiếng Việt. Input/Select/Date cao `40px` (toolbar `36px`), viền `#788699`, focus `outline: 2px solid #164397`.
  - Ẩn chức năng ngoài quyền RBAC. Khi khóa trường theo trạng thái nghiệp vụ: nền `#f1f5f9`, viền `#cbd5e1`, chữ `#1e293b` rõ nét (`opacity: 1`); **không** gắn nhãn/badge `🔒 Đã khóa` hay `Đã chốt`.
- Bảng danh sách tài sản/nhiệm vụ chỉ giữ 1 thao tác **`Chi tiết`** ở cột *Thao tác*, hiển thị bằng **link chữ `.app-btn-action`** (không dùng nút viền `.app-btn-secondary`). Sửa, xóa mềm, ngừng hoạt động đặt trong màn Chi tiết (`region-detail`, `line-detail`, `tower-detail`, `drone-detail`).
- Bản đồ luồng Mission (trừ `/gis`): pin cột **Đầu `#1d4f91` / Giữa `#0284c7` / Cuối `#0f766e`**.
- Bản đồ `/gis` (FE-REQ-207 bản chốt, thay FE-REQ-206): toàn màn hình, không footer; mọi tuyến **1 màu** `--color-gis-line` `#7c3aed`. **2 mức lỗi** theo severity BE: `Cần theo dõi` ký hiệu `--color-gis-watch` `#ea580c` (dây ×1.6), `Khẩn cấp` `--color-gis-emergency` `#b91c1c` dạng bia vòng trắng (dây ×2); viền ký hiệu `--color-gis-symbol-outline` `#1e293b`. Cột thường nền trắng viền tím; nút Tỉnh nền `--color-brand-primary` chữ trắng; nút Phường và thẻ số lộ nền trắng, có lỗi → viền màu mức; hover/chọn = quầng `--color-brand-primary` ~35% (không vàng). Chữ mức lỗi ngoài bản đồ theo §7 (`Cần theo dõi` `#b45309`, `Khẩn cấp` `#b91c1c`). Không icon lỗi, không cluster, không nhấp nháy, không emoji. MapLibre không đọc biến CSS nên giá trị lặp trong `src/app/shared/gis/gis-style.ts` — đổi màu phải sửa cả hai.
- Chip lọc (segmented): dùng kiểu nút nhóm chung, đang chọn = brand + `aria-pressed`; không nền đỏ/cam.
- Không thêm nút điều khiển kỹ thuật thừa (ví dụ nút `Ngắt MQTT`); vòng đời kết nối do trạng thái nhiệm vụ quyết định (`C-04`).
- Dùng lại component chung trong `src/app/shared/components/`; cấm bản sao theo từng trang.

## 5. Data Table, Tab & Zero Layout Shift

- Khóa hình học: `html { scrollbar-gutter: stable; }` (**không** đặt `scrollbar-gutter: stable` lên container cuộn ngang của bảng như `.app-table-scroll` / `.detail-tab-stage` để tránh hụt mép phải ~15px), `table-layout: fixed` (`<colgroup>` khóa cột cố định), header `40px` nền `#f1f5f9` Sentence case, dòng `44px`, viền ngang `1px solid #d5dce6`, zebra `#f8fafc`, hover `#edf2fa`, **không kẻ dọc**.
- Căn lề (`th` khớp `td`): văn bản và mã định danh căn trái; dữ liệu ngắn biết trước độ dài gồm ngày giờ (`.col-date`), số lượng / thứ tự / tỷ lệ % (`.col-num`), trạng thái (`.col-status`) và cột Thao tác (`.col-action`) căn **giữa** (`text-align: center`). Bảng danh sách chỉ hiện thông tin gọn dạng chữ phẳng + thao tác `Chi tiết` (`.app-btn-action`), thông tin đầy đủ đặt ở trang Chi tiết.
- Trang chi tiết có ≥ 2 danh sách con (Đợt kiểm tra, Khu vực, Đường dây, Vị trí cột): đặt phần Thông tin ở trên, phía dưới gom thành **1 Card Tab ngang liền khối** (`.app-table-card.detail-tabs-card`: `.detail-tab-bar` + `.detail-tab-toolbar` + bảng đầy đủ cột đồng nhất với trang list chính).
- Phân trang: mặc định **`pageSize = 20`** *(Human Owner Bu 2026-12-14)*, bọc vùng bảng bằng `.app-table-stage` / `.detail-tab-stage` (`min-height: 480px`), luôn giữ `.app-pagination-footer` (`min-height: 44px`), `@for` dùng `track` theo ID duy nhất.
- Mặc định mới nhất / gần nhất lên đầu (`DESC`, `C-05`).
- Chọn nhiều dòng chỉ khi có thao tác hàng loạt.
- Luôn có trạng thái loading, empty, error, 403; cuộn ngang trên màn hẹp.

## 6. Filter

- Gom tìm kiếm và bộ lọc trong **1 hàng** (`height: 36px` control, viền `#788699`), chỉ hiện filter liên quan đến trang (Khu vực, Trạng thái, Khoảng ngày, Người phụ trách, UAV, Tìm kiếm).
- Có nút đặt lại, hiển thị filter đang áp dụng, debounce ô tìm kiếm, lọc phía server với danh sách lớn.
- Ô tìm kiếm ghi rõ trường tìm kiếm (không dùng dấu `...`/`…`) và thẳng hàng với filter bar chung của ứng dụng.

## 7. Status (Chỉ dùng chữ màu — Không dùng pill / viền / nền hộp)

- Hiển thị bằng **chữ màu ngữ nghĩa**: `font-family: inherit`, `font-weight: 600`, `background: transparent`, `border: none`, `padding: 0`, `cursor: default`.
- Màu chữ: thành công `#15803d`, cảnh báo `#b45309`, nguy hiểm `#b91c1c`, thông tin `#164397` / `#1d4ed8`, trung tính `#475569`.
- Không truyền đạt trạng thái chỉ bằng màu; luôn có chữ. Mission `Completed` luôn là `Hoàn thành`.
- Cấm `"AI Review"` sau khi duyệt và cấm `"N/A"`; field thiếu hiển thị `—` hoặc `Thiếu dữ liệu`.

| Nhóm | Ví dụ |
|---|---|
| Thành công | Ready, Healthy, Available, Accepted, Completed |
| Cảnh báo | Warning, Postponed, Incomplete |
| Nguy hiểm | Critical, NotReady, Failed, Unavailable, Emergency |
| Thông tin | Active, InProgress, Evaluating, Pending |
| Trung tính | Draft, Unknown, Cancelled |

## 7a. Liên kết chéo

- Mọi mã thực thể hiển thị (cột, tuyến, khoảng cột, lỗi, phiếu, nhiệm vụ, dự án, UAV, khu vực) dùng `app-entity-link` (`src/app/shared/components/entity-link/`) hoặc link màu `#164397` (`--font-sans` + `tabular-nums`); không tự viết `routerLink` sai bảng chuẩn.
- Route lấy từ bảng tập trung của component: tower `/towers/:id`, line `/lines/:id`, span `/lines/:lineId?span=`, anomaly `/ai-review/:id`, ticket `/maintenance/:id`, mission `/missions/:id`, project `/projects/:id`, drone `/drones/:id`, region `/admin/regions/:id`.
- Role không vào được route đích (`ROUTE_ROLES`) → hiện chữ thường, không link (không để người dùng bấm rồi gặp 403). Thiếu nhãn → `—`.
- Bản đồ `/gis` nhận deep link `?tower= | ?line= | ?span= | ?anomaly=`. Link `Xem trên bản đồ` ở trang chi tiết và quét toàn app → FE-REQ-211.

## 8. Lỗi, Loading, Empty, Accessibility

- Lỗi: `401` → luồng phiên; `403` → màn từ chối truy cập; `404` → không tìm thấy; `409` → xung đột; `400` → lỗi nhập; `5xx` → lỗi hệ thống. Không lộ stack trace, không nuốt lỗi thành danh sách rỗng.
- Toast cho thông tin thoáng qua; lỗi cần hành động hiển thị cố định tại chỗ.
- Loading: skeleton cho trang, spinner cho thao tác, khóa nút khi đang gửi.
- Empty: nói rõ cái gì trống, có do filter không, và thao tác nào giải quyết.
- WCAG 2.2 AA: bàn phím, focus nhìn thấy (`outline: 2px solid #164397`), label form, header bảng, focus trap trong dialog, đủ tương phản.
