# FE-REQ-254 — Tìm khiếm khuyết theo mã (GUID) ở danh sách phát hiện

- **Status**: `FROZEN` (Human Owner Bu đã duyệt `DUYỆT FROZEN FE-REQ-254` ngày 2026-12-19)
- **Tier**: `Tier 2` (nghiệp vụ/UI, chỉ FE; BE đóng băng, không đổi contract/RBAC)
- **Nguồn**: `D:\UavPms_FEE-worktrees\_prompts\FE-REQ-254-goal.md` & `BATCH-253-256-all-in-one.md` (§2)

## 1. Bối cảnh & Hợp đồng API

Biên bản PDF do BE sinh in "Mã khiếm khuyết" dạng GUID (ví dụ `4a05e7ec-fd5b-40ef-9406-5eb43b5e7c56`). Ô tìm kiếm tại danh sách phát hiện (`/ai-review`, `DetectionList`) hiện chỉ gửi tham số `search` qua API danh sách nên không tra trực tiếp được theo GUID.

- **Contract (`docs/contracts/api-index.md:29`)**: `GET /anomalies/{id}` (`aiinspection_ApiResponse`, cụm chuẩn `W-02`).
- **RBAC (`docs/contracts/rbac-matrix.md:69`)**: tất cả 5 role (`SystemAdmin`, `Manager`, `Inspector`, `Analyst`, `Technician`) đều được phép gọi `GET /anomalies/{id}`.
- **Data-access có sẵn**: `AnomalyApi.getAnomalyById(id)` (`src/app/features/analyst-review/data-access/anomaly-api.ts:418`). Component không được inject `HttpClient`.
- **Điều hướng chi tiết**: `router.navigate(['/ai-review', item.id], { state: { anomaly: item, superseded: ... } })` (dùng lại `openDetail(item)` hiện có tại `detection-list.ts:307`).

## 2. Yêu cầu chức năng (FR — EARS)

- **FR-001 (Dán GUID → mở thẳng chi tiết khiếm khuyết)**:
  - KHI nội dung ô tìm kiếm tại `DetectionList` (sau khi `trim()`) khớp định dạng GUID chuẩn (RFC 4122 / `.NET` `8-4-4-4-12` hex, không phân biệt hoa thường), THÌ hệ thống PHẢI gọi `AnomalyApi.getAnomalyById(guid)` thay vì gọi API lọc danh sách (`listPending` / `listReviewed`):
    - KHI `getAnomalyById` trả về bản ghi hợp lệ, THÌ hệ thống PHẢI điều hướng tới `['/ai-review', item.id]` giữ nguyên cách điều hướng hiện có của `DetectionList`.
    - KHI `getAnomalyById` trả về `404` (hoặc `null`), THÌ hệ thống PHẢI hiển thị thông báo **"Không tìm thấy khiếm khuyết"** qua error state / toast hiện có của màn hình, **KHÔNG** xóa rỗng danh sách đang hiển thị, **KHÔNG** hiển thị trạng thái "0 kết quả", và **KHÔNG** điều hướng.
    - KHI `getAnomalyById` trả về `401` / `403` / `5xx` / lỗi mạng, THÌ hệ thống PHẢI hiển thị thông báo lỗi thật qua mapper lỗi dùng chung (`anomalyErrorMessage`, `C-03`), **KHÔNG** nuốt lỗi, **KHÔNG** lách sang endpoint khác, **KHÔNG** dùng câu `"Không tìm thấy khiếm khuyết"`.
  - KHI nội dung ô tìm kiếm không phải GUID, THÌ hệ thống PHẢI giữ nguyên luồng tìm kiếm danh sách hiện tại (`listPending` / `listReviewed`).
  - Regex và hàm kiểm tra GUID (`GUID_RE`, `isGuid`) PHẢI được định nghĩa và export dùng chung tại `src/app/shared/utils/` (không copy-paste magic regex, `C-06`).

- **FR-002 (Chữ gợi ý và nhãn truy cập ô tìm kiếm)**:
  - Ô tìm kiếm tại `detection-list.html` PHẢI có `placeholder="Tìm theo mã khiếm khuyết, loại, mã cột"` và `aria-label="Tìm theo mã khiếm khuyết, loại, mã cột"`.

## 3. Ràng buộc cứng (HC)

- **HC-01 (`C-03`)**: Không nuốt lỗi HTTP (`401`/`403`/`404`/`5xx`), không bịa dữ liệu khiếm khuyết, không đổi danh sách hiện có thành rỗng khi tra cứu GUID thất bại.
- **HC-02 (`C-06`)**: Code tuyến tính (`if/return`), không quá 2 mức lồng, không magic string/regex lặp lại; dùng helper chung trong `src/app/shared/utils/`.
- **HC-03 (`C-07`)**: Không sửa test khóa hiện có trong `.claude/locked-tests.txt`; test RED mới được khóa trước khi code.

## 4. Ngoài phạm vi (Non-goals)

- Không tìm mã tư liệu, mã minh chứng; không thay đổi ô tìm kiếm ở các màn hình khác.
- Không sửa BE, không sửa `docs/contracts/*`, không sửa `features/gis/**`, không sửa `detection-review`.
- Không đụng `src/app/features/missions/data-access/mission-telemetry.service.ts` và `src/environments/environment.development.ts`.
