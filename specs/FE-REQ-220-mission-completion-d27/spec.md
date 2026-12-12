# FE-REQ-220 — Hoàn thành nhiệm vụ theo BE-REQ-216 / D-27

- **Status:** FROZEN, Human Owner duyệt Q1–Q3 ngày 2026-12-11 (Tier 1, RBAC và chuyển trạng thái).
- **Baseline FE:** `spec/v3-scope@b0424898db4d5b20c0f302dc4d1f87ed88a66ce7`.
- **Contract BE đã đọc từ commit:** `880919f14b7a325558baf53122eadd7d9e21ca2b`, HANDOFF D-27, OpenAPI và RBAC matrix. Giữ nguyên route.

## Yêu cầu

- **FR-001:** Khi mission `InProgress`, chỉ bật thao tác Complete nếu JWT có `SystemAdmin` hoặc có `Inspector` và đúng đồng thời assignment Inspector Active của caller và vùng trực tiếp của mission. Chấp nhận hợp quyền cho Manager + Inspector đủ điều kiện; Manager đơn role hoặc Inspector thiếu một điều kiện không có nút và không phát request. Quyền Start và các nút quản lý không đổi.
- **FR-002:** Trước Complete, dùng trạng thái thật của tư liệu còn hiệu lực trong mission: AI `Completed`, hoặc review `Clean` / `HasAnomalies` kể cả khi AI Failed. Không suy thành đủ điều kiện từ trạng thái legacy nếu thiếu dữ liệu V3. Giữ thông báo cho `409 MISSION_COMPLETE_REQUIRES_MEDIA_OR_REVIEW`.
- **FR-003:** Với HTTP 403, hiển thị lỗi quyền rõ ràng kể cả body rỗng/khác envelope. Với lỗi API (kể cả 401/404/5xx và mất mạng), không báo hoàn thành, không tự đổi trạng thái hoặc tiến độ. Với phản hồi thành công, đọc lại mission và cột từ BE; khi xem lại dự án, tải tiến độ và danh sách bay bù từ API hiện có. Nếu Complete thành công nhưng refresh lỗi, báo riêng lỗi tải lại, không coi như Complete thất bại và không mở lại thao tác gửi trùng chỉ vì lần đọc lỗi.
- **FR-004:** Giữ lịch sử `Skipped` và danh sách bay bù, không phát lệnh ghi trạng thái từng cột từ FE. Rà ở baseline không thấy nút hoặc lời gọi ghi tiến độ từng cột trong luồng bay; không xóa phần hiển thị. BE #196 / FE #84 (upload gốc sau Complete) ngoài phạm vi.

## Contract và bất biến

- Tái sử dụng `POST /missions/{id}/complete`, `GET /missions/{id}`, `GET /missions/{id}/assignments` nếu cần để đọc assignment, `GET /inspections/mission/{missionId}`, `GET /users/{userId}/geographic-scopes` cho scope của chính caller, `GET /projects/{id}` và `GET /projects/{id}/makeup-towers` cho màn dự án. Không thêm route hoặc tự sửa OpenAPI; nếu đồng bộ file contract thì sao chép từ đúng SHA BE, không chép đè các delta khác.
- **HC-01 (C-02):** BE vẫn là nơi thực thi quyền. JWT BE phát một claim cho mỗi role. FE hiện giữ một `AuthUser.role`; đề xuất thêm selector read-only trong Auth đọc toàn bộ role từ cùng JWT hiện tại, hỗ trợ claim chuỗi/mảng, giữ nguyên role chính dùng cho điều hướng. Không log token, không đổi đăng nhập/OTP/refresh hoặc guard toàn ứng dụng. Chỉ dùng các vùng từ API self-scope; thanh lọc vùng và danh sách tất cả vùng không phải nguồn quyền. Lỗi/thiếu dữ liệu quyền không mở nút.
- **HC-02 (C-05/C-06):** BE/FE giữ trạng thái, lỗi và dữ liệu thật. Không sửa HTML/SCSS ngoài hunk BE-REQ-216, không gộp WIP vào khóa RED hoặc commit.
- **HC-03 (C-07):** RED → LOCK → GREEN. Chỉ supersede fixture được duyệt; không đổi assertion nghiệp vụ đã khóa. Không commit RED, code, push hoặc deploy nếu chưa được Human Owner yêu cầu rõ phạm vi.

## Điểm chờ duyệt

- **Q1:** Cho phép thay đổi hẹp `src/app/core/auth/auth.ts` để phơi selector read-only tập role cho FE, giữ role chính và không đổi điều hướng/phiên.
- **Q2:** Cho phép đổi đúng mock quyền Complete trong fixture `mission-detail-205.spec.ts` từ gate chung sang gate Complete riêng; giữ nguyên mọi assertion 409, trạng thái và cancel. Thêm hồi quy D-27 trong file riêng.
- **Q3:** Có cho tạo một commit RED riêng chỉ gồm test mới, thay đổi fixture được duyệt và file khóa theo phase gate không? Code/docs FE, WIP, push và deploy vẫn không thuộc quyền này.
