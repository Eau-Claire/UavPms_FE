# [FE-REQ-247] Agreed Acceptance Test List (Gate 5 — Locked TDD)

> **Gate 5 Rule**: Danh sách test này PHẢI được chốt trước khi Coding Agent sửa `src/`. Mọi test phải chứng minh hành vi từ `spec.md`, không bao giờ sửa assertion theo bug của code.

- **Approved By (QA/PO)**: Human Owner (Bu)
- **Approved Date**: 2026-12-14

---

## 0. Quy trình Khóa Test Chống Gian Lận (`RED → LOCK → GREEN`)

1. Sau khi Bu gõ `DUYỆT FROZEN FE-REQ-247 + duyệt supersede ...`: cập nhật `spec.md` sang `FROZEN` kèm nguyên văn quyết định, mở khóa đúng các dòng đã duyệt ở §2, viết các test RED mới ở §1.
2. Xác nhận test RED fail đúng lý do nghiệp vụ (0 lỗi compile, 0 lỗi lint), append đường dẫn mới + ghi chú supersede vào `.claude/locked-tests.txt`, commit riêng `test(FE-REQ-247): lock red tests`.
3. Chuyển sang code `src/` và tài liệu rule (`FR-002`) cho tới khi GREEN toàn bộ, không đụng file khóa hay `specs/`.

---

## 1. Bảng Ánh xạ `FR-xxx` / `HC-xx` ↔ Test Case (Given-When-Then)

| Mã Spec | Kịch bản Gherkin (Given / When / Then) | Loại Test & File Đích | Trạng thái |
|---|---|---|---|
| `FR-001` / `HC-04` | **Given** hằng số dùng chung `DEFAULT_PAGE_SIZE` trong `src/app/shared/utils/` **When** khởi tạo `Pagination`, `MissionList`, `MissionDetail` (`resultPageSize`), `AssessmentList`, `TowerList`, `LineList`, `LineDetail`, `ProjectList`, `ProjectDetail`, `ReportsPage`, `ReportsApi`, `FieldReportList`, `MaintenanceList`, `DroneManagement`, `RegionManagement`, `RegionDetail`, `UserManagement`, `AuditLogViewer`, `DetectionList`, `AnomalyApi`, `InspectionHistory`, `InspectionFilters`, `GisHierarchy`, `MonitorApi` **Then** mọi danh sách phân trang hiển thị dùng `DEFAULT_PAGE_SIZE === 20`, còn `PREVIEW_SIZE` / `defaultLimit` / `RECENT_COMPLETED_LIMIT` (5) và bộ nạp `100` giữ nguyên. | `Vitest` (`src/app/shared/utils/pagination-20-247.spec.ts`) | `[ ] FROZEN` |
| `FR-002` | **Given** 2 tài liệu quy chuẩn `.agent/rules/20-ux-ui-standards.md:68` và `docs/UI_DESIGN_TOKENS.md:63` **When** kiểm tra mục phân trang mặc định **Then** cả hai ghi `pageSize = 20` kèm quyết định `Human Owner Bu 2026-12-14`. | `Check thủ công / Verify` | `[ ] FROZEN` |
| `FR-003` / `HC-02` | **Given** `SystemAdmin` mở `OperationsDashboard` **When** khởi tạo, chọn vùng, chuyển tab, bấm Làm mới, hoặc nhận sự kiện `RealtimeRefreshService` **Then** Dashboard chỉ có 3 tab nghiệp vụ (không có `"Nhật ký quản trị"` hay `[data-dashboard-view="audit"]`), phát 0 request `/audit-logs`, giữ 4 KPI, đồng thời route `/system/audit-logs` + `AuditLogViewer` vẫn hoạt động độc lập với `pageSize = 20`. | `Vitest` (`src/app/features/monitor/pages/dashboard/operations-dashboard-no-audit-247.spec.ts`) | `[ ] FROZEN` |
| `FR-004` / `HC-03` | **Given** card tư liệu chứa ảnh/video dọc hoặc quá khổ trong `MissionMediaReview` (`.media-catalog-preview`) và `MissionDetail` (`.preview-media-visual`, `.defect-image`) **When** render lưới card **Then** khung preview có chiều cao cố định cùng tỷ lệ trên mọi card (`position: relative; overflow: hidden`), phần tử `img`/`video` mang `position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover`, và vẫn giữ nhãn thời lượng `.media-video-duration` + fallback lỗi ảnh. | `Vitest` (`src/app/features/analyst-review/pages/detection-review/media-card-fixed-frame-247.spec.ts`) | `[ ] FROZEN` |
| `FR-005` | **Given** giao diện người dùng (Dashboard `OperationsDashboard` và Cấu hình hệ thống `SystemSettingsApi`) **When** hiển thị KPI/tab và mô tả/thông báo lỗi kiểm tra `Assessment:*` **Then** Dashboard hiển thị `'Hồ sơ sẵn sàng lập nhiệm vụ'`, không chứa `'MF01'`/`'MF02'`, và mô tả/lỗi ở `SystemSettingsApi` không chứa `'MF01'`/`'MF02'`. | `Vitest` (`src/app/features/monitor/pages/dashboard/operations-dashboard-no-audit-247.spec.ts`) | `[ ] FROZEN` |
| `FR-006` | **Given** `SpanDetail` nhận `span.regionId = "00000000-0000-0000-0000-000000000000"` **When** tải dữ liệu khoảng cột **Then** ô `Khu vực` hiển thị `"—"` và `RegionsApi.get` / `/regions` được gọi 0 lần. | `Vitest` (`src/app/features/towers/pages/span-detail/span-detail-empty-guid-247.spec.ts`) | `[ ] FROZEN` |

