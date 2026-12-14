# [FE-REQ-244] Agreed Acceptance Test List (Gate 5 — Locked TDD)

- **Status**: `FROZEN`
- **Approved By (QA/PO)**: Human Owner (Bu) — `DUYỆT FROZEN FE-REQ-244` (Q-244 Phương án A)
- **Approved Date**: `2026-12-13`

---

## 1. Bảng Ánh xạ `FR-xxx` / `HC-xx` ↔ Test Case (Given-When-Then)

| Mã Spec | Kịch bản Gherkin (Given / When / Then) | Loại Test & File Đích | Trạng thái |
|---|---|---|---|
| `FR-001` | **Given** `InspectorHome` có 1 nhiệm vụ gán UAV `technicalHealth: 'Unknown'` và 1 nhiệm vụ chưa gán `droneId` **When** tải dữ liệu dashboard **Then** KPI `uav-ready` hiển thị `0` (`Trong 1 UAV chính được giao`, không hiện `—`) và biểu đồ `uav-readiness` hiển thị nhãn `Chưa kiểm định`; khi cả ca không có nhiệm vụ nào có `droneId` thì KPI hiện `0` (`Trong 0 UAV chính được giao`) | `Vitest` (`src/app/features/monitor/pages/dashboard/dashboard-5roles-244.spec.ts`) | `[ ] RED -> GREEN` |
| `FR-002` | **Given** `AnalystHome` có 1 nhiệm vụ `Completed` còn tư liệu `reviewStatus: 'pending'` và toàn bộ khiếm khuyết đều xác định `isEmergency` **When** tải dashboard **Then** Tab `Tư liệu và báo lỗi hiện trường` + KPI `pending-materials` đếm cả tư liệu của nhiệm vụ `Completed` và biểu đồ `pending-severity` không hiện dòng `Không xác định` khi count = `0` | `Vitest` (`dashboard-5roles-244.spec.ts`) | `[ ] RED -> GREEN` |
| `FR-003` | **Given** `TechnicianHome` nhận phiếu bảo trì gắn với `span: { spanCode: 'LN-171:T01-T02' }` và `tower: null` **When** render tab phiếu **Then** dòng phiếu hiển thị mã khoảng cột `LN-171:T01-T02` thay vì `—` | `Vitest` (`dashboard-5roles-244.spec.ts`) | `[ ] RED -> GREEN` |
| `FR-004` + `HC-01..02` | **Given** endpoint nguồn (ví dụ `GET /drones/{id}` hoặc `GET /maintenance/tickets/my`) trả HTTP `403`/`500` **When** dashboard render **Then** widget phụ thuộc hiển thị `—` + `Thử lại`, các widget độc lập khác vẫn giữ dữ liệu thật, và không gọi endpoint ngoài quyền role | `Vitest` (`dashboard-5roles-244.spec.ts`, `unified-dashboard-219.spec.ts`) | `[ ] RED -> GREEN` |

---

## 2. Test Khóa Cũ Cần Supersede

- Không (`unified-dashboard-219.spec.ts`, `dashboard-tabs-208.spec.ts`, `inspector-home-218.spec.ts`, `analyst-home-218.spec.ts`, `technician-home-218.spec.ts` giữ nguyên 100%).

---

## 3. Static Gates

- `npm run check:policy`, `npm run check:arch`, `npm run lint:changed`, targeted Vitest và `npm run verify:all` pass 100%.
