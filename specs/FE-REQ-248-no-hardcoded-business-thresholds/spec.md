# [FE-REQ-248] Bỏ thông số nghiệp vụ hardcode ở FE — BE là nguồn quyết định (+ B-45 W-01 & 5 điểm nhỏ JUDGE 247)

- **Req ID**: `FE-REQ-248` *(bất biến, không tái sử dụng)*
- **Status**: `FROZEN`
- **Risk Tier**: `Tier 2 (UI/Business — Bu duyệt supersede C-07 chỉ 2 file test khóa: proof-upload.spec.ts và media-card-fixed-frame-247.spec.ts)` · **Priority**: `P1`
- **Owner (BA/PO)**: Human Owner (Bu)
- **Named Approver**: Human Owner (Bu) + Independent Judge
- **Data Classification**: `Internal` *(Kiểm định UAV, ngưỡng cấu hình hệ thống, độ tin cậy AI, hạn xác nhận nhiệm vụ, giới hạn tải tệp — giữ nguyên RBAC & Auth)*
- **Baseline**: `FE main @ 4d3b3c9` *(sau FE-REQ-247 + BACKLOG B-38, B-40..B-45)* · **BE tham chiếu**: `D:\UavPms_BEE origin/main @ 1176908`

---

## 1. Problem & Goal (What & Why)

FE đang hardcode nhiều ngưỡng và quy tắc nghiệp vụ (ngưỡng BIST UAV 50/21/10/70 và 30/50/6, điểm độ tin cậy `0.85`/`0.65`/`0.4`/`0.35` tự suy ra `Khẩn cấp`/`Cao`/`Trung bình`, `DEFAULT_DEADLINE_HOURS = 24`, giới hạn `20MB`/`50MB`, validator `SystemSettingsApi` theo tên khóa cũ không tồn tại ở BE, và route cũ `W-01` `GET /drones/{id}/technical-inspections`), khiến FE lệch với `SystemSettings` thực tế của BE (`GET /system-settings` chỉ dành cho `SystemAdmin`).

Mục tiêu của `FE-REQ-248`:
- **Chỉ sửa FE**: gỡ toàn bộ ngưỡng nghiệp vụ hardcode ở các mục 1–6b, để BE (chấm theo `SystemSettings`) là nguồn quyết định; FE gửi dữ liệu thô, hiển thị kết quả/lỗi BE trả về.
- Bổ sung dọn 5 điểm nhỏ từ `JUDGE FE-REQ-247`.

---

## 2. Hard Constraints (`HC-xx` — Bất biến, Vi phạm = Fail)

- **HC-01 (`C-01` Local-Only GIS)**: Không thêm bản đồ/tile/CDN ngoài.
- **HC-02 (`C-02` RBAC 5 vai trò)**: Không gọi `GET /system-settings` cho role khác `SystemAdmin` (chỉ `SystemAdmin` có quyền theo `rbac-matrix.md`); không đụng `src/app/core/auth/**`.
- **HC-03 (`C-03` / `C-05` Zero Fake & Zero Error Swallowing)**: Không bịa kết quả/mức độ/giới hạn MB khi BE chưa trả; lỗi `400`/`403`/`413`/`5xx` hiện thông báo rõ từ BE (trừ `404` chưa có biên bản kiểm định trên `GET /uavs/{droneId}/inspections` coi là chưa có lịch sử `[]`).
- **HC-04 (`C-06` Shared Helpers)**: Dùng `DEFAULT_PAGE_SIZE`, `describeHttpError`/`readBackendError`, code tuyến tính `if/return`.
- **HC-05 (`C-07` Locked TDD)**: Chỉ sửa test khóa trong `.claude/locked-tests.txt` sau khi được Human Owner Bu duyệt supersede.

---

## 3. Functional Requirements (Cú pháp EARS)

### FR-001 — Bỏ ngưỡng BIST hardcode ở `drone-technical-check.ts` và UI kiểm định UAV

