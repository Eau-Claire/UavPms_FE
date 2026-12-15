# [FE-REQ-247] Phân trang 20 mục toàn hệ thống, bỏ Nhật ký quản trị khỏi Dashboard, cố định khung ảnh card, bỏ mã MF01/MF02 trên UI và xử lý GUID rỗng ở SpanDetail

- **Req ID**: `FE-REQ-247` *(bất biến, không tái sử dụng)*
- **Status**: `FROZEN`
- **Risk Tier**: `Tier 2 (UI/Business — có đề xuất supersede 8 file test khóa cũ theo C-07 để đổi pageSize 10→20 và bỏ tab audit khỏi Dashboard)` · **Priority**: `P1`
- **Owner (BA/PO)**: Human Owner (Bu)
- **Named Approver**: Human Owner (Bu) + Independent Judge
- **Data Classification**: `Internal` *(Cấu hình phân trang, giao diện Dashboard vận hành và khung hiển thị card tư liệu — giữ nguyên RBAC & audit log `/system/audit-logs`)*
- **Baseline**: `FE main @ 8292340` *(sau khi hoàn tất FE-REQ-246 + BACKLOG B-31..B-37)*

---

## 1. Problem & Goal (What & Why)

1. **Phân trang chưa đồng nhất (`10` / `15` / `12` / `5` / `20`)**: Nhiều trang danh sách và bảng phân trang trong `src/app` vẫn khai báo hằng số rời rạc `10`, `15`, `12` hoặc `5` dù một số màn hình mới (`span-detail`, `tower-detail`, `line-detail` tab khoảng cột) đã dùng `20`. Quy tắc hiện hành tại `.agent/rules/20-ux-ui-standards.md:68` và `docs/UI_DESIGN_TOKENS.md:63` vẫn ghi `pageSize = 10`.
2. **Tab `"Nhật ký quản trị"` trên Dashboard `SystemAdmin` không biết tổng số mục khi `> 1` trang**: `operations-dashboard.ts:318` đặt `count: pages <= 1 ? visible.length : null` vì FE phải lọc bỏ một số bảng nội bộ ở client, nên số tổng trên tab hiện `—`. Trang quản trị chuyên biệt `/system/audit-logs` (`/admin/audit-logs`) đã có đầy đủ bộ lọc, phân trang và dịch nội dung.
3. **Khung xem trước trên card tư liệu bị kéo giãn theo ảnh/video gốc**: `.media-catalog-preview` (`mission-media-review.scss:50-62`) có `aspect-ratio: 16 / 9` nhưng thiếu `overflow: hidden` và ảnh/video chưa neo `position: absolute; inset: 0`, khiến ảnh lưu đồ dọc đẩy chiều cao card #1 cao gấp đôi các card ngang. Tương tự ở `.preview-media-visual` và `.defect-image` trong `mission-detail.scss:715-736`.

Mục tiêu của `FE-REQ-247`:
- Thống nhất `DEFAULT_PAGE_SIZE = 20` tại `src/app/shared/utils/` cho mọi danh sách có điều khiển phân trang (`<app-pagination>`) hoặc gửi `page`/`pageSize` cho danh sách hiển thị; cập nhật 2 tài liệu quy chuẩn UI lên `20`.
- Bỏ tab `"Nhật ký quản trị"` khỏi Dashboard `SystemAdmin` và cắt mọi lời gọi `/audit-logs` từ Dashboard (kể cả refresh & realtime), tái sử dụng phạm vi `FE-REQ-230 FR-001` đã chốt (giữ nguyên `/system/audit-logs`, `/admin/audit-logs`, menu `Quản trị`, guard `SystemAdmin`, 3 tab nghiệp vụ còn lại và 4 KPI).
- Cố định kích thước khung xem trước card tư liệu (`16:9` / `140px`, `overflow: hidden`, `object-fit: cover` neo kín khung) để mọi card trong lưới có cùng chiều cao.
- Bỏ mã nội bộ `MF01`/`MF02` khỏi toàn bộ chuỗi hiển thị cho người dùng (Dashboard, mô tả và thông báo lỗi Cấu hình hệ thống).
- Sửa `B-39`: `SpanDetail` coi `regionId = "00000000-0000-0000-0000-000000000000"` là thiếu dữ liệu, hiển thị `—` và không gọi `/api/v1/regions/{id}`.

