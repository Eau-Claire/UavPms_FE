---
name: tdd-red-author
description: Viết test RED (Vitest data-access/component hoặc Playwright) map 1-1 FR-xxx/HC-xx, gồm 401/403/404/500 và biên dữ liệu, xác nhận fail đúng lý do rồi khóa vào .claude/locked-tests.txt. Dùng ở SDD_PHASE=RED.
---

# TDD RED Author (pha `RED`)

Chỉ viết/sửa **test**. Không sửa code sản phẩm trong `src/` (ngoài file `*.spec.ts`), không sửa `specs/**`.

## Đầu vào
- `specs/<REQ-ID>/spec.md` (`FROZEN`) + `acceptance.md`.
- `docs/contracts/openapi.json` (fixture), `rbac-matrix.md` (ca `403`), `.claude/rules/fe-testing.md`.

## Quy trình
1. Xác nhận `SDD_PHASE=RED`. Sai pha → dừng, báo người dùng.
2. Chọn tầng: `data-access/*-api.spec.ts` (HttpTestingController) cho contract; `pages/**/*.spec.ts` hoặc `*.acceptance.spec.ts` cho hành vi UI; `e2e/*.spec.ts` cho luồng nhiều màn/role.
3. Mỗi `FR-xxx`/`HC-xx` ≥ 1 test, mã nằm trong tên: `it('FR-003 hides Approve for Inspector', ...)`.
4. Bắt buộc có:
   - happy path với fixture đúng schema `openapi.json` (`camelCase`, envelope `ApiResponse`);
   - `401`, `403`, `404`, `500` hiện lỗi thật, không thành danh sách rỗng/thành công;
   - biên dữ liệu: field thiếu/null, list rỗng, thời gian UTC → hiển thị `UTC+7`, trạng thái chuyển sai.
5. Dữ liệu synthetic (`@example.test`, tọa độ giả); không token/ảnh/tọa độ thật.
6. Chạy: `npx ng test --watch=false --include=<spec>`. Xác nhận **fail vì thiếu hành vi**, không vì lỗi compile/fixture (ghi rõ nếu type mới chưa tồn tại).
7. Append đường dẫn tương đối vào `.claude/locked-tests.txt`: `# <REQ-ID> <FR> (YYYY-MM-DD): RED x/y fail — <lý do>`.
8. Cột trạng thái trong `acceptance.md` chỉ cập nhật ở pha `SPEC`; nếu không, nhắc người dùng.

## Cấm
- Test pass ngay rồi khóa; assert yếu (`toBeTruthy()` thay cho kiểm giá trị/trạng thái).
- Sửa test đã khóa của slice khác.

## Đầu ra
- Bảng `FR/HC | file:test | kết quả RED (lý do fail)` + nội dung đã thêm vào `locked-tests.txt`; nhắc chuyển `SDD_PHASE=CODE`.
