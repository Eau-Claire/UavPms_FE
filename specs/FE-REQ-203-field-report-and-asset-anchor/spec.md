# FE-REQ-203: Field Reports & Asset Anchor (Tower / Span)

Status: FROZEN (Human Owner approved 2026-12-09)
Tier: 1

## Functional Requirements (EARS)

- **FR-001 (Navbar Option A, 7 top-level items)**:
  The `Sidebar` component shall render the approved 7-item top-level navigation structure: `Trang chủ`, `Bản đồ GIS`, `Tài sản ⌄`, `Kiểm tra ⌄`, `Khiếm khuyết & Bảo trì ⌄`, `Báo cáo`, `Quản trị ⌄`.
  - `Kiểm tra ⌄` shall contain only the 3 flight-workflow items: `Đợt kiểm tra` (`/projects`), `Kiểm tra tiền bay` (`/pre-mission`), and `Nhiệm vụ bay` (`/missions`).
  - `Khiếm khuyết & Bảo trì ⌄` shall replace the single `Bảo trì` link and contain the 3 post-flight items: `Thẩm định khiếm khuyết` (`/ai-review`, `ROUTE_ROLES.aiReview`), `Báo lỗi hiện trường` (`/field-reports`, `ROUTE_ROLES.fieldReports`), and `Phiếu bảo trì` (`/maintenance`, `ROUTE_ROLES.maintenance`).
  - Keyboard navigation (`ArrowDown`, `ArrowUp`, `Home`, `End`, `Escape`, `Enter`/`Space`) and ARIA attributes (`aria-haspopup="menu"`, `aria-expanded`, `role="menu"`, `role="menuitem"`) shall remain intact, and any parent group with zero accessible child items for the signed-in role shall be hidden.

- **FR-002 (FieldReportsApi & Models)**:
  The `FieldReportsApi` service (`src/app/features/field-reports/data-access/field-reports-api.ts`) shall wrap:
  - `GET /api/v1/defect-categories` returning normalized `DefectCategoryItem[]` (including 5 AI defect classes and `OTHER`, plus `isManualOnly`, `isEmergencyClass`).
  - `GET /api/v1/field-reports` with 1-based `page` and `pageSize` (default `10`), plus optional `status`, `severity`, `targetAssetType`, `regionId`, and `search`.
  - `POST /api/v1/field-reports` using `multipart/form-data` containing `targetAssetType` (`Tower` or `Span`), `towerId` xor `spanId`, `categoryCode`, `severity` (`Normal` or `Emergency`), `description` (10..500 chars), optional `sourceTicketId`, and `files` (1..10 image/video files), without requiring GPS coordinates.
  - All API methods shall propagate real HTTP errors via Observable error without swallowing `401/403/404/5xx` into empty lists or success states, and without fabricating default business fields.

- **FR-003 (AnomalyApi & AnomalyItem Span / Media Extension)**:
  `AnomalyApi` and `AnomalyItem` (`src/app/features/analyst-review/data-access/anomaly-api.ts`) shall normalize `targetAssetType` (`Tower` | `Span` | null), `spanId`, `spanCode`, `severityLevel` (from string `severity` or `severityLevel`), `description`, `mediaUrls[]` (`AnomalyMediaItem`), and `isFieldReport`, while preserving numeric `severity: number | null`.
  - `PUT /api/v1/anomalies/{id}/tower` via `assignTower` shall accept `{ targetAssetType, towerId, spanId }` while keeping backwards compatibility when called with `(id, towerId: string)`.

