# UAV-PMS — Code Truth Sheet (Chuẩn Đối Chiếu Report 1–6)

> **Mục đích:** 1 file tóm tắt sự thật của Code hiện tại (`2026-12-03`) để đối chiếu Report 1–6 nhanh, chính xác và tiết kiệm token tối đa. Không sửa file code khi chỉ soát tài liệu.

---

## 1. Tech Stack & Kiến trúc (Verified)
- **Frontend:** Angular 21 (`OnPush`, Signals, Standalone by default, Native `@if`/`@for`/`@switch`, Reactive Forms), TypeScript strict (`no any`).
- **GIS (100% Local-only):** `MapLibre GL` + local PMTiles (`public/maps/evnspc-south-z12.pmtiles`) + local schematic fallback. **0 request** ra Google Maps, OSM, Mapbox, Leaflet, ArcGIS, hoặc Open-Meteo từ browser.
- **Backend (Verified `d:\UavPms_BEE`):** **.NET 9.0 (`net9.0`)**, `UavPms.sln` gồm **1 API Gateway (`Ocelot 24.1.0`) + 5 Microservices + `UavPms.Shared.Contracts` + 8 Test projects**:
  - `IdentityService` (JwtBearer 9.0.16, BCrypt.Net-Next, Redis, RabbitMQ, Email: **Brevo HTTP API** — *không dùng MailKit*).
  - `OperationsService` (EF Core 9.0.16 + Npgsql 9.0.4 + NetTopologySuite/PostGIS, SignalR, `MQTTnet 5.2` qua HiveMQ TLS `:8883`, AWS S3/MinIO, `QuestPDF`, EPPlus/`OfficeOpenXml.Extends`, MediatR, FluentValidation — sở hữu EF Migrations).
  - `AIInspectionService` (S3/MinIO, RabbitMQ, gRPC client, prometheus-net).
  - `NotificationService` (SignalR, `Hangfire 1.8` PostgreSQL, Email: **SendGrid 9.29.3** — *không dùng MailKit*, RabbitMQ).
  - `InspectionEvaluationService` (`gRPC` server nội bộ `:8080`, `inspection_evaluation.proto`).
- **Infra & AI Worker:** `postgis/postgis:16-3.5` (PostgreSQL 16 + PostGIS 3.5), Redis, RabbitMQ, MinIO (`uav-media`), Mailpit *(chỉ dùng trên CI)*; **FastAPI / YOLO Worker** chạy repo tách biệt (RabbitMQ + `PythonAI:BaseUrl` mặc định `http://localhost:8000`; BE có sẵn `MockAIAnalysisConsumer`, mặc định `false`).
- **Data Model thực tế (42 bảng EF Snapshot, Migration mới nhất `20261129064803_AddDeadlineReminderFlags`):** Hạ tầng lưới điện sau ERD v2.2 chỉ còn **`Regions` → `Towers`** (đã drop `DroneHandovers` ở `20261123051921`, không còn `Substations`, `TransmissionLines`, `ManagementUnits`, `AssetComponents`). *(Lưu ý: bảng `DroneTelemetry`, `EmergencyAlerts`, `AlertEscalations` vẫn còn tồn tại trong DB Schema dù Telemetry MF03 chạy RAM-only và FE đã gỡ module Alerts UI.)*
- **Phân hệ FE đã gỡ/ẩn:** `Alerts` (`/alerts`), `drone-handover`, BIST/FC trong Pre-Mission (chuyển sang `drone-detail`), `Active Learning` (ẩn UI), chọn `preferredModel` khi upload, tạo Mission không qua Pre-Mission.

---

## 2. 5 Roles Chuẩn & Bảng Route + Phân quyền Thực tế (`app.routes.ts` & `route-access.ts`)
- **5 Roles cố định:** `SystemAdmin` *(full 100%, không giới hạn vùng)*, `Manager`, `Inspector`, `Analyst`, `Technician`.
  *(Alias BE có thể gặp: `Admin`/`Administrator` → `Admin`, `Supervisor` → `Manager`, `Pilot` → `Inspector`, `MaintenanceTechnician` → `Technician`.)*

