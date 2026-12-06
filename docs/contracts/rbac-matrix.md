# RBAC Matrix — 5 role + phạm vi vùng (contract BE ↔ FE)

> Hợp nhất `docs/RBAC_PERMISSIONS.md` + `docs/contracts/FE_HANDOFF_RBAC_REGION_SCOPE.md` (đã xóa; lịch sử ở git). Nguồn yêu cầu: `docs/MASTER_SYSTEM_SPEC.md` §4 (v2.2), `specs/BE-REQ-005-final-rc/`.
> Bảng §4 **trích từ `[Authorize(Roles = …)]` trong code ngày 2026-12-06** (167 route). Đổi role/luật vùng → sửa code, test RED, rồi cập nhật file này + `HANDOFF.md` cùng PR.
> Quyền = 2 lớp: role ở attribute (§4) **và** kiểm tra vùng/assignment/ownership trong service (§2). Role đúng nhưng sai vùng vẫn `403`.

## 1. Luật cố định

| # | Luật |
|---|---|
| R1 | Đúng 5 role: `SystemAdmin`, `Manager`, `Inspector`, `Analyst`, `Technician`. Multi-role = hợp quyền. Cấm tạo role mới; tạo user thiếu role → `400` (không tự gán `SystemAdmin`). |
| R2 | `SystemAdmin` toàn quyền mọi endpoint nghiệp vụ, **bỏ qua** `UserGeographicScopes`. **Ngoại lệ (chốt 2026-12-06, HANDOFF D-07):** thao tác sửa chữa phiếu bảo trì chỉ dành cho `Technician` được giao phiếu: bắt đầu (`Assigned`/`Open`→`InProgress`), gửi nghiệm thu (→`PendingVerification`), tải ảnh minh chứng, ghi vật tư. `SystemAdmin`/`Manager` nhận `403 TICKET_WORK_REQUIRES_TECHNICIAN`; vẫn được gán, gia hạn, trả làm lại, đóng, hủy. |
| R3 | Vùng = **chỉ vùng gán trực tiếp**; gán vùng cha **không** kéo vùng con. User chưa có vùng → danh sách rỗng, dashboard = 0 (không phải lỗi). |
| R4 | Nhiệm vụ: `Manager` thấy nhiệm vụ trong vùng (người tạo/phụ trách mất vùng thì mất quyền). `Inspector`/`Analyst`/`Technician` cần **assignment Active đúng vai trò VÀ vùng của nhiệm vụ**. Nhiệm vụ không vùng: chỉ `SystemAdmin`. |
| R5 | Thấy Drone trong danh mục **không** cấp quyền telemetry. Telemetry: `SystemAdmin`; `Manager` trong vùng; `Inspector` được giao + vùng. `Analyst`/`Technician` → `403`. Luồng FE nối thẳng broker MQTT (WSS): quyền này phải được **broker ACL** cưỡng chế theo topic của mission user được xem (HANDOFF D-02). |
| R6 | Lọc trong SQL (`IQueryable`), không tải hết rồi lọc RAM. Kiểm ownership tại nơi đọc/ghi; quyền lấy từ JWT đã xác thực. |
| R7 | Lỗi quyền: HTTP `403` `{ "success": false, "errorCode": "FORBIDDEN", "message": "<MÃ_CỤ_THỂ>" }`. Lỗi nghiệp vụ: HTTP `400`/`409`, mã ở `errorCode`. |
| R8 | Endpoint `—` ở §4: không dùng JWT. `/auth/*` công khai; `/notifications/realtime/*` là đường dự phòng **nội bộ** (OperationsService → NotificationService), FE không gọi. |

## 2. Luật trong service (không thấy ở attribute)

