# [FE-REQ-210-ux-ui-wave-1a] Gói nâng cấp UX/UI Đợt 1A (GIS Fix P0, Navbar 7 mục, Chuẩn EVN, Right Panel 2 Tab)

- **Req ID**: `FE-REQ-210-ux-ui-wave-1a` *(bất biến, không tái sử dụng)*
- **Status**: `FROZEN (Human Owner Approved 2026-12-08)`
- **Risk Tier**: `Tier 1 (GIS + Navigation)`
- **Owner (BA/PO)**: `Human Owner`
- **Named Approver (Judge / Tech-Security)**: `Independent Judge + Human Owner`
- **Data Classification** *(theo `docs/AI_SECURITY_AND_GOVERNANCE.md`)*: `Internal`
- **Related Specs / Contracts**: `FE-REQ-207-gis-anchor`, `FE-REQ-209-ward-only-regions`, `docs/contracts/api-index.md`, `docs/contracts/rbac-matrix.md`.

---

## 1. Problem & Goal (What & Why)

1. **Bug P0 dấu `—` trên `/gis`**: `GisApi.getRegions()` đang tái sử dụng `RegionsApi.getAll()` vốn gửi `type=Ward` và `includeInactive=false` (theo `FE-REQ-209`), khiến các vùng khác `Ward` hoặc vùng ngừng hoạt động không có trong bảng tra cứu tên của `/gis` → nút vùng hiện `—` và dropdown `Phường/Xã` sinh 11 dòng `—`.
2. **Navbar vượt 1 dòng / thiếu phân nhóm**: Thanh điều hướng ngang hiện liệt kê phẳng toàn bộ link, gây chật ở `1280px`. Cần gom thành đúng 7 mục (`Trang chủ`, `Bản đồ GIS`, `Tài sản ⌄`, `Kiểm tra ⌄`, `Bảo trì`, `Báo cáo`, `Quản trị ⌄`), 1 dòng trên desktop `1280px–1440px+`, lọc theo RBAC (`ROUTE_ROLES`), hỗ trợ đầy đủ keyboard & ARIA.
3. **Chuẩn hóa thuật ngữ chuyên môn điện lực (EVN) & Ô tìm kiếm**: Đồng bộ thuật ngữ trên menu, tiêu đề trang (`app.routes.ts`), Dashboard, bảng chính và `/gis`; placeholder ô tìm kiếm ghi rõ trường tìm kiếm, không dùng dấu `...` / `…` chung chung.
4. **Right Panel 2 Tab trên `/gis`**: Bỏ hẳn popover card nổi đè lên bản đồ (`<app-gis-popover>`), thay bằng Panel chi tiết bên phải (`<app-gis-detail-panel>`) gồm 2 tab (`Thông tin` và `Khiếm khuyết & Bảo trì`, Tab 2 lazy-load khi bấm). Khi chưa chọn đối tượng nào thì đóng gọn panel để bản đồ rộng tối đa.

---

## 2. Hard Constraints (`HC-xx` — Bất biến, Vi phạm = Fail)

- **HC-01 (`C-01` Local-Only GIS)**: Không dùng bản đồ/tile/CDN ngoài; giữ nguyên `src/app/shared/gis/local-gis.ts` và hệ thống 2 mức lỗi trên `/gis`.
- **HC-02 (`C-02` RBAC & 5 Role chuẩn)**: Giữ đúng 5 role chuẩn và `ROUTE_ROLES`; mục `Quản trị ⌄` chỉ chứa `Người dùng & Phân quyền` và ẩn với role không có quyền (`Nhật ký hệ thống` và `Cấu hình hệ thống` giữ ở menu tài khoản góc phải Header); nút chi tiết trên Right Panel ẩn khi role không có quyền mở route đích.
- **HC-03 (`C-03`, `C-05` Contract-First & Zero Error Swallowing)**: 100% FE-only, không đổi contract BE/DB; không sửa `src/app/shared/errors/business-error-messages.ts` để giữ nguyên test khóa `FE-REQ-204`/`209`; không nuốt lỗi HTTP `401/403/404/5xx` ở Tab 1/Tab 2 của Right Panel; không log tọa độ hay payload thô; không để `"N/A"`.
- **HC-04 (`C-06` Code Discipline)**: Component `OnPush`, standalone (không viết `standalone: true`), signals, `@if`/`@for`/`@switch`, code tuyến tính `if/return` tối đa 2 cấp, tái sử dụng `src/app/shared/utils/`, không cross-import giữa các feature (`check:arch`).
- **HC-05 (`C-07` SDD & Locked Tests)**: Các assertion về `.gis-popover` / cấm `[role="tab"]` trong `gis-monitoring-207.spec.ts` được supersede có ghi chú rõ trong `.claude/locked-tests.txt`; mọi test khóa còn lại giữ nguyên.

