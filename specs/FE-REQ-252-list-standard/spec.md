# FE-REQ-252 — Chuẩn hóa bảng danh sách, bỏ "dấu hiệu giao diện AI", xử lý FE thay BE

- **Status**: `FROZEN` (chỉ thị Human Owner Bu 2026-12-19 — GOAL tự chạy, chỉ dừng 1 lần nếu phải sửa test khóa)
- **Tier**: `Tier 3` (UI standardization & FE-side fixes; BE đóng băng, không đổi route/RBAC)
- **Nguồn**: `D:\UavPms_FEE-worktrees\_audit\ui-text-2026-12-19\lists\REPORT-LISTS.md` & `FE-REQ-252-goal.md`

## 1. Quy chuẩn bảng & ngoại lệ đã chốt

- **Mã & thao tác**: Mọi bảng danh sách chính hiển thị mã thực thể dạng **chữ thường** (không link xanh); mở chi tiết dòng chỉ qua nút `.app-btn-action` `"Chi tiết"` ở cột cuối `"Thao tác"` căn giữa. (Liên kết chéo sang tài sản liên quan ở cột `Đối tượng` của `FieldReportList` / `DetectionList` được giữ vì đích khác với nút `Chi tiết` của dòng.)
- **Thứ tự cột chuẩn**: `Mã → Tên/loại → Khu vực/Đường dây → dữ liệu nghiệp vụ → Trạng thái → Mốc thời gian → Thao tác`.
- **Ngoại lệ giữ nguyên**:
  1. Dashboard (`/dashboard`): giữ bảng xem nhanh 5 dòng, chỉ căn giữa cột `Thao tác`.
  2. Bảng trình tự tuyến giữ cột `Thứ tự`/`Vị trí` ở đầu: `/lines/:id` (tab Vị trí cột & Khoảng cột), `/projects/:id` (tab Vị trí cột — 4 cột không có `Thao tác`), `/missions/:id` (bảng Trình tự cột).
  3. `/reports`: giữ nguyên thứ tự & tiêu đề 9 cột (`typography-table-standards-242.spec.ts`), chuyển cột `Mã báo cáo` sang chữ thường.

## 2. Yêu cầu chức năng (FR — EARS)

- **FR-001 (`/missions` & `/projects/:id` tab nhiệm vụ)**: Bảng `/missions` sắp xếp theo thứ tự `Mã nhiệm vụ → Tên nhiệm vụ → Khu vực → Độ ưu tiên → Nhân sự / UAV → Trạng thái → Ngày tạo → Thao tác`. Tab nhiệm vụ của `/projects/:id` đổi tiêu đề `"Tiêu đề"` → `"Tên nhiệm vụ"` và chuyển `Mã nhiệm vụ` sang chữ thường.
- **FR-002 (`/spans` & `/lines/:id` tab Khoảng cột)**: Bảng `/spans` đưa `Mã khoảng cột` lên cột 1 (`Mã khoảng cột → Đường dây → Cột đầu → Cột cuối → Chiều dài (m) → Trạng thái → Thao tác`). Tab Khoảng cột của `/lines/:id` giữ `Thứ tự` đầu và đổi `"Từ cột"` / `"Đến cột"` → `"Cột đầu"` / `"Cột cuối"`.
- **FR-003 (Rà toàn bộ 37 bảng trong `REPORT-LISTS.md`)**: Đồng bộ mã chữ thường + `"Chi tiết"` cuối ở các bảng còn link mã (`region-detail.html` 4 bảng, `reports-page.html`, `project-detail.html` tab nhiệm vụ, `asset-history-tabs.html` tab bảo trì), đồng bộ tên cột, căn lề chuẩn (chữ/mã trái; số ngắn, trạng thái, ngày giờ, thao tác căn giữa), mã dài xuống dòng gọn (`overflow-wrap: anywhere`), trạng thái dạng chữ màu không pill, thiếu dữ liệu `"—"`.
- **FR-004 (Dashboard `/dashboard`)**: Căn giữa cột `Thao tác` trong `unified-dashboard-shell.scss` (thay vì căn phải).
- **FR-005 (Bỏ "dấu hiệu giao diện AI")**: Gỡ bỏ viền màu dày một bên (`border-left`/`border-inline-start` 2–5px màu, `box-shadow: inset 3px 0 0 …`) và `linear-gradient`/`radial-gradient` trang trí trên toàn bộ `src/**/*.scss` (ngoại trừ `shared/gis/**` và `features/gis/**`). Thay bằng viền trung tính `1px` theo token; thể hiện mức độ bằng chữ màu ngữ nghĩa.
- **FR-006 (`/system/settings` — ưu tiên mô tả FE)**: Trong `system-settings-api.ts`, ưu tiên `meta?.description` (mô tả tiếng Việt do FE sở hữu trong `CANONICAL_SETTING_META`) trước mô tả BE để loại bỏ mã `BE-REQ-xxx` trên màn hình mà không dùng regex lọc chuỗi BE. Cập nhật `D-46` trong `docs/contracts/HANDOFF.md`.
- **FR-007 (`/account/settings` tab Thiết bị đăng nhập)**: Đổi câu lỗi kỹ thuật `"(API chưa sẵn sàng trên máy chủ)"` thành `"Chức năng thiết bị đăng nhập hiện chưa khả dụng."` (giữ trạng thái lỗi `role="alert"` và nút `"Thử lại"`).
- **FR-008 (Bỏ tiếng Anh trong ngoặc ở nhãn hiển thị)**: Gỡ phần tiếng Anh trong ngoặc ở `models/missions.models.ts` (`DEFECT_CATEGORIES`), `models/audit.models.ts` (`AUDIT_TABLE_OPTIONS`), `detection-review.html` (`Vĩ độ (Lat)` → `Vĩ độ`, `Kinh độ (Lng)` → `Kinh độ`). Giữ nguyên `key` / `value`.

## 3. Ngoài phạm vi

- Không đổi route/RBAC, không sửa BE, không đụng `standalone-upload/**`, `shared/gis/**`, `features/gis/**`, và 2 file ghi chú của Bu (`mission-telemetry.service.ts`, `environment.development.ts`).