| Route FE | Tiêu đề trang | Vai trò được vào (`routeGuard`) | Ghi chú hành vi |
|---|---|---|---|
| `/login`, `/forgot-password`, `/otp`, `/reset-password` | Auth công khai | Guest (`guestGuard`) | Chặn nếu đã đăng nhập |
| `/dashboard` | Tổng quan giám sát | Mọi role | KPI & trạng thái theo role/vùng |
| `/account/settings` | Cài đặt tài khoản | Mọi role | Đổi mật khẩu (bắt `oldPassword` / step-up) |
| `/pre-mission`, `/pre-mission/:id` | Đánh giá tiền bay / Không gian đánh giá | `SystemAdmin`, `Manager`, `Inspector`, `Technician` | **`Analyst` nhận `403`** |
| `/pre-mission/new` | Tạo đánh giá tiền bay | `SystemAdmin`, `Manager` | `Inspector`/`Analyst`/`Technician` → `403` |
| `/missions`, `/missions/:id` | Danh sách & Chi tiết nhiệm vụ | Mọi role (lọc theo vùng/phân công) | Tải ảnh/xử lý chỉ mở khi `InProgress` |
| `/missions/new` | Tạo / Sửa nhiệm vụ | `SystemAdmin`, `Manager` | Gán đủ 3 role từ hồ sơ MF01 |
| `/missions/:id/inspector` | Tiếp nhận nhiệm vụ (Assignee) | `Inspector`, `Analyst`, `Technician`, `SystemAdmin` | Giao diện tiếp nhận/thao tác hiện trường |
| `/gis` | Bản đồ GIS Lưới điện | Mọi role | MapLibre + PMTiles/schematic nội bộ |
| `/towers`, `/towers/:id` | Quản lý & Chi tiết cột điện | Xem: mọi role; Sửa/Xóa/Import: `SystemAdmin`, `Manager` | Sửa/Xóa nằm trong `tower-detail` |
| `/drones`, `/drones/:id` | Quản lý & Chi tiết phương tiện UAV | Xem: mọi role; BIST/FC: `Technician` + `Admin`; Sửa vùng: `Technician` + `Manager` + `Admin`; Xóa mềm: `Manager` + `Admin` | Toàn bộ thao tác ở `drone-detail` |
| `/ai-review`, `/ai-review/:id` | Duyệt sự cố AI & Thẩm định | `SystemAdmin`, `Manager`, `Analyst` | `Analyst` của Mission & `Admin` duyệt; `Manager` chỉ đọc |
| `/maintenance`, `/maintenance/:id` | Phiếu bảo trì & Chi tiết | `SystemAdmin`, `Manager`, `Technician` | `Manager` giao phiếu & đóng; `Technician` nhận/sửa/gửi minh chứng |
| `/reports` | Báo cáo & Phân tích | `SystemAdmin`, `Manager` | Duy nhất loại `defect`; Tạo/Xem/PDF/Excel/Xóa |
| `/admin/users` | Quản lý người dùng | `SystemAdmin`, `Manager` | Tạo/khóa/gán vùng |
| `/system/audit-logs` | Nhật ký hệ thống | `SystemAdmin`, `Manager` | Tra cứu audit log |
| `/system/settings` | Cấu hình hệ thống | `SystemAdmin` | Inline-edit tham số vận hành |

---

## 3. 5 Luồng Nghiệp vụ & Business Rules (`BRL-01..BRL-12`)

