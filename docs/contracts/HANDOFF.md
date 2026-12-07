# BE ↔ FE Contract Handoff (bản FE)

> ≤ 50 dòng: chỉ **trạng thái hiện tại + delta còn mở**. Lịch sử cũ: `git log -p docs/contracts/HANDOFF.md`.
> REST: `openapi.json` + `api-index.md` · Quyền: `rbac-matrix.md` · Realtime: `realtime-events.md` · Delta FE-First: `openapi.draft.yaml` · Spec: `docs/MASTER_SYSTEM_SPEC.md`.

## Trạng thái (2026-12-07)

| Mục | Hiện trạng |
|---|---|
| Nguồn BE | `D:/UavPms_BEE` commit `9d4fc44` (nhánh `spec/v3-scope`, BE-REQ-201 & BE-REQ-202 đã CODE/VERIFY; migrations chờ GitHub Actions) |
| Đã chép nguyên văn | `openapi.json`, `api-index.md` (2026-12-07, BE `37d18c2` — BE-REQ-207, kèm các route V3 BE đã merge trước đó); `rbac-matrix.md` (BE `9d4fc44`); `realtime-events.md` (không đổi) |
| Spec đã áp (2026-12-06) | `.specify/memory/constitution.md` v2.2 (giống BE, có ngoại lệ D-07, D-02 WSS); `docs/MASTER_SYSTEM_SPEC.md` v2.2-FE trộn chọn lọc (đã gồm D-02, D-07, D-11 của BE `572b41f`) |
| Quy trình | Gate 5 cho mọi slice core/mainflow/security: spec + acceptance + test RED khóa trước khi code (`C-07`). Không còn chế độ "FE-First test nhẹ" |

## Quyết định Human Owner (2026-12-06)

- **D-02 Telemetry**: Giữ FE kết nối **thẳng MQTT broker qua WSS** (không qua BE/SignalR) cho demo, **với điều kiện** broker ACL chỉ cho đọc topic của nhiệm vụ user được xem (khớp R5 `rbac-matrix.md`). Bắt buộc xoay credential cũ và dùng **token ngắn hạn**; secret trong biến build FE **không giấu được** (lộ trong bundle). Broker không giới hạn được quyền → chuyển telemetry qua BE. **Chưa gỡ `/hubs/telemetry`** khi chưa kiểm thử xong.
- **D-07 RBAC**: **Giữ `403` cho `SystemAdmin`** ở start/proof/materials/gửi nghiệm thu phiếu bảo trì (chỉ Technician được giao). Sửa spec/constitution cho khớp code; không mở thêm quyền sát demo.
- **D-05 OpenAPI**: Bổ sung response schema dần khi chạm endpoint. (Đóng 2026-12-06: D-01 — BE xuất lại `openapi.json` + `api-index.md`; D-11 — bỏ Standalone `STD-` khỏi MASTER §4B cả BE và FE.)
- **Đồng bộ tài liệu**: làm trên nhánh riêng, đúng pha SDD, trộn có chọn lọc — không ghi đè cả bộ.

## Delta còn mở

