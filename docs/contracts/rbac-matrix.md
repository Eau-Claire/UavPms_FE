# RBAC Matrix — 5 role + phạm vi vùng (contract BE ↔ FE)

> Hợp nhất `docs/RBAC_PERMISSIONS.md` + `docs/contracts/FE_HANDOFF_RBAC_REGION_SCOPE.md` (đã xóa; lịch sử ở git). Nguồn yêu cầu: `docs/MASTER_SYSTEM_SPEC.md` §4 (v2.2), `specs/BE-REQ-005-final-rc/`.
> Bảng §4 **trích từ `[Authorize(Roles = …)]` trong code ngày 2026-12-07** (184 route). Đổi role/luật vùng → sửa code, test RED, rồi cập nhật file này + `HANDOFF.md` cùng PR.
> Quyền = 2 lớp: role ở attribute (§4) **và** kiểm tra vùng/assignment/ownership trong service (§2). Role đúng nhưng sai vùng vẫn `403`.

## 1. Luật cố định

| # | Luật |
|---|---|
| R1 | Đúng 5 role: `SystemAdmin`, `Manager`, `Inspector`, `Analyst`, `Technician`. Multi-role = hợp quyền. Cấm tạo role mới; tạo user thiếu role → `400` (không tự gán `SystemAdmin`). |
| R2 | `SystemAdmin` toàn quyền mọi endpoint nghiệp vụ, **bỏ qua** `UserGeographicScopes`. **Ngoại lệ (chốt 2026-12-06, HANDOFF D-07):** thao tác sửa chữa phiếu bảo trì chỉ dành cho `Technician` được giao phiếu: bắt đầu (`Assigned`/`Open`→`InProgress`), gửi nghiệm thu (→`PendingVerification`), tải ảnh minh chứng, ghi vật tư. `SystemAdmin`/`Manager` nhận `403 TICKET_WORK_REQUIRES_TECHNICIAN`; vẫn được gán, gia hạn, trả làm lại, đóng, hủy. |
| R3 | Vùng = **chỉ vùng gán trực tiếp**; gán vùng cha **không** kéo vùng con. User chưa có vùng → danh sách rỗng, dashboard = 0 (không phải lỗi). |
| R4 | Nhiệm vụ: `Manager` đọc theo vùng gán trực tiếp. `Inspector`/`Analyst`/`Technician` đọc nhiệm vụ đã điều phối theo **vùng trực tiếp HOẶC assignment Active khớp role**. Khi ghi tác vụ thực thi cần **cả hai** và đúng role của thao tác. Draft chỉ Admin và Manager đúng vùng. Nhiệm vụ chưa có vùng chỉ Admin. |
| R5 | Thấy Drone trong danh mục **không** cấp quyền telemetry. Telemetry: `SystemAdmin`; `Manager` trong vùng; `Inspector` được giao + vùng. `Analyst`/`Technician` → `403`. Luồng FE nối thẳng broker MQTT (WSS): quyền này phải được **broker ACL** cưỡng chế theo topic của mission user được xem (HANDOFF D-02). |
| R6 | Lọc trong SQL (`IQueryable`), không tải hết rồi lọc RAM. Kiểm ownership tại nơi đọc/ghi; quyền lấy từ JWT đã xác thực. |
| R7 | HTTP `403` khi sai role hoặc thiếu quyền thực hiện tác vụ. GET theo ID ngoài quyền ở tài sản, phiếu, inspection report và chi tiết AI/anomaly trả cùng `404` như ID không tồn tại. GET mission và media theo mission giữ `403 MISSION_ACCESS_DENIED` cho mission ngoài quyền. Mã cụ thể của lỗi `403` trong `message`, kèm `errorCode: FORBIDDEN`. Lỗi nghiệp vụ `400`/`409` đặt mã ở `errorCode`. |
| R8 | Endpoint `—` ở §4: không dùng JWT. `/auth/*` công khai; `/notifications/realtime/*` là đường dự phòng **nội bộ** (OperationsService → NotificationService), FE không gọi. |

## 2. Luật trong service (không thấy ở attribute)