1. **Luồng 1 — Auth, OTP, Silent Refresh & `SystemSettings`:**
   - **Tạo User:** bắt buộc chọn role hợp lệ (cấm tự gán `SystemAdmin`), gửi OTP qua **Brevo HTTP API** (`IdentityService`, `Redis` TTL).
   - **Đăng nhập & OTP:** Thiết bị mới → OTP email qua **Brevo HTTP API** (cấm bypass `"123456"`). Xác thực OTP với `trustDevice=true` lưu `deviceTrustToken` theo `Auth:DeviceTrustDays`.
   - **Silent Refresh (`auth.ts` + `auth-interceptor.ts`):**
     - `SILENT_REFRESH_LEAD_MS = 60_000` (tự gọi ngầm `POST /api/v1/auth/refresh-token` trước hạn `exp` 60 giây).
     - `visibilitychange`: khi quay lại tab nếu còn `<= 60s` gọi refresh ngay.
     - `401` interceptor: khóa 1 luồng `refresh()` duy nhất rồi retry request; chỉ logout và về `/login?error=session_expired` khi `refresh()` thất bại.
     - `LogoutReason` (`manual` | `expired` | `account_status`): đăng xuất chủ động KHÔNG báo lỗi "Phiên đăng nhập đã hết hạn".
   - **`SystemSettings` Keys (BE):** `CheckInRadiusMeters` (`50m`), `PreMissionMaxValidityDays` (`7`), `PreMissionMaxWindSpeedMs` (`12 m/s`), `PreMissionMinBatteryPct` (`30%`), `MaxImageSizeMb` (`20`), `MaxVideoSizeMb` (`200`), `Auth:AccessTokenExpiryMinutes` (`15`), `Auth:RefreshTokenExpiryDays` (`7`), `Auth:DeviceTrustDays` (`30`), `RemindBeforeFlightMinutes` (`30`), `CheckInOverdueMinutes` (`15`), `EmergencyAiReviewOverdueMinutes` (`30`), `Mission:InProgressOverdueHours` (`2`), `MaintenanceRemindNormalHours` (`24`), `MaintenanceRemindEmergencyHours` (`2`).

2. **Luồng 2 — Chi tiết Drone (BIST/FC) & Đánh giá tiền nhiệm vụ (MF01):**
   - **BIST/FC trên `drone-detail`:** chỉ `Technician` và `SystemAdmin` thao tác. **`BRL-02`**: cấm tự gỡ FC đang ghép ở UAV khác (`409 FC_ALREADY_PAIRED`), không bịa firmware. **`BRL-04`**: đọc thiếu số đo không bịa `0%`, báo đỏ `MaintenanceRequired` và cho nhập tay bổ sung. **`BRL-12`**: UAV `Ready` cần đủ 4 điều kiện (đúng vùng, `Available` không trùng lịch, có FC đang ghép, BIST `Passed` còn hạn); 8 hạng mục BIST (Pin `>=50%`, Áp `>=21V`, GNSS `>=10` vệ tinh, RF `>=70%` + 4 mục cơ khí/gimbal Đạt) — 1 mục trượt → bắt buộc `Failed`. **`BRL-11`**: `Technician`/`Manager`/`Admin` được sửa vùng UAV qua dropdown Region.
   - **MF01 (`pre-mission`):** chọn Region + Cột điện + UAV `Ready` cùng vùng (**`BRL-01`** bắt buộc cả `SystemAdmin`; **`BRL-03`** `/re-evaluate` tự lọc UAV lệch vùng/hỏng nếu không truyền `droneIds[]`), thời tiết dự báo BE theo khung giờ bay (**Fail-Closed**: thiếu dữ liệu hoặc `isSafe != true` → khóa Tạo nhiệm vụ), chỉ nhập **số lượng nhân sự theo 3 role** (`inspectorCount`, `analystCount`, `technicianCount >= 1`), hiệu lực tối đa **≤ 7 ngày**.

3. **Luồng 3 — Tạo/Giao Mission (MF02), Check-in GPS & Telemetry (MF03):**
   - **MF02:** Chọn đúng 3 role `Inspector`, `Analyst`, `Technician` khớp số lượng MF01, mỗi người 1 role (**`BRL-06`**); 100% cá nhân phải `Accept` → `Confirmed`. **`BRL-07`**: khóa cứng nguồn lực từ `PendingAcceptance` (muốn đổi người/UAV/lịch → bắt buộc `Cancel` nhiệm vụ).
   - **Check-in (`BRL-05`):** Chỉ `Inspector` được gán trong Mission mới Check-in GPS `<= 50m` (`CheckInRadiusMeters`) tại **Cột số 1 (`sequence = 1`)** → `Ready` → `InProgress`.
   - **Telemetry (`/hubs/telemetry`):** RAM-only, độ trễ `<= 10s`, cảnh báo offline `> 30s`, **không ghi bảng `DroneTelemetry`**, trên UI `mission-detail` không có nút `Ngắt MQTT`.
   - **Kết thúc/Hủy:** Trả `UAV` về `Available`, giữ nguyên UAV `InMaintenance`/`Retired` (**`BRL-07`**). `Cancel` giải phóng `PreMissionAssessmentId = null`.

