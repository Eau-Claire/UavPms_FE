# FE-REQ-255 — Bỏ màn Tiếp nhận nhiệm vụ (`MissionInspector`), mọi thành viên vào thẳng Chi tiết nhiệm vụ

- **Status:** `FROZEN`
- **Risk Tier:** `Tier 1` (chạm `src/app/core/auth/route-access.ts` + `src/app/app.routes.ts` — Bu đã duyệt rõ phạm vi chỉ đổi đích điều hướng, không đổi role/guard)
- **Approved By:** Human Owner (Bu) — `DUYỆT FROZEN FE-REQ-255`, `DUYỆT vùng core/auth cho FE-REQ-255`, `DUYỆT C-07 FE-REQ-255`
- **Approved Date:** `2026-12-19`
- **Contract / BE:** BE đóng băng (FE-only); tái sử dụng đúng các endpoint hiện có trong `docs/contracts/api-index.md` (`POST /missions/{id}/assignments/accept`, `POST /missions/{id}/assignments/postpone`, `POST /missions/{id}/check-in`).

## 1. Phạm vi & Yêu cầu chức năng (EARS)

### FR-001 — Bỏ màn `MissionInspector`, điều hướng thẳng vào `/missions/:id`
- **FR-001.1:** Khi người dùng thuộc bất kỳ vai trò nào (`Inspector`, `Analyst`, `Technician`, `Manager`, `SystemAdmin`) mở nhiệm vụ từ danh sách nhiệm vụ (`missionRowLink` trong `src/app/features/missions/data-access/mission-access.ts`) hoặc từ thông báo (`notificationLink` trong `src/app/core/layout/header/notification-link.ts`), hệ thống PHẢI điều hướng thẳng tới `/missions/:id` (không còn `/missions/:id/inspector`).
- **FR-001.2:** Khi người dùng truy cập đường dẫn cũ `/missions/:id/inspector` (ví dụ từ thông báo cũ), Router PHẢI chuyển hướng (`redirectTo: 'missions/:id'`, `pathMatch: 'full'`) sang `/missions/:id` và không tải component `MissionInspector`.
- **FR-001.3:** Xóa toàn bộ thư mục `src/app/features/missions/pages/mission-inspector/**` sau khi chuyển logic banner xác nhận/check-in sang `MissionDetail`.

### FR-002 — Banner xác nhận & check-in trên `MissionDetail`
- **FR-002.1:** Khi người đăng nhập là thành viên đội (không phải Manager/Admin) và có phân công đang chờ xác nhận (`acceptanceState === 'awaiting'`), `MissionDetail` PHẢI hiển thị banner `.acceptance-hero-banner` ngay dưới header và phía trên thanh tab gồm:
  - Tiêu đề: `Yêu cầu tiếp nhận vai trò: <vai trò>`
  - Nhãn hạn chót (khi có `confirmationDeadline`): `<Còn/Quá hạn ...> · Hạn chót HH:mm dd/MM/yyyy` (màu cảnh báo / đỏ khi quá hạn)
  - 1 câu hướng dẫn ngắn: `Kiểm tra danh sách cột và UAV trước khi xác nhận.`
  - 2 nút căn phải: `Xác nhận nhận nhiệm vụ` (Primary, mở hộp thoại xác nhận rồi gọi `POST /missions/{id}/assignments/accept`) và `Báo bận / Yêu cầu hoãn` (Secondary, khi được phép hoãn, mở modal hoãn phân công hiện có).
- **FR-002.2:** Khi gọi `assignments/accept` thành công, banner biến mất, trạng thái nhiệm vụ cập nhật tại chỗ (không chuyển trang). Khi BE trả lỗi HTTP (`400`/`401`/`403`/`404`/`409`/`500`), hệ thống PHẢI hiển thị toast lỗi thật (C-03, cấm nuốt lỗi).
- **FR-002.3:** Khi người đăng nhập là `Inspector` (không phải Manager/Admin) đã xác nhận (`ACCEPTED`) và đủ điều kiện check-in nhưng chưa check-in (`canCheckIn() && !hasCheckedIn()` ở trạng thái sẵn sàng check-in), `MissionDetail` PHẢI hiển thị banner cùng kiểu với tiêu đề `Check-in tại điểm bay`, tiến độ check-in, câu hướng dẫn ngắn và nút `Check-in` căn phải (dùng lại luồng GPS hiện có `askConfirm('checkIn')` → `checkInFlight()`).
- **FR-002.4:** `Manager` và `SystemAdmin` KHÔNG thấy banner tiếp nhận hoặc banner check-in; vẫn giữ khối theo dõi đội ngũ hiện tại.

