# FE-REQ-256 — Sửa lỗi giao diện từ UAT + Codex hiệu chuẩn (K1, K3, K4, K5)

- **Status**: `FROZEN` (Human Owner Bu đã duyệt `DUYỆT FROZEN FE-REQ-256` ngày 2026-12-19)
- **Tier**: `Tier 2` (UI/UX visual polish, shared utilities, role display labels; BE đóng băng, không đổi route/RBAC/payload)
- **Nguồn**: `D:\UavPms_FEE-worktrees\_prompts\BATCH-253-256-all-in-one.md` (§0.3 D1–D8, §4) và `D:\UavPms_FEE-worktrees\_audit\ui-visual-5\REPORT.md`

## 1. Yêu cầu chức năng (FR — EARS)

- **FR-001 (K1 — Thẻ tư liệu nhiệm vụ, D5)**:
  - Trên danh mục thẻ tư liệu (`.media-catalog-card` ở tab tư liệu của chi tiết nhiệm vụ / `MissionMediaReview` catalog mode), mọi thẻ đều có cùng cấu trúc 4 phần theo thứ tự: `Trạng thái` → `Tiêu đề` → `1 dòng meta` → link `"Mở tư liệu"`.
  - Dòng meta hiển thị `N khiếm khuyết` khi số lượng `> 0`, hoặc `Chưa có khiếm khuyết` khi `= 0` (hoặc không có khiếm khuyết). Với khung hình chụp từ video (`parentMediaId`), ghép thêm thời điểm định dạng `mm:ss` ở phía trước (ví dụ `00:09 · 2 khiếm khuyết`, `00:00 · Chưa có khiếm khuyết`). Nếu có mã cột `towerCode`, ghép gọn trên cùng 1 dòng meta bằng dấu `·`. Tuyệt đối không hiển thị `"0 giây"` hoặc `"0 khiếm khuyết"` trên thẻ tư liệu.
  - Link `"Mở tư liệu"` ghim sát đáy thẻ (`.media-catalog-card` dùng flex column cao 100%, `.media-catalog-body` co giãn để các thẻ cùng hàng cao bằng nhau) và căn trái `0px` thẳng hàng với chữ phía trên (bỏ padding trái của `.app-btn-action` trong thẻ).

- **FR-002 (K3 — Màn Thẩm định tư liệu nhiệm vụ, D2/D4/D8)**:
  - Tạo helper dùng chung trong `src/app/shared/utils/media-time.util.ts` (export qua `src/app/shared/utils/index.ts`): `formatMediaTimestamp(seconds)` làm tròn xuống giây sang `mm:ss` (`0 → 00:00`, `8.835688 → 00:08`, `125 → 02:05`; giá trị rỗng/không hợp lệ/âm → `'—'`). Áp dụng cho mọi mốc thời điểm trong panel `"Thời điểm"`, nhãn thumbnail khung hình, bảng và thời lượng video.
  - Trong panel thẩm định (`MissionMediaReview`), các giá trị `<dd>` của `"Phân tích AI"`, `"Kết quả"`, `"Thời điểm"` hiển thị bằng màu chữ chính (`var(--color-text-primary)`), không dùng màu xanh link (`#164397`); chỉ các thẻ `<a>` thật mới mang màu link.
  - Nhãn `"Phân tích AI"` cho khung hình chụp thủ công từ video (`parentMediaId` có giá trị và trạng thái AI là `Skipped`/rỗng) hiển thị `"Chụp thủ công"`. Các tư liệu AI chưa chạy hoặc có trạng thái AI riêng giữ nguyên nhãn trạng thái AI hiện có (`Queued`, `Processing`, `Completed`, `Failed`, `Skipped` của ảnh/video thường).
  - Thay 2 câu hướng dẫn cũ trong biểu mẫu tạo khiếm khuyết thủ công bằng đúng 1 câu theo D8: `"Kéo trên ảnh để khoanh vùng lỗi. Lưu sẽ tạo phiếu bảo trì."`.

