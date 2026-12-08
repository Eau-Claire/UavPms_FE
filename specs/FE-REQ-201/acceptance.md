# [FE-REQ-201] Agreed Acceptance Test List (retro-spec)

- **Approved By**: Human Owner (duyệt bù 2026-12-07) — test viết cùng code do prompt overnight, KHÔNG theo RED → LOCK → GREEN.
- **Trạng thái**: code-verified, chờ JUDGE độc lập.

## 1. Ánh xạ FR / HC ↔ Test

| Mã | Given / When / Then | File test | Trạng thái |
|---|---|---|---|
| `FR-001` | Given DTO có `towerType` + trường tuyến, When normalize, Then model có `towerType`, `transmissionLineId/Code`, `sequenceOrder` | `towers-api` / `gis-api.spec.ts` / `maintenance` / `pre-mission` specs | GREEN |
| `FR-002` | Given form cột, When chưa chọn tuyến hoặc `sequenceOrder` < 1, Then không submit; When hợp lệ, Then `regionId` = khu vực của tuyến | `tower-form-dialog.spec.ts` | GREEN |
| `FR-003` | Header 7 cột; khớp tuyến không phân biệt hoa thường; trùng mã theo tuyến; WGS84; `SequenceOrder` ≥ 1 | `tower-excel-import.spec.ts` | GREEN |
| `FR-004` | Lọc theo tuyến; lỗi tải tuyến hiện thật | `tower-list.spec.ts` | GREEN |
| `FR-005` / `HC-04` | `SystemAdmin`/`Manager` có `/lines`; Inspector/Analyst/Technician không có | `route-access.spec.ts`, `sidebar.spec.ts` | GREEN |
| `FR-006` / `HC-05` | Bảng tuyến chỉ có "Chi tiết" | `line-list.spec.ts` | GREEN |
| `FR-007` | Cột theo thứ tự, cột ngừng tách riêng, spans từ `GET /spans`; reorder gửi `['t2','t1']` | `line-detail.spec.ts` | GREEN |
| `FR-008` / `FR-011` | Chi tiết cột hiện tuyến; `404` → không tìm thấy; `403` → lỗi thật | `tower-detail.spec.ts` | GREEN |
| `FR-009` | `lines`/`spans` được chuẩn hóa `[lng, lat]`; checkbox "Khoảng cột" trong Chú giải bật/tắt lớp; toolbar vẫn 3 nút | `gis-api.spec.ts`, `gis-monitoring.spec.ts` | GREEN |
| `FR-009` / `HC-01` | `setLocalGisLines` vẽ nhiều LineString vào 1 source local, nét liền, ẩn bằng tập rỗng, khôi phục sau `style.load` | `local-gis.spec.ts` | GREEN |
| `FR-010` | Bỏ khoảng có đỉnh `0,0` / NaN / ngoài WGS84 / < 2 đỉnh / thiếu id | `gis-api.spec.ts` | GREEN |
| `FR-012` | `409 RESOURCE_IN_ACTIVE_MISSION`, `LINE_HAS_TOWERS` hiện thông báo đã ánh xạ | `line-detail.spec.ts`, `business-error-messages.v3.spec.ts` | GREEN |
| `HC-01` | Không URL map/CDN ngoài | `npm run check:policy` | PASS |
| `HC-03` | `listAll` tuyến / `loadExistingTowerKeys` không nuốt lỗi | `lines-api.spec.ts`, `tower-list.spec.ts` | GREEN |

## 2. Chưa có test (ghi nhận cho JUDGE)

- E2E Playwright cho `/lines` và lớp khoảng cột trên bản đồ thật (jsdom không có WebGL nên không vẽ được thật).
