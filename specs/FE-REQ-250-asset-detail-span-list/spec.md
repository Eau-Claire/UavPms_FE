# FE-REQ-250 — Đồng bộ giao diện Cột / Khoảng cột & Trang danh sách Khoảng cột

- **Status**: `FROZEN` (GOAL tự chạy — chỉ thị Human Owner Bu 2026-12-19, toàn quyền quyết định UI)
- **Tier**: `Tier 3` (UI hotfix + 1 trang danh sách mới, chỉ FE, không đổi BE/nghiệp vụ)
- **Nguồn**: Chỉ thị Bu 2026-12-19 (ảnh chụp UAT `FE-REQ-250-goal.md`)
- **Contract tham chiếu**: `GET /spans` (`docs/contracts/api-index.md:169`, `SpanController.cs:26-40`, `AllAuthenticatedRoles`), `SpanDto` (`transmissionLineCode`, `fromTowerCode`, `toTowerCode`, `spanCode`, `lengthMeters`, `isActive`, `regionId`, `transmissionLineId`).

## 1. Yêu cầu chức năng (FR)

- **FR-001 (Sửa vỡ UI Chi tiết cột `/towers/:id`)**: Thay khối tab/bộ lọc/bảng tự viết trong `tower-detail` bằng component dùng chung `<app-asset-history-tabs>` và `@use '../../../../../styles/detail-page'`; giữ đầy đủ hành vi lọc trạng thái, khoảng ngày, nút thẩm định theo quyền, phân trang 20.
- **FR-002 (Đồng bộ khuôn Chi tiết cột & Chi tiết khoảng cột)**:
  - Hai màn `/towers/:id` và `/spans/:id` dùng chung cấu trúc: `page-header` (tiêu đề + trạng thái dạng chữ màu cùng hàng `.page-title-row`, nút hành động thống nhất) → `.line-overview-card` (lưới 2×4 cân đối 8 ô) → `<app-asset-history-tabs>` (2 tab `"Khiếm khuyết"` và `"Lịch sử bảo trì"`).
  - Bỏ hoàn toàn dải thống kê (`.span-stats-strip`) trong `span-detail` và không thêm dải thống kê ở `tower-detail`.
  - Khối thông tin `span-detail`: tách `"Cột đầu / cột cuối"` thành 2 ô riêng `"Cột đầu"` và `"Cột cuối"`; bỏ `"Thứ tự trên tuyến"` (thay bằng ô `"Cột cuối"`); mã khoảng cột dài xuống dòng gọn (`overflow-wrap: anywhere`), không tràn.
  - Khối thông tin `tower-detail`: bỏ `"Thứ tự trên tuyến"` để đồng bộ lưới 8 ô (Mã cột, Khu vực, Đường dây, Loại cột, Tọa độ, Địa chỉ, Lần kiểm tra gần nhất, Trạng thái).
- **FR-003 (Trang Danh sách khoảng cột `/spans`)**:
  - Thêm route `/spans` (`SpanList`, title `"Quản lý khoảng cột | UAV-PMS"`, mở cho cả 5 role như `/towers`).
  - Thêm mục `"Khoảng cột"` (`/spans`) vào menu `Tài sản` cạnh `"Vị trí cột"` trong `Sidebar`.
  - Cập nhật breadcrumb `span-detail` trỏ về `"Khoảng cột"` (`/spans`) và nút header `"Danh sách khoảng cột"` (`/spans`).
  - Dùng lại `LinesApi.listSpans` (bổ sung tham số `search` theo BE `SpanController.cs`), lọc Khu vực, Đường dây, checkbox `"Hiện đã ngừng hoạt động"`, tìm kiếm debounce, phân trang `pageSize = 20`, trạng thái loading/empty/error + nút `"Thử lại"` (C-03).
  - Cột bảng: `Đường dây` · `Mã khoảng cột` · `Cột đầu` · `Cột cuối` · `Chiều dài (m)` · `Trạng thái` · `Thao tác`.
- **FR-004 (Chuẩn danh sách chữ thường + cột thao tác `Chi tiết`)**:
  - Mã thực thể trong bảng danh sách hiển thị dạng chữ thường (không link xanh dài), điều hướng bằng `.app-btn-action` `"Chi tiết"` ở cột Thao tác kèm `aria-label` rõ đối tượng. Áp dụng cho: `TowerList`, `SpanList`, `LineList`, và 2 bảng trong `LineDetail` (`Vị trí cột`, `Khoảng cột`).
  - Bảng `"Khoảng cột (N)"` ở cột phải Tổng quan nhiệm vụ (`MissionDetail`): mỗi dòng trình bày kiểu `.waypoint` (thứ tự + `cột đầu → cột cuối` dạng chữ, fallback `spanCode` hoặc `—` nếu thiếu) bấm chọn khoảng cột trên bản đồ, kèm link nhỏ `"Chi tiết"` tới `/spans/:id` (giữ hành vi FE-REQ-249 FR-007).
  - Các ô thông tin trong trang chi tiết (Đường dây, Khu vực, Cột đầu, Cột cuối) giữ dạng link tách từng giá trị riêng.

## 2. Quyết định UI đã chọn

1. `tower-detail` bỏ `"Thứ tự trên tuyến"` để đạt đúng 8 ô (2×4) trên Desktop, khớp 100% với `span-detail`; trạng thái hiển thị đồng bộ ngay cạnh `<h1>` trong `.page-title-row` và trong ô thông tin.
2. Thứ tự nút header `tower-detail` theo chuẩn EVN §5: `Bản đồ GIS` → `Danh sách vị trí cột` → `Ngừng hoạt động` (Danger Outline) / `Kích hoạt lại` (Secondary) → `Chỉnh sửa` (Primary ngoài cùng bên phải).
3. Mã khoảng cột dài trong `.line-meta-grid` dùng `overflow-wrap: anywhere` để xuống dòng gọn trên cả 1280px và 400px mà không vỡ lưới.
4. `SpanList` tái sử dụng layout/style chuẩn `tower-list` (`.app-filter-bar`, `.app-table-card`, `.app-table-stage`, `.app-pagination-footer`), `pageSize = 20`, cột số căn giữa `.col-num`, trạng thái `.col-status`, thao tác `.col-action.col-sticky-right`.
5. `MissionDetail` `"Khoảng cột (N)"` hiển thị dạng hàng `.waypoint` (chấm thứ tự + `fromTowerCode → toTowerCode`, fallback `spanCode || '—'`) và link `.app-btn-action` `"Chi tiết"` bên phải hàng khi có `spanId`.

## 3. Ngoài phạm vi

- Sửa BE, đổi luật nghiệp vụ, thêm dải thống kê, thay đổi bản đồ GIS (ngoài danh sách khoảng cột ở Tổng quan nhiệm vụ).
