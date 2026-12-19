# Acceptance Criteria — FE-REQ-256

- **Status**: `FROZEN`
- **Approved By**: Human Owner (Bu)
- **Approved Date**: 2026-12-19

## 1. Test Mapping (RED-locked)

File test RED: `src/app/features/analyst-review/pages/detection-review/fe-req-256-ui-visual-and-roles.spec.ts`

| ID | FR / HC | Kịch bản kiểm chứng |
|---|---|---|
| AC-01 | FR-001 | Thẻ tư liệu (catalog grid): không hiển thị `"0 giây"` hoặc `"0 khiếm khuyết"`; ảnh/video không có khiếm khuyết hiển thị `"Chưa có khiếm khuyết"`; ảnh/video có 2 khiếm khuyết hiển thị `"2 khiếm khuyết"`; khung hình chụp từ video ở `9.4s` có 2 khiếm khuyết hiển thị `"00:09 · 2 khiếm khuyết"`; khung hình ở `0s` không có khiếm khuyết hiển thị `"00:00 · Chưa có khiếm khuyết"`. |
| AC-02 | FR-001 | Style thẻ tư liệu: `.media-catalog-card` là flex column `height: 100%`, `.media-catalog-body` flex column `flex: 1`, link `.app-btn-action` có `margin-top: auto` và `padding-left: 0` để ghim đáy thẻ và thẳng lề trái `0px`. |
| AC-03 | FR-002 | Helper dùng chung `formatMediaTimestamp` trong `src/app/shared/utils/`: `0 → '00:00'`, `8.835688 → '00:08'`, `125 → '02:05'`, `null/undefined/NaN/-1 → '—'`. |
| AC-04 | FR-002 | Panel thẩm định `MissionMediaReview`: khung hình ở `8.835688s` với `aiProcessingStatus: 'Skipped'` không còn `"8.835688"`, hiển thị `"00:08"` ở cả panel `"Thời điểm"` và nhãn thumbnail; hiển thị `"Chụp thủ công"` thay cho `"Không phân tích AI"`; khi mở biểu mẫu tạo khiếm khuyết thủ công hiển thị đúng 1 câu D8 `"Kéo trên ảnh để khoanh vùng lỗi. Lưu sẽ tạo phiếu bảo trì."` và không còn 2 câu cũ; CSS `dd` dùng `var(--color-text-primary)` thay vì `var(--color-brand-primary)`. |
| AC-05 | FR-002 | Tư liệu thường (không phải khung hình chụp tay) có `aiProcessingStatus: 'Queued'` / `'Failed'` vẫn giữ nguyên nhãn trạng thái AI hiện có (`"Chờ phân tích AI"`, `"AI thất bại"`). |
| AC-06 | FR-003 | Modal Thêm người dùng (`UserManagement`): không còn 3 đoạn chữ thừa (`"Điền thông tin tài khoản người dùng mới trong hệ thống UAV-PMS"`, `"(An toàn & Đạt chuẩn)"`, `"Tài khoản được cấu hình tự động xác thực email để tránh lỗi đăng nhập."`); nhãn mật khẩu còn `"Mật khẩu khởi tạo"`; phần tử mật khẩu không dùng font monospace và không mang class mono. |
| AC-07 | FR-004 | Map vai trò dùng chung: `SystemAdmin → "Quản trị hệ thống"`, `Manager → "Quản lý vận hành"`, `Inspector → "Kiểm tra viên"`, `Analyst → "Chuyên viên phân tích"`, `Technician → "Kỹ thuật viên"`. Màn `UserManagement` (bảng, bộ lọc, modal) hiển thị `"Kiểm tra viên"` và không còn chuỗi `"Phi công"`. |

## 2. Xung đột test khóa (C-07)

- Không có. Quyết định của Human Owner (Bu, 2026-12-19): giữ `"Quản lý vận hành"` cho `Manager` nên `assessment-workspace.acceptance.spec.ts` không bị ảnh hưởng.
