# [FE-REQ-213-assessment-time-window] Acceptance

- **Approved By / Date**: Human Owner / 2026-12-08
- **Test đích**: `assessment-create.spec.ts`, `assessment-create.acceptance.spec.ts`

| Mã | Given / When / Then | Trạng thái |
|---|---|---|
| FR-001 | Mở trang tạo/sửa → hai input ngày vẫn giữ định dạng, có hai input giờ gắn label và sửa được. Tạo mới tự điền ngày/giờ, không hiện dòng giải thích gợi ý. | RED → GREEN |
| FR-002 | 09:20 VN → 10:00–12:00. 16:20 → 16:50–18:50. 22:15 → 22:45–23:30. Khởi tạo lúc 23:00 → ngày mai 08:00–17:00 theo Q1. Chọn ngày tương lai → 08:00–17:00. | RED → GREEN |
| FR-003, HC-01 | Nhập 00:30 ngày 10/12 tại VN → payload 17:30Z ngày 09/12. Khi sửa, cùng mốc UTC hiện lại 10/12 00:30. Test cả `create`, `reEvaluate` và bảo toàn mốc UTC không chỉnh sửa. | RED → GREEN |
| FR-004 | Kết thúc bằng/trước bắt đầu, bằng/trước hiện tại hoặc nằm ngoài biên của Đợt kiểm tra → báo lỗi tương ứng và không lưu. Khoảng hợp lệ nằm đúng biên được chấp nhận, các ràng buộc 7 ngày vẫn được kiểm. | RED → GREEN |
| HC-02 | Lỗi 401/403/404/500 khi lấy chi tiết đợt hoặc lưu vẫn theo xử lý auth/thông báo hiện có, không ra trạng thái thành công. Hai file test ghi lý do sửa assertions ngày-only trong lockfile ở pha RED. | RED → GREEN |