---

## 2. Danh sách CHÍNH XÁC Test Khóa Cần Supersede theo `C-07` *(Đã được Human Owner Bu duyệt 2026-12-14)*

Các file sau đang nằm trong `.claude/locked-tests.txt` và có assertion gắn trực tiếp vào `pageSize = 10` cũ hoặc tab `"Nhật ký quản trị"` trên Dashboard:

1. **`src/app/features/field-reports/pages/field-report-list/field-report-list.spec.ts`** *(khóa `FE-REQ-203`)*
   - Dòng `94`: `'requests 10 items per page, renders EVN flat table with plain semantic text and Chi tiết link to /ai-review/:id'` → `'requests 20 items per page, renders EVN flat table with plain semantic text and Chi tiết link to /ai-review/:id'`
   - Dòng `96`: `expect(api.list).toHaveBeenCalledWith(expect.objectContaining({ page: 1, pageSize: 10 }));` → `expect(api.list).toHaveBeenCalledWith(expect.objectContaining({ page: 1, pageSize: 20 }));`

2. **`src/app/features/maintenance/pages/maintenance-list/maintenance-list.spec.ts`** *(khóa `FE-REQ-204`)*
   - Dòng `96`: `expect(api.list).toHaveBeenCalledWith({ page: 1, pageSize: 10, status: '', priority: '' });` → `expect(api.list).toHaveBeenCalledWith({ page: 1, pageSize: 20, status: '', priority: '' });`
   - Dòng `117`: `expect(api.list).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2, pageSize: 10 }));` → `expect(api.list).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2, pageSize: 20 }));`
   - Dòng `123`: `pageSize: 10,` → `pageSize: 20,`
   - Dòng `137`: `pageSize: 10,` → `pageSize: 20,`

3. **`src/app/features/gis/data-access/gis-hierarchy.spec.ts`** *(khóa `FE-REQ-207`)*
   - Dòng `281`: `it('phân trang lịch sử 10 dòng/trang', () => {` → `it('phân trang lịch sử 20 dòng/trang', () => {`
   - Dòng `282`: `expect(HISTORY_PAGE_SIZE).toBe(10);` → `expect(HISTORY_PAGE_SIZE).toBe(20);`
   - Dòng `284`: `expect(pageItems(items, 1)).toEqual({ items: items.slice(0, 10), page: 1, totalPages: 3 });` → `expect(pageItems(items, 1)).toEqual({ items: items.slice(0, 20), page: 1, totalPages: 2 });`
   - Dòng `285`: `expect(pageItems(items, 3).items).toEqual([20, 21, 22]);` → `expect(pageItems(items, 2).items).toEqual([20, 21, 22]);`

4. **`src/app/features/projects/pages/project-detail/project-detail-ux.spec.ts`** *(khóa `FE-REQ-215`)*
   - Dòng `197`: `it('V2-04: paginates Tab 1 and Tab 2 with pageSize = 10 and supports Tab 1 search/filter/sort + Tab 2 search', async () => {` → `it('V2-04: paginates Tab 1 and Tab 2 with pageSize = 20 and supports Tab 1 search/filter/sort + Tab 2 search', async () => {`
   - Dòng `198`: `api.get.mockReturnValue(of(makeDetail('Active', {}, 12, 12)));` → `api.get.mockReturnValue(of(makeDetail('Active', {}, 22, 22)));`
   - Dòng `201`: `expect(root.querySelectorAll('[aria-labelledby="project-towers-title"] tbody tr')).toHaveLength(10);` → `expect(root.querySelectorAll('[aria-labelledby="project-towers-title"] tbody tr')).toHaveLength(20);`
   - Dòng `220`: `expect(root.querySelector('[aria-labelledby="project-towers-title"] tbody a.code-link')?.textContent?.trim()).toBe('HCM-TNP-172-T12');` → `expect(root.querySelector('[aria-labelledby="project-towers-title"] tbody a.code-link')?.textContent?.trim()).toBe('HCM-TNP-172-T22');`
   - Dòng `223`: `expect(root.querySelectorAll('[aria-labelledby="project-missions-title"] tbody tr')).toHaveLength(10);` → `expect(root.querySelectorAll('[aria-labelledby="project-missions-title"] tbody tr')).toHaveLength(20);`

