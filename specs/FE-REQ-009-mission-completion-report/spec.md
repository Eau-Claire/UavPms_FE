# [FE-REQ-009] Hoàn thành và báo cáo nhiệm vụ

- **Req ID**: `FE-REQ-009`
- **Status**: `DRAFT` *(chờ Human Owner chuyển `FROZEN`)*
- **Risk Tier**: `Tier 2 (UI/Business)` — cổng Hoàn thành do BE quyết định, FE chỉ khóa/mở nút theo dữ liệu thật
- **Owner (BA/PO)**: Human Owner (yêu cầu 2026-12-05)
- **Named Approver (Judge / Tech-Security)**: Independent Judge + Human Owner
- **Data Classification**: `Internal` (báo cáo nhiệm vụ, không chứa tọa độ thô trên UI danh sách)

---

## 1. Problem & Goal (What & Why)

Nhiệm vụ có thể bị bấm Hoàn thành khi chưa có ảnh/video nào được phân tích thành công, và tiến độ hiển thị lệch trạng thái thật. Báo cáo tổng hợp còn bước phê duyệt không dùng, và chưa có báo cáo riêng cho từng nhiệm vụ. Mục tiêu: chỉ cho Hoàn thành khi BE xác nhận dữ liệu đã phân tích, tiến độ đúng trạng thái thật, và có luồng lập/xem báo cáo theo nhiệm vụ.

---

## 2. Hard Constraints (`HC-xx`)

- **HC-01**: Không nuốt `401/403/404/5xx` và không tự điền dữ liệu thiếu; field thiếu hiển thị `—`/`Thiếu dữ liệu` (`C-03`, `C-05`).
- **HC-02**: Không hiển thị `"N/A"`, không hiển thị trạng thái phê duyệt báo cáo; ngày hiển thị `dd/MM/yyyy` `UTC+7` qua `src/app/shared/utils/` (`C-04`, `C-05`).
- **HC-03**: Code tuyến tính, tái sử dụng helper dùng chung (`C-06`).
- **HC-04**: Báo cáo theo nhiệm vụ chỉ `Manager` đúng vùng hoặc `SystemAdmin`; FE không gửi tiêu đề hay `regionId` tự tạo cho loại theo nhiệm vụ.

---

## 3. Functional Requirements (EARS)

- **FR-001 [State]**: WHILE nhiệm vụ `InProgress`, IF chưa có tệp nào được BE xác nhận phân tích thành công (rỗng, đang xử lý, hoặc không đọc được trạng thái tệp), THEN nút **Hoàn thành** SHALL bị khóa và hiện đúng lý do.
- **FR-002 [Event]**: WHEN BE trả ít nhất 1 tệp phân tích thành công (kể cả kết quả 0 bất thường), THE màn chi tiết nhiệm vụ SHALL mở nút **Hoàn thành**.
- **FR-003 [State]**: WHILE hiển thị tiến độ, THE màn chi tiết SHALL tính theo trạng thái thật của nhiệm vụ, tệp và phát hiện: nhiệm vụ `Completed` có kết quả thành công và 0 bất thường = đủ tiến độ; phát hiện chờ thẩm định hiện "đang chờ"; phát hiện bị bác tính là đã xử lý; phiếu bảo trì không ảnh hưởng tiến độ.
- **FR-004 [Event]**: WHEN mở danh sách báo cáo, THE trang báo cáo SHALL chỉ có lọc tìm kiếm và khu vực, không có cột/lọc trạng thái phê duyệt.
- **FR-005 [Event]**: WHEN bấm **Báo cáo nhiệm vụ**, THE ứng dụng SHALL mở màn hồ sơ riêng theo mission ID (`GET /reports/missions/{id}`), cho tải PDF/Excel.
- **FR-006 [Config]**: WHERE loại báo cáo = theo khuyết tật, THE form SHALL giữ tiêu đề, ngày, khu vực, ghi chú như hiện hành.
- **FR-007 [Config]**: WHERE loại báo cáo = theo nhiệm vụ, THE form SHALL chỉ hiện chọn đúng 1 nhiệm vụ, khoảng ngày trong `plannedStart`/`plannedEnd` thật và ghi chú.
- **FR-008 [Error]**: IF thiếu `plannedStart`/`plannedEnd`, ngày ngoài phạm vi, hoặc chưa chọn nhiệm vụ, THEN THE form SHALL không gửi request và hiện lỗi tại chỗ.
- **FR-009 [Error]**: IF BE trả `403`/`404`/`501`, THEN THE màn SHALL hiện lỗi rõ ràng; chỉ khi `POST` thành công mới báo "đã tạo" và làm mới danh sách.

---

## 4. API / Realtime / RBAC Contract

- **Endpoints** (`docs/contracts/api-index.md`): `GET /missions/{id}`, `POST /missions/{id}/complete` (Ad/Mg/In), `GET /missions/{id}/detections` *(legacy W-02, chuyển dần sang `/missions/{missionId}/ai-analysis/detections` — HANDOFF D-06)*, `GET /reports`, `POST /reports`.
- **FE-First** (`openapi.draft.yaml`, HANDOFF F-01): `POST /reports/missions`, `GET /reports/missions/{id}`, `GET /reports/missions/{id}/download?format=pdf|excel`.
- **Realtime**: `MissionLifecycleEvent`, `AiAnalysisStatusChanged` trên `/hubs/notifications` → tải lại dữ liệu.
- **RBAC** (`rbac-matrix.md`): báo cáo theo nhiệm vụ `SystemAdmin`, `Manager` đúng vùng; các role khác `403`.

---

## 5. Out of Scope

- Không thêm bước phê duyệt báo cáo; không tự tạo tiêu đề/nội dung báo cáo ở FE.
- Không sửa `specs/`, constitution, test đã khóa trong pha `CODE`.