---

## 2. Hard Constraints (`HC-xx` — Bất biến, Vi phạm = Fail)

- **HC-01 (`C-01` Local-Only GIS)**: Không thêm bản đồ/tile/CDN ngoài; giữ nguyên `GisHierarchy` local-only khi đổi `HISTORY_PAGE_SIZE = 20`.
- **HC-02 (`C-02` RBAC 5 vai trò)**: Giữ nguyên phân quyền route `/system/audit-logs` (`/admin/audit-logs`), menu `Quản trị`, `roleGuard(ROUTE_ROLES.administration)`, 3 tab nghiệp vụ còn lại và 4 KPI trên Dashboard `SystemAdmin` cũng như Dashboard của 4 role còn lại.
- **HC-03 (`C-03` / `C-05` Zero Fake & Zero Error Swallowing)**: Không nuốt lỗi HTTP thành danh sách rỗng; không bịa tổng số `audit-logs`; giữ nguyên bộ lọc/phân trang/dịch nhãn trên `/system/audit-logs` và giữ nhãn thời lượng video + fallback lỗi ảnh trên card tư liệu.
- **HC-04 (`C-06` Shared Constant & Linear Code)**: Khai báo duy nhất `export const DEFAULT_PAGE_SIZE = 20` tại `src/app/shared/utils/pagination.util.ts` (re-export qua `src/app/shared/utils/index.ts`), loại bỏ các hằng số `pageSize` rời rạc `10`/`15`/`12`/`5` ở các danh sách hiển thị có phân trang.
- **HC-05 (`C-07` Locked TDD)**: Chỉ sửa đúng các dòng/assertion trong `.claude/locked-tests.txt` được Human Owner Bu duyệt supersede bằng văn bản.

---

## 3. Functional Requirements (Cú pháp EARS)

### FR-001 — Thống nhất `DEFAULT_PAGE_SIZE = 20` cho toàn bộ danh sách hiển thị có phân trang

- **Phát biểu EARS**:
  - **THE** `src/app/shared/utils/pagination.util.ts` (re-export tại `src/app/shared/utils/index.ts`) SHALL xuất hằng số `export const DEFAULT_PAGE_SIZE = 20;`.
  - **WHEN** bất kỳ màn hình danh sách, tab bảng con hoặc service API nào có điều khiển phân trang (`<app-pagination>`) hoặc nhận/gửi `page`/`pageSize` cho danh sách hiển thị được khởi tạo với kích thước trang mặc định, **THE** thành phần đó SHALL sử dụng `DEFAULT_PAGE_SIZE` (`20`) thay cho các giá trị `10`, `15`, `12`, `5` cũ (bao gồm cả `Pagination` input default, `GisHierarchy` `HISTORY_PAGE_SIZE = DEFAULT_PAGE_SIZE`, `InspectionFilters` `pageSize: DEFAULT_PAGE_SIZE`, `MissionDetail` `resultPageSize`, `DetectionList` / `AnomalyApi` list endpoints, `MonitorApi` `getDashboard` / `getRecentDefects` + `RecentDefectsTable` vì có `<app-pagination>`).
  - **WHERE** danh sách chỉ là khối xem trước trên Dashboard **không có** thanh phân trang (`PREVIEW_SIZE = 5`, `defaultLimit = 5`, `RECENT_COMPLETED_LIMIT = 5`, top-5 trên `InspectorHome`/`AnalystHome`/`TechnicianHome`), hoặc là bộ nạp tra cứu toàn phần (`MAX_PAGE_SIZE = 100`), gợi ý tìm kiếm (`8`/`10`/`5`), chuông thông báo (`limit = 50`), **THE** hệ thống SHALL giữ nguyên giá trị hiện hành.
  - **WHILE** bảng dữ liệu tải trang mới với tối đa 20 dòng, **THE** hệ thống SHALL giữ `.app-table-stage` (`min-height: 480px`), `.detail-tab-stage` (`min-height: 484px`), `.app-pagination-footer` (`min-height: 44px`), `html { scrollbar-gutter: stable; }` và `tbody.is-fetching` opacity để không nhảy bố cục ngang/footer (giữ `min-height: 480px` tránh tạo khoảng trắng > 700px trên các bảng chỉ có 1–5 dòng thực tế, trong khi bảng 20 dòng mở rộng chiều cao ổn định).

