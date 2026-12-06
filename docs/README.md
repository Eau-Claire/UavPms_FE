# UAV-PMS Frontend — Documentation Index

Tài liệu cho **UAV-PMS Frontend (Angular 21)** (`d:\UavPms_FEE`). Điểm vào cho AI agent: [`AGENTS.md`](../AGENTS.md).

## 1. Bất biến & Đặc tả (khóa bởi hook, chỉ sửa ở `SDD_PHASE=SPEC`)

| Tài liệu | Vai trò |
|---|---|
| [`.specify/memory/constitution.md`](../.specify/memory/constitution.md) | Bất biến kỹ thuật `C-01..C-07` (đồng bộ từ BE) |
| [`MASTER_SYSTEM_SPEC.md`](./MASTER_SYSTEM_SPEC.md) | Đặc tả tổng thể DB → BE → Contract → FE |
| [`AI_SECURITY_AND_GOVERNANCE.md`](./AI_SECURITY_AND_GOVERNANCE.md) | Dữ liệu nhạy cảm, Local-only GIS, RBAC, PII/JWT |
| [`../specs/`](../specs/RTM.md) | Spec theo REQ (`spec.md` + `acceptance.md`) và RTM |

## 2. Hợp đồng BE ↔ FE (`contracts/`)

| Tài liệu | Nguồn | Vai trò |
|---|---|---|
| [`api-index.md`](./contracts/api-index.md) | BE (chép nguyên văn) | Tra route trước khi gọi/sửa API; cảnh báo legacy `W-xx` |
| [`openapi.json`](./contracts/openapi.json) | BE (chép nguyên văn) | Schema REST chuẩn |
| [`rbac-matrix.md`](./contracts/rbac-matrix.md) | BE (chép nguyên văn) | Role × endpoint, luật vùng/assignment, mã lỗi quyền |
| [`realtime-events.md`](./contracts/realtime-events.md) | BE (chép nguyên văn) | SignalR `/hubs/notifications` + MQTT telemetry |
| [`HANDOFF.md`](./contracts/HANDOFF.md) | Bản FE (trộn chọn lọc) | Trạng thái, quyết định Human Owner, delta còn mở (≤ 50 dòng) |
| [`openapi.draft.yaml`](./contracts/openapi.draft.yaml) | FE | Delta FE-First chưa có ở BE (`x-req-id`, `x-status: proposed`) |

## 3. Kỹ thuật FE

- [`ANGULAR_ARCHITECTURE.md`](./ANGULAR_ARCHITECTURE.md): cấu trúc `src/app/`, ranh giới layer, chuẩn Angular 21.
- [`UI_DESIGN_TOKENS.md`](./UI_DESIGN_TOKENS.md): token EVN, typography/density, Quiet Chrome, chuẩn bảng/filter/status.

## 4. Tài liệu báo cáo đồ án

- [`BA_REPORT_REFERENCE.md`](./BA_REPORT_REFERENCE.md): `BR-xxx`, `MSG-xxx`, state machine, NFR, ánh xạ Report 3/4/5.
- [`REPORT_AUDIT_TRUTH_SHEET.md`](./REPORT_AUDIT_TRUTH_SHEET.md): đối chiếu báo cáo với hiện trạng.
- `samples/`: file Excel mẫu import cột điện.

## 5. Lệnh kiểm tra (`package.json`)

```bash
npm start                     # Dev server http://localhost:5173
npm run verify:all            # check:policy + check:arch + lint:changed + unit tests + build
npm run check:policy          # Chặn map online, rò rỉ secret/log
npm run check:arch            # Ranh giới feature/layer
npx ng test --watch=false     # Toàn bộ Vitest
npm run test:e2e              # Playwright E2E
```

Tài liệu cũ (`api_spec.md`, `CODING_STANDARDS.md`, `mainflows/`, `TEAM_MVP_ACTION_PLAN.md`…) đã xóa; xem lịch sử bằng `git log -- docs/`.
