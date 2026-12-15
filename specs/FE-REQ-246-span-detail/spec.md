# [FE-REQ-246] Trang chi tiết khoảng cột (Span Detail), lịch sử khiếm khuyết & bảo trì, và liên kết chéo khoảng cột

- **Req ID**: `FE-REQ-246`
- **Status**: `FROZEN`
- **Risk Tier**: `Tier 2 (UI/Business — có cập nhật điều hướng ở GisDetailPanel và app-entity-link nên cần Human Owner Bu duyệt kế hoạch & supersede test khóa)` · **Priority**: `P1`
- **Owner (BA/PO)**: Human Owner (Bu)
- **Named Approver**: Human Owner (Bu) + Independent Judge
- **Data Classification**: `Sensitive` *(Tọa độ GIS, thông tin lưới điện 110kV, ảnh khiếm khuyết & minh chứng bảo trì — tuân thủ `C-01`, `C-03`, `docs/AI_SECURITY_AND_GOVERNANCE.md`)*
- **Baseline**: `FE feat/fe-v3-media-226-231 @ bf8dcd9 · BE origin/main @ 1176908 (commits d3b458f, b9ec3e9)`

---

## 1. Problem & Goal (What & Why)

Hiện tại BE đã hoàn thiện `GET /api/v1/spans/{id}/history` (commit `d3b458f`) và gán tự động lỗi đứt dây `BROKEN_STRAND` vào khoảng cột gần nhất (commit `b9ec3e9`), nhưng FE chưa có màn Chi tiết khoảng cột riêng (`spans/:id`). Toàn bộ mã khoảng cột trên ứng dụng (`line-detail`, `maintenance-detail`, `detection-review`, `detection-list`, `field-report-list`, `mission-detail`) hoặc đang hiển thị chữ chết, hoặc điều hướng vòng về `/lines/:lineId?span=:id` (bị chặn đối với `Inspector`, `Analyst`, `Technician`), và `detection-list` đang hiện nhầm `"Chưa gắn cột"` cho lỗi gắn `spanId`.

Mục tiêu của `FE-REQ-246`:
1. Mở route `/spans/:id` cho cả 5 vai trò theo đúng `SpanController` `[Authorize(AllAuthenticatedRoles)]`, tái dùng bố cục chuẩn EVN của `tower-detail` (`src/styles/_detail-page.scss`).
2. Hiển thị thống kê, bảng `Khiếm khuyết` và `Lịch sử bảo trì` từ `GET /api/v1/spans/{id}/history` (phân trang riêng, lọc trạng thái/khoảng ngày, làm dịu + `✓` cho mục đã xử lý theo `FE-REQ-245 FR-006`).
3. Thông toàn bộ các lối vào `/spans/:id` trên ứng dụng (bao gồm `GisDetailPanel`, `app-entity-link`, `line-detail`, `maintenance-detail`, `detection-review`, và các chỗ đang in `spanCode` chữ chết sau khi Bu chốt).

---

## 2. Hard Constraints (`HC-xx` — Bất biến, Vi phạm = Fail)

- **HC-01 (`C-01` Local-Only GIS)**: Điều hướng sang `/gis` chỉ dùng route nội bộ (`/gis?sel=span:<id>` / `/gis`), không phát sinh nguồn bản đồ/tile/CDN ngoài.
- **HC-02 (`C-02` RBAC 5 vai trò)**:
  - Route `spans/:id` mở dưới `authGuard` cho cả 5 vai trò (`SystemAdmin`, `Manager`, `Inspector`, `Analyst`, `Technician`) — đồng nhất `towers/:id` (`src/app/app.routes.ts:30`) và `SpanController.cs:17`.
  - Khoảng cột là thực thể chỉ đọc từ BE (`SpanController.cs:11`): không hiển thị nút tạo/sửa/xóa/ngừng hoạt động trên `SpanDetail`.
  - Liên kết chéo từ `SpanDetail` tới `/lines/:id` và `/admin/regions/:id` phải kiểm quyền qua `app-entity-link` / `ROUTE_ROLES` (`src/app/core/auth/route-access.ts:32-37`); `Inspector`, `Analyst`, `Technician` thấy mã đường dây dạng chữ thường (không bấm vào trang bị `403`).
- **HC-03 (`C-03` / `C-04` / `C-05` Zero Fake & Zero Error Swallowing)**:
  - Tuyệt đối không nuốt lỗi HTTP `401/403/404/5xx` thành mảng rỗng hay số `0`.
  - Mọi trường BE trả `null`/thiếu hiển thị `'—'` (cấm `'N/A'`, cấm hiện GUID thô `regionId` làm tên vùng, cấm giữ tiền tố `[AI Review]`).
  - Mọi thời điểm hiển thị theo `UTC+7` (`dd/MM/yyyy HH:mm` hoặc `dd/MM/yyyy`).
