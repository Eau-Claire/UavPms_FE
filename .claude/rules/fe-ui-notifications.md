---
paths:
  - "src/app/features/notifications/**"
  - "src/app/shared/components/**"
  - "src/styles/**"
---

# Quy tắc Notification & Quiet Chrome UI (FE)

> Nguồn: `C-05`, `docs/contracts/realtime-events.md` §1, `docs/UI_DESIGN_TOKENS.md`.

1. Realtime thông báo chỉ qua SignalR `/hubs/notifications` (`NotificationReceived`). Dedupe theo `id` (dự phòng `type + referenceId + actorId`) trước khi bật toast — không bao giờ 2 popup cho 1 sự kiện.
2. Push lỗi/mất kết nối → fallback `GET /notifications` và `GET /notifications/unread-count`; không dùng `/notifications/history` (W-04).
3. Danh sách thông báo và mọi list mặc định mới nhất lên đầu (`DESC`).
4. Cấm chữ `"AI Review"` sau khi duyệt và cấm `"N/A"`; field thiếu hiển thị `—` hoặc `Thiếu dữ liệu`.
5. Thời gian hiển thị `dd/MM/yyyy HH:mm` `UTC+7` qua helper trong `src/app/shared/utils/`.
6. Quiet Chrome: bảng chỉ có thao tác `Chi tiết`; status là chữ màu ngữ nghĩa, không pill viền/nền; dùng token CSS có sẵn, không rải hex trong component (`UI_DESIGN_TOKENS.md` §2, §7).
7. Component dùng chung trong `src/app/shared/components/` không import `features/`.