| Chức năng | Luật | Nơi kiểm tra |
|---|---|---|
| Xem nhiệm vụ, defect, ảnh, `monitor/*` | R4; nhiệm vụ `STD-` cũ chỉ người upload xem, không vào dashboard/báo cáo | `MissionScope` (Ops), `IMissionAccessPolicy` + `AnomalyRepository` (AI) |
| Duyệt defect, đổi cột, chạy lại AI | `SystemAdmin`; `Analyst` được giao + vùng. Từ chối cần lý do; đổi cột chỉ khi chờ duyệt; chạy lại chỉ sau `Failed` | `MissionLifecycleService`, `MissionAccessPolicy.CanReviewAsync` |
| Upload ảnh/video | `SystemAdmin`; `Inspector`/`Analyst` được giao + vùng; bắt buộc `missionId`; chỉ khi mission `InProgress`/`Suspended`/`Completed` | `UploadInspectionImageCommandHandler`, `MissionAccessPolicy.CanUploadAsync` |
| Dữ liệu gốc UAV (CRUD) | `SystemAdmin`; `Manager` trong vùng. `Technician` chỉ BIST/FC | `UavManagementService` + `DroneRegionScope` |
| Danh mục Drone | Drone thuộc vùng được gán | `DroneScope` |
| Pre-Mission (MF01) | Đọc: mọi role có vùng của hồ sơ. Ghi: `SystemAdmin`, `Manager` của vùng. Hạn ≤ 7 ngày | `PreMissionAssessmentService` |
| Tạo nhiệm vụ / gỡ người | Đủ `INSPECTOR`, `ANALYST`, `TECHNICIAN` bắt buộc; không gỡ người bắt buộc cuối cùng | `CreateMissionFromAssessmentAsync`, `RemoveAssignmentAsync` |
| Check-in | Chỉ `Inspector` được giao; GPS ≤ `Mission:CheckInGeofenceRadiusMeters` (50 m) quanh cột `sequence = 1` | `MissionLifecycleService.CheckInAsync` |
| Bay (`start`) | Chỉ từ `Ready`; `Inspector` đã check-in hoặc `SystemAdmin` | `MissionLifecycleService` |
| Tiến độ từng cột | `SystemAdmin`; `Inspector` được giao đã Accept; chỉ khi `InProgress`; bỏ qua cần lý do 5–500 ký tự | `RecordTargetProgressAsync` |
| Phiếu bảo trì | Admin tất cả; `Manager` phiếu trong vùng (assign, due-date, trả làm lại, đóng, hủy); `Technician` phiếu được giao **hoặc** phiếu `Open` của mission mình. Start/proof/materials/gửi nghiệm thu: **chỉ Technician được giao** (Admin/Manager → `403`). Phiếu tự sinh luôn `Open` (BRL-09). Người được giao: Technician Active có vùng của phiếu | `MaintenanceTicketService` |
| Báo cáo | Theo vùng được gán (không vùng: chỉ Admin); `Inspector` không xem | `ReportRepository` |
| Gán vùng cho user | `SystemAdmin` tùy ý; `Manager` chỉ vùng của chính mình | `SetUserGeographicScopesCommandHandler` |
| Cột điện / bản đồ | Vùng được gán, hoặc cột của nhiệm vụ/phiếu đang được giao | `GeographicAccessFilter` |
| Telemetry (REST + realtime) | R5; mất vùng/assignment/tài khoản không Active → ngắt trong ≤ 30 s. Kênh WSS trực tiếp: token broker ngắn hạn + ACL theo topic | `DroneTelemetryService`, `TelemetryAccessRevalidator`; broker ACL |
| SignalR `/hubs/notifications` | `mission_{id}`: Admin, Manager phụ trách, mọi thành viên được giao Active. `assessment_{id}` / `assessments_region_{regionId}`: Admin hoặc Manager/Inspector có vùng. `maintenance_{id}`: bên liên quan phiếu + Admin; `maintenance`: chỉ Admin | `NotificationHub`, `RealtimeNotificationService` |

## 3. Mã lỗi quyền & nghiệp vụ (FE map sang câu tiếng Việt)