---

## 3. Functional Requirements (Cú pháp EARS)

- **FR-001 [Event — Fix P0 dấu `—` trên `/gis` & chống trùng dòng `—`]**:
  - WHEN `GisApi.getRegions()` tải danh mục khu vực cho `/gis`, THE `GisApi` SHALL gọi `RegionsApi.listAll({ includeInactive: true, includeLevel1: true })` (KHÔNG gửi `type=Ward`, KHÔNG loại cấp 1 ở bước tra cứu bản đồ) để tra cứu đủ tên các vùng có tài sản trên bản đồ, đồng thời giữ nguyên hành vi `RegionsApi.getAll()` (`type=Ward`) cho `FE-REQ-209`.
  - WHEN tính danh sách `wardOptions` cho dropdown `Phường/Xã` trên `/gis`, THE `GisMonitoring` SHALL tra cứu tên từ danh mục vùng đã tải (ưu tiên `name`, fallback `code`) và không bao giờ sinh các dòng `—` trùng lặp ngay cả khi có `regionId` thiếu trong danh sách tra cứu.

- **FR-002 [Config/Event — Navbar 7 mục có Dropdown, 1 dòng từ `1280px+`, Keyboard & ARIA]**:
  - WHEN người dùng đã đăng nhập xem `Shell` trên desktop (`1280px+`), THE `Sidebar` SHALL hiển thị điều hướng dạng thanh ngang 1 dòng gồm đúng 7 nhóm/mục theo RBAC:
    1. `Trang chủ` (`/dashboard`)
    2. `Bản đồ GIS` (`/gis`)
    3. `Tài sản ⌄`: `Khu vực quản lý` (`/admin/regions`, theo `systemSettings`), `Đường dây` (`/lines`, theo `lineManagement`), `Vị trí cột` (`/towers`), `Thiết bị UAV` (`/drones`)
    4. `Kiểm tra ⌄`: `Đợt kiểm tra` (`/projects`, theo `projects`), `Kiểm tra tiền bay` (`/pre-mission`, theo `preMission`), `Nhiệm vụ bay` (`/missions`), `Thẩm định khiếm khuyết` (`/ai-review`, theo `aiReview`)
    5. `Bảo trì` (`/maintenance`, theo `maintenance`)
    6. `Báo cáo` (`/reports`, theo `reports`)
    7. `Quản trị ⌄`: `Người dùng & Phân quyền` (`/admin/users`, theo `administration`) — ẩn hoàn toàn mục cha nếu role không có quyền mục con nào.
  - WHEN người dùng tương tác bàn phím với nút dropdown, THE `Sidebar` SHALL hỗ trợ `Enter`/`Space`/`ArrowDown` để mở menu và chuyển focus vào mục đầu, `ArrowUp`/`ArrowDown` để di chuyển giữa các mục (`role="menuitem"`), `Escape` và click ngoài vùng để đóng menu và trả focus về nút kích hoạt, cùng `aria-expanded` / `aria-haspopup="menu"`.

- **FR-003 [State — Chuẩn hóa thuật ngữ chuyên môn điện lực (EVN)]**:
  - WHILE hiển thị menu điều hướng, tiêu đề trang (`app.routes.ts`), Dashboard, bảng chính và bản đồ `/gis`, THE application SHALL dùng nhất quán các thuật ngữ EVN: `Khiếm khuyết` (thay `Khuyết tật`), `Đường dây` (thay `Tuyến dây`), `Vị trí cột` ở menu/tiêu đề trang và `Cột` trên bảng/bản đồ (thay `Cột điện`), `Khoảng cột` + `Chiều dài (m)`, `Đợt kiểm tra` (thay `Dự án kiểm tra`), `Kiểm tra tiền bay` (thay `Đánh giá tiền bay`), `Thẩm định khiếm khuyết` (thay `Duyệt khuyết tật`), `Thiết bị UAV` (thay `Phương tiện UAV`). *(Giữ nguyên `business-error-messages.ts` và chuỗi trong phạm vi khóa `FE-REQ-204`/`209`.)*