- **HC-04 (`C-06` + `20-ux-ui-standards.md` + `UI_DESIGN_TOKENS.md` + Layer Boundaries)**:
  - Bố cục dùng `src/styles/_detail-page.scss` và `src/styles/_operations.scss`; dùng `--font-sans` (`Be Vietnam Pro`) + `tabular-nums`; nhãn trạng thái bằng chữ màu ngữ nghĩa đậm (không pill/viền hộp); cột bảng áp `.col-status`, `.col-date`, `.col-num`, `.col-action` (`FE-REQ-242`).
  - Chỉ `data-access/` hoặc `core/services/` inject `HttpClient`; không cross-import giữa các `features/<domain>/` (`npm run check:arch` = 0 vi phạm mới).
- **HC-05 (`C-07` Locked TDD)**:
  - Chỉ sửa file trong `.claude/locked-tests.txt` ở đúng các dòng/assertion được Human Owner Bu duyệt supersede bằng văn bản trong lệnh `DUYỆT FROZEN FE-REQ-246`.

---

## 3. Functional Requirements (Cú pháp EARS)

### FR-001 — Route lazy `spans/:id` và Thẻ thông tin tổng quan khoảng cột

- **Phát biểu EARS**:
  - **WHEN** người dùng đã đăng nhập (thuộc bất kỳ vai trò nào trong 5 vai trò) điều hướng tới `/spans/:id`, **THE** Router (`src/app/app.routes.ts`, ngay sau `towers/:id` ở dòng `30`) SHALL nạp lazy component `SpanDetail` (`src/app/features/towers/pages/span-detail/span-detail.ts`) với `title: 'Chi tiết khoảng cột | UAV-PMS'` (không gắn `roleGuard`, cùng quyền `authGuard` với `towers/:id`).
  - **WHEN** `GET /api/v1/spans/{id}/history` trả về dữ liệu `SpanHistoryDto.span` và `stats`, **THE** `SpanDetail` SHALL hiển thị Page Header (`H1` = `'Khoảng cột ' + (span.spanCode || '—')`, trạng thái chữ màu ngữ nghĩa cạnh `H1`, cụm nút `.head-actions`: `Quay lại Bản đồ GIS` khi `?from=gis` hoặc `Bản đồ GIS` `/gis?sel=span:<id>`, `Chi tiết đường dây` khi `canAccess(role, ROUTE_ROLES.lineManagement)` và có `transmissionLineId`, `Danh sách vị trí cột` `/towers`) và Thẻ tổng quan `.line-overview-card > .line-meta-grid` **8 ô (lưới 2×4)** tái dùng `src/styles/_detail-page.scss:17-65`:
    1. `Mã khoảng cột`: `span.spanCode || '—'` (`tabular-nums`).
    2. `Đường dây`: `<app-entity-link type="line" [id]="span.transmissionLineId" [label]="span.transmissionLineCode" />` (link `/lines/:id` cho `SystemAdmin`/`Manager`, chữ phẳng cho `Inspector`/`Analyst`/`Technician`; thiếu → `'—'`).
    3. `Cột đầu / cột cuối`: `<app-entity-link type="tower" [id]="span.fromTowerId" [label]="span.fromTowerCode" />` `→` `<app-entity-link type="tower" [id]="span.toTowerId" [label]="span.toTowerCode" />` (cả 5 role mở được `/towers/:id`; thiếu vế nào → `'—'`).
    4. `Thứ tự trên tuyến`: `span.sequenceOrder ?? '—'` (`tabular-nums`).
    5. `Chiều dài (m)`: `span.lengthMeters !== null ? (number '1.0-1') + ' m' : '—'` (`tabular-nums`).
    6. `Khu vực`: tra tên khu vực theo `span.regionId` từ `RegionsApi.getAll()` (`GET /api/v1/regions`) và hiển thị qua `<app-entity-link type="region" [id]="span.regionId" [label]="regionName()" />`; khi chưa tra được hoặc API vùng lỗi phụ thì hiển thị `'—'` (không hiển thị GUID thô).
    7. `Lần phát hiện lỗi gần nhất`: `stats.lastInspectedAt` định dạng `UTC+7` (`dd/MM/yyyy HH:mm`); khi `null` hiển thị `'—'` (đúng định nghĩa `SpanDtos.cs:81-83` và yêu cầu nhãn chính xác của `FE-REQ-246`).
    8. `Trạng thái hoạt động`: chữ màu ngữ nghĩa phẳng (`Hoạt động` `#15803d` khi `isActive === true`, `Ngừng hoạt động` `#475569` khi `isActive === false`, `'—'` khi `isActive === null`).
