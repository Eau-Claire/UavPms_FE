# [FE-REQ-201] Tuyến dây 110kV, khoảng cột, towerType và import 7 cột (V3)

- **Req ID**: `FE-REQ-201`
- **Status**: `FROZEN` (Human Owner 2026-12-07, JUDGE vòng 2 PASS @`edd93f0`) — retro-spec: code trước do prompt overnight 2026-12-06/07, Human Owner duyệt bù 2026-12-07; §6 "Quyết định tạm" đã được JUDGE chấp nhận
- **Risk Tier**: `Tier 1 (GIS + RBAC)`
- **Owner (BA/PO)**: Human Owner
- **Named Approver (Judge)**: phiên `pr-review-judge` độc lập — vòng 2 PASS @`edd93f0` (2026-12-07)
- **Data Classification**: `Sensitive` (tọa độ cột, hình học khoảng cột)
- **Hợp đồng nguồn**: BE `9d4fc44` (`BE-REQ-201`), `HANDOFF.md` D-13
- **Commits**: `52f3ef1`, `6277810`, `871488a`

> Retro-spec: mô tả ĐÚNG những gì đã code, không thêm tính năng. Mọi điểm chưa chắc được ghi ở §6 "Quyết định tạm".

---

## 1. Problem & Goal

BE V3 gắn mỗi cột điện vào một **tuyến dây 110kV** (thứ tự `sequenceOrder`) và tự sinh **khoảng cột** (span) giữa 2 cột liền kề. FE phải: đổi `poleType → towerType`, quản lý tuyến (SystemAdmin/Manager), nhập cột theo file 7 cột mới và vẽ khoảng cột trên bản đồ local.

## 2. Hard Constraints

- **HC-01**: Bản đồ chỉ qua `shared/gis/local-gis.ts` (PMTiles local / schematic) — không tile/CDN ngoài (`C-01`).
- **HC-02**: Không log tọa độ/payload GIS; không bịa giá trị thiếu (`null` → `—`).
- **HC-03**: Không nuốt lỗi `401/403/404/5xx` thành rỗng; hiện lỗi thật (toast / error state).
- **HC-04**: Chỉ `SystemAdmin`/`Manager` vào `/lines*` (BE là authority).
- **HC-05**: Màn danh sách theo Quiet Chrome: bảng chỉ có hành động "Chi tiết"; trạng thái là chữ màu ngữ nghĩa.
- **HC-06**: Điện áp tuyến cố định 110kV (BE `INVALID_VOLTAGE_LEVEL`).

## 3. Functional Requirements

