# FE-REQ-227 — Thẩm định tư liệu trong chi tiết nhiệm vụ

**Status:** FROZEN · **Tier:** 2 · **Base:** FE spec/v3-scope @ f97b9c3 + WIP FE-REQ-225/226 đang có

- **FR-001:** Khi có quyền mở thẩm định tư liệu, hiển thị tab giữa “Xử lý dữ liệu” và “Kết quả thẩm định”; bỏ nút trùng ở header. Tái dùng cùng Workbench, qua route con lazy; giữ URL cũ tương thích, không import trực tiếp giữa hai feature.
- **FR-002:** Từ tệp đã lưu hoặc đã có mediaId trong lượt tải, mở tab và chọn đúng ảnh/video bằng mediaId trong URL. Back/reload giữ lựa chọn còn hợp lệ. ID không tồn tại hoặc không thuộc danh sách được quyền đọc phải báo rõ, không tự chọn nhầm tệp. Không dùng URL tệp, tên tệp hoặc ID tracking thay mediaId.
- **FR-003:** Analyst/SystemAdmin được chụp khung hình video và tạo khiếm khuyết thủ công kể cả khi AI Completed. Sau khi cắt, chọn đúng khung đã lưu để đánh dấu. Trên ảnh/khung hình cho vẽ một khung tùy chọn, chọn loại khiếm khuyết và neo Tower XOR Span; tái dùng helper vẽ hiện có và gửi boundingBox dạng chuỗi JSON theo DTO hiện tại, không vẽ/chèn khung giả. Khi chưa vẽ vẫn giữ luồng ghi nhận cũ. Không thay đổi kết quả AI gốc.
- **HC-01:** Inspector/Manager giữ quyền xem theo vùng/phân công, không cấp quyền ghi. Tôn trọng lỗi BE như nhiệm vụ hủy, media đã đánh dấu sạch và 401/403. Không đổi BE, cấu hình API deploy, trạng thái FE-REQ-226 hay contract. Không chạm test khóa hiện có. Giữ Initial bundle < 890 kB.
