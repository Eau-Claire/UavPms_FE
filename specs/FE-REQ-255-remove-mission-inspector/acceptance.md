# Acceptance Criteria — FE-REQ-255

- **Status:** `FROZEN`
- **Approved By:** Human Owner (Bu)
- **Approved Date:** `2026-12-19`
- **Locked RED Test:** `src/app/features/missions/pages/mission-detail/fe-req-255-remove-mission-inspector.spec.ts`

## 1. Bảng ánh xạ FR ↔ Test Case tối thiểu

| # | FR | Kịch bản kiểm thử | Kết quả kỳ vọng |
|---|---|---|---|
| AC-1 | FR-001.1 | `missionRowLink` + `notificationLink` cho `Inspector`, `Analyst`, `Technician` với nhiệm vụ chờ tiếp nhận / nhắc nhở | Trả `commands: ['/missions', 'm1']`, không còn segment `'inspector'`. |
| AC-2 | FR-001.2 | Điều hướng Router tới `/missions/m1/inspector` | Redirect về `/missions/m1`, không load `MissionInspector`. |
| AC-3 | FR-002.1, FR-002.2 | `MissionDetail` với thành viên (`Technician`) chưa xác nhận (`PendingAcceptance`, `responseStatus: 'PENDING'`) | Hiện banner `.acceptance-hero-banner` chứa `"Yêu cầu tiếp nhận vai trò: Kỹ thuật viên"`, 2 nút `[Xác nhận nhận nhiệm vụ]` & `[Báo bận / Yêu cầu hoãn]`, 1 câu hướng dẫn ngắn; bấm xác nhận (qua confirm dialog) gọi `POST assignments/accept`; khi BE trả lỗi HTTP (vd 500) hiện toast lỗi thật và không báo thành công. |
| AC-4 | FR-002.3, FR-002.4 | `MissionDetail` với `Inspector` đã xác nhận (`ACCEPTED`) chưa check-in (`Confirmed`); và với `Manager` | `Inspector` thấy banner `"Check-in tại điểm bay"` + nút `Check-in`; `Manager` KHÔNG thấy `.acceptance-hero-banner`. |
| AC-5 | FR-003.1..003.6 | `MissionDetail` với khoảng cột thứ tự `[2, 1, 3]`, tọa độ nhiều số lẻ, trạng thái `PendingAcceptance`, ưu tiên `NORMAL` | Khoảng cột render đúng thứ tự `1, 2, 3`; tọa độ đúng 5 chữ số thập phân qua helper chung; tiêu đề có `Ưu tiên: Bình thường` và dòng phụ có `·`; trạng thái chờ bay hiện `"Chưa bay"` và không còn chữ `"telemetry"`; `"Đang chờ tiếp nhận"` không dùng `text-sky-600`; mũi tên `→` bọc không tách lẻ cuối dòng. |

## 2. Test khóa được Bu duyệt supersede (C-07)

Chỉ supersede đúng các test khóa trực tiếp kiểm màn `MissionInspector` đã bị xóa (theo `DUYỆT C-07 FE-REQ-255`):

1. `src/app/features/missions/pages/mission-inspector/mission-inspector-219.spec.ts` (khóa tại `.claude/locked-tests.txt:197`) — **xóa cùng thư mục `mission-inspector/`**. Toàn bộ kiểm tra hạn xác nhận advisory và reload khi Accept 400/403/404/409 trên `MissionDetail` đã được giữ nguyên trong file khóa `src/app/features/missions/pages/mission-detail/mission-detail-219.spec.ts`.
2. `src/app/features/missions/pages/mission-detail/mission-detail-d28-state.spec.ts:7,100-116` (khóa tại `.claude/locked-tests.txt:188`) — **gỡ** `import { MissionInspector }` (dòng 7) và 1 test case `FR-002 blocks a stale Inspector postpone after changing from PendingAcceptance to Ready` (dòng 100–116) tạo đối tượng từ `MissionInspector.prototype`. Kiểm tra chặn postpone cũ của thành viên ở trạng thái `Ready` trên `MissionDetail` vẫn được giữ nguyên tại dòng 79–91 cùng file.

Không sửa bất kỳ file test khóa nào khác.
