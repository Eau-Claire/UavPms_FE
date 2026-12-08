# [FE-REQ-206-gis-ux] Bản đồ GIS gọn cho ~370 cột / 41 tuyến 110kV

- **Req ID**: `FE-REQ-206-gis-ux`
- **Status**: `FROZEN (Human Owner "DUYỆT FE-REQ-206-gis-ux" 2026-12-07)`
- **Risk Tier**: `Tier 1 (GIS)`
- **Owner (BA/PO)**: Human Owner
- **Named Approver (Judge)**: phiên JUDGE độc lập + Human Owner (GIS là vùng cần Human duyệt)
- **Data Classification**: `Sensitive` (tọa độ GIS, lỗi)
- **Phạm vi**: chỉ **Phần A** (`FR-001..FR-011`). Phần B (anchor lỗi, tô khoảng cột theo severity, tìm mã khoảng cột) và lọc 2 cấp Tỉnh → Phường tách sang `FE-REQ-207-gis-anchor` sau `BE-REQ-207` (Human Owner 2026-12-07).

---

## 1. Problem & Goal

- Một tọa độ ngoài vùng phủ `/maps/evnspc-south-z12.pmtiles` (lat 8–16.2, lng 102–109.6) làm cả bản đồ `/gis` tụt sang lưới schematic trắng (`resolveLocalMapMode`).
- Cột vẽ bằng DOM `Marker` (icon cố định, không gom cụm, không co theo zoom). Dữ liệu thật: ~370 cột (TP.HCM ~290), khoảng cột ~300 m, 41 tuyến 110kV → zoom xa thành một khối icon chồng nhau, chậm.
- Mục tiêu: nền PMTiles luôn hiện khi tải được; cột gom cụm ở zoom xa, chấm nhỏ theo màu tuyến ở zoom gần; lỗi/cảnh báo nổi bật theo severity; lọc Khu vực → Tuyến và tự căn khung.

---

## 2. Hard Constraints

- **HC-01** (`C-01`): Mọi bản đồ qua `src/app/shared/gis/local-gis.ts`; không tile/glyph/sprite/URL ngoài. Icon trên bản đồ tạo bằng canvas/`addImage` cục bộ, không tải sprite ngoài.
- **HC-02** (`C-03`): Không log tọa độ, payload GIS. Không bịa dữ liệu: thiếu `towerType`/`address`/`transmissionLineId` → hiện `—`/`Thiếu dữ liệu`; cột thiếu tuyến dùng màu trung tính.
- **HC-03** (`C-06`): Hàm thuần (màu tuyến, bán kính, mức severity, quy tắc fallback, đếm điểm ngoài vùng) đặt trong `src/app/shared/gis/` (dùng chung); tối đa 2 cấp lồng; hằng số có tên.
- **HC-04**: Đỏ (và họ đỏ/cam/vàng) **chỉ** dùng cho lỗi/cảnh báo; bảng màu tuyến không chứa các màu này.
- **HC-05** (`C-02`): Không lọc quyền ở FE; dữ liệu bản đồ = đúng những gì `GET /gis/infrastructure` trả theo phạm vi user. Lỗi `403/5xx` hiện thông báo, không thành bản đồ rỗng im lặng.
- **HC-06**: WCAG 2.2 AA cho thanh lọc/chú giải/popup (label, bàn phím, focus); severity luôn kèm chữ. Nhấp nháy Emergency tắt khi `prefers-reduced-motion: reduce`.

---

## 3. Functional Requirements — Phần A

