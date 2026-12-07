# [FE-REQ-207-gis-anchor] Agreed Acceptance Test List — bản chốt

- **Nguồn**: bản chốt cuối Human Owner 2026-12-07 (mục A–L, mockup `control-tower/mockup-gis`) + vòng G10–G16 sau khi Human Owner bấm thử 2026-12-07.
- **Trạng thái**: FROZEN — Human Owner Approved 2026-12-07 qua Control Tower (G10–G16).
- **Lý do đổi test khóa cũ ở RED G10–G16** (sẽ ghi vào `.claude/locked-tests.txt` sau duyệt): *"FE-REQ-207 vòng G10–G16 sau khi Human Owner bấm thử 2026-12-07; supersede đúng các case popover/tab/zoom/history liệt kê ở §2, không nới assertion ngoài phạm vi"*.

## 1. Ánh xạ FR / HC ↔ Test (Vitest)

File viết tắt: `levels` = `src/app/shared/gis/gis-levels.spec.ts`; `hier` = `src/app/features/gis/data-access/gis-hierarchy.spec.ts`; `page` = `src/app/features/gis/pages/gis-monitoring/gis-monitoring-207.spec.ts`; `link` = `src/app/shared/components/entity-link/entity-link.spec.ts` (mới); `api` = `src/app/features/gis/data-access/gis-api-207.spec.ts`; `basemap` = `src/app/shared/gis/local-gis.spec.ts`.

