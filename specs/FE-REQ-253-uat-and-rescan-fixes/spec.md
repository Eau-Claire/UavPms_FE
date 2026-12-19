# FE-REQ-253 — Sửa lỗi UAT & lỗi Đỏ rescan UI-252 (FE-only)

- **Status**: `FROZEN` *(Human Owner Bu duyệt `DUYỆT FROZEN FE-REQ-253` 2026-12-19: Q-253-1=CÓ, Q-253-2=CÓ)*
- **Tier**: `Tier 2` *(nghiệp vụ/UI; có 1 dòng đổi nhãn trong vùng cần duyệt `src/app/features/gis/components/gis-detail-panel/gis-detail-panel.ts` cho FR-002 — nêu rõ bên dưới để Human Owner duyệt)*
- **Nguồn**: `D:\UavPms_FEE-worktrees\_prompts\FE-REQ-253-goal.md`, `D:\UavPms_FEE-worktrees\_audit\ui-rescan-252\REPORT.md`, `findings.json` (HEAD `9338e22`)
- **Ràng buộc BE**: BE đã đóng băng — **chỉ sửa FE**, không thêm route mới, không sửa hợp đồng REST/DB.

## 1. Bất biến áp dụng (HC — từ `.specify/memory/constitution.md`)

- **HC-01 (`C-03` — Zero Error Swallowing / No Invented Data)**: Không tự bịa mã tài sản (`"Cột chưa xác định"`), không nuốt lỗi `401/403/404/5xx` thành mảng rỗng khi tải danh sách phát hiện của nhiệm vụ. Thiếu dữ liệu hiển thị `—`.
- **HC-02 (`C-05` — Contract-First & Standard Route W-02)**: Đọc danh sách phát hiện của nhiệm vụ bằng route chuẩn `GET /missions/{missionId}/ai-analysis/detections` (theo `docs/contracts/api-index.md` dòng 12 `W-02` và `docs/contracts/rbac-matrix.md` dòng 77 — đủ 5 role), kết hợp danh mục `mission.targets` và `missionSpans()` để định danh tài sản liên kết (cột/khoảng cột).
- **HC-03 (`C-06` — Code Discipline)**: Dùng hàm định danh tài sản và hàm map nhãn trạng thái thẩm định dùng chung trong `src/app/shared/`, không copy chuỗi ở nhiều component.
- **HC-04 (`C-07` — Locked TDD & Human-Approval Zone)**: Không sửa test đã khóa ngoài các dòng supersede được Human Owner duyệt trong `acceptance.md §2`; không sửa `features/gis/**` ngoài 1 dòng nhãn `InReview` của FR-002 nếu được duyệt.

## 2. Yêu cầu chức năng (FR — EARS)

### Nhóm A — Từ UAT của Human Owner (ưu tiên cao)

- **FR-001 (Thẻ phát hiện ở Chi tiết nhiệm vụ — hiện đúng tài sản liên kết)**:
  - Khi người dùng mở tab Phát hiện trên `/missions/:id`, `MissionsApi.getMissionDetections(missionId)` đọc từ route chuẩn `GET /missions/{missionId}/ai-analysis/detections` (trả `targetAssetType`, `towerId`, `spanId`; vẫn chuẩn hóa tương thích nếu nhận dữ liệu phẳng có `tower`/`spanCode` từ test) và truyền lỗi HTTP nguyên trạng (không nuốt lỗi).
  - Điều kiện bảo toàn khi đổi route: tab Phát hiện giữ nguyên bộ lọc **trạng thái / loại tệp / khẩn cấp** (lọc phía FE trên dữ liệu đã tải vì route mới không nhận query), giữ cờ **Khẩn cấp**, ảnh thu nhỏ + khung **bbox**, **thời điểm trong video** (`timestampSeconds` → `timestampLabel`). Trường nào route mới không trả (ví dụ `description`, `reviewedByUserId`, `reviewedAt`, `reviewNotes` nếu vắng, mã tài sản khi chưa tra được) giữ `null` / `''` và hiển thị `—`, không bịa giá trị.
  - Hàm định danh tài sản dùng chung (`resolveDetectionAsset`) xác định nhãn và giá trị:
    - Nếu phát hiện gắn **khoảng cột** (`targetAssetType === 'Span'` hoặc không có `towerId` nhưng có `spanId`/`spanCode`) → thẻ hiển thị `Khoảng cột` : `<mã khoảng cột>` (tra từ `spanCode` hoặc `missionSpans()` theo `spanId`; nếu chưa có mã → `—`).
    - Nếu gắn **cột điện** (`towerId` hoặc `tower` hợp lệ, loại bỏ chuỗi legacy `"Cột chưa xác định"`) → thẻ hiển thị `Cột điện` : `<mã cột>` (tra từ `tower` hoặc `mission.targets` theo `towerId`; nếu chưa có mã → `—`).
    - Nếu không gắn cả hai → thẻ hiển thị `Tài sản` : `—` (không hiển thị `"Cột chưa xác định"` hay `"Chưa gắn cột"`).
  - Chế độ xem bảng của tab Phát hiện trên `/missions/:id` dùng cùng hàm định danh tài sản để nhất quán với chế độ thẻ.