- **FR-004 (Field Reports Routes & EVN-Flat List Page `/field-reports`)**:
  - `/field-reports` shall be accessible to all 5 operational roles (`ROUTE_ROLES.fieldReports`); `/field-reports/new` shall be restricted to `Inspector`, `Technician`, `SystemAdmin` (and aliases `Admin`, `Administrator`, `Pilot`, `MaintenanceTechnician`) via `ROUTE_ROLES.fieldReportCreate`, returning 403/hidden for `Manager` and `Analyst`.
  - The `/field-reports` list page shall conform to EVN/PMIS v3 standards (`.ops-page`, flat `#FFFFFF` card with `1px solid #CBD5E1` border and `4px` radius, Sentence case, single-row `.app-filter-bar` with explicit search fields + `Trạng thái`, `Mức độ`, `Loại tài sản`, `Khu vực` filters, `table-layout: fixed`, `pageSize = 10`, `.app-table-stage` + `.app-pagination-footer`, no `scrollbar-gutter: stable` on `.app-table-scroll`, plain semantic-colored status/severity text without pills, `.app-btn-action` `Chi tiết` linking to `/ai-review/:id`, and primary button `Tạo báo lỗi hiện trường` visible only to allowed create roles).

- **FR-005 (EVN-Flat Field Report Create Page `/field-reports/new`)**:
  - The `/field-reports/new` page shall provide a cascading selector flow: `Khu vực` → `Đường dây` → `Loại đối tượng` (`Vị trí cột` | `Khoảng cột`) → exact 1 `Vị trí cột` or `Khoảng cột` (strict XOR), `Danh mục lỗi` (including `OTHER`), `Mức độ` (`Normal` = `Bình thường` / `Emergency` = `Khẩn cấp`), `Mô tả` (10–500 chars with live character counter), and `1–10` image/video file attachments with preview and cleanup.
  - Query param prefill (`?assetType=Tower|Span&towerId=...&spanId=...&regionId=...&lineId=...&sourceTicketId=...`) shall pre-select matching fields cleanly when available.
  - Form inputs/selects shall use `40px` height and `#788699` border (`4px` radius), with footer `Hủy bỏ` (Secondary) left and `Gửi báo lỗi` (Primary) right, surfacing real HTTP errors without swallowing.

- **FR-006 (GIS Right Panel Quick Action)**:
  When `GisDetailPanel` is displaying a `tower` or `span` and the signed-in user belongs to an allowed create role (`Inspector`, `Technician`, `SystemAdmin`), it shall display a secondary button `Báo lỗi hiện trường` that navigates to `/field-reports/new` with prefilled query parameters (`assetType`, `towerId`/`spanId`, `regionId`, `lineId`). It shall be hidden for `Manager`/`Analyst` and when viewing `line` or `ward`.

- **FR-007 (Analyst Review Span Assignment & Field Report Media/Description)**:
  - `AnomalyTowerAssignmentPanel` and `DetectionReview` shall allow `Analyst` / `SystemAdmin` to select either `Vị trí cột` (`Tower`) or `Khoảng cột` (`Span`) and invoke `PUT /api/v1/anomalies/{id}/tower` before confirming (`Confirmed`) for both AI defects and field reports.
  - `DetectionReview` shall treat pending field reports (`isFieldReport === true`) as reviewable even when `missionCode`/`missionName` is absent, and shall render field report `description` and the full `mediaUrls[]` image/video gallery on `/ai-review/:id`.

## Hard Constraints

- **HC-01 (No Error Swallowing / No Fabricated Defaults)**: Never swallow HTTP `401/403/404/5xx` errors into empty lists or success states; missing fields remain `null` and render `—`.
- **HC-02 (Architecture Boundaries)**: Zero cross-feature imports (`check:arch` 0 new violations); use `core/services/` and `shared/utils/`.
- **HC-03 (Local-Only GIS & Security)**: No online map tiles or raw payload/credential console logging (`check:policy` 0 new violations).
- **HC-04 (Bundle & EVN/PMIS v3)**: Keep production initial bundle `< 900 kB`; obey `.agent/rules/20-ux-ui-standards.md` and WCAG 2.2 AA.

## Out of Scope

- Backend or database contract changes (`docs/contracts/openapi.json`, `api-index.md`, `rbac-matrix.md` remain untouched).
- Editing field reports after submission or adding new maintenance ticket endpoints.
