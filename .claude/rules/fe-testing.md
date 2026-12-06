---
paths:
  - "**/*.spec.ts"
  - "e2e/**"
---

# Quy tắc Kiểm thử (FE)

> Nguồn: `C-07`, `specs/<REQ-ID>/acceptance.md`, `.claude/locked-tests.txt`.

1. Test viết từ `acceptance.md` và `openapi.json`, không chép theo hành vi hiện tại của code. Test phải fail khi logic nghiệp vụ hỏng (chống "perpetually green").
2. Mỗi `FR-xxx`/`HC-xx` có ≥ 1 test; tên `it(...)` hoặc `describe` chứa mã (ví dụ `FR-003 ...`).
3. Fixture khớp DTO thật trong `openapi.json` (`camelCase`, envelope `ApiResponse`); không thêm field BE không trả.
4. Mỗi spec `data-access` bắt buộc có: payload hợp lệ; payload thiếu/null không crash; nhánh `401`, `403`, `404`, `500` lan ra lỗi thật (không thành mảng rỗng).
5. Spec component/page có trạng thái loading, empty, error, 403 và tương tác chính.
6. Chỉ dữ liệu synthetic đã che: không email/tọa độ/ảnh UAV/token thật (`@example.test`, tọa độ giả).
7. File trong `.claude/locked-tests.txt`, `*.acceptance.spec.ts`, `e2e/**` chỉ sửa ở `SDD_PHASE=RED`; pha `CODE` sửa `src/`, không sửa assertion để ép xanh.
8. Chạy targeted trước: `npx ng test --watch=false --include=<spec>`; E2E theo `.agents/skills/playwright-e2e/SKILL.md`.