| Chức năng | Luật | Nơi kiểm tra |
|---|---|---|
| Xem nhiệm vụ, defect, ảnh, `monitor/*` | R4; nhiệm vụ `STD-` cũ chỉ người upload xem, không vào dashboard/báo cáo | `MissionScope` (Ops), `IMissionAccessPolicy` + `AnomalyRepository` (AI) |
| Duyệt defect, đổi cột/khoảng cột, chạy lại AI | `SystemAdmin`; `Analyst` được giao + vùng (báo lỗi hiện trường chỉ cần `Analyst` có vùng trực tiếp). Từ chối cần lý do; đổi tài sản (`Tower` XOR `Span`) chỉ khi chờ duyệt và bắt buộc đủ đúng 1 tài sản trước `Confirmed`; phê duyệt sinh 1 `MaintenanceTicket` `Open` (`TechnicianId = null`); chạy lại AI chỉ sau `Failed` | `MissionLifecycleService`, `MissionAccessPolicy`, `AssignAnomalyTowerCommand`, `ReviewMissionAiDetectionCommandHandler` |
| Báo lỗi hiện trường (`/field-reports*`) | Báo độc lập: `SystemAdmin`, `Inspector`, `Technician` theo vùng tài sản. Khi có `sourceTicketId`, chỉ Admin hoặc Technician đúng phiếu và đúng vùng được gửi. Phiếu ngoài quyền hoặc thiếu trả `404`. Phiếu nguồn giữ nguyên. Đọc theo vùng tài sản hoặc Technician được giao chính phiếu nguồn. Duyệt báo độc lập: Admin hoặc Analyst đúng vùng. | `FieldReportsController`, `CreateFieldReportCommand`, `GetFieldReportsQuery`, `MissionAccessPolicy` |
| Upload ảnh/video | `SystemAdmin`; `Inspector`/`Analyst` được giao + vùng; bắt buộc `missionId`; chỉ khi mission `InProgress`/`Suspended` (`Completed` trả `409 MISSION_ORIGINAL_MEDIA_CLOSED`; kiểm quyền `403` trước khi trả `409`). Xem/cắt frame/thẩm định/minh chứng sau Complete giữ nguyên | `UploadInspectionImageCommandHandler`, `UploadStandaloneAnalysisCommandHandler`, `MissionAccessPolicy.CanUploadAsync` |
| Dữ liệu gốc UAV (CRUD) | `SystemAdmin`; `Manager` trong vùng. `Technician` chỉ BIST/FC | `UavManagementService` + `DroneRegionScope` |
| Danh mục Drone | Drone thuộc vùng được gán | `DroneScope` |
| Dự án kiểm tra (`/projects*`) | Chỉ `SystemAdmin` và `Manager` có vùng trực tiếp của dự án (`Inspector`/`Analyst`/`Technician` → `403`, chỉ thấy `projectCode`/`projectName` read-only trên MF01/Mission DTO). Ghi/sửa ngoài vùng → `403 REGION_OUTSIDE_MANAGER_SCOPE`; đọc ID ngoài vùng → `404` | `GeographicAccessFilter.ApplyToProjects`, `InspectionProjectService`, `InspectionProjectController` |
| Pre-Mission (MF01) | Đọc: mọi role có vùng của hồ sơ. Ghi: `SystemAdmin`, `Manager` của vùng. V3 `POST` bắt buộc `projectId` (`Active`, đúng vùng, trong khung ngày & phạm vi cột Dự án). Hạn ≤ 7 ngày | `PreMissionAssessmentService` |
| Tạo nhiệm vụ / gỡ người | Đủ `INSPECTOR`, `ANALYST`, `TECHNICIAN` bắt buộc; không gỡ người bắt buộc cuối cùng. `create-mission` luôn lưu nháp; Dispatch kiểm cột đang bị mission đã điều phối khác **cùng Dự án** giữ (`409 TOWER_LOCKED_IN_PROJECT`) và snapshot `MissionSpans`; `PUT /missions/{id}/towers` khóa khi `Status != Draft` (`409 MISSION_LOCKED_AFTER_DISPATCH`) | `PreMissionAssessmentService`, `MissionLifecycleService` |
| Check-in | Chỉ `Inspector` được giao; GPS ≤ `Mission:CheckInGeofenceRadiusMeters` (mặc định 100 m) quanh cột `sequence = 1` | `MissionLifecycleService.CheckInAsync` |
| Bay (`start`) | Chỉ từ `Ready`; `Inspector` đã check-in hoặc `SystemAdmin` | `MissionLifecycleService` |
| Tiến độ từng cột | `SystemAdmin`; `Inspector` được giao đã Accept; chỉ khi `InProgress`; bỏ qua cần lý do 5–500 ký tự | `RecordTargetProgressAsync` |
| Phiếu bảo trì | List chung và chi tiết: Admin toàn hệ thống; 4 role còn lại theo vùng được gán trực tiếp của phiếu (`Tower` → `Span.Line` → `Mission`), hoặc Technician được giao chính phiếu đó. Chỉ hàng đợi `/maintenance/tickets/my` của Technician có thêm phiếu `Open` chưa gán thuộc nhiệm vụ Technician đang được phân công; ngoại lệ này không cấp quyền xem list chung hoặc chi tiết. Admin/Manager đúng vùng quản lý phiếu, gồm trả làm lại, đóng và hủy với guard nghiệp vụ hiện hành. Start/proof/gửi nghiệm thu chỉ Technician được giao đúng phiếu **và có vùng hiện hành**. D-07 giữ `403 TICKET_WORK_REQUIRES_TECHNICIAN` cho Admin/Manager đơn role. | `GeographicAccessFilter`, `MaintenanceTicketService`, `MaintenanceTicketController` |
| Báo cáo | Chỉ SystemAdmin toàn hệ thống hoặc Manager đúng vùng gán trực tiếp; không kế thừa vùng cha. Inspector, Analyst và Technician không truy cập /reports. | `ReportRepository` |
| Gán vùng cho user | `SystemAdmin` tùy ý; `Manager` chỉ vùng của chính mình | `SetUserGeographicScopesCommandHandler` |
| Tuyến dây & khoảng cột (`/lines*`, `/spans*`) | Đọc: 5 role theo vùng trực tiếp (ngoài vùng `404`). Ghi/reorder: `SystemAdmin`, `Manager` theo vùng trực tiếp (`403 REGION_OUTSIDE_MANAGER_SCOPE`; 3 role thực thi `403`) | `GeographicAccessFilter`, `RegionScopeAuthorizer`, `TransmissionLineController`, `SpanController` |
| Cột điện / bản đồ | Vùng được gán, hoặc cột của nhiệm vụ/phiếu đang được giao (ngoài vùng khi GET `{id}` → `404`). Ghi/import: `SystemAdmin`, `Manager` trong vùng (`403 REGION_OUTSIDE_MANAGER_SCOPE`) | `GeographicAccessFilter`, `RegionScopeAuthorizer`, `TowerController` |
| Telemetry (FE → EMQX WSS) | R5 / C-04 là yêu cầu phân quyền broker, không phải quyền REST inventory. Kiểm chứng ACL/token ngắn hạn và thu hồi quyền ở broker là backlog. | Broker ACL theo topic; không còn REST/hub telemetry ở BE |
| SignalR `/hubs/notifications` | `mission_{id}`: Admin, Manager phụ trách, mọi thành viên được giao Active. `assessment_{id}` / `assessments_region_{regionId}`: Admin hoặc Manager/Inspector có vùng. `maintenance_{id}`: bên liên quan phiếu + Admin; `maintenance`: chỉ Admin | `NotificationHub`, `RealtimeNotificationService` |

