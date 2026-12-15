# [FE-REQ-240] Bỏ trường D-34 đã gỡ, đổi sang tiến độ theo nhiệm vụ

- **Req ID**: `FE-REQ-240`
- **Status**: `FROZEN` (Bu `DUYỆT FROZEN FE-REQ-240` ngày 2026-12-13; duyệt supersede 10 vị trí fixture/bộ lọc D-34 trong test khóa cũ)
- **Risk Tier**: `Tier 2 (UI/Business)` · **Priority**: `P0`
- **Owner (BA/PO)**: Human Owner (Bu)
- **Named Approver (Judge / Tech-Security)**: Independent Judge + Human Owner
- **Data Classification**: `Internal`
- **Baseline**: FE `48bf8e6` · BE contract `6c19252` (`= 661d265`)

---

## 1. Problem & Goal (What & Why)

`HANDOFF.md:52` (D-34 / BE-REQ-228) đã gỡ bỏ tiến độ từng cột khỏi backend: DTO đợt kiểm tra bỏ `inspectedTowerCount`, `progressPercent`, `totalScopeTowerCount` (đổi tên thành `towerCount`), `towers[].isInspected`, `towers[].lastConfirmedAt`; DTO nhiệm vụ bỏ `routeData`. Hiện tại FE vẫn đọc các trường đã xóa ở `src/app/models/projects.models.ts:31-48`, `src/app/core/services/projects-api.ts:175-196`, `project-list.html:95-102`, `project-detail.{ts,html}`, `region-detail.html:362-369`, `operations-dashboard-metrics.ts:17-18`, `missions.models.ts:286`, `missions-api.ts:197,732`, `mission-detail.html:589`, `mission-inspector.html:172`, làm các ô "Tiến độ", "Tiến độ kiểm tra", "Kết quả", "Xác nhận lúc" và biểu đồ "Tiến độ cột theo đợt đang mở" hiển thị `"—"`.

*Xác minh false-positive*: `src/app/features/ai-analysis/data-access/ai-analysis-session-store.ts:78` và `standalone-upload.ts:67` dùng signal cục bộ `progressPercent` cho tiến trình tải tệp HTTP + polling AI (`0..100%`), không liên quan DTO dự án D-34 nên giữ nguyên.

Mục tiêu là đồng bộ 100% FE theo hợp đồng tiến độ nhiệm vụ của D-34 (`completedMissionCount`, `eligibleMissionCount`, `draftMissionCount`, `cancelledMissionCount`, `missionProgressPercent`, `canComplete`, `requiresScopeReductionReason`, `towerCount`).

---

## 2. Hard Constraints (`HC-xx` — Bất biến, Vi phạm = Fail)

- **HC-01**: Không bịa giá trị mặc định (`0%`, `'Chưa kiểm tra'`, `'Chưa cập nhật'`, `new Date()`) khi BE trả `null` hoặc thiếu trường; giữ `null` và hiển thị `—` (`C-03`, `C-05`).
- **HC-02**: Không nuốt lỗi HTTP `400/401/403/404/409/500`; giữ nguyên xử lý lỗi thật trên `ProjectsApi`, `ProjectList`, `ProjectDetail`, `RegionDetail` và `OperationsDashboard`.
- **HC-03**: Tái sử dụng helper dùng chung trong `src/app/shared/utils/` (`asRecord`, `readOptionalNumber`, `readOptionalBoolean`, `readOptionalString`, `formatVietnamDate`); code tuyến tính tối đa 2 cấp (`C-06`).

---

## 3. Functional Requirements (Cú pháp EARS)

