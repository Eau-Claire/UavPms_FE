# Acceptance — FE-REQ-239

Status: FROZEN. Approved By: Human Owner Bu (`DUYỆT FROZEN FE-REQ-239`) · Approved Date: 2026-12-13

- [ ] FR-001: `getHistory('user-1')` gửi đúng một `GET {apiBaseUrl}/notifications` có `userId=user-1` và `limit=50`.
- [ ] FR-001: `getHistory()` gửi đúng một `GET {apiBaseUrl}/notifications` có `limit=50`, không có `userId`.
- [ ] FR-001: không có request nào tới `/notifications/history` trong unit test (`http.expectNone` theo URL `/history`; `http.verify()` không còn request treo).
- [ ] FR-002: với `401`, `403`, `404`, `500`, subscriber nhận lỗi đúng `status`; không có request thứ hai; không phát mảng rỗng.
- [ ] HC-01: các test chuẩn hóa payload hiện có (wrapper `data`/`items`/`results`/`records`/`notifications`, field thay thế, `Guid.Empty`, wrapper không phải mảng) vẫn đạt khi trỏ sang `GET /notifications`.
- [ ] HC-01: test `getById`, `markRead`, `delete` và `notifications-store.spec.ts` vẫn đạt, không sửa.
- [ ] Targeted: `npx ng test --watch=false --include=src/app/features/notifications/data-access/notifications-api.spec.ts` PASS.
- [ ] `npm run verify:all` PASS.
- [ ] Manual browser check: đăng nhập và tải trang có header, tab Network chỉ có `GET /api/v1/notifications?limit=50&userId=…`; console không có lỗi `404` khi tải trang.
