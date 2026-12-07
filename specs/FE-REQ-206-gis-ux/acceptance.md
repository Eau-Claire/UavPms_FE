# [FE-REQ-206-gis-ux] Agreed Acceptance Test List

- **Approved By**: Human Owner ("DUYỆT FE-REQ-206-gis-ux")
- **Approved Date**: 2026-12-07
- **Trạng thái**: FROZEN — chỉ Phần A; test khóa ở bước TEST.

## 1. Ánh xạ FR / HC ↔ Test (Vitest, khóa ở bước TEST)

| Mã | Given / When / Then | File test |
|---|---|---|
| `FR-001` | Điểm (21.0, 105.8) → `resolveLocalMapMode` = `pmtiles`; preferred `schematic` → `schematic`; lỗi PMTiles (không AbortError) → `setStyle(schematic)` 1 lần; không WebGL → `dataset.gisFallback = 'schematic'` | `src/app/shared/gis/local-gis-ux.spec.ts` |
| `FR-002` | `countOutsideCoverage([trong, ngoài, ngoài])` = 2; tọa độ hỏng không đếm; `/gis` hiện `2 điểm ngoài vùng bản đồ nội bộ`; N = 0 không hiện | `local-gis-ux.spec.ts`, `src/app/features/gis/pages/gis-monitoring/gis-monitoring-ux.spec.ts` |
| `FR-003` | `towerCircleRadiusExpression()` = `interpolate linear zoom 9→3, 12→5, 15→8`; source cột `cluster: true, clusterRadius: 40, clusterMaxZoom: 13`; layer nhãn `minzoom: 14`; `/gis` không tạo DOM `Marker` cho cột | `local-gis-ux.spec.ts`, `gis-monitoring-ux.spec.ts` |
| `FR-004` | Nội dung popup: mã cột, `mã – tên` tuyến, loại cột, địa chỉ (`—` khi thiếu), số lỗi mở, link `/towers/:id`; không chứa tọa độ thô | `gis-monitoring-ux.spec.ts` |
| `FR-005` / `HC-04` | `lineColorFor('a')` ổn định; luôn ∈ bảng 8 màu; id rỗng → trung tính; không màu nào có hue ∈ [0°,60°] ∪ [330°,360°] | `local-gis-ux.spec.ts` |
| `FR-006` | `spanLineWidthExpression()` = `interpolate linear zoom 10→1, 15→3`; feature khoảng cột mang `color` của tuyến; `setLocalGisLines` chữ ký cũ vẫn đúng | `local-gis-ux.spec.ts` |
| `FR-007` | `severityLevel(s)`: 0 & 2.49 → low, 2.5 & 3 & 3.99 → medium, 4 & 4.5 & 5 → high; alert Active → `emergency = true`; nhiều lỗi → mức cao nhất; lỗi Resolved/Rejected/Dismissed không tính | `local-gis-ux.spec.ts`, `gis-monitoring-ux.spec.ts` |
| `FR-008` | Dropdown khu vực sắp theo tên, chỉ khu vực có tuyến; chọn khu vực → dropdown tuyến chỉ còn tuyến của khu vực; chọn tuyến → `fitBounds` theo cột của tuyến; `Toàn bộ` xóa lọc + fit toàn bộ | `gis-monitoring-ux.spec.ts` |
| `FR-009` | Chú giải có mã từng tuyến đang hiện + 3 mức severity bằng chữ + Emergency + cụm | `gis-monitoring-ux.spec.ts` |
| `FR-010` | Spec hiện có của `mission-detail`/`assessment-*` vẫn xanh (hồi quy) | spec hiện có |
| `FR-011` | `GET /regions` lỗi 500 → hiện `Không tải được khu vực` | `gis-monitoring-ux.spec.ts` |
| `HC-01` | Style/layer mới không có URL `http(s)://` ngoài | `local-gis-ux.spec.ts` |

## 2. Kiểm tay (browser, stack local)

- `/gis` dữ liệu thật: nền PMTiles; z9 thấy cụm số; z15 thấy chấm + nhãn VT01; màu tuyến khác nhau; click cột có popup; Console sạch.

## 3. Test cũ phải sửa (Human Owner đã duyệt 2026-12-07, Q5)

- `src/app/shared/gis/local-gis.spec.ts:139` (FE-REQ-004) khẳng định ngoài vùng → `schematic`; mâu thuẫn FR-001 → đổi thành `pmtiles`.
- `gis-monitoring.spec.ts`: assertion dựa vào DOM `Marker` cột (nếu có) đổi sang kiểm tra source/layer.