- **FR-004 [State — Ô tìm kiếm ghi rõ trường & Cân đối trên 1 hàng]**:
  - WHILE hiển thị ô tìm kiếm trên thanh lọc `/gis` và các bảng chính, THE templates SHALL đặt `placeholder` nêu rõ các trường tìm kiếm (ví dụ `/gis`: `"Tìm theo mã, tên đường dây, mã cột hoặc phường"`), không dùng dấu `...` hay `…` chung chung; độ rộng ô tìm kiếm trên `/gis` đủ hiển thị placeholder không bị cắt cụt chữ trên desktop `1280px–1440px+`.

- **FR-005 [Event/State — Bỏ Popover nổi trên `/gis`, thay bằng Right Panel 2 Tab (Header tối giản, Stack Quay lại, Tab 1 Collapsible Dropdown & Nút chuẩn `.app-btn-primary`)]**:
  - WHEN chưa chọn đối tượng nào trên `/gis`, THE `GisMonitoring` SHALL đóng gọn Right Panel (`<app-gis-detail-panel>`) để khung bản đồ rộng tối đa; KHÔNG render `<app-gis-popover>`.
  - *(Tinh chỉnh theo review trực quan Human Owner 2026-12-08)*: Thanh Header Right Panel bỏ hẳn tiêu đề tên đối tượng lặp lại ở trên cùng; chỉ gồm đúng 2 nút: góc trái là nút **`Quay lại`** (ưu tiên pop từ stack lịch sử điều hướng trong panel; khi stack rỗng thì lùi theo cấp cha `Cột / Khoảng cột → Đường dây → Khu vực`, và tại **Khu vực** sẽ quay về xem toàn bộ các khu vực qua `showFullExtent()`), khoảng giữa để trống sạch, góc phải là nút chữ **`Đóng`** dùng style `.app-btn-secondary` (KHÔNG dùng icon `×`).
  - WHEN người dùng click vào đối tượng trên bản đồ (`Vị trí cột`, `Đường dây`, `Khoảng cột`, `Khu vực`) hoặc chọn từ tìm kiếm/deep link hoặc chọn từ danh sách xổ xuống trong Tab 1, THE `GisMonitoring` SHALL mở Right Panel với Tab 1 (`Thông tin`) hiển thị chi tiết địa lý & kỹ thuật tương ứng (tất cả nút chính dùng `.app-btn-primary`, KHÔNG dùng màu xanh dương sáng `#1677ff`):
    - **Vị trí cột**: mã cột, đường dây (bấm được để zoom & mở đường dây), phường/xã, tọa độ GPS, loại cột, trạng thái (mức lỗi mở hiện tại). Nút **`Chi tiết cột`** (`.app-btn-primary`) → `/towers/:id`.
    - **Đường dây**: mã đường dây, tên đường dây, cấp điện áp, danh sách xổ xuống **`Vị trí cột (n) ⌄`** theo đúng thứ tự cột trên tuyến (`sequenceOrder`) và **`Khoảng cột (n) ⌄`** (nếu có) — bấm chọn cột/khoảng cột sẽ zoom tới đối tượng đó, chuyển Right Panel và đẩy bước cũ vào stack `Quay lại`; chiều dài (`m`), trạng thái. Nút **`Chi tiết đường dây`** (`.app-btn-primary`) → `/lines/:id` (ẩn nếu role không có quyền `lineManagement`).
    - **Khoảng cột**: cột đầu–cuối (tên khoảng cột + liên kết bấm được cho `Cột đầu` / `Cột cuối`), đường dây (bấm được để zoom & mở đường dây), chiều dài (`m`), trạng thái. Nút **`Chi tiết đường dây`** (`.app-btn-primary`) → `/lines/:lineId?span=:id` (ẩn nếu role không có quyền `lineManagement`).
    - **Khu vực**: tên phường/xã, mã khu vực, danh sách xổ xuống **`Đường dây (n) ⌄`** và **`Vị trí cột (n) ⌄`** — bấm chọn 1 đường dây hoặc 1 cột sẽ zoom bản đồ tới đúng đối tượng đó, chuyển Right Panel và đẩy bước cũ vào stack `Quay lại`; số thiết bị UAV (tải từ `GET /drones?regionId=`), trạng thái. Nút **`Chi tiết khu vực`** (`.app-btn-primary`) → `/towers?regionId=:id`.