| Nhóm | Mã |
|---|---|
| Truy cập | `MISSION_ACCESS_DENIED`, `MISSION_DEFECT_ACCESS_DENIED`, `DRONE_ACCESS_DENIED`, `DRONE_TELEMETRY_ACCESS_DENIED`, `MISSION_TELEMETRY_ACCESS_DENIED`, `ASSESSMENT_ACCESS_DENIED`, `REGION_OUTSIDE_MANAGER_SCOPE`, `TICKET_REGION_SCOPE_REQUIRED`, `INSUFFICIENT_PERMISSIONS`, `UPLOAD_NOT_ALLOWED`, `DEFECT_REVIEW_DENIED` |
| Check-in / bay | `CHECK_IN_INSPECTOR_ONLY`, `CHECK_IN_GPS_REQUIRED`, `CHECK_IN_TARGET_REQUIRED`, `CHECK_IN_TARGET_GEOMETRY_REQUIRED`, `CHECKIN_OUTSIDE_GEOFENCE`, `START_REQUIRES_CHECKED_IN_INSPECTOR`, `ASSESSMENT_EXPIRED`, `TARGET_PROGRESS_INSPECTOR_ONLY`, `SKIP_REASON_REQUIRED`, `INVALID_TARGET_STATUS` |
| Nhân sự nhiệm vụ | `MISSING_REQUIRED_ROLE`, `INVALID_ASSIGNMENT_ROLE`, `DRONE_COUNT_MISMATCH`, `MF01_DRONE_IDS_NOT_ALLOWED` |
| AI / defect | `MISSION_REQUIRED`, `MISSION_NOT_EXECUTING_OR_COMPLETED`, `MISSION_CANCELLED`, `REJECT_REASON_REQUIRED`, `ANOMALY_REVIEW_FINALIZED`, `AI_RUN_ACTIVE`, `AI_RETRY_ONLY_FAILED`, `MEDIA_REVIEW_NOT_REQUIRED`, `AI_TIMEOUT` |
| Bảo trì | `TICKET_WORK_REQUIRES_TECHNICIAN`, `TECHNICIAN_INACTIVE`, `TECHNICIAN_OUTSIDE_TICKET_REGION`, `REPAIR_PROOF_BEFORE_AFTER_REQUIRED`, `INVALID_PROOF_TYPE`, `REWORK_REASON_REQUIRED` |
| Dữ liệu gốc | `RESOURCE_IN_ACTIVE_MISSION` (409), `FC_ALREADY_PAIRED` (409), `METRICS_REQUIRED` |

**Đã gỡ — cấm tạo lại:** `/alerts*` (cảnh báo khẩn legacy), `/inspection-schedules*`, `GET /missions/{id}/telemetry`, `POST /missions/{id}/flight-logs` (dùng `/flight-log`), mọi route `DroneHandover`.

## 4. Ma trận endpoint × role (sinh từ code 2026-12-06)

✓ = được gọi theo role. — = không JWT. Ad=`SystemAdmin`, Mg=`Manager`, In=`Inspector`, An=`Analyst`, Te=`Technician`. Path bỏ `/api/v1`.

### AIInspection

| Method | Endpoint | Ad | Mg | In | An | Te |
|---|---|:-:|:-:|:-:|:-:|:-:|
| GET | `/ai-analysis/{id}` | ✓ | ✓ | ✓ | ✓ | ✓ |
| POST | `/ai-analysis/upload` | ✓ |  | ✓ | ✓ |  |
| GET | `/anomalies` | ✓ | ✓ |  | ✓ |  |
| GET | `/anomalies/{id}` | ✓ | ✓ | ✓ | ✓ | ✓ |
| PUT | `/anomalies/{id}/tower` | ✓ |  |  | ✓ |  |
| GET | `/anomalies/{id}/tower-suggestions` | ✓ | ✓ |  | ✓ |  |
| PUT | `/anomalies/{id}/validate` | ✓ |  |  | ✓ |  |
| GET | `/anomalies/pending` | ✓ | ✓ |  | ✓ |  |
| GET | `/missions/{missionId}/ai-analysis/detections` | ✓ | ✓ | ✓ | ✓ | ✓ |
| PUT | `/missions/{missionId}/ai-analysis/detections/{detectionId}/review` | ✓ |  |  | ✓ |  |
| POST | `/missions/{missionId}/ai-analysis/from-media/{mediaId}` | ✓ |  |  | ✓ |  |

