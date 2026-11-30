# UAV-PMS Frontend Documentation Index

Thư mục này chứa tài liệu đặc tả và kỹ thuật cho **UAV-PMS Frontend (Angular 21)** (`d:\UavPms_FEE`).

## 1. Tài liệu Nguồn Sự Thật Hiện Hành (v2.0 — Dùng để Code & Viết Report)

1. **[MASTER_SYSTEM_SPEC.md](./MASTER_SYSTEM_SPEC.md)** (**v2.0** — *Single Source of Truth*): Đặc tả tổng thể DB → Backend → OpenAPI/SignalR → Frontend cho toàn hệ thống sau khi hoàn thiện code.
2. **[BA_REPORT_REFERENCE.md](./BA_REPORT_REFERENCE.md)** (**v2.0**): Tài liệu chuẩn hóa `BR-001..BR-080`, `MSG-001..MSG-504`, 7 State Machines, 37 bảng DB, 6 class AI, bộ NFR và ánh xạ sang Report 3 (SRS), Report 4 (SDD), Report 5 (Test Doc) & BM04.
3. **[AI_SECURITY_AND_GOVERNANCE.md](./AI_SECURITY_AND_GOVERNANCE.md)**: Quy tắc bảo mật bắt buộc (Local-only GIS, phân loại dữ liệu nhạy cảm, RBAC 5 roles, không rò rỉ PII/JWT/tọa độ).
4. **[ANGULAR_ARCHITECTURE.md](./ANGULAR_ARCHITECTURE.md)**: Cấu trúc `src/app/`, ranh giới layer (`core/` → `shared/` → `features/`), quy chuẩn Angular 21 & verification gates.
5. **[TEAM_MVP_ACTION_PLAN.md](./TEAM_MVP_ACTION_PLAN.md)** (**v2.0**) & **[contracts/HANDOFF.md](./contracts/HANDOFF.md)**: Hiện trạng MVP, lộ trình Đợt 0–4 và nhật ký khóa hợp đồng BE ↔ FE.

## 2. Lệnh Kiểm tra Chính thức (`package.json`)

```bash
npm start                     # Chạy Angular dev server tại http://localhost:5173
npm run build                 # Production build (dist/uav-pms-frontend/browser)
npm run lint                  # ESLint + Angular template A11y (WCAG 2.2 AA)
npx ng test --watch=false     # Chạy toàn bộ Vitest unit tests
npm run verify:all            # check:policy + check:arch + lint:changed + unit tests + build
npm run test:e2e              # Playwright E2E (kiểm thử bổ sung nội bộ của FE)
```

## 3. Tài liệu Lịch sử / Đã Lỗi thời (`LEGACY / DEPRECATED` — Không dùng làm nguồn đặc tả)

- [`mainflows/MF01_v2.0_FE_PreMission_Readiness.md`](./mainflows/MF01_v2.0_FE_PreMission_Readiness.md), [`mainflows/MF02_v2.0_FE_Create_Assign_Mission.md`](./mainflows/MF02_v2.0_FE_Create_Assign_Mission.md), [`mainflows/UAVPMS_FE_UI_Refactor_v2.0.md`](./mainflows/UAVPMS_FE_UI_Refactor_v2.0.md): Bản nháp trước đợt khóa `v2.0` (`2026-11-27`) — còn chứa Open-Meteo `10 m/s`, Leaflet, BIST trong Pre-Mission, `drone-handover`, `Alerts`.
- [`PROJECT_FUNCTIONAL_SPEC.md`](./PROJECT_FUNCTIONAL_SPEC.md), [`api_spec.md`](./api_spec.md), [`ISSUES_SIGNALR_REALTIME.md`](./ISSUES_SIGNALR_REALTIME.md), [`AI_CHAT_PROMPTS.md`](./AI_CHAT_PROMPTS.md): Bản cũ trước `v2.0`.
- [`CODING_STANDARDS.md`](./CODING_STANDARDS.md) & [`DEVELOPMENT_SETUP.md`](./DEVELOPMENT_SETUP.md): Tài liệu khởi tạo ban đầu theo template React/Vite cũ (đã thay thế bởi [`AGENTS.md`](../AGENTS.md) và Angular 21).
