# [FE-REQ-246] Agreed Acceptance Test List (Gate 5 — Locked TDD)

> **Gate 5 Rule**: Danh sách test này PHẢI được chốt trước khi Coding Agent sửa `src/`. Mọi test phải chứng minh hành vi từ `spec.md`, không bao giờ sửa assertion theo bug của code.

- **Approved By (QA/PO)**: Human Owner (Bu)
- **Approved Date**: 2026-12-14

---

## 0. Quy trình Khóa Test Chống Gian Lận (`RED → LOCK → GREEN`)

1. Sau khi Bu gõ `DUYỆT FROZEN FE-REQ-246`: chuyển `spec.md` sang `FROZEN` kèm nguyên văn quyết định của Bu và cập nhật phần trên.
2. Viết các file test RED mới (bảng §1), chạy xác nhận FAIL đúng lý do nghiệp vụ (không lỗi compile), append đường dẫn vào `.claude/locked-tests.txt`, commit riêng `test(FE-REQ-246): lock red tests`.
3. Mọi thay đổi đối với file đã khóa cũ trong `.claude/locked-tests.txt` (§2) **CHỈ** được phép thực hiện khi Bu duyệt tường minh trong lệnh `DUYỆT FROZEN FE-REQ-246`.

---

## 1. Bảng Ánh xạ `FR-xxx` / `HC-xx` ↔ Test Case (Given-When-Then)

| Mã Spec | Kịch bản Gherkin (Given / When / Then) | Loại Test & File Đích | Trạng thái |
|---|---|---|---|
| `FR-002` / `FR-004` | **Given** service `SpansHistoryApi` **When** gọi `history(spanId, { page: 2, pageSize: 20, validationStatus: 'Confirmed', from: '2026-12-01', to: '2026-12-10' })` **Then** phát `GET /api/v1/spans/{id}/history` với đúng query UTC ISO, chuẩn hóa `SpanHistoryDto` (`span`, `anomalies[]`, `maintenanceHistory[]`, `stats`, `anomaliesPagination`, `maintenancePagination`) không bịa trường thiếu, và ném nguyên lỗi HTTP `401/403/404/500` không nuốt lỗi. | `Vitest` (`src/app/features/towers/data-access/spans-history-api-246.spec.ts`) | `[ ] FROZEN` |
| `FR-001` / `HC-02` | **Given** người dùng thuộc bất kỳ 1 trong 5 vai trò (`SystemAdmin`, `Manager`, `Inspector`, `Analyst`, `Technician`) truy cập route `/spans/:id` **When** `GET /spans/{id}/history` và `GET /regions` thành công **Then** hiển thị Header + lưới 8 ô (`Mã khoảng cột`, `Đường dây`, `Cột đầu / cuối`, `Thứ tự`, `Chiều dài (m)`, `Khu vực` tên tiếng Việt không hiện GUID, `Lần phát hiện lỗi gần nhất` `UTC+7` hoặc `—`, `Trạng thái` chữ màu phẳng), ẩn nút ghi/xóa, và link `/lines/:id` chỉ clickable với `SystemAdmin`/`Manager` (chữ phẳng với `Inspector`/`Analyst`/`Technician`). | `Vitest` (`src/app/features/towers/pages/span-detail/span-detail-246.spec.ts`) | `[ ] FROZEN` |
| `FR-002` / `HC-03` | **Given** `SpanDetail` đã tải thống kê `stats` và 2 tab `Khiếm khuyết` / `Lịch sử bảo trì` **When** đổi trang từng tab độc lập, lọc `validationStatus` + `Từ ngày` / `Đến ngày`, nhập ngày đảo ngược (`Đến ngày < Từ ngày`), hoặc nhận dữ liệu lẫn mục mở và mục đã xử lý (`Resolved`/`Rejected`, phiếu `Closed`/`Cancelled`) **Then** phân trang riêng từng tab gọi đúng `page`, chặn request ngày đảo với cảnh báo `role="alert"`, mục mở xếp trên mục đã xử lý, mục đã xử lý mang `.is-resolved-row` + chữ xanh kèm `✓` và hạ mức độ/ưu tiên về trung tính. | `Vitest` (`src/app/features/towers/pages/span-detail/span-detail-246.spec.ts`) | `[ ] FROZEN` |
| `FR-004` | **Given** `GET /api/v1/spans/{id}/history` trả `404`, `403`, hoặc `500` (lần đầu và khi phân trang) **When** `SpanDetail` xử lý lỗi **Then** `404` hiện `"Không tìm thấy khoảng cột"`, `403` hiện thông báo không có quyền truy cập, `500` hiện thông báo lỗi kèm nút `"Thử lại"` gọi lại `load()`, không nuốt lỗi thành mảng rỗng. | `Vitest` (`src/app/features/towers/pages/span-detail/span-detail-246.spec.ts`) | `[ ] FROZEN` |
| `FR-003` / `HC-01` | **Given** các màn có lối vào khoảng cột **When** mở `LineDetail` tab `"Khoảng cột"`, `GisDetailPanel` khi chọn `span`, `EntityLink` `type="span"`, `MaintenanceDetail` mục `"Khoảng cột"`, `DetectionReview` có `spanId` (cùng `field-report-list` / `detection-list` / `mission-detail` theo lựa chọn Bu) **Then** đều dẫn tới `/spans/:id` (hoặc `/towers/:id` cho cột đầu/cuối trên `line-detail`), giữ nguyên quyền 5 role, không dùng nguồn bản đồ ngoài (`HC-01`). | `Vitest` (`src/app/features/towers/pages/span-detail/span-entry-points-246.spec.ts`) | `[ ] FROZEN` |

