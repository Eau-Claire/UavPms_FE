# [FE-REQ-209-ward-only-regions] Quản lý và Bộ chọn Khu vực Chỉ Cấp Phường (`Ward`)

- **Req ID**: `FE-REQ-209-ward-only-regions` *(bất biến, không tái sử dụng)*
- **Status**: `FROZEN (Control Tower Approved 2026-12-08)`
- **Risk Tier**: `Tier 2 (UI/Business — Master Data & Region Pickers)`
- **Owner (BA/PO)**: `Human Owner`
- **Named Approver (Judge / Tech-Security)**: `Independent Judge + Human Owner`
- **Data Classification** *(theo `docs/AI_SECURITY_AND_GOVERNANCE.md`)*: `Internal`
- **Related Specs / Contracts**: `BE-REQ-209` (`FROZEN`), `BE-REQ-208` (`FROZEN`), `D:\UavPms_BEE\docs\contracts\HANDOFF.md` (`D-21`, `D-22`).

---

## 1. Problem & Goal (What & Why)

- Đối chiếu Q-01 / Q-01b kế hoạch demo TP.HCM và `BE-REQ-209` (`HANDOFF.md` `D-22`): hệ thống áp dụng địa giới hành chính **2 cấp** (`City`/`Province` chỉ dùng để gom nhóm kỹ thuật; `Ward`/`Commune` là **vùng vận hành duy nhất**).
- Ở BE (`BE-REQ-209`):
  - `POST /api/v1/regions` và `PUT /api/v1/regions/{id}` **bắt buộc** trường `type`, `parentId` (khi là Cấp 2) và hỗ trợ `description` (≤ 500 ký tự, nullable). Form tạo/sửa vùng FE cũ chưa gửi `type`/`parentId` sẽ bị BE trả `400 REGION_TYPE_INVALID`.
  - 6 điểm đầu vào (`TransmissionLine`, `Tower`, `InspectionProject`, `Uav`, `PreMissionAssessment` MF01, `UserGeographicScopes`) chỉ nhận vùng Cấp 2 đang hoạt động (`400 REGION_LEVEL_NOT_OPERATIONAL` / `400 REGION_INACTIVE`); ngừng hoạt động vùng đang có tài sản/vùng con trả `409 REGION_HAS_ACTIVE_ASSETS`.
- Mục tiêu FE tối thiểu (4 phạm vi):
  1. Màn hình quản lý khu vực (`/admin/regions` — `RegionManagement`) chỉ liệt kê các **Phường** (`GET /regions?type=Ward` kèm lọc phòng vệ cấp 2), ẩn hoàn toàn dòng gốc kỹ thuật TP.HCM (`City`/`Province`).
  2. Form tạo/sửa khu vực chỉ có **Mã**, **Tên**, **Mô tả** (`description` ≤ 500, nullable); `type` luôn gửi `'Ward'`; `parentId` ẩn và tự động gán bằng ID vùng cấp 1 duy nhất đang hoạt động lấy từ `GET /regions?type=City` (tuyệt đối không hardcode mã/tên/ID TP.HCM). Giữ hỗ trợ ngừng/kích hoạt lại theo `PATCH /regions/{id}/status` (`BE-REQ-208`).
  3. Mọi ô chọn vùng/khu vực trên toàn app (Header `FacilityStore`, tuyến, cột, UAV, dự án, MF01, báo cáo, nhiệm vụ, GIS, gán phạm vi người dùng `UserScopeDialog`) chỉ liệt kê **Phường (`Ward`) đang hoạt động**, KHÔNG hiện TP.HCM hay cấp Tỉnh nào, KHÔNG có nút `"Chọn cả tỉnh/TP"`.
  4. Hiển thị thông báo tiếng Việt rõ cho các mã lỗi `BE-209` (`REGION_LEVEL_NOT_OPERATIONAL`, `REGION_INACTIVE`, `REGION_HAS_ACTIVE_ASSETS` và nhóm lỗi `REGION_TYPE_INVALID`, `REGION_PARENT_REQUIRED`, `REGION_PARENT_INVALID`).

