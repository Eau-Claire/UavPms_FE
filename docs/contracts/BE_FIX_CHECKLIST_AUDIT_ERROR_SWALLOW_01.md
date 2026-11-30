# Danh sách việc cần Backend (`D:\UavPms_BEE`) sửa — Đợt AUDIT-ERROR-SWALLOW-01

> **Nguồn đối chiếu**: [openapi.draft.yaml](./openapi.draft.yaml) (`x-be-notes` & `x-be-defects`) và đợt rà soát `AUDIT-ERROR-SWALLOW-01` ngày `2026-11-29`.

## 0. Tại sao đợt này nhiều lỗi `403` / `404` / `Thiếu dữ liệu` hiện lên trên UI?

Trước đây FE có nhiều chỗ **che giấu lỗi giúp BE** (nuốt `401`/`403`/`404`/`5xx` thành mảng rỗng, tự đổi sang endpoint khác khi gặp `403`, hoặc tự điền giá trị giả khi BE trả thiếu trường). Điều này gây 2 hậu quả nghiêm trọng trong nghiệp vụ kiểm tra lưới điện:
1. **Báo sai sự thật ("An toàn giả")**: Khi API phân quyền sai (`403`) hoặc sập (`500`), màn hình lại hiển thị *"0 khuyết tật"*, *"0 phiếu bảo trì"*, *"0 bản ghi"*, khiến Quản lý/Phi công tưởng lưới điện bình thường dù thực tế lỗi đang tồn đọng hoặc chưa tải được.
2. **Sai lệch dữ liệu nghiệp vụ & Audit**: Khi BE trả thiếu ngày giờ, trạng thái, độ tin cậy, hoặc vai trò, FE từng tự bịa `new Date()` (sai thời gian phát hiện sự cố), `'Pending'`/`'Active'`/`'Inspector'` (sai quyền hạn/trạng thái thật), hoặc `95%` (làm giả độ tin cậy AI).

Từ `AUDIT-ERROR-SWALLOW-01`, FE **hiển thị đúng lỗi BE trả về** qua Toast/banner lỗi và hiện `—` hoặc `Thiếu dữ liệu` cho field bị thiếu để hai team xử lý tận gốc ở BE.

---

## 1. P0 — Blocker (Phá luồng chính / vi phạm C-02 Superuser)

### 1.1. `GET /api/v1/missions/{missionId}/detections` (vi phạm `C-02` & `BRL-10`)
- **Hiện trạng BE**: Trả `403 FORBIDDEN` (*"CHỈ CHUYÊN VIÊN PHÂN TÍCH (ANALYST) ĐƯỢC PHÂN CÔNG TRONG NHIỆM VỤ MỚI CÓ QUYỀN XEM KẾT QUẢ KHUYẾT TẬT"*) kể cả với `SystemAdmin` và các thành viên hợp lệ khác của Mission; đồng thời chặn luôn luồng Standalone AI Analysis (`/ai-analysis/upload`) khi FE tải danh sách `detections`.
- **Ý nghĩa / Tác động nếu không sửa**:
  - `SystemAdmin` không xem được bất kỳ khuyết tật nào trong Mission (trái nguyên tắc `C-02` Superuser 100%).
  - `Manager` (người duyệt), `Inspector` (người bay upload ảnh), và `Technician` (người đi sửa chữa) đều không xem được kết quả AI của nhiệm vụ mình tham gia (trái `BRL-10`).
  - Luồng **Phân tích AI độc lập** (`/ai-analysis/upload`) bị chết hoàn toàn sau khi upload xong vì bước đọc danh sách lỗi văng `403`.
- **Yêu cầu BE sửa**:
  1. Mở quyền xem `GET /api/v1/missions/{missionId}/detections` cho `SystemAdmin` (100% quyền theo `C-02`) và toàn bộ thành viên hợp lệ của Mission (`Manager` phụ trách, `Inspector`, `Analyst`, `Technician` trong `team`). Giữ quyền duyệt/từ chối (`POST .../review`) chỉ cho `Analyst` của Mission, `Manager` (nếu đặc tả cho phép) và `SystemAdmin`.
  2. Với luồng Standalone AI Analysis (`MissionId = null` hoặc tạo qua `POST /api/v1/ai-analysis/upload`), trả trực tiếp mảng `detections[]` ngay trong payload `GET /api/v1/ai-analysis/{runId}` để không phụ thuộc phân quyền cấp Mission.