### FR-002 — Cập nhật tài liệu quy chuẩn UX/UI lên `pageSize = 20`

- **Phát biểu EARS**:
  - **THE** `.agent/rules/20-ux-ui-standards.md:68` và `docs/UI_DESIGN_TOKENS.md:63` SHALL cập nhật mặc định phân trang từ `pageSize = 10` sang `pageSize = 20` kèm ghi chú quyết định `Human Owner Bu 2026-12-14`.

### FR-003 — Bỏ tab `"Nhật ký quản trị"` và mọi lời gọi `/audit-logs` khỏi Dashboard `SystemAdmin`

- **Phát biểu EARS** *(tái sử dụng `FE-REQ-230 FR-001`)*:
  - **WHEN** `SystemAdmin` mở trang `/dashboard` (`/monitor`), **THE** `OperationsDashboard` SHALL hiển thị đúng 3 tab nghiệp vụ (`Hồ sơ sẵn sàng lập nhiệm vụ`, `Khiếm khuyết khẩn và nghiệm thu`, `Nhiệm vụ cần điều phối`) và 4 thẻ KPI, **không** hiển thị tab `"Nhật ký quản trị"` (`[data-dashboard-view="audit"]`).
  - **WHILE** `OperationsDashboard` khởi tạo, làm mới (`reloadDashboard()`), đổi vùng (`selectRegion()`), đổi tab hoặc nhận sự kiện `RealtimeRefreshService.events$`, **THE** `OperationsDashboard` SHALL không phát bất kỳ HTTP request nào tới `/audit-logs`.
  - **THE** mã nguồn SHALL dọn bỏ code chết liên quan tới tab audit trên Dashboard (`audit`, `auditOpened`, `auditTab()`, `onTab()`, `loadAudit()`, `OperationsDashboardApi.audit()`, `operations-dashboard-audit.ts`, `(tabChange)` trên `operations-dashboard.html`, và nhánh/CSS `.audit-table` trong `unified-dashboard-shell.{html,scss}`), đồng thời giữ nguyên hoàn toàn trang `/system/audit-logs` (`/admin/audit-logs`), menu `Quản trị`, `roleGuard(ROUTE_ROLES.administration)`, `AuditLogViewer` và `AuditApi`.

### FR-004 — Khung xem trước ảnh/video trên card tư liệu cố định kích thước và cắt gọn bằng `object-fit: cover`