- **Dẫn chiếu file:line**: `src/app/app.routes.ts:29-32`, `src/styles/_detail-page.scss:17-65`, `src/app/features/towers/pages/tower-detail/tower-detail.html:1-109`, `src/app/shared/components/entity-link/entity-link.ts:32-64`, `src/app/core/services/lines-api.ts:239-257`, `src/app/core/services/regions-api.ts`.
- **Nguồn BE (`SpanDto` tại `SpanDtos.cs:10-30`, `SpanController.cs:48-63`)**:
  - **ALWAYS**: `id`, `transmissionLineId`, `transmissionLineCode`, `regionId`, `fromTowerId`, `fromTowerCode`, `toTowerId`, `toTowerCode`, `spanCode`, `sequenceOrder`, `fromLatitude`, `fromLongitude`, `toLatitude`, `toLongitude`, `geometry`, `lengthMeters`, `isActive`, `createdAt`.
  - **SOMETIMES**: `updatedAt`, `stats.lastInspectedAt`.
  - **NEVER**: `regionName`, `transmissionLineName` trong `SpanDto` (tra qua `GET /api/v1/regions`, thiếu → `'—'`).
- **Test RED dự kiến**: `src/app/features/towers/pages/span-detail/span-detail-246.spec.ts`.

---

### FR-002 — Khối `"Khiếm khuyết"` & `"Lịch sử bảo trì"` từ `/spans/{id}/history`, tái dùng cấu trúc `tower-detail` và làm dịu mục đã xử lý

- **Phát biểu EARS**:
  - **WHEN** `SpanDetail` nạp trang hoặc thay đổi trang/bộ lọc, **THE** service `SpansHistoryApi` (`src/app/features/towers/data-access/spans-history-api.ts`) SHALL gọi `GET /api/v1/spans/{id}/history` với tham số `page` (độc lập giữa 2 tab `anomalyPage` và `maintenancePage`), `pageSize = 20`, `validationStatus`, `from` (UTC đầu ngày), `to` (UTC cuối ngày).
  - **IF** người dùng chọn `Đến ngày < Từ ngày`, **THEN THE** `AssetHistoryTabs` / `SpanDetail` SHALL chặn gửi request và hiển thị thông báo `role="alert"` `"\"Đến ngày\" không được trước \"Từ ngày\"."`.
  - **THE** `SpanDetail` SHALL hiển thị dải thống kê phẳng từ `SpanHistoryDto.stats` (`Tổng khiếm khuyết`, `Đang mở`, `Chờ duyệt`, `Đã xác nhận`, `Tổng phiếu bảo trì`, `Đang xử lý`) và khối Card Tab ngang `.app-table-card.detail-tabs-card` gồm 2 tab `role="tab"` (hỗ trợ `ArrowLeft`/`ArrowRight`, `:focus:not(:focus-visible) { outline: none }`):
    - Tab `Khiếm khuyết ({{ anomaliesPagination.totalItems }})` cùng phân trang `anomaliesPagination`;
    - Tab `Lịch sử bảo trì ({{ maintenancePagination.totalItems }})` cùng phân trang `maintenancePagination`;
    - Thanh `.detail-tab-toolbar`: ô tìm kiếm trên trang hiện tại, `<select>` lọc `validationStatus` ở Tab 1, `Từ ngày`, `Đến ngày`, `Xóa lọc`, `Làm mới`.
  - **WHEN** hiển thị khiếm khuyết có `validationStatus` là `Resolved` hoặc `Rejected`, hoặc phiếu bảo trì có `status` là `Closed` hoặc `Cancelled`, **THE** bảng SHALL:
    - Sắp xếp các mục đang mở lên trước các mục đã xử lý trong trang hiện tại;
    - Áp class `.is-resolved-row` làm dịu nền/chữ dòng đã xử lý;
    - Hiển thị cột `Trạng thái` bằng chữ màu xanh ngữ nghĩa kèm dấu `✓` (`✓ Đã khắc phục`, `✓ Đã từ chối`, `✓ Đã đóng`, `✓ Đã hủy`, không pill/viền);
    - Hạ chữ ở cột `Mức độ` / `Ưu tiên` về màu trung tính (`var(--color-text-muted)`), không giữ màu đỏ/cam nổi (đồng bộ `FE-REQ-245 FR-006`).
