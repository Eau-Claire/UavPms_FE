# [FE-REQ-211-project-create-edit-page] Trang riêng Tạo & Chỉnh sửa Đợt kiểm tra có Bản đồ phạm vi Local GIS

- **Req ID**: `FE-REQ-211-project-create-edit-page` *(bất biến, không tái sử dụng)*
- **Status**: `FROZEN (Human Owner Approved Revision 2026-12-08)`
- **Risk Tier**: `Tier 2 (UI + Local GIS Map)`
- **Owner (BA/PO)**: `Human Owner`
- **Named Approver (Judge / Tech-Security)**: `Independent Judge + Human Owner`
- **Data Classification** *(theo `docs/AI_SECURITY_AND_GOVERNANCE.md`)*: `Internal`
- **Related Specs / Contracts**: `FE-REQ-202`, `FE-REQ-210-ux-ui-wave-1a`, `docs/contracts/api-index.md`, `docs/contracts/rbac-matrix.md`.

---

## 1. Problem & Goal (What & Why)

Đợt kiểm tra (`InspectionProject`) là thực thể cha cấp cao nhất của quy trình kiểm tra lưới điện, nhưng hiện đang tạo và chỉnh sửa qua một modal dialog nhỏ (`ProjectFormDialog`) thiếu bản đồ phạm vi và khó thao tác với nhiều đường dây.
Mục tiêu là thay thế luồng tạo/sửa qua modal bằng cặp trang chuyên dụng `/projects/new` và `/projects/:id/edit` theo bố cục 2 cột Quiet Chrome (tương đồng `/pre-mission/new`). Phạm vi Đợt kiểm tra chỉ chọn theo **Đường dây**; BE tự bung toàn bộ cột active của các đường dây đã chọn. Chọn cột lẻ thuộc luồng Kiểm tra tiền bay MF01, không thực hiện tại trang này.

---

## 2. Hard Constraints (`HC-xx` — Bất biến, Vi phạm = Fail)

- **HC-01 (`C-01` Local-Only GIS)**: Chỉ dùng `createLocalGisMap`, `setLocalGisLines`, `fitLocalGisBounds` từ `src/app/shared/gis/local-gis.ts`. Cấm bản đồ/tile/CDN ngoài; cấm log tọa độ hay payload thô.
- **HC-02 (`C-02` RBAC)**: Routes `/projects/new` và `/projects/:id/edit` phải gắn `canActivate: [roleGuard(ROUTE_ROLES.projects)]`.
- **HC-03 (`C-03`, `C-05` Contract-First & Zero Error Swallowing)**: 100% FE-only, không thay đổi contract BE/DB; dùng nguyên API `POST /projects`, `PUT /projects/{id}`, `PUT /projects/{id}/towers`, `GET /gis/infrastructure`; không nuốt lỗi HTTP (`403/404/409/5xx`), hiển thị thông báo map từ `describeHttpError`.
- **HC-04 (`C-06` & Design System / EVN Terminology)**: Component `OnPush`, standalone (không viết `standalone: true`), signals, `@if`/`@for`, không cross-import giữa các feature (`check:arch`). Dùng nhất quán thuật ngữ EVN (`Đợt kiểm tra`, `Đường dây`, `Vị trí cột`, `Khu vực`) và nút chuẩn `.app-btn-primary` / `.app-btn-secondary`.

---

## 3. Functional Requirements (Cú pháp EARS)

- **FR-001 [Event — Route riêng Tạo & Sửa Đợt kiểm tra]**:
  - WHEN người dùng bấm `Tạo đợt kiểm tra` trên `/projects`, THE `ProjectList` SHALL điều hướng sang `/projects/new`.
  - WHEN người dùng bấm `Chỉnh sửa` trên `/projects/:id`, THE `ProjectDetail` SHALL điều hướng sang `/projects/:id/edit`.
  - Không mở modal `ProjectFormDialog` ở `/projects` và `/projects/:id`.

- **FR-002 [State/Event — Bố cục 2 cột & Chọn phạm vi theo Đường dây]**:
  - WHILE mở `/projects/new` hoặc `/projects/:id/edit`, THE `ProjectForm` SHALL hiển thị bố cục 2 cột:
    - Cột trái gồm:
      1. **Thông tin đợt kiểm tra**: `Mã đợt kiểm tra`, `Khu vực`, `Tên đợt kiểm tra`, `Ngày bắt đầu`, `Ngày kết thúc` (`<app-date-input>`), `Mô tả`.
      2. **Phạm vi Đường dây**: chỉ hiển thị danh sách **Đường dây** thuộc Khu vực đang chọn; mỗi dòng có checkbox và số Vị trí cột thuộc đường dây (ví dụ `5 cột`), kèm nút `Chọn tất cả` / `Bỏ chọn`. Không hiển thị danh sách checkbox Vị trí cột, ô tìm cột, hoặc hành vi chọn cột lẻ.
    - Cột phải gồm: **Bản đồ phạm vi** (Local-only PMTiles + nút `Căn chỉnh`) vẽ các Đường dây và Vị trí cột thuộc khu vực; Đường dây đang được tick phải được tô nổi. Marker cột và bản đồ chỉ để xem phạm vi, không cho click chọn/bỏ chọn cột lẻ.

