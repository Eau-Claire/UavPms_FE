# [FE-REQ-209-ward-only-regions] Agreed Acceptance Test List (Gate 5 — Locked TDD)

> **Gate 5 Rule**: Danh sách test này PHẢI được chốt trước khi Coding Agent sửa `src/`. Mọi test phải chứng minh hành vi từ `spec.md`, không bao giờ sửa assertion theo bug của code.

- **Approved By (QA/PO)**: `Control Tower`
- **Approved Date**: `2026-12-08`

---

## 0. Quy trình Khóa Test Chống Gian Lận (`RED → LOCK → GREEN`)

1. **Bước `TEST` (sau khi được `DUYỆT FE-REQ-209-ward-only-regions`)**: Đổi `Status` sang `FROZEN`, viết test RED cho từng `FR-xxx` / `HC-xx` ở bảng dưới, chạy xác nhận fail đúng lý do (không phải lỗi compile).
2. **Khóa File Test**: Ghi đường dẫn tương đối các file test vào `.claude/locked-tests.txt`.
3. **Bước `CODE` → `VERIFY`**: Code trong `src/**` cho đến khi toàn bộ test xanh; tuyệt đối không sửa assertion của test đã khóa hay sửa `specs/`.

---

## 1. Bảng Ánh xạ `FR-xxx` / `HC-xx` ↔ Test Case (Given-When-Then)

| Mã Spec | Kịch bản Gherkin (Given / When / Then) | Loại Test & File Đích | Trạng thái |
|---|---|---|---|
| `FR-001` | **Given** BE trả về cả vùng `City` (TP.HCM) và các `Ward` (Hoạt động + Ngừng hoạt động) **When** mở `RegionManagement` hoặc bấm Làm mới **Then** `RegionsApi.listAll` gửi `includeInactive=true&type=Ward` và bảng chỉ hiển thị các dòng `Ward`, ẩn hoàn toàn dòng `City`/`Province`. | `Vitest` (`src/app/features/regions/pages/region-management/region-management.spec.ts`) | `[ ] RED -> GREEN` |
| `FR-002` | **Given** form tạo/sửa khu vực chỉ có 3 ô (`code`, `name`, `description`) và `GET /regions?type=City` trả về 1 vùng `City` **When** tạo mới hoặc sửa một Phường với `description` rỗng hoặc hợp lệ **Then** gửi `type: 'Ward'`, `parentId` lấy từ vùng `City` hoạt động (không hardcode), `description: null` khi rỗng, không gửi `regionCode`; **And** nếu `GET /regions?type=City` lỗi HTTP hoặc trả `0` / `> 1` vùng `City` thì chặn gửi form và hiện thông báo tiếng Việt rõ; xử lý `400/401/403/500`. | `Vitest` (`src/app/core/services/regions-api.spec.ts`, `src/app/features/regions/pages/region-management/region-management.spec.ts`) | `[ ] RED -> GREEN` |
| `FR-003` | **Given** đang mở modal chi tiết 1 Phường **When** bấm `Ngừng hoạt động` / `Kích hoạt lại` **Then** gọi `PATCH /api/v1/regions/{id}/status`, cập nhật UI và toast thành công; **And** nếu BE trả `409 REGION_HAS_ACTIVE_ASSETS` hoặc `403`/`500` thì hiện toast tiếng Việt rõ và giữ nguyên trạng thái cũ. | `Vitest` (`src/app/features/regions/pages/region-management/region-management.spec.ts`) | `[ ] RED -> GREEN` |
| `FR-004` | **Given** bất kỳ màn hình nào gọi `RegionsApi.getAll()` **When** tải danh mục vùng **Then** gửi `GET /api/v1/regions?page=...&pageSize=100&type=Ward` (không `includeInactive`), lọc bỏ phòng vệ mọi mục `City`/`Province`, và không nuốt lỗi `401/403/500`. | `Vitest` (`src/app/core/services/regions-api.spec.ts`) | `[ ] RED -> GREEN` |
| `FR-005` | **Given** `DroneManagementApi`, `PreMissionApi`, `ReportsApi` gọi `getRegions()` và `FacilityStore` tải phạm vi user **When** có dữ liệu `City`/`Province` cũ hoặc payload trả về **Then** các API đều gửi `type=Ward` (chỉ trả `Ward` hoạt động), và `FacilityStore` không đưa mục `City`/`Province` lên dropdown header. | `Vitest` (`src/app/features/drones/data-access/drone-management-api.spec.ts`, `src/app/features/pre-mission/data-access/pre-mission-api.spec.ts`, `src/app/features/reports/data-access/reports-api.spec.ts`, `src/app/core/facility/facility-store.spec.ts`) | `[ ] RED -> GREEN` |
| `FR-006` | **Given** mở `UserScopeDialog` với user từng được gán scope Cấp 1 cũ (`City`/`Province`) **When** tải danh sách và bấm `Lưu phạm vi` **Then** UI chỉ hiện danh sách `Ward` đang hoạt động (không hiện TP.HCM/Tỉnh, không có nút `"Chọn cả tỉnh/TP"`), chỉ gửi `regionId` của các `Ward` hợp lệ lên `PUT /users/{id}/geographic-scopes`, và hiển thị lỗi tiếng Việt rõ khi BE trả `400 REGION_LEVEL_NOT_OPERATIONAL` / `REGION_INACTIVE` / `403` / `500`. | `Vitest` (`src/app/features/users/components/user-scope-dialog/user-scope-dialog.spec.ts`) | `[ ] RED -> GREEN` |
| `FR-007` | **Given** `HttpErrorResponse` mang `errorCode` `REGION_LEVEL_NOT_OPERATIONAL`, `REGION_INACTIVE`, `REGION_HAS_ACTIVE_ASSETS`, `REGION_TYPE_INVALID`, `REGION_PARENT_REQUIRED`, `REGION_PARENT_INVALID` **When** gọi `describeHttpError` / `businessErrorMessage` **Then** trả thông báo tiếng Việt rõ tương ứng, không lộ chuỗi tiếng Anh thô. | `Vitest` (`src/app/shared/errors/business-error-messages.v3.spec.ts`) | `[ ] RED -> GREEN` |
| `HC-01..HC-05` | Không có URL map/CDN ngoài, không vi phạm boundary import, không lỗi lint, toàn bộ unit test và build production đạt. | `Policy + Arch + Lint + Build` | `[ ] RED -> GREEN` |