- **Phát biểu EARS**:
  - **WHEN** lưới card tư liệu trong `MissionMediaReview` (`.media-catalog-grid > .media-catalog-card > .media-catalog-preview`) hoặc các khối card xem trước trong `MissionDetail` (`.preview-media-visual`, `.defect-image`) hiển thị ảnh hoặc `<video>` có tỷ lệ dọc (portrait) hoặc quá khổ, **THE** khung xem trước SHALL giữ tỷ lệ/kích thước cố định (`aspect-ratio: 16 / 9` cho `.media-catalog-preview` và `.preview-media-visual`; `height: 140px` cho `.defect-image`), đặt `position: relative; overflow: hidden;` trên khung bao, và neo phần tử `img` / `video` con bằng `position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover;` để mọi card trong cùng hàng có chiều cao đồng nhất và không bị kéo giãn bởi ảnh/video gốc.
  - **THE** khung xem trước SHALL giữ nguyên nhãn thời lượng video (`.media-video-duration`, `.card-video-pill`), nhãn loại (`.kind-tag`) và trạng thái fallback khi ảnh/video lỗi hoặc trống.
  - *(Kiểm tra các lưới khác: `.detection-card .card-media` ở `detection-list.scss:118-150` và `mission-detail.scss:1318-1354` đã khóa `height: 152px; overflow: hidden;` và giữ `img` tỷ lệ gốc để `.card-bbox-overlay` theo % khớp đúng đối tượng trên ảnh; `.comp-crop-frame`/`.comp-orig-frame` ở `mission-detail.scss:1583-1596` đã khóa `aspect-ratio: 16 / 10; overflow: hidden;` với BBox; các thumbnail cố định `px` khác đã khóa `width` + `height` + `object-fit: cover`.)*

### FR-005 — Không hiển thị mã nội bộ `MF01`/`MF02` trên giao diện người dùng

- **Phát biểu EARS**:
  - **THE** giao diện người dùng (template, nhãn KPI/tab Dashboard, mô tả và thông báo lỗi kiểm tra ở Cấu hình hệ thống, toast) SHALL không hiển thị mã nội bộ `MF01` hoặc `MF02`, thay thế toàn bộ 6 chuỗi hiển thị có `MF01` trong `src/app/**`:
    1. `src/app/features/monitor/pages/dashboard/operations-dashboard.ts:163`: `'MF01 sẵn sàng lập nhiệm vụ'` → `'Hồ sơ sẵn sàng lập nhiệm vụ'`
    2. `src/app/features/monitor/pages/dashboard/operations-dashboard.ts:233`: `'MF01 sẵn sàng lập nhiệm vụ'` → `'Hồ sơ sẵn sàng lập nhiệm vụ'`
    3. `src/app/features/system-settings/data-access/system-settings-api.ts:43`: `'Hiệu lực hồ sơ MF01 từ 1 đến 168 giờ'` → `'Hiệu lực hồ sơ tiền bay từ 1 đến 168 giờ'`
    4. `src/app/features/system-settings/data-access/system-settings-api.ts:50`: `'Tỷ lệ pin dự phòng khi ước tính chuyến bay MF01'` → `'Tỷ lệ pin dự phòng khi đánh giá tiền bay'`
    5. `src/app/features/system-settings/data-access/system-settings-api.ts:271`: `'Hiệu lực MF01 phải là số nguyên từ 1 đến 168 giờ.'` → `'Hiệu lực hồ sơ tiền bay phải là số nguyên từ 1 đến 168 giờ.'`
    6. `src/app/features/system-settings/data-access/system-settings-api.ts:276`: `'Pin dự phòng MF01 phải lớn hơn 0% và nhỏ hơn 100%.'` → `'Pin dự phòng tiền bay phải lớn hơn 0% và nhỏ hơn 100%.'`
  - **THE** mã nguồn SHALL giữ nguyên comment, tên biến/hàm/kiểu (`canProceedToMf02`, `mf01SettingBounds`), class CSS (`.mf02-manager-dispatch-panel`), tên setting (`Assessment:ValidityHours`, `Assessment:ReserveBatteryPercent`), route/DTO API và tài liệu hợp đồng.

### FR-006 — Xử lý `B-39`: `SpanDetail` coi `regionId` GUID rỗng là thiếu dữ liệu

