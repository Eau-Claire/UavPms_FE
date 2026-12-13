# Trace Complete, SignalR và AI upload trên FE main

- FE base: `a1fa82b` (trước mọi thay đổi mới của lượt trace).
- BE contract D-40: `661d265`.
- Phạm vi: đọc code và test; các đường đi chưa ghi UAT được đánh dấu riêng.
- Các tài liệu `docs/flows/FE_MAIN_FLOWS.md`, `FE_REALTIME.md` và `FE_AI_UPLOAD_FLOW.md` đang ở checkout `D:/UavPms_FEE` có WIP. Số dòng và các ca FE-REQ-226 trong đó chưa được xác minh trên base này.

## Complete trên Mission Detail

| Bước | Code trên base | Kiểm chứng hiện có |
| --- | --- | --- |
| Quyền và điều kiện tư liệu | `mission-detail.ts:544`, `:957`; `mission-access.ts:50` | `mission-detail.spec.ts:1574`, `:1603` |
| POST Complete, khóa gửi lặp, toast và GET lại | `mission-detail.ts:2793-2836`, `:4195-4216` | `mission-detail.spec.ts:1704-1736` kiểm POST một lần, dừng telemetry và đọc thời gian từ BE |
| Event `COMPLETED` đến từ SignalR | `mission-detail.ts:1328-1336`, `:3802`, `:3940-3962` | Chưa tìm thấy test Detail phát `COMPLETED` trực tiếp |

Hai ca chưa có test trực tiếp là POST thành công nhưng GET lại lỗi, và POST Complete trùng thời điểm event `COMPLETED`. Cả handler POST và handler event đều gọi `reloadMission`, nên cần đo thứ tự phản hồi và số GET trước khi quyết định gộp request. Việc gộp request sẽ thay đổi hành vi và cần acceptance riêng.

## Vòng đời SignalR

`notifications-realtime.ts:199-233` theo dõi nhóm nhiệm vụ; `:310-357` khởi tạo kết nối rồi join lại và phát resync; `:366-410` xử lý restart/disconnect; `:464-469` đọc token phiên; `:727-738` xử lý reconnect/close. `mission-detail.ts:1389-1405` rời nhóm khi hủy màn và join sau GET; `:1328-1336` nhận event và resync. Có test reconnect ở `notifications-store.spec.ts:159` và GET khi resync ở `mission-detail.spec.ts:2408`. Chưa tìm thấy test Detail nhận `COMPLETED` hoặc test trọn vòng disconnect/restart trên browser.

## AI upload

`mission-detail.ts:2206-2350` upload tuần tự qua `MissionsApi`; `missions-api.ts:472` gọi `POST /missions/{id}/media`. HTTP receipt chỉ xác nhận media đã nhận và chuyển UI sang chờ. `notifications-realtime.ts:487` chuẩn hóa `AiAnalysisStatusChanged`; `mission-detail.ts:3705-3754` khớp `mediaId`/`requestId`, còn `:3757-3794` suy ra phase hiển thị. Khi Completed, FE GET lại detections và trạng thái review. Contract có route tại `api-index.md:121` và event tại `realtime-events.md:32`. Test FE-REQ-226 được mô tả trong tài liệu WIP chưa có trên `main` này. Chuỗi Gateway → Operations → MinIO → RabbitMQ → AI worker → Notification SignalR → FE chưa có UAT được xác minh trên base này.

## Thứ tự slice

1. Complete: thêm test bảo vệ GET lỗi và POST/event giao nhau, sau đó chỉ tách đoạn điều phối Complete/tải lại nếu không đổi hành vi. Nếu muốn gộp GET, phải chốt kỳ vọng mới trước.
2. SignalR: trace/test join, leave, reconnect và resync trong slice riêng; giữ nguyên event contract và group membership.
3. AI upload: test receipt, correlation, failure và refresh từ GET trước khi tách code. Kiểm toàn chuỗi trên stack AI thật trước khi chốt slice có thay đổi lifecycle.