- **Nguồn FE**: `src/app/features/drones/data-access/drone-technical-check.ts:6-171`, `src/app/features/drones/pages/drone-detail/drone-detail.html:260-271`, `src/app/features/drones/pages/drone-management/drone-management.html:323-331`
- **Nguồn BE**: `DroneTechnicalHealthEvaluationPolicy.cs:115-169` (chấm `BATTERY_*` theo `Drone:CriticalBatteryThreshold`/`Drone:WarningBatteryThreshold` và `RF_LINK_*` theo `Drone:MinRfLinkThreshold`; `NUMERIC >= 0` chấp nhận `passed: null`), `DroneTechnicalInspectionService.cs` (luôn trả `status`, `health`, `conclusion`, `metrics[]`).
- **Phát biểu EARS**:
  - **THE** `BIST_NUMERIC_FIELDS` SHALL bỏ thuộc tính `minimum` hardcode (`50/21/10/70`), và **THE** hệ thống SHALL bỏ `failedBistMetrics` / `watchBistFailures` ép kết luận `Failed` hoặc khóa `<option value="Passed">` trên UI.
  - **WHEN** kỹ thuật viên nhập số đo và chọn kết luận cho các hạng mục kiểm tra tay + kết luận chung, **THE** `inspectionPayload()` SHALL gửi `passed: null` cho 4 thông số đo số (chỉ gửi `boolValue`/`passed` do người dùng chọn cho 4 hạng mục kiểm tra tay) để BE chấm.
  - **WHEN** hiển thị trạng thái UAV từ kết quả BE (`droneTechnicalState`), **THE** FE SHALL đọc `status`, `conclusion` và `metrics[].passed === false` / `boolValue === false` do BE trả về, **không** tự đối chiếu lại số đo với ngưỡng cứng.

### FR-002 — Bỏ ngưỡng hardcode ở `inspection-checklist.ts`

- **Nguồn FE**: `src/app/features/pre-mission/data-access/inspection-checklist.ts:15-89`
- **Nguồn BE**: `DroneTechnicalHealthEvaluationPolicy.cs:115-169` (`m.Passed ?? ...` — khi `Passed` là `null` / `undefined` và có `NumericValue`, BE tự chấm theo `Drone:*Threshold` hoặc `>= 0` mà không từ chối).
- **Phát biểu EARS**:
  - **THE** `inspection-checklist.ts` SHALL xóa `MIN_BATTERY_PERCENT`, `MIN_RF_LINK_PERCENT`, `MIN_GPS_SATELLITES` và không tự tính `batteryOk`/`gpsOk`/`rfOk` theo ngưỡng hardcode.
  - **WHEN** `buildInspectionChecklist(input)` tạo danh sách metric với `preset !== 'critical'`, **THE** các metric số (`BATTERY_HEALTH`, `GPS_FIX`, `RF_LINK_TELEMETRY`) SHALL gửi `numericValue` với `passed: undefined` để BE chấm theo System Settings (khi `preset === 'critical'`, giữ `passed: false`).

### FR-003 — Bỏ suy đoán nhãn/hạng mức độ từ điểm số thập phân `0.85`/`0.65`/`0.4`/`0.35`

- **Nguồn FE**: `src/app/features/towers/data-access/towers-api.ts:230-242`, `src/app/features/monitor/data-access/monitor-api.ts:183-196`, `src/app/features/analyst-review/pages/detection-list/detection-list.ts:345-350`, `src/app/features/analyst-review/pages/detection-review/detection-review.ts:861-868`
- **Nguồn BE**: `TowerDtos.cs:91` (`TowerAnomalyDto` chỉ có `ConfidenceScore`, NEVER trả `severity` trên DTO này).
- **Phát biểu EARS**:
  - **WHEN** `resolveTowerAnomalySeverity` nhận `severity` là chuỗi mức độ thật từ BE (`Critical`/`Emergency`/`High`/`Medium`/`Low`) hoặc thang nguyên `>= 1` nếu có, **THE** hàm SHALL dịch nhãn mức độ tương ứng.
  - **WHEN** DTO không có mức độ mà chỉ có điểm số thập phân `0..1` (`confidenceScore`), **THE** `resolveTowerAnomalySeverity` SHALL **không** gán nhãn `'Khẩn cấp'`/`'Cao'`/`'Trung bình'`/`'Thấp'` theo `0.85/0.65/0.4`, mà SHALL hiển thị `'Độ tin cậy NN%'` (`Math.round(score * 100)%`).
  - **THE** `numericSeverityRank` (`monitor-api.ts`) và `isEmergencyItem` (`detection-list.ts`, `detection-review.ts`) SHALL bỏ ngưỡng `0.85`/`0.6`/`0.35` cho số thập phân `<= 1` (chỉ xếp hạng theo `isEmergency`, nhãn chữ BE hoặc cấp nguyên `>= 1`).

### FR-004 — Bỏ `DEFAULT_DEADLINE_HOURS = 24` ở `mission-create`

