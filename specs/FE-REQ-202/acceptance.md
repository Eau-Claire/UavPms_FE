# [FE-REQ-202] Agreed Acceptance Test List (retro-spec)

- **Approved By**: Human Owner (duyệt bù 2026-12-07) — test viết cùng code do prompt overnight, KHÔNG theo RED → LOCK → GREEN.
- **Trạng thái**: code-verified, chờ JUDGE độc lập.

## 1. Ánh xạ FR / HC ↔ Test

| Mã | Given / When / Then | File test | Trạng thái |
|---|---|---|---|
| `FR-001` / `HC-04` | `list` gửi `page=1`, `pageSize`, lọc; normalizer giữ `null` khi thiếu | `projects-api.spec.ts` | GREEN |
| `FR-001` / `HC-05` | Bảng dự án chỉ có "Chi tiết", trạng thái "Đang triển khai" | `project-list.spec.ts` | GREEN |
| `FR-002` | Tạo xong điều hướng `/projects/p9`; `409 PROJECT_DATE_RANGE_CONFLICT` hiện thông báo ánh xạ | `project-list.spec.ts` | GREEN |
| `FR-002` | Body tạo được trim, chỉ gửi `transmissionLineIds` khi có | `projects-api.spec.ts` | GREEN |
| `FR-003` / `FR-004` | Draft có đúng `Chỉnh sửa, Kích hoạt, Hủy dự án`; tuyến khác vùng không hiện | `project-detail.spec.ts` | GREEN |
| `FR-005` | Thêm `l2` gửi `{transmissionLineIds:['l2'], towerIds:['t1','t2']}`; `409 TOWER_LOCKED_IN_PROJECT` hiện ánh xạ | `project-detail.spec.ts`, `projects-api.spec.ts` | GREEN |
| `FR-006` | < 100% gửi lý do; 100% gửi không lý do (`{}`) | `project-detail.spec.ts`, `projects-api.spec.ts` | GREEN |
| `FR-007` | `listActive` đi 2 trang, bỏ dự án Draft | `projects-api.spec.ts` | GREEN |
| `FR-007` | Picker chỉ hiện dự án cùng khu vực; chưa chọn → không gọi `create`; chọn `p1` → payload có `projectId:'p1'` | `assessment-create.spec.ts` | GREEN |
| `FR-007` | Payload `POST /pre-mission-assessments` có `projectId`; đọc lại `projectCode` | `pre-mission-api.spec.ts` | GREEN |
| `FR-007` (hồi quy FE-REQ-101) | Luồng tạo cũ vẫn đúng sau khi chọn dự án (assertion giữ nguyên) | `assessment-create.acceptance.spec.ts` | GREEN sau khi áp setup |
| `FR-009` | `normalizeMission` đọc trường dự án + spans (geometry `null` an toàn); thiếu → `null`/`[]` | `missions-api.spec.ts` | GREEN |
| `FR-010` | `400 PROJECT_REQUIRED`, `409 PROJECT_NOT_ACTIVE` lan ra lỗi thật; toast hiện ánh xạ `PROJECT_NOT_ACTIVE` | `pre-mission-api.spec.ts`, `assessment-create.spec.ts` | GREEN |
| `FR-010` | `409 PROJECT_HAS_ACTIVE_MISSIONS` khi hủy hiện ánh xạ, không lộ `raw` | `project-detail.spec.ts` | GREEN |
| `FR-011` | Picker lỗi 403 → thông báo + "Tải lại dự án"; chi tiết `404` → không tìm thấy; `403` → lỗi thật | `assessment-create.spec.ts`, `project-detail.spec.ts` | GREEN |
| `HC-01` | `/projects` chỉ SystemAdmin/Manager (route + sidebar) | `route-access.spec.ts`, `sidebar.spec.ts` | GREEN |
| `HC-02` | `401/403/404/409/500` lan ra lỗi, không thành danh sách rỗng | `projects-api.spec.ts` | GREEN |

## 2. Chưa có test (ghi nhận cho JUDGE)

- Hiển thị "Dự án kiểm tra" / "Khoảng cột" trên `mission-detail` chưa có assertion DOM riêng (chỉ test normalizer).
- `MISSION_LOCKED_AFTER_DISPATCH` ở `mission-create` dựa trên ánh xạ chung, chưa có test component riêng.
- E2E Playwright cho `/projects`.