- **FR-001 [Event]**: WHEN `ProjectsApi` (`src/app/core/services/projects-api.ts:155-197`) và `MissionsApi` (`src/app/features/missions/data-access/missions-api.ts:197,732`) chuẩn hóa dữ liệu từ BE, THE parser và domain interfaces (`src/app/models/projects.models.ts`, `src/app/models/missions.models.ts`) SHALL xóa hoàn toàn các trường D-34 đã gỡ (`totalScopeTowerCount`, `inspectedTowerCount`, `progressPercent`, `ProjectTower.isInspected`, `ProjectTower.lastConfirmedAt`, `Mission.routeData`, tham số `update.routeData`) và đọc đúng `towerCount`, `completedMissionCount`, `eligibleMissionCount`, `draftMissionCount`, `cancelledMissionCount`, `missionProgressPercent`, `canComplete`, `requiresScopeReductionReason`.
- **FR-002 [State]**: WHILE hiển thị bảng đợt kiểm tra tại `project-list.html:95-102` và `region-detail.html:362-369`, THE UI SHALL hiển thị cột `Tiến độ` theo `missionProgressPercent% (completedMissionCount/eligibleMissionCount)` khi `missionProgressPercent !== null`, và hiển thị `—` khi `missionProgressPercent === null` (ví dụ khi `eligibleMissionCount === 0`).
- **FR-003 [State]**: WHILE hiển thị trang `/projects/:id` (`project-detail.{ts,html}`) và các màn nhiệm vụ liên quan, THE `ProjectDetail` SHALL:
  1. Hiển thị ô `Tiến độ kiểm tra` theo `missionProgressPercent% (completedMissionCount/eligibleMissionCount nhiệm vụ)` hoặc `—` khi `missionProgressPercent === null`; giữ `closedAt` và `description` hiển thị `—` khi `null`/rỗng.
  2. Gỡ bỏ bộ lọc `#project-tower-status-filter` (`Kết quả`) và gỡ 2 cột `Kết quả`, `Xác nhận lúc` khỏi Tab 1 `Phạm vi cột` (chỉ giữ 4 cột `Đường dây`, `Thứ tự`, `Mã cột`, `Loại cột` khớp `ProjectTowerDto`).
  3. Tính `needsEarlyCloseReason` dựa theo `requiresScopeReductionReason === true || (missionProgressPercent ?? 0) < 100` và cập nhật thông điệp hộp thoại đóng đợt theo tiến độ nhiệm vụ.
  4. Xóa đoạn hiển thị `mission.routeData` còn sót tại `mission-detail.html:589-594` và `mission-inspector.html:170-173`.
- **FR-004 [State]**: WHILE tính toán biểu đồ tiến độ tại `operations-dashboard-metrics.ts:13-29` và `operations-dashboard.ts:175-192`, THE `OperationsDashboard` SHALL tổng hợp `completedMissionCount` / `eligibleMissionCount` trên các đợt `Active` trong phạm vi vùng, đổi tiêu đề biểu đồ thành `Tiến độ nhiệm vụ theo đợt đang mở` (đơn vị `nhiệm vụ`), và hiển thị `—` khi tổng `eligibleMissionCount === 0` hoặc thiếu dữ liệu.

---

## 4. API / RBAC Contract

- **Endpoints (`docs/contracts/api-index.md` & `docs/contracts/openapi.json`)**:
  - `GET /api/v1/projects` (`api-index.md:69`, `openapi.json:2194`) → `operations_InspectionProjectDto` (`openapi.json:19243-19357`): `completedMissionCount` (`:19246`), `eligibleMissionCount` (`:19250`), `cancelledMissionCount` (`:19254`), `draftMissionCount` (`:19258`), `missionProgressPercent` (`:19262-19266`, nullable), `canComplete` (`:19267`), `requiresScopeReductionReason` (`:19270`), `towerCount` (`:19338`), `closedAt` (`:19328`, nullable), `description` (`:19285`, nullable).
  - `GET /api/v1/projects/{id}` (`api-index.md:71`, `openapi.json:2581`) → `operations_InspectionProjectDetailDto` (`openapi.json:19091-19219`) + `operations_ProjectTowerDto` (`openapi.json:19779-19809`: `towerId`, `towerCode`, `transmissionLineId`, `transmissionLineCode`, `sequenceOrder`, `towerType`).
  - `POST /api/v1/projects/{id}/complete` (`api-index.md:75`, `openapi.json:2581+`).
  - `GET /api/v1/missions/{id}` (`api-index.md:88`, `openapi.json:6601`) → `operations_MissionDto` (`openapi.json:19416-19607`, không có `routeData`).
- **RBAC (`docs/contracts/rbac-matrix.md:30, 224-230`)**: `/projects*` chỉ `SystemAdmin` và `Manager` theo vùng gán trực tiếp; 3 role thực thi nhận `403`.

---

## 5. Out of Scope (Cấm AI tự ý thêm)

- Không đụng `ai-analysis-session-store.ts` và `standalone-upload.ts` (`progressPercent` nội bộ phiên tải ảnh/AI).
- Không sửa cơ cấu widget 5 role trên Dashboard ngoài biểu đồ tiến độ đợt (thuộc `FE-REQ-244`).
- Không thay đổi endpoint hoặc schema phía BE.