- **FR-001 [State] Fallback**: THE `resolveLocalMapMode` SHALL trả `pmtiles` bất kể điểm nằm ngoài vùng phủ; chỉ trả `schematic` khi được yêu cầu `schematic`. Schematic chỉ bật khi PMTiles lỗi tải (`attachLocalPmtilesFallback`, giữ bỏ qua `AbortError`) hoặc không tạo được map (không WebGL).
- **FR-002 [Event] Badge ngoài vùng**: WHEN dữ liệu GIS nạp xong và có N > 0 cột hợp lệ nằm ngoài `EVNSPC_COVERAGE_BOUNDS`, THE `/gis` SHALL hiện badge `N điểm ngoài vùng bản đồ nội bộ` và vẫn vẽ các điểm đó trên nền trống. N = 0 → không hiện badge.
- **FR-003 [State] Cột gom cụm**: THE `/gis` SHALL vẽ cột bằng GeoJSON source `cluster: true` (`clusterRadius` 40, `clusterMaxZoom` 13) thay DOM `Marker`: cụm = vòng tròn kèm số đếm; cột lẻ = `circle`, `circle-radius` nội suy tuyến tính theo zoom (z9: 3 → z12: 5 → z15: 8 px), viền trắng 1.5 px, màu theo tuyến (FR-005). Nhãn mã cột chỉ hiện từ zoom ≥ 14.
- **FR-004 [Event] Click / hover**: WHEN click cụm, THE map SHALL zoom vào cụm (`getClusterExpansionZoom`). WHEN click cột lẻ, THE map SHALL mở popup: mã cột, tuyến (mã – tên), loại cột, địa chỉ, số lỗi đang mở, link `Chi tiết` → `/towers/:id?from=gis`; đồng thời chọn cột như drawer hiện có. WHEN hover cột/cụm/khoảng cột, con trỏ SHALL là `pointer`.
- **FR-005 [State] Màu tuyến**: THE hàm `lineColorFor(transmissionLineId)` SHALL trả 1 màu xác định (cùng id → cùng màu mọi lần tải) từ bảng categorical `--color-gis-line-1..8` (thêm vào `src/styles.scss` + `docs/UI_DESIGN_TOKENS.md`); id rỗng/null → `--color-gis-line-none` `#94a3b8`. Bảng 8 màu (Human Owner duyệt Q3): `#1d4f91 #0891b2 #7c3aed #0f766e #4d7c0f #475569 #a21caf #0369a1`.
- **FR-006 [State] Khoảng cột theo tuyến**: THE lớp khoảng cột SHALL vẽ cùng màu tuyến (thuộc tính `color` trên từng feature), `line-width` nội suy theo zoom (z10: 1 → z15: 3 px). `setLocalGisLines` mở rộng nhận màu theo feature mà không phá chữ ký cũ.
- **FR-007 [State] Lỗi/cảnh báo trên cột**: WHERE cột có bất thường đang mở hoặc cảnh báo Active, THE map SHALL vẽ 1 icon ≤ 18 px phía trên cột, màu theo mức cao nhất của cột: `Thấp` (< 2.5) vàng `#ca8a04` / `Trung bình` (2.5 – < 4) cam `#ea580c` / `Cao` (≥ 4) đỏ `#b91c1c` (thang 0–5 = SeverityWeight×5; BE hiện chỉ trả 3 hoặc 4.5). Cột có cảnh báo đang mở trong `alerts[]` (Emergency) SHALL có vòng viền nhấp nháy nhẹ. Toggle lớp `Sự cố`/`Cảnh báo` điều khiển các icon này.
- **FR-008 [Event] Thanh lọc trên bản đồ**: THE `/gis` SHALL có thanh lọc nổi `Khu vực` → `Tuyến`. `Khu vực` là 1 danh sách phẳng từ `GET /regions`, sắp theo tên, **chỉ gồm khu vực có tuyến** trong `lines[]` của `/gis/infrastructure`; `Tuyến` lấy từ `lines[]`, lọc theo khu vực đã chọn. WHEN chọn, THE map SHALL `fitBounds` theo các cột thuộc lựa chọn. Nút `Toàn bộ` = xóa lọc + fit toàn bộ dữ liệu; giữ nút `Căn giữa` = fit theo lựa chọn hiện tại. Mặc định khi mở: fit theo extent dữ liệu BE trả (BE đã giới hạn theo vùng phân quyền).
- **FR-009 [State] Chú giải**: THE panel `Chú giải` SHALL liệt kê màu từng tuyến đang hiển thị (mã tuyến), ký hiệu cụm có số, 3 mức severity (chữ + màu), ký hiệu Emergency, ký hiệu khoảng cột; giữ toggle lớp khoảng cột.
- **FR-010 [Config] Bản đồ nhỏ dùng chung**: Bản đồ ở `mission-detail`, `assessment-create`, `assessment-workspace` SHALL dùng quy tắc fallback mới (FR-001) và độ rộng đường nội suy theo zoom từ `local-gis.ts`; **giữ** pin Đầu/Giữa/Cuối (`UI_DESIGN_TOKENS.md` §4) và DOM marker ở các màn đó. Không nhân bản code style.
- **FR-011 [Error]**: IF `GET /gis/infrastructure` lỗi, THEN giữ hành vi hiện tại (thông báo + toast). IF `GET /regions` lỗi, THEN thanh lọc hiện `Không tải được khu vực` (hiện đang nuốt lỗi thành `[]` → sửa).

## 3b. Ghi nhận cho FE-REQ-207-gis-anchor (KHÔNG thuộc REQ này)

- **FR-B01**: Lỗi vẽ tại `anchorLatitude/anchorLongitude` (không GPS thô); thiếu anchor → không vẽ trên bản đồ, vẫn đếm trong popup.
- **FR-B02**: `targetAssetType = Tower` → icon trên cột (FR-007). `Span` → không icon rời; tô khoảng cột theo `maxSeverity` (dày hơn + màu severity); click khoảng cột → popup danh sách lỗi của khoảng cột.
- **FR-B03**: Ô tìm kiếm tìm mã cột, mã khoảng cột (`LN-110-HCM-182:VT01-VT02`), mã/tên tuyến → bay tới đối tượng.

---

## 4. API / RBAC Contract

- `GET /gis/infrastructure?administrativeAreaId=` — đã có `towers[].transmissionLineId`, `lines[]` (`id, regionId, lineCode, name, voltageKv, isActive`), `spans[]`, `anomalies[]`, `alerts[]` (BE `GisInfrastructureQuery.cs` @`88c1622`). Không gọi thêm `GET /lines`.
- `GET /regions` — `RegionDto` hiện **không** trả `parentId`/`type` → chưa dựng được Tỉnh → Phường; ghi `HANDOFF.md` D-20 (BE làm kèm `BE-REQ-207`).
- RBAC `/gis` không đổi. Phần A không thêm route.

---

## 5. Out of Scope

- Mục 3b (FE-REQ-207-gis-anchor). Lọc 2 cấp Tỉnh → Phường.
- Không đổi luồng vẽ vùng chọn, spatial-query, drawer chi tiết hiện có.
- Không thêm basemap/tile mới. Không đổi bản đồ telemetry/drone marker.

## 6. Quyết định tạm / backlog

- Màu tuyến lặp lại khi > 8 tuyến (41 tuyến): chấp nhận; chú giải + popup luôn có mã tuyến bằng chữ.
- `local-gis.spec.ts:139` (FE-REQ-004) đổi assertion thành `pmtiles`: FE-REQ-206 FR-001 supersede FE-REQ-004 — Human Owner duyệt 2026-12-07 (Q5).