### Identity

| Method | Endpoint | Ad | Mg | In | An | Te |
|---|---|:-:|:-:|:-:|:-:|:-:|
| POST | `/auth/login` | — | — | — | — | — |
| POST | `/auth/otp/send` | — | — | — | — | — |
| POST | `/auth/otp/verify` | — | — | — | — | — |
| POST | `/auth/refresh-token` | — | — | — | — | — |
| POST | `/auth/reset-password` | — | — | — | — | — |
| POST | `/auth/validate-session` | — | — | — | — | — |
| GET | `/users` | ✓ |  |  |  |  |
| POST | `/users` | ✓ |  |  |  |  |
| DELETE | `/users/{id}` | ✓ |  |  |  |  |
| GET | `/users/{id}` | ✓ |  |  |  |  |
| PATCH | `/users/{id}` | ✓ |  |  |  |  |
| PUT | `/users/{id}` | ✓ |  |  |  |  |
| POST | `/users/{id}/reset-password` | ✓ |  |  |  |  |
| POST | `/users/{id}/suspend` | ✓ |  |  |  |  |
| GET | `/users/assignable` | ✓ | ✓ |  |  |  |
| POST | `/users/change-password` | ✓ | ✓ | ✓ | ✓ | ✓ |
| GET | `/users/me` | ✓ | ✓ | ✓ | ✓ | ✓ |

### Notification

| Method | Endpoint | Ad | Mg | In | An | Te |
|---|---|:-:|:-:|:-:|:-:|:-:|
| GET | `/notifications` | ✓ | ✓ | ✓ | ✓ | ✓ |
| DELETE | `/notifications/{id}` | ✓ | ✓ | ✓ | ✓ | ✓ |
| GET | `/notifications/{id}` | ✓ | ✓ | ✓ | ✓ | ✓ |
| PUT | `/notifications/{id}/read` | ✓ | ✓ | ✓ | ✓ | ✓ |
| GET | `/notifications/history` | ✓ | ✓ | ✓ | ✓ | ✓ |
| POST | `/notifications/realtime/assessment-event` | — | — | — | — | — |
| POST | `/notifications/realtime/mission-event` | — | — | — | — | — |
| GET | `/notifications/unread-count` | ✓ | ✓ | ✓ | ✓ | ✓ |

### Operations

