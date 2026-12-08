# [FE-REQ-213-assessment-time-window] Chọn giờ dự kiến trong Kiểm tra tiền bay

- **Status**: `FROZEN (Human Owner Approved 2026-12-08)`
- **Risk Tier**: Tier 2 (luồng chính MF01, UI và hợp đồng thời gian hiện có)
- **Owner / Approver**: Human Owner / Independent Judge + Human Owner
- **Data Classification**: Internal
- **Liên quan**: FE-REQ-212, FE-REQ-202 FR-008

## Mục tiêu

Người dùng tạo hoặc sửa Kiểm tra tiền bay cần đặt được giờ bay dự kiến theo giờ Việt Nam. `PlannedStart` được dùng để tính hạn check-in cho nhiệm vụ. Màn hình cần gửi giờ người dùng chọn để hạn đó phản ánh lịch dự kiến.

## Yêu cầu

- **FR-001 [State]**: WHILE mở trang tạo hoặc sửa MF01, THE form SHALL giữ hai `DateInput` định dạng `dd/MM/yyyy` và hiển thị cạnh mỗi ngày một ô giờ `HH:mm` có label, lần lượt `#plannedStartTime` và `#plannedEndTime`. Giờ Việt Nam được ghi gọn trong nhãn ô giờ. Trang tạo điền sẵn ngày/giờ vào input, người dùng được sửa và không có dòng giải thích cách gợi ý. Chỉ thông báo khi dữ liệu không hợp lệ.
- **FR-002 [Event]**: WHEN khởi tạo trang tạo hoặc đổi ngày bắt đầu, THE form SHALL gợi ý theo giờ Việt Nam. Với hôm nay đến 16:00, chọn đầu giờ kế tiếp (09:20 → 10:00). Sau 16:00, lấy giờ hiện tại cộng 30 phút. Giờ kết thúc gợi ý là giờ bắt đầu cộng 2 giờ, tối đa 23:30. Với ngày tương lai, gợi ý 08:00–17:00. Ca cuối ngày không còn cặp giờ hợp lệ xem quyết định Q1.
- **FR-003 [Event]**: WHEN lưu, THE form SHALL ghép từng ngày và giờ theo UTC+7, gửi `plannedStart` và `plannedEnd` dạng ISO UTC. WHEN mở hồ sơ sửa, THE form SHALL tách mốc UTC đã lưu thành ngày và giờ Việt Nam. Giữ mốc gốc (kể cả giây) của mỗi đầu lịch nếu ngày và giờ của đầu lịch đó chưa được đổi.
- **FR-004 [Error]**: IF thiếu/sai giờ, `plannedEnd <= plannedStart`, `plannedEnd <= now`, hoặc một đầu lịch vượt mốc thời gian của Đợt kiểm tra, THEN THE form SHALL thông báo lý do và chặn request lưu. Hai mốc biên của Đợt kiểm tra được tính bao gồm. Giữ giới hạn ngày 7 ngày đang áp dụng trong MF01. Hồ sơ sửa có liên kết Đợt kiểm tra cần lấy giới hạn từ chi tiết đợt; nếu tải lỗi hoặc thiếu mốc thì hiện lỗi và chặn lưu.

## Ràng buộc và contract

- **HC-01 (C-04)**: Dùng helper ngày giờ UTC+7 dùng chung, giữ ISO UTC ở REST. So sánh thời điểm chính xác đến phút người dùng nhập và mốc UTC chính xác do BE cung cấp.
- **HC-02 (C-02, C-03, C-05, C-07)**: FE-only. Giữ route/role hiện có, hiển thị lỗi HTTP thật, cập nhật test ở pha RED và khóa trước CODE.
- Tạo qua `POST /api/v1/pre-mission-assessments` (api-index dòng 157). Sửa qua `POST /api/v1/pre-mission-assessments/{id}/re-evaluate` (dòng 165). OpenAPI có `plannedStart` / `plannedEnd` dạng `date-time` trên cả hai request. Đọc chi tiết hồ sơ qua `GET /pre-mission-assessments/{id}` và lấy biên của Đợt kiểm tra từ danh sách đang có hoặc `GET /projects/{id}` (dòng 78). Các thao tác ghi MF01 và đọc Đợt kiểm tra thuộc SystemAdmin/Manager đúng vùng.

## Ngoài phạm vi

- Thay đổi DeadlineReminderJob, cấu hình check-in, contract BE/DB, quyền hay luồng chọn cột của FE-REQ-212.

## Quyết định đã duyệt

- **Q1 — Cuối ngày**: Từ 23:00, form tạo mở với ngày mai và khung 08:00–17:00. Nếu người dùng chủ động chọn hôm nay, giữ ngày đã chọn và yêu cầu nhập giờ hợp lệ hoặc chọn ngày khác.
