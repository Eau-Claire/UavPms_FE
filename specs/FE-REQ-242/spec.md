# [FE-REQ-242] Chuẩn hóa phông chữ Be Vietnam Pro, cỡ chữ tối thiểu và căn lề bảng

- **Req ID**: `FE-REQ-242`
- **Status**: `FROZEN` (Bu `DUYỆT FROZEN FE-REQ-242` ngày 2026-12-13 · Q-242 duyệt nguyên văn quy tắc cập nhật `20-ux-ui-standards.md` & `UI_DESIGN_TOKENS.md`)
- **Risk Tier**: `Tier 2 (UI/Business)` · **Priority**: `P1`
- **Owner (BA/PO)**: Human Owner (Bu)
- **Named Approver (Judge / Tech-Security)**: Independent Judge + Human Owner
- **Data Classification**: `Public`
- **Baseline**: FE `48bf8e6`

---

## 1. Problem & Goal (What & Why)

Hội đồng 2026-12-13 góp ý giao diện còn cảm giác nhiều phông chữ, nhiều nhãn quá nhỏ khó đọc ở khoảng cách trình chiếu và bảng dữ liệu căn lề chưa nhất quán:
- `--font-sans` (`Be Vietnam Pro`, nạp local `400..800` ở `src/styles/app-fonts.scss:1-5`) bị lấn bởi `--font-mono` (`Consolas` trên Windows) khi áp cho mã đối tượng, ngày giờ và số đếm ở `src/styles.scss:93-98` (`.uav-code, .uav-num, .mono-value`), `reports-page.scss:37`, `field-report-list.scss:4`, `unified-dashboard-shell.scss:10`, `src/styles/_detail-page.scss:297`, `src/styles/_towers-shared.scss:503`, `_review-page.scss:309`, `audit-log-viewer.scss:173`, `drone-detail.scss:221`, `mission-create.scss:520-527`, `mission-detail.html`, `region-management.html:98`.
- `.ant-select-selection-search-input` chưa gán `font-family: var(--font-sans)` tại `src/styles.scss:26-40`; `src/styles/reference/globals.css:95` khai báo `font-weight: 900` không có trong bộ font `400..800`.
- Cỡ chữ nhỏ `< 12px` (`9px..11.5px`) tồn tại ở `header.scss:27,103,199,220,233,280`, `drone-management.scss:58,87,109,119,129,150`, `mission-create.scss:66,118,129,136,186,210`, `_review-page.scss:157,219,321`, `field-report-list.scss:17`, `mission-detail.scss:1066`; bảng dashboard `unified-dashboard-shell.scss:56` để `12px`.
- Bảng dữ liệu (`src/styles/_operations.scss:444-545`) mới có `.col-center` / `.col-right`; lệch căn lề tại `assessment-list.html:111,117,160,208`, `reports-page.html:40-65` (`Ngày lập` căn trái + mono và thiếu cột `Thao tác` `Chi tiết`), `project-list.html:65,94`, `project-detail.html:197-212,262-275`, `region-detail.html:345-373`. Trên `http://localhost:5173/pre-mission`, `<colgroup>` hiện tại (`assessment-list.html:94-106`) còn khiến cột `Ngày dự kiến bay` bị cắt `13/12/2026 18:...` và cột sticky `Thao tác` đè cắt chữ cột `Nhiệm vụ` (`Nhiệ`) ở màn laptop.

---

## 2. Hard Constraints (`HC-xx` — Bất biến, Vi phạm = Fail)

- **HC-01**: Không tải font từ Google Fonts hay bất kỳ CDN ngoài nào (`C-01`, `20-ux-ui-standards.md` §2); giữ initial bundle `< 900 kB`.
- **HC-02**: Giữ nguyên `html { scrollbar-gutter: stable; }` và `.app-table-stage` (`min-height: 480px`, CLS = 0).
- **HC-03**: Cập nhật `.agent/rules/20-ux-ui-standards.md` và `docs/UI_DESIGN_TOKENS.md` theo đúng đoạn nguyên văn được Bu duyệt tại `Q-242`.

---

## 3. Functional Requirements (Cú pháp EARS)

- **FR-001 [State]**: THE stylesheet toàn cục (`src/styles.scss`) và các stylesheet/template phạm vi (`reports-page.scss`, `field-report-list.scss`, `unified-dashboard-shell.scss`, `src/styles/_detail-page.scss`, `src/styles/_towers-shared.scss`, `_review-page.scss`, `audit-log-viewer.scss`, `drone-detail.scss`, `mission-create.scss`, `mission-detail.html`, `region-management.html`, `project-detail.html`) SHALL dùng `font-family: var(--font-sans); font-variant-numeric: tabular-nums;` cho mã kỹ thuật, ngày giờ và số lượng/thứ tự/%, chỉ giữ `--font-mono` (`.coord-mono` / `.gps-coords-text`) cho tọa độ GPS thô; thêm `.ant-select-selection-search-input { font-family: var(--font-sans); }` và bỏ `font-weight: 900` ở `src/styles/reference/globals.css:95` (thay bằng `700`).
- **FR-002 [State]**: THE các stylesheet mục tiêu (`header.scss`, `drone-management.scss`, `mission-create.scss`, `_review-page.scss`, `field-report-list.scss`, `mission-detail.scss`, `unified-dashboard-shell.scss`) SHALL nâng toàn bộ chữ `< 12px` lên tối thiểu `12px` cho nhãn phụ/metadata/badge, và tối thiểu `13px` cho nội dung chính, ô bảng `td`, tiêu đề cột `th`, input, select và nút bấm.
- **FR-003 [State]**: THE `src/styles/_operations.scss` SHALL cung cấp bộ class căn lề ngữ nghĩa `.col-date`, `.col-num`, `.col-status`, `.col-action` (`text-align: center;` cho cả `th` và `td`, kèm `font-variant-numeric: tabular-nums;` cho `.col-date`, `.col-num`) và áp dụng đồng bộ trên `assessment-list.html`, `reports-page.html`, `project-list.html`, `project-detail.html` (Tab 1 & Tab 2) và `region-detail.html` (Tab Đợt kiểm tra); đồng thời cân chỉnh lại `<colgroup>` và `min-width` bảng của `assessment-list.html:94-106` để cột `Ngày dự kiến bay` (`dd/MM/yyyy HH:mm`) không bị cắt `...` và cột sticky `Thao tác` không đè chữ cột `Nhiệm vụ`.
- **FR-004 [State]**: THE `ReportsPage` (`reports-page.html`, `reports-page.scss`) SHALL có cột ngoài cùng bên phải `<th scope="col" class="col-action col-sticky-right">Thao tác</th>` chứa link chữ `<a class="app-btn-action" [routerLink]="['/reports', row.id]" queryParamsHandling="preserve">Chi tiết</a>` (đồng bộ `colspan="9"` cho loading/error/empty).
- **FR-005 [Config]**: WHERE Bu duyệt nguyên văn quy tắc mới ở `Q-242`, THE `.agent/rules/20-ux-ui-standards.md` và `docs/UI_DESIGN_TOKENS.md` SHALL phản ánh đúng nguyên văn quy tắc đã duyệt.

---

## 4. API / RBAC Contract

- Thuần giao diện FE và tài liệu chuẩn UX/UI (`GET /reports` `api-index.md:158`, `GET /pre-mission-assessments` `:142`, `GET /projects` `:69`); không đổi request/response/RBAC nào.

---

## 5. Out of Scope (Cấm AI tự ý thêm)

- Không đổi bảng màu bản đồ `/gis` hay cấu hình PMTiles.
- Không sửa logic phân trang hay API filter của các bảng.