## 3. Mã lỗi quyền & nghiệp vụ (FE map sang câu tiếng Việt)

| Nhóm | Mã |
|---|---|
| Truy cập | `MISSION_ACCESS_DENIED`, `MISSION_DEFECT_ACCESS_DENIED`, `DRONE_ACCESS_DENIED`, `ASSESSMENT_ACCESS_DENIED`, `REGION_OUTSIDE_MANAGER_SCOPE`, `TICKET_REGION_SCOPE_REQUIRED`, `INSUFFICIENT_PERMISSIONS`, `UPLOAD_NOT_ALLOWED`, `DEFECT_REVIEW_DENIED` |
| Check-in / bay | `CHECK_IN_INSPECTOR_ONLY`, `CHECK_IN_GPS_REQUIRED`, `CHECK_IN_TARGET_REQUIRED`, `CHECK_IN_TARGET_GEOMETRY_REQUIRED`, `CHECKIN_OUTSIDE_GEOFENCE`, `START_REQUIRES_CHECKED_IN_INSPECTOR`, `ASSESSMENT_EXPIRED`, `TARGET_PROGRESS_INSPECTOR_ONLY`, `INVALID_TARGET_STATUS`, `MISSION_COMPLETE_REQUIRES_MEDIA_OR_REVIEW` |
| Nhân sự nhiệm vụ | `MISSING_REQUIRED_ROLE`, `INVALID_ASSIGNMENT_ROLE`, `DRONE_COUNT_MISMATCH`, `MF01_DRONE_IDS_NOT_ALLOWED` |
| AI / defect | `MISSION_REQUIRED`, `MISSION_NOT_EXECUTING_OR_COMPLETED`, `MISSION_CANCELLED`, `MISSION_ORIGINAL_MEDIA_CLOSED` (409), `REJECT_REASON_REQUIRED`, `ANOMALY_REVIEW_FINALIZED`, `ANOMALY_SUPERSEDED`, `AI_RUN_ACTIVE`, `AI_RETRY_ONLY_FAILED`, `MEDIA_REVIEW_NOT_REQUIRED`, `AI_TIMEOUT`, `FIELD_REPORT_ROLE_REQUIRED`, `REGION_OUTSIDE_SCOPE`, `ASSET_REGION_MISMATCH`, `ASSET_XOR_REQUIRED`, `INVALID_TARGET_ASSET_TYPE`, `INVALID_DESCRIPTION_LENGTH`, `INVALID_SEVERITY`, `INVALID_CATEGORY`, `ASSET_INACTIVE`, `FILES_REQUIRED`, `TOO_MANY_FILES`, `FILE_TOO_LARGE`, `INVALID_MEDIA_FILE`, `SOURCE_TICKET_REGION_MISMATCH` |
| Bảo trì | `TICKET_WORK_REQUIRES_TECHNICIAN`, `TECHNICIAN_INACTIVE`, `TECHNICIAN_OUTSIDE_TICKET_REGION`, `REPAIR_PROOF_BEFORE_AFTER_REQUIRED`, `INVALID_PROOF_TYPE`, `REWORK_REASON_REQUIRED`, `INVALID_REWORK_REASON_LENGTH`, `ENDPOINT_GONE` (410), `ANOMALY_NOT_CONFIRMED`, `ROOT_CAUSE_REQUIRED`, `INVALID_ROOT_CAUSE_LENGTH`, `CORRECTIVE_ACTION_REQUIRED`, `INVALID_CORRECTIVE_ACTION_LENGTH`, `INVALID_EXECUTION_METHOD`, `ACTUAL_COMPLETED_AT_REQUIRED`, `INVALID_ACTUAL_COMPLETED_AT`, `VERIFICATION_NOTES_REQUIRED`, `INVALID_VERIFICATION_NOTES_LENGTH`, `CANCEL_REASON_REQUIRED` |
| Dữ liệu gốc | `RESOURCE_IN_ACTIVE_MISSION` (409), `REGION_HAS_ACTIVE_ASSETS` (409), `DUPLICATE_LINE_CODE` (409), `DUPLICATE_TOWER_CODE` (409), `LINE_HAS_TOWERS` (409), `INVALID_VOLTAGE_LEVEL` (400), `TOWER_LINE_REGION_MISMATCH` (400), `INVALID_TOWER_REORDER_LIST` (400), `FC_ALREADY_PAIRED` (409), `METRICS_REQUIRED`, `REGION_TYPE_INVALID` (400), `REGION_PARENT_REQUIRED` (400), `REGION_PARENT_INVALID` (400), `REGION_LEVEL_NOT_OPERATIONAL` (400), `REGION_INACTIVE` (400) |
| Dự án & khóa cột | `PROJECT_REQUIRED` (400), `INVALID_PROJECT_DATES` (400), `PROJECT_SCOPE_REQUIRED` (400), `PROJECT_TOWER_REGION_MISMATCH` (400), `PROJECT_TOWER_INACTIVE` (400), `EARLY_CLOSE_REASON_REQUIRED` (400), `ASSESSMENT_PROJECT_REGION_MISMATCH` (400), `ASSESSMENT_OUTSIDE_PROJECT_DATES` (400), `TOWER_OUTSIDE_PROJECT_SCOPE` (400), `DUPLICATE_PROJECT_CODE` (409), `PROJECT_NOT_ACTIVE` (409), `PROJECT_HAS_ACTIVE_MISSIONS` (409), `PROJECT_DATE_RANGE_CONFLICT` (409), `PROJECT_REGION_LOCKED` (409), `INVALID_PROJECT_STATE` (409), `TOWER_LOCKED_IN_PROJECT` (409), `TOWER_HAS_INSPECTION_RESULT` (409), `TOWER_IN_ACTIVE_ASSESSMENT_OR_MISSION` (409), `MISSION_LOCKED_AFTER_DISPATCH` (409) |

