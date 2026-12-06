# [FE-REQ-010] Telemetry MQTT theo vòng đời nhiệm vụ

- **Req ID**: `FE-REQ-010`
- **Status**: `DRAFT` *(chờ Human Owner chuyển `FROZEN`)*
- **Risk Tier**: `Tier 1 (GIS/State)` — kết nối MQTT, vị trí UAV trên bản đồ, state machine nhiệm vụ
- **Owner (BA/PO)**: Human Owner (yêu cầu 2026-12-05; quyết định D-02 ngày 2026-12-06)
- **Named Approver (Judge / Tech-Security)**: Independent Judge + Human Owner (Security/GIS)
- **Data Classification**: `Sensitive` (vị trí UAV, tọa độ GIS)

---

## 1. Problem & Goal (What & Why)

Telemetry phải đi **MQTT** (`C-04`), RAM-only. Nếu FE giữ kết nối hoặc dữ liệu cũ khi nhiệm vụ chưa bắt đầu hay đã hoàn thành, bản đồ hiện vị trí UAV sai thời điểm. Mục tiêu: chỉ nhận telemetry khi nhiệm vụ đang thực sự bay và dọn sạch khi dừng.

---

## 2. Hard Constraints (`HC-xx`)

- **HC-01**: Bản đồ chỉ Local-only PMTiles (`C-01`); không request tile/CDN ngoài.
- **HC-02**: Telemetry không lưu (không `localStorage`/IndexedDB), không log payload/tọa độ, không timer/script giả lập (`C-03`, `C-04`).
- **HC-03**: Kết nối broker qua WSS với broker ACL theo topic và token ngắn hạn; không thêm credential dài hạn dùng chung vào code/biến build (HANDOFF D-02).
- **HC-04**: Code tuyến tính, tái sử dụng helper dùng chung (`C-06`).

---

## 3. Functional Requirements (EARS)

- **FR-001 [State]**: WHILE nhiệm vụ ở trạng thái chưa bắt đầu (`Ready` hoặc trước đó) hoặc `Completed`, THE màn tổng quan SHALL không kết nối MQTT, không hiện thanh số liệu telemetry và không hiện nút tới vị trí UAV.
- **FR-002 [State]**: WHILE nhiệm vụ có trạng thái thật `InProgress` từ BE **và** người dùng ở màn tổng quan, THE `MissionTelemetryService` SHALL kết nối MQTT và hiển thị telemetry.
- **FR-003 [Event]**: WHEN nhiệm vụ chuyển `InProgress` → `Completed`, THE màn SHALL ngắt MQTT, xóa dữ liệu đang nhớ, ẩn marker/số liệu và hiện nhãn đã dừng.
- **FR-004 [Event]**: WHEN thao tác Bắt đầu thành công, THE màn SHALL đọc lại trạng thái và thời điểm thật từ BE trước khi bật kết nối; không tự gán giờ bắt đầu.
- **FR-005 [Event]**: WHEN người dùng rời màn tổng quan, THE service SHALL ngắt kết nối và xóa dữ liệu telemetry đang giữ.
- **FR-006 [Error]**: IF broker từ chối kết nối/đăng ký topic hoặc mất kết nối, THEN THE màn SHALL hiện lỗi rõ ràng, không hiện vị trí cũ; gói có `drone_id` không thuộc UAV của nhiệm vụ SHALL bị bỏ qua.

---

## 4. Realtime / RBAC Contract

- **MQTT**: topic `drone/{droneCode}/telemetry` qua WSS; vòng đời theo `docs/contracts/realtime-events.md` §2. Payload hiện `snake_case` (W-11, HANDOFF D-03).
- **REST**: `GET /missions/{id}`, `POST /missions/{id}/start` (Ad/In), `POST /missions/{id}/complete` (Ad/Mg/In); đọc nhanh `GET /drones/{droneCode}/telemetry/latest` (`404` = chưa có tín hiệu).
- **SignalR**: chỉ `MissionLifecycleEvent` trên `/hubs/notifications` để tải lại trạng thái; **không** dùng `/hubs/telemetry`.
- **RBAC** (`rbac-matrix.md` R5): `SystemAdmin`; `Manager` trong vùng; `Inspector` được giao + vùng. `Analyst`/`Technician` không xem telemetry.

---

## 5. Out of Scope

- Không gỡ `/hubs/telemetry` ở BE (chờ kiểm thử, D-02); không thêm nút `Ngắt MQTT`; không lưu lịch sử bay.
- Không sửa `specs/`, constitution, test đã khóa trong pha `CODE`.