---

## 2. Hard Constraints (`HC-xx` — Bất biến, Vi phạm = Fail)

- **HC-01 (`C-01` Local-Only GIS)**: Không dùng bản đồ/tile/CDN ngoài; mọi bản đồ giữ nguyên qua `src/app/shared/gis/local-gis.ts`.
- **HC-02 (`C-02` 5 Role & RBAC)**: Giữ đúng 5 role chuẩn (`SystemAdmin`, `Manager`, `Inspector`, `Analyst`, `Technician`). Route `/admin/regions` giữ `ROUTE_ROLES.systemSettings` (`SystemAdmin`); `UserScopeDialog` chỉ cho `SystemAdmin`/`Manager` lưu.
- **HC-03 (`C-03`, `C-05` Zero Hardcode & Zero Error Swallowing)**: Không hardcode mã/tên/ID TP.HCM; không nuốt lỗi `401/403/404/409/5xx` thành mảng rỗng hay thành công giả; không bịa giá trị thay thế cho trường thiếu (dùng `—`), không dùng `"N/A"`; không log JWT, email thật hoặc payload thô.
- **HC-04 (`C-06` Code Discipline)**: Code tuyến tính `if/return` tối đa 2 cấp, không nested ternary; tái sử dụng `src/app/shared/utils/` và `src/app/shared/errors/business-error-messages.ts`; dùng hằng `REGION_TYPE_WARD = 'Ward'` / `REGION_TYPE_CITY = 'City'` (không magic string rải rác).
- **HC-05 (`C-07` SDD & Contract Boundary)**: Không sửa `specs/`, `.specify/memory/constitution.md` hay test đã khóa trong `.claude/locked-tests.txt` ở pha `CODE`; không tự tạo route BE mới (chỉ dùng route sẵn có của `BE-REQ-208`/`BE-REQ-209`).

---

## 3. Functional Requirements (Cú pháp EARS)

- **FR-001 [Event — Danh sách Phường tại `/admin/regions`]**:
  WHEN người dùng mở `/admin/regions` hoặc bấm `Làm mới`, THE `RegionManagement` SHALL gọi `RegionsApi.listAll({ includeInactive: true, type: 'Ward', refresh: true })` (`GET /api/v1/regions?page=...&pageSize=100&includeInactive=true&type=Ward`), lọc phòng vệ loại bỏ mọi bản ghi có `type` là `City` hoặc `Province`, hiển thị bảng chỉ gồm các Phường (cả `Hoạt động` và `Ngừng hoạt động`), giữ nguyên bộ lọc tìm kiếm và lọc trạng thái.

- **FR-002 [Event/Error — Form tạo/sửa Phường & tự động gán `parentId`]**:
  - WHEN mở form tạo/sửa khu vực trên `RegionManagement`, THE `RegionManagement` SHALL chỉ hiển thị 3 ô nhập liệu: `Mã khu vực` (`code`, bắt buộc, ≤ 50 ký tự), `Tên khu vực` (`name`, bắt buộc, ≤ 200 ký tự), `Mô tả` (`description`, tùy chọn, ≤ 500 ký tự); ẩn hoàn toàn `type` và `parentId`.
  - WHEN tải màn hình hoặc trước khi lưu, THE `RegionManagement` SHALL lấy danh sách vùng cấp 1 đang hoạt động qua `GET /api/v1/regions?page=1&pageSize=100&type=City` (tuyệt đối không hardcode mã/tên/ID TP.HCM).
  - WHEN người dùng lưu hợp lệ, THE `RegionsApi` SHALL gửi body `{ code, name, type: 'Ward', parentId, description }` (trong đó `description` trim rỗng → `null`; khi tạo mới dùng `parentId` của vùng `City` duy nhất đang hoạt động; khi chỉnh sửa ưu tiên `current.parentId` nếu có, không có thì dùng vùng `City` duy nhất đang hoạt động) tới `POST /api/v1/regions` hoặc `PUT /api/v1/regions/{id}` (không gửi trường thừa `regionCode`).
  - IF `GET /regions?type=City` lỗi HTTP hoặc trả về `0` vùng hoặc `> 1` vùng `City` đang hoạt động (khi cần tự gán `parentId`), THEN THE `RegionManagement` SHALL chặn gửi form và hiển thị thông báo lỗi tiếng Việt rõ (không fallback hardcode).

