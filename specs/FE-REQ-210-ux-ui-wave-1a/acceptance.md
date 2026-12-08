# [FE-REQ-210-ux-ui-wave-1a] Agreed Acceptance Test List (Gate 5 — Locked TDD)

> **Gate 5 Rule**: Danh sách test này được chốt trước khi Coding Agent sửa `src/`. Mọi test chứng minh hành vi từ `spec.md`, không sửa assertion theo bug của code.

- **Approved By (QA/PO)**: `Human Owner`
- **Approved Date**: `2026-12-08`

---

## 0. Quy trình Khóa Test Chống Gian Lận (`RED → LOCK → GREEN`)

1. **Bước `TEST`**: Tạo và cập nhật các file test dưới đây, chạy xác nhận RED fail đúng lý do (không phải lỗi compile), ghi các đường dẫn test mới và lý do supersede `gis-monitoring-207.spec.ts` vào `.claude/locked-tests.txt`.
2. **Supersede Q1 (Human Owner Approved 2026-12-08) & Tinh chỉnh trực quan vòng 2 (Human Owner 2026-12-08)**: Trong `gis-monitoring-207.spec.ts`, thay các assertion kiểm tra `.gis-popover[role="dialog"]` và `expect(root.querySelector('[role="tab"]')).toBeNull()` bằng kiểm tra Right Panel 2 Tab (`<app-gis-detail-panel>`), cập nhật kỳ vọng placeholder ô tìm kiếm `/gis` theo `FR-004`, và ở vòng tinh chỉnh bỏ kiểm tra `.gis-detail-title` (do Header bỏ tiêu đề lặp) + đổi selector nút chính `button[nz-button]` sang `button.app-btn-primary`. Mọi case không liên quan trong `gis-monitoring-207.spec.ts` giữ nguyên.
3. **Bước `CODE` → `VERIFY`**: Code trong `src/**` (và đồng bộ text trong các unit test không khóa nếu đổi nhãn tiêu đề/bảng ở trang ngoài phạm vi khóa) đến khi toàn bộ test xanh; chạy `npm run verify:all`.

---

## 1. Bảng Ánh xạ `FR-xxx` / `HC-xx` ↔ Test Case (Given-When-Then)

| Mã Spec | Kịch bản Gherkin (Given / When / Then) | Loại Test & File Đích | Trạng thái |
|---|---|---|---|
| `FR-001` | **Given** `/regions` chứa vùng `Ward`, `Commune`, vùng `isActive: false`, và vùng cấp 1 `City` **When** `GisApi.getRegions()` tải danh mục vùng và `/gis` tính marker/dropdown **Then** `GisApi.getRegions()` gọi `/regions` KHÔNG gửi `type=Ward` và giữ đủ mọi vùng có tài sản; marker không hiện `—`; dropdown `Phường/Xã` hiện đúng tên và không bao giờ sinh các dòng `—` trùng lặp nếu có `regionId` thiếu trong lookup; `RegionsApi.getAll()` vẫn gửi `type=Ward`. | `Vitest` (`gis-api-210.spec.ts`, `gis-monitoring-210.spec.ts`) | `[x] RED -> GREEN` |
| `FR-002` | **Given** người dùng đã đăng nhập với các role (`SystemAdmin`, `Manager`, `Inspector`, `Analyst`, `Technician`) **When** render `Sidebar` **Then** thanh điều hướng có đúng 7 mục (`Trang chủ`, `Bản đồ GIS`, `Tài sản`, `Kiểm tra`, `Bảo trì`, `Báo cáo`, `Quản trị`), mục con đúng nhãn EVN và lọc theo `ROUTE_ROLES`, ẩn `Quản trị` với role không có quyền, hỗ trợ `aria-expanded`, `aria-haspopup="menu"`, `role="menu"`/`menuitem`, bàn phím `Enter`/`Space`/`ArrowDown`/`Escape`. | `Vitest` (`src/app/core/layout/sidebar/sidebar.spec.ts`) | `[x] RED -> GREEN` |
| `FR-003` | **Given** các trang quản lý, Dashboard, menu và `/gis` **When** render UI và tiêu đề route **Then** sử dụng nhất quán thuật ngữ EVN (`Khiếm khuyết`, `Đường dây`, `Vị trí cột` / `Cột`, `Chiều dài (m)`, `Đợt kiểm tra`, `Kiểm tra tiền bay`, `Thẩm định khiếm khuyết`, `Thiết bị UAV`). | `Vitest` (`sidebar.spec.ts`, `gis-monitoring-210.spec.ts`, route/page specs) | `[x] RED -> GREEN` |
| `FR-004` | **Given** ô tìm kiếm trên `/gis` và bảng chính **When** render input tìm kiếm **Then** placeholder nêu rõ trường tìm kiếm (trên `/gis` là `"Tìm theo mã, tên đường dây, mã cột hoặc phường"`), không dùng `...` / `…` chung chung. | `Vitest` (`gis-monitoring-210.spec.ts`, `gis-monitoring-207.spec.ts`) | `[x] RED -> GREEN` |
| `FR-005` | **Given** trang `/gis` đang mở **When** chưa chọn đối tượng thì không có panel phải và không có `.gis-popover`; **When** click vào `Vị trí cột`, `Đường dây`, `Khoảng cột`, hoặc `Khu vực` **Then** mở Right Panel với Header tối giản không tiêu đề lặp (chỉ có nút `Quay lại` disable khi stack rỗng + nút chữ `Đóng` `.app-btn-secondary`), Tab 1 hiển thị danh sách xổ xuống cho `Khu vực`/`Đường dây` + liên kết cột/đường dây cho `Khoảng cột` (bấm chọn zoom bản đồ, chuyển panel và đẩy bước cũ vào stack `Quay lại`), cùng nút chính `.app-btn-primary` tôn trọng RBAC. | `Vitest` (`gis-monitoring-210.spec.ts`, `gis-monitoring-207.spec.ts`, `gis-api-210.spec.ts`) | `[x] RED -> GREEN` |
| `FR-006` | **Given** Right Panel đang mở Tab 1 **When** chưa bấm Tab 2 thì KHÔNG gọi `getTowerHistory`/`getMaintenanceTickets`; **When** bấm Tab 2 (`Khiếm khuyết & Bảo trì`) thì mới lazy-load và hiển thị thẳng danh sách khiếm khuyết + phiếu bảo trì (không dropdown), mỗi dòng là mục/link bấm được mở thẳng trang chi tiết theo RBAC; **When** đang ở Tab 2 của đối tượng A và chọn sang đối tượng B thì hủy request cũ, xóa ngay dữ liệu A và nạp dữ liệu B; **When** API lỗi `403`/`500` thì hiện thông báo lỗi rõ, không nuốt lỗi. | `Vitest` (`gis-monitoring-210.spec.ts`, `gis-api-210.spec.ts`) | `[x] RED -> GREEN` |
| `FR-007` | **Given** màn hình desktop `1280px–1440px+` **When** mở `/gis` và 6 trang danh sách (`/towers`, `/lines`, `/projects`, `/missions`, `/maintenance`, `/admin/regions`) **Then** thanh tìm kiếm + lọc + sắp xếp/thao tác nằm gọn 1 hàng (`flex-wrap: nowrap`), ô tìm kiếm `/gis` không bị cắt cụt chữ placeholder. | CSS layout & `verify:all` | `[x] RED -> GREEN` |
| `HC-01..HC-05` | `check:policy`, `check:arch`, `lint:changed`, full Vitest suite, `npm run build` (`verify:all`) đạt 100%. | `Policy + Arch + Lint + Vitest + Build` | `[x] RED -> GREEN` |
