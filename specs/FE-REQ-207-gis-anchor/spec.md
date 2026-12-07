# [FE-REQ-207-gis-anchor] Bản đồ GIS theo cấp nghiệp vụ, trạng thái tài sản bằng màu, thẻ chi tiết

- **Req ID**: `FE-REQ-207-gis-anchor`
- **Status**: `FROZEN (Human Owner "DUYỆT FE-REQ-207-gis-anchor" 2026-12-07, Q1–Q7 đồng ý — xem §6)`
- **Risk Tier**: `Tier 1 (GIS)`
- **Owner (BA/PO)**: Human Owner
- **Named Approver (Judge)**: phiên JUDGE độc lập + Human Owner (GIS là vùng cần Human duyệt)
- **Data Classification**: `Sensitive` (tọa độ GIS, lỗi)
- **Nguồn**: quyết định Human Owner 2026-12-07 (10 mục); contract BE `BE-REQ-207` @`37d18c2` (HANDOFF D-19, D-20).
- **Supersede**: `FE-REQ-206-gis-ux` FR-003 (cluster), FR-004 (popup MapLibre), FR-005 phần "màu cột theo tuyến", FR-007 (icon lỗi + vòng Emergency nhấp nháy), FR-008 (ô "Khu vực" phẳng), FR-009 (chú giải cụm/icon/Emergency); mục 3b (FR-B01..B03). Giữ nguyên FR-001, FR-002, FR-005 (bảng màu tuyến cho dây), FR-006 (độ rộng dây), FR-010, FR-011.

---

## 1. Problem & Goal

- FE-REQ-206 vẽ icon lỗi + vòng Emergency trên cột và gom cụm theo khoảng cách: cụm không theo ranh giới hành chính, icon chồng lên cột, lỗi trên dây (Span) không hiện.
- BE-REQ-207 đã trả lỗi neo theo tài sản (`targetAssetType`, `spanId`, `anchor*`), thống kê lỗi mở trên span (`openAnomalyCount`, `maxSeverity`) và cây khu vực (`RegionDto.parentId`, `type`).
- Mục tiêu: người dùng nhìn **màu tài sản** để biết chỗ có lỗi; zoom theo cấp **Tỉnh → Phường → Tuyến → Cột**; bấm vào đâu cũng vừa zoom vừa mở **thẻ chi tiết** có tab `Đang mở` / `Lịch sử`.

---

## 2. Hard Constraints

- **HC-01** (`C-01`): Mọi bản đồ qua `src/app/shared/gis/local-gis.ts`; không tile/glyph/sprite/URL ngoài. Không dùng `addImage`/sprite cho lớp mới (chỉ `circle`/`line`/`symbol` chữ với glyph local).
- **HC-02** (`C-03`): Không log tọa độ/payload GIS. Không bịa dữ liệu: thiếu tên/mã/ngày/chiều dài → `—`; thiếu `anchor*` không tự tính.
- **HC-03** (`C-06`): Hàm thuần có test: màu/mức/ngưỡng zoom/nhãn rút gọn ở `src/app/shared/gis/gis-style.ts`; gộp cấp Tỉnh/Phường/Tuyến + tóm tắt thẻ ở `src/app/features/gis/data-access/gis-hierarchy.ts`. Tối đa 2 cấp lồng; hằng số có tên (`GIS_ZOOM_BANDS`, `MAX_LABEL_CHARS = 14`, `HISTORY_PAGE_SIZE = 10`).
- **HC-04**: Họ đỏ/cam/vàng **chỉ** dùng cho mức lỗi mở (`#ca8a04` / `#ea580c` / `#b91c1c`, token FE-REQ-206). Không có lỗi mở → trung tính. Lỗi `Resolved`/`Rejected` không tô màu.
- **HC-05** (`C-02`): Không lọc quyền ở FE; dữ liệu = đúng `GET /gis/infrastructure` + `GET /regions` theo phạm vi user. Lỗi `403/5xx` (gồm `GET /towers/{id}/history`) hiện thông báo, không thành danh sách rỗng.
- **HC-06**: WCAG 2.2 AA cho thanh lọc, thẻ chi tiết, tab, breadcrumb, chú giải (label, bàn phím, focus, `role="tablist"`); mức lỗi luôn kèm chữ (`Thấp`/`Trung bình`/`Cao`). Không còn hiệu ứng nhấp nháy.

