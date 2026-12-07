# [FE-REQ-204-maintenance-v3] Luồng bảo trì V3 tối thiểu cho demo TP.HCM

- **Req ID**: `FE-REQ-204-maintenance-v3`
- **Status**: `FROZEN` *(Control Tower approved 2026-12-07)*
- **Risk Tier**: `Tier 2 (UI/Business)`
- **Owner (BA/PO)**: `Human Owner`
- **Named Approver (Judge / Tech-Security)**: `Control Tower + Independent Judge`
- **Data Classification**: `Sensitive` (ảnh hiện trường, khuyết tật, thông tin phân công)

---

## 1. Problem & Goal

Feature đích là `src/app/features/maintenance/` trong Luồng 5/MF04. FE hiện mới gửi một loại ảnh `After`, gửi nghiệm thu chỉ với `status`, đóng phiếu bằng body rỗng, chưa có form kỹ thuật V3/rework, vẫn còn model/API vật tư và dữ liệu minh họa theo mã lỗi cũ. Vì vậy FE chưa khớp hợp đồng BE V3 đã khóa và chưa đủ luồng demo TP.HCM.

Lát cắt này cung cấp đúng luồng tối thiểu: Technician được giao bắt đầu sửa, tải đủ ảnh Trước/Sau, nhập báo cáo kỹ thuật V3 và gửi nghiệm thu; Manager/SystemAdmin đóng, trả làm lại hoặc hủy với lý do/ghi chú bắt buộc. Đồng thời gỡ hoàn toàn vật tư khỏi FE và thống nhất nhãn `Emergency`/`Normal` thành **Nghiêm trọng**/**Thông thường**.

### Nguồn hợp đồng và thứ tự ưu tiên

1. `D:\UavPms_BEE\docs\contracts\HANDOFF.md` D-23 và D-16 (D-23 supersede phần vật tư của D-16).
2. `D:\UavPms_BEE\docs\contracts\openapi.json` hiện hành.
3. `D:\UavPms_BEE\specs\BE-REQ-204-maintenance-ticket-v3\spec.md` (`FROZEN`).
4. `docs/MASTER_SYSTEM_SPEC.md` Luồng 5/MF04; nội dung còn yêu cầu ghi vật tư tại dòng 244 là legacy và bị D-23 supersede.

Không có REST route thiếu ở BE, vì vậy không sửa `openapi.draft.yaml` và không thêm HANDOFF delta.

---

## 2. Hard Constraints (`HC-xx`)

- **HC-01 (`C-02`, D-07)**: Chỉ đúng `Technician` đang được giao phiếu được bắt đầu, upload proof và gửi nghiệm thu. `Manager`/`SystemAdmin` không thấy nút thao tác sửa chữa; nếu BE trả `403 TICKET_WORK_REQUIRES_TECHNICIAN`, FE phải hiện lỗi thật. `Manager` chỉ quản lý phiếu trong vùng trực tiếp; `SystemAdmin` quản lý toàn vùng.
- **HC-02 (`C-04`)**: Mọi mốc thời gian BE là UTC. FE nhập/hiển thị `actualCompletedAt` theo UTC+7 `dd/MM/yyyy HH:mm` bằng helper trong `src/app/shared/utils/` và gửi UTC ISO có `Z`; không dùng `DatePipe` theo múi giờ máy cho mốc V3.
- **HC-03 (`C-05`)**: Parse `ApiResponse` camelCase, danh sách dùng `page`/`pageSize` 1-based, không biến `401/403/404/5xx` thành dữ liệu rỗng/thành công, không bịa giá trị thiếu và không hiển thị `N/A`.
- **HC-04 (`C-06`, `C-07`)**: Tái sử dụng payload/date helpers, code tuyến tính tối đa hai mức lồng; chỉ code sau khi spec được Human Owner/Control Tower đổi sang `FROZEN`; không sửa assertion test đã khóa ở pha CODE.
- **HC-05 (D-23, Zero Fake)**: FE không còn gọi/parse/model/render `/materials`, `logMaterial`, `materialLogs`, `materials`, `MaintenanceMaterialLogged`; không dùng ảnh minh họa giả theo mã lỗi khi BE thiếu ảnh.

---

## 3. Functional Requirements

- **FR-001 [State — bắt đầu sửa]**: WHILE phiếu ở `Assigned` (hoặc `Open` đã có `technicianId` theo hợp đồng tương thích), WHEN chính Technician được giao chọn **Bắt đầu sửa**, THE maintenance detail SHALL gọi `PUT /api/v1/maintenance/tickets/{id}/status` với `{ status: "InProgress" }`, tải lại dữ liệu và giữ `actualStartedAt`/`startedAt` do BE trả; các role/người khác không được hiện thao tác này.

- **FR-002 [Event — ảnh Trước/Sau]**: WHILE phiếu `InProgress`, WHEN Technician được giao tải ảnh minh chứng, THE proof form SHALL bắt buộc người dùng chọn loại `Before` hoặc `After`, gửi đúng `proofType` trong multipart tới `POST /api/v1/maintenance/tickets/{id}/proof`, hiển thị từng ảnh với nhãn **Trước sửa**/**Sau sửa**, và chỉ cho phép mở bước gửi nghiệm thu khi dữ liệu phiếu có ít nhất một proof mỗi loại.