5. **`src/app/features/admin/pages/region-detail/region-detail-tabs.spec.ts`** *(khóa `FE-REQ-216`)*
   - Dòng `31`: `it('renders tabbed tables with list columns, search, 10-row pagination, and .app-btn-action Chi tiết links for Manager', () => {` → `it('renders tabbed tables with list columns, search, 20-row pagination, and .app-btn-action Chi tiết links for Manager', () => {`
   - Dòng `56`: `items: Array.from({ length: 12 }, (_, idx) => ({` → `items: Array.from({ length: 22 }, (_, idx) => ({`
   - Dòng `69`: `pagination: { page: 1, pageSize: 100, totalItems: 12, totalPages: 1 },` → `pagination: { page: 1, pageSize: 100, totalItems: 22, totalPages: 1 },`
   - Dòng `111`: `'Vị trí cột (12)',` → `'Vị trí cột (22)',`
   - Dòng `122`: `// Tab 2: Vị trí cột — default 10 rows per page + search filter` → `// Tab 2: Vị trí cột — default 20 rows per page + search filter`
   - Dòng `125`: `expect(root.querySelectorAll('#region-panel-towers tbody tr').length).toBe(10);` → `expect(root.querySelectorAll('#region-panel-towers tbody tr').length).toBe(20);`
   *(Lưu ý: dòng `127` tìm `'BT-T-12'` vẫn hợp lệ vì nằm trong 22 phần tử `BT-T-1..BT-T-22`.)*

6. **`src/app/features/monitor/pages/dashboard/dashboard-tabs-208.spec.ts`** *(khóa `FE-REQ-208`)*
   - Dòng `90`: `it('SystemAdmin has unboxed priority and lazy audit tabs; Manager does not see audit', () => {` → `it('SystemAdmin has unboxed priority tabs without audit tab or /audit-logs request', () => {`
   - Dòng `96`: `expect(buttons).toHaveLength(4);` → `expect(buttons).toHaveLength(3);`
   - Dòng `97`: `expect(buttons[3].textContent).toContain('Nhật ký quản trị');` → `expect(host.textContent).not.toContain('Nhật ký quản trị');`
   - Dòng `101-104`: bỏ click `buttons[3]` và `http.expectOne(.../audit-logs)` (giữ nguyên dòng `100` `http.expectNone(request => request.url.endsWith('/audit-logs'));`).

7. **`src/app/features/monitor/pages/dashboard/operations-dashboard-218.spec.ts`** *(khóa `FE-REQ-218`)*
   - Dòng `26`: `it('does not request audit data until an administrator chooses the audit tab', () => {` → `it('omits the audit tab and never requests /audit-logs on administrator dashboard', () => {`
   - Dòng `29-36`: thay kiểm tra click `[data-dashboard-view="audit"]` và `http.expectOne(.../audit-logs)` bằng `expect(host.querySelector('[data-dashboard-view="audit"]')).toBeNull();` (giữ nguyên dòng `28` `http.expectNone((request) => request.url.endsWith('/audit-logs'));`).

8. **`src/app/features/monitor/pages/dashboard/unified-dashboard-219.spec.ts`** *(khóa `FE-REQ-219`)*
   - Dòng `39`: `expect(shell.querySelectorAll('[role="tab"]')).toHaveLength(role === 'SystemAdmin' ? 4 : 3);` → `expect(shell.querySelectorAll('[role="tab"]')).toHaveLength(3);`

*(Ghi chú thêm — các file **CHƯA khóa** trong `.claude/locked-tests.txt` cũng sẽ cập nhật đồng bộ ở pha CODE/TEST: `line-list.spec.ts:54` `pageSize: 10 → 20` và `operations-dashboard-218-correction.spec.ts:94-115` bỏ kịch bản bấm tab audit trên Dashboard.)*

---

## 3. Kiểm soát chất lượng & Static Gates

- [ ] `npm run check:policy` = 0 vi phạm mới.
- [ ] `npm run check:arch` = 0 vi phạm mới.
- [ ] `npm run lint:changed` = 0 lỗi / 0 cảnh báo.
- [ ] Toàn bộ Vitest và `npm run build` (`npm run verify:all`, initial bundle `< 900 kB`) pass 100%.