---

## 3. Functional Requirements

### Trạng thái tài sản

- **FR-001 [State] Lỗi mở**: THE FE SHALL coi 1 lỗi là **mở** khi trạng thái (sau ghi đè thẩm định cục bộ `AnomalyHistoryService` như hiện tại) khác `Resolved`, `Rejected`, `Dismissed`. Chỉ lỗi mở được dùng để tô màu và đếm `Đang mở`.
- **FR-002 [State] Trạng thái cột**: THE FE SHALL tính mức của cột = mức cao nhất trong các lỗi mở có `targetAssetType = Tower` và `towerId` = cột (`severityLevel`: `< 2.5` Thấp, `2.5 – < 4` Trung bình, `≥ 4` Cao). Không có lỗi mở → `null` (bình thường).
- **FR-003 [State] Trạng thái khoảng cột**: THE FE SHALL lấy mức khoảng cột từ `spans[].maxSeverity` khi `spans[].openAnomalyCount > 0`; ngược lại `null`. Danh sách lỗi của khoảng cột lấy từ `anomalies[]` có `targetAssetType = Span` và `spanId` khớp.
- **FR-004 [State] Lan mức lên cấp trên**: Mức của Tuyến / Phường / Tỉnh SHALL = mức cao nhất của mọi cột và khoảng cột mở bên trong; không có → `null`.

### Vẽ bản đồ (không icon lỗi, không cluster)

- **FR-005 [State] Bỏ lớp cũ**: THE `/gis` SHALL KHÔNG có source/layer cluster, icon lỗi, vòng Emergency, ảnh `addImage`, và không có điểm GPS rời của lỗi/cảnh báo. Không còn toggle lớp `Sự cố`/`Cảnh báo`.
- **FR-006 [State] Cột**: Cột bình thường = chấm nền trắng viền `#475569`; cột có lỗi mở = nền màu mức lỗi (viền trắng). Bán kính nội suy theo zoom như FE-REQ-206 (`z9:3 → z12:5 → z15:8`), cột có lỗi **+1 px**. Nhãn mã cột từ zoom ≥ 14.
- **FR-007 [State] Khoảng cột**: Bình thường = màu tuyến (`lineColorFor`, FE-REQ-206 FR-005) với độ rộng `z10:1 → z15:3`; có lỗi mở = màu mức lỗi, độ rộng **×2**.
- **FR-008 [State] Zoom theo cấp** (ngưỡng là hằng `GIS_ZOOM_BANDS`, dùng layer `minzoom`/`maxzoom` + GeoJSON tính sẵn):

  | Zoom | Hiện | Bấm |
  |---|---|---|
  | `< 9` | 1 nút / Tỉnh-Thành (vùng cấp 1): nhãn ngắn + `N tuyến` | fitBounds các cột của tỉnh + mở thẻ Tỉnh |
  | `9 – < 11` | 1 nút / Phường-Xã (cấp 2) tại tâm các cột của phường: nhãn ngắn + `N tuyến · M cột`; phường không có cột → không có nút | fitBounds phường + mở thẻ Phường |
  | `11 – < 13` | Dây từng tuyến (spans) + nhãn mã tuyến ở cột giữa tuyến; chưa vẽ cột | fitBounds tuyến + mở thẻ Tuyến |
  | `≥ 13` | Chấm cột + dây; nhãn mã cột từ 14 | Cột → thẻ Cột; dây → thẻ Khoảng cột |

  Nút Tỉnh/Phường và nhãn tuyến SHALL tô nền/viền theo mức lỗi mở cao nhất bên trong (FR-004); không có → trung tính.
