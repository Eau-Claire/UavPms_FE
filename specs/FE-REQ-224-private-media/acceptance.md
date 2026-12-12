# FE-REQ-224 — Gate 5 / Acceptance (`FE #89`)

**Status:** FROZEN (Human Owner Bu, 2026-12-12). BE contract `e72eee7`; FE baseline `2aeb08f`.

| Gate | Evidence to add |
|---|---|
| FR-001 | Vitest (`signed-media-refresh.spec.ts`): `trustedMediaUrl` và các mapper giữ nguyên `?X-Amz-Algorithm=...&X-Amz-Signature=...`, không cắt query string của URL ký. |
| FR-002 | Vitest (`mission-media-review-signed-refresh.spec.ts`, `maintenance-detail-signed-refresh.spec.ts`): `(error)` trên `<video>`/`<img>` URL ký gọi lại GET hiện có tối đa 1 lần cho cùng URL và dừng nếu URL không đổi hoặc lỗi không phải do hết hạn. |
| FR-003 | Vitest + Playwright Browser UAT: trước làm mới video ở `t > 0` lưu `currentTime` + `wasPlaying`, sau khi nhận URL ký mới và fired `loadedmetadata` khôi phục đúng `video.currentTime` (cùng HTTP `206` Range trên MinIO private). |
| FR-004 | Vitest + Browser UAT: GET làm mới gặp HTTP `401`/`403` dừng thử lại vĩnh viễn (`denied`), hiển thị thông báo lỗi quyền/phiên rõ ràng và không kẹt vòng lặp request. |
| HC-01 | Khóa 3 file spec RED trong `.claude/locked-tests.txt` ở commit RED riêng; `CI=true VITEST_MAX_WORKERS=2 NG_BUILD_MAX_WORKERS=2 npm run verify:all` + `npm run build` PASS; JUDGE FE độc lập PASS; `tools/ui-audit/run-audit.mjs` (`1440x900` & `1280x720`) PASS; Browser UAT `:15373 ↔ :15394` (`uav-uat-priv`) PASS; chứng cứ lưu ngoài Git. |