- **FR-001 [Event]**: WHEN FE nhận DTO cột (`/towers*`, `/gis/infrastructure`, MF01, bảo trì, bất thường), THE normalizer SHALL đọc `towerType` (không còn `poleType`), `transmissionLineId`, `transmissionLineCode`, `sequenceOrder`.
- **FR-002 [Event]**: WHEN người dùng tạo/sửa cột, THE `TowerFormDialog` SHALL bắt buộc chọn tuyến và nhập `sequenceOrder` (số nguyên ≥ 1); `regionId` lấy theo khu vực của tuyến.
- **FR-003 [Event]**: WHEN người dùng tải mẫu/nhập file, THE import SHALL dùng header `TransmissionLineCode,TowerCode,Latitude,Longitude,TowerType,Address,SequenceOrder`, khớp tuyến theo mã (không phân biệt hoa thường), kiểm tra trùng mã cột **theo tuyến**, WGS84 và `SequenceOrder` tùy chọn (≥ 1).
- **FR-004 [Event]**: WHEN người dùng lọc danh sách cột, THE `TowerList` SHALL hỗ trợ lọc theo tuyến và hiển thị cột Tuyến/Thứ tự.
- **FR-005 [Config]**: WHERE role là `SystemAdmin`/`Manager`, THE app SHALL hiện mục sidebar "Tuyến dây" và cho vào `/lines`, `/lines/:id`; role khác bị `roleGuard` chặn.
- **FR-006 [Event]**: WHEN mở `/lines`, THE `LineList` SHALL liệt kê tuyến (phân trang 1-based, lọc khu vực/tìm kiếm/hoạt động), cho tạo tuyến, mỗi dòng chỉ có "Chi tiết".
- **FR-007 [Event]**: WHEN mở `/lines/:id`, THE `LineDetail` SHALL hiện thông tin tuyến, cột đang hoạt động theo thứ tự, cột ngừng hoạt động tách riêng, danh sách khoảng cột (`GET /spans?transmissionLineId=`), và cho Chỉnh sửa / Xóa tuyến / Sắp xếp lại cột (`PUT /lines/{id}/towers/reorder {orderedTowerIds}`).
- **FR-008 [Event]**: WHEN mở chi tiết cột, THE `TowerDetail` SHALL hiện tuyến (link `/lines/:id`) và thứ tự.
- **FR-009 [Event]**: WHEN `GET /gis/infrastructure` trả `lines[]`/`spans[]`, THE `GisApi` SHALL chuẩn hóa khoảng cột thành đường `[lng, lat]`, và `GisMonitoring` SHALL vẽ lớp "Khoảng cột" (GeoJSON local, nét liền), bật/tắt bằng checkbox trong panel "Chú giải" (mặc định bật), giữ lớp khi đổi style PMTiles ↔ schematic.
- **FR-010 [Error]**: IF khoảng cột thiếu `id`, có đỉnh không hợp lệ (NaN, ngoài WGS84, `0,0`) hoặc < 2 đỉnh, THEN THE `GisApi` SHALL bỏ cả khoảng (không vẽ một phần).
- **FR-011 [Error]**: IF đọc cột/tuyến ngoài phạm vi, THEN BE trả `404` và FE SHALL hiện "không tìm thấy" (bỏ nhánh 403 "ngoài khu vực" cũ).
- **FR-012 [Error]**: IF BE trả mã lỗi V3 (`DUPLICATE_LINE_CODE`, `DUPLICATE_TOWER_CODE`, `LINE_HAS_TOWERS`, `TOWER_LINE_REGION_MISMATCH`, `INVALID_TOWER_REORDER_LIST`, `INVALID_VOLTAGE_LEVEL`, `RESOURCE_IN_ACTIVE_MISSION`, `REGION_OUTSIDE_MANAGER_SCOPE`), THEN FE SHALL hiện thông báo tiếng Việt đã ánh xạ (không lộ message thô).

## 4. API / RBAC Contract

- `GET/POST /lines`, `GET/PUT/DELETE /lines/{id}` (`includeInactive`), `PUT /lines/{id}/towers/reorder`, `GET /spans`, `GET /spans/{id}`, `/towers*` (V3 fields), `GET /gis/infrastructure` (`towers`, `lines`, `spans`, `anomalies`, `alerts`).
- Ghi tuyến: `SystemAdmin`, `Manager` (`rbac-matrix.md` V3). Đọc ngoài phạm vi: `404`.
- `LinesApi` đặt ở `core/services` (dùng chung cho towers + projects), re-export trong `features/towers/data-access`.

## 5. Out of Scope

- Sửa/xóa khoảng cột thủ công (BE tự sinh). Bản đồ online. Popup chi tiết khoảng cột trên GIS. D-15..D-18 (BE-REQ-203..206).

## 6. Quyết định tạm (chờ Human xác nhận)

1. `regionId` của cột suy ra từ tuyến đã chọn (form không còn ô khu vực riêng).
2. Khi sửa cột, giữ nguyên `isActive` hiện tại (form không đổi trạng thái).
3. Icon sidebar "Tuyến dây" = `branches` (icon đã đăng ký trong `provideNzIcons`; `node-index` của commit đầu không đăng ký nên hiện trống).
4. Lớp khoảng cột tắt/bật trong panel "Chú giải" (không thêm nút toolbar vì UI-POLISH-05 cố định 3 nút).
5. Màu khoảng cột `#10387d` (trùng viền cột), nét liền, rộng 2px.
6. `GisDataSnapshot` thêm `lines`/`spans` bắt buộc — 2 assertion `toEqual` cũ ở `gis-api.spec.ts` được bổ sung `lines: [], spans: []` (mở rộng, không nới).
7. Các mã lỗi của BE-REQ-202 được thêm sẵn trong commit `52f3ef1`.