- **Nguồn FE**: `src/app/features/missions/pages/mission-create/mission-create.ts:65,1252-1259`, `src/app/features/missions/pages/mission-create/mission-create.html`
- **Nguồn BE**: `Mission:ConfirmationDeadlineHours` (BE tự áp mặc định khi client không gửi trường `confirmationDeadline`).
- **Phát biểu EARS**:
  - **THE** `mission-create.ts` SHALL xóa `DEFAULT_DEADLINE_HOURS = 24` và khởi tạo trường `confirmationDeadline` bằng chuỗi rỗng `''` (không tự điền trước giờ hiện tại + 24h).
  - **THE** `mission-create.html` SHALL hiển thị gợi ý `"Bỏ trống để dùng hạn mặc định theo cấu hình hệ thống"`, và **WHEN** trường trống, **THE** payload gửi lên BE SHALL không gửi `confirmationDeadline` (`undefined`).

### FR-005 — Bỏ chặn/nhắc dung lượng upload hardcode `20MB`/`50MB` theo `Media:MaxUploadSizeMb`

- **Nguồn FE**: `mission-media-review.ts:61,504`, `proof-upload.ts:8,16`, `proof-upload.html:36`, `maintenance-api.ts:234,280`, `standalone-upload.html:81`
- **Nguồn BE**: `MediaUploadSizeLimit.cs` & `MaintenanceTicketService.cs` (`UploadProofAsync` đều đọc `SettingKeys.MediaMaxUploadSizeMb`, **không** cố định 50MB; quá dung lượng trả `400 "cannot exceed {mb}MB"` hoặc `413`).
- **Phát biểu EARS**:
  - **THE** `mission-media-review.ts` SHALL bỏ kiểm tra `MAX_FRAME_BYTES = 20 * 1024 * 1024`; **THE** `proof-upload.ts` & `.html` SHALL bỏ `MAX_PROOF_BYTES = 50MB` và chữ `"tối đa 50MB mỗi ảnh"` (giữ kiểm định dạng JPG/PNG/WEBP/TIFF và tệp rỗng `file.size === 0`); **THE** `standalone-upload.html:81` SHALL bỏ chữ `", tối đa 50MB/ảnh"`.
  - **IF** BE trả `413` hoặc lỗi `"cannot exceed ...MB"` khi tải ảnh minh chứng, **THEN THE** `maintenanceErrorMessage` SHALL hiển thị thông báo rõ không bịa cứng `50MB` (trích dung lượng BE trả nếu có hoặc `'Ảnh minh chứng vượt quá dung lượng tối đa cho phép.'`).

### FR-006 — Đồng bộ `SystemSettingsApi` với `SettingKeys.cs` & `SystemSettingRules.cs` của BE

- **Nguồn FE**: `src/app/features/system-settings/data-access/system-settings-api.ts:37-196,252-330`
- **Nguồn BE**: `SettingKeys.cs` & `SystemSettingRules.cs` (mọi khóa đều có dấu `:` như `Otp:*`, `Auth:*`, `Ai:*`, `Drone:*`, `Assessment:*`, `Schedule:*`, `Media:MaxUploadSizeMb`, `Mission:*`, `Maintenance:*`, `Defect:*`, `Reminder:*`).
- **Phát biểu EARS**:
  - **THE** `SystemSettingsApi` (`CANONICAL_SETTING_META`, `validateSystemSettingValue`) SHALL dùng đúng tên khóa và khoảng giá trị (`Int` / `Double`, cận đóng/mở) trong `SettingKeys.cs` + `SystemSettingRules.cs`, **xóa** các quy tắc/meta theo tên khóa không tồn tại ở BE (`CheckInRadiusMeters`, `PreMissionMaxValidityDays`, `PreMissionValidityDays`, `PreMissionMaxWindSpeedMs`, `PreMissionMinBatteryPct`, `MaxImageSizeMb`, `MaxVideoSizeMb`, `RemindBeforeFlightMinutes`, `CheckInOverdueMinutes`, `EmergencyAiReviewOverdueMinutes`, `InProgressOverdueHours`, `MaintenanceRemindNormalHours`, `MaintenanceRemindEmergencyHours`, `StandaloneMediaRetentionDays`).

### FR-007 — `B-45` (`W-01`): Giữ route lịch sử `GET /drones/{id}/technical-inspections`, dọn `submitBasicTechnicalCheck`