- **Đề xuất tách component & helper dùng chung (`C-06`, KHÔNG cross-import feature)**:
  - Hiện trạng `tower-detail.html:112-400` và `tower-detail.ts:94-387` viết inline toàn bộ Card 2 tab và lọc/phân trang, còn `towers-api.ts:124-130,263-342` chứa private parser cho `TowerAnomalyDto`, `TowerMaintenanceDto`, `TowerHistoryStatsDto`, `PaginationMeta`.
  - Vì `TowerDetail` và `SpanDetail` thuộc cùng feature `src/app/features/towers/`:
    1. Xuất dùng chung `normalizeAssetAnomaly`, `normalizeAssetMaintenance`, `normalizeAssetHistoryStats`, `toHistoryIsoStart`, `toHistoryIsoEnd` từ `src/app/features/towers/data-access/towers-api.ts` để `TowersApi.history()` và `SpansHistoryApi.history()` dùng 1 nguồn parser duy nhất.
    2. Tách component `AssetHistoryTabs` tại `src/app/features/towers/components/asset-history-tabs/` (`OnPush`, giữ toàn bộ UI bảng, toolbar lọc, phân trang riêng 2 tab và trạng thái làm dịu `✓`). `SpanDetail` dùng trực tiếp component này; còn việc chuyển `TowerDetail` sang dùng cùng `AssetHistoryTabs` đưa vào câu hỏi mở `Q-246-1` (tránh đụng không cần thiết các selector DOM cũ ở `tower-detail.spec.ts` nếu Bu muốn giữ gọn slice).
- **Dẫn chiếu file:line**: `src/app/features/towers/pages/tower-detail/tower-detail.ts:94-387`, `src/app/features/towers/pages/tower-detail/tower-detail.html:112-400`, `src/app/features/towers/data-access/towers-api.ts:66-74,124-130,196-342`, `src/app/features/gis/components/gis-detail-panel/gis-detail-panel.ts:58-75`.
- **Nguồn BE (`SpanHistoryDto` tại `SpanDtos.cs:85-91` & `AssetHistory` tại `TowerQueries.cs:139-192`)**:
  - **ALWAYS**: `span`, `anomalies[]` (`id`, `mediaId`, `missionId`, `confidenceScore`, `validationStatus`, `aiSource`, `detectedAt`), `maintenanceHistory[]` (`id`, `ticketCode`, `anomalyId`, `status`, `priority`, `description`, `managerId`, `createdAt`, `proofs[]`), `stats` (`totalAnomalies`, `pendingAnomalies`, `confirmedAnomalies`, `openAnomalies`, `totalTickets`, `openTickets`, `inProgressTickets`, `activeTickets`), `anomaliesPagination`, `maintenancePagination`.
  - **SOMETIMES**: `categoryCode`, `categoryName`, `imageUrl`, `cropUrl`, `validatedAt`, `technicianId`, `dueDate`, `startedAt`, `resolvedAt`, `stats.lastInspectedAt`.
  - **NEVER**: `validatedByName`, `severity`, `isEmergency` trên `TowerAnomalyDto` (`TowerDtos.cs:88-100` — FE hiện `'—'` khi thiếu, không bịa).
- **Test RED dự kiến**: `src/app/features/towers/data-access/spans-history-api-246.spec.ts`, `src/app/features/towers/pages/span-detail/span-detail-246.spec.ts`.

---

### FR-003 — Lối vào trang `/spans/:id` và rà soát mọi vị trí in `spanCode` chữ chết