---

## 2. P1 — Lỗi phân quyền `403` & Hợp đồng Endpoint đang khiến FE fail trên UI

### 2.1. Module Thẩm định bất thường (`analyst-review`)
- **`GET /api/v1/anomalies/pending`**:
  - **Vấn đề**: FE từng phải giữ cờ `pendingEndpointForbidden` và kiểm tra `isAdminRole` để tự lách sang `GET /api/v1/anomalies?status=Pending` khi nhận `403`. Nay FE gọi thẳng `GET /anomalies/pending`.
  - **Ý nghĩa / Tác động**: `SystemAdmin` hoặc người có quyền thẩm định mở màn Hàng đợi thẩm định / Dashboard KPI sẽ bị báo `403` ngay khi load trang nếu BE chặn nhầm endpoint `/pending`.
  - **Cần BE sửa**: Mở RBAC chuẩn trên `GET /api/v1/anomalies/pending` cho `SystemAdmin`, `Manager`, `Analyst` theo đặc tả.
- **`GET /api/v1/anomalies` (bộ lọc đã duyệt & toàn bộ)**:
  - **Vấn đề**: BE chưa hỗ trợ `status=Reviewed` (trả mảng rỗng `[]`), buộc FE phải `forkJoin` 3 request (`Confirmed`, `Rejected`, `Resolved`). Ngoài ra, nếu một trạng thái con bị lỗi thì trước đây FE tự nuốt thành `[]`, nay sẽ fail cả màn danh sách đã duyệt.
  - **Ý nghĩa / Tác động**: Không lọc được chuẩn ở tầng DB (gây sai phân trang/tổng số bản ghi khi ghép 3 call ở FE) và nếu một status lỗi phân quyền thì cả tab "Đã thẩm định" không mở được.
  - **Cần BE sửa**: Hỗ trợ `status=Reviewed` (gồm `Confirmed`, `Rejected`, `Resolved`) và `status=ALL` ổn định trên `GET /api/v1/anomalies`.
- **`GET /api/v1/anomalies/{id}`**:
  - **Vấn đề**: Trước đây FE nuốt lỗi và fallback sang `listPending(pageSize=100)`.
  - **Ý nghĩa / Tác động**: Người dùng mở trực tiếp link chi tiết sự cố (từ thông báo, dashboard hoặc bản ghi đã duyệt không còn nằm trong top 100 pending) sẽ gặp màn hình lỗi thay vì mở được chi tiết để xem hoặc gắn cột/lập phiếu.
  - **Cần BE sửa**: Đảm bảo mọi role có quyền xem (bao gồm `SystemAdmin`, `Analyst`, `Manager`) đọc được chi tiết bất kể `validationStatus` là `Pending`, `Confirmed`, `Rejected`, hay `Resolved`.
- **`GET /api/v1/ai-analysis/{runId}`**:
  - **Vấn đề**: `SystemAdmin` từng bị `403` khi màn Chi tiết thẩm định gọi `getAnalysisRun(runId)` để lấy tên mô hình AI và `executionLocation`. FE đã bỏ `aiRunEndpointForbidden` và không còn bỏ qua `403`.
  - **Ý nghĩa / Tác động**: Khi mở chi tiết một khuyết tật do AI phát hiện, toast báo lỗi `403` sẽ bật lên và người duyệt không biết kết quả đó chạy trên **Edge (UAV)** hay **Cloud (Server)** và dùng model nào.
  - **Cần BE sửa**: Cho phép `SystemAdmin` (`C-02`) và các role được xem anomaly/mission đọc `GET /api/v1/ai-analysis/{runId}`.

