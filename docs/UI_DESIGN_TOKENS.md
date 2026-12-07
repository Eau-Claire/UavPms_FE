# UI Design Tokens — UAV-PMS Frontend (EVN Technical Operations)

> Chỉ chứa chuẩn giao diện thuần UI. Nghiệp vụ, điều hướng và phân quyền: `docs/MASTER_SYSTEM_SPEC.md`, `docs/contracts/rbac-matrix.md`.
> Thay `docs/mainflows/UAVPMS_FE_UI_Refactor_v2.0.md` (đã xóa; lịch sử ở git).

## 1. Định hướng

- Giao diện quản lý kỹ thuật kiểu EVN: header/nav xanh đậm, bề mặt xanh nhạt/trung tính, bảng có viền, filter/toolbar gọn, phân cấp trang rõ.
- Ưu tiên vận hành (utility-first), không dùng thẻ kiểu marketing/SaaS. Không sao chép pixel control cũ.
- Desktop là mục tiêu chính; laptop và màn hẹp dùng cuộn ngang cho bảng, form xếp chồng, panel GIS thu gọn.

## 2. Token (nguồn: `src/styles.scss`)

Không rải mã hex trong component. Dùng biến CSS có sẵn:

| Nhóm | Biến |
|---|---|
| Thương hiệu | `--color-brand-primary` (`#1d4f91`), `--color-brand-primary-strong` (`#123b73`) |
| Bề mặt | `--color-surface-app`, `--color-surface-panel`, `--color-surface-table-header` |
| Viền / chữ | `--color-border-default`, `--color-text-primary`, `--color-text-secondary` |
| Trạng thái | `--color-status-success`, `--color-status-warning`, `--color-status-danger`, `--color-status-info`, `--color-status-neutral` |
| Khoảng cách | `--space-xs` 4px · `--space-sm` 8px · `--space-md` 16px · `--space-lg` 24px · `--space-xl` 32px |
| Bo góc / bóng | `--radius-sm` 4px · `--radius-md` 8px · `--shadow-panel` |

Cần token mới → thêm vào `src/styles.scss`, không định nghĩa cục bộ trong trang.

## 3. Typography & Density

- Font sans-serif sẵn có của dự án; tiêu đề trang đậm hơn tiêu đề mục, không dùng heading/card khổng lồ.
- Bảng desktop dày nhưng đọc được; mã/ID có thể dùng kiểu gọn hoặc monospace.
- Nhãn tiếng Việt dài phải xuống dòng tự nhiên, không cắt mất nghĩa.

## 4. Quiet Chrome

- Khung trang: `PageHeader → Toolbar → FilterBar → DataTable → Pagination`.
- Bảng danh sách tài sản/nhiệm vụ chỉ giữ 1 thao tác **`Chi tiết`** ở cột *Thao tác*. Sửa, xóa mềm, ngừng hoạt động đặt trong màn Chi tiết (`tower-detail`, `drone-detail`).
- Bản đồ luồng Mission (trừ `/gis`): pin cột **Đầu `#1d4f91` / Giữa `#0284c7` / Cuối `#0f766e`**.
- Bản đồ `/gis` (FE-REQ-206): màu tuyến `--color-gis-line-1..8` = `#1d4f91 #0891b2 #7c3aed #0f766e #4d7c0f #475569 #a21caf #0369a1` (không đỏ/cam/vàng — dành cho lỗi), cột chưa gắn tuyến `--color-gis-line-none` `#94a3b8`. Lỗi trên cột theo severity (thang 0–5): `Thấp` < 2.5 `#ca8a04`, `Trung bình` 2.5–< 4 `#ea580c`, `Cao` ≥ 4 `#b91c1c`; Emergency (cảnh báo đang mở) có vòng nhấp nháy, tắt khi `prefers-reduced-motion`. MapLibre không đọc biến CSS nên giá trị lặp trong `src/app/shared/gis/gis-style.ts` — đổi màu phải sửa cả hai.
- Không thêm nút điều khiển kỹ thuật thừa (ví dụ nút `Ngắt MQTT`); vòng đời kết nối do trạng thái nhiệm vụ quyết định (`C-04`).
- Dùng lại component chung trong `src/app/shared/components/`; cấm bản sao theo từng trang.

## 5. Data Table

- Header rõ (sticky khi cần), sort chỉ khi BE hỗ trợ, phân trang + tổng số bản ghi.
- Mặc định mới nhất / gần nhất lên đầu (`DESC`, `C-05`).
- Chọn nhiều dòng chỉ khi có thao tác hàng loạt.
- Luôn có trạng thái loading, empty, error, 403; cuộn ngang trên màn hẹp.

## 6. Filter

- Chỉ hiện filter liên quan đến trang (Khu vực, Trạng thái, Khoảng ngày, Người phụ trách, UAV, Tìm kiếm).
- Có nút đặt lại, hiển thị filter đang áp dụng, debounce ô tìm kiếm, lọc phía server với danh sách lớn.
- Ô tìm kiếm và placeholder thẳng hàng với filter bar chung của ứng dụng.

## 7. Status (không dùng pill)

- Hiển thị bằng **chữ màu ngữ nghĩa**: `font-family: inherit`, `font-weight: 600`, `background: transparent`, `border: none`, `padding: 0`.
- Màu chữ: thành công `#15803d`, cảnh báo `#b45309`, nguy hiểm `#b91c1c`, thông tin `#1d4ed8`, trung tính `#475569`.
- Không truyền đạt trạng thái chỉ bằng màu; luôn có chữ. Mission `Completed` luôn là `Hoàn thành`.
- Cấm `"AI Review"` sau khi duyệt và cấm `"N/A"`; field thiếu hiển thị `—` hoặc `Thiếu dữ liệu`.

| Nhóm | Ví dụ |
|---|---|
| Thành công | Ready, Healthy, Available, Accepted, Completed |
| Cảnh báo | Warning, Postponed, Incomplete |
| Nguy hiểm | Critical, NotReady, Failed, Unavailable, Emergency |
| Thông tin | InProgress, Evaluating, Pending |
| Trung tính | Draft, Unknown, Cancelled |

## 8. Lỗi, Loading, Empty, Accessibility

- Lỗi: `401` → luồng phiên; `403` → màn từ chối truy cập; `404` → không tìm thấy; `409` → xung đột; `400` → lỗi nhập; `5xx` → lỗi hệ thống. Không lộ stack trace, không nuốt lỗi thành danh sách rỗng.
- Toast cho thông tin thoáng qua; lỗi cần hành động hiển thị cố định tại chỗ.
- Loading: skeleton cho trang, spinner cho thao tác, khóa nút khi đang gửi.
- Empty: nói rõ cái gì trống, có do filter không, và thao tác nào giải quyết.
- WCAG 2.2 AA: bàn phím, focus nhìn thấy, label form, header bảng, focus trap trong dialog, đủ tương phản.