- **FR-006 [Event/Error — Tab 2 Khiếm khuyết & Bảo trì (Hiển thị thẳng danh sách, Click mở trang chi tiết, Lazy-load + Reset khi đổi đối tượng)]**:
  - WHILE người dùng đang ở Tab 1 (`Thông tin`), THE `GisMonitoring` SHALL KHÔNG gọi API lịch sử cột (`GET /towers/{id}/history`) hoặc phiếu bảo trì (`GET /maintenance/tickets`).
  - WHEN người dùng bấm Tab 2 (`Khiếm khuyết & Bảo trì`), THE `GisMonitoring` SHALL lazy-load và hiển thị **thẳng danh sách** khiếm khuyết và danh sách phiếu bảo trì của đối tượng đang chọn (KHÔNG giấu trong dropdown; `GET /towers/{id}/history` cho Cột; khiếm khuyết từ dữ liệu GIS + `GET /maintenance/tickets?page=1&pageSize=50` lọc theo phạm vi cho Khoảng cột / Đường dây / Khu vực).
  - *(Tinh chỉnh theo review trực quan Human Owner 2026-12-08)*: Mỗi dòng Khiếm khuyết và mỗi dòng Phiếu bảo trì đều là mục/link bấm được để mở thẳng trang chi tiết tương ứng (`/ai-review/:id` và `/maintenance/:id`), tôn trọng RBAC (`ROUTE_ROLES` — ẩn link khi role không có quyền).
  - WHEN đang mở Tab 2 của đối tượng A mà người dùng chọn sang đối tượng B (hoặc đóng panel), THE `GisMonitoring` SHALL hủy request đang chạy của A, xóa sạch danh sách/trạng thái cũ ngay lập tức và tải dữ liệu mới của B (nếu đang mở Tab 2) để không dính dữ liệu cũ.
  - IF API tải UAV khu vực hoặc Tab 2 trả lỗi HTTP (`401/403/404/5xx`), THEN THE Right Panel SHALL hiển thị thông báo lỗi rõ ràng kèm nút thử lại (không nuốt lỗi thành danh sách rỗng hay số `0`).

- **FR-007 [Layout — Thanh tìm kiếm + lọc + sắp xếp gọn 1 hàng trên desktop `1280px–1440px+`]**:
  - WHILE hiển thị trên desktop (`1280px–1440px+`), thanh công cụ trên `/gis` và thanh bộ lọc `.app-filter-bar` trên 6 trang danh sách (`/towers`, `/lines`, `/projects`, `/missions`, `/maintenance`, `/admin/regions`) SHALL gom tìm kiếm + lọc + sắp xếp/thao tác trên **1 hàng duy nhất** (`flex-wrap: nowrap`), không rớt dòng lộn xộn.

---

## 4. API / RBAC Contract & Target Files

- **Referenced Endpoints** *(theo `docs/contracts/api-index.md` & `docs/contracts/rbac-matrix.md`)*:
  - `GET /api/v1/regions?page=1&pageSize=100&includeInactive=true` (không truyền `type=Ward` cho tra cứu GIS)
  - `GET /api/v1/gis/infrastructure`
  - `GET /api/v1/defect-categories`
  - `GET /api/v1/drones?regionId=<id>` (đếm số thiết bị UAV thuộc khu vực ở Tab 1)
  - `GET /api/v1/towers/{id}/history?page=1&pageSize=20` (lazy-load Tab 2 cho Cột)
  - `GET /api/v1/maintenance/tickets?page=1&pageSize=50` (lazy-load Tab 2 cho Khoảng cột / Đường dây / Khu vực)
- **Target Files (`src/`)**:
  - `src/app/core/services/regions-api.ts`
  - `src/app/core/layout/sidebar/` (`sidebar.ts`, `sidebar.html`, `sidebar.scss`) + `src/app/core/layout/shell/_layout-page.scss`
  - `src/app/features/gis/` (`data-access/gis-api.ts`, `data-access/gis-map-view.ts`, `components/gis-toolbar/gis-toolbar.html`, `components/gis-detail-panel/*`, `pages/gis-monitoring/*`)
  - `src/app/app.routes.ts`, `src/app/features/monitor/**`, `src/app/features/towers/**`, `src/app/features/projects/**`, `src/app/features/pre-mission/**`, `src/app/features/analyst-review/**`, `src/app/features/drones/**`, `src/app/features/maintenance/pages/maintenance-list/**`, `src/app/features/missions/pages/mission-detail/**`

---

## 5. Out of Scope (Cấm AI tự ý thêm)

- Không thay đổi contract BE/DB hay file dưới `docs/contracts/` (trừ `HANDOFF.md` nếu phát sinh delta, nhưng đợt này 100% FE-only).
- Không sửa `src/app/shared/errors/business-error-messages.ts`.
- Không tự commit hoặc push git khi chưa có lệnh.
- Không sửa các test khóa ngoài phạm vi đã duyệt trong `Q1`.
