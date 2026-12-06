# Realtime Events Contract (BE ↔ FE)

> Thay `docs/realtime-notifications.md` (đã xóa). Chốt kỹ thuật **C-04**: **SignalR chỉ cho thông báo** (`/hubs/notifications`); **Telemetry UAV đi MQTT**, RAM-only.
> Payload JSON `camelCase`, thời gian UTC ISO 8601 `Z`. PostgreSQL (`Notifications`) là nguồn sự thật; realtime chỉ là "đẩy nhanh".

## 1. SignalR `/hubs/notifications` (NotificationService)

### 1.1 Kết nối

| Mục | Giá trị |
|---|---|
| URL | `{gateway}/hubs/notifications` (Ocelot tách `/negotiate` HTTP + WebSocket) |
| Auth | JWT bắt buộc (`RequireAuthorization`); browser gửi `?access_token=<jwt>` qua `accessTokenFactory`. Ẩn danh → từ chối |
| Group tự động | `user:{userId}` (mọi tab/thiết bị của 1 user nhận cùng event) |
| Swagger | Không có (hub không phải REST) |

### 1.2 Hub methods FE được gọi (`connection.invoke`)

| Method | Ai vào được | Group |
|---|---|---|
| `JoinMissionGroup(missionId)` / `LeaveMissionGroup` | Admin, Manager phụ trách, thành viên được giao Active | `mission_{id}` |
| `JoinAssessmentGroup(assessmentId)` / `Leave…` | Admin; Manager/Inspector có vùng của hồ sơ | `assessment_{id}` |
| `JoinAssessmentsListGroup()` / `Leave…` | Admin → `assessments`; Manager/Inspector → `assessments_region_{regionId}` | theo vùng |
| `JoinMaintenanceGroup(ticketId)` / `Leave…` | Manager phụ trách, Technician được giao, Admin | `maintenance_{id}` |
| `JoinMaintenanceListGroup()` / `Leave…` | Chỉ Admin | `maintenance` |

### 1.3 Server → client events

| Event | Khi nào | Payload chính | FE làm gì |
|---|---|---|---|
| `NotificationReceived` | Mỗi thông báo đã lưu DB (1 event / người nhận) | `id, type, title, body, referenceType, referenceId, priority, createdAt, isRead` | Toast/chuông; **dedupe theo `id`** |
| `AiAnalysisStatusChanged` | Run AI `Pending` / `Completed` / `Failed` (gửi người upload) | `requestId, batchId, missionId, mediaId, mediaType, status, savedDetections, errorCode, errorMessage, createdAt, completedAt` | `Completed` → gọi lại detections; `Failed` → hiện `errorMessage` |
| `MissionLifecycleEvent` | Đổi trạng thái mission, `CHECKED_IN`, `TARGET_PROGRESS`, `OVERDUE` | `missionId, type, status, …` | Tải lại màn mission (không toast riêng) |
| `AssessmentRealtimeEvent` | Đổi hồ sơ MF01 | `assessmentId, regionId, type, status` | Tải lại danh sách/chi tiết |
| `MaintenanceTicketEvent` | `MaintenanceTicketCreated\|Assigned\|StatusChanged\|MaintenanceProofUploaded\|MaintenanceMaterialLogged\|MaintenanceDueDateChanged\|MaintenanceTicketClosed` | `ticketId, ticketCode, type, status, missionId, managerId, technicianId, timestamp` | Gọi `GET /maintenance/tickets/{id}` |

Dự trữ (chưa phát): `NotificationUpdated`, `NotificationDeleted`, `UnreadCountChanged`.

### 1.4 Luật bắt buộc

- **1 hành động nghiệp vụ = 1 event** (không phát 2–3 tên cho cùng hành động). BE: `NotificationConnectionRegistry` `Distinct` `connectionId`, dọn group ở `OnDisconnectedAsync`. FE: dedupe theo `notificationId`/`eventId` (dự phòng `type + referenceId + actorId`) — `C-05`.
- Thứ tự: lưu `Notification` → `SaveChangesAsync` → push. Push lỗi chỉ log (không rollback); FE fallback `GET /notifications` (danh sách) và `GET /notifications/unread-count`.
- Người nhận theo Ma trận Notification (spec Luồng 5 + §5.6). Email chỉ cho `*_EMERGENCY` và các loại quá hạn (Brevo).
- Handler phụ thuộc `IRealtimeNotificationService`, không gọi thẳng `IHubContext`.
- Log không chứa JWT, email người nhận, tọa độ thô (`C-03`).

## 2. MQTT Telemetry (OperationsService) — RAM-only

| Mục | Quy tắc |
|---|---|
| Nguồn | Phần cứng UAV / Mission Planner thật publish MQTT (topic mặc định `drone/+/telemetry`, TLS 8883, cấu hình `Mqtt:*`, secret qua env) |
| Lưu trữ | **Chỉ RAM** (`InMemoryDroneLiveStateService`, TTL `Mqtt:LiveStateTtlSeconds`). **Cấm** `INSERT/UPDATE` bảng `DroneTelemetry`; cấm script/simulator phát dữ liệu giả |
| Độ trễ | ≤ **10 giây** từ thiết bị tới màn hình |
| Offline | Không có gói > `Mqtt:OfflineTimeoutSeconds` (30 s) → coi là mất tín hiệu |
| Vòng đời FE | **Chỉ kết nối** khi đang ở màn tổng quan nhiệm vụ **và** mission có trạng thái thật `InProgress`. **Ngắt + xóa cache bộ nhớ** khi rời màn hoặc mission `Completed` (hoặc `Cancelled`/`Suspended`) |
| Kênh FE (chốt demo 2026-12-06) | FE nối **thẳng** broker qua **WSS**, subscribe `drone/{droneCode}/telemetry` (không qua BE/SignalR). Điều kiện: broker ACL chỉ cho đọc topic của mission user được xem; credential ngắn hạn, **không** nhúng secret trong bundle FE (biến build không giấu được). Broker không giới hạn được quyền → chuyển sang BE bridge |
| Quyền | `rbac-matrix.md` R5: Admin; Manager trong vùng; Inspector được giao + vùng. Mất quyền → ngắt ≤ 30 s |
| REST đọc nhanh | `GET /drones/{droneCode}/telemetry/latest` (từ RAM; `404` = chưa có tín hiệu từ lúc service khởi động) |
| Không còn | `GET /missions/{id}/telemetry` (đã gỡ); lịch sử bay xem ở flight log |

### Delta hiện trạng code (xem `HANDOFF.md`)

- Code vẫn còn SignalR **`/hubs/telemetry`** (`TelemetryHub`: `TelemetryUpdated`, `DroneOnline`, `DroneOffline`) + route Ocelot → **legacy theo C-04**, không thêm tính năng mới. **Chưa gỡ** tới khi kiểm thử xong luồng WSS + broker ACL (HANDOFF D-02).
- `DroneTelemetryDto` đang `snake_case` (`api-index.md` W-11) — giữ nguyên đến đợt đổi tên có HANDOFF.