- **FR-003 (K4 — Khuôn modal chung, D3/D6)**:
  - Tạo style modal dùng chung trong `src/styles/_modal.scss` (nạp qua `src/styles.scss`): toàn bộ nền trắng `#ffffff` (header, body, footer), tiêu đề đậm + nút đóng bên phải, đường kẻ mảnh `1px solid var(--color-border-default)` ngăn header/body/footer, footer nền trắng căn phải theo thứ tự `Hủy bỏ → nút chính`, không phụ đề lặp ý tiêu đề. Đồng bộ `.ant-modal-footer` trong `src/styles.scss` sang nền trắng `#ffffff`.
  - Áp dụng cho modal `"Thêm người dùng mới"` (`UserManagement`) và rà soát đồng bộ toàn bộ các modal/drawer form đang lệch khuôn (nền header/footer xám/xanh) trong `src/app/features/**`:
    1. `src/app/features/users/pages/user-management/` (Create/Edit modal `.user-form-modal`, Credential modal `.credential-modal`, User Detail modal `.user-detail-dialog`)
    2. `src/app/features/users/components/user-scope-dialog/user-scope-dialog.scss`
    3. `src/app/features/drones/pages/drone-management/drone-management.scss`
    4. `src/app/features/regions/pages/region-management/region-management.scss`
    5. `src/app/features/pre-mission/pages/assessment-list/assessment-list.scss`
    6. `src/app/features/pre-mission/pages/assessment-workspace/assessment-workspace.scss`
    7. `src/app/features/missions/pages/mission-detail/mission-detail.scss`
    8. `src/app/features/audit/pages/audit-log-viewer/audit-log-viewer.scss`
    9. `src/app/features/monitor/components/active-alerts-panel/active-alerts-panel.scss`
    10. `src/app/features/analyst-review/pages/_review-page.scss`
    *(Ghi chú: `mission-inspector/**` bị xóa bởi FE-REQ-255 nên không sửa để tránh xung đột.)*
  - Trong modal Thêm người dùng (D6):
    - Xóa 3 đoạn chữ thừa: `"Điền thông tin tài khoản người dùng mới trong hệ thống UAV-PMS"`, `"(An toàn & Đạt chuẩn)"` (nhãn còn `"Mật khẩu khởi tạo"`), và `"Tài khoản được cấu hình tự động xác thực email để tránh lỗi đăng nhập."`.
    - Ô hiển thị mật khẩu khởi tạo (`.pwd-code`) dùng `font-family: var(--font-sans)` + `font-variant-numeric: tabular-nums` (không dùng monospace).

- **FR-004 (K5 — Nhãn vai trò thống nhất, D1)**:
  - Chuẩn hóa một map nhãn vai trò dùng chung trong `src/app/shared/status/status.ts` (`ROLE_LABELS_VI` + `roleLabelVietnamese`) và tái sử dụng từ `src/app/core/auth/roles.ts` (theo quyết định Bu ngày 2026-12-19: giữ nguyên `"Quản lý vận hành"` cho `Manager`, chỉ đổi `Inspector` → `"Kiểm tra viên"`):
    - `SystemAdmin` → `"Quản trị hệ thống"`
    - `Manager` → `"Quản lý vận hành"`
    - `Inspector` → `"Kiểm tra viên"`
    - `Analyst` → `"Chuyên viên phân tích"`
    - `Technician` → `"Kỹ thuật viên"`
  - Thay toàn bộ chuỗi hiển thị `"Phi công"` / `"phi công"` trên toàn bộ `src/app/**` (không tính bình luận code và file spec/test) thành `"Kiểm tra viên"` (bao gồm Quản lý người dùng, đội ngũ chi tiết nhiệm vụ, nhãn `"Phi công phụ trách"` → `"Kiểm tra viên phụ trách"`, bộ lọc/nhãn đánh giá tiền bay, màn tổng quan `InspectorHome`, thông báo/trạng thái trong `mission-access.ts`, `mission-create.ts`).
  - Giữ nguyên hoàn toàn giá trị gửi/nhận BE (`Inspector`, `Manager`, `SystemAdmin`, `Analyst`, `Technician`).

## 2. Ràng buộc cứng (Hard Constraints)

- **HC-01**: Không sửa BE, không thay đổi payload/enum gửi lên BE (`Inspector`, `INSPECTOR`, v.v.).
- **HC-02**: Không chạm `src/app/features/missions/data-access/mission-telemetry.service.ts`, `src/environments/environment.development.ts`, `src/app/features/gis/**`, `docs/contracts/*`.
- **HC-03 (C-07)**: Không tự ý sửa test đã khóa trong `.claude/locked-tests.txt` hoặc `*.acceptance.spec.ts` nếu chưa được Human Owner duyệt.
- **HC-04 (C-03)**: Không bịa dữ liệu khi field từ BE thiếu; giữ `'—'` khi `timestampSeconds` là `null`/`undefined`.

## 3. Ngoài phạm vi

- Không thay đổi luồng nghiệp vụ hoặc RBAC guard.
- Không sửa màn `MissionInspector` (đã thuộc phạm vi xóa của FE-REQ-255).
