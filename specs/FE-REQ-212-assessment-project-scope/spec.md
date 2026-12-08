# [FE-REQ-212-assessment-project-scope] Lấy phạm vi Kiểm tra tiền bay từ Đợt kiểm tra

- **Status**: `FROZEN (Human Owner Approved 2026-12-08)`
- **Risk Tier**: `Tier 2 (luồng chính MF01, UI và dữ liệu phạm vi)`
- **Owner**: Human Owner
- **Named Approver**: Independent Judge + Human Owner
- **Data Classification**: Internal
- **Liên quan**: Thay phần chọn Khu vực của FE-REQ-202 FR-007 ở chế độ tạo. Nối tiếp FE-REQ-211.

## Yêu cầu

- **FR-001 [Event]**: WHEN mở `/pre-mission/new`, THE `AssessmentCreate` SHALL bỏ dropdown Khu vực và tải tất cả Đợt kiểm tra `Active` trong phạm vi được BE cấp qua `ProjectsApi.listActive()`, bắt đầu tại `GET /projects?status=Active&page=1&pageSize=100` và đi tiếp nếu còn trang. Hiển thị lựa chọn theo mẫu `Mã · Tên đợt kiểm tra · Tên khu vực`.
- **FR-002 [Event]**: WHEN chọn Đợt kiểm tra, THE form SHALL lấy `regionId` từ đợt đã chọn và hiện Khu vực cùng `startDate – endDate` dạng chỉ đọc. Khi bỏ hoặc đổi đợt, reset lựa chọn cột và tải phạm vi mới, kể cả khi hai đợt cùng khu vực.
- **FR-003 [State]**: WHILE đã tải phạm vi, THE form SHALL chỉ hiện các Vị trí cột có ID trong `GET /projects/{id}.towers`. Dùng dữ liệu cột từ `GET /towers?regionId=` cho thông tin và bản đồ, lọc trước khi hiển thị hoặc áp prefill từ GIS/hồ sơ nguồn. Cho phép chọn tất cả cột thuộc đợt của từng Đường dây hoặc chọn từng cột thuộc đợt.
- **FR-004 [Event/Error]**: WHEN lưu hồ sơ mới, THE form SHALL gửi `projectId`, `regionId` của đợt và `towerIds` đã chọn qua `POST /pre-mission-assessments`. Chặn gửi khi phạm vi chưa tải thành công hoặc lựa chọn không hợp lệ. Hiện lỗi thật khi tải hoặc lưu thất bại.

## Ràng buộc và contract

- **HC-01**: Giữ local PMTiles/schematic, dùng helper ngày UTC+7, không log tọa độ/payload, giữ nguyên quyền. `SystemAdmin` và `Manager` có quyền tạo MF01. Backend lọc vùng của `Manager`.
- **HC-02**: Tái sử dụng các route trong `docs/contracts/api-index.md` và quyền trong `rbac-matrix.md`. Trường BE thiếu hiển thị `—`. Không đổi BE/DB hoặc hợp đồng re-evaluate.

## Ngoài phạm vi

- Đổi luồng sửa/re-evaluate, quyền, thành phần GIS dùng chung hoặc thêm endpoint.

## Quyết định đề xuất

- Với luồng tạo từ GIS hoặc sao chép hồ sơ, giữ các cột gợi ý giao với phạm vi sau khi người dùng chọn đợt. Ca acceptance FE-REQ-202/101 cần kiểm tra fixture và thao tác chọn đợt trước, giữ nguyên assertion nghiệp vụ cũ.
