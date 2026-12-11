# FE-REQ-222 — Gate 5 / Acceptance (`FE #84`)

**Status:** FROZEN (Human Owner, 2026-12-11). BE contract `9264477533d38aca966e8892d5f54667d2699602`; FE baseline `f955ba7`.

| Gate | Evidence to add |
|---|---|
| FR-001 | Vitest: `MISSION_CONFIRMATIONS.complete.message` cảnh báo rõ không thể tải thêm ảnh/video sau khi hoàn thành; Browser UAT mở dialog hoàn thành kiểm tra hiển thị cảnh báo. |
| FR-002 | Vitest: ở trạng thái `Completed`, `showUploadTabs()` = `false`, `isUploadClosed()` = `true`, `uploadSelectedMedia()` không gọi `api.uploadMedia` và `closedUploadTabEffect` quay về `overview`; Browser UAT mở `MS-UAT-COMP` xác nhận ẩn tab upload. |
| FR-003 | Vitest: `uploadFiles` gặp HTTP `409` với `errorCode: 'MISSION_ORIGINAL_MEDIA_CLOSED'` hiển thị thông báo tiếng Việt của `BUSINESS_ERROR_MESSAGES['MISSION_ORIGINAL_MEDIA_CLOSED']` (không lỗi tiếng Anh, không `toast.success`), gọi `api.get(missionId)` tải lại Mission `Completed` và đóng tab upload; Browser UAT kích hoạt `409` từ trạng thái stale trên `MS-UAT-IP` / `MS-UAT-COMP` xác nhận thông báo lỗi và tải lại trạng thái. |
| FR-004 | Vitest + Browser UAT: ở `Completed`, media/kết quả AI/thẩm định vẫn mở và các assert khóa D-27/D-28/205 giữ nguyên 100%. |
| HC-01 | Khóa `mission-detail-218.spec.ts` trong `.claude/locked-tests.txt` ở RED commit riêng; `CI=true VITEST_MAX_WORKERS=2 npm run verify:all` + `npm run build` PASS; `tools/ui-audit/run-audit.mjs` quét `1440x900` & `1280x720`; JUDGE độc lập PASS; chứng cứ lưu ngoài Git. |

## VERIFY / JUDGE / UAT evidence

- RED: `586b56055b85e059fef7c245fe37c9cfec5a8eda` (2/4 fail đúng nguyên nhân `MISSION_ORIGINAL_MEDIA_CLOSED`).
- VERIFY (`CI=true VITEST_MAX_WORKERS=2 npm run verify:all`): `check:policy` 0 new, `check:arch` 0 new, `lint:changed` PASS, Vitest **151/151 files, 1,258/1,258 tests PASS**, `ng build` Initial **887.86 kB**.
- Contract parity với BE `9264477533d38aca966e8892d5f54667d2699602`: 4/4 tệp (`openapi.json`, `api-index.md`, `rbac-matrix.md`, `HANDOFF.md`) SHA-256 `MATCH=True`.
- Independent JUDGE (`202a372f-e247-4300-9275-5b8ed41b0575`): **PASS (`APPROVE_FOR_HUMAN_REVIEW`)** & **CONTRACT_PASS** (`0 Blocking`).
- Playwright UI Audit (`tools/ui-audit/run-audit.mjs --mode=fixture --base-url=http://127.0.0.1:15373 --route=/missions/:id`): 10/10 visits (`5` role x `1440x900` & `1280x720`), 70 states, **0 totalFindings**.
- Live Browser UAT (`:15373` ↔ `:15394`, PostgreSQL/MinIO cô lập): `MS-UAT-COMP` ẩn upload/0 overflow (`1440x900` & `1280x720`), Analyst mở `/ai-review/mission/MS-UAT-COMP` (`FR-004`), modal Complete hiển thị cảnh báo khóa upload (`FR-001`), upload trên phiên cũ gặp HTTP `409 MISSION_ORIGINAL_MEDIA_CLOSED` tự tải lại Mission `Completed`, hiện lỗi tiếng Việt, không toast thành công và đóng tab upload (`FR-003`), `consoleErrors=0`, `pageErrors=0` (ảnh chứng cứ ngoài Git tại `tmp/uat-218/`).