- **FR-002 (Thống nhất nhãn trạng thái thẩm định phát hiện → `"Chờ thẩm định"`)**:
  - Cung cấp 1 hàm map dùng chung `detectionStatusLabel(status, superseded?)` trong `src/app/shared/status/status.ts`:
    - `Pending`, `InReview`, `UnderReview`, `PendingReview` → **`Chờ thẩm định`**.
    - `Confirmed`, `Approved`, `Accepted` → `Đã xác nhận`; `Rejected`, `Dismissed` → `Đã từ chối`; `Resolved`, `Closed` → `Đã khắc phục`; `Superseded` → `Đã thay thế`.
  - **Các vị trí đổi sang dùng chung `detectionStatusLabel`**:
    1. `src/app/features/missions/pages/mission-detail/mission-detail.ts` (`detectionStatusLabel` ~dòng 3595 — trước đây `Pending` → `"Chờ duyệt"`, `InReview` → `"Đang thẩm định"`).
    2. `src/app/features/analyst-review/pages/detection-review/detection-review.ts` (`statusText` ~dòng 870) và `detection-review.html` (~dòng 17: bộ đếm `"Chờ thẩm định: X / Y"`).
    3. `src/app/features/analyst-review/pages/detection-list/detection-list.ts` (`statusText` ~dòng 319 — trước đây `InReview` → `"Đang thẩm định"`, `Pending` → `"Chờ duyệt"`).
    4. `src/app/features/gis/components/gis-detail-panel/gis-detail-panel.ts` (`ANOMALY_STATUS_LABELS.InReview` dòng 51: `"Đang thẩm định"` → `"Chờ thẩm định"`, đồng bộ qua `detectionStatusLabel`) *(vùng cần duyệt `features/gis/**`)*.
  - **Các vị trí GIỮ NGUYÊN (nghĩa khác / có test khóa)**:
    - `src/app/shared/status/status.ts` hàm tổng quát `statusLabel('PENDING')` → giữ `'Chờ duyệt'` (dùng bởi báo cáo hiện trường `field-report-list.spec.ts` đã khóa, `maintenanceStatusLabel('Pending')`, `status.spec.ts`).
    - `src/app/features/field-reports/pages/field-report-list/field-report-list.html` → giữ `'Chờ duyệt'` (luồng báo cáo hiện trường).
    - `src/app/models/reports.models.ts` `REPORT_STATUS_LABELS.pending` → giữ `'Chờ duyệt'` (duyệt báo cáo PDF).
    - `src/app/shared/utils/audit-presentation.ts` → giữ nguyên (đã dùng `pending: 'Chờ thẩm định'`).

- **FR-003 (Danh sách `"Khoảng cột (N)"` ở Chi tiết nhiệm vụ — bỏ nút `"Chi tiết"`)**:
  - Trong `src/app/features/missions/pages/mission-detail/mission-detail.html` (~dòng 824–852), xóa thẻ `<a class="app-btn-action mission-span-detail-link">Chi tiết</a>` cạnh từng khoảng cột.
  - Giữ nguyên nút cả dòng `.mission-span-waypoint` (`type="button"`, hỗ trợ bàn phím + `aria-pressed` + focus chuẩn WCAG 2.2 AA) để chọn khoảng cột trên bản đồ và mở liên kết `/spans/:id` ở khối `"Tài sản đang chọn"` ngay dưới bản đồ.
  - Trong `mission-detail.scss`, đổi `.mission-span-label` sang cho xuống dòng gọn (`white-space: normal; overflow-wrap: anywhere; word-break: break-word; line-height: 1.35`) và giữ `[title]` để mã khoảng cột dài không bị cắt `…`.

### Nhóm B — Lỗi ĐỎ từ rescan UI-252

