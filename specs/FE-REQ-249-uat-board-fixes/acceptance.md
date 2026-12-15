# [FE-REQ-249] Agreed Acceptance Test List (Gate 5 — Locked TDD)

> **Gate 5 Rule**: Danh sách test này PHẢI được chốt trước khi Coding Agent sửa `src/`. Mọi test phải chứng minh hành vi từ `spec.md`, không bao giờ sửa assertion theo bug của code.

- **Approved By (QA/PO)**: `<chờ Human Owner Bu duyệt FROZEN>`
- **Approved Date**: `Pending`

---

## 0. Quy trình Khóa Test Chống Gian Lận (`RED → LOCK → GREEN`)

1. Sau khi Human Owner duyệt `FROZEN FE-REQ-249`, tạo 5 file test RED mới (mặc định fail đúng lý do nghiệp vụ, 0 lỗi compile) và chỉ áp dụng đúng các sửa đổi test khóa đã được duyệt tại §2.
2. Ghi 5 file mới + ghi chú duyệt supersede `C-07` vào `.claude/locked-tests.txt`, commit riêng `"test(FE-REQ-249): lock red tests"`.
3. Chuyển sang bước `CODE` — nghiêm cấm sửa bất kỳ file nào trong `.claude/locked-tests.txt`.

---

## 1. Bảng Ánh xạ `FR-001`..`FR-009` & `HC-01`..`HC-05` ↔ Test Case Đỏ Dự kiến

| Mã Spec | Kịch bản Gherkin (Given / When / Then) | Loại Test & File Đích | Trạng thái |
|---|---|---|---|
| `FR-001`, `FR-004`, `HC-02`, `HC-03` | **Given** phiếu `InProgress` giao cho Technician hiện tại **When** mở `ProofUpload` và chỉ tải 1 ảnh `After` **Then** không còn `#proof-type`, `uploadProof` gửi FormData không có `proofType`, nút `"Gửi nghiệm thu"` bật ngay khi có `>= 1` ảnh `After`, ảnh `Before` cũ vẫn hiện nhãn `"Trước sửa"`, lỗi `REPAIR_PROOF_AFTER_REQUIRED` hiện tiếng Việt rõ ràng và mô tả phiếu giữ nguyên từ BE | `Vitest` (`src/app/features/maintenance/pages/maintenance-detail/maintenance-after-only-249.spec.ts`) | `[ ] RED -> GREEN` |
| `FR-002`, `FR-008`, `HC-03` | **Given** dữ liệu defect có `categoryCode` và `media` có `validationStatus`/`kind` **When** render `MissionMediaReview`, `MissionDetail`, `FieldReportList`, `MaintenanceDetail`, `TowerDetail` **Then** chỉ hiện tên tiếng Việt (mã + `#id` ở `title`), không bao giờ in `"Trạng thái máy chủ:"`, không có `"Chờ kiểm tra"` hay `"Trạng thái kiểm tra"`, hàm nhãn nhận rỗng/null trả `'—'` và không gán `new Date()` cho `confirmedAt` | `Vitest` (`src/app/features/missions/pages/mission-detail/no-raw-be-codes-249.spec.ts`) | `[ ] RED -> GREEN` |
| `FR-003`, `HC-03`, `HC-04` | **Given** nhiệm vụ `GET /missions/{id}` không trả `spans[]` nhưng có `>= 2` cột mục tiêu **When** mở form khiếm khuyết thủ công (`MissionMediaReview`) hoặc `DetectionReview` chọn `Loại vị trí = Khoảng cột` **Then** `AnomalyApi.getMissionSpans` suy khoảng cột qua `LinesApi.getSpansForTowerLine` + `selectedSpans`; khi đang tải hiện `"Đang tải khoảng cột…"`, khi lỗi hiện báo lỗi + nút `"Thử lại"`, khi rỗng hiện `"Nhiệm vụ không có khoảng cột"` và vô hiệu chọn | `Vitest` (`src/app/features/analyst-review/pages/detection-review/mission-media-review-spans-249.spec.ts`) | `[ ] RED -> GREEN` |
| `FR-005`, `FR-006`, `FR-009`, `HC-02` | **Given** `MissionDetail`, `AiAnalysisSessionStore`, `TicketTimeline` **When** mở `?tab=activity` / kiểm tra tab, nạp `0` tệp hoặc `N` tệp `Skipped`, ticket `Cancelled`, và `Manager` thuần mở nhiệm vụ `Confirmed` **Then** không có tab/panel `"Hoạt động"` và không gọi `getMissionActivities`; stepper AI 0 tệp giữ 4 bước `pending` + `"Chưa có dữ liệu"`, `Skipped` chỉ Bước 1 `done` + `"N tệp không được AI phân tích"`; `AiAnalysisSessionStore` giữ bước 2 khi `Queued`; `TicketTimeline` `Cancelled` không có bước `current`; `Manager` thuần không thấy nút `"Bắt đầu nhiệm vụ"` và nhiệm vụ chưa `Ready` báo chờ Check-in | `Vitest` (`src/app/features/missions/pages/mission-detail/mission-detail-no-activity-ai-249.spec.ts`) | `[ ] RED -> GREEN` |
| `FR-007`, `HC-01` | **Given** bản đồ Tổng quan nhiệm vụ có khoảng cột suy theo `FE-REQ-243` **When** vẽ bản đồ và bấm vào khoảng cột trên bản đồ hoặc nhóm `"Khoảng cột (N)"` bên phải **Then** lớp `flight-span-selection` dùng `GIS_LINE_COLOR` (`#7c3aed`) + hit layer `12px` + `spanId`/`spanCode`, `"Tài sản đang chọn"` hiển thị mã khoảng cột và link `/spans/:id`, không gọi bản đồ ngoài | `Vitest` (`src/app/features/missions/pages/mission-detail/mission-detail-map-spans-249.spec.ts`) | `[ ] RED -> GREEN` |

