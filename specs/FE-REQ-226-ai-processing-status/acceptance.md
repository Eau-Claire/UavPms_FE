# Acceptance — FE-REQ-226

**Status:** FROZEN · **Approved by:** Human Owner Bu, 2026-12-12

| Mục | Kiểm thử |
| --- | --- |
| FR-001 | Tệp `PendingReview + Failed`: upload đã nhận, AI hiện lỗi, không báo phân tích xong. `PendingReview + Completed`: hiện hoàn tất sau khi nhận đúng kết quả tệp. |
| FR-002 | Queued/Processing, Failed, Skipped, trạng thái thiếu và lượt hỗn hợp không hiện thành công toàn lượt. Kết quả chờ đến muộn không ghi đè trạng thái kết thúc. |
| FR-003 | Không có kết quả và run chưa hoàn tất: không kết luận AI không phát hiện. Không lẫn số toàn nhiệm vụ với kết quả của lượt tải. |
| FR-004 | Giữ HTTP response pending sau sự kiện upload 100%: UI vẫn chờ xác nhận. Khi API nhận tệp, chuyển sang trạng thái thật; nếu HTTP lỗi, timeout hoặc response báo thất bại, hiện lỗi upload và không báo AI đang phân tích/đã xong. |
| HC-01 | Kiểm hồi quy tệp AI lỗi nhưng đã được Analyst thẩm định, giữ luồng hiện tại; giữ nguyên test đã khóa. |

Thêm bộ test hồi quy riêng cho mission-detail, xác nhận RED trước CODE, chạy test mục tiêu và kiểm chứng FE theo phase gate. Browser live nếu cần chỉ đọc; không tự upload.