| ID | Bên | Delta | Việc cần làm |
|---|---|---|---|
| D-12 | FE | Export 2026-12-06 lộ lệch schema: `CreateAssessmentRequest`/`ReEvaluateAssessmentRequest` bỏ `droneIds` (ReEvaluate thêm `maxDronesLimit, plannedStart, plannedEnd`); `CreateMissionFromAssessmentRequest` thêm `saveAsDraft`; `Create/UpdateRegionRequest` thêm `code, name, resolvedName`; `GET /maintenance/tickets` thêm `search`; mới: `PUT /maintenance/tickets/{id}/due-date`, `GET\|PUT /missions/{id}/draft`, `POST /missions/{id}/dispatch` | FE đối chiếu model/service với `openapi.json` |
| D-02 | BE+FE | FE đang dùng 1 credential MQTT tĩnh dùng chung trong `src/environments/*.ts` (lộ trong bundle) | Xoay credential, cấp token ngắn hạn theo user + ACL topic; kiểm thử xong mới gỡ `TelemetryHub` |
| D-03 | BE+FE | `DroneTelemetryDto` `snake_case` (W-11) | Đổi `camelCase` cùng đợt D-02 |
| D-04 | BE | `pageIndex` ở `/anomalies`, `/anomalies/pending`, `/maintenance/tickets` (W-12) | Chuẩn `page`/`pageSize`; giữ alias tới khi FE đổi |
| D-05 | BE | 153/162 op thiếu response schema | Bổ sung dần khi chạm controller |
| D-06 | FE | FE còn gọi route legacy (ví dụ `GET /missions/{id}/detections`, W-02) | Chuyển sang route chuẩn trong `api-index.md` theo từng slice |
| D-07 | BE | `SystemAdmin` nhận `403 TICKET_WORK_REQUIRES_TECHNICIAN` ở start, gửi nghiệm thu, proof, materials | **Đã chốt:** giữ 403 (ngoại lệ C-02, `rbac-matrix.md` R2) — constitution/spec đã áp 2026-12-06. FE hiển thị lỗi 403, không ẩn lỗi |
| D-08 | BE | FR-006 khóa mission sau dispatch; FR-012 EXIF upload; HC-04 bằng chứng telemetry ≤10 s / offline >30 s | Theo `specs/RTM.md` (BE) |
| D-09 | BE | Bảng legacy `EmergencyAlerts`, `AlertEscalations`, `IncidentReports`, `InspectionSchedules`, `DroneTelemetry` | Drop qua GitHub Actions khi được duyệt |
| D-10 | BE | Gán vùng cho user chưa có vùng; `CheckInGeofenceRadiusMeters = 50` | Checklist deploy |
| D-13 | FE | V3 (`BE-REQ-201`): `/lines*`, `/lines/{id}/towers/reorder`, `/spans[/{id}]` (`includeInactive`); `/towers*` & `/gis/infrastructure` đổi `poleType→towerType`, thêm `transmissionLineId` (bắt buộc API V3), `transmissionLineCode`, `sequenceOrder`; CSV 7 cột; đọc ID ngoài vùng `404`, ghi sai vùng `403`; `409 RESOURCE_IN_ACTIVE_MISSION`/`LINE_HAS_TOWERS` | FE `FE-REQ-201`: model/normalizer/form/import + màn quản lý tuyến (Admin/Manager). Layer span GIS đã code (`871488a`), Human duyệt 2026-12-07 |
| D-14 | FE | V3 (`BE-REQ-202`): `/projects*` (chỉ Admin/Manager), `/projects/{id}/towers`, `activate`/`complete`/`cancel`, `makeup-towers`; bắt buộc `projectId` ở `POST /pre-mission-assessments` (`400 PROJECT_REQUIRED`); MF01 & Mission DTO có `projectId`/`projectCode`/`projectName`, `GET /missions/{id}` trả `spans[]`; `409 TOWER_LOCKED_IN_PROJECT`, `MISSION_LOCKED_AFTER_DISPATCH`, `PROJECT_HAS_ACTIVE_MISSIONS` | FE `FE-REQ-202`: màn dự án, picker dự án ở MF01, hiển thị dự án + spans ở mission-detail |
| D-15 | BE+FE | V3 (`BE-REQ-203`) báo lỗi hiện trường, `targetAssetType`/`spanId`/`AnomalyMedia` | **BE chưa code** — FE chưa làm |
| D-16 | BE+FE | V3 (`BE-REQ-204`) `POST /maintenance/tickets/{id}/materials` → `410`, trường RCA/rework | **BE chưa code** — FE chưa làm |
| D-17 | BE+FE | V3 (`BE-REQ-205`) tách `aiProcessingStatus`/`reviewStatus`, Analyst frame `<canvas>`, `complete` cần media | **BE chưa code** — FE chưa làm |
| D-18 | BE+FE | V3 (`BE-REQ-206`) `/reports*` chỉ Manager + SystemAdmin, 2 PDF snapshot | **BE chưa code** — FE chưa làm |
| D-19 | FE | V3 (`BE-REQ-207`) **BE đã code** (`37d18c2`): `anomalies[]`/`alerts[]` thêm `targetAssetType`, `spanId`, `spanCode`, `transmissionLineId`, `anchorLatitude/Longitude` (`towerCode` null khi Span; `anomalies[]` gồm cả lỗi đã đóng); `spans[]` thêm `openAnomalyCount`, `maxSeverity` (`double?`, 0–5) | FE `FE-REQ-207-gis-anchor`: trạng thái tài sản bằng màu cột/khoảng cột, bỏ icon lỗi trên bản đồ |
| D-20 | FE | `RegionDto` (`GET /regions`, `/regions/{id}`) **BE đã code** (`37d18c2`): thêm `parentId` (`Guid?`), `type` (`City`/`Province`/`Ward`) | FE `FE-REQ-207-gis-anchor`: lọc 2 cấp Tỉnh/Thành → Phường/Xã + zoom theo cấp trên `/gis` |
| F-01 | BE | FE-First chưa có ở BE: `trusted-devices` (6 op), `PATCH towers\|drones\|regions/{id}/status`, `reports/missions` (3 op) | Xem `openapi.draft.yaml` (`x-req-id`) |
| F-02 | BE | Lọc `GET /anomalies?status=Reviewed` chưa hỗ trợ (FE phải ghép 3 request) | Hỗ trợ `Reviewed` (`Confirmed`+`Rejected`+`Resolved`) |
| F-03 | BE | `GET /audit-logs` không khớp → cần `200` + `items: []`; Ocelot/Nginx chưa chuyển IP/User-Agent thật | Trả `200`; bật `UseForwardedHeaders` |
| F-04 | BE | DTO còn thiếu field (chưa verify động): user `role`/`status`; mission `assignedToFullName`/`createdByFullName`; detection `runId`, `confidence`, `boundingBox`; proof `proofType`; activity `senderName`/`senderRole` | Trả đủ field thật; FE hiển thị `—`, không bịa |

RBAC `403` của đợt AUDIT-ERROR-SWALLOW-01 (detections, anomalies, ai-analysis, activities, technicians, monitor) đã mở ở attribute theo `rbac-matrix.md` §4 — cần xác minh động khi stack chạy.

## Quy ước ghi delta mới

- 1 dòng / delta: `ID | Bên | Hành vi đổi | Việc bên kia làm`. Đóng delta = xóa dòng (git giữ lịch sử).
- Đổi REST → BE xuất lại `openapi.json` + `api-index.md` cùng PR, rồi chép sang FE nguyên văn.
