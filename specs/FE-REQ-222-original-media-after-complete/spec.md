# FE-REQ-222 — Khóa upload tư liệu gốc sau Complete

- **Status:** FROZEN (Human Owner, 2026-12-11 — `DUYỆT BE-REQ-218 — BE #196 / FE #84`)
- **Tier:** 1 — upload media và chuyển trạng thái
- **FE baseline:** `spec/v3-scope @ f955ba712f177449c30e1dac17217d2957742ce6`
- **Authoritative BE:** `9264477533d38aca966e8892d5f54667d2699602`, FROZEN `BE-REQ-218`, `HANDOFF D-29` / `openapi.json` / `api-index.md` / `rbac-matrix.md`. Giữ D-27 và D-28.

## Yêu cầu hành vi

| ID | Behavior |
|---|---|
| FR-001 | Trước khi xác nhận `Hoàn thành nhiệm vụ`, hộp thoại cảnh báo rõ sau khi hoàn thành sẽ không thể tải thêm ảnh/video của nhiệm vụ này (`MISSION_CONFIRMATIONS.complete`). |
| FR-002 | Khi nhiệm vụ ở trạng thái `Completed`, FE ẩn/khóa tab và điều khiển upload tư liệu gốc (`canUploadMediaNow` = `false`, `showUploadTabs` = `false`, `isUploadClosed` = `true`), tự rời tab `upload`/`processing` về `overview` và không gọi API upload gốc. |
| FR-003 | Nếu `uploadFiles` gửi lên `POST /missions/{id}/media` và BE trả `409 MISSION_ORIGINAL_MEDIA_CLOSED` (hoặc `409` xung đột dữ liệu cũ do nhiệm vụ đã chuyển `Completed` từ phiên khác), FE ánh xạ sang thông báo tiếng Việt rõ ràng trong `BUSINESS_ERROR_MESSAGES`, hiển thị lỗi, gọi `reloadMission(missionId)` tải lại Mission để cập nhật trạng thái `Completed` và đóng upload tab, và không phát toast upload thành công. |
| FR-004 | Sau `Completed`, người có quyền vẫn xem media đã lưu, kết quả AI, chụp frame, thẩm định, mark-clean, tạo lỗi thủ công/from-media, gắn cột/khoảng và upload minh chứng bảo trì; giữ luồng Complete D-27 và state machine D-28. |

## Hợp đồng và phạm vi

- Đồng bộ verbatim 4 tệp hợp đồng từ BE `9264477`: `docs/contracts/openapi.json`, `docs/contracts/api-index.md`, `docs/contracts/rbac-matrix.md`, `docs/contracts/HANDOFF.md` (`D-29`).
- Không thay đổi điều kiện Complete D-27, quyền RBAC `canUploadMissionMedia`, kích thước upload (#201) hay chính sách signed URL (#197).
- Giữ nguyên WIP UI hiện có trên các màn hình khác và trên phần table/style của `mission-detail.html`.
