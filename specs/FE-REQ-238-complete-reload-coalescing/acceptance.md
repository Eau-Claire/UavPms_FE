# Acceptance — FE-REQ-238

Approved by Human Owner Bu on 2026-12-13 with `DUYỆT FROZEN FE-REQ-238`.

- [ ] POST Complete → GET đang chờ → event `COMPLETED` đúng Mission: chỉ một GET `/missions/{id}`.
- [ ] Event `COMPLETED` → GET đang chờ → POST Complete thành công: chỉ một GET, giữ chặn gửi lại và toast thành công sau POST.
- [ ] Trong cả hai thứ tự, GET lỗi hiện đúng thông báo đọc lại sau Complete; retry sau lỗi tạo GET mới.
- [ ] Event Mission khác không dùng chung GET của Mission đang xem.
- [ ] GET đã kết thúc thì resync/event mới có thể đọc BE lần nữa; không giữ cache trạng thái cũ.
- [ ] `401/403`, telemetry, quyền Complete và test khóa D-27 còn đạt.
- [ ] Targeted FE test, `verify:all`, JUDGE độc lập và UAT đúng scope.
