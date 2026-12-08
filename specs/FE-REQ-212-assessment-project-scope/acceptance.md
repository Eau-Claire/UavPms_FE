# [FE-REQ-212-assessment-project-scope] Acceptance

- **Approved By / Date**: Human Owner / 2026-12-08
- **Test đích**: `src/app/features/pre-mission/pages/assessment-create/assessment-create.spec.ts`

| Mã | Given / When / Then | Trạng thái |
|---|---|---|
| FR-001 | Mở trang tạo, API trả nhiều đợt Active khác vùng và có phân trang → nhìn thấy mã, tên, khu vực của các đợt, không có dropdown chọn Khu vực. | RED → GREEN |
| FR-002 | Chọn đợt → hiện Khu vực và khoảng ngày chỉ đọc. Đổi sang đợt khác cùng khu vực → bỏ lựa chọn cũ và tải phạm vi mới. | RED → GREEN |
| FR-003 | Hai cột cùng đường dây nhưng chỉ một cột thuộc đợt → danh sách, map, chọn theo đường dây, từng cột và prefill chỉ sử dụng cột thuộc đợt. Phạm vi rỗng hiển thị trạng thái rỗng. | RED → GREEN |
| FR-004 | Chọn đợt và cột hợp lệ → payload gồm projectId, regionId suy ra, towerIds. Khi còn tải hoặc lỗi phạm vi → không submit. Lỗi 400/401/403/404/409/500 được xử lý qua thông báo hoặc auth flow hiện hành. | RED → GREEN |
| HC-01..02 | Hồi quy tạo/re-evaluate giữ contract, phạm vi không vượt quyền và bản đồ giữ local-only. | Vitest + policy + arch + lint + build |
