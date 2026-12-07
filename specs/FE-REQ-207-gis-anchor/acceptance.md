# [FE-REQ-207-gis-anchor] Agreed Acceptance Test List

- **Approved By**: Human Owner ("DUYỆT FE-REQ-207-gis-anchor", Q1–Q7 đồng ý)
- **Approved Date**: 2026-12-07
- **Trạng thái**: FROZEN — test khóa ở bước TEST.

## 1. Ánh xạ FR / HC ↔ Test (Vitest, khóa ở bước TEST)

| Mã | Given / When / Then | File test |
|---|---|---|
| `FR-001` / `FR-002` | Cột có lỗi Tower 3 (Pending) + 4.5 (Resolved) → `medium`; chỉ Rejected → `null`; lỗi Span không tính vào cột | `src/app/features/gis/data-access/gis-hierarchy.spec.ts` |
| `FR-003` | Span `openAnomalyCount 2, maxSeverity 4.5` → `high`; `0 / null` → `null` | `gis-hierarchy.spec.ts` |
| `FR-004` | Tỉnh có Phường A (cột `medium`) + Phường B (span `high`) → Tỉnh `high`, A `medium`, tuyến chỉ có lỗi đóng → `null` | `gis-hierarchy.spec.ts` |
| `FR-005` | Không còn export `buildTowerClusterSource`/`buildDefectLayers`/`buildDefectIconImage`; layer `/gis` không có `cluster`, không `icon-image`, không `addImage` | `src/app/shared/gis/gis-levels.spec.ts`, `src/app/features/gis/pages/gis-monitoring/gis-monitoring-207.spec.ts` |
| `FR-006` | Layer cột: `circle-color` = trắng khi không lỗi, màu mức khi lỗi; viền `#475569`; bán kính `z9:3/12:5/15:8` +1 khi lỗi; `minzoom` 13; nhãn `minzoom` 14 | `gis-levels.spec.ts` |
| `FR-007` | Feature dây: không lỗi → màu tuyến, hệ số rộng 1; có lỗi → màu mức, hệ số 2; layer `minzoom` 11 | `gis-levels.spec.ts`, `gis-monitoring-207.spec.ts` |
| `FR-008` | `GIS_ZOOM_BANDS` = tỉnh `<9`, phường `9–<11`, tuyến `11–<13`, cột `≥13`; `zoomBandFor(8.9/9/10.9/11/12.9/13)`; layer nút tỉnh `maxzoom 9`, phường `minzoom 9 maxzoom 11`, nhãn tuyến `minzoom 11 maxzoom 13`; nút phường đặt tại tâm cột, đếm `N tuyến · M cột`; phường không cột → không nút; **Q3**: tuyến qua 2 phường → mỗi phường đếm 1, Tỉnh đếm 1 (distinct); **Q2**: cột gắn thẳng tỉnh chỉ tính ở Tỉnh, phường thiếu cha → cấp 1 | `gis-levels.spec.ts`, `gis-hierarchy.spec.ts` |
| `FR-009` / `FR-018` | `shortRegionLabel('Phường Bình Thạnh')` = `Bình Thạnh`; tên > 14 ký tự → `code`; chú giải có dòng `HCM-BT → Phường …` chỉ khi có nhãn rút gọn đang hiện; chú giải có `Cột bình thường`, 3 mức bằng chữ, `Dây có lỗi`, `bấm để xem các tuyến`, không có `Cụm cột`/`Khẩn cấp` | `gis-levels.spec.ts`, `gis-monitoring-207.spec.ts` |
| `FR-010` | Zoom 10 → gợi ý `Đang xem theo phường — bấm để xem tuyến` | `gis-monitoring-207.spec.ts` |
| `FR-011` / `FR-012` | Bấm nút phường → `fitBounds` theo cột của phường **và** thẻ Phường mở; breadcrumb `Tỉnh › Phường`; bấm Tỉnh trên breadcrumb → thẻ Tỉnh; đóng thẻ không gọi `fitBounds`/`jumpTo` | `gis-monitoring-207.spec.ts` |
| `FR-013` | Thẻ Phường: đếm tuyến/cột/khoảng cột, lỗi mở theo 3 mức, tuyến sắp theo mức lỗi giảm dần; thẻ Tuyến: tổng chiều dài = Σ `lengthMeters`; thẻ Khoảng cột: mã + chiều dài | `gis-hierarchy.spec.ts`, `gis-monitoring-207.spec.ts` |
| `FR-014` | Tách `Đang mở`/`Lịch sử` (Resolved/Rejected), mới nhất trước, trang 10; thẻ Cột tab Lịch sử gọi `TowersApi.history(id, {page:1,pageSize:10})`; lỗi 500 → hiện thông báo lỗi | `gis-hierarchy.spec.ts`, `gis-monitoring-207.spec.ts` |
| `FR-015` | Ô `Tỉnh/Thành` chỉ vùng cấp 1 có cột; chọn tỉnh → ô `Phường/Xã` chỉ phường con có cột, `getAllGisData({administrativeAreaId})`; `Tuyến` theo vùng đã chọn | `gis-hierarchy.spec.ts`, `gis-monitoring-207.spec.ts` |
| `FR-016` | Bật `Chỉ hiện tài sản có lỗi` → feature cột/dây/nhãn/nút chỉ còn phần có lỗi mở | `gis-monitoring-207.spec.ts` |
| `FR-017` | Tìm `VT01-VT02` → kết quả khoảng cột; `182` → tuyến; chọn → mở thẻ | `gis-hierarchy.spec.ts`, `gis-monitoring-207.spec.ts` |
| `FR-019` | Thanh thống kê vẫn có `Cột điện`/`Sự cố`/`Cảnh báo` | `gis-monitoring-207.spec.ts` |
| `FR-020` | Parse `targetAssetType`, `spanId`, `spanCode`, `anchor*`, `openAnomalyCount`, `maxSeverity`, `voltageKv`; `RegionsApi` đọc `parentId`/`type` | `src/app/features/gis/data-access/gis-api-207.spec.ts` |
| `HC-01` | Source/layer mới không chứa `http(s)://` | `gis-levels.spec.ts` |
| `HC-04` | Không lỗi mở → màu trung tính (không thuộc họ đỏ/cam/vàng) | `gis-levels.spec.ts` |

