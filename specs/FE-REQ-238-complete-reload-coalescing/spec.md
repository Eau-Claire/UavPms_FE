# FE-REQ-238 — Gộp GET nhiệm vụ khi Complete trùng event

- Status: FROZEN — Human Owner Bu duyệt `DUYỆT FROZEN FE-REQ-238` ngày 2026-12-13.
- Risk Tier: Tier 1 — SignalR và trạng thái Mission.
- Owner direction: Bu yêu cầu “gộp thành một lần đọc từ BE” sau trace Complete ngày 2026-12-13.
- Baseline FE: `40bf689`; BE contract: `661d265`.

## FR-001 — Một GET đang chạy cho cùng nhiệm vụ

Khi POST Complete thành công và event `COMPLETED` của đúng Mission đến trong lúc GET `/missions/{id}` đang chờ, FE dùng chung GET đang chạy. Quy tắc áp dụng cho cả hai thứ tự đến. Sau khi GET kết thúc hoặc lỗi, một yêu cầu tải lại mới vẫn được phép. Event của Mission khác không tham gia.

## FR-002 — Lỗi đọc lại không mất ngữ cảnh Complete

Nếu event bắt đầu GET trước và POST Complete thành công trong lúc GET đó chờ, sau đó GET lỗi, FE vẫn hiển thị thông báo “Đã hoàn thành nhiệm vụ, nhưng chưa tải lại được dữ liệu…”. Không tự đặt `Completed` từ POST; giữ chặn gửi lại và dừng telemetry theo hành vi D-27. Lỗi `401/403` vẫn hiện trạng thái tải nhiệm vụ không có quyền.

## HC-01 — Phạm vi

Không đổi REST, event payload, quyền, điều kiện tư liệu, toast thành công, logic Start/Suspend/Cancel, MQTT hoặc xử lý AI. Chỉ gộp GET đang đồng thời cho cùng Mission; GET tuần tự sau khi request trước kết thúc vẫn chạy lại BE.
