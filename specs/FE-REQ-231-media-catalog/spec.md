# FE-REQ-231 — Danh mục tư liệu và màn thẩm định theo tệp

**Status:** FROZEN · **Tier:** 2 · **Scope:** FE

- **FR-001:** Tab Thẩm định tư liệu của nhiệm vụ chỉ hiện danh mục; mặc định lưới có preview ảnh/khung hình, video có ký hiệu nếu không có ảnh xem trước. Có chế độ Bảng để duyệt nhiều tệp; giữ lọc Tất cả/Chờ thẩm định/Video/Ảnh/Khung hình. Không tải trình phát video cho từng thẻ.
- **FR-002:** Khi bấm Mở tư liệu, điều hướng sang màn riêng theo ID nhiệm vụ và tệp, không mở player bên dưới lưới. Nút về đưa lại tab danh mục, có thể tải lại và chia sẻ link đúng tệp.
- **FR-003:** Màn riêng tái sử dụng Workbench hiện có để xem ảnh/video, chụp khung, khoanh vùng và ghi khiếm khuyết thủ công (Analyst/SystemAdmin), kể cả video AI đã phân tích. Giữ link từng mã lỗi tới chi tiết thẩm định.
- **HC-01:** Giữ quyền xem/ghi hiện hành và luồng bản nháp một khung, refresh URL đã ký, lỗi API rõ ràng, dữ liệu Khoảng cột theo nhiệm vụ. Không sửa BE/contract, không gửi lượt ghi lên live.
- **HC-02:** Các URL FE cũ vẫn mở đúng tư liệu; đường vào danh mục mặc định không tự mở tệp đầu. Không sửa assertion khóa; test tương thích URL cũ và danh mục mới riêng.