- **FR-004 (`/drones` — form thêm UAV)**: Đổi nhãn `Mã UAV (Drone Code)` tại `drone-management.html:215` thành `Mã UAV`.
- **FR-005 (`/system/settings` — nhóm & thuật ngữ tiếng Anh)**:
  - Đổi nhãn nhóm `PreMission` tại `system-settings-api.ts:23` từ `'Ngưỡng Pre-Mission'` thành `'Ngưỡng kiểm tra tiền bay'`.
  - Giữ các thuật ngữ chuẩn hệ thống đã chấp nhận (`Check-in GPS`, `OTP`, `UAV`, `AI`, `Access Token`/`Refresh Token`/`Step-Up Token` — tên kỹ thuật xác thực chuẩn trong cột mô tả).
- **FR-006 (`/drones` — bảng danh sách)**: Đổi cột 1 `Mã UAV` trong `drone-management.html:131–139` từ thẻ `<a [routerLink]>` sang chữ thường `<span class="cell-primary cell-code-wrap tabular-nums">`; giữ điều hướng qua cột cuối `"Thao tác"` với link `"Chi tiết"`.
- **FR-007 (`/projects/:id` — bảng con `Vị trí cột`)**: Đổi cột `Mã cột` trong `project-detail.html:197` từ `<a class="code-link">` sang chữ thường (`<span class="cell-primary cell-code-wrap tabular-nums">`), đồng thời bổ sung cột cuối `Thao tác` (`class="col-action"`) chứa link `Chi tiết` (`class="app-btn-action"`, `[routerLink]="['/towers', tower.towerId]"`) nhất quán chuẩn FE-REQ-252.
- **FR-008 (Chống cắt `…` mã dài ở 1280px trên 4 màn)**:
  - Bổ sung tiện ích `.cell-code-wrap` (`display: block; white-space: normal; overflow-wrap: anywhere; word-break: break-word; line-height: 1.35;`) trong `src/styles/_operations.scss`.
  - Áp dụng `.cell-code-wrap` (thay `.cell-truncate`) cho cột mã (kèm tinh chỉnh độ rộng cột nếu cần) trên:
    1. `/pre-mission` (`assessment-list.html` — `Mã đánh giá`, nới cột 1 từ `135px` → `156px`).
    2. `/missions` (`mission-list.html` — `Mã nhiệm vụ`).
    3. `/maintenance` (`maintenance-list.html` — `Mã phiếu`).
    4. `/towers/:id` (và `/spans/:id` dùng chung `asset-history-tabs.html` — tab bảo trì `Mã phiếu`).

## 3. Quyết định tạm & Ngoài phạm vi (Non-goals)

- **Không sửa lỗi CAM trong rescan 252** (ghi nhận backlog):
  - `"Kiểm tra thao tác theo ngữ cảnh"` ở `/dashboard` (`technician-home.ts:51` `"Cập nhật phiếu"`, `analyst-home` `"Thẩm định tư liệu"`), `/system/settings`, `/monitor`.
  - `"Đối chiếu màu trạng thái nhiệm vụ"` trên các thẻ tổng quan `/dashboard` của Inspector.
- **Ngoài phạm vi**: Không đổi BE/contract, không đụng GIS core (`shared/gis/**`, `features/gis/**` trừ 1 dòng nhãn FR-002 nếu được duyệt), không commit 2 file ghi chú của Bu (`mission-telemetry.service.ts`, `environment.development.ts`), không refactor rộng.

## 4. Câu hỏi mở

1. **Q-253-1 (Vùng cần duyệt `features/gis/**` — FR-002)**: Có duyệt sửa 1 dòng nhãn `InReview: 'Đang thẩm định'` → `'Chờ thẩm định'` trong `src/app/features/gis/components/gis-detail-panel/gis-detail-panel.ts:51` để đồng bộ với FR-002 không? → **Đề xuất: CÓ** (chỉ đổi nhãn chuỗi hiển thị, không đụng logic GIS/bản đồ).
2. **Q-253-2 (Supersede 3 file test đã khóa — C-07)**: Có duyệt supersede đúng 3 file test khóa (5 dòng) liệt kê trong `acceptance.md §2` (`span-entry-points-246.spec.ts:525`, `mission-detail-map-spans-249.spec.ts:217`, `project-detail-ux.spec.ts:190,212,220`) do hành vi mới của FR-003 và FR-007 thay thế trực tiếp assertion cũ không? → **Đề xuất: CÓ**.