- **FR-009 [State] Nhãn rút gọn**: Nhãn nút bỏ tiền tố `Thành phố`, `Tỉnh`, `Phường`, `Xã`; nếu phần còn lại dài hơn `MAX_LABEL_CHARS` (14) → hiện `Region.code`. Nhãn tuyến dùng `lineCode`.
- **FR-010 [Event] Gợi ý theo zoom**: WHEN zoom thay đổi, THE `/gis` SHALL hiện 1 dòng gợi ý theo tầng hiện tại (vd. `Đang xem theo phường — bấm để xem tuyến`).

### Thẻ chi tiết

- **FR-011 [Event] Bấm = zoom + mở thẻ**: WHEN bấm nút Tỉnh/Phường, nhãn/dây tuyến, cột hoặc khoảng cột (trên bản đồ, kết quả tìm kiếm, hoặc dòng trong thẻ), THE `/gis` SHALL fitBounds tới đối tượng **và** mở thẻ của nó trong drawer chi tiết hiện có (không popup MapLibre, không màn mới). Đóng thẻ không đổi zoom.
- **FR-012 [State] Breadcrumb**: Đầu thẻ SHALL có breadcrumb `Tỉnh › Phường › Tuyến › Cột/Khoảng cột` (chỉ các cấp có dữ liệu); bấm 1 cấp → mở thẻ cấp đó (FR-011).
- **FR-013 [State] Nội dung thẻ**:
  - **Tỉnh/Phường**: tên đầy đủ, cấp cha (Phường); số tuyến / cột / khoảng cột; số lỗi mở theo 3 mức; danh sách tuyến sắp theo mức lỗi giảm dần rồi `lineCode` (mã, tên, số lỗi mở; bấm → thẻ Tuyến); danh sách lỗi mở (Cột/Dây + mã tài sản, loại lỗi, mức, trạng thái, ngày; bấm → thẻ tài sản).
  - **Tuyến**: mã, tên, cấp điện áp (`voltageKv`), phường; số cột, tổng chiều dài (`Σ spans.lengthMeters`, bỏ giá trị thiếu; không có → `—`); lỗi mở theo cột/khoảng cột.
  - **Cột**: mã, tuyến (mã – tên), loại cột, địa chỉ (`—` khi thiếu), lỗi mở, link `Chi tiết` → `/towers/:id?from=gis`.
  - **Khoảng cột**: mã, chiều dài, lỗi mở của dây.
- **FR-014 [State] Tab `Đang mở` | `Lịch sử`**:
  - `Lịch sử` của Tỉnh/Phường/Tuyến/Khoảng cột = lỗi `Resolved`/`Rejected` trong `anomalies[]`, mới nhất trước, 10 dòng/trang.
  - `Lịch sử` của Cột gọi `GET /towers/{id}/history?page=&pageSize=10` (route có sẵn); lỗi HTTP → thông báo lỗi trong tab, không danh sách rỗng.
  - Mỗi dòng lỗi có nút mở chi tiết lỗi: role được vào `/ai-review` → `/ai-review/:id` (màn đó gọi `GET /anomalies/{id}`); role khác → không có nút.
  - Rỗng → `Không có lỗi đang mở` / `Chưa có lịch sử lỗi`.

### Lọc, tìm kiếm, chú giải