### 2.2. Module Nhiệm vụ bay (`missions` — `mission-detail`)
- **Các sub-endpoint của Mission**:
  - `GET /api/v1/missions/{id}/assignments`
  - `GET /api/v1/missions/{id}/maintenance-tasks`
  - `GET /api/v1/missions/{id}/activities`
  - `POST /api/v1/missions/{id}/activities` (trước đây FE fallback sang `POST /missions/{id}/communications`)
  - `PUT /api/v1/missions/{id}` (trước đây `confirmDraftAndNotify` nuốt lỗi `PUT` rồi vẫn gọi `POST /remind`)
  - **Ý nghĩa / Tác động**:
    - Trước đây nếu các sub-endpoint đọc bị `403`/`500`, UI âm thầm hiện *"0 phiếu bảo trì"* hoặc mất lịch sử trao đổi, hoặc lúc xác nhận nháp bị lỗi cập nhật trạng thái nhưng FE vẫn gửi nhắc nhở khiến đội bay nhận thông báo nhầm trên một Mission vẫn còn ở `Draft`.
    - Nếu không đồng bộ phân quyền chat ở `POST .../activities`, thành viên trong đoàn bay không trao đổi hiện trường được và bị văng lỗi trực tiếp.
  - **Cần BE sửa**:
    - Rà soát RBAC đồng nhất cho `SystemAdmin` (`C-02`), `Manager` và các thành viên được phân công (`Inspector`, `Analyst`, `Technician`) trên toàn bộ sub-endpoint đọc (`assignments`, `maintenance-tasks`, `activities`, `detections`).
    - Chuẩn hóa endpoint ghi log hoạt động `POST /api/v1/missions/{id}/activities` hoạt động thống nhất cho mọi thành viên được phép nhắn trao đổi trong nhiệm vụ (không đẩy FE phải thử endpoint khác).
    - Đảm bảo `PUT /api/v1/missions/{id}` và `POST /api/v1/missions/{id}/remind` trả đúng mã trạng thái (`200`/`409` nếu khóa tài nguyên).
- **Danh bạ người dùng trong màn Mission (`GET /api/v1/users` & `GET /api/v1/users/assignable`)**:
  - **Ý nghĩa / Tác động**: Cần cho dropdown đổi người / hiển thị tên thành viên. Nếu trả `403` cho role được phép điều phối, màn Chi tiết nhiệm vụ sẽ hiện toast lỗi ngay khi mở.
  - **Cần BE sửa**: Đảm bảo đúng RBAC (`SystemAdmin` gọi `/users`, `Manager` gọi `/users/assignable`).

### 2.3. Module Bảo trì (`maintenance`)
- **`GET /api/v1/maintenance/tickets` & `GET /api/v1/maintenance/tickets/technicians`**:
  - **Vấn đề**: Trước đây FE nuốt lỗi `list()` thành danh sách rỗng và nếu `/maintenance/tickets/technicians` lỗi thì tự lách sang `GET /api/v1/users/assignable`.
  - **Ý nghĩa / Tác động**:
    - Nếu `GET /maintenance/tickets` lỗi mà bị che, Quản lý tưởng không có sự cố nào cần sửa chữa ngoài hiện trường.
    - Nếu `GET /maintenance/tickets/technicians` lỗi, Quản lý không chọn được kỹ thuật viên (kèm số lượng phiếu đang giữ `activeTicketCount` để cân bằng tải) khi giao việc.
  - **Cần BE sửa**: Đảm bảo `GET /api/v1/maintenance/tickets` và `GET /api/v1/maintenance/tickets/technicians` hoạt động ổn định, đúng RBAC cho `SystemAdmin`/`Manager` (và `GET /maintenance/tickets/my` cho `Technician`).

