# [FE-REQ-202] Dự án kiểm tra, projectId bắt buộc ở MF01, khoảng cột của nhiệm vụ (V3)

- **Req ID**: `FE-REQ-202`
- **Status**: `FROZEN` (Human Owner 2026-12-07, JUDGE vòng 2 PASS @`edd93f0`) — retro-spec: code trước do prompt overnight 2026-12-06/07, Human Owner duyệt bù 2026-12-07; §6 "Quyết định tạm" đã được JUDGE chấp nhận
- **Risk Tier**: `Tier 1 (RBAC + State machine)`
- **Owner (BA/PO)**: Human Owner
- **Named Approver (Judge)**: phiên `pr-review-judge` độc lập — vòng 2 PASS @`edd93f0` (2026-12-07)
- **Data Classification**: `Internal` (dự án, phạm vi cột) / `Sensitive` (hình học khoảng cột)
- **Hợp đồng nguồn**: BE `9d4fc44` (`BE-REQ-202`), `HANDOFF.md` D-14
- **Commit**: `17597f5`

> Retro-spec: mô tả ĐÚNG những gì đã code, không thêm tính năng.

---

## 1. Problem & Goal

BE V3 gom mọi đợt kiểm tra vào **Dự án kiểm tra** (Draft → Active → Completed/Cancelled). Hồ sơ MF01 bắt buộc thuộc 1 dự án `Active`; Mission trả thông tin dự án và danh sách khoảng cột. FE cần màn quản lý dự án cho SystemAdmin/Manager và picker dự án ở MF01.

## 2. Hard Constraints

- **HC-01**: Chỉ `SystemAdmin`/`Manager` vào `/projects*` (sidebar + `roleGuard`); BE là authority.
- **HC-02**: Không nuốt lỗi; `409` hiện đúng thông báo đã ánh xạ theo `errorCode`, không lộ message thô.
- **HC-03**: Không bịa giá trị thiếu (tiến độ, ngày, quản lý → `null` / `—`).
- **HC-04**: Phân trang 1-based, `1 ≤ pageSize ≤ 100`; danh sách mặc định theo thứ tự BE (mới nhất trước).
- **HC-05**: Quiet Chrome: bảng chỉ có "Chi tiết"; trạng thái là chữ màu ngữ nghĩa.

## 3. Functional Requirements

- **FR-001 [Event]**: WHEN mở `/projects`, THE `ProjectList` SHALL gọi `GET /projects?page&pageSize[&regionId&status&search]`, hiện mã, tên, khu vực, thời gian, tiến độ, trạng thái (Bản nháp / Đang triển khai / Hoàn thành / Đã hủy), mỗi dòng chỉ "Chi tiết".
- **FR-002 [Event]**: WHEN tạo dự án, THE `ProjectFormDialog` SHALL nhận mã, tên, mô tả, khu vực, ngày bắt đầu/kết thúc (kết thúc sau bắt đầu) và tùy chọn danh sách tuyến cùng khu vực; tạo xong mở `/projects/:id`.
- **FR-003 [Event]**: WHEN mở `/projects/:id`, THE `ProjectDetail` SHALL hiện thông tin + tiến độ, bảng phạm vi cột (tuyến, thứ tự, đã/chưa kiểm tra), nhiệm vụ của dự án (link "Chi tiết" `/missions/:id`) và cột chờ bay bù (`GET /projects/{id}/makeup-towers`, phân trang).
- **FR-004 [State]**: WHILE dự án `Draft`, THE màn chi tiết SHALL cho Chỉnh sửa, Kích hoạt, Hủy; WHILE `Active` cho Chỉnh sửa, Đóng dự án, Hủy; `Completed`/`Cancelled` chỉ xem.
- **FR-005 [Event]**: WHEN thêm tuyến vào phạm vi, THE màn chi tiết SHALL gọi `PUT /projects/{id}/towers` với `transmissionLineIds` đã chọn **và toàn bộ `towerIds` hiện có** (giữ phạm vi cũ).
- **FR-006 [State]**: WHILE tiến độ < 100% (hoặc BE không trả tiến độ), WHEN đóng dự án, THE hộp thoại SHALL bắt buộc lý do 10–500 ký tự và gửi `earlyCloseReason`; đủ 100% thì gửi `{}`.
- **FR-007 [Event]**: WHEN lập hồ sơ MF01 mới, THE `AssessmentCreate` SHALL tải mọi dự án `Active` (`listActive`, đi đủ trang, lọc lại `status === 'Active'`), chỉ hiện dự án cùng khu vực đã chọn, bắt buộc chọn dự án và gửi `projectId` trong `POST /pre-mission-assessments`. Chọn dự án khác khu vực → đổi khu vực theo dự án và nạp lại cột.
- **FR-008 [State]**: WHILE sửa hồ sơ (`editId`, re-evaluate), THE form SHALL chỉ hiển thị dự án (không gửi `projectId` vì `ReEvaluateAssessmentRequest` không có trường này).
- **FR-009 [Event]**: WHEN nhận MF01/Mission DTO, THE normalizer SHALL đọc `projectId`, `projectCode`, `projectName`; Mission đọc `spans[]` (`MissionSpanDto`); `MissionDetail` hiện "Dự án kiểm tra" và danh sách "Khoảng cột" theo `sequenceOrder`.
- **FR-010 [Error]**: IF BE trả `400 PROJECT_REQUIRED`, `409 PROJECT_NOT_ACTIVE`, `PROJECT_DATE_RANGE_CONFLICT`, `TOWER_LOCKED_IN_PROJECT`, `MISSION_LOCKED_AFTER_DISPATCH`, `PROJECT_HAS_ACTIVE_MISSIONS` (và các mã BE-REQ-202 khác), THEN FE SHALL hiện thông báo tiếng Việt đã ánh xạ tại form/hộp thoại/toast tương ứng.
- **FR-011 [Error]**: IF tải dự án (picker MF01, danh sách, chi tiết) lỗi, THEN FE SHALL hiện lỗi thật + nút thử lại; `404` ở chi tiết → "Không tìm thấy dự án".

## 4. API / RBAC Contract

- `GET/POST /projects`, `GET/PUT /projects/{id}`, `PUT /projects/{id}/towers`, `POST /projects/{id}/activate|complete|cancel`, `GET /projects/{id}/makeup-towers`, `POST /pre-mission-assessments` (`projectId`), `GET /missions/{id}` (`spans[]`).
- `/projects*`: chỉ `SystemAdmin`, `Manager`. `ProjectsApi` đặt ở `core/services` (MF01 dùng chung), re-export trong `features/projects/data-access`.

## 5. Out of Scope

- Gỡ cột/tuyến khỏi phạm vi dự án; chọn từng cột lẻ khi tạo dự án; đổi dự án khi re-evaluate; D-15..D-18.

## 6. Quyết định tạm (chờ Human xác nhận)

1. `PUT /projects/{id}/towers` coi là **thay thế toàn bộ** → gửi lại mọi `towerIds` hiện có.
2. Bắt buộc lý do đóng khi tiến độ < 100% **hoặc không rõ**.
3. `listActive` lọc thêm phía FE phòng BE bỏ qua `status`.
4. Icon sidebar "Dự án kiểm tra" = `fund-projection-screen` (đã đăng ký).
5. Re-evaluate không gửi `projectId` (contract không có trường).
6. Spec acceptance FE-REQ-101 chỉ đổi phần setup (chọn dự án `p1`, `towerType`), giữ 100% assertion — Human Owner duyệt 2026-12-07.