| Mã | Given / When / Then | File |
|---|---|---|
| `FR-001` | Cột có lỗi Tower 3 (Pending) + 4.5 (Resolved) → `watch`; chỉ Rejected/Dismissed → `null`; lỗi Span không tính vào cột | `hier` |
| `FR-002` | `severityLevel(4.5/4/3.9/3/0/null)` = `emergency/emergency/watch/watch/none/none`; `GIS_EMERGENCY_SEVERITY === 4`; nhãn đúng `Khẩn cấp`/`Cần theo dõi`; không còn `low/medium/high` | `levels` |
| `FR-003` | Span `openAnomalyCount 2, maxSeverity 4.5` → `emergency`; `0/null` → `null`; Tỉnh = max(Phường A `watch`, Phường B `emergency`) | `hier` |
| `FR-004` | Shell: route `/gis` không render footer; trang không có `h1`/breadcrumb lớn/`.gis-page-wrapper` card; scss `/gis` không chứa `calc(100vh` | `page`, `src/app/core/layout/shell/shell-gis.spec.ts` |
| `FR-005` | DOM thứ tự: ô tìm kiếm, `#gis-filter-province`, `›`, `#gis-filter-ward`, nhóm chip, nút `Toàn bộ`; option đầu `Tỉnh: Tất cả`/`Phường: Tất cả`; có `aria-label`; không còn `#gis-filter-line` và chữ `Chỉ hiện tài sản có lỗi`; `Toàn bộ` xóa lọc + `fitBounds` mọi cột | `page` |
| `FR-006` | Bấm thu gọn → bảng ẩn, nút `Điểm nóng (N)` hiện, `localStorage['uavpms.gis.panelCollapsed'] = 'true'`; tạo lại component với giá trị đó → vẫn thu gọn; bấm nút → mở lại | `page` |
| `FR-007` | Thẻ thống kê có `Cột`/`Sự cố`/`Cảnh báo`; nút `Phóng to`/`Thu nhỏ` gọi `zoomIn`/`zoomOut` | `page` |
| `FR-008` | DOM không có chữ `Chú giải`(nút), `Cột điện`(nút), `Căn giữa`, `Lịch sử`, `.gis-detail-drawer`; component không inject `TowersApi`; không `new Popup` | `page` |
| `FR-009` | `GIS_ZOOM_BANDS = {provinceMax:9, wardMax:12, lineMax:14}`; `zoomBandFor(8.9/9/11.9/12/13.9/14)`; layer nút tỉnh `maxzoom 9`; nút phường `9–12`; dây mờ phường `9–12` width 1.5 opacity 0.35; dây rõ `minzoom 12`; chấm cột `minzoom 12`; thẻ số lộ `12–14`; nhãn VT `minzoom 14` có `symbol-sort-key`; nút/thẻ `icon-allow-overlap false`; gợi ý theo 4 tầng | `levels`, `page` |
| `FR-010` | `maxBounds` = `EVNSPC_COVERAGE_BOUNDS`; `buildLocalBasemapStyle({ variant: 'light' })` ẩn layer POI/đường nhỏ, không thêm URL ngoài; mặc định (không tham số) giữ nguyên style cũ | `basemap`, `page` |
| `FR-011` | `pickInitialProvince`: nhiều Khẩn cấp hơn thắng; hòa → nhiều cột; hòa → tên; danh sách rỗng → `null`; trang mở → `fitBounds` cột tỉnh được chọn | `hier`, `page` |
| `FR-012` | Hằng màu: dây `#7c3aed`, watch `#ea580c`, emergency `#b91c1c`, viền ký hiệu `#1e293b`, brand `#1d4f91`; hệ số rộng dây 1 / 1.6 / 2; cột thường nền trắng viền tím; `buildGisSymbolImages()` trả 9 ảnh (3 loại × 3 trạng thái) đúng kích thước, pixel viền đúng màu mức; token `--color-gis-*` có trong `styles.scss` cùng giá trị; layer quầng sáng nằm **trước** (dưới) layer dây/cột, màu brand | `levels` |
| `FR-013` | Hover nút tỉnh → tooltip `TP. Hồ Chí Minh · 1 khẩn cấp · 2 cần theo dõi`; tooltip không chứa `<button>`/`<a>`; bấm nút tỉnh → `fitBounds` + ô Tỉnh đổi; bấm thẻ số lộ → popover Tuyến; bấm đúp tuyến → `fitBounds` tuyến; bấm cột → popover Cột; `doubleClickZoom` tắt trên đối tượng | `page` |
| `FR-014` | Popover Cột: tiêu đề `Cột VT04 · LN-110-HCM-171`, ≤ 4 dòng nội dung, `Xem chi tiết cột` → `/towers/:id`, `Chi tiết lỗi` ≤ 3 + `và N lỗi khác`; popover Khoảng cột → `/lines/:lineId?span=`; popover Tuyến có `Zoom vừa tuyến`; `Xử lý: Chờ duyệt` lấy từ trạng thái thẩm định; `Esc` đóng; mở popover mới đóng cái cũ; role Inspector → không có link `/lines` | `page` |
| `FR-015` | Đầu bảng `N khẩn cấp · M cần theo dõi` đếm theo bbox + chip | `hier`, `page` |
| `FR-016` | `buildHotspots(anomalies, bbox)`: chỉ lỗi mở trong bbox (anchor, thiếu → tọa độ cột); sắp Khẩn cấp → Pending → mới nhất; dòng `VT04 · HCM-171` / `VT02–VT03 · HCM-171`, `P. …`; `moveend` cập nhật sau debounce; bấm dòng → `flyTo` zoom ≥ 15 + popover; rỗng → `Không có lỗi đang mở trong khung nhìn` | `hier`, `page` |
| `FR-017` | Tab `Khu vực & tuyến` ở tầng Phường liệt kê `viết tắt ↔ tên` các phường trong khung; bấm dòng → như bấm nút | `page` |
| `FR-018` | Chip `Khẩn cấp` → feature chỉ còn emergency; `Chưa xử lý` → lỗi mở Pending/InReview; chip có `aria-pressed`; chip đang chọn không có nền đỏ/cam (class segmented chung) | `hier`, `page` |
| `FR-019` | Mỗi tham số `?tower=`, `?line=`, `?span=`, `?anomaly=` → `flyTo`/`fitBounds` + popover đúng loại; id không có → toast thông tin, giữ view `pickInitialProvince` | `page` |
| `FR-020` | Thanh chú giải luôn có 7 mục + `Tầng: Phường/Xã` ở zoom 10; không có nút ẩn | `page` |
| `FR-021` | `searchGisAssets('VT04 171')` khớp cột VT04 của `LN-110-HCM-171`; nhãn ghép `VT04 · LN-110-HCM-171 · P. Thạnh Mỹ Tây`; không dấu (`thanh my`); chọn vùng → `fitBounds`; placeholder `Tìm mã cột, tuyến, phường…` | `hier`, `page` |
| `FR-022` | `regionAbbreviation`: `TP. Hồ Chí Minh` → `HCM`, `Thành phố Thủ Đức` → `TD`, `Phường Bến Nghé` → `BN`, `Tân Định (cũ)` → `TD`, `Phường 12` → `12`, 1 từ → 3 chữ; trùng → `TH`, `TH2` | `levels` |
| `FR-023` | `lineBadgeLabel('LN-110-HCM-182')` = `182`, sai mẫu → 4 ký tự cuối; `lineMidpoint` theo `lengthMeters` | `levels`, `hier` |
| `FR-024` | Mỗi `type` render đúng `href` (9 case); role không có quyền (Inspector + `line`) → không có `<a>`, chỉ chữ; thiếu `id` → chữ; thiếu `label` → `—` | `link` |
| `FR-025` | Popover/Điểm nóng/tab Khu vực dùng `app-entity-link` (query `app-entity-link` trong DOM); (Q-A) `tower-list` đọc `?regionId=` → gọi API với `regionId` | `page`, `src/app/features/towers/pages/tower-list/tower-list-region-query.spec.ts` |
| `FR-026` | Parse `targetAssetType`, `spanId`, `spanCode`, `anchor*`, `openAnomalyCount`, `maxSeverity`, `voltageKv`; `RegionsApi` `parentId`/`type` (giữ) | `api` |
| `FR-027` | Popover Cột: tiêu đề/mã là chữ thường; dòng phường dùng `app-entity-link`; chỉ còn một dòng mức lỗi hoặc `Không có lỗi mở`; không có tên lỗi/`Xử lý`/danh sách/`và N lỗi khác`; cuối có đúng một `button[nz-button]` full-width `Xem chi tiết cột` điều hướng `/towers/:id`, không phải `<a>` | `page` |
| `FR-028` | Popover Tuyến/Khoảng cột cùng khung gọn; không `Zoom vừa tuyến`, không chi tiết lỗi/xử lý; đúng một `button[nz-button]` full-width `Xem chi tiết tuyến`; Inspector không có nút/link `/lines`, Manager điều hướng đúng `/lines/:id` hoặc `/lines/:lineId?span=` | `page` |
| `FR-029` | DOM tab theo thứ tự `Khu vực & tuyến`, `Điểm nóng`; tab đầu có `aria-selected="true"` và panel mặc định render danh sách khu vực/tuyến | `page` |
| `FR-030` | `.gis-side-panel` và nhãn phân cấp không chứa `→`/`›`/`>` giữa Tỉnh–Phường; dùng ` · ` hoặc thụt dòng; separator thanh lọc FR-005 vẫn giữ | `page` |
| `FR-031` | Với view ban đầu, Tỉnh/Phường, `+`/`−`, bảng trái, Điểm nóng, tìm kiếm, deep link và restore history: map gọi `flyTo`/`easeTo`/`fitBounds` với `duration: 700`, `essential: true`; reduced-motion → `duration: 0`; không gọi `jumpTo`; helper 0/1/n điểm cùng tuân thủ | `page`, `basemap` |
| `FR-032` | `doubleClickZoom.disable()`; dblclick Tuyến và Khoảng cột → `fitBounds` toàn tuyến với animation + padding trái chừa panel; click đơn vẫn mở popover; dblclick Cột/vùng/nền không gọi camera riêng | `page` |
| `FR-033` | Drill-down gọi `router.navigate` với `replaceUrl: false`; kéo/zoom tay + đổi tab dùng `replaceUrl: true`; query giữ `z`/`sel`/`tab`, deep-link `tower|line|span|anomaly|region`; Back từ chi tiết và Back từng cấp khôi phục camera/selection/popover/tab rồi animate, không về toàn vùng | `page` |
| `HC-01` | Source/layer/basemap không chứa `http(s)://`; `addImage` chỉ với id trong `GIS_SYMBOL_IMAGE_IDS` | `levels`, `page` |
| `HC-04` | Không lỗi mở → màu ký hiệu không thuộc `#ea580c`/`#b91c1c` | `levels` |
| `HC-07` | Template `/gis` không có emoji (regex khoảng Unicode emoji) và không có `nzType="search"` | `page` |
| `HC-08` | Chữ mức lỗi ngoài bản đồ có class status (`status-text`), không class `pill`/`tag`/`badge` | `page` |
| `HC-09` | URL/router call không có query `lat`/`lng` hay tọa độ thô; camera center chỉ nằm trong `history.state`; không log state/tọa độ và không thêm service | `page` |