4. **Luồng 4 — Upload Media, AI 6 Lớp & Duyệt Khuyết tật:**
   - **Upload (`InProgress`-only):** Chỉ mở tab Tải dữ liệu/Xử lý khi `Mission.Status == InProgress` (Ảnh `jpg/png/webp <= 20MB`; Video `mp4 <= 200MB`). FE đọc GPS đa định dạng (`EXIF`/`XMP` DJI/`PNG`/`WebP`/`TIFF`), gửi `file + latitude + longitude + capturedAt` và **KHÔNG gửi `towerId`**, tự reset hàng đợi upload sau xử lý.
   - **AI 6 lớp (`Finding Nemo V5`, `BRL-08`):** 1 lớp lành `insulator` *(tuyệt đối không tạo defect/ticket)* + 5 lớp khuyết tật (`insulator_broken`, `insulator_flashover`, `bird_nest`, `foreign_object`, `broken_strand`). BE/Worker tự gắn cột gần nhất trong `MissionTargets` theo GPS (không áp bán kính 50m); `DetectionReview` cho phép gắn/đổi cột thủ công.
   - **Thẩm định (`BRL-10`):** Tất cả thành viên Mission xem cùng 1 nguồn dữ liệu; chỉ `Analyst` của Mission hoặc `SystemAdmin` duyệt `Approve`/`Reject` (khóa cứng sau duyệt). Ảnh 0 lỗi (`NORMAL`) vẫn qua hàng đợi để xác nhận sạch. BBox chuẩn `0..100%`, không còn nhãn `"AI Review"` sau duyệt, không hiển thị `"N/A"`.

5. **Luồng 5 — Bảo trì, Notification Matrix, Báo cáo & List Ordering:**
   - **`BRL-09`:** `Approve` khuyết tật tạo `MaintenanceTicket` ở **`Open` (`technicianId = null`)**, `Manager`/`SystemAdmin` gán `Technician` thủ công → `Assigned` → `InProgress` → `PendingVerification` (gửi minh chứng `After`) → `Closed` (hoặc trả lại `InProgress`).
   - **Notification & List:** Zero Duplicate Popup (BE phát event SignalR + `Distinct`, FE dedupe theo ID); mọi list mặc định **mới nhất lên đầu (`DESC`)**; email thông báo qua **SendGrid**; Hangfire hiện có 4 recurring jobs thực tế (`auto-cleanup-job`, `daily-summary-job`, `push-notifications-sync`, `mission-confirmation-overdue-job`).
   - **Báo cáo (`/reports`):** Chỉ `SystemAdmin` & `Manager`, chỉ loại `defect`, luồng Tạo (Tiêu đề, Từ ngày – Đến ngày, Khu vực, Mô tả) / Xem / Tải PDF & Excel / Xóa.

---

## 4. Quy tắc UX/UI Quiet Chrome, Xóa mềm & Bản đồ (Cập nhật `2026-12-03`)
- **Bảng danh sách Quiet Chrome:** Cột *Thao tác* ngoài bảng **chỉ có 1 nút `Chi tiết`**; mọi thao tác **Chỉnh sửa** và **Xóa mềm / Ngừng hoạt động** đặt trong màn hình Chi tiết (`tower-detail`, `drone-detail`).
- **Xóa mềm / `Inactive`:** Dùng `IsDeleted = true` (không xóa cứng để giữ lịch sử/audit); chặn xóa (`409 Conflict`) với `UAV`, `Tower`, `Region`, `User` đang gắn Mission chưa kết thúc.
- **Nhập Cột điện Excel/CSV (`POST /api/v1/towers/import`):** Cố định 6 cột `A..F` (`RegionKey`, `TowerCode`, `Latitude`, `Longitude`, `PoleType`, `Address`), bỏ dòng 1, xem trước & xóa dòng lỗi trên modal Quiet Chrome.
- **Màu pin Bản đồ (từ Pre-Mission → Đóng nhiệm vụ, trừ tab `/gis`):** Đầu (`#1d4f91` / `#0f2952`), Giữa (`#0284c7` / `#0369a1`), Cuối (`#0f766e` / `#115e59`).
- **Múi giờ:** BE/DB lưu `UTC`; FE hiển thị `UTC+7` (`dd/MM/yyyy HH:mm`).

