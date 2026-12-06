---
name: cross-stack-bugfix
description: Quy trình sửa bug tích hợp BE-FE (403 sai, thiếu field DTO, lệch status code, lệch realtime/telemetry) - tái hiện, xác định gốc lỗi BE hay FE, cấm nuốt lỗi và fallback giả, regression test RED, vá gọn, cập nhật HANDOFF/openapi.draft.yaml.
---

# Cross-Stack Bugfix (FE ↔ BE)

## 1. Tái hiện (bắt buộc trước khi sửa)
- Ghi: role + vùng của tài khoản, request (method, path, body đã che PII), status + body thực nhận (Network tab), kỳ vọng, lỗi Console.
- Gọi lại cùng request ngoài UI (qua Gateway với token test) để tách lỗi UI khỏi lỗi API.

## 2. Xác định gốc lỗi

| Triệu chứng | Đối chiếu | Gốc thường gặp |
|---|---|---|
| `403` không mong đợi | `rbac-matrix.md` §4 (role) + §2 (vùng/assignment) | BE sai quyền, user thiếu vùng, **hoặc** FE gọi route legacy/sai role |
| Field `undefined` / `—` | `openapi.json` + body thực | BE DTO thiếu field, hoặc FE đọc sai tên (`snake_case` vs `camelCase`) |
| Status code lệch | `api-index.md` | BE nuốt exception, hoặc FE map lỗi sai |
| Thông báo không tới / tới 2 lần | `realtime-events.md` §1 | Sai group, BE phát 2 event, FE không dedupe `id` |
| Telemetry không hiện | `realtime-events.md` §2, R5 | Mission chưa `InProgress`, mất quyền, broker ACL, không có gói MQTT |

## 3. Sửa
1. **Cấm che lỗi**: không `catchError(() => of([]))`, không tự lách endpoint khi `403`, không bịa field/giá trị mặc định, không sửa assertion.
2. Gốc ở BE → không vá vòng ở FE; FE hiện đúng lỗi, ghi 1 dòng `docs/contracts/HANDOFF.md` (+ `openapi.draft.yaml` nếu thiếu route/field) kèm bằng chứng.
3. Gốc ở FE → viết ≥ 1 regression test RED tái hiện đúng bug (`SDD_PHASE=RED`; khóa vào `locked-tests.txt` nếu Tier 1), rồi vá.
4. Vá tối thiểu **≤ 150 dòng diff**, đúng 1 nguyên nhân; lớn hơn → tách slice, báo người dùng.
5. GREEN targeted spec + `npm run lint:changed` + `npm run check:policy`.

## Đầu ra
- `Gốc lỗi: BE | FE | Dữ liệu` + bằng chứng file:dòng hoặc request/response (đã che PII).
- Test regression (RED → GREEN), diff tóm tắt, dòng HANDOFF đã thêm, "Tóm tắt luồng để bảo vệ code".