- **FR-003 [Event/Error — Ngừng / Kích hoạt lại Phường (`BE-REQ-208`)]**:
  WHEN `SystemAdmin` bấm `Ngừng hoạt động` hoặc `Kích hoạt lại` trên modal chi tiết của `RegionManagement`, THE `RegionManagement` SHALL gọi `PATCH /api/v1/regions/{id}/status` với `{ isActive: false | true }`, cập nhật trạng thái trong bảng/modal và hiện toast thành công; IF BE trả `409 REGION_HAS_ACTIVE_ASSETS` hoặc `401/403/404/5xx`, THEN THE `RegionManagement` SHALL hiện toast lỗi tiếng Việt rõ qua `describeHttpError` và giữ nguyên trạng thái cũ.

- **FR-004 [State — Bộ chọn vùng dùng chung qua `RegionsApi.getAll()`]**:
  WHEN bất kỳ màn hình nào gọi `RegionsApi.getAll()` (Header `FacilityStore`, Tuyến `LineList`/`LineDetail`/`LineFormDialog`, Cột `TowerList`/`TowerDetail`/`TowerFormDialog`, Dự án `ProjectList`/`ProjectDetail`/`ProjectFormDialog`, Nhiệm vụ `MissionList`, GIS `GisApi.getRegions()`, Phạm vi người dùng `UserScopeDialog`), THE `RegionsApi` SHALL gọi `GET /api/v1/regions?page=...&pageSize=100&type=Ward` (chỉ bản ghi đang hoạt động) và lọc phòng vệ loại bỏ mọi mục có `type` là `City` hoặc `Province`.

- **FR-005 [State — Các dịch vụ gọi trực tiếp `/regions` & `FacilityStore`]**:
  - WHEN `DroneManagementApi.getRegions()`, `PreMissionApi.getRegions()`, hoặc `ReportsApi.getRegions()` tải danh mục khu vực, THE service SHALL truyền `type=Ward` trên `GET /api/v1/regions` (chỉ vùng đang hoạt động, lọc phòng vệ loại bỏ `City`/`Province`).
  - WHILE `FacilityStore` tải phạm vi người dùng từ `GET /users/{id}/geographic-scopes`, IF người dùng chỉ có vùng Cấp 1 cũ không khớp danh sách Phường hoạt động, THEN THE `FacilityStore` SHALL không hiển thị mục `City`/`Province` lên thanh chọn khu vực ở header.

- **FR-006 [Event/Error — Hộp thoại gán phạm vi người dùng (`UserScopeDialog`)]**:
  - WHEN mở `UserScopeDialog`, THE component SHALL chỉ hiển thị danh sách Phường đang hoạt động từ `RegionsApi.getAll()`, KHÔNG hiển thị TP.HCM hay cấp Tỉnh/Thành (kể cả khi `GET /users/{id}/geographic-scopes` còn trả về scope Cấp 1 cũ) và KHÔNG có nút `"Chọn cả tỉnh/TP"`.
  - WHEN lưu phạm vi (`PUT /api/v1/users/{userId}/geographic-scopes`), THE `UserScopeDialog` SHALL chỉ gửi các `regionId` thuộc tập Phường đang hoạt động đã chọn; IF BE trả lỗi (`400 REGION_LEVEL_NOT_OPERATIONAL`, `400 REGION_INACTIVE`, `403`, `5xx`), THEN THE `UserScopeDialog` SHALL hiển thị thông báo tiếng Việt qua `describeHttpError` (giữ thông báo `403` rõ quyền).