---

## 2. Đề xuất Supersede test khóa cũ theo `C-07` *(Đã được Human Owner Bu duyệt 2026-12-14)*

Các kiểm thử khóa trước đây giả định FE chưa có trang `/spans/:id` nên ép link `span` trỏ sang `/lines/:lineId?span=:id` (bị chặn với `Inspector`):

1. `src/app/shared/components/entity-link/entity-link.spec.ts`:
   - Dòng `65-68` (`it('span → /lines/:lineId?span=:id')`): đổi kỳ vọng `href` sang `/spans/s9`.
   - Dòng `72-75` (`expect(entityLinkTarget('span', 's1', 'l1'))`): đổi kỳ vọng `{ commands: ['/spans', 's1'], queryParams: null }`.
   - Dòng `82-89` (`for (const type of ['line', 'span', 'project'])`): bỏ `'span'` khỏi danh sách bị chặn với `Inspector`, bổ sung kiểm `span` sinh `<a href="/spans/x1">` cho `Inspector`.
   - Dòng `100-101` (`spanWithoutLine`): bỏ kỳ vọng `lineId: null` làm mất link vì `/spans/:id` không cần `lineId`.
2. `src/app/features/gis/pages/gis-monitoring/gis-monitoring-207.spec.ts`:
   - Dòng `634-656` (`it.each([['span', ...], ['line', ...]])('FR-028 %s có một nút chi tiết đường dây, giữ span query')`): tách kỳ vọng cho `kind === 'span'` sang nhãn nút `'Chi tiết khoảng cột'` và điều hướng `['/spans', 's1']` (giữ nguyên nhánh `line` → `'Chi tiết đường dây'` và `['/lines', 'l1']`, giữ nguyên test RBAC `Inspector` tại `:684-698`).

---

## 3. Kiểm soát chất lượng & Static Gates

- [ ] `npm run check:policy` = 0 vi phạm (`C-01`, không CDN ngoài, không lộ dữ liệu nhạy cảm).
- [ ] `npm run check:arch` = 0 vi phạm mới (không cross-import giữa các feature).
- [ ] `npm run lint:changed` = 0 lỗi / 0 cảnh báo.
- [ ] Toàn bộ Vitest targeted (`spans`, `line-detail`, `tower-detail`, `entity-link`, `gis`, `maintenance-detail`, `detection-review`, `detection-list`, `field-report-list`, `mission-detail`) và `npm run verify:all` pass 100%.
