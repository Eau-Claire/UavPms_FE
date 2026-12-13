# FE-REQ-239 — Lịch sử thông báo chỉ gọi route chuẩn `GET /notifications`

- Status: FROZEN — Human Owner Bu duyệt `DUYỆT FROZEN FE-REQ-239` ngày 2026-12-13.
- Risk Tier: Tier 2 — nghiệp vụ/UI (data-access thông báo), không đụng Auth/GIS/RBAC/Upload/State machine.
- Nguồn: live smoke FE `26e6789` × BE `6c19252` ngày 2026-12-13 — mỗi lần tải trang, console có lỗi `404` của `GET /api/v1/notifications/history`, sau đó FE mới gọi `GET /api/v1/notifications`.
- Baseline FE: `cec50a3` (branch `fix/fe-req-239-notifications-route`); BE contract: `6c19252` (`docs/contracts/` giống hệt `661d265`).

## Bối cảnh

`NotificationsApi.getHistory()` (`src/app/features/notifications/data-access/notifications-api.ts` dòng 31–46) gọi route legacy `GET /notifications/history` trước, bắt `404` rồi gọi lại `GET /notifications`. Route `/history` là legacy theo HANDOFF D-06 và BE đã gỡ theo D-39. Nó không có trong `api-index.md` và `openapi.json`. Caller duy nhất: `NotificationsStore.load()` (`notifications-store.ts` dòng 196–227), được `header.ts` dòng 168 gọi khi tải shell.

## FR-001 — Chỉ gọi route chuẩn

Khi `getHistory(userId?)` được gọi, FE gửi đúng một request `GET {apiBaseUrl}/notifications` với query `limit` và `userId` (chỉ khi có `userId`). FE không bao giờ gửi request tới `/notifications/history`.

## FR-002 — Lỗi đi thẳng lên UI

Nếu `GET /notifications` trả `401`, `403`, `404` hoặc `5xx`, `getHistory()` phát lỗi đó nguyên trạng (giữ `status`), không gọi route khác và không trả mảng rỗng. Store tiếp tục hiện lỗi thật qua `describeHttpError` như hiện tại.

## HC-01 — Phạm vi

Không đổi: chuẩn hóa payload (`normalizeArray`, `normalizeNotification`, xử lý `Guid.Empty`, phản hồi `200` có wrapper không phải mảng → `[]`), SignalR `/hubs/notifications`, chuông/trang thông báo, `NotificationsStore`, và các route `GET /notifications/{id}`, `PUT /notifications/{id}/read`, `DELETE /notifications/{id}`, `GET /notifications/unread-count`.

## Contract

| Nguồn | Dòng | Nội dung |
|---|---|---|
| `docs/contracts/api-index.md` | 137 | `GET /notifications` — `q: userId,limit` |
| `docs/contracts/openapi.json` | 16187–16215 | `/api/v1/notifications` GET: `userId` (string), `limit` (int32, default `50`); `200 OK`, không khai báo schema phản hồi |
| `docs/contracts/rbac-matrix.md` | 110 | `GET /notifications`: cả 5 role ✓ |
| `docs/contracts/rbac-matrix.md` | 114 | Còn dòng `GET /notifications/history` (bản sao BE chưa cập nhật sau D-39) — FE không dùng, không sửa ở FE |
| `docs/contracts/HANDOFF.md` | 26 | D-06: FE chỉ gọi route chuẩn; `notifications/history` là legacy |
| `docs/contracts/HANDOFF.md` | 57 | D-39: BE gỡ `GET /notifications/history`, dùng `GET /notifications` |

## Out of scope

- Phân trang, bộ lọc mới, đổi giá trị `limit` mặc định.
- Đổi `NotificationsStore`, header, chuông, toast, dedupe SignalR.
- Sửa các file contract copy từ BE (`api-index.md`, `rbac-matrix.md`, `openapi.json`).
- Các route legacy khác trong D-06/D-39 (reassign, drone, inspections, consume) — REQ riêng nếu cần.
- Edge case ngoài luồng chính (retry, cache, race khi tải nhiều lần).

## Quyết định (Bu, 2026-12-13)

- Q1: Giữ gửi `limit=50` tường minh (bằng default của BE trong `openapi.json`).
- Q2: Sửa tại chỗ các test chưa khóa trong `notifications-api.spec.ts`: matcher → `GET {apiBaseUrl}/notifications`, `expectNone` cho `/history`, tập lỗi `401/403/404/500`; giữ nguyên các case chuẩn hóa payload.
- Q3: Ở VERIFY thêm một dòng ngắn dưới HANDOFF D-06: FE không còn gọi `/notifications/history`; `rbac-matrix.md:114` (bản sao BE) đã cũ. Không sửa `rbac-matrix.md` ở FE.
