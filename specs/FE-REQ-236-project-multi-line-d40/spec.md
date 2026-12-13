# FE-REQ-236 — Đợt kiểm tra nhiều tuyến (D-40)

- **Status** `FROZEN`
- **Risk Tier** Tier 1
- **Trace** HANDOFF D-40 / BE-REQ-230, BE main `661d26539fa7193642d0c6cfde1d957c730b5bdf`. OpenAPI snapshot trong repo.
- **Owner** Human Owner (`DUYỆT FROZEN FE-REQ-236` + Q1/Q2/Q3, 2026-12-13). **Judge** Phiên độc lập sau BUILD.

## Bất biến

- **HC-01** Giữ GIS local, dữ liệu nghiệp vụ thật, RBAC vùng/phân công và telemetry theo C-01 đến C-05.
- **HC-02** Giữ lỗi HTTP nghiệp vụ rõ; payload thiếu hiển thị trạng thái thiếu. Tái sử dụng mapper/guard/helper theo C-06.
- **HC-03** Duyệt FROZEN và từng assertion trước RED → LOCK → CODE theo C-07.

## Yêu cầu

- **FR-001 [Event]** Khi chọn vùng, form tạo đợt lọc chỉ hiển thị các tuyến đang hoạt động (`isActive !== false`) thuộc vùng đó và cho phép chọn 1..n tuyến (hỗ trợ "Chọn tất cả" / "Bỏ chọn"). Đổi vùng xóa lựa chọn cũ. `POST /projects` gửi `transmissionLineIds[]` cùng metadata (không gửi `towerIds` hay `transmissionLineId`).
- **FR-002 [State]** Form sửa đợt đọc tập tuyến ban đầu từ `transmissionLines[]` (fallback `towers[]` nếu thiếu ở fixture cũ). `PUT /projects/{id}` gửi `transmissionLineIds: null` khi không đổi tập tuyến (tuyệt đối không gửi `[]` thay cho giữ nguyên).
  - `Draft`: cho đổi toàn bộ tập tuyến (≥ 1 tuyến hoạt động cùng vùng); vùng chỉ khóa khi có `missions` trên DTO (nếu có MF01 phía BE, để BE quyết định và trả `409 PROJECT_REGION_LOCKED`).
  - `Active`: khóa vùng và các tuyến đã lưu (không cho bỏ chọn), chỉ cho tích thêm tuyến mới cùng vùng và gửi đủ `transmissionLineIds` (tuyến cũ + tuyến mới) qua `PUT /projects/{id}`. Đợt cũ 0 tuyến (`transmissionLines: []`) được thêm tuyến theo cùng luật.
  - `Completed` / `Cancelled`: chỉ đọc.
- **FR-003 [Event]** Chi tiết đợt (`/projects/:id`) hiển thị danh sách tuyến `transmissionLines[]` (hoặc trạng thái `"Chưa gán đường dây"` + nút `"Gán đường dây"` cho `Draft`/`Active` 0 tuyến), giữ bảng phạm vi cột BE trả ở chế độ đọc, bỏ Tab 3 `"Cột chờ bay bù"`, không gọi `PUT /projects/{id}/towers` và `GET /projects/{id}/makeup-towers`. Kích hoạt báo rõ `400 PROJECT_SCOPE_REQUIRED` nếu các tuyến chưa có cột hoạt động.
- **FR-004 [Error]** Khi tạo/sửa/gán/kích hoạt thất bại, giữ nguyên dữ liệu form, không báo thành công và hiển thị rõ lỗi BE gồm `400 VALIDATION_ERROR`, `PROJECT_LINE_INACTIVE`, `PROJECT_LINE_REGION_MISMATCH`, `PROJECT_SCOPE_REQUIRED`, `401`, `403`, `404`, `409 PROJECT_LINE_LOCKED`, `409 PROJECT_REGION_LOCKED`, và `500`.

## Contract và quyền

`GET/POST /projects`, `GET/PUT /projects/{id}`, `POST /projects/{id}/activate` (`api-index.md` 74–78), `GET /lines` để lọc vùng và `isActive`. Chỉ `SystemAdmin` và `Manager` theo vùng trực tiếp (`rbac-matrix.md`).

## Ngoài phạm vi (Slice 1)

- Bộ chọn dải cột MF01 / Mission Draft (`FE-REQ-237` giữ ở `DRAFT`, gate riêng).
- D-39, GIS, AI/SignalR, refactor ngoài vùng ảnh hưởng.
