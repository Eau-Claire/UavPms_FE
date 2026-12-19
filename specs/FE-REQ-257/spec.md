# FE-REQ-257 — Lỗi UAT sau lô 253–256 (FE-only)

- **Status**: `FROZEN` *(Human Owner Bu duyệt `DUYỆT FROZEN FE-REQ-257` 2026-12-19)*
- **Tier**: `Tier 2`
- **Nguồn**: `D:\UavPms_FEE-worktrees\_prompts\FE-REQ-257-goal.md`, `D:\UavPms_FEE-worktrees\_prompts\FE-REQ-257-swarm.md`
- **Ràng buộc BE**: BE đóng băng — **chỉ sửa FE**, không đổi hợp đồng REST/DB.

## 1. Bất biến áp dụng (HC)

- **HC-01 (`C-03` — Zero Error Swallowing / No Invented Data)**: Không nuốt lỗi `401/403/404/5xx` thành mảng rỗng, không bịa giá trị thiếu (hiển thị `—`).
- **HC-02 (`C-06` — Code Discipline)**: Dùng hàm chung (`detection-asset.util.ts`, `maintenance-labels.ts`, `describeHttpError`, `_modal.scss`), không copy chuỗi.
- **HC-03 (`C-07` — Locked TDD)**: Không sửa test khóa cũ ngoài các dòng được Bu duyệt. Không đụng `mission-telemetry.service.ts`, `environment.development.ts`, `features/gis/**`, `docs/contracts/*` (trừ `HANDOFF.md`).

## 2. Yêu cầu chức năng (FR — EARS)

- **FR-001 (Thẻ phát hiện `/ai-review` hiện mã khoảng cột)**:
  - `features/analyst-review/pages/detection-list/` dùng `resolveDetectionAsset` (`shared/utils/detection-asset.util.ts`): `Khoảng cột: <spanCode>` / `Cột điện: <towerCode>` / `Tài sản: —`.
  - Nguồn mã: `spanCode`/`towerCode` trong item của `AnomalyApi`. Kiểm tra hàm normalize list có đọc `spanCode`/`span.spanCode` chưa; thiếu thì đọc thêm (không bịa). Nếu payload list thật sự không có mã mà chỉ có `spanId` → ghi HANDOFF và hiện `—`.
  - Rà cùng lỗi ở mọi nơi khác trong vùng A hiển thị tài sản của phát hiện.

- **FR-002 (Trạng thái phát hiện đưa lên dòng tiêu đề `/ai-review/:id`)**:
  - Đưa tên lỗi + trạng thái + mức cảnh báo lên tiêu đề trang (`<h1>Tên lỗi</h1> <trạng thái> · <Khẩn cấp>`, chữ màu ngữ nghĩa, không pill).
  - Khối thông tin bên phải bỏ dòng tiêu đề/trạng thái trùng, bắt đầu từ `"Mã sự cố"`.
  - Bỏ dấu `":"` thừa ở nhãn trường trong khối cho thống nhất.

- **FR-003 (Dashboard Chuyên viên phân tích lỗi tải tư liệu chờ thẩm định)**:
  - Tái hiện & xác định nguyên nhân lỗi tại `features/monitor/components/analyst-home/analyst-home.ts`.
  - Lỗi parse/normalize FE → sửa normalize.
  - Một nhiệm vụ trả 403/404 không làm hỏng cả tab: hiện danh sách tải được + 1 dòng lỗi nêu số nhiệm vụ không tải được và mã lỗi thật (C-03).
  - Lỗi BE 5xx → giữ thông báo lỗi kèm chi tiết từ `describeHttpError`, ghi nội dung cần thêm vào `HANDOFF.md` cho Lead gom.

- **FR-004 (Hình thức thi công: nhãn rõ nghĩa)**:
  - BE chỉ nhận `PowerCut` | `Hotline` — không thêm lựa chọn, không đổi giá trị gửi BE.
  - `maintenance-detail.html` + `maintenance-labels.ts` + thông báo `maintenance-api.ts`, `maintenance-detail.ts`: hiển thị **`"Cắt điện để thi công"`** (`PowerCut`) và **`"Thi công hotline (không cắt điện)"`** (`Hotline`). Placeholder: `"Chọn hình thức thi công"` (bỏ `"-- --"`).
  - Dòng gợi ý dưới ô: `"Ghi chi tiết cách làm ở mục Biện pháp khắc phục."`
  - Mọi nơi hiển thị lại giá trị này dùng cùng map nhãn.

- **FR-005 (Bỏ nút đóng góc modal, giữ `"Đóng"` ở footer)**:
  - Khuôn modal chung (`src/styles/_modal.scss`) và mọi modal/drawer: bỏ nút đóng ở góc header; footer luôn có nút `"Đóng"` / `"Hủy bỏ"` bên trái nút chính. Esc và bấm nền (nếu đang cho phép) vẫn đóng.
  - Modal nào chỉ có nút góc mà footer không có nút đóng → thêm `"Đóng"` vào footer.
  - Liệt kê các modal đã sửa (và modal thuộc vùng A/B/C để Lead sửa sau tích hợp).

- **FR-006 (Chi tiết nhiệm vụ: bỏ nút xác nhận trùng trong khối đội ngũ)**:
  - Giữ banner đầu trang, bỏ hẳn 2 nút xác nhận/hoãn trong thẻ thành viên ở khối đội ngũ (`mission-detail.html`). Thẻ chỉ còn: vai trò · tên · trạng thái xác nhận.
  - Khi banner đang hiện, dòng thông tin đầu khối đội ngũ bỏ phần `"Hạn chót xác nhận: Còn N phút (Trước …)"`; bỏ nhãn lặp vai trò người xem nếu có.
  - Hành động hoãn thống nhất 1 tên: **`"Báo bận / Yêu cầu hoãn"`** (bỏ `"Báo hoãn phân công"` ở mọi nơi).
  - Manager/Admin giữ nguyên các nút quản lý đội ngũ.

## 3. Phân công Swarm (4 worktree cô lập)

| Worker | Worktree | FR | Vùng file |
|---|---|---|---|
| `w257-a` | `D:\UavPms_FEE-worktrees\257-a` (`wip/257-a`) | FR-001 + FR-002 | `features/analyst-review/**`, `shared/utils/detection-asset.util.ts` |
| `w257-b` | `D:\UavPms_FEE-worktrees\257-b` (`wip/257-b`) | FR-003 | `features/monitor/components/analyst-home/**` (+ data-access media analyst nếu cần) |
| `w257-c` | `D:\UavPms_FEE-worktrees\257-c` (`wip/257-c`) | FR-006 | `features/missions/pages/mission-detail/**`, `features/missions/data-access/mission-access.ts` |
| `w257-d` | `D:\UavPms_FEE-worktrees\257-d` (`wip/257-d`) | FR-004 + FR-005 | `features/maintenance/**`, `src/styles/_modal.scss`, modal/drawer ngoài vùng A/B/C |