- **Phát biểu EARS**:
  1. **Tab `"Khoảng cột"` tại `LineDetail`** (`src/app/features/towers/pages/line-detail/line-detail.html:238-271`):
     - **WHEN** hiển thị bảng khoảng cột của đường dây, **THE** `LineDetail` SHALL biến `span.spanCode` (`:261`) thành `<a class="detail-code-link" [routerLink]="['/spans', span.id]">`, biến `fromTowerCode` (`:262`) và `toTowerCode` (`:263`) thành link `/towers/:id` khi có ID, và bổ sung cột `Thao tác` `.col-action.col-sticky-right` chứa `<a class="app-btn-action" [routerLink]="['/spans', span.id]">Chi tiết</a>` (`colspan="7"` khi rỗng).
  2. **Khung GIS (`GisDetailPanel`) khi chọn `span`** (`src/app/features/gis/components/gis-detail-panel/gis-detail-panel.ts:209-259`, `gis-detail-panel.html:451-468`):
     - **WHEN** `view().kind === 'span'`, **THE** `GisDetailPanel` SHALL hiển thị nút `.app-btn-primary` mang nhãn `'Chi tiết khoảng cột'` cho cả 5 vai trò và điều hướng tới `['/spans', view.id]` (thay cho `/lines/:lineId?span=:id`).
  3. **Liên kết chéo `app-entity-link` (`type="span"`)** (`src/app/shared/components/entity-link/entity-link.ts:43-50`):
     - **WHEN** `entityLinkTarget('span', id)` được gọi với `id` khác rỗng, **THE** `EntityLink` SHALL trả `{ commands: ['/spans', id], queryParams: null, access: null }` (mở cho cả 5 role, không cần `lineId`, đóng `BACKLOG B-07`). *(Cần Bu duyệt supersede test khóa `entity-link.spec.ts` và `gis-monitoring-207.spec.ts` tại `Q-246-2`.)*
  4. **Chi tiết phiếu bảo trì (`MaintenanceDetail`) mục `"Khoảng cột"`** (`src/app/features/maintenance/pages/maintenance-detail/maintenance-detail.html:85-88`, `FE-REQ-229 FR-004`):
     - **WHEN** phiếu bảo trì có `data.spanId`, **THE** `MaintenanceDetail` SHALL bọc `<a class="tower-code-link md-tower-code" [routerLink]="['/spans', data.spanId]">{{ data.span?.spanCode || 'Chưa có mã khoảng cột' }}</a>` (giữ nguyên nhãn `<dt>Khoảng cột</dt>` và nội dung chữ cho `maintenance-location-229.spec.ts:14,40-41`).
  5. **Chi tiết thẩm định khiếm khuyết (`DetectionReview`) khi có `spanId`** (`src/app/features/analyst-review/pages/detection-review/detection-review.html:202-210`):
     - **WHEN** khiếm khuyết gắn với khoảng cột (`item.spanId`), **THE** `DetectionReview` SHALL hiển thị `<a class="detail-code-link" [routerLink]="['/spans', item.spanId]">{{ item.spanCode || 'Đã gắn khoảng cột' }}</a>` ở mục `Tài sản liên kết` (tương tự gắn link `/towers/:towerId` khi có `item.towerId`).
  6. **Rà soát toàn bộ các vị trí khác trong `src/` đang in `spanCode` chữ chết** *(đề xuất đưa vào phạm vi `FR-003` tại `Q-246-3`)*:

| File & Dòng | Ngữ cảnh hiện tại | Hành vi đề xuất | Ghi chú |
|---|---|---|---|
| `src/app/features/field-reports/pages/field-report-list/field-report-list.html:161-166` | Cột `Đối tượng` in `<span>` chữ chết `assetCodeText(item)` | Bọc `<a class="detail-code-link" [routerLink]="['/spans', item.spanId]">` khi là `Span` có `spanId` (và `/towers/:towerId` khi là `Tower` có `towerId`) | Giữ nguyên chữ trong ô, an toàn với `field-report-list.spec.ts:108-123` |
| `src/app/features/analyst-review/pages/detection-list/detection-list.html:210-217` & `:360-366` | Bảng và thẻ lưới chỉ kiểm `item.towerId`, nên lỗi gắn `spanId` (như `BROKEN_STRAND` BE `b9ec3e9`) đang hiện nhầm `"Chưa gắn cột"` màu đỏ | Khi `!item.towerId && item.spanId`, hiển thị `<a class="detail-code-link" [routerLink]="['/spans', item.spanId]" (click)="$event.stopPropagation()">{{ item.spanCode || 'Đã gắn khoảng cột' }}</a>` (và nhãn thẻ lưới `'Khoảng cột'`) | Sửa lỗi sai dữ liệu thật + mở lối vào `/spans/:id` |
| `src/app/features/missions/pages/mission-detail/mission-detail.html:678` | Mục `Khoảng cột` ở tab Tổng quan nhiệm vụ in `<dd>{{ span.spanCode || '—' }}</dd>` | Bọc `<a class="detail-code-link" [routerLink]="['/spans', span.spanId]">` khi `span.spanId` có giá trị | An toàn với `mission-detail.spec.ts:470-471` (`dd.textContent`) |
| `src/app/features/missions/pages/mission-detail/mission-detail.html:1583-1591` | Tab `Kết quả thẩm định` của nhiệm vụ in `item.tower` (từ `MissionDetection`) | **Giữ nguyên** vì `MissionDetection` (`missions-api.ts`) chưa map `spanId` (chỉ có `towerCode`) | Không đoán ID; có thể mở rộng khi BE/mapper có `spanId` |
| `src/app/features/analyst-review/pages/detection-review/detection-review.html:375` | Danh sách tóm tắt trong modal xác nhận | **Giữ chữ thường** (nằm trong modal thao tác) | — |
| `src/app/features/field-reports/pages/field-report-create/field-report-create.html:128`, `mission-media-review.html:333`, `anomaly-tower-assignment.ts:332` | Thẻ `<option>` / nút chọn trong dropdown form | **Giữ chữ thường** (control chọn giá trị) | — |
| `src/app/features/monitor/components/{analyst-home,technician-home}/*`, `operations-dashboard.ts:56,265` | Nhãn ngữ cảnh phụ bên trong hàng đợi đã là nút click mở lỗi/phiếu | **Giữ chữ thường** (tránh link lồng trong nút) | — |

