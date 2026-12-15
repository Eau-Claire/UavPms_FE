# [FE-REQ-242] Agreed Acceptance Test List (Gate 5 — Locked TDD)

- **Status**: `FROZEN`
- **Approved By (QA/PO)**: Human Owner (Bu) — `DUYỆT FROZEN FE-REQ-242` (duyệt nguyên văn quy tắc Q-242)
- **Approved Date**: `2026-12-13`

---

## 1. Bảng Ánh xạ `FR-xxx` / `HC-xx` ↔ Test Case (Given-When-Then)

| Mã Spec | Kịch bản Gherkin (Given / When / Then) | Loại Test & File Đích | Trạng thái |
|---|---|---|---|
| `FR-001` | **Given** bộ stylesheet ứng dụng và các màn `project-detail`, `reports-page`, `region-management`, `mission-detail` **When** kiểm tra rule CSS/DOM của `.uav-code`, `.mono-value`, `.report-mono`, `.ant-select-selection-search-input`, `globals.css` **Then** mã/ngày/số dùng `var(--font-sans)` + `tabular-nums`, không có `font-weight: 900`, còn `--font-mono` chỉ dùng cho tọa độ GPS | `Vitest` (`src/app/features/reports/pages/reports-page/typography-table-standards-242.spec.ts`) | `[ ] RED -> GREEN` |
| `FR-002` | **Given** các file SCSS `header.scss`, `drone-management.scss`, `mission-create.scss`, `_review-page.scss`, `field-report-list.scss`, `mission-detail.scss`, `unified-dashboard-shell.scss` **When** quét khai báo `font-size` **Then** không còn cỡ chữ `< 12px`, và nội dung/bảng đạt tối thiểu `13px` | `Vitest` + CSS audit (`typography-table-standards-242.spec.ts`) | `[ ] RED -> GREEN` |
| `FR-003` | **Given** `src/styles/_operations.scss` và DOM của `AssessmentList`, `ReportsPage`, `ProjectList`, `ProjectDetail`, `RegionDetail` **When** render bảng dữ liệu **Then** `_operations.scss` có `.col-date`, `.col-num`, `.col-status`, `.col-action` căn giữa, các cột ngày giờ/số liệu/trạng thái/thao tác trên cả `th` lẫn `td` dùng đúng class, và `<colgroup>`/`min-width` của `assessment-list.html` đủ rộng cho `Ngày dự kiến bay` và `Nhiệm vụ` không bị sticky `Thao tác` đè cắt | `Vitest` (`typography-table-standards-242.spec.ts`, `reports-page.spec.ts`) | `[ ] RED -> GREEN` |
| `FR-004` | **Given** `ReportsPage` nhận dữ liệu từ `GET /reports` **When** render bảng báo cáo **Then** cột cuối là `Thao tác` (`.col-action.col-sticky-right`) chứa link `.app-btn-action` ghi chữ `Chi tiết` trỏ `/reports/:id` | `Vitest` (`typography-table-standards-242.spec.ts`, `reports-page.spec.ts`) | `[ ] RED -> GREEN` |
| `FR-005` + `HC-01..03` | **Given** nguyên văn Bu duyệt tại `Q-242` **When** đối chiếu `.agent/rules/20-ux-ui-standards.md`, `docs/UI_DESIGN_TOKENS.md` và chạy `npm run check:policy` + `npm run build` **Then** nội dung tài liệu khớp 100%, không thêm CDN font ngoài, initial bundle `< 900 kB` | `Policy + Build + Spec check` | `[ ] RED -> GREEN` |

---

## 2. Test Khóa Cũ Cần Supersede

- Không nếu giữ `project-detail-ux.spec.ts:186` bằng cách chỉ dùng `.col-date` / `.col-num` / `.col-status` / `.col-action` (không đặt `.col-center` trên `project-detail.html`). *(Nếu Bu yêu cầu gộp luôn `.col-center` trên `project-detail`, cần supersede 1 dòng `project-detail-ux.spec.ts:186`)*.

---

## 3. Static Gates

- `npm run check:policy`, `npm run check:arch`, `npm run lint:changed`, targeted Vitest và `npm run verify:all` pass 100%.