- **FR-003 [Event — báo cáo kỹ thuật và gửi nghiệm thu]**: WHEN Technician được giao gửi phiếu từ `InProgress` sang `PendingVerification`, THE detail form SHALL bắt buộc `rootCause` và `correctiveAction` sau trim dài `10..2000`, `executionMethod` thuộc `PowerCut | Hotline`, và `actualCompletedAt` hợp lệ, không trước `actualStartedAt`/`startedAt`, không ở tương lai; FE SHALL gửi các field này cùng `{ status: "PendingVerification" }` qua `PUT /api/v1/maintenance/tickets/{id}/status`. Thời điểm được nhập/hiển thị theo UTC+7 và chuyển thành UTC ISO khi gửi.

- **FR-004 [Event — nghiệm thu đóng]**: WHILE phiếu `PendingVerification`, WHEN `Manager` trong vùng hoặc `SystemAdmin` chọn **Nghiệm thu & đóng phiếu**, THE UI SHALL bắt buộc `verificationNotes` sau trim dài `1..2000` và gọi `PUT /api/v1/maintenance/tickets/{id}/close` với `{ verificationNotes }`; đóng thành công hiển thị `Closed`/`Đã đóng` và tải lại dữ liệu.

- **FR-005 [Event — trả làm lại]**: WHILE phiếu `PendingVerification`, WHEN `Manager` trong vùng hoặc `SystemAdmin` chọn **Trả làm lại**, THE UI SHALL bắt buộc lý do sau trim dài `1..2000`, gọi `PUT /api/v1/maintenance/tickets/{id}/status` với `{ status: "InProgress", reworkReason }`, và hiển thị lịch sử `reworks[]` theo thứ tự mới nhất trước nếu API trả về; field thiếu giữ `null`/`—`, không bịa dữ liệu.

- **FR-006 [Event — hủy phiếu]**: WHILE phiếu ở `Open | Assigned`, WHEN `Manager` trong vùng hoặc `SystemAdmin` xác nhận hủy, THE UI SHALL bắt buộc `cancelReason` sau trim dài `1..500` và gọi `PUT /api/v1/maintenance/tickets/{id}/status` với `{ status: "Cancelled", cancelReason }`; không gửi alias legacy `reason`.

- **FR-007 [Config — gỡ vật tư và ảnh giả]**: WHERE D-23 có hiệu lực, THE FE SHALL xóa toàn bộ model/service/parser/fixture/UI liên quan vật tư ở maintenance và tower history, không đăng ký/diễn giải event `MaintenanceMaterialLogged`, không gọi endpoint `/materials`, và xóa mapping ảnh minh họa theo `categoryCode`; khi không có ảnh thật thì UI hiển thị trạng thái thiếu dữ liệu phù hợp thay vì ảnh lỗi giả.

- **FR-008 [Config — nhãn mức độ & bộ lọc]**: WHERE ticket/anomaly priority thuộc enum BE (`Low | Medium | High | Emergency`) hoặc `Normal`, THE list/detail/filter SHALL hiển thị nhãn plain semantic-colored text: `Emergency` → **Nghiêm trọng**, `High | Medium | Low | Normal` → **Thông thường**, giá trị rỗng/không nhận diện được → `—` (tuyệt đối không dùng `N/A` và không còn nhãn legacy `Khẩn cấp`/`Bình thường` trong phạm vi maintenance). Tại bộ lọc mức độ của `maintenance-list`, chọn **Nghiêm trọng** gửi `?priority=Emergency` lên BE; chọn **Thông thường** KHÔNG gửi `?priority=Normal` (bỏ tham số `priority`), thay vào đó lọc `priority !== 'Emergency'` ở phía FE.

- **FR-009 [Error — lỗi HTTP và validation]**: IF bất kỳ request maintenance trả `400/401/403/404/409/500` hoặc mất mạng, THEN THE UI SHALL giữ nguyên trạng thái hiện tại, kết thúc busy state, hiển thị thông báo lỗi thật bằng toast/error state có `role="alert"`, không điều hướng tới màn trắng và không coi lỗi là thành công/danh sách rỗng. Các mã V3 tối thiểu phải có thông điệp tiếng Việt rõ: proof Trước/Sau thiếu, field kỹ thuật thiếu/sai, ghi chú nghiệm thu thiếu, lý do rework/hủy thiếu, và `TICKET_WORK_REQUIRES_TECHNICIAN`.