- **Nguồn BE**: `SpanController.cs` (`GET /spans?transmissionLineId=`, `ALWAYS`: `id, spanCode, fromTowerId, toTowerId`; `SOMETIMES`: `fromTowerCode, toTowerCode`), `GisController` (`GET /gis/infrastructure`), `MaintenanceController` (`SOMETIMES`: `spanId, span.spanCode`), `AnomalyController` / `FieldReportController` (`SOMETIMES`: `targetAssetType, spanId, spanCode`).
- **Test RED dự kiến**: `src/app/features/towers/pages/span-detail/span-entry-points-246.spec.ts`.

---

### FR-004 — Xử lý lỗi HTTP `401/403/404/5xx` & Zero Error Swallowing

- **Phát biểu EARS**:
  - **IF** `GET /api/v1/spans/{id}/history` trả `404` (khoảng cột không tồn tại hoặc ngoài vùng phân công do `_access.ApplyToSpans` tại `SpanRepository.cs:71-79`), **THEN THE** `SpanDetail` SHALL hiển thị `<app-data-state kind="empty" title="Không tìm thấy khoảng cột" message="Khoảng cột không tồn tại hoặc nằm ngoài khu vực bạn được phân công." />`.
  - **IF** `GET /api/v1/spans/{id}/history` trả `403`, **THEN THE** `SpanDetail` SHALL hiển thị màn/khối báo lỗi quyền truy cập rõ ràng (`title="Không có quyền truy cập"`, thông điệp từ BE hoặc `"Bạn không có quyền xem thông tin khoảng cột này."`), không trả danh sách rỗng hay `notFound`.
  - **IF** `GET /api/v1/spans/{id}/history` trả `5xx` hoặc lỗi kết nối khi chưa có dữ liệu, **THEN THE** `SpanDetail` SHALL hiển thị `<app-data-state kind="error" [message]="error()" (retry)="load()" />` kèm nút `"Thử lại"`; nếu lỗi xảy ra khi phân trang/lọc trên dữ liệu đã tải, SHALL hiện thông báo lỗi kèm nút `"Thử lại"` và giữ nguyên trạng thái thông báo lỗi rõ.
  - **IF** `GET /api/v1/spans/{id}/history` trả `401`, **THEN THE** JWT Interceptor (`src/app/core/auth/`) SHALL thực hiện luồng silent refresh / điều hướng `/login` chuẩn (`C-02`).
- **Dẫn chiếu file:line**: `src/app/features/towers/data-access/towers-api.ts:101-116`, `src/app/shared/components/data-state/data-state.ts`, `SpanQueries.cs:89-93`, `SpanRepository.cs:71-79`.
- **Nguồn BE**: `ApiResponse` / ProblemDetails (`SOMETIMES`: `error.message`, `error.errorCode`, `error.title`; `NEVER`: stack trace ra UI).
- **Test RED dự kiến**: `src/app/features/towers/data-access/spans-history-api-246.spec.ts`, `src/app/features/towers/pages/span-detail/span-detail-246.spec.ts`.

---

## 4. API / RBAC Contract, `openapi.draft.yaml`, `HANDOFF.md` & Đánh giá `B-27`

### 4.1 Endpoints sử dụng

| Route | Contract hiện hành FE | BE `origin/main @ 1176908` | RBAC | Ghi chú |
|---|---|---|---|---|
| `GET /api/v1/spans/{id}` | `docs/contracts/api-index.md:170` | `SpanController.cs:48-63` | 5 roles (`rbac-matrix.md:249`) | `SpanDto` |
| `GET /api/v1/spans/{id}/history` | **Chưa có** → ghi `docs/contracts/openapi.draft.yaml` | `SpanController.cs:70-81` (`d3b458f`) | `[Authorize(Roles = AllAuthenticatedRoles)]` | `page`, `pageSize`, `validationStatus`, `from`, `to` → `SpanHistoryDto` |
| `GET /api/v1/regions` | `docs/contracts/api-index.md` | `RegionController` | 5 roles (`rbac-matrix.md:231`) | Tra tên vùng theo `span.regionId` |