## 2. Test khóa cũ phải đổi ở pha RED

| File | Case | Đổi |
|---|---|---|
| `gis-levels.spec.ts` | `GIS_ZOOM_BANDS` 9/11/13, minzoom thẻ/cột 11/13 | Theo FR-009 (9/12/14) |
| | `GIS_SEVERITY_COLORS` `#92400e`/`#991b1b`; viền cột `#475569`; hệ số rộng 2 cho mọi mức | Theo FR-012 |
| | Ảnh nút/thẻ 1 ảnh SDF (`buildRegionNodeIcon`/`buildLineBadgeIcon`) | Theo FR-012 (`buildGisSymbolImages`, 9 ảnh) |
| `gis-monitoring-207.spec.ts` | Thẻ chi tiết/breadcrumb/tab Lịch sử/`TowersApi.history` | Xóa (FR-008) |
| | Ô `Tuyến`, `Chỉ hiện tài sản có lỗi`, chú giải bật/tắt, `not.toContain('Khẩn cấp')` | Thay bằng FR-005/FR-018/FR-020 |
| | Gợi ý tầng và ngưỡng zoom cũ | Theo FR-009 |
| `gis-monitoring-ux.spec.ts` | Nút `Cột điện`/`Chú giải`/`Căn giữa`, panel cột | Xóa (FR-008) |
| `local-gis-ux.spec.ts` | Kiểm tra màu mức cũ | Theo FR-012 |
| `gis-hierarchy.spec.ts` | `searchGisAssets` nhãn cũ; `openBySeverity` 3 mức nếu còn | Theo FR-021/FR-002 |
| `gis-monitoring-207.spec.ts` | FR-014 đang đòi tên lỗi, `Xử lý`, link lỗi, `và N lỗi khác`, link chữ và nút `Zoom vừa tuyến` | Thay theo FR-027/FR-028 (G10/G11: popover gọn + nút `nz-button`) |
| | FR-017 đang phải bấm tab `Khu vực & tuyến` mới mở | Thay theo FR-029 (G12: tab này đứng trước và mặc định) |
| | FR-013 đang cho dblclick Cột/Khoảng cột zoom gần; Tuyến mới fit | Thay theo FR-032 (G15: chỉ Tuyến/Khoảng cột fit toàn tuyến; Cột không có camera dblclick riêng) |
| | FR-019/FR-021 chỉ kiểm `flyTo`/`fitToCoordinates`, chưa kiểm animation, URL push/replace và restore history | Mở rộng theo FR-031/FR-033 (G14/G16), giữ nguyên độ chính xác selection/popover hiện có |
| `local-gis.spec.ts` | Chưa khóa hành vi 0/1/n điểm của `fitLocalGisBounds`; implementation hiện `jumpTo` và `duration: 0` | Thêm case FR-031: `fitBounds`/`easeTo` có duration + reduced-motion, cấm `jumpTo`; không nới assertion cũ |

