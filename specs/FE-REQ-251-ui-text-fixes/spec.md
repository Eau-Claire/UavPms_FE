# FE-REQ-251 — Sửa chữ & thông báo theo UI-TEXT-AUDIT

- **Status**: `FROZEN` (chỉ thị Human Owner Bu 2026-12-19 — GOAL tự chạy, chỉ dừng khi phải sửa test khóa)
- **Tier**: `Tier 3` (UI text & error-display fixes, chỉ FE; không đổi BE, route, RBAC)
- **Nguồn**: `D:\UavPms_FEE-worktrees\_audit\ui-text-2026-12-19\pilot-rerun\REPORT-FINDINGS.md` & chỉ thị `FE-REQ-251-goal.md`

## 1. Yêu cầu chức năng (FR — EARS)

- **FR-001 (Thiết bị đăng nhập — hết nuốt lỗi, C-03)**: Khi `GET` thiết bị đăng nhập tại `/account/settings` tab `"Thiết bị đăng nhập"` thất bại (`404`/`403`/`5xx`/mạng), hệ thống phải hiển thị trạng thái lỗi kèm nút `"Thử lại"` và **không** được hiển thị `"Chưa có dữ liệu thiết bị đăng nhập"`. Chỉ khi `GET` thành công và trả mảng rỗng mới hiển thị `"Chưa có dữ liệu thiết bị đăng nhập"`.
- **FR-002 (Thống nhất thuật ngữ "Khiếm khuyết")**: Mọi chữ hiển thị `"Khuyết tật"` / `"khuyết tật"` trong `src/app/**` (trừ code chết `features/ai-analysis/pages/standalone-upload/**`) phải được đổi thành `"Khiếm khuyết"` / `"khiếm khuyết"`, giữ nguyên hoa/thường đầu câu. Không đổi tên biến, key, enum, route, hoặc tên trường API.
- **FR-003 (Mã báo cáo / mã nguồn `/reports` không bị cắt "…")**: Cột mã báo cáo và mã nguồn tại `/reports` phải cho phép xuống dòng (`overflow-wrap: anywhere`) thay vì cắt dấu rút gọn; giữ nguyên link mã báo cáo và tiêu đề cột `"Mã báo cáo"`.
- **FR-004 (Form tạo đánh giá trước bay — bỏ role tiếng Anh trong ngoặc)**: Nhãn định mức nhân sự phải hiển thị `"Phi công"`, `"Chuyên viên phân tích"`, `"Kỹ thuật viên"` (bỏ `(Inspector)`, `(Analyst)`, `(Technician)`). Giữ nguyên giá trị role gửi BE.
- **FR-005 (`/gis` lỗi tải hạ tầng — chỉ hiện 1 chỗ)**: Khi tải hạ tầng `/gis` thất bại, chỉ hiển thị lỗi trên bản đồ (`role="alert"`, kèm nút `"Thử lại"`); bỏ toast lỗi trùng cho lần tải đó. Không thay đổi local-gis, PMTiles hay style bản đồ.
- **FR-006 (Mô tả cấu hình `/system/settings` — HANDOFF BE)**: Không lọc/sửa chuỗi `item.description` do BE trả về tại FE; ghi 1 dòng vào `docs/contracts/HANDOFF.md` đề nghị BE bỏ tham chiếu `BE-REQ-xxx` khỏi `description` seed của system settings.

## 2. Ngoài phạm vi

- Không đổi bố cục danh sách (để `FE-REQ-252`).
- Không sửa BE, không đổi route/RBAC.
- Không đụng `src/app/features/missions/data-access/mission-telemetry.service.ts` và `src/environments/environment.development.ts` (2 file ghi chú của Bu).
