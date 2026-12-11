# FE-REQ-223 — Gate 5 / Acceptance (`FE #85`)

**Status:** FROZEN (Human Owner, 2026-12-11). BE contract `9a03d96785210f85b1f5ee39a52c0254a789f561`; FE baseline `e1be4a0`.

| Gate | Evidence to add |
|---|---|
| FR-001 | Vitest (`mission-detail-219.spec.ts`, `mission-inspector-219.spec.ts`): đúng hạn và sau hạn vẫn hiện nút Xác nhận, cảnh báo quá hạn hiển thị UTC+7 (`+0700`), click Xác nhận gọi `api.acceptAssignment` thành công cả ở Mission Detail và Mission Inspector. |
| FR-002 | Vitest: trước hạn không có cảnh báo quá hạn; `confirmationDeadline` thiếu hoặc chuỗi hỏng (`invalid-date`) không báo quá hạn giả và không khóa `Accept`; `now === deadline` hiển thị thống nhất `Quá hạn 0 phút` ở cả hai màn. |
| FR-003 | Vitest: lỗi BE (`409`, `403`, `400`, `404`) từ chối xác nhận thì hiển thị `toast.error`, gọi `api.get(missionId)` tải lại Mission, không `toast.success`; D-28 Postpone giữ nguyên. |
| HC-01 | Khóa hai spec mới trong `.claude/locked-tests.txt` ở RED commit riêng; `CI=true VITEST_MAX_WORKERS=2 npm run verify:all` + `ng build` PASS; JUDGE độc lập PASS; `tools/ui-audit/run-audit.mjs` (`1440x900` & `1280x720`) + live Browser UAT `MS-UAT-OVERDUE` (`:15373` ↔ `:15394`) PASS; selective staging bảo toàn WIP `mission-detail.html`. |

## Kết quả nghiệm thu — 12/12/2026 ICT

- RED `e54f0cf` giữ riêng. Full VERIFY trước vòng JUDGE đạt 1.272/1.272. Sau sửa JUDGE, test mục tiêu 44/44, ESLint hai file sửa và build 887,86 kB đều PASS.
- JUDGE độc lập PASS sau một vòng sửa, giữ reload Postpone trên 403/409 như D-28. Ca bổ sung kiểm Accept 404 trên hai màn và Postpone 400/404.
- Playwright fixture 18/18 lượt ở 1440×900 và 1280×720, 86 trạng thái, 0 findings.
- Browser UAT trên BE `c007f54488a8ebce9a254dcf5ea40837541434c7` PASS. GET trả deadline UTC `Z`. Cả hai màn hiển thị đúng UTC+7 và Accept sau hạn trả 200. Stale Accept trả 409, GET lại 200, ẩn nút và không báo thành công. Đã khôi phục fixture.

## Tóm tắt luồng để bảo vệ code

1. Hai màn đọc hạn xác nhận từ Mission DTO qua API hiện có.
2. Helper ngày giờ bỏ qua giá trị thiếu hoặc không hợp lệ.
3. Cảnh báo hiển thị UTC+7 khi chạm hạn, quyền và trạng thái phân công quyết định nút Accept.
4. API xác nhận giữ nguyên và FE chỉ báo thành công khi BE xác nhận.
5. Accept lỗi 400/403/404/409 hiện thông báo rồi đọc lại Mission, giữ luật Postpone D-28.
6. Test khóa xác nhận hành vi chính, test bổ sung khóa hồi quy Accept 404 bằng kiểm chứng thực thi.