### 4.2 Đồng bộ `openapi.draft.yaml` & `HANDOFF.md` (`D-43`)
- Đã bổ sung `/api/v1/spans/{id}/history` vào `docs/contracts/openapi.draft.yaml` với `x-req-id: FE-REQ-246`, `x-status: implemented-in-BE d3b458f`.
- Đã bổ sung dòng `D-43` vào `docs/contracts/HANDOFF.md` nhờ BE xuất lại `api-index.md`, `openapi.json`, `rbac-matrix.md` cho `GET /api/v1/spans/{id}/history` (và đề xuất cân nhắc bổ sung `regionName` tùy chọn vào `SpanDto`, cùng `spanId`/`spanCode` vào `MissionMaintenanceTaskDto` cho `B-27`).

### 4.3 Đánh giá `BACKLOG B-27` (đã đọc BE `origin/main @ 1176908`)
- Đã kiểm tra trực tiếp `Services/OperationsService/UavPms.OperationsService.Application/Features/Missions/DTOs/MissionWorkflowDtos.cs:62-75` và `Services/OperationsService/UavPms.OperationsService.API/Controllers/MissionController.cs:375`:
  - `GET /api/v1/missions/{id}/maintenance-tasks` trả `IReadOnlyList<MissionMaintenanceTaskDto>`.
  - Các trường hiện có trên `MissionMaintenanceTaskDto`: `Id, MissionId, DetectionId, Title, Priority, TowerCode, DefectDescription, SuggestedAction, Status, AssignedTeam, CreatedAt`.
  - **Kết luận**: `MissionMaintenanceTaskDto` **CHƯA có `SpanCode` hay `SpanId` (và cũng chưa có `TowerId`)**.
  - **Hành động**: **Giữ nguyên `B-27` trong `docs/BACKLOG.md`** (không tự bịa `spanCode`/`spanId` trên tab Bảo trì của Chi tiết nhiệm vụ) và ghi vào `HANDOFF.md` (`D-43`) đề xuất BE bổ sung tùy chọn `towerId`, `spanId`, `spanCode` (nullable) vào `MissionMaintenanceTaskDto`.

---

## 5. Out of Scope (Cấm AI tự ý thêm)

- Không sửa bất kỳ file nào phía BE (`D:\UavPms_BEE`), không sửa tay `docs/contracts/openapi.json`, `docs/contracts/api-index.md`, `docs/contracts/rbac-matrix.md`.
- Không thêm nút tạo/sửa/xóa/ngừng hoạt động khoảng cột (BE `SpanController` là read-only).
- Không tự đoán hoặc bịa `spanCode` trong `GET /missions/{id}/maintenance-tasks` (`B-27`) khi BE chưa trả về.
- Không thêm nguồn bản đồ hay gọi API ngoài (`C-01`).

---

## 6. Câu hỏi mở (Kèm khuyến nghị để Bu duyệt)

1. **`Q-246-1` (Phạm vi tái dùng `AssetHistoryTabs` giữa `SpanDetail` và `TowerDetail` — FR-002)**:
   - **Phương án 1 (Recommended)**: Tách parser lịch sử dùng chung (`normalizeAssetAnomaly`, `normalizeAssetMaintenance`, `normalizeAssetHistoryStats`) tại `towers-api.ts` và tạo component `AssetHistoryTabs` trong `src/app/features/towers/components/asset-history-tabs/` dùng cho `SpanDetail` trước; giữ nguyên template `tower-detail.html` hiện hành trong slice `246` để không phá vỡ các selector `#tower-tab-*` / test đang khóa/hiện hành của `tower-detail`, và mở 1 dòng dọn tái dùng `AssetHistoryTabs` cho `TowerDetail` về sau (hoặc chuyển `TowerDetail` sang dùng chung nếu Bu đồng ý).
   - **Phương án 2**: Chuyển cả `TowerDetail` và `SpanDetail` sang `AssetHistoryTabs` ngay trong `FE-REQ-246` (giữ nguyên `#tower-tab-anomalies` / bảng cũ qua input/selector).
