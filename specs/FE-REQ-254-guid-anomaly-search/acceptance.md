# Acceptance Criteria — FE-REQ-254

- **Status**: `FROZEN`
- **Approved By / Date**: Human Owner Bu — 2026-12-19 (`DUYỆT FROZEN FE-REQ-254`)

## 1. Bảng ánh xạ FR / HC ↔ Test RED khóa

File test RED mới (khóa trong `.claude/locked-tests.txt` ở bước TEST):
- `src/app/features/analyst-review/pages/detection-list/fe-req-254-guid-search.spec.ts`

| Mã | Given / When / Then | File test đích |
|---|---|---|
| **FR-001** | Given `DetectionList` đã tải danh sách; When người dùng dán GUID hợp lệ (kể cả có khoảng trắng hai đầu) vào ô tìm kiếm và hết debounce; Then hệ thống gọi `AnomalyApi.getAnomalyById(guid)` (không gọi lại `listPending`/`listReviewed`) và gọi `router.navigate(['/ai-review', guid], ...)`. | `fe-req-254-guid-search.spec.ts` |
| **FR-001 / HC-01** | Given `DetectionList` đang hiển thị danh sách có sẵn 1 bản ghi; When nhập GUID và `getAnomalyById` trả lỗi HTTP `404`; Then `ToastService.error` nhận thông báo `"Không tìm thấy khiếm khuyết"`, danh sách đang hiển thị vẫn giữ nguyên bản ghi ban đầu (không rỗng), và không điều hướng. | `fe-req-254-guid-search.spec.ts` |
| **FR-001 / HC-01** | Given `DetectionList` đang hiển thị danh sách; When nhập GUID và `getAnomalyById` trả lỗi HTTP `500` (hoặc `403`); Then `ToastService.error` nhận thông báo lỗi thật (không chứa `"Không tìm thấy khiếm khuyết"`), danh sách không bị xóa rỗng, và không điều hướng. | `fe-req-254-guid-search.spec.ts` |
| **FR-001** | Given `DetectionList` đã tải danh sách; When người dùng nhập chuỗi không phải GUID (vd. `SPC_TD_01_002`); Then `getAnomalyById` KHÔNG được gọi, hệ thống gọi `listPending` với `search: 'SPC_TD_01_002'` theo luồng tìm kiếm cũ. | `fe-req-254-guid-search.spec.ts` |
| **FR-002** | Given `DetectionList` đã render; When kiểm tra ô tìm kiếm `input[type="search"]`; Then `placeholder` và `aria-label` đều bằng `"Tìm theo mã khiếm khuyết, loại, mã cột"`. | `fe-req-254-guid-search.spec.ts` |

## 2. Test đã khóa bị ảnh hưởng

Không có test khóa nào trong `.claude/locked-tests.txt` bị ảnh hưởng.
