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
| `MissionLifecycleEvent` | Đổi trạng thái mission, `CHECKED_IN`, `OVERDUE` | `missionId, type, status, …` | Tải lại màn mission (không toast riêng) |
| `AssessmentRealtimeEvent` | Đổi hồ sơ MF01 | `assessmentId, regionId, type, status` | Tải lại danh sách/chi tiết |
| `MaintenanceTicketEvent` | `MaintenanceTicketCreated\|Assigned\|StatusChanged\|MaintenanceProofUploaded\|MaintenanceDueDateChanged\|MaintenanceTicketClosed` | `ticketId, ticketCode, type, status, missionId, managerId, technicianId, timestamp` | Gọi `GET /maintenance/tickets/{id}` |

Dự trữ (chưa phát): `NotificationUpdated`, `NotificationDeleted`, `UnreadCountChanged`.

### 1.4 Luật bắt buộc

- **1 hành động nghiệp vụ = 1 event** (không phát 2–3 tên cho cùng hành động). BE: `NotificationConnectionRegistry` `Distinct` `connectionId`, dọn group ở `OnDisconnectedAsync`. FE: dedupe theo `notificationId`/`eventId` (dự phòng `type + referenceId + actorId`) — `C-05`.
- Thứ tự: lưu `Notification` → `SaveChangesAsync` → push. Push lỗi chỉ log (không rollback); FE fallback `GET /notifications` (danh sách) và `GET /notifications/unread-count`.
- Người nhận theo Ma trận Notification (spec Luồng 5 + §5.6). Email chỉ cho `*_EMERGENCY` và các loại quá hạn (Brevo).
- Handler phụ thuộc `IRealtimeNotificationService`, không gọi thẳng `IHubContext`.
- Log không chứa JWT, email người nhận, tọa độ thô (`C-03`).

## 2. MQTT Telemetry (FE ↔ EMQX) — RAM-only

| Mục | Quy tắc |
|---|---|
| Nguồn | UAV / Mission Planner phát MQTT; Angular nhận trực tiếp từ EMQX Cloud bằng WSS, topic `drone/{droneCode}/telemetry`. Không qua Gateway, OperationsService hay SignalR. |
| Lưu trữ | FE giữ phiên live trong RAM; không lưu từng gói vào DB. Bảng `DroneTelemetry` đã DROP (BE-REQ-226). |
| Vòng đời | Chỉ kết nối ở màn nhiệm vụ khi `InProgress`, ngắt và xóa cache khi rời màn hoặc rời trạng thái. Mục tiêu độ trễ ≤ 10 giây; mất tín hiệu sau 30 giây không có gói. |
| Phân quyền | C-04/R5 yêu cầu ACL đúng topic theo nhiệm vụ và thông tin xác thực ngắn hạn, không nhúng secret dùng chung vào FE. Kiểm chứng broker là backlog; slice này không xác nhận ACL hay thu hồi quyền đã được kiểm chứng. |
| Nhật ký bay | FE gửi bản tóm tắt qua `POST /missions/{id}/flight-log`; đọc qua `GET /missions/{id}/flight-logs`. Hoàn thành nhiệm vụ không tự tạo log hoặc cập nhật snapshot UAV từ MQTT. |

Đã gỡ `/hubs/telemetry` và `GET /drones/{droneCode}/telemetry/latest`. SignalR chỉ còn phục vụ thông báo qua `/hubs/notifications`.