- **Nguồn FE**: `src/app/features/drones/data-access/drone-management-api.ts:225-240,267-271`, `src/app/features/drones/pages/drone-detail/drone-detail.ts:371`, `src/app/models/drone-management.models.ts:186`, `src/app/features/pre-mission/data-access/inspection-checklist.ts:21`
- **Nguồn BE**: `DroneTechnicalInspectionController.cs:34-44` (`GET /uavs/{droneId}/inspections` chỉ trả 1 bản mới nhất, không phân trang).
- **Phát biểu EARS**:
  - **THE** `DroneManagementApi.getTechnicalInspections(droneId)` SHALL giữ nguyên gọi `GET /api/v1/drones/${droneId}/technical-inspections` để phục vụ bảng lịch sử phân trang (đổi tham số `20` ở `drone-detail.ts:371` sang `DEFAULT_PAGE_SIZE`, **không** thêm nhánh `404 → []`).
  - **THE** mã nguồn SHALL xóa method chết `submitBasicTechnicalCheck` (`POST /drones/{id}/basic-technical-check`) cùng model `BasicTechnicalCheckRequest` (không còn caller), và sửa comment `inspection-checklist.ts:21` thành `POST /uavs/{droneId}/inspections`.

### FR-008 — Dọn 5 điểm nhỏ từ `JUDGE FE-REQ-247`

- **THE** mã nguồn SHALL:
  1. Đổi `.preview-media-visual` (`mission-detail.scss:722`) từ `aspect-ratio: 16 / 10` → `aspect-ratio: 16 / 9`.
  2. Xóa hàm chết `hideDashboardAuditTable` (`src/app/shared/utils/audit-presentation.ts:125-127`).
  3. Đổi `skeletonRows` (`assessment-list.ts:81`) từ `readonlyRange(10)` → `readonlyRange(DEFAULT_PAGE_SIZE)`.
  4. Sửa comment `src/styles/_operations.scss:555` bỏ chữ `"10-Row"`.
  5. Xóa CSS chết `.defect-image` (`mission-detail.scss:212,716,735-746,754,768`).

---

## 4. Bảng Kiểm Kê Toàn Bộ Hằng Số Nghiệp Vụ Trong `src/app`

| File : Dòng | Giá trị / Quy tắc hiện tại | Setting BE tương ứng | Xử lý trong `FE-REQ-248` |
|---|---|---|---|
| `drone-technical-check.ts:7-10,64-149` | `minimum: 50, 21, 10, 70`, `failedBistMetrics`, khóa `Passed` | `Drone:CriticalBatteryThreshold`, `Drone:WarningBatteryThreshold`, `Drone:MinRfLinkThreshold` (chỉ Admin đọc); voltage/GPS không có setting | **Bỏ ngưỡng & tự phán** (`FR-001`) |
| `inspection-checklist.ts:16-18,28-30` | `MIN_BATTERY_PERCENT = 30`, `MIN_RF_LINK_PERCENT = 50`, `MIN_GPS_SATELLITES = 6` | `Drone:*Threshold` (BE `DroneTechnicalHealthEvaluationPolicy` chấm khi `passed` null/undefined) | **Bỏ hằng & không tự tính `passed` theo ngưỡng** (`FR-002`) |
| `towers-api.ts:233-235` | `score >= 0.85/0.65/0.4` → `Khẩn cấp/Cao/Trung bình` | Không có (`TowerDtos.cs:91` chỉ có `ConfidenceScore`) | **Bỏ suy diễn, hiện `Độ tin cậy NN%`** (`FR-003`) |
| `monitor-api.ts:191-193` | `severity >= 0.85/0.6/0.35` → rank `4/3/2/1` | Không có | **Bỏ ngưỡng thập phân** (`FR-003`) |
| `detection-list.ts:349`, `detection-review.ts:867` | `sev >= 0.85` trong `isEmergencyItem` | Không có | **Bỏ `sev >= 0.85`** (`FR-003`) |
| `mission-create.ts:65,1258` | `DEFAULT_DEADLINE_HOURS = 24` | `Mission:ConfirmationDeadlineHours` (BE tự áp) | **Để trống `''`, không gửi khi rỗng** (`FR-004`) |
| `mission-media-review.ts:61,504` | `MAX_FRAME_BYTES = 20 * 1024 * 1024` | `Media:MaxUploadSizeMb` (`MediaUploadSizeLimit.cs`) | **Bỏ chặn ở FE, để BE quyết định** (`FR-005`) |
| `proof-upload.ts:8,16`, `proof-upload.html:36`, `maintenance-api.ts:234,280` | `MAX_PROOF_BYTES = 50MB`, chữ `50MB` | `Media:MaxUploadSizeMb` (`MaintenanceTicketService.UploadProofAsync`) | **Bỏ chặn & chữ `50MB` hardcode** (`FR-005`) |
| `standalone-upload.html:81` | Chữ `tối đa 50MB/ảnh` | `Media:MaxUploadSizeMb` | **Bỏ chữ `50MB/ảnh`** (`FR-005`) |
| `system-settings-api.ts:52-195,279-330` | Validator & meta khóa cũ không tồn tại ở BE | `SettingKeys.cs` & `SystemSettingRules.cs` | **Đồng bộ 100% khóa & khoảng BE** (`FR-006`) |
| `drone-management-api.ts:226-228,267-271`, `drone-detail.ts:371` | `GET /drones/{id}/technical-inspections`, `POST .../basic-technical-check`, `20` | Controller `W-01`: `/uavs/{droneId}/inspections` chỉ trả 1 bản mới nhất | **Giữ `GET /drones/{id}/technical-inspections`** (`DEFAULT_PAGE_SIZE`), xóa `submitBasicTechnicalCheck` + `BasicTechnicalCheckRequest`, ghi HANDOFF & `B-45` (`FR-007`) |
| `trusted-device.service.ts:11` | `TRUST_WINDOW_MS = 30 ngày` | `Auth:DeviceTrustDays` | **Giữ nguyên (Out of Scope — vùng Auth)** |
| `gps-parse.util.ts` / `exif-gps.ts:25` / `mission-detail.ts:623` / `toast` dedupe `5s` | Bán kính Trái Đất, EXIF `4MB`, poll `24` lần, dedupe `5s` | Không phải setting BE | **Giữ nguyên (hằng kỹ thuật FE)** |
| `DEFAULT_PAGE_SIZE = 20`, `100` lookup, `5` preview | Phân trang & bộ nạp | Giới hạn phân trang BE `1..100` | **Giữ nguyên** |