**Đã gỡ — cấm tạo lại:** `/alerts*` (cảnh báo khẩn legacy), `/inspection-schedules*`, `GET /missions/{id}/telemetry`, `POST /missions/{id}/flight-logs` (dùng `/flight-log`), mọi route `DroneHandover`.

## 4. Ma trận endpoint × role (sinh từ code 2026-12-07)

✓ = được gọi theo role. — = không JWT. Ad=`SystemAdmin`, Mg=`Manager`, In=`Inspector`, An=`Analyst`, Te=`Technician`. Path bỏ `/api/v1`.

### AIInspection

| Method | Endpoint | Ad | Mg | In | An | Te |
|---|---|:-:|:-:|:-:|:-:|:-:|
| GET | `/ai-analysis/{id}` | ✓ | ✓ | ✓ | ✓ | ✓ |
| POST | `/ai-analysis/upload` | ✓ |  | ✓ | ✓ |  |
| GET | `/anomalies` | ✓ | ✓ | ✓ | ✓ | ✓ |
| GET | `/anomalies/{id}` | ✓ | ✓ | ✓ | ✓ | ✓ |
| PUT | `/anomalies/{id}/tower` | ✓ |  |  | ✓ |  |
| GET | `/anomalies/{id}/tower-suggestions` | ✓ | ✓ |  | ✓ |  |
| PUT | `/anomalies/{id}/validate` | ✓ |  |  | ✓ |  |
| GET | `/anomalies/pending` | ✓ | ✓ | ✓ | ✓ | ✓ |
| GET | `/defect-categories` | ✓ | ✓ | ✓ | ✓ | ✓ |
| GET | `/field-reports` | ✓ | ✓ | ✓ | ✓ | ✓ |
| POST | `/field-reports` | ✓ |  | ✓ |  | ✓ |
| GET | `/missions/{missionId}/ai-analysis/detections` | ✓ | ✓ | ✓ | ✓ | ✓ |
| PUT | `/missions/{missionId}/ai-analysis/detections/{detectionId}/review` | ✓ |  |  | ✓ |  |
| POST | `/missions/{missionId}/ai-analysis/from-media/{mediaId}` | ✓ |  |  | ✓ |  |
| POST | `/missions/{missionId}/media/{mediaId}/captured-frames` | ✓ |  |  | ✓ |  |
| POST | `/missions/{missionId}/media/{mediaId}/manual-anomalies` | ✓ |  |  | ✓ |  |
| POST | `/missions/{missionId}/media/{mediaId}/mark-clean` | ✓ |  |  | ✓ |  |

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
| GET | `/inspections/mission/{missionId}` | ✓ | ✓ | ✓ | ✓ | ✓ |
| GET | `/inspections/report/{id}` | ✓ | ✓ | ✓ | ✓ | ✓ |
| POST | `/inspections/upload` | ✓ |  | ✓ | ✓ |  |
| GET | `/lines` | ✓ | ✓ | ✓ | ✓ | ✓ |
| POST | `/lines` | ✓ | ✓ |  |  |  |
| DELETE | `/lines/{id}` | ✓ | ✓ |  |  |  |
| GET | `/lines/{id}` | ✓ | ✓ | ✓ | ✓ | ✓ |
| PUT | `/lines/{id}` | ✓ | ✓ |  |  |  |
| PUT | `/lines/{id}/towers/reorder` | ✓ | ✓ |  |  |  |
| GET | `/maintenance/tickets` | ✓ | ✓ | ✓ | ✓ | ✓ |
| POST | `/maintenance/tickets` | ✓ | ✓ |  |  |  |
| GET | `/maintenance/tickets/{id}` | ✓ | ✓ | ✓ | ✓ | ✓ |
| PUT | `/maintenance/tickets/{id}/assign` | ✓ | ✓ |  |  |  |
| PUT | `/maintenance/tickets/{id}/close` | ✓ | ✓ |  |  |  |
| PUT | `/maintenance/tickets/{id}/due-date` | ✓ | ✓ |  |  |  |
| POST | `/maintenance/tickets/{id}/proof` |  |  |  |  | ✓ |
| PUT | `/maintenance/tickets/{id}/status` | ✓ | ✓ |  |  | ✓ |
| GET | `/maintenance/tickets/my` |  |  |  |  | ✓ |
| GET | `/maintenance/tickets/technicians` | ✓ | ✓ |  |  |  |
| GET | `/missions` | ✓ | ✓ | ✓ | ✓ | ✓ |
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
| POST | `/missions/{id}/complete` | ✓ |  | ✓ |  |  |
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
| GET | `/projects` | ✓ | ✓ |  |  |  |
| POST | `/projects` | ✓ | ✓ |  |  |  |
| GET | `/projects/{id}` | ✓ | ✓ |  |  |  |
| PUT | `/projects/{id}` | ✓ | ✓ |  |  |  |
| POST | `/projects/{id}/activate` | ✓ | ✓ |  |  |  |
| POST | `/projects/{id}/cancel` | ✓ | ✓ |  |  |  |
| POST | `/projects/{id}/complete` | ✓ | ✓ |  |  |  |
| GET | `/projects/{id}/makeup-towers` | ✓ | ✓ |  |  |  |
| PUT | `/projects/{id}/towers` | ✓ | ✓ |  |  |  |
| GET | `/regions` | ✓ | ✓ | ✓ | ✓ | ✓ |
| POST | `/regions` | ✓ |  |  |  |  |
| DELETE | `/regions/{id}` | ✓ |  |  |  |  |
| GET | `/regions/{id}` | ✓ | ✓ | ✓ | ✓ | ✓ |
| PATCH | `/regions/{id}/status` | ✓ |  |  |  |  |
| PUT | `/regions/{id}` | ✓ | ✓ |  |  |  |
| GET | `/reports` | ✓ | ✓ |  |  |  |
| POST | `/reports` | ✓ | ✓ |  |  |  |
| DELETE | `/reports/{id}` | ✓ | ✓ |  |  |  |
| GET | `/reports/{id}` | ✓ | ✓ |  |  |  |
| PUT | `/reports/{id}` | ✓ | ✓ |  |  |  |
| PUT | `/reports/{id}/approve` | ✓ | ✓ |  |  |  |
| GET | `/reports/{id}/download` | ✓ | ✓ |  |  |  |
| POST | `/reports/{id}/generate` | ✓ | ✓ |  |  |  |
| PUT | `/reports/{id}/reject` | ✓ | ✓ |  |  |  |
| PUT | `/reports/{id}/submit` | ✓ | ✓ |  |  |  |
| GET | `/reports/statistics` | ✓ | ✓ |  |  |  |
| GET | `/spans` | ✓ | ✓ | ✓ | ✓ | ✓ |
| GET | `/spans/{id}` | ✓ | ✓ | ✓ | ✓ | ✓ |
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

### BE-REQ-206: Quyền báo cáo V3

- Chỉ SystemAdmin và Manager được gọi tất cả route /reports; thiếu JWT trả 401. Manager sai phạm vi nhận 404 khi truy theo ID và 403 khi xin tạo phiên bản mới từ nguồn ngoài vùng trực tiếp.
- PUT/DELETE/submit/approve/reject vẫn giữ route; bản đã tạo chỉ đọc, trả 409 REPORT_READ_ONLY. List, chi tiết và thống kê chỉ trả bản ghi trong phạm vi.
- POST generate chỉ phát hành PDF V3, GET download chỉ lấy bản đã phát hành; định dạng khác PDF trả 400 REPORT_FORMAT_UNSUPPORTED, chưa phát hành trả 409 REPORT_PDF_NOT_GENERATED. Lịch sử không có snapshot không được xuất từ dữ liệu hiện tại.