---

## 4. API / SignalR / RBAC Contract

### REST routes dùng (theo `api-index.md` dòng 85–94)

| Hành vi | Route chuẩn | Payload FE |
|---|---|---|
| Danh sách | `GET /api/v1/maintenance/tickets` | `page`, `pageSize`, `status?`, `priority?`, `search?` |
| Phiếu của Technician | `GET /api/v1/maintenance/tickets/my` | — |
| Chi tiết | `GET /api/v1/maintenance/tickets/{id}` | — |
| Bắt đầu | `PUT /api/v1/maintenance/tickets/{id}/status` | `status: InProgress` |
| Upload proof | `POST /api/v1/maintenance/tickets/{id}/proof` | multipart `file`, `technicianNotes`, `proofType: Before | After` |
| Gửi nghiệm thu | `PUT /api/v1/maintenance/tickets/{id}/status` | `status: PendingVerification`, 4 field kỹ thuật V3 |
| Đóng | `PUT /api/v1/maintenance/tickets/{id}/close` | `verificationNotes` |
| Rework | `PUT /api/v1/maintenance/tickets/{id}/status` | `status: InProgress`, `reworkReason` |
| Hủy | `PUT /api/v1/maintenance/tickets/{id}/status` | `status: Cancelled`, `cancelReason` |

`POST /api/v1/maintenance/tickets/{id}/materials` không còn trong OpenAPI/api-index và **không được gọi**. W-12 được xử lý bằng query chuẩn `page` 1-based; FE không gửi `pageIndex` legacy. Với `priority`: chọn "Nghiêm trọng" gửi `?priority=Emergency`; chọn "Thông thường" không gửi `?priority=Normal` mà lọc `priority !== 'Emergency'` ở phía FE.

### DTO V3 FE phải parse

- Ticket: `actualStartedAt`/`startedAt`, `rootCause`, `correctiveAction`, `executionMethod`, `actualCompletedAt`, `verificationNotes`, `reworks[]`, `proofs[]`/`maintenanceProofs[]` theo payload thật.
- Proof: `proofType: Before | After`, URL thật, ghi chú, thời điểm upload.
- Rework: `reworkNumber`, `reason`, `requestedById`, `requestedAt`, `resubmittedAt`; field nullable hiển thị `—`.
- Không parse `materialLogs`/`materials` trên ticket hay tower history.

### SignalR

Giữ nhóm/event chuẩn trong `realtime-events.md`: `MaintenanceTicketCreated | Assigned | StatusChanged | MaintenanceProofUploaded | MaintenanceDueDateChanged | MaintenanceTicketClosed`, sau event tải lại `GET /maintenance/tickets/{id}`. Không thêm `MaintenanceMaterialLogged`; không thay đổi hub.

### RBAC

- `Technician`: đọc phiếu được giao; start/proof/submit chỉ khi là người được giao.
- `Manager`: đọc và quản lý phiếu trong vùng trực tiếp; assign/due-date/close/rework/cancel; không start/proof/submit.
- `SystemAdmin`: quản lý toàn vùng và close/rework/cancel; ngoại lệ D-07 không start/proof/submit.
- `Inspector`, `Analyst`: không có route maintenance trong scope này.

---

## 5. Implementation Impact dự kiến sau khi duyệt

- Models/parsers/API: `src/app/models/maintenance.models.ts`, `src/app/models/assets.models.ts`, `src/app/features/maintenance/data-access/maintenance-api.ts`, `src/app/features/towers/data-access/towers-api.ts`.
- UI: maintenance labels/list/detail/timeline/proof-upload và SCSS liên quan trong `src/app/features/maintenance/`.
- Tài nguyên cũ: xóa bốn ảnh `public/images/defect-{bolt-missing,corridor-tree,insulator-crack,insulator-dirty}.png` nếu sau khi code xác nhận không còn consumer thật.
- Tests/fixtures: các spec maintenance, tower detail/API và fixture compile bị ảnh hưởng; danh sách khóa cụ thể được chốt ở pha TEST.

---

## 6. Out of Scope

- Không đổi hợp đồng BE, DB/migration, S3/storage, SignalR hub hay notification matrix.
- Không làm luồng tạo/gán/gia hạn phiếu mới ngoài việc giữ hành vi hiện có tương thích V3.
- Không thêm vật tư read-only, fallback endpoint, dữ liệu/ảnh giả hoặc role mới.
- Không mở rộng edge case hiếm, hardening ngoài spec, báo cáo/PDF, GIS hay AI review.
- Không tự sửa Master Spec/contracts FE trong lát cắt này; sai lệch vật tư đã được quyết định D-23 supersede.

---

## 7. Câu hỏi mở

Không. Các field, độ dài, route, role và state transition đã được BE FROZEN/D-23 khóa đủ cho lát cắt FE này.