---

## 2. Danh sách CHÍNH XÁC Test Đã Khóa Cần Supersede (`C-07` — Bắt buộc Bu Duyệt Trước BƯỚC 2)

| # | File (trạng thái khóa) | Dòng | Cũ (hiện tại) | Mới (sau supersede) | Lý do |
|---|---|---|---|---|---|
| 1 | `src/app/features/maintenance/components/proof-upload/proof-upload.spec.ts` (`.claude/locked-tests.txt:78`) | `27, 39-44, 71-85, 87-120, 132` | Mô tả `'ProofUpload (V3 Before/After)'`, helper `setProofType`, test đòi `#proof-type` có `'Trước sửa'`/`'Sau sửa'` + báo lỗi `'loại ảnh'`, test `uploadProof` nhận 4 tham số `'Before'`/`'After'`, dòng `setProofType('After')` | Đổi mô tả `'ProofUpload (BE-REQ-229 After-only)'`, bỏ `setProofType`, test xác nhận `querySelector('#proof-type') === null` và `#proof-file-hint` chứa `'Cần ít nhất 1 ảnh sau sửa chữa'` (không `'Trước sửa'`), test `uploadProof` gọi 3 tham số `(ticketId, file, notes)` không `proofType`, bỏ dòng `132` | `FR-001` (`BE-REQ-229` bỏ `proofType`) |
| 2 | `src/app/features/maintenance/pages/maintenance-detail/maintenance-detail.spec.ts` (`.claude/locked-tests.txt:80`) | `182-199` | `proofs: [afterProof]` → `expect(button('Gửi nghiệm thu')).toBeUndefined()`, đòi cả `Before + After` và text hành động chứa `'Trước sửa'` | `proofs: [afterProof]` → `expect(button('Gửi nghiệm thu')?.disabled).toBe(false)`; chỉ `proofs: [beforeProof]` → `expect(button('Gửi nghiệm thu')).toBeUndefined()`, gallery giữ `'Trước sửa'`, khối thao tác nhắc `'Cần ít nhất 1 ảnh sau sửa chữa'` và không chứa `'Trước sửa'` | `FR-001` (`BE-REQ-229` chỉ cần `>= 1` ảnh `After`) |
| 3 | `src/app/features/maintenance/data-access/maintenance-api.spec.ts` (`.claude/locked-tests.txt:77`) | `250-289, 297-299` | Test `uploadProof('t1', file, notes, 'Before'|'After')` kiểm `body.get('proofType')`; test `REPAIR_PROOF_BEFORE_AFTER_REQUIRED` đòi `.toContain('Trước sửa')` | Test `uploadProof('t1', file, ' Đã thay sứ ')` (3 tham số) kiểm `body.has('proofType') === false`; test `REPAIR_PROOF_AFTER_REQUIRED` (và `REPAIR_PROOF_BEFORE_AFTER_REQUIRED`) đòi `.toContain('ảnh sau sửa chữa')` | `FR-001` (`BE-REQ-229` bỏ `proofType`, đổi mã lỗi sang `REPAIR_PROOF_AFTER_REQUIRED`) |
| 4 | `src/app/features/missions/pages/mission-detail/mission-detail-241.spec.ts` (`.claude/locked-tests.txt:232`) | `217-220` | `query$.next(convertToParamMap({ tab: 'activity' }))` và `expect(activeTabBtn?.textContent).toContain('Hoạt động')` | `query$.next(convertToParamMap({ tab: 'maintenance' }))` và `expect(activeTabBtn?.textContent).toContain('Bảo trì')` | `FR-005` (`BUG-5` bỏ tab `"Hoạt động"`) |
| 5 | `src/app/features/missions/pages/mission-detail/mission-detail-245-tabs-ai.spec.ts` (`.claude/locked-tests.txt:259`) | `458, 478` | `'synchronizes all 8 tabs with URL...'` và phần tử `{ label: 'Hoạt động', expectedUrl: '/missions/m-245?tab=activity' }` | `'synchronizes all 7 tabs with URL...'` và bỏ phần tử `'Hoạt động'` khỏi `tabCases` | `FR-005` (`BUG-5` bỏ tab `"Hoạt động"`) |
| 6 | `src/app/features/missions/pages/mission-detail/mission-detail-243-spans.spec.ts` (`.claude/locked-tests.txt:238`) | `256` | `expect(mock.layers.get('flight-span-selection')?.paint?.['line-color']).toBe('#164397');` | `expect(mock.layers.get('flight-span-selection')?.paint?.['line-color']).toBe('#7c3aed');` | `FR-007` (`BUG-7` đồng bộ màu dây GIS `#7c3aed`) |
| 7 | `e2e/full-system-audit.spec.ts` (mẫu `e2e/**`) | `365` | `{ id: '11g_mission_detail_activity', text: 'Hoạt động' },` | Xóa dòng khỏi mảng `missionTabs` | `FR-005` (`BUG-5` bỏ tab `"Hoạt động"`) |

