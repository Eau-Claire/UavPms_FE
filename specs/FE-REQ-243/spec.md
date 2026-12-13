# [FE-REQ-243] Vẽ lại đường dây / khoảng cột trên bản đồ Chi tiết nhiệm vụ

- **Req ID**: `FE-REQ-243`
- **Status**: `FROZEN` (Bu `DUYỆT FROZEN FE-REQ-243` ngày 2026-12-13 · Q-243 Phương án (a): tra `transmissionLineId` qua `GET /towers/{firstTarget.towerId}` rồi gọi `GET /spans?transmissionLineId=`)
- **Risk Tier**: `Tier 1 (GIS — vùng cần Human Owner duyệt kế hoạch)` · **Priority**: `P1`
- **Owner (BA/PO)**: Human Owner (Bu)
- **Named Approver (Judge / Tech-Security)**: Independent Judge + Human Owner (GIS)
- **Data Classification**: `Sensitive` (tọa độ hạ tầng lưới điện 110kV)
- **Baseline**: FE `48bf8e6` · BE contract `6c19252` (`= 661d265`)

---

## 1. Problem & Goal (What & Why)

Tại `mission-detail.ts:1613-1639`, `drawMissionSpans()` đọc `mission.spans` rồi lấy `spanId` đầu tiên gọi `LinesApi.getMissionSpanContext(spanId)` và vẽ qua `renderMissionSpanRoute` (`src/app/shared/gis/span-route.ts:54-67`). Từ `HANDOFF.md:51` (D-33 / BE-REQ-226), BE đã drop bảng `MissionSpans` và gỡ trường `spans` khỏi `operations_MissionDto` (`openapi.json:19416-19607`), khiến `mission.spans` luôn rỗng và bản đồ nhiệm vụ mất hoàn toàn đường dây, chỉ còn marker cột.

### So sánh 2 phương án kỹ thuật

| Tiêu chí | Phương án (a) — Lấy `transmissionLineId` từ cột mục tiêu rồi gọi `GET /spans?transmissionLineId=` *(Khuyến nghị)* | Phương án (b) — Tự nối thẳng tọa độ `targets[]` theo `sequence` trên FE (kèm nhãn sơ đồ) |
|---|---|---|
| Nguồn hình học & độ chính xác | Dùng dữ liệu thật `SpanGeometryDto` (`LineString`, `openapi.json:19810-19825`) từ `GET /spans`, đồng nhất `FE-REQ-216 FR-004` (`spanPath` trong `span-route.ts:13-24`); chỉ nối thẳng `fromTowerId → toTowerId` của bản ghi `Span` thật khi `geometry` rỗng. | Đường nối thẳng giữa tọa độ `targets` theo `sequence`; nếu tuyến gấp khúc hoặc có cột trung gian bị ngắt hoạt động sẽ vẽ cắt chéo sai địa hình thực tế và không kiểm tra được `Span` có tồn tại/active hay không. |
| Hỗ trợ đủ 5 role & ngoài vùng (D-25) | Đạt cho **cả 5 role** (`rbac-matrix.md:39-40, 248, 257` + `GeographicAccessFilter.cs:70-116`): `GET /towers/{id}` đọc được cột của vùng hoặc cột thuộc nhiệm vụ đang được giao; `GET /spans?transmissionLineId=` trả về toàn bộ khoảng cột của tuyến trong vùng hoặc mọi khoảng cột có cả 2 đầu nằm trong `MissionTargets` của nhiệm vụ đang được giao. | Đạt cho cả 5 role (0 request phụ), nhưng không có `SpanGeometryDto` thật và mất ngữ cảnh tuyến nền. |
| Tính nhất quán & an toàn dữ liệu | Tuân thủ `C-03` (không bịa hình học), lọc đúng khoảng cột giữa các cột mục tiêu qua `selectedSpans()`, báo lỗi rõ khi HTTP lỗi. | Phải gắn nhãn rõ `"Tuyến nối sơ đồ theo thứ tự cột"` trên map để không gây hiểu nhầm hành lang dây thật. |
| Chi phí mạng | Tối đa 2 request GET nhẹ (`GET /towers/{firstTarget.towerId}` + `GET /spans?transmissionLineId=...&pageSize=100`) khi có `>= 2` cột hợp lệ, cache theo `mission.id + targetIds`. | 0 request phụ. |

