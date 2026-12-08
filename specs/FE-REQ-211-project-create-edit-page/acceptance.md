# [FE-REQ-211-project-create-edit-page] Agreed Acceptance Test List (Gate 5 — Locked TDD)

> **Gate 5 Rule**: Danh sách test được khóa trước khi Coding Agent implement `src/` (`RED → LOCK → GREEN`).

- **Approved By (QA/PO)**: `Human Owner`
- **Approved Date**: `2026-12-08`

---

## 1. Bảng Ánh xạ `FR-xxx` / `HC-xx` ↔ Test Case (Given-When-Then)

| Mã Spec | Kịch bản Gherkin (Given / When / Then) | Loại Test & File Đích | Trạng thái |
|---|---|---|---|
| `FR-001` | **Given** `/projects` và `/projects/:id` **When** bấm `Tạo đợt kiểm tra` hoặc `Chỉnh sửa` **Then** điều hướng lần lượt sang `/projects/new` và `/projects/:id/edit` (không mở modal `ProjectFormDialog`). | `Vitest` (`project-list.spec.ts`, `project-detail.spec.ts`) | `[ ] RED -> GREEN` |
| `FR-002` | **Given** đang ở `/projects/new` **When** chọn Khu vực **Then** tải tuyến + cột của khu vực từ `ProjectScopeApi`, vẽ bản đồ phạm vi local; tick đường dây sẽ chọn toàn bộ cột thuộc tuyến đó; bấm toggle cột / tìm nhanh / `Chọn tất cả` / `Bỏ chọn` cập nhật đúng số lượng và submit gọi `ProjectsApi.create` kèm `towerIds` rồi chuyển `/projects/:id`. | `Vitest` (`project-form.spec.ts`) | `[ ] RED -> GREEN` |
| `FR-003` | **Given** đang ở `/projects/:id/edit` **When** dự án `Active` hoặc có cột/nhiệm vụ **Then** ô `Khu vực` bị disabled; **When** dự án `Completed` **Then** hiển thị thông báo không thể chỉnh sửa và ẩn nút lưu. | `Vitest` (`project-form.spec.ts`) | `[ ] RED -> GREEN` |
| `FR-004` | **Given** đang sửa dự án ở `/projects/:id/edit` **When** không đổi tập cột **Then** chỉ gọi `ProjectsApi.update`, KHÔNG gọi `ProjectsApi.updateTowers`; **When** đổi tập cột **Then** gọi cả `update` và `updateTowers`; **When** `create`/`update`/`updateTowers` trả `409` (`PROJECT_DATE_RANGE_CONFLICT`, `TOWER_LOCKED_IN_PROJECT`) **Then** hiển thị thông báo lỗi rõ ràng, không nuốt lỗi. | `Vitest` (`project-form.spec.ts`) | `[ ] RED -> GREEN` |
| `HC-01..HC-04` | Dùng đúng `.app-btn-primary` / `.app-btn-secondary`, thuật ngữ EVN, Local-only GIS (`C-01`), RBAC (`ROUTE_ROLES.projects`), `verify:all` đạt 100%. | `Vitest + Policy + Arch + Lint + Build` | `[ ] RED -> GREEN` |
