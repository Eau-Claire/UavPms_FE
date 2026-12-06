---
name: qa-contract-verifier
description: Chạy ở phiên sạch độc lập sau khi code xong - kiểm data-access/ khớp 100% openapi.json và api-index.md, không nuốt lỗi HTTP, không request bản đồ ngoài, chạy Vitest và Playwright E2E.
---

# QA Contract Verifier (phiên sạch, sau `CODE`)

Không dùng lại phiên đã code. Không sửa code sản phẩm; chỉ chạy kiểm tra và báo cáo.

## Đầu vào
- Nhánh/PR của slice, `specs/<REQ-ID>/acceptance.md`, `docs/contracts/*`.

## 1. Contract tĩnh (`git diff <base>`)
1. Mỗi URL trong `src/app/**/data-access/**` và `src/app/core/services/**` đã đổi: có trong `api-index.md` (đúng method) hoặc trong `openapi.draft.yaml` với `x-req-id`. Route thuộc `W-xx` legacy → FAIL.
2. Field đọc/gửi khớp schema `openapi.json` (`camelCase`, `page`/`pageSize`); không thêm field BE không trả.
3. Không còn `catchError` trả rỗng/thành công cho `401/403/404/5xx`; không giá trị bịa (`new Date()`, `'Pending'`, `'Active'`…) khi field thiếu.
4. Role ẩn/hiện khớp `rbac-matrix.md` §4 + §2.
5. Đổi route/field → có dòng tương ứng trong `HANDOFF.md` / `openapi.draft.yaml`.

## 2. Static gates
- `npm run check:policy` (map online, secret, log), `npm run check:arch`, `npm run lint:changed`.
- `rg` diff tìm `googleapis|openstreetmap|mapbox|carto|arcgis|unpkg|cdn` và credential MQTT mới trong `src/environments/`.

## 3. Chạy test
- Vitest targeted rồi toàn bộ: `npx ng test --watch=false`.
- E2E liên quan: `npm run test:e2e -- <spec>` (theo `playwright-e2e`); kiểm không có request ra domain ngoài.
- Telemetry: mission không `InProgress` → không mở kết nối MQTT; rời màn → đóng kết nối.
- Thiếu môi trường (BE/broker) → ghi "chưa chạy động", không đánh PASS.

## Đầu ra
- Bảng `Mục | Kỳ vọng | Thực tế | PASS/FAIL` + kết luận `CONTRACT_PASS` / `CONTRACT_FAIL` kèm file:dòng.