- **Phát biểu EARS**:
  - **WHEN** `SpanDetail` (`src/app/features/towers/pages/span-detail/span-detail.{ts,html}`) nhận `span.regionId` là `null`, chuỗi rỗng hoặc GUID rỗng `"00000000-0000-0000-0000-000000000000"` (`/^0{8}-(0{4}-){3}0{12}$/i`), **THE** `SpanDetail` SHALL coi `regionId` là thiếu dữ liệu, hiển thị `"—"` tại ô `Khu vực` và **không** gọi `GET /api/v1/regions/{id}` (`RegionsApi.get`).

---

## 4. Bảng Kiểm Kê Toàn Bộ `pageSize` / `limit` Trong `src/app`

### 4.1 Vị trí phân trang hiển thị cần **Đổi → `DEFAULT_PAGE_SIZE` (`20`)** *(23 cụm vị trí)*

| STT | File : Dòng | Giá trị cũ | Loại | Hành động | Ghi chú |
|---|---|---|---|---|---|
| 1 | `src/app/shared/components/pagination/pagination.ts:15` | `10` | Phân trang hiển thị (component chung) | **Đổi → `DEFAULT_PAGE_SIZE` (`20`)** | Mặc định `<app-pagination>` |
| 2 | `src/app/features/missions/pages/mission-list/mission-list.ts:81,95` | `10` | Phân trang hiển thị (`/missions`) | **Đổi → `DEFAULT_PAGE_SIZE` (`20`)** | `pageSize` signal + `EMPTY_PAGE` |
| 3 | `src/app/features/missions/pages/mission-detail/mission-detail.ts:1104` | `12` | Phân trang hiển thị (tab Kết quả thẩm định) | **Đổi → `DEFAULT_PAGE_SIZE` (`20`)** | Có `<app-pagination>` (`:1627,1770`) |
| 4 | `src/app/features/pre-mission/pages/assessment-list/assessment-list.ts:75` | `10` | Phân trang hiển thị (`/pre-mission`) | **Đổi → `DEFAULT_PAGE_SIZE` (`20`)** | Cập nhật comment skeleton row nếu có |
| 5 | `src/app/features/towers/pages/tower-list/tower-list.ts:28,73` | `10` | Phân trang hiển thị (`/towers`) | **Đổi → `DEFAULT_PAGE_SIZE` (`20`)** | `EMPTY_PAGE` + `pageSize` signal |
| 6 | `src/app/features/towers/pages/line-list/line-list.ts:16` | `10` | Phân trang hiển thị (`/lines`) | **Đổi → `DEFAULT_PAGE_SIZE` (`20`)** | `PAGE_SIZE` → `DEFAULT_PAGE_SIZE` |
| 7 | `src/app/features/towers/pages/line-detail/line-detail.ts:19` | `10` | Phân trang hiển thị (`/lines/:id` tab Cột) | **Đổi → `DEFAULT_PAGE_SIZE` (`20`)** | `TOWER_PAGE_SIZE` → `DEFAULT_PAGE_SIZE` |
| 8 | `src/app/features/projects/pages/project-list/project-list.ts:16` | `10` | Phân trang hiển thị (`/projects`) | **Đổi → `DEFAULT_PAGE_SIZE` (`20`)** | `PAGE_SIZE` → `DEFAULT_PAGE_SIZE` |
| 9 | `src/app/features/projects/pages/project-detail/project-detail.ts:28` | `10` | Phân trang hiển thị (`/projects/:id` 2 tab) | **Đổi → `DEFAULT_PAGE_SIZE` (`20`)** | `PAGE_SIZE` → `DEFAULT_PAGE_SIZE` |
| 10 | `src/app/features/reports/pages/reports-page/reports-page.ts:14` | `10` | Phân trang hiển thị (`/reports`) | **Đổi → `DEFAULT_PAGE_SIZE` (`20`)** | `REPORT_PAGE_SIZE` → `DEFAULT_PAGE_SIZE` |
| 11 | `src/app/features/reports/data-access/reports-api.ts:18` | `10` | Phân trang hiển thị (API `/reports`) | **Đổi → `DEFAULT_PAGE_SIZE` (`20`)** | Fallback `filters.pageSize ?? DEFAULT_PAGE_SIZE` |
| 12 | `src/app/features/field-reports/pages/field-report-list/field-report-list.ts:21` | `10` | Phân trang hiển thị (`/field-reports`) | **Đổi → `DEFAULT_PAGE_SIZE` (`20`)** | `PAGE_SIZE` → `DEFAULT_PAGE_SIZE` |
| 13 | `src/app/features/maintenance/pages/maintenance-list/maintenance-list.ts:29,98` | `10` | Phân trang hiển thị (`/maintenance`) | **Đổi → `DEFAULT_PAGE_SIZE` (`20`)** | `EMPTY_PAGE` + `pageSize` signal |
| 14 | `src/app/features/drones/pages/drone-management/drone-management.ts:91` | `10` | Phân trang hiển thị (`/drones`) | **Đổi → `DEFAULT_PAGE_SIZE` (`20`)** | `pageSize` signal |
| 15 | `src/app/features/regions/pages/region-management/region-management.ts:51` | `10` | Phân trang hiển thị (`/admin/regions`) | **Đổi → `DEFAULT_PAGE_SIZE` (`20`)** | `pageSize` signal |
| 16 | `src/app/features/admin/pages/region-detail/region-detail.ts:29` | `10` | Phân trang hiển thị (`/admin/regions/:id`) | **Đổi → `DEFAULT_PAGE_SIZE` (`20`)** | `ASSET_PAGE_SIZE` → `DEFAULT_PAGE_SIZE` |
| 17 | `src/app/features/users/pages/user-management/user-management.ts:81` | `10` | Phân trang hiển thị (`/admin/users`) | **Đổi → `DEFAULT_PAGE_SIZE` (`20`)** | `pageSize` signal |
| 18 | `src/app/features/audit/pages/audit-log-viewer/audit-log-viewer.ts:64,80` | `10` | Phân trang hiển thị (`/system/audit-logs`) | **Đổi → `DEFAULT_PAGE_SIZE` (`20`)** | `pagination` + `currentFilters` |
| 19 | `src/app/features/analyst-review/pages/detection-list/detection-list.ts:64,81` + `src/app/features/analyst-review/data-access/anomaly-api.ts:235,294,381,550` | `15` / `12` | Phân trang hiển thị (`/ai-review` + `AnomalyApi`) | **Đổi → `DEFAULT_PAGE_SIZE` (`20`)** | `listPending`, `listPendingCombined`, `listReviewed`, `listConfirmed` + `DetectionList` |
| 20 | `src/app/features/monitor/pages/inspection-history/inspection-history.ts:29,74` + `src/app/features/monitor/components/inspection-filters/inspection-filters.ts:97` | `10` | Phân trang hiển thị (`/inspections` legacy component + filter) | **Đổi → `DEFAULT_PAGE_SIZE` (`20`)** | `Q-247-2` đã chốt đổi `20` |
| 21 | `src/app/features/gis/data-access/gis-hierarchy.ts:17` | `10` | Phân trang hiển thị (`HISTORY_PAGE_SIZE`) | **Đổi → `DEFAULT_PAGE_SIZE` (`20`)** | `Q-247-2` đã chốt đổi `20` |
| 22 | `src/app/features/monitor/data-access/monitor-api.ts:54,90` + `src/app/features/monitor/components/recent-defects-table/recent-defects-table.html:65` | `5` | Phân trang hiển thị (`RecentDefectsTable` có `<app-pagination>`) | **Đổi → `DEFAULT_PAGE_SIZE` (`20`)** | `Q-247-1`: thành phần có `<app-pagination>` → `20` |