2. **`Q-246-2` (Đổi đích của `app-entity-link` `type="span"` & nút GIS khi chọn `span` — C-07 Supersede 2 test khóa)**:
   - Hiện tại `src/app/shared/components/entity-link/entity-link.spec.ts:65-75,82-89,100-101` (khóa `FE-REQ-207`) kiểm `span` đi `/lines/:lineId?span=:id` và chặn `Inspector`, còn `src/app/features/gis/pages/gis-monitoring/gis-monitoring-207.spec.ts:634-656` kiểm nút `'Chi tiết đường dây'` và route `['/lines', 'l1'], { queryParams: { span: 's1' } }` khi chọn `'span'`.
   - **Đề xuất (Recommended)**: Bu **duyệt supersede** đúng 2 đoạn test khóa đó để thống nhất toàn app mở `/spans/:id` cho cả 5 vai trò (`Chi tiết khoảng cột` trên GIS và `entityLinkTarget('span', id)` → `['/spans', id]` với `access: null`).
3. **`Q-246-3` (Mở rộng link `/spans/:id` cho 3 chỗ `spanCode` chữ chết ngoài các chỗ đã nêu trong FR-003)**:
   - **Phương án 1 (Recommended)**: Sửa luôn cả 3 vị trí chữ chết / lỗi hiển thị thật ở `field-report-list.html:161-166`, `detection-list.html:210-217,360-366` (cũng sửa lỗi hiện nhầm `"Chưa gắn cột"` khi `spanId` có giá trị từ BE `b9ec3e9`), và `mission-detail.html:678`; giữ chữ thường ở `<option>`, modal tóm tắt, dòng phụ Dashboard và tab Kết quả thẩm định của mission (`MissionDetection` chưa có `spanId`).
   - **Phương án 2**: Chỉ sửa 4 chỗ chính nêu trực tiếp (`line-detail`, `GisDetailPanel`, `maintenance-detail`, `detection-review`), ghi 3 chỗ còn lại vào backlog.

---

## Quyết định
- Q-246-1: chọn PA1. AssetHistoryTabs (features/towers/components/asset-history-tabs/) + bộ chuẩn hóa lịch sử dùng chung tách từ towers-api.ts dùng cho SpanDetail. Giữ nguyên template tower-detail.html; hành vi và test của tower-detail không đổi. Ghi BACKLOG B-37: "Chuyển tower-detail sang AssetHistoryTabs để bỏ phần hiển thị trùng (FE-REQ-246 Q-246-1)".
- Q-246-2: DUYỆT supersede (C-07, GIS là vùng cần Human duyệt — đây là duyệt của Bu):
  - entity-link.spec.ts:65-75, 82-89, 100-101 → span trỏ `/spans/:id`, mở link cho cả 5 role; span chỉ cần `id` (không cần lineId). Giữ nguyên các assertion của line/project/tower/anomaly/region (Inspector vẫn KHÔNG có link line/project).
  - gis-monitoring-207.spec.ts:634-656 → nhánh span: đúng 1 nút chính "Chi tiết khoảng cột", navigate(['/spans', 's1']). Nhánh line giữ nguyên "Chi tiết đường dây" + ['/lines','l1']. Giữ nguyên check Inspector :684-698 và mọi case khác.
  - Ghi vào .claude/locked-tests.txt 1 dòng: "# FE-REQ-246 Q-246-2 supersede (Bu duyệt 2026-12-14): entity-link.spec.ts span → /spans/:id cho 5 role; gis-monitoring-207.spec.ts:634-656 nhánh span → 'Chi tiết khoảng cột' + ['/spans', id]." Chỉ đổi đúng các dòng nêu trên, không sửa assertion khác.
- Q-246-3: chọn PA1. Link `/spans/:id` tại field-report-list.html:161-166, detection-list.html:210-217 và 360-366 (kèm sửa hiện nhầm "Chưa gắn cột" khi có spanId), mission-detail.html:678. Chỉ tạo link khi có spanId; không có spanId → chữ thường, thiếu mã → "—". Giữ chữ thường ở <option>, modal tóm tắt, dòng phụ Dashboard, tab Kết quả thẩm định. Mỗi chỗ phải có test RED.
- Bổ sung FR-001 (khu vực): tra tên vùng bằng GET /api/v1/regions/{id} (5 role đều được, rbac-matrix.md:234), không tải cả danh sách /regions. Lỗi tra vùng không chặn trang: ô Khu vực hiện "Không tải được khu vực", không bịa tên. Thiếu regionId → "—".
- Bổ sung FR-003: route cũ `/lines/:id?span=` vẫn chạy như trước (không phá link cũ đã có).
- Bổ sung FR-004: 400 (tham số lọc sai, ví dụ từ ngày > đến ngày) → báo lỗi tại khối lọc, giữ dữ liệu trang. FE chặn trước từ ngày > đến ngày.
- HANDOFF D-43 giữ như commit 48d65cd.
