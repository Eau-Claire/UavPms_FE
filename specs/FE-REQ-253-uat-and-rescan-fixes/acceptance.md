# Acceptance Criteria — FE-REQ-253

- **Status**: `FROZEN`
- **Approved By / Date**: Human Owner Bu — 2026-12-19 (`Q-253-1=CÓ`, `Q-253-2=CÓ`)

## 1. Bảng ánh xạ FR / HC ↔ Test RED khóa

File test RED mới (khóa trong `.claude/locked-tests.txt` ở bước TEST):
- `src/app/features/missions/pages/mission-detail/fe-req-253-uat-and-rescan.spec.ts`

| Mã | Given / When / Then | File test đích |
|---|---|---|
| **FR-001** | Given `MissionDetail` có `missionSpans` chứa `s-1` (`LN-HCM-TDUC-KCC:SPC_TD_01_002-SPC_TD_01_001`) và phát hiện gắn `targetAssetType: 'Span', spanId: 's-1'`; When mở tab Phát hiện; Then thẻ hiển thị `Khoảng cột` + `LN-HCM-TDUC-KCC:SPC_TD_01_002-SPC_TD_01_001` (không hiện `"Cột chưa xác định"` / `"Chưa gắn cột"`). | `fe-req-253-uat-and-rescan.spec.ts` |
| **FR-001** | Given phát hiện gắn `towerId: 't-1'` (`T01`); Then thẻ hiển thị `Cột điện` + `T01`. Given phát hiện không gắn cột lẫn khoảng cột (hoặc BE trả `"Cột chưa xác định"`); Then thẻ hiển thị `Tài sản` + `—`. | `fe-req-253-uat-and-rescan.spec.ts` |
| **FR-001 / HC-01 / HC-02** | Given `MissionsApi.getMissionDetections('m-1')`; When gọi API; Then gửi `GET /missions/m-1/ai-analysis/detections`, parse đúng `targetAssetType`, `towerId`, `spanId`; khi trả `401/403/404/500` thì propagate lỗi, không nuốt thành `[]`. | `fe-req-253-uat-and-rescan.spec.ts` |
| **FR-002** | Given `detectionStatusLabel('Pending')` và `detectionStatusLabel('InReview')`; Then cả hai trả `'Chờ thẩm định'`; `MissionDetail`, `DetectionList`, `DetectionReview`, `GisDetailPanel` hiển thị thống nhất `'Chờ thẩm định'`; `statusLabel('PENDING')` giữ nguyên `'Chờ duyệt'` (không ảnh hưởng báo cáo hiện trường). | `fe-req-253-uat-and-rescan.spec.ts` |
| **FR-003** | Given `MissionDetail` có `missionSpans`; When render khối `"Khoảng cột (N)"`; Then không còn thẻ `<a>` / link `"Chi tiết"` cạnh từng dòng khoảng cột, và nút `.mission-span-waypoint` vẫn chọn được khoảng cột bằng click/keyboard. | `fe-req-253-uat-and-rescan.spec.ts` |
| **FR-004** | Given mở modal Thêm UAV ở `/drones`; Then nhãn ô `drone-code` là `Mã UAV` (không chứa `(Drone Code)`). | `fe-req-253-uat-and-rescan.spec.ts` |
| **FR-005** | Given `SYSTEM_SETTING_GROUP_LABELS.PreMission` và trang `/system/settings`; Then hiển thị `'Ngưỡng kiểm tra tiền bay'` (không chứa `'Ngưỡng Pre-Mission'`). | `fe-req-253-uat-and-rescan.spec.ts` |
| **FR-006** | Given bảng `/drones`; Then ô mã UAV ở cột 1 không chứa thẻ `<a>` (chữ thường), vẫn có link `Chi tiết` ở cột cuối. | `fe-req-253-uat-and-rescan.spec.ts` |
| **FR-007** | Given `/projects/:id` tab Vị trí cột; Then ô `Mã cột` không chứa `<a>` (chữ thường) và cột cuối `Thao tác` có link `Chi tiết` trỏ tới `/towers/:id`. | `fe-req-253-uat-and-rescan.spec.ts` |
| **FR-008** | Given bảng `/pre-mission`, `/missions`, `/maintenance`, `asset-history-tabs` (tab bảo trì của `/towers/:id`); Then ô mã dài dùng `.cell-code-wrap` (không dùng `.cell-truncate`) để không bị cắt `…` ở 1280px. | `fe-req-253-uat-and-rescan.spec.ts` |

## 2. Danh sách test đã khóa cần supersede (`C-07`) — chỉ sửa sau khi Human Owner duyệt

| File khóa | Dòng | Assertion cũ | Cập nhật sau supersede (giữ nguyên mọi assertion khác) | Lý do |
|---|---:|---|---|---|
| `src/app/features/towers/pages/span-detail/span-entry-points-246.spec.ts` | 525 | `expect(rows[0].querySelector('a[href="/spans/s1"]')?.textContent?.trim()).toBe('Chi tiết');` | `expect(rows[0].querySelector('a')).toBeNull();` | FR-003 bỏ link `"Chi tiết"` cạnh từng khoảng cột ở `MissionDetail`. |
| `src/app/features/missions/pages/mission-detail/mission-detail-map-spans-249.spec.ts` | 217 | `expect(spansPanel?.querySelector('a[href="/spans/s-1-2"]')?.textContent?.trim()).toBe('Chi tiết');` | `expect(spansPanel?.querySelector('a')).toBeNull();` | FR-003 bỏ link `"Chi tiết"` trong danh sách `"Khoảng cột (2)"`; vẫn giữ bước 3 kiểm tra link `/spans/s-1-2` ở khối `"Tài sản đang chọn"`. |
| `src/app/features/projects/pages/project-detail/project-detail-ux.spec.ts` | 190, 212, 220 | Kiểm tra `tbody a.code-link` cho `/towers/t1` và text mã cột sau sắp xếp | `:190` kiểm `tbody a.code-link` là `null` và `tbody a.app-btn-action[href="/towers/t1"]` nhãn `'Chi tiết'`; `:212,220` đọc mã cột từ `tbody tr td:nth-child(3)` | FR-007 chuyển mã cột sang chữ thường + điều hướng qua cột `"Thao tác"` (`Chi tiết`). |