### 2.4. Module Người dùng (`users`)
- **`GET /api/v1/users` & `GET /api/v1/users/assignable`**:
  - **Vấn đề**: Payload user từ `/users/assignable` (và một số bản ghi `/users`) trả thiếu `role`/`roles` hoặc `status` (khiến FE trước đây phải tự gán mặc định `role = 'Inspector'`, `status = 'Active'`). Hiện tại FE sẽ gán `'Unknown'` và hiển thị `Thiếu dữ liệu`.
  - **Ý nghĩa / Tác động**: Nếu BE bỏ trống `role`/`status`, màn Quản lý người dùng sẽ hiện `Thiếu dữ liệu`, và người dùng có thể bị nhận nhầm thành `Inspector` đang `Active` dù thực tế tài khoản đang `Locked` hoặc giữ role khác.
  - **Cần BE sửa**: Luôn trả đầy đủ `role` (hoặc `roles[]`) và `status` thật từ database trong mọi endpoint danh sách/chi tiết người dùng.

---

## 3. P2 — Thiếu trường dữ liệu (Omitted Fields) & Chuẩn HTTP Response

### 3.1. Audit Logs (`GET /api/v1/audit-logs`)
1. **HTTP Status khi không có kết quả (`400`/`404` → `200 OK`)**:
   - **Ý nghĩa**: Trong REST API, danh sách rỗng là một tập kết quả hợp lệ (`200 OK`, `items: []`), **không phải lỗi tài nguyên không tồn tại (`404`)**. Trả `404`/`400` khiến FE không phân biệt được giữa *"từ khóa tìm kiếm không có log"* và *"endpoint audit-logs bị hỏng/sai URL"*, dẫn tới màn Audit hiện banner lỗi mỗi khi Admin gõ search không khớp.
2. **Đủ trường dữ liệu**: Không bỏ trống `operatorEmail`, `tableName`, `actionType`, `recordId`, `ipAddress`, `userAgent`, `createdAt`.
   - **Ý nghĩa**: Thiếu `createdAt` làm sai dấu thời gian truy vết bảo mật (trước đây FE bịa `new Date()` khiến log cũ trông như vừa xảy ra); thiếu `actionType`/`tableName`/`operatorEmail` làm mất giá trị kiểm toán.
3. **IP & User-Agent thật (Ocelot/Nginx)**: Bật `UseForwardedHeaders` (`X-Forwarded-For`, `X-Forwarded-Proto`) ở Ocelot API Gateway & Nginx để `IdentityService`/`AuditService` lưu IP client thật và `User-Agent` gốc thay vì IP container Docker (`172.x` / `10.x`).

### 3.2. Dashboard & Giám sát (`monitor` — `GET /api/v1/monitor/*`)
- **Các endpoint ảnh hưởng**: `summary`, `recent-defects`, `defects-statistics`, `mission-status`, `alerts`, `inspections`, plus 4 API KPI gọi từ Dashboard (`/pre-mission-assessments`, `/drones`, `/maintenance/tickets`, `/anomalies/pending`).
- **Ý nghĩa / Tác động**:
  - Trước đây khi 1 API con lỗi, FE trả `{}` khiến KPI trên Dashboard tụt về `0` làm lãnh đạo/quản lý hiểu sai tình hình vận hành (ví dụ tưởng 0 sự cố khẩn cấp hoặc 0 UAV đang bay). Nay nếu lỗi sẽ báo thẳng trên UI.
  - Nếu `recent-defects` / `alerts` thiếu `missionTitle`, `defectType`, `title`, `createdAt`/`detectedAt`, bảng Dashboard sẽ hiện trống hoặc `—` (không còn tự điền nhãn giả như `'Nhiệm vụ không xác định'` hay `1970-01-01`).
- **Cần BE sửa**: Đảm bảo `SystemAdmin` và `Manager` có đủ quyền trên toàn bộ các API trên và trả đủ các trường metadata.

### 3.3. Chi tiết Mission, Phát hiện AI & Phiếu bảo trì
- **Mission (`GET /api/v1/missions`, `GET /api/v1/missions/{id}`)**:
  - Bổ sung `assignedToFullName` và `createdByFullName` (họ tên đầy đủ thay cho email đăng nhập) — tránh lộ email nội bộ trên UI điều phối và giúp quản lý nhận diện đúng người phụ trách.
  - Trả đủ `priority`, `objective`, `status`, `targets[].inspectionStatus`, `team[].status`, `team[].responseStatus` — nếu thiếu, UI sẽ hiện trống/`—` và không suy ra được nhiệm vụ có khẩn cấp hay thành viên đã nhận việc chưa.
