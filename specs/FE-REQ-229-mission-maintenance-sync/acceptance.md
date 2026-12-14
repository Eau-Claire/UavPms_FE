# Acceptance — FE-REQ-229

**Status:** FROZEN · **Approved by:** Human Owner Bu, 2026-12-12

- Xác nhận khiếm khuyết từ kết quả thẩm định hoặc tạo từ khung: không có sự kiện SignalR, trang vẫn tự GET đúng nhiệm vụ; chỉ response có phiếu làm số Bảo trì tăng. Quay về từ màn duyệt riêng thấy số hiện hành.
- Reject/capture-only/mark-clean hoặc write lỗi không giả tạo phiếu. GET lỗi báo rõ; GET trả rỗng chỉ hiện “Chưa có phiếu bảo trì”. Request cũ về sau không ghi đè.
- Fixture OPEN, chưa giao, mô tả có “(nhãn foreign_object)”: không hiện nhãn kỹ thuật, không gọi mô tả AI là “Biện pháp”; trạng thái, ưu tiên và link đúng quyền ở desktop/mobile. Kiểm không xóa nội dung mô tả hợp lệ.
- Thêm test riêng; giữ test khóa 205/227/228, commit RED có chọn lọc theo phase gate và verify FE. Không ghi live.

- Chi tiết phiếu neo cột hiện Cột điện và mã/link cột; neo khoảng hiện Khoảng cột và mã khoảng; không neo hiện Vị trí — Chưa có thông tin.
