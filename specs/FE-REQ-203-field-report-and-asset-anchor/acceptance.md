# FE-REQ-203 Acceptance Criteria

Status: FROZEN
Approved by: Human Owner
Date: 2026-12-09

## Acceptance Mapping

- **FR-001**: `src/app/core/layout/sidebar/sidebar.spec.ts` (supersedes prior Navbar Option assertions in `FE-REQ-210` per Human Owner approval 2026-12-09: `Kiểm tra` has 3 items `/projects`, `/pre-mission`, `/missions`; `Khiếm khuyết & Bảo trì` replaces `Bảo trì` with `/ai-review`, `/field-reports`, `/maintenance`; empty parent groups hidden; keyboard/ARIA preserved).
- **FR-002**: `src/app/features/field-reports/data-access/field-reports-api.spec.ts` (`GET /defect-categories` incl. `OTHER` & `isManualOnly`, `GET /field-reports` with `page`/`pageSize=10`/filters, `POST /field-reports` multipart FormData Tower XOR Span without GPS, HTTP 403/500 propagation without swallowing).
- **FR-003 & FR-007**: `src/app/features/analyst-review/pages/detection-review/detection-review-203.spec.ts` (`AnomalyApi` normalizes `targetAssetType`, `spanId`, `spanCode`, `severity`, `description`, `mediaUrls[]`, `isFieldReport`, sends `{ targetAssetType, towerId, spanId }` on `PUT /anomalies/{id}/tower`; `DetectionReview` & `AnomalyTowerAssignmentPanel` allow selecting `Tower` or `Span`, review pending field report without `missionCode`, and display `description` + `mediaUrls[]` gallery).
- **FR-004**: `src/app/features/field-reports/pages/field-report-list/field-report-list.spec.ts` (10 items/page, 1-row filter bar, plain semantic status/severity text with zero pill borders, `.app-btn-action` `Chi tiết` → `/ai-review/:id`, `Tạo báo lỗi hiện trường` visible for `Inspector`/`Technician`/`SystemAdmin` and hidden for `Manager`/`Analyst`, explicit 500 error surfacing).
- **FR-005**: `src/app/features/field-reports/pages/field-report-create/field-report-create.spec.ts` (Region → Line → Tower/Span XOR → Asset cascade, `OTHER` category, Normal/Emergency severity, description 10–500 char counter & validation, 1–10 file validation & preview, query param prefill, multipart submit & error surfacing).
- **FR-006**: `src/app/features/gis/components/gis-detail-panel/gis-detail-panel-field-report.spec.ts` (`Báo lỗi hiện trường` secondary button visible on `tower` and `span` for `Inspector`/`Technician`/`SystemAdmin`, hidden for `Manager`/`Analyst` and `line`/`ward`, navigates to `/field-reports/new` with prefill query params).
- **Verify (`HC-01..HC-04`)**: `$env:CI='true'; npm run verify:all` (`check:policy`, `check:arch`, `lint:changed`, full Vitest suite, `ng build` with Initial total `< 900 kB`).