- **FR-003 [State — Chế độ Chỉnh sửa & Khóa Khu vực theo rule BE]**:
  - WHEN mở `/projects/:id/edit`, THE `ProjectForm` SHALL tải `GET /projects/{id}`, nạp sẵn thông tin và tải bản đồ/cột của khu vực đó; từ `transmissionLineId` của các cột đang thuộc phạm vi, tự động tick sẵn tập Đường dây tương ứng (loại bỏ ID trùng và bỏ qua giá trị `null`).
  - WHILE đợt kiểm tra đang ở trạng thái `Active` hoặc đã có cột trong phạm vi (`towers.length > 0`) hoặc đã có nhiệm vụ (`missions.length > 0`), THE `ProjectForm` SHALL disable ô chọn `Khu vực` (khớp rule `PROJECT_REGION_LOCKED`).
  - IF đợt kiểm tra ở trạng thái `Completed` hoặc `Cancelled` (không đạt `canEditProject`), THEN THE `ProjectForm` SHALL hiển thị trạng thái không thể chỉnh sửa và ẩn nút lưu.

- **FR-004 [Event/Error — Lưu đồng bộ & Không gọi thừa `PUT /towers`]**:
  - WHEN kiểm tra hợp lệ thất bại (thiếu trường bắt buộc hoặc ngày kết thúc < ngày bắt đầu), THE `ProjectForm` SHALL hiển thị lỗi tại trường tương ứng và không gửi request.
  - WHEN lưu ở chế độ Tạo mới, THE `ProjectForm` SHALL gọi `POST /projects` kèm `transmissionLineIds` đã chọn (nếu có), không gửi `towerIds`, rồi điều hướng sang `/projects/:id`.
  - WHEN lưu ở chế độ Chỉnh sửa, THE `ProjectForm` SHALL gọi `PUT /projects/{id}`; **chỉ gọi `PUT /projects/{id}/towers` khi tập `transmissionLineIds` thực sự thay đổi** so với các Đường dây suy ra từ phạm vi ban đầu. Request đổi phạm vi chỉ gửi `transmissionLineIds`, không gửi `towerIds`.
  - IF `POST /projects`, `PUT /projects/{id}`, hoặc `PUT /projects/{id}/towers` trả lỗi `409` (`TOWER_LOCKED_IN_PROJECT`, `PROJECT_DATE_RANGE_CONFLICT`, `PROJECT_REGION_LOCKED`, …) hoặc `4xx/5xx`, THEN THE `ProjectForm` SHALL hiển thị thông báo lỗi rõ ràng từ `describeHttpError` và giữ người dùng ở trang để xử lý.

- **FR-005 [State — Mã Đợt kiểm tra gợi ý khi tạo mới]**:
  - WHEN mở `/projects/new`, THE `ProjectForm` SHALL tự điền `projectCode` theo mẫu `DKT-YYYYMMDD-XXXX`, trong đó `YYYYMMDD` là ngày hiện tại theo giờ máy người dùng và `XXXX` gồm đúng 4 ký tự chữ in hoa hoặc chữ số được sinh để giảm khả năng trùng.
  - Người dùng SHALL có thể sửa hoặc thay thế toàn bộ mã gợi ý trước khi lưu.
  - WHEN mở `/projects/:id/edit`, THE `ProjectForm` SHALL giữ nguyên `projectCode` nhận từ BE, không sinh mã mới.

---

## 4. API / RBAC Contract & Target Files

- **Referenced Endpoints**:
  - `GET /api/v1/regions` (`RegionsApi.getAll()`)
  - `GET /api/v1/lines` (`LinesApi.listAll()`)
  - `GET /api/v1/gis/infrastructure?administrativeAreaId=<regionId>` (`ProjectScopeApi.getRegionScope()`)
  - `GET /api/v1/projects/{id}`, `POST /api/v1/projects`, `PUT /api/v1/projects/{id}`, `PUT /api/v1/projects/{id}/towers` (`ProjectsApi`)
- **Target Files (`src/`)**:
  - `src/app/app.routes.ts`
  - `src/app/features/projects/data-access/project-scope-api.ts`
  - `src/app/features/projects/pages/project-form/project-form.{ts,html,scss,spec.ts}`
  - `src/app/features/projects/pages/project-list/project-list.{ts,html,spec.ts}`
  - `src/app/features/projects/pages/project-detail/project-detail.{ts,html}`

---

## 5. Out of Scope

- Không sửa contract BE/DB hay `docs/contracts/`.
- Không thêm API mới ngoài `api-index.md`.
- Không chọn từng Vị trí cột tại trang tạo/sửa Đợt kiểm tra; chức năng đó thuộc Kiểm tra tiền bay MF01.
- Không tự commit/push code `FE-REQ-211` khi chưa có lệnh.