## 3. Kiểm tay (browser, stack local)

- `/gis` dữ liệu thật: vào thẳng tỉnh nhiều lỗi Khẩn cấp nhất (tầng Phường); không footer, không thanh cuộn trang; z8 nút tỉnh xanh; z10 nút phường trắng + dây mờ; z12 thẻ số lộ + chấm cột; z14 nhãn VT; cột lỗi to + màu đúng; hover → tooltip chữ; bấm cột → popover + link `/towers/:id` mở đúng; Điểm nóng đổi khi kéo bản đồ; thu gọn bảng → F5 vẫn thu gọn; `/gis?tower=<id>` mở popover; Console sạch.
- Vòng G10–G16: popover Cột/Tuyến/Khoảng cột gọn và nút full-width; `Khu vực & tuyến` mở mặc định; mọi camera programmatic chuyển mượt (reduced-motion = tức thời); dblclick tuyến/khoảng cột vừa khung và không bật double-click zoom mặc định; đi sâu tới Cột → mở chi tiết → Back nhiều lần khôi phục đúng từng cấp/tab/popup, URL không có tọa độ thô.

## 4. G17 — FROZEN (Approved 2026-12-07 qua Control Tower)

| Mã | Given / When / Then | File |
|---|---|---|
| FR-034 | Vào `/gis` → có toolbar/tìm kiếm/map/popover, không có bảng trái, hai tab hoặc nút mở lại, không đọc/ghi khóa panel cũ | `page` |
| FR-035 | Toolbar có đúng ba chip, mặc định Tất cả, `aria-pressed` đúng; chọn từng mức → chỉ giữ tài sản có mức gộp tương ứng | `page` |
| FR-036 | Lỗi điểm thấp + danh mục true → đỏ/Nghiêm trọng; điểm cao + false hoặc không khớp → cam/Thông thường. Nhiều lỗi trên cùng cột/span → lấy mức mở cao nhất. Lỗi đóng và `maxSeverity` không tô màu; popover/chú giải hiển thị đúng hai nhãn | `hier`, `page`, `levels` |
| FR-037 | Role chỉ có phường, không có bản ghi City → vào trang/Toàn bộ fit tất cả cột BE trả về; vùng thiếu nhãn → `—`; tập cột rỗng → trạng thái trống và giữ nền local. Chỉ có Phường/Tuyến/Cột. Logic phạm vi không chứa chuỗi cứng `HCM` hay `Hồ Chí Minh` | `hier`, `page`, `levels` |
| FR-038 / HC-09 | Giữ popover và quyền nút chi tiết, camera mượt/reduced-motion, dblclick tuyến/span fit tuyến với padding đều; dblclick cột không đổi camera. Push khi đi sâu, replace khi pan/zoom; Back giữ view/selection/popover. URL cũ có `tab` vẫn mở và bỏ qua tab; query sau thao tác không chứa tab hoặc tọa độ | `page`; giữ nguyên ca animation helper trong `basemap` |
| FR-039 | Danh mục đọc theo envelope và boolean thật; với 401/403/404/500 giữ lỗi HTTP tới UI. UI chưa tô mức lỗi, chip mức không khả dụng và có thông báo phù hợp. 200 với loại không khớp vẫn là Thông thường | `api`, `page` |

