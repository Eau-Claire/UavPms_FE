# FE-REQ-219 — Acceptance (Gate 5)

- **Status:** FROZEN
- **Approved by / date:** Human Owner, 2026-12-10 (Q1–Q4 và bảng supersede C-07; baseline `6cdd691`)
- **Yêu cầu trước TEST:** Chốt Q1–Q4; RED đúng hành vi, tách test/spec/lock khỏi code 208/219, không thay assertion ngoài các điểm Human Owner duyệt.

| ID | Given / When / Then | Kiểm tra dự kiến |
|---|---|---|
| FR-001 / FR-002 | Với cả 5 role, mở Dashboard: đúng một shell, bốn tầng, 4 KPI, 2 chart, nav và CTA đúng quyền; nhãn/số và màu đúng nghĩa giữa các role. | Vitest shell + Playwright visual |
| FR-003 | Tab có 0, 1, >5 bản ghi, hoặc lỗi: chỉ một panel, tối đa 5 dòng/6 cột; đúng X/N hoặc rỗng thật, bàn phím và query đích; không một bản ghi lịch sử ngoài Audit. | Vitest shell/role + Chrome |
| FR-004 / HC-01 | Manager All có dữ liệu từ hai vùng và scope chỉ một: toàn bộ KPI/chart/tab chỉ tính vùng được gán; khi chuyển scope, huỷ kết quả cũ. Admin thấy cả vùng hợp lệ; audit chưa tải trước chọn và Manager không gọi/không thấy; diff an toàn, ẩn RefreshTokens. | Vitest data access và UI |
| FR-004 | MF01 Ready còn hạn, chưa dùng mới vào hàng; list nhiệm vụ thiếu team không được đoán; nhiệm vụ quá giờ nhưng đã check-in không coi trễ. Khẩn đã có phiếu (kể cả phiếu đã đóng) không vào “chưa lập phiếu”; không hiển thị tỷ lệ đợt hoặc tổng theo vùng từ nguồn thiếu. | Vitest metrics/HTTP |
| FR-005 | Ca qua nửa đêm UTC+7; chỉ tính xác nhận/Check-in của Inspector được giao, không tính đồng đội; kết quả media 200 mảng rỗng quanh cohort đang thực hiện khác 403/500; trạng thái UAV lấy đúng ID, không bịa pin/bán kính, không mission hoàn tất cũ. | Vitest Inspector + visual |
| FR-006 | Analyst có chờ xác nhận, defect khẩn, tư liệu chưa duyệt, báo lỗi; chỉ đưa item chịu trách nhiệm vào queue, không trùng ID cùng loại. Tập AI và phần mẫu số không có kết quả/timestamp: không bịa độ chính xác, ngày duyệt hoặc phần trăm. | Vitest Analyst + visual |
| FR-007 | Phiếu đã gán có hạn -1ms, 0, +48h, +48h+1ms, thiếu ngày, thuộc Technician khác, bị đóng/hủy: lọc cohort, đúng biên, `—` khi thiếu hạn; xếp đúng khẩn/quá hạn; không suy yêu cầu bổ sung từ text. | Vitest Technician + visual |
| FR-008 / HC-02 | HTTP 401/403/404/500, mất mạng, sai shape/pagination hoặc thiếu field; kể cả refresh sau lần thành công: giữ cấu trúc, lỗi thật + Thử lại, không hiện 0/empty giả; scope cũ không được render. | Vitest hồi quy/HTTP |
| HC-03 / FR-009 | Chạy `CI=true npm run verify:all`, `npm run verify:harness`, Initial <890 kB, contract byte-identical, không dependency mới. Local `ng serve` với fixture biệt lập, không VPS. Chụp và mở từng ảnh 5 vai trò × 2 viewport (10 ảnh), so 4 tầng, kích thước KPI/chart, chữ số, tab, bảng/CTA, cảnh báo và không tràn ngang; sửa và chụp lại nếu lệch. | Build + Chrome screenshots lưu ngoài Git, kèm ma trận PASS theo role/viewport; chưa chạy trong PLAN |

## C-07 — Test khóa cần xin supersede đúng phạm vi

| Test khóa | Kỳ vọng cũ xung đột cần được duyệt | Giữ hoặc chuyển nguyên ý sang kiểm thử tương đương |
|---|---|---|
| `operations-dashboard-218.spec.ts` | Selector/chỗ đặt KPI tiến độ 91% chuyển vào biểu đồ; cập nhật cách kích hoạt audit và lỗi tương ứng shell. Nếu chart đổi sang từng đợt thì giữ weighted-cohort assertion ở helper test, không kiểm 91% ở từng đợt. | Đọc đủ phân trang, bỏ Draft, đúng cân nặng mẫu số, lỗi hiện —/Thử lại, Manager scope trực tiếp, Audit lazy/Admin-only, GET không gửi regionId. |
| `analyst-home-218.spec.ts` | KPI tổng pending, KPI bác bỏ và preview tất cả pending không còn slot cũ; chuyển sang chart/metrics và tab khẩn; fixture phân nguồn AI nếu chốt Q1. | Paged cohort đầy đủ, ưu tiên khẩn, Confirmed+Resolved trên tổng đã thẩm định, không FPR/precision, lỗi refresh/kết quả rỗng không thành 0. |
| `inspector-home-218.spec.ts` | Chuyển selector tuần/queue; ô KPI tiến độ cột và UAV chính cũ không còn nguyên dạng. Giữ kiểm thử phân biệt tower states ở helper nếu không còn chỗ trên dashboard. | UTC+7, chỉ xác nhận của mình, lookup đúng UAV/media trong cohort được quyền, lỗi metadata `—` và Thử lại. |
| `technician-home-218.spec.ts` | KPI emergency/mean-close chuyển hoặc bỏ khỏi dashboard; bucket tuổi theo giờ cũ và link hàng đợi đổi theo tab mới; đổi biên 24 → 48h chỉ khi Q2 duyệt. | Phiếu assigned-only, thực sự khẩn, phân thứ tự/quá hạn, không biến lỗi tải thành 0; không xóa assertions không xung đột. |
| `dashboard-tabs-208.spec.ts` | Danh sách tab/nhãn mặc định Analyst/Inspector/Admin; bỏ kỳ vọng mở nhiệm vụ Completed và bảng lịch sử; đổi mẫu expected cho việc còn mở/CTA. | Một card, đúng một panel, class tab gạch chân chuẩn/không nút hộp, link thật, Audit lazy/Admin-only và Manager không thấy. |

Các bài kiểm tra vùng/lỗi/RBAC khác của FE-218 và FE-208 giữ nguyên; nếu phát hiện thêm test khóa xung đột thì dừng xin duyệt bổ sung. Không sửa fixture/selector/test trong PLAN.
