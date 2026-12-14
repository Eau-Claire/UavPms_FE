# FE-REQ-229 — Đồng bộ phiếu bảo trì sau thẩm định nhiệm vụ

**Status:** FROZEN · **Tier:** 2 · **Baseline:** spec/v3-scope @ e49c8c8 + WIP hiện có

- **FR-001:** Sau API xác nhận/tạo khiếm khuyết thành công trong luồng truy cập từ nhiệm vụ (kể cả lưu khung nháp đã duyệt ở FE-REQ-228), trang nhiệm vụ phải đọc lại kết quả thẩm định và GET /missions/{id}/maintenance-tasks cho đúng nhiệm vụ ngay, không cần bấm lại tab hay phụ thuộc SignalR. Nếu user đang ở màn riêng, đồng bộ khi quay về nhiệm vụ. Giữ cập nhật SignalR cho phiên khác, chỉ dùng response GET để cập nhật danh sách/số tab, không suy diễn từ số khiếm khuyết và không POST tạo phiếu lần nữa.
- **FR-002:** Khi đang tải hoặc tải lỗi, hiển thị trạng thái tải/lỗi và nút Thử lại phù hợp; không hiện rỗng giả hoặc báo đã tạo phiếu khi chưa đọc được. Cập nhật sai ID nhiệm vụ, lỗi phản hồi duyệt, phản hồi GET cũ về muộn không được ghi đè dữ liệu mới.
- **FR-003:** Trong tab Bảo trì, dùng “Phiếu bảo trì” thay tên kỹ thuật cũ, trạng thái và ưu tiên chữ màu đúng EVN v3. Chỉ hiển thị trường DTO thực sự hữu ích. Nếu thiếu vị trí/người xử lý thì nêu đúng chưa có thông tin; với phiếu Mở chưa giao không diễn giải tên khu vực thành kỹ thuật viên. Không lộ nhãn AI (nhãn foreign_object, ...). Bỏ nhãn “Biện pháp” nếu dữ liệu chỉ là mô tả danh mục. Giữ ghi chú người dùng hợp lệ và một link “Mở phiếu bảo trì” theo quyền.
- **HC-01:** Không đổi quyền, contract/BE, cách tạo phiếu, môi trường API hay hồ sơ thật. Không sửa test khóa; không hút WIP từ các slice khác. Giữ bundle < 890 kB.

- **FR-004 (Owner bổ sung khi duyệt):** Chi tiết phiếu hiển thị Cột điện với towerId/tower.towerCode, hoặc Khoảng cột với spanId/span.spanCode của API. Nếu thiếu neo/mã thì báo thiếu dữ liệu, không mặc định Cột điện, không tự dựng từ mã lỗi hay UUID.