- **FR-015 [Event] Lọc 2 cấp**: Thanh lọc SHALL có `Tỉnh/Thành` → `Phường/Xã` (từ `RegionLookup.parentId`/`type`, chỉ vùng có cột hoặc tuyến) và `Tuyến`. Chọn Tỉnh/Phường → tải lại `GET /gis/infrastructure?administrativeAreaId=` (BE lọc cả vùng con) + fitBounds; danh sách `Tuyến` = tuyến có cột trong vùng đã chọn. Giữ `Toàn bộ` và `Căn giữa`.
- **FR-016 [State] Chỉ hiện tài sản có lỗi**: Nút bật/tắt `Chỉ hiện tài sản có lỗi` SHALL ẩn cột, khoảng cột, nhãn tuyến và nút Tỉnh/Phường không có lỗi mở.
- **FR-017 [Event] Tìm kiếm**: Ô tìm kiếm SHALL tìm theo mã cột, mã khoảng cột (`LN-110-HCM-182:VT01-VT02`), mã/tên tuyến; chọn kết quả → FR-011.
- **FR-018 [State] Chú giải**: nút Tỉnh/Phường (`bấm để xem các tuyến`), nhãn tuyến, cột bình thường, cột có lỗi (3 mức bằng chữ), dây bình thường (màu tuyến), dây có lỗi; bảng `mã → tên đầy đủ` cho các nút đang hiện trên màn hình đang dùng nhãn rút gọn.
- **FR-019 [State] Thống kê**: Thanh `Cột điện / Sự cố / Cảnh báo` giữ nguyên (chỉ số, không vẽ lên bản đồ).
- **FR-020 [Data] Parse contract**: `GisApi` SHALL đọc thêm `anomalies[]/alerts[].targetAssetType, spanId, spanCode, transmissionLineId, anchorLatitude, anchorLongitude`; `spans[].openAnomalyCount, maxSeverity, fromTowerId, toTowerId`; `lines[].voltageKv`; `towerCode` null → `''` hiển thị `—`. `RegionsApi` SHALL đọc `parentId` (thiếu → `null`), `type` (thiếu → `''`). Thiếu `targetAssetType` → coi `Tower` khi có `towerId` (dữ liệu trước BE-REQ-207).

---

## 4. API / RBAC Contract

- `GET /gis/infrastructure?administrativeAreaId=` — DTO theo BE `GisInfrastructureQuery.cs` @`37d18c2` (openapi chỉ có `operations_ApiResponse`). `anomalies[]` gồm cả lỗi đã đóng (`LoadScopedAnomaliesAsync` không lọc trạng thái).
- `GET /regions` — `RegionDto` thêm `parentId`, `type` (D-20).
- `GET /towers/{id}/history?page&pageSize` — route có sẵn, `TowersApi.history`.
- Không thêm route mới; RBAC `/gis` không đổi.

---

## 5. Out of Scope

- Vùng chọn/spatial-query/lập đánh giá tiền bay (giữ nguyên). Bản đồ nhỏ ở mission/assessment (giữ FE-REQ-206 FR-010).
- Ranh giới hành chính dạng polygon; snapping GPS; telemetry.
- Chữ trên nút/nhãn ở nền schematic (không có glyph): chỉ vẽ hình tròn/dây.

## 6. Quyết định Human Owner (2026-12-07)

- **Q1**: Ngưỡng zoom nửa mở `tỉnh < 9 | phường 9 – < 11 | tuyến 11 – < 13 | cột ≥ 13` (hằng `GIS_ZOOM_BANDS`).
- **Q2**: Cột có `regionId` là vùng cấp 1 → chỉ tính ở nút Tỉnh, không có nút Phường. Phường có `parentId` không nằm trong `GET /regions` của user (do scope) → coi như vùng cấp 1. Không gọi thêm API để lấy vùng cha.
- **Q3**: Tuyến thuộc mọi phường có ≥ 1 cột của tuyến; nút/thẻ Tỉnh đếm tuyến **không trùng** (distinct `lineId`). Có test.
- **Q4**: Bỏ popup MapLibre (FE-REQ-206 FR-004); thẻ chi tiết thay thế. **Q5**: đổi assertion `towerFeatures.color` và `#gis-filter-region`. Lý do khóa: *"FE-REQ-207 supersede theo Human Owner 2026-12-07 (bỏ icon cảnh báo, cluster, popup; trạng thái bằng màu tài sản, zoom theo cấp, lọc 2 cấp)"*.
- **Q6**: Nút `/ai-review/:id` chỉ hiện khi `canAccess(role, ROUTE_ROLES.aiReview)` (guard hiện có, không hardcode role).
- **Q7**: Bỏ ô `Khu vực / Vùng` phẳng ở panel `Cột điện`.
- Slice lớn (> 450 dòng) vì gộp 10 quyết định trong 1 REQ theo yêu cầu Human Owner.
