# [FE-REQ-211-project-create-edit-page] Agreed Acceptance Test List (Gate 5 — Locked TDD)

> **Gate 5 Rule**: Danh sách test được khóa trước khi Coding Agent implement `src/` (`RED → LOCK → GREEN`).

- **Approved By (QA/PO)**: `Human Owner (revision)`
- **Approved Date**: `2026-12-08`

---

## 1. Bảng Ánh xạ `FR-xxx` / `HC-xx` ↔ Test Case (Given-When-Then)

| Mã Spec | Kịch bản Gherkin (Given / When / Then) | Loại Test & File Đích | Trạng thái |
|---|---|---|---|
| `FR-001` | **Given** `/projects` và `/projects/:id` **When** bấm `Tạo đợt kiểm tra` hoặc `Chỉnh sửa` **Then** điều hướng lần lượt sang `/projects/new` và `/projects/:id/edit` (không mở modal `ProjectFormDialog`). | `Vitest` (`project-list.spec.ts`, `project-detail.spec.ts`) | `[x] RED -> GREEN` |
| `FR-002` | **Given** đang ở trang tạo/sửa và đã chọn Khu vực **When** phạm vi tải xong **Then** Mục 2 chỉ có danh sách Đường dây của Khu vực, mỗi dòng hiện tổng số cột (ví dụ `2 cột`) và có `Chọn tất cả` / `Bỏ chọn`; không có checkbox/danh sách/tìm kiếm cột lẻ; bản đồ vẫn vẽ đường dây + cột, tô nổi đường dây đã chọn và marker cột không tương tác. | `Vitest` (`project-form.spec.ts`) | `[ ] RED -> GREEN` |
| `FR-003` | **Given** mở `/projects/:id/edit` và detail có nhiều cột cùng/khác đường dây **When** tải xong **Then** tick sẵn tập `transmissionLineId` duy nhất, bỏ qua `null`; đồng thời khóa Khu vực khi `Active`/đã có cột/nhiệm vụ và ẩn nút lưu khi `Completed`. | `Vitest` (`project-form.spec.ts`) | `[ ] RED -> GREEN` |
| `FR-004` | **Given** chọn các Đường dây ở trang tạo **When** lưu **Then** gọi `ProjectsApi.create` với `transmissionLineIds` và không có `towerIds`; **Given** trang sửa **When** tập đường dây không đổi/đã đổi **Then** lần lượt bỏ qua/gọi `ProjectsApi.updateTowers` với chỉ `transmissionLineIds`; lỗi `409` (`PROJECT_DATE_RANGE_CONFLICT`, `TOWER_LOCKED_IN_PROJECT`) vẫn hiện rõ. | `Vitest` (`project-form.spec.ts`) | `[ ] RED -> GREEN` |
| `FR-005` | **Given** mở `/projects/new` **When** form khởi tạo **Then** `projectCode` khớp `^DKT-\\d{8}-[A-Z0-9]{4}$` và vẫn sửa tay được; **Given** mở trang edit **Then** dùng nguyên mã từ BE, không sinh mã mới. | `Vitest` (`project-form.spec.ts`) | `[ ] RED -> GREEN` |
| `HC-01..HC-04` | Dùng đúng `.app-btn-primary` / `.app-btn-secondary`, thuật ngữ EVN, Local-only GIS (`C-01`), RBAC (`ROUTE_ROLES.projects`), `verify:all` đạt 100%. | `Vitest + Policy + Arch + Lint + Build` | `[ ] RED -> GREEN` |
