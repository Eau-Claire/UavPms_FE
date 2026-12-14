# [FE-REQ-248] Agreed Acceptance Test List (Gate 5 — Locked TDD)

> **Gate 5 Rule**: Danh sách test này PHẢI được chốt trước khi Coding Agent sửa `src/`.

- **Approved By (QA/PO)**: Pending Human Owner (Bu)
- **Approved Date**: Pending

---

## 1. Bảng Ánh xạ `FR-xxx` / `HC-xx` ↔ Test Case (Given-When-Then)

| Mã Spec | Kịch bản Gherkin (Given / When / Then) | Loại Test & File Đích | Trạng thái |
|---|---|---|---|
| `FR-001` | **Given** `BIST_NUMERIC_FIELDS` và form kiểm định UAV trên `DroneDetail` / `DroneManagement` **When** kỹ thuật viên nhập pin `20%` (hoặc số đo bất kỳ) **Then** `BIST_NUMERIC_FIELDS` không chứa `minimum`, form không tự ép `conclusion = 'Failed'`, `<option value="Passed">` không bị disable, `inspectionPayload` gửi `passed: null` cho 4 metric số, và `droneTechnicalState` hiển thị kết luận/hạng mục lỗi từ BE. | `Vitest` (`src/app/features/drones/data-access/no-hardcoded-bist-248.spec.ts`) | `[ ] DRAFT` |
| `FR-002` | **Given** `buildInspectionChecklist` **When** truyền `batteryLevel = 10, gpsSatellites = 2, rfLinkQuality = 10` với `preset = 'healthy'` **Then** `BATTERY_HEALTH`, `GPS_FIX`, `RF_LINK_TELEMETRY` giữ `numericValue` và gửi `passed: undefined` (không tự chấm `false` theo ngưỡng hardcode). | `Vitest` (`src/app/features/drones/data-access/no-hardcoded-bist-248.spec.ts`) | `[ ] DRAFT` |
| `FR-003` | **Given** `TowerAnomaly` chỉ có `confidenceScore` (vd `0.92`, `0.70`, `0.45`) **When** gọi `resolveTowerAnomalySeverity` / `numericSeverityRank` / `isEmergencyItem` **Then** `resolveTowerAnomalySeverity` trả `'Độ tin cậy 92%'` (không tự gán `Khẩn cấp`/`Cao`/`Trung bình`), `numericSeverityRank` trả `0` cho số thập phân `<= 1`, và `isEmergencyItem` chỉ dựa trên `isEmergency`, `severityLevel`, hoặc thang nguyên `>= 4`. | `Vitest` (`src/app/features/towers/data-access/no-hardcoded-thresholds-248.spec.ts`) | `[ ] DRAFT` |
| `FR-004` | **Given** mở màn `MissionCreate` từ hồ sơ `Ready` **When** khởi tạo form **Then** `confirmationDeadline` mặc định là `''`, template hiển thị `"Bỏ trống để dùng hạn mặc định theo cấu hình hệ thống"`, và khi lưu/gửi không gửi `confirmationDeadline` lên BE. | `Vitest` (`src/app/features/towers/data-access/no-hardcoded-thresholds-248.spec.ts`) | `[ ] DRAFT` |
| `FR-005` | **Given** `ProofUpload`, `MaintenanceApi`, `MissionMediaReview`, `StandaloneUpload` **When** chọn ảnh 60MB hợp lệ định dạng, hoặc khi BE trả `413` / `"cannot exceed 25MB"` **Then** FE không chặn cứng 20MB/50MB ở client, không hiện chữ `"50MB"` trong HTML/error message mặc định, và hiển thị lỗi thật từ BE. | `Vitest` (`src/app/features/towers/data-access/no-hardcoded-thresholds-248.spec.ts`) | `[ ] DRAFT` |
| `FR-006` | **Given** `SystemSettingsApi.validateSystemSettingValue` & `CANONICAL_SETTING_META` **When** kiểm tra các khóa BE thật (`Otp:*`, `Auth:*`, `Ai:*`, `Drone:*`, `Assessment:*`, `Schedule:*`, `Media:MaxUploadSizeMb`, `Mission:*`, `Maintenance:*`, `Defect:*`, `Reminder:*`) **Then** khớp đúng khoảng đóng/mở của `SystemSettingRules.cs` và không chứa quy tắc riêng cho khóa không tồn tại ở BE. | `Vitest` (`src/app/features/towers/data-access/no-hardcoded-thresholds-248.spec.ts`) | `[ ] DRAFT` |
| `FR-007` (`B-45`) | **Given** `DroneManagementApi.getTechnicalInspections('uav-1')` **When** gọi API **Then** gửi `GET /api/v1/uavs/uav-1/inspections` (không gọi `/drones/.../technical-inspections`), xử lý được cả DTO đơn lẫn mảng và `404` → `[]` (giữ nguyên `403`/`500`). | `Vitest` (`src/app/features/drones/data-access/no-hardcoded-bist-248.spec.ts`) | `[ ] DRAFT` |
| `FR-008` | **Given** 5 điểm nhỏ `JUDGE FE-REQ-247` **When** kiểm tra compiled styles `MissionDetail`, `AssessmentList`, `audit-presentation.ts`, `_operations.scss` **Then** `.preview-media-visual` dùng `aspect-ratio: 16 / 9`, không còn `.defect-image` hay `hideDashboardAuditTable`, `AssessmentList.skeletonRows.length === 20`. | `Vitest` (`src/app/features/towers/data-access/no-hardcoded-thresholds-248.spec.ts`) | `[ ] DRAFT` |