| Method | Endpoint | Ad | Mg | In | An | Te |
|---|---|:-:|:-:|:-:|:-:|:-:|
| GET | `/audit-logs` | ✓ |  |  |  |  |
| POST | `/drone-technical-inspections` | ✓ |  |  |  | ✓ |
| GET | `/drone-technical-inspections/drone/{droneId}/latest` | ✓ | ✓ | ✓ |  | ✓ |
| GET | `/drones` | ✓ | ✓ | ✓ | ✓ | ✓ |
| POST | `/drones` | ✓ | ✓ |  |  |  |
| GET | `/drones/{droneCode}/telemetry/latest` | ✓ | ✓ | ✓ | ✓ | ✓ |
| DELETE | `/drones/{droneId}/flight-controller` | ✓ |  |  |  | ✓ |
| GET | `/drones/{droneId}/flight-controller` | ✓ | ✓ | ✓ |  | ✓ |
| POST | `/drones/{droneId}/flight-controller` | ✓ |  |  |  | ✓ |
| GET | `/drones/{droneId}/flight-controller/history` | ✓ | ✓ | ✓ |  | ✓ |
| DELETE | `/drones/{id}` | ✓ | ✓ |  |  |  |
| GET | `/drones/{id}` | ✓ | ✓ | ✓ | ✓ | ✓ |
| PUT | `/drones/{id}` | ✓ | ✓ |  |  |  |
| POST | `/drones/{id}/basic-technical-check` | ✓ |  |  |  | ✓ |
| GET | `/drones/{id}/status` | ✓ | ✓ | ✓ | ✓ | ✓ |
| GET | `/drones/{id}/technical-inspections` | ✓ | ✓ | ✓ |  | ✓ |
| GET | `/drones/available` | ✓ | ✓ | ✓ | ✓ | ✓ |
| GET | `/drones/eligible` | ✓ | ✓ | ✓ |  | ✓ |
| GET | `/drones/estimate-gis-scope` | ✓ | ✓ | ✓ | ✓ | ✓ |
| POST | `/drones/estimate-gis-scope` | ✓ | ✓ | ✓ | ✓ | ✓ |
| GET | `/flight-controllers/{uid}/drone` | ✓ | ✓ | ✓ | ✓ | ✓ |
| GET | `/gis/infrastructure` | ✓ | ✓ | ✓ | ✓ | ✓ |
| GET | `/inspections/mission/{missionId}` | ✓ | ✓ | ✓ | ✓ |  |
| GET | `/inspections/report/{id}` | ✓ | ✓ | ✓ | ✓ |  |
| POST | `/inspections/upload` | ✓ |  | ✓ | ✓ |  |
| GET | `/maintenance/tickets` | ✓ | ✓ |  |  | ✓ |
| POST | `/maintenance/tickets` | ✓ | ✓ |  |  |  |
| GET | `/maintenance/tickets/{id}` | ✓ | ✓ |  |  | ✓ |
| PUT | `/maintenance/tickets/{id}/assign` | ✓ | ✓ |  |  |  |
| PUT | `/maintenance/tickets/{id}/close` | ✓ | ✓ |  |  |  |
| PUT | `/maintenance/tickets/{id}/due-date` | ✓ | ✓ |  |  |  |
| POST | `/maintenance/tickets/{id}/materials` |  |  |  |  | ✓ |
| POST | `/maintenance/tickets/{id}/proof` |  |  |  |  | ✓ |
| PUT | `/maintenance/tickets/{id}/status` | ✓ | ✓ |  |  | ✓ |
| GET | `/maintenance/tickets/my` |  |  |  |  | ✓ |
| GET | `/maintenance/tickets/technicians` | ✓ | ✓ |  |  |  |
| GET | `/missions` | ✓ | ✓ |  | ✓ |  |
| DELETE | `/missions/{id}` | ✓ | ✓ |  |  |  |
| GET | `/missions/{id}` | ✓ | ✓ | ✓ | ✓ | ✓ |
| PUT | `/missions/{id}` | ✓ | ✓ |  |  |  |
| GET | `/missions/{id}/activities` | ✓ | ✓ | ✓ | ✓ | ✓ |
| POST | `/missions/{id}/activities` | ✓ | ✓ | ✓ | ✓ | ✓ |
| GET | `/missions/{id}/assignments` | ✓ | ✓ | ✓ | ✓ | ✓ |
| POST | `/missions/{id}/assignments` | ✓ | ✓ |  |  |  |
| DELETE | `/missions/{id}/assignments/{assignmentId}` | ✓ | ✓ |  |  |  |
| POST | `/missions/{id}/assignments/{assignmentId}/reassign` | ✓ | ✓ |  |  |  |
| POST | `/missions/{id}/assignments/accept` | ✓ |  | ✓ | ✓ | ✓ |
| POST | `/missions/{id}/assignments/postpone` | ✓ |  | ✓ | ✓ | ✓ |
| POST | `/missions/{id}/assignments/reassign` | ✓ | ✓ |  |  |  |
| POST | `/missions/{id}/cancel` | ✓ | ✓ |  |  |  |
| POST | `/missions/{id}/check-in` | ✓ |  | ✓ |  |  |
| GET | `/missions/{id}/communications` | ✓ | ✓ | ✓ | ✓ | ✓ |
| POST | `/missions/{id}/communications` | ✓ | ✓ | ✓ |  |  |
| POST | `/missions/{id}/complete` | ✓ | ✓ | ✓ |  |  |
| POST | `/missions/{id}/confirm` | ✓ |  | ✓ |  |  |
| GET | `/missions/{id}/detections` | ✓ | ✓ | ✓ | ✓ | ✓ |
| POST | `/missions/{id}/dispatch` | ✓ | ✓ |  |  |  |
| GET | `/missions/{id}/draft` | ✓ | ✓ |  |  |  |
| PUT | `/missions/{id}/draft` | ✓ | ✓ |  |  |  |
| POST | `/missions/{id}/drone` | ✓ | ✓ |  |  |  |
| PUT | `/missions/{id}/drone` | ✓ | ✓ |  |  |  |
| POST | `/missions/{id}/flight-log` | ✓ | ✓ | ✓ |  |  |
| GET | `/missions/{id}/flight-logs` | ✓ | ✓ | ✓ | ✓ | ✓ |
| GET | `/missions/{id}/incidents` | ✓ | ✓ | ✓ | ✓ | ✓ |
| POST | `/missions/{id}/incidents` | ✓ | ✓ | ✓ |  |  |
| GET | `/missions/{id}/maintenance-tasks` | ✓ | ✓ | ✓ | ✓ | ✓ |
| POST | `/missions/{id}/media` | ✓ |  | ✓ | ✓ |  |
| POST | `/missions/{id}/postpone` | ✓ | ✓ |  |  |  |
| PATCH | `/missions/{id}/priority` | ✓ | ✓ |  |  |  |
| PUT | `/missions/{id}/priority` | ✓ | ✓ |  |  |  |
| POST | `/missions/{id}/remind` | ✓ | ✓ |  |  |  |
| POST | `/missions/{id}/resume` | ✓ | ✓ |  |  |  |
| POST | `/missions/{id}/scope/resolve` | ✓ | ✓ |  |  |  |
| POST | `/missions/{id}/start` | ✓ |  | ✓ |  |  |
| POST | `/missions/{id}/suspend` | ✓ | ✓ |  |  |  |
| PUT | `/missions/{id}/targets/{towerId}/inspection` | ✓ |  | ✓ |  |  |
| PUT | `/missions/{id}/towers` | ✓ | ✓ |  |  |  |
| POST | `/missions/{missionId}/detections/{detectionId}/review` | ✓ |  |  | ✓ |  |
| PUT | `/missions/{missionId}/detections/{detectionId}/review` | ✓ |  |  | ✓ |  |
| POST | `/missions/check-resource-conflicts` | ✓ | ✓ |  |  |  |
| GET | `/missions/my` | ✓ | ✓ | ✓ | ✓ | ✓ |
| GET | `/monitor/alerts` | ✓ | ✓ | ✓ | ✓ | ✓ |
| GET | `/monitor/defects-statistics` | ✓ | ✓ | ✓ | ✓ | ✓ |
| GET | `/monitor/inspections` | ✓ | ✓ | ✓ | ✓ | ✓ |
| GET | `/monitor/mission-status` | ✓ | ✓ | ✓ | ✓ | ✓ |
| GET | `/monitor/recent-defects` | ✓ | ✓ | ✓ | ✓ | ✓ |
| GET | `/monitor/summary` | ✓ | ✓ | ✓ | ✓ | ✓ |
| GET | `/pre-mission-assessments` | ✓ | ✓ | ✓ | ✓ | ✓ |
| POST | `/pre-mission-assessments` | ✓ | ✓ |  |  |  |
| GET | `/pre-mission-assessments/{id}` | ✓ | ✓ | ✓ | ✓ | ✓ |
| POST | `/pre-mission-assessments/{id}/cancel` | ✓ | ✓ |  |  |  |
| POST | `/pre-mission-assessments/{id}/confirm` | ✓ | ✓ |  |  |  |
| POST | `/pre-mission-assessments/{id}/consume` | ✓ | ✓ |  |  |  |
| POST | `/pre-mission-assessments/{id}/create-mission` | ✓ | ✓ |  |  |  |
| POST | `/pre-mission-assessments/{id}/evaluate` | ✓ | ✓ |  |  |  |
| POST | `/pre-mission-assessments/{id}/mark-completed` | ✓ | ✓ |  |  |  |
| POST | `/pre-mission-assessments/{id}/re-evaluate` | ✓ | ✓ |  |  |  |
| GET | `/pre-mission-assessments/{id}/resource-readiness` | ✓ | ✓ | ✓ | ✓ | ✓ |
| GET | `/regions` | ✓ | ✓ | ✓ | ✓ | ✓ |
| POST | `/regions` | ✓ |  |  |  |  |
| DELETE | `/regions/{id}` | ✓ |  |  |  |  |
| GET | `/regions/{id}` | ✓ | ✓ | ✓ | ✓ | ✓ |
| PUT | `/regions/{id}` | ✓ | ✓ |  |  |  |
| GET | `/reports` | ✓ | ✓ |  | ✓ |  |
| POST | `/reports` | ✓ | ✓ |  | ✓ |  |
| DELETE | `/reports/{id}` | ✓ | ✓ |  | ✓ |  |
| GET | `/reports/{id}` | ✓ | ✓ |  | ✓ |  |
| PUT | `/reports/{id}` | ✓ | ✓ |  | ✓ |  |
| PUT | `/reports/{id}/approve` | ✓ | ✓ |  |  |  |
| GET | `/reports/{id}/download` | ✓ | ✓ |  | ✓ |  |
| POST | `/reports/{id}/generate` | ✓ | ✓ |  | ✓ |  |
| PUT | `/reports/{id}/reject` | ✓ | ✓ |  |  |  |
| PUT | `/reports/{id}/submit` | ✓ | ✓ |  | ✓ |  |
| GET | `/reports/statistics` | ✓ | ✓ |  | ✓ |  |
| GET | `/system-settings` | ✓ |  |  |  |  |
| GET | `/system-settings/{key}` | ✓ |  |  |  |  |
| PUT | `/system-settings/{key}` | ✓ |  |  |  |  |
| POST | `/system-settings/reload` | ✓ |  |  |  |  |
| GET | `/towers` | ✓ | ✓ | ✓ | ✓ | ✓ |
| POST | `/towers` | ✓ | ✓ |  |  |  |
| DELETE | `/towers/{id}` | ✓ | ✓ |  |  |  |
| GET | `/towers/{id}` | ✓ | ✓ | ✓ | ✓ | ✓ |
| PUT | `/towers/{id}` | ✓ | ✓ |  |  |  |
| GET | `/towers/{id}/history` | ✓ | ✓ | ✓ | ✓ | ✓ |
| POST | `/towers/import` | ✓ | ✓ |  |  |  |
| POST | `/towers/spatial-query` | ✓ | ✓ | ✓ | ✓ | ✓ |
| GET | `/uavs/{droneId}/inspections` | ✓ | ✓ | ✓ |  | ✓ |
| POST | `/uavs/{droneId}/inspections` | ✓ |  |  |  | ✓ |
| GET | `/uavs/{droneId}/inspections/latest` | ✓ | ✓ | ✓ |  | ✓ |
| GET | `/users/{userId}/geographic-scopes` | ✓ | ✓ | ✓ | ✓ | ✓ |
| PUT | `/users/{userId}/geographic-scopes` | ✓ | ✓ |  |  |  |
