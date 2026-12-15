# Acceptance — FE-REQ-227

**Status:** FROZEN · **Approved by:** Human Owner Bu, 2026-12-12

| Mục | Kiểm thử |
| --- | --- |
| FR-001 | Đúng thứ tự tab, không lặp nút header, Workbench không lặp tiêu đề trang, link cũ vẫn mở được; role bị chặn không mount Workbench. |
| FR-002 | Có từ hai tệp, bấm tệp thứ hai (ảnh và video) mở đúng mediaId; tải lại/Back, tệp thiếu ID và ID sai phạm vi. |
| FR-003 | Video Completed của Analyst/Admin: chụp frame, chọn đúng frame API trả, vẽ box đúng theo ảnh hiển thị và lưu đúng loại/tài sản; ảnh gốc cũng tạo thủ công; giữ luồng không vẽ; lỗi API không báo đã lưu. |
| HC-01 | Inspector/Manager chỉ xem, không gọi write; giữ 401/403/409 và signed-media refresh; không gọi API ghi trên live khi kiểm chứng. |

Thêm test riêng; không sửa assertion khóa FE-205/224/226. Kiểm test mục tiêu, lint, build và bố cục trong màn nhiệm vụ. Nếu contract deploy không khớp boundingBox thì báo, không tạo API mới.
