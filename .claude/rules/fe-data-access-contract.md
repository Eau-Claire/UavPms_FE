---
paths:
  - "src/app/models/**"
  - "src/app/features/**/data-access/**"
  - "src/app/core/services/**"
---

# Quy tắc Data-Access & Hợp đồng API (FE)

> Nguồn: `C-05`, `docs/contracts/api-index.md`, `openapi.json`, `rbac-matrix.md`, `HANDOFF.md`.

1. Trước khi thêm/sửa lời gọi HTTP: tìm route trong `api-index.md`. Route nằm trong `W-xx` → dùng route chuẩn ở cột Hướng xử lý. Không có ở BE → ghi `openapi.draft.yaml` (`x-req-id`, `x-status: proposed`) + 1 dòng `HANDOFF.md`.
2. Tên field và kiểu khớp schema trong `openapi.json` (`camelCase`, envelope `ApiResponse`, phân trang `page`/`pageSize`). Lệch → ghi delta HANDOFF, không đoán.
3. Payload vào là `unknown`; validate tại `data-access/` bằng helper của `src/app/shared/utils/`, không nhân bản `record`/`stringValue`/`parseDate`. Cấm `any`.
4. Cấm nuốt lỗi: không `catchError(() => of([]))`, không đổi `401/403/404/5xx` thành rỗng/thành công, không tự lách sang endpoint khác khi `403`.
5. Cấm bịa giá trị mặc định cho field BE trả thiếu (`new Date()`, `'Pending'`, `'Active'`, `'Inspector'`, BBox/phần trăm giả). Để `null`.
6. Thời gian: BE trả UTC ISO 8601 `Z`; chỉ đổi sang `UTC+7` khi hiển thị qua helper dùng chung.
7. Chỉ `data-access/` inject `HttpClient`; component không parse envelope thô.