### 4.2 Vị trí đã là `20` *(gom về `DEFAULT_PAGE_SIZE` cho đồng nhất 1 nguồn)*

| File : Dòng | Giá trị cũ | Loại | Hành động |
|---|---|---|---|
| `src/app/features/towers/pages/tower-detail/tower-detail.ts:113` | `20` | Phân trang hiển thị | Dùng `DEFAULT_PAGE_SIZE` |
| `src/app/features/towers/pages/span-detail/span-detail.ts:39` | `20` | Phân trang hiển thị | Dùng `DEFAULT_PAGE_SIZE` |
| `src/app/features/towers/components/asset-history-tabs/asset-history-tabs.ts:53` | `20` | Phân trang hiển thị | Dùng `DEFAULT_PAGE_SIZE` |
| `src/app/features/towers/pages/line-detail/line-detail.ts:20` | `20` | Phân trang hiển thị (`SPAN_PAGE_SIZE`) | Dùng `DEFAULT_PAGE_SIZE` |
| `src/app/features/pre-mission/data-access/pre-mission-api.ts:102` | `20` | Phân trang hiển thị (`filters.pageSize ?? 20`) | Dùng `DEFAULT_PAGE_SIZE` |
| `src/app/features/drones/data-access/drone-management-api.ts:226` | `20` | Phân trang hiển thị (`getTechnicalInspections`) | Dùng `DEFAULT_PAGE_SIZE` |
| `src/app/features/gis/data-access/gis-api.ts:231` | `'20'` | Truy vấn lịch sử mặc định GIS | Giữ `20` (`String(DEFAULT_PAGE_SIZE)`) |