```gherkin
Feature: Quản lý và chọn khu vực chỉ cấp Phường (Ward)

  Scenario: Tạo Phường mới tự động gắn vùng cấp Thành phố đang hoạt động
    Given SystemAdmin đăng nhập hợp lệ và BE có đúng 1 vùng City đang hoạt động
    When mở modal "Thêm khu vực mới" và nhập Mã, Tên, Mô tả rồi bấm "Tạo khu vực"
    Then form chỉ có 3 ô Mã, Tên, Mô tả (ẩn type và parentId)
    And POST /api/v1/regions gửi type="Ward" và parentId bằng ID vùng City duy nhất đó

  Scenario: Gán phạm vi người dùng bỏ qua vùng cấp 1 cũ và không có nút chọn cả tỉnh
    Given User từng có scope cũ trỏ vào vùng City
    When Quản lý mở UserScopeDialog
    Then danh sách chỉ hiển thị các Phường đang hoạt động, không hiện TP.HCM hay Tỉnh
    And PUT /api/v1/users/{userId}/geographic-scopes chỉ gửi các ID Phường đã chọn
```

---

## 2. Auth, RBAC & Session Edge Cases

- [ ] Người dùng chưa đăng nhập bị chuyển về `/login`, không gọi `RegionsApi` khi chưa xác thực.
- [ ] `/admin/regions` chỉ cho `SystemAdmin`; `UserScopeDialog` chỉ cho `SystemAdmin`/`Manager` lưu (`403` hiển thị thông báo tiếng Việt rõ).
- [ ] Lỗi `401`/`403`/`404`/`409`/`5xx` không bị nuốt thành mảng rỗng hay thành công giả.

---

## 3. Data Integrity, Ordering & UI Consistency

- [ ] Payload null/thiếu trường (`description`, `code`, `type`, `parentId`) không làm crash UI và không hiển thị `"N/A"`.
- [ ] Không hardcode mã/tên/ID TP.HCM ở bất kỳ file nào trong `src/`.
- [ ] Mọi bộ chọn vùng toàn app chỉ hiển thị `Ward` đang hoạt động; không hiển thị TP.HCM/Tỉnh và không có nút `"Chọn cả tỉnh/TP"`.

---

## 4. Accessibility (WCAG 2.2 AA) & Static Gates

- [ ] Modal và form điều khiển được bằng bàn phím (`Tab`, `Enter`, `Escape`); lỗi form và toast dùng đúng ARIA role.
- [ ] `npm run check:policy`, `npm run check:arch`, `npm run lint:changed`, targeted Vitest, `npx ng test --watch=false`, và `npm run build` (hoặc `npm run verify:all`) pass 100%.