---

## 2. Danh sách CHÍNH XÁC Test Khóa Cần Supersede theo `C-07` *(Chờ Bu duyệt)*

1. **`src/app/features/maintenance/components/proof-upload/proof-upload.spec.ts`** *(khóa `FE-REQ-204`)*
   - Dòng `5`: `import { MAX_PROOF_BYTES, proofFileProblem, ProofUpload } from './proof-upload';` → `import { proofFileProblem, ProofUpload } from './proof-upload';`
   - Dòng `23-27`: bỏ test `it('rejects files over 50MB', ...)` (do `MAX_PROOF_BYTES = 50MB` bị xóa theo `FR-005` vì `MaintenanceTicketService.UploadProofAsync` đọc `Media:MaxUploadSizeMb`).
2. **`src/app/features/drones/data-access/drone-management-api.spec.ts`** *(khóa `BE-REQ-101`)*
   - Dòng `134`: ``const req = httpMock.expectOne((r) => r.url === `${environment.apiBaseUrl}/drones/drone-syn-1/technical-inspections`);`` → ``const req = httpMock.expectOne((r) => r.url === `${environment.apiBaseUrl}/uavs/drone-syn-1/inspections`);``
   - Dòng `195`: ``const req = httpMock.expectOne((r) => r.url === `${environment.apiBaseUrl}/drones/drone-syn-1/technical-inspections`);`` → ``const req = httpMock.expectOne((r) => r.url === `${environment.apiBaseUrl}/uavs/drone-syn-1/inspections`);``
3. **`src/app/shared/utils/pagination-20-247.spec.ts`** *(khóa `FE-REQ-247`)*
   - Dòng `152`: `const uavInspReq = http.expectOne((r) => r.url.endsWith('/drones/uav-1/technical-inspections'));` → `const uavInspReq = http.expectOne((r) => r.url.endsWith('/uavs/uav-1/inspections'));`
4. **`src/app/features/analyst-review/pages/detection-review/media-card-fixed-frame-247.spec.ts`** *(khóa `FE-REQ-247`)*
   - Dòng `29`: `it('FR-004: clips .preview-media-visual and .defect-image in MissionDetail and anchors child img/video with inset: 0 and object-fit: cover', () => {` → `it('FR-004: clips .preview-media-visual in MissionDetail with 16/9 and anchors child img/video with inset: 0 and object-fit: cover', () => {`
   - Dòng `32`: xóa `expect(styles).toMatch(/\.defect-image[^{]*\{[^}]*overflow:\s*hidden/s);`
   - Dòng `34`: xóa `expect(styles).toMatch(/\.defect-image[^{]*img[^{]*\{[^}]*position:\s*absolute[^}]*inset:\s*0[^}]*width:\s*100%[^}]*height:\s*100%[^}]*object-fit:\s*cover/s);`

*(Ghi chú — các file **CHƯA khóa** cũng sẽ cập nhật đồng bộ ở pha CODE/TEST: `drone-detail.brl.spec.ts`, `inspection-checklist.spec.ts`, `mission-create.spec.ts`, `system-settings.spec.ts`.)*