### 4.3 Vị trí **Giữ nguyên** hoặc **Gỡ bỏ theo FR-003** *(không phải phân trang hiển thị)*

| File : Dòng | Giá trị | Loại | Hành động | Lý do |
|---|---|---|---|---|
| `src/app/features/monitor/pages/dashboard/operations-dashboard.ts:35` | `PREVIEW_SIZE = 5` | Xem trước Dashboard (không pager) | **Giữ `5`** | `Q-247-1`: 5 dòng mới nhất + link xem toàn bộ |
| `src/app/features/monitor/components/active-alerts-panel/active-alerts-panel.ts:33` | `defaultLimit = 5` | Xem trước Dashboard (không pager) | **Giữ `5`** | `Q-247-1`: thu gọn danh sách cảnh báo đầu ca |
| `src/app/features/monitor/data-access/field-dashboard.ts:36` | `RECENT_COMPLETED_LIMIT = 5` | Xem trước Dashboard (không pager) | **Giữ `5`** | `Q-247-1`: 5 nhiệm vụ hoàn thành gần đây |
| `src/app/features/monitor/components/technician-home/technician-home.ts:142,147,152` & `analyst-home.ts:178` & `inspector-home.ts:259` | `5` (`slice(0, 5)`) | Xem trước Dashboard / biểu đồ (không pager) | **Giữ `5`** | `Q-247-1`: top-5 trên Dashboard |
| `src/app/features/monitor/data-access/operations-dashboard-api.ts:141` | `6` | Tab Nhật ký quản trị Dashboard | **Gỡ bỏ (FR-003)** | Cắt lời gọi `/audit-logs` khỏi Dashboard |
| `src/app/core/services/{lines-api,projects-api,regions-api}.ts`, `region-assets-api.ts:35`, `region-detail.ts:28`, `anomaly-api.ts:302`, `detection-review.ts:294`, `drone-management-api.ts:23`, `field-reports-api.ts:30`, `mission-create.ts:1160`, `inspection-history.ts:270`, `inspection-filters.ts:112`, `analyst-dashboard-metrics.ts:20`, `operations-dashboard-api.ts:11`, `pre-mission-api.ts:89,237`, `reports-api.ts:78`, `tower-list.ts:32`, `users-api.ts:10` | `100` | Bộ nạp / tra cứu lấy hết dữ liệu | **Giữ `100`** | Giới hạn tối đa BE `1 <= pageSize <= 100` |
| `src/app/features/analyst-review/data-access/anomaly-api.ts:461,483,491,500,518` | `10` / `5` | Gợi ý tìm kiếm / autocomplete | **Giữ `10` / `5`** | Không phải bảng phân trang |
| `src/app/features/gis/data-access/gis-search.ts:12` | `SEARCH_RESULT_LIMIT = 8` | Gợi ý tìm kiếm GIS | **Giữ `8`** | Không phải bảng phân trang |
| `src/app/features/gis/data-access/gis-api.ts:249` | `pageSize = 50` | Tab 2 phiếu bảo trì GIS (không pager) | **Giữ `50`** | Tải danh sách sự cố theo tài sản |
| `src/app/features/notifications/data-access/notifications-api.ts:9` | `DEFAULT_HISTORY_LIMIT = 50` | Chuông thông báo | **Giữ `50`** | Tham số `limit` chuông thông báo |