---

## 5. Enums, NFR & Baseline Kiểm thử (Verified `2026-12-03`)
- **`MissionStatus` (9):** `Draft`, `PendingAcceptance`, `Postponed`, `Confirmed`, `Ready`, `InProgress`, `Suspended`, `Completed`, `Cancelled`.
- **`MaintenanceTicketStatus` (6):** `Open`, `Assigned`, `InProgress`, `PendingVerification`, `Closed`, `Cancelled`.
- **`AnomalyValidationStatus` (UI):** `Pending` (*Chờ duyệt*), `Approved`/`Confirmed` (*Đã xác nhận*), `Rejected` (*Đã loại bỏ*), `Resolved` (*Đã khắc phục*).
- **NFRs (BM04):** `NFR-AI-04` (`mAP@50 >= 0.75`, `Precision >= 0.80` trên `Finding Nemo V5`), `NFR-PER-02` (inference 4K `<= 3.0s`), `NFR-PER-01` (REST CRUD `p95 < 500ms`), `NFR-USA-01` (`<= 3 clicks`), `NFR-SEC-01` (`0%` truy cập trái phép chéo vùng/role), `BR-054/055` (Telemetry delay `<= 10s`, offline `> 30s`).
- **Kết quả kiểm thử tự động mới nhất (`03/12/2026`):**
  - **FE (`npm run verify:all`):** Vitest **83 test files / 634 tests PASSED**; `check:policy` & `check:arch`: **0 new violations**; `ng lint` & `ng build`: **PASSED**.
  - **BE (`dotnet test UavPms.sln`):** **921 / 921 passed** trên 7/8 test projects (`OperationsService.Tests`: 465, `OperationsService.IntegrationTests`: 154, `AIInspectionService.Tests`: 105, `NotificationService.Tests`: 96, `IdentityService.Tests`: 93, `ApiGateway.Tests`: 6, `InspectionEvaluationService.Tests`: 2) + 5 `[Fact]/[Theory]` (Testcontainers) trong `AIInspectionService.IntegrationTests`.

---

## 6. Inventory Backend Thực Tế (`d:\UavPms_BEE` — Verified `2026-12-03`)
- **42 bảng DB (`ApplicationDbContext.cs`):**
  - *Auth/User (6):* `Users`, `Roles`, `UserRoles`, `UserGeographicScopes`, `RefreshTokens`, `TrustedDevices`.
  - *Assets/PreMission (11):* `Regions`, `Towers`, `UAVs`, `DroneFlightControllers`, `DroneTechnicalInspections`, `DroneTechnicalMetrics`, `PreMissionAssessments`, `PreMissionAssessmentTowers`, `PreMissionAssessmentPersonnel`, `PreMissionAssessmentDrones`, `ResourceBookings`.
  - *Mission/Telemetry (9):* `Missions`, `InspectionSchedules`, `MissionAssignments`, `MissionCheckIns`, `MissionTargets`, `MissionPriorityDefects`, `MissionFlightLogs`, `MissionCommunicationLogs`, `DroneTelemetry`.
  - *AI/Anomaly (6):* `InspectionMedia`, `AIAnalysisRuns`, `DefectCategories`, `DetectedAnomalies`, `EmergencyAlerts`, `AlertEscalations`.
  - *Maintenance (4):* `IncidentReports`, `MaintenanceTickets`, `MaintenanceProofs`, `MaterialLogs`.
  - *Notification/Report/Audit/Settings (6):* `Notifications`, `Reports`, `ReportMissions`, `AuditLogs`, `SystemSettings`, `OutboxMessages`.