- **FR-007 [Error — Map thông báo tiếng Việt cho mã lỗi `BE-209`/`BE-208`]**:
  WHEN BE trả về `errorCode` thuộc `BE-REQ-209`/`BE-REQ-208`, THE `BUSINESS_ERROR_MESSAGES` (`src/app/shared/errors/business-error-messages.ts`) SHALL trả thông báo tiếng Việt rõ, không lộ chuỗi tiếng Anh thô:
  - `REGION_LEVEL_NOT_OPERATIONAL`: `'Chỉ được chọn khu vực cấp Phường đang hoạt động (không chọn cấp Tỉnh/Thành phố).'`
  - `REGION_INACTIVE`: `'Khu vực đã ngừng hoạt động, không thể chọn hoặc gán mới.'`
  - `REGION_HAS_ACTIVE_ASSETS`: `'Không thể ngừng hoạt động hoặc đổi cấp khu vực khi vẫn còn tuyến, cột, UAV, dự án hoặc khu vực con đang hoạt động.'`
  - `REGION_TYPE_INVALID`: `'Loại khu vực không hợp lệ.'`
  - `REGION_PARENT_REQUIRED`: `'Khu vực cấp Phường cần gắn với một Thành phố/Tỉnh đang hoạt động.'`
  - `REGION_PARENT_INVALID`: `'Khu vực cấp cha không hợp lệ hoặc đã ngừng hoạt động.'`

---

## 4. API / RBAC Contract & Target Files

- **Referenced Endpoints** *(đối chiếu `D:\UavPms_BEE\docs\contracts\api-index.md` dòng 166–171, 215–216 & `rbac-matrix.md` dòng 235–240, 269–270)*:
  - `GET /api/v1/regions` (`q: page, pageSize, search, includeInactive, type, parentId` — 5 roles: `SystemAdmin`, `Manager`, `Inspector`, `Analyst`, `Technician`)
  - `POST /api/v1/regions` (`CreateRegionRequest { code, name, type, parentId, description }` — chỉ `SystemAdmin`)
  - `PUT /api/v1/regions/{id}` (`UpdateRegionRequest { code, name, type, parentId, description }` — `SystemAdmin`, `Manager`)
  - `PATCH /api/v1/regions/{id}/status` (`SetRegionStatusRequest { isActive }` — chỉ `SystemAdmin`)
  - `GET /api/v1/users/{userId}/geographic-scopes` (5 roles)
  - `PUT /api/v1/users/{userId}/geographic-scopes` (`SetUserGeographicScopesRequest { regionIds }` — `SystemAdmin`, `Manager`)
- **Contract Sync Note**: Không thêm route mới vào `docs/contracts/openapi.draft.yaml`; file dưới `docs/contracts/` chỉ đồng bộ nguyên văn từ BE ở nhánh sync riêng (không sửa tay).
- **Target Files (`src/`, dự kiến cho pha CODE)**:
  - `src/app/models/assets.models.ts`
  - `src/app/core/services/regions-api.ts`
  - `src/app/core/facility/facility-store.ts`
  - `src/app/features/regions/pages/region-management/region-management.ts`
  - `src/app/features/drones/data-access/drone-management-api.ts`
  - `src/app/features/pre-mission/data-access/pre-mission-api.ts`
  - `src/app/features/reports/data-access/reports-api.ts`
  - `src/app/features/users/components/user-scope-dialog/user-scope-dialog.ts`
  - `src/app/shared/errors/business-error-messages.ts`

---

## 5. Out of Scope (Cấm AI tự ý thêm)

- Không viết script/UI di dời dữ liệu cũ đang gắn TP.HCM.
- Không thêm bộ chọn cấp Tỉnh/Thành phố, không thêm loại `Commune` trên form, không thêm nút `"Chọn cả tỉnh/TP"`.
- Không tạo trang chi tiết `/regions/:id` mới (giữ modal chi tiết hiện tại ở `/admin/regions`).
- Không sửa `specs/`, `.specify/memory/constitution.md`, test đã khóa trong `.claude/locked-tests.txt`, hay file ở repo BE (`D:\UavPms_BEE`).

---

## 6. Câu hỏi mở

Không có câu hỏi mở chặn duyệt.