---

## 5. Quyết định đã chốt (`Q-247-1`, `Q-247-2`) & Xác nhận chi tiết

- **Q-247-1 (đã chốt bởi Bu 2026-12-14)**: Danh sách xem trước trên Dashboard **không** có thanh phân trang (`PREVIEW_SIZE = 5`, `defaultLimit = 5`, `RECENT_COMPLETED_LIMIT = 5`, top-5 trên các màn Home) → **giữ `5`**; danh sách **có** thanh phân trang (`MonitorApi` `getDashboard`/`getRecentDefects` đi cùng `RecentDefectsTable` `<app-pagination>`, `MissionDetail` `resultPageSize = 12` đi cùng `<app-pagination>`, và toàn bộ các trang danh sách/tab bảng) → **đổi sang `20`**.
- **Q-247-2 (đã chốt bởi Bu 2026-12-14)**: `gis-hierarchy.ts:17` (`HISTORY_PAGE_SIZE`) và `inspection-filters.ts:97` → **đổi sang `20`**.
- **Không tăng `min-height` bảng lên 20 dòng**: Giữ `.app-table-stage { min-height: 480px; }` và `.detail-tab-stage { min-height: 484px; }` + `.app-pagination-footer { min-height: 44px; }` để không tạo khoảng trống lớn bất thường ở màn có 1–5 dòng thực tế.

---

## 6. Out of Scope (Cấm AI tự ý thêm)

- Không đổi BE (`D:\UavPms_BEE`), không đổi hợp đồng REST (`docs/contracts/`).
- Không gỡ hoặc đổi cấu hình `pageSize = 100` của các bộ nạp tra cứu (`listAll`, `DASHBOARD_PAGE_SIZE`, `LOAD_PAGE_SIZE`) hay `limit = 50` của Notifications / `limit = 8` của `gis-search`.
- Không đổi `.detection-card .card-media` ở `detection-list.scss` / `mission-detail.scss` nơi ảnh cần giữ tỷ lệ để BBox phần trăm hiển thị chính xác.

---

## 7. Quyết định phê duyệt (Human Owner Bu — 2026-12-14)

- **DUYỆT FROZEN `FE-REQ-247` (Bu 2026-12-14)**:
  - Chốt `FR-001`..`FR-004`, bảng kiểm kê §4, `Q-247-1`/`Q-247-2` như bản `5de2822`.
  - Bổ sung `FR-005` (không hiện `MF01`/`MF02` trên UI; bỏ dòng Out of Scope cũ) và `FR-006` (sửa `B-39` `SpanDetail` GUID rỗng).
  - Duyệt supersede `C-07` đúng 8 file và đúng các dòng cũ → mới ở `acceptance.md` §2 bản `5de2822`.
  - Sau `XONG BUILD`, ghi `docs/BACKLOG.md` các mục `B-38, B-40..B-44` từ kết quả `JUDGE FE-REQ-246` trong 1 commit docs riêng.
