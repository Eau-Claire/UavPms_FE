# FE-REQ-226 — Trạng thái phân tích AI của tư liệu nhiệm vụ

**Status:** FROZEN · **Tier:** 2 · **Baseline:** `62431f7` + WIP hiện hữu trên `spec/v3-scope`

- **FR-001:** Khi API chấp nhận upload, FE chỉ báo đã tải lên. Với từng tệp đã tải, dùng `aiProcessingStatus` từ GET `/inspections/mission/{missionId}` khớp theo ID hoặc sự kiện AI hiện có khớp tệp; không dùng `validationStatus` / `PendingReview` để suy ra phân tích xong.
- **FR-002:** FE phân biệt chờ, đang phân tích, hoàn tất, thất bại và bỏ qua. Trạng thái thiếu/không nhận diện được không được báo thành công. Chỉ báo hoàn tất lượt tải khi mọi tệp được theo dõi của lượt đều thực sự `Completed`; một lỗi hoặc lượt hỗn hợp không được báo thành công toàn lượt. Phản hồi chờ cũ không được làm lùi kết quả đã xác nhận.
- **FR-003:** Không diễn giải “0 kết quả” thành “AI không phát hiện” nếu chưa có bằng chứng kết quả AI hợp lệ cho đúng phạm vi; số kết quả hiện có không thay cho trạng thái AI.
- **FR-004:** Hiện “Đang tải lên” khi đang gửi tệp và “Đang chờ máy chủ xác nhận” khi trình duyệt đã gửi hết dữ liệu nhưng chưa có phản hồi HTTP cuối. Chỉ xác nhận đã nhận tệp sau phản hồi API thành công hợp lệ; sau đó hiển thị trạng thái AI thực tế theo FR-001/002. Nếu upload lỗi, timeout hoặc máy chủ từ chối, hiện lỗi ở bước upload, không chuyển thành AI đang chạy hoặc hoàn tất. Không mô phỏng phần trăm, không đặt thời gian chờ giả.
- **HC-01:** Giữ nguyên BE, môi trường/API deploy, upload, quyền, thẩm định thủ công và điều kiện Complete hiện có. Không đổi contract, không ghi dữ liệu live để test, không chỉnh test khóa cũ hay lấy các hunk WIP của FE-REQ-225.
