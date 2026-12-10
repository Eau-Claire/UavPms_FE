# [FE-REQ-208-asset-deactivation-and-audit-ux] Acceptance (Gate 5)

- **Status:** FROZEN
- **Approved by/date:** Human Owner, 2026-12-10 (Q1–Q4 và mục 5)
- **Execution:** Sau khi duyệt: FROZEN → targeted Vitest RED đúng hành vi → khóa file mới theo phase gate → CODE → VERIFY. Không sửa test khóa cũ ngoài duyệt riêng. Tất cả dưới đây chưa chạy lúc PLAN.

| ID | Given / When / Then | Test dự kiến |
|---|---|---|
| FR-001 | Danh sách mặc định không gọi includeInactive=true; từ trang sau bật lọc thì về trang 1, giữ vùng/search, thấy cả hai nhóm. Tắt chỉ thấy hoạt động. UAV Maintenance/Lost không bị gộp thành Unavailable. | asset-deactivation-list.spec.ts và HTTP tests |
| FR-002 | Sau khi ngừng, mở đúng deep link vẫn xem 200; tab cột/khoảng cột lọc độc lập, phân trang đúng, reorder vẫn chỉ dùng cột active; 404 ngoài vùng không quay về list với success. | asset-deactivation-detail.spec.ts / browser smoke |
| FR-003 | Xác nhận ở ba trang: đúng PUT và cả hai trạng thái, payload đầy đủ đúng từng DTO, UAV chỉ gửi operationalStatus, không PATCH/DELETE; hủy dialog không phát request. Manager trực tiếp và SystemAdmin thấy thao tác, ba role còn lại không thấy. | asset-deactivation-api.spec.ts + detail |
| FR-004 | PUT 409 giữ trạng thái, ba mã có thông báo riêng; đổi vùng tuyến còn cột giữ LINE_HAS_TOWERS; lỗi 401/403/404/500 và network không biến thành success. | detail + business-error-messages tests |
| FR-005 | Sau khi xem quản trị với includeInactive=true, tải GIS, tạo đợt và MF01 không truyền tùy chọn sang picker; cột/tuyến/khoảng cột đã ngừng không xuất hiện trong lựa chọn mới; dữ liệu lịch sử vẫn đọc được. | Regression các suite GIS/project/MF01 + smoke local |
| FR-006 | Dashboard và viewer dịch action/object mới/cũ nhất quán, mã lạ không lọt ra, filter gửi enum gốc; chỉ SystemAdmin gọi GET; Dashboard ẩn RefreshTokens và link đúng, lỗi tải có trạng thái thật. | audit-presentation-208.spec.ts + Dashboard/viewer integration |
| FR-007 | Dùng payload nghiệp vụ/EF có đủ dữ liệu cấp mã thật và Active → Cancelled; Confirmed đúng “Đã xác nhận”. Pascal/camel; thiếu một đầu, JSON sai, status lạ, dữ liệu nhạy cảm và lý do không an toàn đều không leak. Drawer/CSV theo Q3. | audit-presentation-208.spec.ts + viewer |
| FR-008 | Cùng recordId/table trong đúng 2s: giữ một dòng nghiệp vụ, bù field thiếu, giữ field nghiệp vụ khi xung đột. >2s, khác đối tượng/actor, thiếu timestamp, hai nghiệp vụ hoặc khác trang: không gộp. Không đổi tổng BE. | audit-presentation-208.spec.ts |
| FR-009 | SystemAdmin/Analyst/Inspector chỉ có một thẻ danh sách với đúng 2/3/3 tab theo thứ tự, mặc định mở tab đầu tiên (Inspector có thể mở tab đầu tiên có dữ liệu); bấm/chuyển bằng bàn phím đúng bảng; trạng thái tải/lỗi vẫn rõ, link .app-btn-action còn nguyên, role khác không gọi audit. | dashboard-tabs-208.spec.ts + smoke |
| HC-01–04 | So SHA-256 contract, xem diff khóa, kiểm tra EVN labels/filter trên desktop/màn hẹp, không có payload thật trong log/artifact; chạy CI=true npm run verify:all và npm run verify:harness. Initial total < 890 kB. | QA + static gates |

**Test inventory:** khóa trực tiếp: tower-list-region-query.spec.ts, drone-management-api.spec.ts, operations-dashboard-218.spec.ts và regressions GIS/project/pre-mission ghi trong locked-tests.txt; khóa theo convention: drone-detail.acceptance.spec.ts. Không đụng e2e/full-system-audit.spec.ts. Test cũ chưa khóa cần chỉnh tối thiểu theo Q4 và baseline filter Q1; audit-api.spec.ts, audit-log-viewer.spec.ts giữ kiểm tra phân trang/filter/lỗi đang có.