## 2. Test khóa FE-REQ-206 phải đổi (FE-REQ-207 supersede theo Human Owner 2026-12-07)

Lý do ghi vào `.claude/locked-tests.txt`: *"FE-REQ-207 supersede theo Human Owner 2026-12-07 (bỏ icon cảnh báo, cluster, popup; trạng thái bằng màu tài sản, zoom theo cấp, lọc 2 cấp)"*.

| File | Case | Đổi |
|---|---|---|
| `src/app/shared/gis/local-gis-ux.spec.ts` | FR-003 cluster source/layer, schematic chỉ circle | Xóa (thay bằng `gis-levels.spec.ts` FR-006/FR-008) |
| | FR-007 tóm tắt Emergency, icon RGBA, layer vòng Emergency | Xóa phần Emergency/icon; giữ ngưỡng `severityLevel` + màu |
| | HC-01 dùng `buildTowerClusterSource`/`buildDefectLayers` | Đổi sang builder mới |
| `src/app/features/gis/pages/gis-monitoring/gis-monitoring-ux.spec.ts` | FR-003/005 `towerFeatures().color` = màu tuyến | Màu cột = trắng / mức lỗi |
| | FR-007 `defectFeatures` | Xóa |
| | FR-008 `#gis-filter-region` phẳng | Đổi sang `#gis-filter-province` / `#gis-filter-ward` |
| | FR-009 chú giải `Khẩn cấp`, `Cụm cột` | Đổi theo FR-018 |
| | FR-004 popup `buildTowerPopupContent` | Xóa (thẻ chi tiết FR-013 thay popup) |

## 3. Kiểm tay (browser, stack local)

- `/gis` dữ liệu thật: z8 thấy nút TP.HCM; z10 nút phường `N tuyến · M cột`; z12 dây + nhãn mã tuyến; z14 chấm cột + nhãn VT01; cột/dây có lỗi đổi màu; bấm mỗi tầng → zoom + thẻ; tab Lịch sử cột tải được; Console sạch.