### Assertion khóa được phép cập nhật trong RED G17

| File | Phần supersede và lý do |
|---|---|
| `gis-monitoring-207.spec.ts` | FR-004/005/006/009/011/013/014/015/016/017/018/019/020/021/025/027–030/032/033 và HC-09, giới hạn ở bố cục bảng trái, tầng/lọc Tỉnh, chip/nhãn/mức lỗi, dữ liệu ngoài TP.HCM và query tab/padding cũ. Giữ kiểm tra nút, quyền, deep link, camera, push/replace và URL sạch. |
| `gis-monitoring-ux.spec.ts` | Thay kỳ vọng bộ chọn Tỉnh, nhãn mức hoặc panel/chú giải cũ khi chúng phụ thuộc hành vi bị thay. |
| `gis-levels.spec.ts`, `local-gis-ux.spec.ts` | Thay kiểm tra ngưỡng số, nhãn cũ và biểu tượng/ngưỡng tầng Tỉnh. Giữ kiểm tra màu/token, nền local và ý nghĩa của trạng thái không lỗi. |
| `gis-hierarchy.spec.ts` | Thay case tính severity từ điểm, chọn tỉnh mặc định, chip cũ và các case chỉ dành cho Điểm nóng. Giữ kiểm tra gộp tài sản, tìm kiếm và liên kết theo dữ liệu còn dùng. |
| `gis-api-207.spec.ts` | Thêm kiểm tra danh mục: route, envelope, boolean và HTTP 401/403/404/500; giữ assertion parsing của API hiện có. |

### Kiểm tay G17

1. Vào `/gis` với role demo. Kiểm tra camera fit các cột TP.HCM, tầng cao nhất là Phường, toolbar còn tìm kiếm và bộ chọn Phường, bản đồ không có bảng trái.
2. Lần lượt bấm ba chip. Đối chiếu một loại true và một loại false trong danh mục với màu cột/span, nhãn chú giải và popover.
3. Bấm đúp tuyến/span rồi bấm đúp cột. Kiểm tra fit tuyến, cột không đổi camera. Bật reduced motion và lặp lại thao tác.
4. Chọn phường rồi tuyến/cột, kéo hoặc zoom, mở chi tiết và Back. Kiểm tra view và popover được khôi phục, Back tiếp lùi theo cấp, URL không mang tọa độ. Mở deep link ở tab mới để kiểm tra fit theo selection.