### FR-003 — Dọn giao diện `MissionDetail`
- **FR-003.1:** Danh sách khoảng cột (`missionSpans`) PHẢI được sắp xếp tăng dần theo `sequenceOrder` (`1, 2, 3...`) ở cả nhánh `mission.spans` lẫn nhánh suy từ `spanContext` / `selectedSpans`.
- **FR-003.2:** Mọi tọa độ GPS hiển thị trên `MissionDetail` (thẻ tài sản đang chọn, thanh telemetry trực tiếp, tab Cột điện, popup bản đồ) PHẢI dùng chung một helper định dạng **5 chữ số thập phân** trong `src/app/shared/utils/gps-parse.util.ts`.
- **FR-003.3:** Dòng tiêu đề hiển thị mức ưu tiên dạng `Ưu tiên: <nhãn>` (vd `Ưu tiên: Bình thường`); dòng phụ dưới tiêu đề hiển thị `MS-… · Hồ sơ tiền bay: PMA-…` với dấu phân cách `·` rõ ràng.
- **FR-003.4:** Thay chuỗi `"Chưa bắt đầu telemetry"` thành `"Chưa bay"` và bỏ hoàn toàn chữ `"telemetry"` khỏi các nhãn hiển thị trạng thái bay trên `MissionDetail`.
- **FR-003.5:** Nhãn `"Đang chờ tiếp nhận"` trong khối đội ngũ dùng màu trạng thái ngữ nghĩa (`statusColorClass('PendingAcceptance')`, không tô xanh `text-sky-600` như link); nhãn vai trò người xem đầu khối (`.dispatch-pill-badge`) dùng màu chữ phụ trung tính (`#475569`), không tô xanh đậm.
- **FR-003.6:** Mã khoảng cột dạng `A → B` không để mũi tên `→` lẻ ở cuối dòng khi xuống dòng (bọc cụm ` → B` bằng `white-space: nowrap`, vẫn giữ nguyên textContent `A → B`).

## 2. Danh sách dòng thay đổi chính xác trong vùng `core/auth` & định tuyến (Đã duyệt)

| File | Dòng | Thay đổi | Cam kết RBAC |
|---|---|---|---|
| `src/app/app.routes.ts` | `82` | Đổi `{ path: 'missions/:id/inspector', canActivate: [roleGuard(ROUTE_ROLES.missionAssignee)], loadComponent: ...MissionInspector... }` → `{ path: 'missions/:id/inspector', pathMatch: 'full', redirectTo: 'missions/:id' }` | Không đổi `roleGuard` hay danh sách role của `/missions/:id` hoặc bất kỳ route nào khác. |
| `src/app/core/auth/route-access.ts` | `28` | Chỉ cập nhật JSDoc comment cho `missionAssignee` (ghi chú route cũ redirect sang `/missions/:id`). | Giữ nguyên 100% mảng `ROUTE_ROLES.missionAssignee` và mọi danh sách role khác. |
| `src/app/shared/utils/role-access.util.ts` | *(không đổi)* | Đã kiểm tra: không chứa đường dẫn `/missions/:id/inspector` — 0 dòng thay đổi. | Không đổi logic kiểm quyền. |
| `src/app/core/layout/header/notification-link.ts` | `47` | Đổi `commands: ['/missions', id, 'inspector']` → `commands: ['/missions', id]` | Giữ nguyên điều kiện `isFieldRole` + `canAccess`. |
| `src/app/features/missions/data-access/mission-access.ts` | `325` | Đổi `commands: ['/missions', mission.id, 'inspector']` → `commands: detail` (`['/missions', mission.id]`) | Không đổi quyền xem nhiệm vụ. |

## 3. Non-goals
- Không đổi BE / contract (`docs/contracts/*`), không thêm API mới.
- Không đổi danh sách vai trò, guard hay tên hiển thị vai trò toàn hệ thống (thuộc `FE-REQ-256`).
- Không đổi luồng bay / MQTT telemetry (`C-04`), không chạm `mission-telemetry.service.ts`, `environment.development.ts`, `features/gis/**`.