- **Detection (`GET /api/v1/missions/{id}/detections`, `POST /api/v1/ai-analysis/upload`, `GET /api/v1/ai-analysis/{runId}`)**:
  - Luôn trả `id` (`runId`/`sessionId`) ngay khi upload async — không có `runId` thì FE không thể polling tiến trình AI (trước đây FE tự bịa `analysis-${Date.now()}` rồi polling sai ID dẫn tới `404`).
  - Trả đủ `id`, `title`/`categoryName`, `confidence` (`0..1` hoặc `0..100`), `status`, `severityWeight`, `detectedAt`/`createdAt`, `boundingBox` hợp lệ (`width > 0 && height > 0`), và `timestampSeconds`/`timestampLabel` nếu là video — thiếu thì UI không vẽ được khung khoanh vùng lỗi (BBox), hiện `—` ở độ tin cậy/thời điểm và không gắn được mốc tua video.
  - Nếu `POST /api/v1/ai-analysis/upload` chạy đồng bộ và trả kết quả ngay, trả rõ `status` và `createdAt`.
- **Maintenance & Confirmed Defects (`GET /api/v1/monitor/inspections`, `GET /api/v1/maintenance/tickets/*`)**:
  - `GET /api/v1/monitor/inspections?isDefect=true`: trả đủ `confidenceScore`/`confidence`, `validationStatus`, `defectType`, `detectedAt`, `executionLocation`, `aiSource`, `severity` — trước đây FE tự bịa `95%`, `'Confirmed'`, `'Cloud'`, `severity: 3`, sai lệch hoàn toàn thông tin thẩm định.
  - `MaintenanceTicket.anomaly`: trả đủ `confidenceScore` (khi thiếu FE hiện `—`, kỹ thuật viên không biết mức độ chắc chắn của AI).
  - `MaintenanceTicket.proofs[]`: trả đủ `proofType` (phân biệt ảnh trước/sau sửa chữa, không để FE tự điền `'After'`).
- **Mission Activities & Maintenance Tasks (`GET /api/v1/missions/{id}/activities`, `.../maintenance-tasks`)**:
  - Trả đủ `senderName`, `senderRole` trên mỗi activity (tránh mọi tin nhắn bị gán nhầm thành `'Hệ thống'`); trả đủ `priority`, `status` trên mỗi maintenance task.

---

## 4. Ngoại lệ FE-First hiện tại & Checklist kiểm thử BE sau khi sửa

- **Ngoại lệ duy nhất đang giữ `404`/`501` an toàn trên FE**: Nhóm endpoint quản lý thiết bị tin cậy (`/api/v1/auth/trusted-devices*`, `/api/v1/users/{id}/trusted-devices*`) đã khai báo trong [openapi.draft.yaml](./openapi.draft.yaml#L148-L222) — FE vẫn giữ `isTrustedDeviceEndpointUnavailable` cho tới khi team BE triển khai xong.
- **Checklist kiểm thử bàn giao BE**:
  1. Đăng nhập với từng role (`SystemAdmin`, `Manager`, `Inspector`, `Analyst`, `Technician`) và verify `GET /anomalies/pending`, `GET /anomalies?status=Reviewed`, `GET /ai-analysis/{runId}`, `GET /missions/{id}/detections`, `GET /missions/{id}/maintenance-tasks`, `GET /missions/{id}/activities`, `GET /maintenance/tickets/technicians`, `GET /monitor/*` không còn trả `403` sai quy tắc `C-02`/`BRL-10`.
  2. Gọi `GET /api/v1/audit-logs?search=__no_match__` → xác nhận trả `200 OK` với `items: []` (không trả `400`/`404`).
  3. Kiểm tra JSON response các endpoint trên: không còn item thiếu `status`, `role`, `priority`, `confidence`/`confidenceScore`, `createdAt`/`detectedAt`, hoặc `boundingBox` rỗng (`0,0,0,0`).
  4. Xuất lại `docs/contracts/openapi.json` sau khi BE hoàn tất để đồng bộ với FE.
