# Angular Architecture (UAV-PMS Frontend v2.0)

> **Nguồn sự thật bổ trợ**: Quy tắc bất biến nằm ở [`.specify/memory/constitution.md`](../.specify/memory/constitution.md) (`C-01..C-07`), đặc tả nghiệp vụ ở [`docs/MASTER_SYSTEM_SPEC.md`](./MASTER_SYSTEM_SPEC.md), hợp đồng API ở [`docs/contracts/`](./contracts/api-index.md), và quy chuẩn coding tại [`AGENTS.md`](../AGENTS.md).

## 1. Tech Stack & Runtime Principles

- **Angular 21** (standalone components mặc định, không ghi `standalone: true`, `ChangeDetectionStrategy.OnPush`, `inject()`, `input()`/`output()`/`computed()`, signals với `.set()`/`.update()`).
- **Templates**: Native control flow (`@if`, `@for`, `@switch`), `[class.*]` / `[style.*]` (không `ngClass`/`ngStyle`), `host` metadata (không `@HostBinding`/`@HostListener`), Reactive Forms, WCAG 2.2 AA.
- **TypeScript Strict**: Tuyệt đối không dùng `any`; validate `unknown` tại ranh giới `data-access/`.
- **Local-Only GIS**: `MapLibre GL` + `pmtiles` (`/maps/evnspc-south-z12.pmtiles`) + schematic local fallback qua `src/app/shared/gis/local-gis.ts` (0 request bản đồ/tile/CDN ra ngoài).
- **Realtime**: SignalR `@microsoft/signalr` chỉ cho `/hubs/notifications` (dedupe popup theo ID ở FE). Telemetry UAV đi **MQTT** qua WSS, RAM-only, chỉ kết nối khi mission `InProgress` trên màn tổng quan (`C-04`, `docs/contracts/realtime-events.md` §2). Silent token refresh nằm trong `core/auth/`.

## 2. Repository Structure (`src/app/`)

```text
src/app/
├── core/
│   ├── auth/           # authGuard, roleGuard, route-access (5 canonical roles), JWT & silent refresh
│   ├── facility/       # facility/region scope store
│   ├── http/           # HTTP interceptors & gateway fallback
│   ├── layout/         # App shell, header, sidebar, notification link mapping
│   ├── services/       # Serial/Flight Controller (BetaflightSerialService) & core services
│   └── toast/          # Toast notification container & service
├── models/             # Strict TypeScript domain models (không phụ thuộc Angular UI)
├── shared/
│   ├── components/     # Reusable UI primitives (pagination, data-state, defect-image, ...)
│   ├── errors/         # Business error message mappers
│   ├── gis/            # Local-only PMTiles style builder & coordinate safety helpers
│   ├── idempotency/    # IdempotencyKeyTracker
│   ├── pipes/          # Shared formatting pipes
│   ├── status/         # Unified status/priority labels & WCAG AA color classes
│   └── utils/          # Shared date (UTC+7), payload & RBAC helpers
└── features/           # Lazy-loaded feature modules (không cross-import giữa các features)
    ├── ai-analysis/    # Standalone AI test upload (Analyst & SystemAdmin)
    ├── analyst-review/ # AI defect queue & review (Active Learning đã ẩn khỏi vận hành)
    ├── audit/          # System audit log viewer (SystemAdmin / Manager)
    ├── auth/           # Login, OTP, forgot/reset/change password
    ├── drones/         # UAV fleet, Flight Controller pairing & Drone Detail BIST/FC
    ├── gis/            # Local-only GIS infrastructure monitoring
    ├── maintenance/    # Maintenance tickets, before/after proofs & material logs
    ├── missions/       # Mission lifecycle (MF02/MF03), 3-role accept, GPS 50m check-in, upload & review
    ├── monitor/        # Dashboard (SCR-02), inspection history & role home views
    ├── notifications/  # SignalR notifications store & realtime hub handler
    ├── pre-mission/    # Pre-Mission Readiness (MF01 — role headcount & Ready same-region UAVs)
    ├── reports/        # Operational reports (PDF/Excel on-demand, frozen Snapshot)
    ├── shared/         # Cross-feature routed pages (ví dụ 403 Forbidden)
    ├── system-settings/# Dynamic SystemSettings console (SystemAdmin)
    ├── towers/         # Regions & powerline towers management
    └── users/          # User management, multi-role & geographic scope assignment
```

## 3. Strict Layer Boundaries (Enforced by `npm run check:arch`)

1. **`core/`**: Hạ tầng dùng chung toàn app (auth, layout, HTTP, serial, toast).
2. **`models/`**: Thuần TypeScript types/interfaces, không import UI Angular.
3. **`shared/`**: UI primitives và helpers dùng chung; **cấm** import từ `features/`.
4. **`features/<domain>/`**:
   - `data-access/`: Tầng **duy nhất** được inject `HttpClient` và parse `unknown` API payload thành domain model chuẩn; giữ state bằng Angular Signals.
   - `pages/` & `components/`: Chỉ trình bày và điều phối UI (`OnPush`), không tự parse raw API response hay tính toán nghiệp vụ thay Backend.
   - Các `features/*` **không cross-import** trực tiếp lẫn nhau.

## 4. Quality & Verification Targets

- **Navigation (`NFR-USA-01`)**: Đi từ Dashboard (`SCR-02`) đến mọi màn hình nghiệp vụ chính trong `<= 3` clicks (1 click qua sidebar chính; `/system/settings` và `/system/audit-logs` trong `2` clicks qua menu tài khoản hoặc drawer).
- **Timezone & UI Consistency**: Backend lưu UTC (`Z`), Frontend hiển thị tiếng Việt theo `UTC+7` (`dd/MM/yyyy HH:mm`) qua `src/app/shared/utils/`; mọi danh sách mặc định mới nhất lên đầu (`DESC`); tuyệt đối không hiển thị `"N/A"` hay `"AI Review"` sau khi đã duyệt.
- **Verification Commands**:
  - `npm run verify:all` (`check:policy` + `check:arch` + `lint:changed` + `ng test --watch=false` + `ng build`)
  - `npm run lint` (ESLint + Angular template accessibility — WCAG 2.2 AA)
  - `npm run test:e2e` (Playwright E2E kiểm thử bổ sung nội bộ của FE)
