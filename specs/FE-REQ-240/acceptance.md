# [FE-REQ-240] Agreed Acceptance Test List (Gate 5 — Locked TDD)

- **Status**: `FROZEN`
- **Approved By (QA/PO)**: Human Owner (Bu) — `DUYỆT FROZEN FE-REQ-240` (kèm supersede 10 vị trí D-34 §2)
- **Approved Date**: `2026-12-13`

---

## 1. Bảng Ánh xạ `FR-xxx` / `HC-xx` ↔ Test Case (Given-When-Then)

| Mã Spec | Kịch bản Gherkin (Given / When / Then) | Loại Test & File Đích | Trạng thái |
|---|---|---|---|
| `FR-001` | **Given** payload `InspectionProjectDto` / `DetailDto` từ BE có `completedMissionCount`, `eligibleMissionCount`, `missionProgressPercent`, `canComplete`, `requiresScopeReductionReason`, `towerCount` và `ProjectTowerDto` 6 trường **When** `normalizeProject` / `normalizeProjectDetail` / `normalizeMission` chạy **Then** parser đọc đúng các trường nhiệm vụ & `towerCount`, không giữ field D-34 cũ | `Vitest` (`src/app/core/services/projects-api.spec.ts`, `projects-api-d40.spec.ts`) | `[ ] RED -> GREEN` |
| `FR-002` | **Given** danh sách đợt có 1 đợt `missionProgressPercent = 66.7` (`2/3`) và 1 đợt `missionProgressPercent = null` (`0/0`) **When** render `ProjectList` và tab Đợt kiểm tra trong `RegionDetail` **Then** ô Tiến độ hiển thị `66.7% (2/3)` cho đợt 1 và `—` cho đợt 2 | `Vitest` (`src/app/features/projects/pages/project-list/project-list.spec.ts`, `src/app/features/admin/pages/region-detail/region-detail-tabs.spec.ts`) | `[ ] RED -> GREEN` |
| `FR-003` | **Given** chi tiết đợt `Active` có `completedMissionCount = 1`, `eligibleMissionCount = 2`, `missionProgressPercent = 50`, `closedAt = null`, `description = null` **When** render `ProjectDetail` **Then** Metadata hiện `50% (1/2 nhiệm vụ)`, `closedAt` và `description` hiện `—`, Tab 1 `Phạm vi cột` chỉ có 4 cột (bỏ `Kết quả` và `Xác nhận lúc`, bỏ `#project-tower-status-filter`), hộp thoại đóng đợt yêu cầu lý do khi `< 100%` hoặc `requiresScopeReductionReason = true`, và `MissionDetail`/`MissionInspector` không đọc `routeData` | `Vitest` (`src/app/features/projects/pages/project-detail/project-detail.spec.ts`, `project-detail-ux.spec.ts`, `src/app/features/missions/pages/mission-detail/mission-detail.spec.ts`) | `[ ] RED -> GREEN` |
| `FR-004` | **Given** Dashboard nhận 2 đợt `Active` có `(completedMissionCount, eligibleMissionCount)` lần lượt `(1, 4)` và `(9, 10)` và 1 đợt `Draft` **When** `OperationsDashboard` tính biểu đồ tiến độ **Then** tiêu đề là `Tiến độ nhiệm vụ theo đợt đang mở`, hiển thị `71,4% (10/14 nhiệm vụ)` (loại trừ `Draft`), và hiện `—` khi `eligibleMissionCount = 0` | `Vitest` (`src/app/features/monitor/data-access/operations-dashboard-metrics.spec.ts`, `src/app/features/monitor/pages/dashboard/operations-dashboard-218.spec.ts`) | `[ ] RED -> GREEN` |
| `HC-01..03` | **Given** BE trả `missionProgressPercent: null`, `closedAt: null` hoặc HTTP `403/500` **When** UI tải dữ liệu **Then** không hiển thị `"N/A"` hay số giả `0%`, hiển thị đúng `—` hoặc thông báo lỗi thật | `Vitest` (`projects-api.spec.ts`, `project-detail.spec.ts`, `operations-dashboard-218.spec.ts`) | `[ ] RED -> GREEN` |

---

## 2. Danh sách Test Khóa Cũ Cần Bu Duyệt Supersede (do xóa field D-34 khỏi interface & UI)

1. `src/app/core/services/projects-api-d40.spec.ts:131,141` (`totalScopeTowerCount` → `towerCount`).
2. `src/app/features/projects/pages/project-list/project-list.spec.ts:15` (cập nhật fixture `InspectionProjectSummary`, giữ nguyên assertions).
3. `src/app/features/projects/pages/project-detail/project-detail.spec.ts:13-23` (cập nhật fixture `detail()` và `ProjectTower` 6 trường, giữ nguyên assertions).
4. `src/app/features/projects/pages/project-detail/project-detail-ux.spec.ts:21-22,60-62,204-211` (cập nhật fixture và bỏ kiểm `#project-tower-status-filter` vì cột/bộ lọc `Kết quả` đã bị gỡ theo D-34).
5. `src/app/features/projects/pages/project-detail/project-detail-d40.spec.ts:34-36,51-52` (cập nhật fixture, giữ nguyên assertions).
6. `src/app/features/projects/pages/project-form/project-form.spec.ts:132-134,146-147`, `project-form-ux.spec.ts:93-95,108-109`, `project-form-d40.spec.ts:109-111,127-128` (cập nhật fixture, giữ nguyên assertions).
7. `src/app/features/admin/pages/region-detail/region-detail-tabs.spec.ts:97-99` (cập nhật mock `/projects`, giữ nguyên assertions).
8. `src/app/features/pre-mission/pages/assessment-create/assessment-create-d40.spec.ts:48-50,70-72,89-90,99-100,110-111,120-121,130-131` (cập nhật fixture, giữ nguyên assertions).
9. `src/app/features/monitor/pages/dashboard/operations-dashboard-218.spec.ts:64-89` (cập nhật mock `/projects` sang `completedMissionCount`/`eligibleMissionCount`, giữ nguyên kiểm vọng `91%`).
10. 5 fixture `Mission` bỏ `routeData: ''`: `mission-draft-towers-d40.spec.ts:138`, `mission-draft-towers-fix-d40.spec.ts:128`, `mission-detail-218.spec.ts:44`, `mission-detail-219.spec.ts:53`, `mission-inspector-219.spec.ts:46`.

---

## 3. Static Gates

- `npm run check:policy`, `npm run check:arch`, `npm run lint:changed`, targeted Vitest và `npm run verify:all` pass 100%.
