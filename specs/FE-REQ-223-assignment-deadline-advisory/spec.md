# FE-REQ-223 — Hạn nhắc xác nhận phân công (Advisory)

- **Status:** FROZEN (Human Owner, 2026-12-11 — `DUYỆT BE-REQ-219 — BE #199 / FE #85`)
- **Tier:** 2 — luồng xác nhận và cảnh báo FE; giữ nguyên guard BE
- **FE baseline:** `spec/v3-scope @ e1be4a0606962e5ad8baaca34d468882e65361b3`
- **Authoritative BE:** `9a03d96785210f85b1f5ee39a52c0254a789f561`, FROZEN `BE-REQ-219` (giữ hợp đồng REST/OpenAPI `9264477`). Giữ D-27, D-28, D-29.

## Yêu cầu hành vi

| ID | Behavior |
|---|---|
| FR-001 | `ConfirmationDeadline` là mốc nhắc. Khi có timestamp hợp lệ và `now >= confirmationDeadline` (đúng hạn và sau hạn), FE hiển thị nhãn/cảnh báo quá hạn định dạng **UTC+7** (`dd/MM/yyyy HH:mm` / `HH:mm dd/MM/yyyy`) trên cả `MissionDetail` và `MissionInspector`, **nhưng vẫn giữ nút/hành động Xác nhận (`Accept`)** cho thành viên đúng phân công, role và trạng thái (`canRespondTo`, `acceptMemberAssignment`, `confirmMission`). |
| FR-002 | Khi chưa đến hạn (`now < deadline`) hoặc thiếu/sai định dạng timestamp (`confirmationDeadline` rỗng hoặc invalid), không báo quá hạn sai và không chặn nút Xác nhận. Tại đúng mốc hạn (`now === deadline`), hai màn thống nhất coi là đã chạm/quá mốc nhắc `0 phút` (`<= 0`). |
| FR-003 | Khi BE từ chối yêu cầu xác nhận do dữ liệu cũ (`409 INVALID_MISSION_STATE`, `403 USER_NOT_ASSIGNED`, `400`, `404`), FE hiển thị lỗi tiếng Việt qua `describeHttpError`, tự động tải lại Mission (`reloadMission`), không báo xác nhận thành công. Chỉ báo thành công khi BE trả `200 OK`. Giữ nguyên luật Postpone D-28. |

## Phạm vi & Bất biến

- Không thêm/đổi REST endpoint, OpenAPI hay RBAC BE.
- Giữ nguyên toàn bộ test khóa D-27, D-28, FE-REQ-205, FE-REQ-222 và toàn bộ WIP UI HTML/SCSS ngoài slice (trên `mission-detail.html` chỉ chỉnh đúng phần định dạng UTC+7 ở khối `confirmationDeadlineDate`, giữ nguyên các diff WIP khác).