*(Lưu ý: các spec chưa khóa sẽ cập nhật ở bước CODE gồm `mission-detail.spec.ts:1732,1812,1830,2362`, `mission-access.spec.ts:111,117,203`, `mission-media-review-results.spec.ts:35`, `mission-detail-218.spec.ts` nếu chạm `canOperateFlight`, v.v.)*

---

## 3. Auth, RBAC, Data Integrity & Accessibility

- [ ] Chỉ `Technician` được giao sửa chữa/tải minh chứng/gửi nghiệm thu (`SystemAdmin` và `Manager` không thấy nút/form ghi).
- [ ] Chỉ `AdminInspector` thuộc nhiệm vụ mới thấy nút `"Bắt đầu nhiệm vụ"` khi nhiệm vụ ở `Ready`; `Manager` thuần không thấy nút gây `403`.
- [ ] Thiếu trường BE hoặc danh sách rỗng trả `'—'`, `'Nhiệm vụ không có khoảng cột'`, hoặc `'Chưa có dữ liệu'`; lỗi HTTP hiển thị `role="alert"` / toast kèm nút `"Thử lại"`.
- [ ] `npm run verify:all` (`check:policy`, `check:arch`, `lint:changed`, full Vitest, `ng build` Initial `< 900 kB`) đạt 100%.
