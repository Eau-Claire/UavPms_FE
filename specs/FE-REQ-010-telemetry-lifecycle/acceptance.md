# [FE-REQ-010] Agreed Acceptance Test List (Gate 5 — Locked TDD)

> Test chứng minh hành vi từ `spec.md`; không sửa assertion theo bug của code.

- **Approved By (QA/PO)**: *(chờ Human Owner)*
- **Approved Date**: `YYYY-MM-DD`

---

## 0. Quy trình `RED → LOCK → GREEN` (Tier 1)

1. `SDD_PHASE=RED`: viết test fail cho từng `FR-xxx`/`HC-xx`, chạy xác nhận fail đúng lý do.
2. Append đường dẫn test vào `.claude/locked-tests.txt`.
3. `SDD_PHASE=CODE`: chỉ sửa `src/` tới khi GREEN.

---

## 1. Bảng Ánh xạ `FR-xxx` / `HC-xx` ↔ Test Case

| Mã Spec | Given / When / Then | Loại Test & File Đích | Trạng thái |
|---|---|---|---|
| `FR-001` | **Given** nhiệm vụ `Ready`/chưa bắt đầu hoặc `Completed` **Then** không gọi `connect`, không có thanh telemetry, không có nút tới vị trí UAV | Vitest `mission-detail.spec.ts` | `[ ] RED -> GREEN` |
| `FR-002` | **Given** nhiệm vụ `InProgress` trên màn tổng quan **Then** gọi `connect` với mã UAV của nhiệm vụ và hiển thị telemetry | Vitest `mission-detail.spec.ts` | `[ ] RED -> GREEN` |
| `FR-003` | **Given** đang `InProgress` có telemetry **When** chuyển `Completed` **Then** gọi `disconnect`, telemetry = `null`, marker/số liệu ẩn, nhãn đã dừng | Vitest `mission-detail.spec.ts` | `[ ] RED -> GREEN` |
| `FR-004` | **When** Bắt đầu thành công **Then** gọi lại `GET /missions/{id}` và chỉ kết nối sau khi BE trả `InProgress`; không tự gán `actualStart` | Vitest `mission-detail.spec.ts` | `[ ] RED -> GREEN` |
| `FR-005` | **When** component bị hủy (rời màn) **Then** `disconnect` được gọi và dữ liệu bị xóa | Vitest `mission-telemetry.service.spec.ts` | `[ ] RED -> GREEN` |
| `FR-006` | **Given** broker lỗi kết nối/đăng ký topic **Then** trạng thái `error` có thông báo; **Given** gói có `drone_id` khác **Then** bị bỏ qua | Vitest `mission-telemetry.service.spec.ts` | `[ ] RED -> GREEN` |
| `HC-01` | Bản đồ không phát request ra domain ngoài | `check:policy` + Playwright | `[ ] RED -> GREEN` |
| `HC-02` | Không ghi `localStorage`/IndexedDB, không `console.*` payload telemetry | Vitest + `check:policy` | `[ ] RED -> GREEN` |
| `HC-03` | Không có credential MQTT dài hạn dùng chung mới trong `src/environments/*` | Review + `qa-contract-verifier` | `[ ] RED -> GREEN` |

---

## 2. RBAC & Session

- [ ] `Analyst`/`Technician` không thấy khu vực telemetry (R5).
- [ ] Mất quyền khi đang xem (BE thu hồi) → ngắt và hiện lỗi, không giữ vị trí cũ.

---

## 3. Static Gates

- [ ] `npm run check:policy`, `npm run check:arch`, `npm run lint:changed`, targeted Vitest; `npm run verify:all` trước PR.
