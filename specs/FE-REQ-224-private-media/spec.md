# FE-REQ-224 — Hiển thị media private, làm mới URL ký và khôi phục tua video (`FE #89`)

- **Status:** FROZEN (Human Owner Bu, 2026-12-12 07:15 ICT + `OWNER-APPROVAL-197-C07-20261212-CORRECT-CHAT`)
- **Tier:** 1 — hiển thị/tua media, làm mới URL ký & kiểm soát hết quyền
- **FE baseline:** `spec/v3-scope @ 2aeb08f`
- **Authoritative BE:** `e72eee7` (`BE-REQ-222`), `HANDOFF D-31` / `openapi.json` / `api-index.md` / `rbac-matrix.md`.

## Yêu cầu hành vi

| ID | Behavior |
|---|---|
| FR-001 | FE giữ nguyên toàn bộ chuỗi query (`?X-Amz-Algorithm=...&X-Amz-Signature=...`) trên mọi URL ảnh, ảnh thu nhỏ, khung hình, video và minh chứng qua `trustedMediaUrl` và các API mapper; tiếp tục chỉ nhận origin trang/API/`trustedMediaOrigins` và giữ đường dẫn `/images/...`, `blob:`, `data:`. |
| FR-002 | Khi thẻ `<video>` hoặc `<img>` tải lỗi `(error)` từ URL được cấp trên `mission-media-review`, `detection-review`, `mission-detail` và `maintenance-detail`, FE chỉ gọi lại tối đa 1 lần mỗi URL (single-flight theo key) vào đúng endpoint GET hiện có của đối tượng (`GET /inspections/mission/{id}`, `GET /anomalies/{id}`, `GET /missions/{id}/detections`, `GET /maintenance/tickets/{id}`), không tự sinh URL mới ở FE và không tạo API refresh riêng. |
| FR-003 | Trước khi nạp lại URL mới cho `<video>` đang xem (`mission-media-review`, `detection-review`, `mission-detail`), FE lưu trạng thái phát (`currentTime`, `wasPlaying`) và khôi phục vị trí phát hợp lệ ngay tại sự kiện `loadedmetadata` của nguồn mới (giữ HTTP Range `206` để tua không bị giật về `0s`). |
| FR-004 | Nếu endpoint GET khi làm mới trả về `401` hoặc `403`, FE khóa trạng thái từ chối (`denied`) và dừng mọi lần thử lại tiếp theo (không lặp vô hạn), hiển thị rõ lỗi quyền/phiên thay vì âm thầm coi là thành công. |

## Hợp đồng và phạm vi

- Đồng bộ 4 tệp hợp đồng từ BE `e72eee7`: `docs/contracts/openapi.json`, `docs/contracts/api-index.md`, `docs/contracts/rbac-matrix.md`, `docs/contracts/HANDOFF.md` (`D-30`, `D-31`).
- Không thay đổi cấu hình broker/MinIO thật trong `src/environments/environment*.ts`, không làm `#198`/`FE #88`, không chạm WIP có sẵn ngoài phạm vi `FE-REQ-224`.
