# Acceptance Criteria — FE-REQ-257

- **Status**: `FROZEN`
- **Approved By / Date**: Human Owner Bu — 2026-12-19 (`DUYỆT FROZEN FE-REQ-257`)

| FR | Given / When / Then | Test RED |
|---|---|---|
| **FR-001** | Given item có `spanCode`; Then thẻ `/ai-review` hiện `Khoảng cột: <spanCode>`. Given không có cả cột lẫn khoảng cột; Then hiện `Tài sản: —`. | `fe-req-257-a-*.spec.ts` |
| **FR-002** | Given mở `/ai-review/:id`; Then `<h1>` chứa tên lỗi + `"Chờ thẩm định"` + `"Khẩn cấp"` (chữ màu ngữ nghĩa, không pill); khối bên phải không lặp trạng thái, bắt đầu từ `"Mã sự cố"`. | `fe-req-257-a-*.spec.ts` |
| **FR-003** | Given 2 nhiệm vụ, 1 trả `403`; Then `AnalystHome` vẫn hiện tư liệu nhiệm vụ còn lại + dòng lỗi có mã `403`. Given lỗi toàn bộ; Then hiện thông báo lỗi có chi tiết từ `describeHttpError`. | `fe-req-257-b-*.spec.ts` |
| **FR-004** | Given `maintenance-detail`; Then 2 option là `"Cắt điện để thi công"` (`value="PowerCut"`) và `"Thi công hotline (không cắt điện)"` (`value="Hotline"`), placeholder `"Chọn hình thức thi công"`, có dòng gợi ý. | `fe-req-257-d-*.spec.ts` |
| **FR-005** | Given modal đại diện (`Gửi nghiệm thu`, `Thêm người dùng`, ...); Then không còn nút đóng ở góc header; footer có nút `"Đóng"` / `"Hủy bỏ"`. | `fe-req-257-d-*.spec.ts` |
| **FR-006** | Given thành viên chưa xác nhận mở `/missions/:id`; Then có đúng 1 nút `"Xác nhận nhận nhiệm vụ"` và 1 nút `"Báo bận / Yêu cầu hoãn"` trên trang; không còn `"Báo hoãn phân công"`. | `fe-req-257-c-*.spec.ts` |
