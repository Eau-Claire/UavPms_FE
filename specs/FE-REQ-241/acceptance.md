# [FE-REQ-241] Agreed Acceptance Test List (Gate 5 — Locked TDD)

- **Status**: `FROZEN`
- **Approved By (QA/PO)**: Human Owner (Bu) — `DUYỆT FROZEN FE-REQ-241` (Q-241 PA1)
- **Approved Date**: `2026-12-13`

---

## 1. Bảng Ánh xạ `FR-xxx` / `HC-xx` ↔ Test Case (Given-When-Then)

| Mã Spec | Kịch bản Gherkin (Given / When / Then) | Loại Test & File Đích | Trạng thái |
|---|---|---|---|
| `FR-001` | **Given** nhiệm vụ `InProgress` đang mở ở tab `overview` **When** bấm tab `results` hoặc `processing` (và khi `queryParamMap` thay đổi `?tab=towers`) **Then** `Router.navigate` được gọi với `queryParams: { tab }`, `queryParamsHandling: 'merge'`, `replaceUrl: true` và `activeTab()` đồng bộ đúng | `Vitest` (`src/app/features/missions/pages/mission-detail/mission-detail-241.spec.ts`) | `[ ] RED -> GREEN` |
| `FR-002` | **Given** nhiệm vụ ở `PendingAcceptance`/`Postponed` vs `Confirmed` (có 1/2 Inspector đã `checkedInAt`) vs `InProgress`/`Completed` **When** render `MissionDetail` **Then** `PendingAcceptance`/`Postponed` hiện đủ thanh + thẻ; `Confirmed` hiện 1 dòng `Đội ngũ: ...` + `Chờ Inspector check-in (1/2 đã check-in)`; các trạng thái còn lại chỉ hiện 1 dòng `Đội ngũ: n/n đã xác nhận`, không có lưới thẻ | `Vitest` (`mission-detail-241.spec.ts`) | `[ ] RED -> GREEN` |
| `FR-003` | **Given** nhiệm vụ có `confirmationDeadline` ở `Confirmed`, `InProgress`, `Completed` **When** render `MissionDetail` **Then** không hiển thị nhãn `Hạn chót xác nhận:` | `Vitest` (`mission-detail-241.spec.ts`) | `[ ] RED -> GREEN` |
| `FR-004` + `HC-01` | **Given** `MissionDto` chỉ trả `managerId` và `managerEmail: 'mgr@evn.vn'` (không có `managerFullName`) **When** gọi `formatMissionApprover` hoặc render `MissionDetail` **Then** không bao giờ hiển thị `mgr@evn.vn`; nếu không tra được họ tên từ `availableUsers()` thì hiển thị `—` | `Vitest` (`mission-detail-241.spec.ts`) | `[ ] RED -> GREEN` |
| `FR-005` + `HC-02` | **Given** `.app-content` đang cuộn xuống (`scrollTop = 400`) ở tab `Tải dữ liệu` **When** chuyển sang tab `Xử lý dữ liệu` **Then** `.app-content.scrollTop` được reset về `0`, `.header-title-row .mission-header-status` luôn hiển thị nhãn trạng thái đúng (không pill/nền hộp), và file `_mission-page.scss` không còn tồn tại | `Vitest` (`mission-detail-241.spec.ts`) | `[ ] RED -> GREEN` |
| `HC-03` | **Given** `ActivatedRoute` mock chỉ có `snapshot` (không có `queryParamMap` observable) **When** khởi tạo `MissionDetail` **Then** không throw lỗi runtime | `Vitest` (`mission-detail-218.spec.ts`, `mission-detail-219.spec.ts`) | `[ ] PASS` |

---

## 2. Test Khóa Cũ Cần Supersede

- Không (`0` test khóa cũ cần sửa).

---

## 3. Static Gates

- `npm run check:policy`, `npm run check:arch`, `npm run lint:changed`, targeted Vitest và `npm run verify:all` pass 100%.