**Khuyến nghị**: Chọn **Phương án (a)** (mọi tiêu chí kỹ thuật, hợp đồng BE và RBAC 5 role đều đáp ứng trọn vẹn mà không cần thêm endpoint BE mới).

---

## 2. Hard Constraints (`HC-xx` — Bất biến, Vi phạm = Fail)

- **HC-01**: 100% Local-only GIS qua `src/app/shared/gis/local-gis.ts` và `src/app/shared/gis/span-route.ts`; cấm Google Maps, OSM, Mapbox, Carto, ArcGIS hoặc CDN ngoài (`C-01`).
- **HC-02**: Không nuốt lỗi HTTP khi gọi `GET /towers/{id}` hoặc `GET /spans`; không tự bịa tọa độ cột hoặc đường dây giả khi API lỗi (`C-03`).
- **HC-03**: Dọn dẹp subscription và key cache khi đổi nhiệm vụ hoặc hủy component (`DestroyRef`).

---

## 3. Functional Requirements (Cú pháp EARS — theo Phương án (a) khuyến nghị)

- **FR-001 [Event]**: WHEN bản đồ nhiệm vụ trên `MissionDetail` vẽ lại hoặc `mission.targets` thay đổi (có từ 2 cột mục tiêu hợp lệ trở lên), IF `mission.spans` rỗng, THEN `MissionDetail` SHALL gọi `LinesApi.getSpansForTowerLine(firstTarget.towerId)` (`core/services/lines-api.ts`, không cross-import `features/towers`) để gọi `GET /towers/{towerId}` lấy `transmissionLineId` (nếu thiếu `transmissionLineId` thì dừng, không vẽ dây giả), sau đó gọi `listAllSpans(transmissionLineId, false)` (`GET /spans?transmissionLineId=&pageSize=100`) đúng 1 lần cho mỗi tổ hợp `mission.id + danh sách towerId`.
- **FR-002 [State]**: WHEN có dữ liệu `SpanSummary[]` từ BE, THE `MissionDetail` SHALL lọc các khoảng cột nằm giữa các cột mục tiêu bằng `selectedSpans(spans, targetTowerIds)` (chỉ các khoảng `isActive !== false`) và vẽ lên bản đồ qua `renderSpanRoute(map, activeLineSpans, missionSpans, positions)` với màu nền tuyến `#94a3b8` (`2px`) và đoạn nhiệm vụ `#164397` (`4px`), giữ nguyên `SpanGeometryDto.coordinates`.
- **FR-003 [Error]**: IF `GET /towers/{id}` hoặc `GET /spans` trả lỗi HTTP (`401/403/404/5xx`), THEN `MissionDetail` SHALL giữ nguyên marker các cột mục tiêu, xóa/không vẽ đường nối giả trên bản đồ và thông báo lỗi tiếng Việt rõ qua `ToastService.error(describeHttpError(...))`.

---

## 4. API / RBAC Contract

- **Endpoints (`docs/contracts/api-index.md` & `docs/contracts/openapi.json`)**:
  - `GET /api/v1/towers/{id}` (`api-index.md:178`) → trả `TowerDto.transmissionLineId`.
  - `GET /api/v1/spans?transmissionLineId=&page=1&pageSize=100` (`api-index.md:169`, `openapi.json:10604-10695`) → `SpanDto` + `operations_SpanGeometryDto` (`openapi.json:19810-19825`).
- **RBAC (`docs/contracts/rbac-matrix.md:39-40, 248, 257`)**:
  - Đủ 5 role (`SystemAdmin`, `Manager`, `Inspector`, `Analyst`, `Technician`) đều có `✓` ở mức controller; tầng SQL (`GeographicAccessFilter.ApplyToTowers` và `ApplyToSpans`) cho phép cả nhân sự được giao nhiệm vụ ngoài vùng trực tiếp.

---

## 5. Out of Scope (Cấm AI tự ý thêm)

- Không sửa màn hình `/gis` tổng quan (`src/app/features/gis/**`).
- Không gọi `GET /gis/infrastructure` nặng toàn vùng trong `MissionDetail`.
- Không tự sửa `spec.md` sang Phương án khác khi chưa có quyết định của Bu tại `Q-243`.