---

## 5. Out of Scope & HANDOFF BE

- **Out of Scope**:
  - Không sửa `D:\UavPms_BEE`.
  - Không sửa `src/app/core/auth/**` (`trusted-device.service.ts:11` `TRUST_WINDOW_MS = 30 ngày` ↔ `Auth:DeviceTrustDays` ghi vào BACKLOG/HANDOFF).
  - Không tự gọi `GET /system-settings` cho 4 role ngoài `SystemAdmin`.
- **HANDOFF BE (`docs/contracts/HANDOFF.md` `D-44`)**:
  - `(a)` `W-01` thiếu route chuẩn đọc **LỊCH SỬ** kiểm tra UAV — đề xuất BE thêm phân trang cho `GET /uavs/{droneId}/inspections` hoặc công nhận `/drones/{id}/technical-inspections`.
  - `(b)` BE chưa có ngưỡng số vệ tinh GPS và điện áp pin (hiện `>= 0` là đạt) — đề xuất thêm `Drone:MinGpsSatellites`, `Drone:MinBatteryVoltage`.
  - `(c)` Đề xuất `GET /api/v1/system-settings/operational` (5 role, chỉ ngưỡng không nhạy cảm: `Drone:*`, `Mission:ConfirmationDeadlineHours`, `Media:MaxUploadSizeMb`) và bổ sung trường mức nghiêm trọng vào `TowerAnomalyDto` (`TowerDtos.cs:91`).

---

## 6. Quyết định phê duyệt (Human Owner Bu — 2026-12-14)

- **DUYỆT FROZEN `FE-REQ-248` (Bu 2026-12-14)**:
  - Duyệt `FR-001`..`FR-006` và `FR-008` như bản `9fa2876`.
  - Sửa `FR-007`: KHÔNG chuyển `getTechnicalInspections` sang `GET /uavs/{droneId}/inspections` (chỉ trả 1 bản mới nhất); giữ `GET /drones/{id}/technical-inspections`, đổi `20` ở `drone-detail.ts:371` sang `DEFAULT_PAGE_SIZE`, KHÔNG có nhánh `404 → []`; chỉ xóa `submitBasicTechnicalCheck` + `BasicTechnicalCheckRequest` và sửa comment `inspection-checklist.ts:21`; cập nhật `B-45` = `"giữ route lịch sử, chờ BE theo HANDOFF"`.
  - Duyệt supersede `C-07` **chỉ 2 file**: `proof-upload.spec.ts:5, 23-27` và `media-card-fixed-frame-247.spec.ts:29, 32, 34` (KHÔNG supersede `drone-management-api.spec.ts` và `pagination-20-247.spec.ts`).
