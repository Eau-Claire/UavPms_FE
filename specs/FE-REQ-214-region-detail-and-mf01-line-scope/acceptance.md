# [FE-REQ-214-region-detail-and-mf01-line-scope] Acceptance

- **Status**: `FROZEN`
- **Approved By / Date**: Human Owner / 2026-12-09

## 1. Test khóa mới

| Mã | Given / When / Then | Test đích | Trạng thái |
|---|---|---|---|
| FR-001 | Project `Draft`/`Active` → có `Chỉnh sửa` tới `/projects/:id/edit`; không còn khối thêm Đường dây, `Lưu phạm vi`, `LinesApi` hay update scope inline. | `project-detail.spec.ts` | `[ ] RED → LOCK → GREEN` |
| FR-002..FR-006 | Khi tạo, chọn đúng một tuyến, tự chọn nếu chỉ có một, đổi tuyến xóa cột cũ, map và payload chỉ dùng cột tuyến đã chọn. Khi re-evaluate, chỉ gửi lịch/định mức. | `assessment-create.spec.ts`, `assessment-create.acceptance.spec.ts` | `[ ] RED → LOCK → GREEN` |
| FR-005 | Edit có towerIds cùng một tuyến → suy tuyến và giữ thứ tự, không thể chọn tuyến/cột khác qua form hoặc map. towerIds nhiều tuyến/ngoài phạm vi → lỗi cố định, chặn lưu. | `assessment-create.acceptance.spec.ts` | `[ ] RED → LOCK → GREEN` |
| FR-007..FR-009, FR-011 | Region detail tải region và bốn nhóm asset đúng quyền; hiển thị header/info/status/tâm/description; mini-map local; action RBAC; từng HTTP error tách biệt, không nuốt. | `region-detail.acceptance.spec.ts`, API specs liên quan | `[ ] RED → LOCK → GREEN` |
| FR-010 | Bảng Region, GIS panel và entity-link region đi `/admin/regions/:id`; asset links đúng quyền. | `region-management.spec.ts`, `gis-monitoring-210.spec.ts`, `entity-link.spec.ts` | `[ ] RED → LOCK → GREEN` |
| FR-012 | Đợt Active có tuyến đã lưu và cột lẻ → mã/khu vực/ngày bắt đầu bị khóa; tuyến cũ tick sẵn và không bỏ được; tuyến mới có thể tick/bỏ trước khi lưu. Khi lưu tuyến mới, payload giữ đủ cột cũ và gửi các tuyến mới. Không đổi phạm vi → không gọi API cập nhật phạm vi. Draft giữ hành vi cũ. Lỗi 401/403/404/500 dùng luồng phiên hoặc báo lỗi hiện hành. | `project-form.spec.ts` | `[ ] RED → LOCK → GREEN` |
| FR-013 | Đợt Active → min bằng ngày kết thúc đã lưu theo UTC+7. Nhập tay ngày sớm hơn → lỗi tại trường và chặn lưu. Giữ nguyên ngày → gửi timestamp cũ. Chọn ngày muộn hơn → lưu thành công. | `project-form.spec.ts` | `[ ] RED → LOCK → GREEN` |
| FR-014 | Một dòng Cột chờ bay bù có dữ liệu trước đây render “Chờ duyệt” → ô Tình trạng hiển thị “Chưa kiểm tra”. Bảng nhiệm vụ và nhãn trạng thái dùng chung giữ hành vi cũ. | `project-detail.spec.ts` | `[ ] RED → LOCK → GREEN` |
| HC-01..HC-06 | Không URL map ngoài, đúng `.app-btn-primary/.app-btn-secondary`, status text, label/ARIA/focus/keyboard, không `N/A`, policy/arch/lint/build xanh. | static gates + targeted Vitest + manual browser | `[ ]` |

## 2. Assertion cũ cần cập nhật có chủ đích khi duyệt

Các file dưới đây đã/đang nằm trong `.claude/locked-tests.txt`. Việc sửa chỉ được phép sau khi Human Owner duyệt REQ-214, và chỉ thay assertion bị yêu cầu mới supersede; các assertion còn lại phải giữ nguyên:

- `project-detail.spec.ts`: xóa hai case gọi `toggleScopeLine/saveScope`, thay bằng case khẳng định không còn editor inline và link edit đúng trạng thái. File chưa khóa bởi REQ trước nhưng sẽ được khóa cho REQ-214.
- `assessment-create.spec.ts`: FE-REQ-212 từng cho chọn theo nhiều Đường dây trong cùng project; cập nhật fixture/assertion sang bắt buộc đúng một Đường dây, giữ nguyên kiểm project/region/payload/error.
- `assessment-create.acceptance.spec.ts`: assertion cũ cho đổi `regionId` trực tiếp ở re-evaluate xung đột với project scope + suy tuyến; thay bằng project/region chỉ đọc và suy tuyến từ towerIds, giữ nguyên toàn bộ UTC+7/time-window/quota assertions của FE-REQ-213.
- `region-management.spec.ts`: FE-REQ-209 từng mở modal chi tiết; đổi duy nhất hành vi nút `Chi tiết` thành điều hướng route mới, giữ CRUD/status error assertions.
- `entity-link.spec.ts`: đổi target region từ `/towers?regionId=` sang `/admin/regions/:id` theo FR-010.
- `gis-monitoring-207.spec.ts` và `gis-monitoring-210.spec.ts`: đổi duy nhất expectation `Chi tiết khu vực` từ `/towers?regionId=` sang `/admin/regions/:id`; không thay các assertion GIS hierarchy/camera/panel khác.

## 3. Lệnh xác nhận RED/GREEN

```text
npx ng test --watch=false --include=src/app/features/projects/pages/project-detail/project-detail.spec.ts
npx ng test --watch=false --include=src/app/features/projects/pages/project-form/project-form*.spec.ts
npx ng test --watch=false --include=src/app/features/pre-mission/pages/assessment-create/*.spec.ts
npx ng test --watch=false --include=src/app/features/regions/**/*.spec.ts
npx ng test --watch=false --include=src/app/shared/components/entity-link/entity-link.spec.ts
npx ng test --watch=false --include=src/app/features/gis/pages/gis-monitoring/gis-monitoring-207.spec.ts --include=src/app/features/gis/pages/gis-monitoring/gis-monitoring-210.spec.ts
npm run verify:all
```

Manual browser sau GREEN: desktop + màn hẹp; bàn phím/focus; Create và re-evaluate đổi Đường dây; `/admin/regions/:id` với SystemAdmin và một role read-only; Network/Console không lỗi bị nuốt, không tile online.