- **Controllers công khai qua Ocelot Gateway (`/api/v1/...`):**
  - *Identity:* `AuthController` (`/auth`), `UserController` (`/users`).
  - *AIInspection:* `AIAnalysisController` (`/ai-analysis`, `/missions/{missionId}/ai-analysis`), `AnomaliesController` (`/anomalies`).
  - *Notification:* `NotificationController` (`/notifications`, `/history`, `/unread-count`, `/{id}`, `/{id}/read`) *(+ nội bộ `RealtimeMissionBroadcastController` qua `X-Internal-Key`)*.
  - *Operations:* `RegionController` (`/regions`), `TowerController` (`/towers`), `DronesController` (`/drones`, `/uavs`), `FlightControllersController` (`/flight-controllers`), `DroneTechnicalInspectionController` (`/drone-technical-inspections`, `/uavs/{id}/inspections`), `PreMissionAssessmentV2Controller` (`/pre-mission-assessments`, `/assessments`), `MissionController` (`/missions`), `InspectionController` (`/inspections`), `MaintenanceTicketController` (`/maintenance/tickets`, `/maintenance`), `MonitorController` (`/monitor`), `GisController` (`/gis`), `ReportController` (`/reports`), `AuditController` (`/audit-logs`), `SystemSettingsController` (`/system-settings`, `/system/settings`), `UserGeographicScopeController` (`/users/{id}/geographic-scopes`).
- **2 SignalR Hubs (`[Authorize]`):**
  - `/hubs/notifications`: phát thực tế `NotificationReceived`, `AiAnalysisStatusChanged`, `MissionLifecycleEvent`, `AssessmentRealtimeEvent` *(hằng số khai báo chưa emit: `NotificationUpdated`, `NotificationDeleted`, `UnreadCountChanged`)*.
  - `/hubs/telemetry`: phát thực tế `TelemetryUpdated`, `DroneOnline`, `DroneOffline` *(client invoke: `JoinMission`/`LeaveMission`, `JoinDrone`/`LeaveDrone`)*.
- **AI Labels trong BE:** BE không chứa code Python/weights (giao tiếp RabbitMQ `ai.analysis.result`), map nhãn động qua `SystemSettings` prefix `AiLabel:<label>`; seed local DB `DefectCategories` hiện có 6 mã (`CORROSION`, `CRACK`, `HOTSPOT`, `VEGETATION`, `BIRD_NEST`, `BROKEN_INSULATOR`). Báo cáo benchmark (YOLO11 / YOLO26m / RT-DETR) cần đối chiếu thêm repo Python AI Worker nếu soát sâu phần model weights.

---

## 7. Các Bug BE Đang Mở (để phân biệt lỗi BE pending với lỗi Doc)
1. `POST /api/v1/towers/import`: thiếu `CreateExecutionStrategy().ExecuteAsync(...)` khi bật `EnableRetryOnFailure`.
2. `POST /api/v1/missions/{id}/media`: controller tự điền `firstTowerId` & `UtcNow`, vô hiệu hóa `NearestMissionTowerIdAsync` & EXIF fallback; chưa chặn ngoài `InProgress`.
3. `GET /api/v1/missions/{id}`: `MissionDto` chưa map `preMissionAssessmentId` / `preMissionAssessmentCode`.
4. Soft Delete (`Towers`/`Regions`/`Drones`): chưa có guard chặn xóa khi gắn Mission chưa kết thúc; cần xác nhận CRUD `/api/v1/regions` trước khi làm UI Khu vực.
5. `IdentityService` (**P0 Bảo mật**): `CreateUserCommandHandler` còn fallback `SystemAdmin`; `RedisOtpService` còn bypass `"123456"`; `JwtProvider` chưa nhận `Auth:AccessTokenExpiryMinutes`; `LoginCommandHandler` hardcode `+30` ngày thay vì `Auth:DeviceTrustDays`.
