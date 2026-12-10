# [FE-REQ-208-asset-deactivation-and-audit-ux] Ngừng hoạt động tài sản và chuẩn hóa nhật ký quản trị

- **Status:** FROZEN (Human Owner duyệt Q1–Q4 và mục 5, 2026-12-10)
- **Risk Tier:** Tier 2 (nghiệp vụ/UI; không thay đổi Auth, quyền BE hay GIS).
- **Owner / Approver:** Human Owner; JUDGE độc lập.
- **Baseline PLAN:** FE `spec/v3-scope@1f7e744`; BE local `b4c7ed9` và hợp đồng FE hiện hành (D-21). Không kiểm thử production trong PLAN.

## 1. Hiện trạng và phạm vi

`line-detail` còn gọi DELETE. `tower-detail` và `drone-detail` đã có nút bật/tắt nhưng API client gọi PATCH …/status không có trong contract; tower/UAV list đang hỏi luôn includeInactive=true, line list chưa gửi tham số này. Tab Khoảng cột đã có công tắc riêng. Dashboard đã ẩn RefreshTokens và có link xem toàn bộ; hai màn nhật ký còn fallback về tên/mã thô, chưa gộp EF; viewer hiện có tab JSON thô và CSV chứa dữ liệu thô.

## 2. Hard constraints

- **HC-01:** Giữ nguyên byte `docs/contracts/`, không thêm endpoint, không sửa BE/Auth/GIS/luồng Khu vực; BE quyết định quyền và xung đột. SystemAdmin và Manager có quyền ghi theo ma trận (Manager trong vùng trực tiếp). Inspector, Analyst, Technician chỉ đọc tài sản theo quyền hiện có. Audit chỉ SystemAdmin.
- **HC-02:** Không suy đoán trạng thái/tên/mã còn thiếu, không nuốt HTTP error, không log payload; render tiếng Việt, timestamp UTC+7, thiếu dữ liệu dùng `—`. Không đưa token/OTP/mật khẩu, IP, user agent, stacktrace hoặc JSON thô vào phần nội dung nghiệp vụ. Email tài khoản/người thực hiện là trường định danh được phép trên màn SystemAdmin; không ghi ra console, URL mới hoặc artifact.
- **HC-03:** EVN/PMIS v3: lọc một hàng desktop (36px, co giãn ở màn hẹp), trạng thái chữ màu đậm không pill; bảng trang đầy đủ fixed 40/44px, không đổi mật độ Dashboard 36px đã duyệt. Lazy-load, helper audit dùng chung, Initial total **< 890 kB**.
- **HC-04:** Dừng PLAN để duyệt. C-07: test hồi quy mới, không sửa assertion khóa nếu chưa duyệt supersede đúng dòng.

## 3. Functional requirements

- **FR-001 [Event]:** KHI mở `/lines`, `/towers`, `/drones`, FE mặc định không gửi includeInactive; bật **Hiện đã ngừng hoạt động** thì gửi includeInactive=true, vẫn giữ vùng/tìm kiếm và về trang 1 (UAV hiện phân trang tại FE). Hiển thị cả đang hoạt động và đã ngừng (Q1); bản ghi đã ngừng có nhãn chữ trung tính. UAV phân biệt Unavailable với Maintenance, Lost, Reserved, InUse; dùng operationalStatus chuẩn, không suy từ `isActive !== false`.
- **FR-002 [Event]:** KHI mở chi tiết tài sản đã ngừng hợp lệ, GET theo ID vẫn render dữ liệu/lịch sử; không dựa trên list mặc định. Tại chi tiết đường dây, tab Vị trí cột tận dụng towers[] hiện được BE trả gồm cả cột ngừng; lọc hiển thị trong tab, không dùng nhầm query detail vốn chỉ áp dụng cho spans[]. Tab Khoảng cột giữ GET /spans?transmissionLineId=… và includeInactive theo toggle riêng. Khu vực 209/214 giữ nguyên. Reorder chỉ tính cột active.
- **FR-003 [Config/Event]:** KHI người có quyền xác nhận Ngừng hoạt động/Kích hoạt lại, PUT đúng DTO bên dưới và cập nhật từ phản hồi/đọc lại; không dùng DELETE tài sản hay PATCH ngoài contract, không đổi nhầm trường khác; không tua lại nhiệm vụ, không tự sửa span. Hủy dialog không gọi API. Không đụng DELETE gỡ bộ điều khiển bay.
- **FR-004 [Error]:** NẾU nhận 409, giữ trạng thái cũ, hiện lỗi tiếng Việt: RESOURCE_IN_ACTIVE_MISSION (nhiệm vụ chưa kết thúc), LINE_HAS_TOWERS (BE hiện dùng khi đổi vùng còn cột hoặc DELETE cũ; không chặn PUT ngừng cùng vùng chỉ vì còn cột), TOWER_IN_ACTIVE_PROJECT (chỉ dịch nếu trả về; chưa tìm thấy producer trong BE local/origin/main đã đọc). 401/403/404/5xx có lỗi thật, không thông báo thành công.
- **FR-005 [State]:** GIS, tạo đợt và MF01 không nhận/bật tùy chọn quản trị includeInactive cho tài sản được chọn mới; bảo toàn mặc định active của GIS/LinesApi/MF01 và dữ liệu lịch sử. Kiểm chứng riêng cả 3 luồng, không sửa module GIS trong slice.
- **FR-006 [Event]:** KHI tải audit, một bộ nhãn dùng chung cho widget SystemAdmin và `/admin/audit-logs`: dịch mọi mã đã kiểm kê từ nơi BE ghi log (gồm mã nghiệp vụ và EF); mã mới chưa biết hiển thị `Thao tác khác` / `Đối tượng khác`, không in raw. Bộ lọc gửi giá trị gốc; Dashboard vẫn ẩn RefreshTokens và giữ link Xem toàn bộ nhật ký. Không gọi API audit khi sai role.
- **FR-007 [Event/Error]:** Từ oldValues/newValues dạng chuỗi JSON đã xác thực là object, chọn trường theo allowlist từng đối tượng, không dùng recordId UUID để bịa mã nghiệp vụ. Hỗ trợ PascalCase/camelCase; lấy mã/email hợp lệ từ dữ liệu có thật; dịch trạng thái theo loại, hiện X → Y khi có cả hai (hoặc chỉ dữ kiện đã biết). Lý do chỉ lấy trường nghiệp vụ phù hợp, text thuần được giới hạn và loại giá trị nhạy cảm. JSON thiếu/lỗi hoặc status lạ → câu mô tả tiếng Việt an toàn, không render JSON/stacktrace. PROJECT_CANCELLED hiện chỉ ghi EarlyCloseReason ở log nghiệp vụ; mã và chuyển trạng thái chỉ hiện nếu bản ghi bổ sung có dữ liệu (Q3).
- **FR-008 [Event]:** Trong cùng tập bản ghi trả về (Q2), gộp EF Added/Modified với sự kiện nghiệp vụ cùng tableName chuẩn hóa và recordId thực, timestamp hợp lệ cách nhau ≤2 giây. Ghép một-một với ứng viên gần nhất, không ghép nếu cả hai có userId khác nhau hoặc không phân biệt được các ứng viên; ưu tiên giá trị nghiệp vụ, chỉ bổ sung trường thiếu từ EF. Không gộp hai sự kiện nghiệp vụ, không gộp EF đứng riêng, giữ nguyên điều hướng/phân trang & tổng số API (không tự báo tổng đã gộp). Không tự tải thêm trang.

- **FR-009 [Event — Dashboard tầng 4]:** KHI xem Dashboard, SystemAdmin có tab ngang Việc ưu tiên / Nhật ký quản trị; Analyst có ba tab Phát hiện chờ thẩm định (N) / Nhiệm vụ của tôi (N) / Khiếm khuyết gần đây (N), mở tab đầu; Inspector có ba tab Đang triển khai (N) / Sắp bay (N) / Hoàn thành gần đây (N), mặc định mở Đang triển khai hoặc tab đầu tiên có dữ liệu. Dùng một thẻ .detail-tabs-card và .detail-tab-bar với gạch chân xanh #1D4F91, không nút viền hộp. Giữ cấu trúc bốn tầng, trạng thái lỗi/tải/rỗng, số liệu thật và .app-btn-action cho cả 5 vai trò. Giữ Manager/Technician không có quyền/tải audit Dashboard. Tab dùng được bằng bàn phím.

## 4. Contract / CHECK_CONTRACT

Các endpoint bên dưới dùng prefix `/api/v1` do environment cấu hình. Nguồn: `api-index.md` mục Audit/Drones/Tower/TransmissionLine/Span; `openapi.json`; `rbac-matrix.md`; HANDOFF D-21.

| API | Request / response đã đối chiếu |
|---|---|
| GET /lines, /towers | includeInactive mặc định false, có isActive tùy chọn; API danh sách phân trang 1-based. |
| GET /drones | includeInactive mặc định false; hỗ trợ operationalStatus. Không gửi isActive/page/pageSize không có trong schema. |
| GET /lines/{id}, /towers/{id}, /drones/{id} | Giữ đọc trong vùng kể cả ngừng. Với /lines/{id} tham số includeInactive chỉ mở rộng spans[]; towers[] chứa cột không bị xóa. /towers/{id} không có query includeInactive; /drones/{id} chỉ có live. |
| PUT /lines/{id} | operations_UpdateTransmissionLineRequest: giữ regionId, lineCode, name, voltageKv, description hiện tại; đổi isActive. ApiResponse. |
| PUT /towers/{id} | operations_UpdateTowerRequest: giữ regionId, towerCode, latitude, longitude, transmissionLineId, towerType, address, sequenceOrder hiện tại; đổi isActive. ApiResponse. Không điền giá trị phỏng đoán nếu thiếu field cần gửi. |
| PUT /drones/{id} | operations_UpdateUavRequest: gửi riêng operationalStatus=Unavailable / Available, BE UpdateDroneAsync giữ nguyên trường không gửi; response UavDetailsDto. |
| GET /audit-logs | SystemAdmin. page=1, pageSize=10 mặc định, search/tableName/actionType tùy chọn. OpenAPI khai 200 nhưng không khai response schema; AuditController/GetAuditLogsQueryHandler xác nhận ApiResponse chứa items/pagination; AuditLogDto có id/userId/operatorEmail/tableName/recordId/actionType/oldValues/newValues/ipAddress/userAgent/createdAt. oldValues/newValues là chuỗi JSON, không lấy raw IP/UA cho cột mới. |
| GET /spans, GET /gis/infrastructure | /spans hỗ trợ includeInactive, GIS không. Giữ nguyên API và GIS local. |

## 5. Quyết định đã duyệt, ngoài phạm vi

1. **Q1 — Bộ lọc:** đề xuất một checkbox “Hiện đã ngừng hoạt động”, mặc định tắt, bật thì hiện cả hai; thay bộ lọc Active/Inactive hiện tại ở ba danh mục để tránh hai điều khiển trùng chức năng. Đổi đúng kỳ vọng mặc định ở tower-list.spec.ts/drone-management.spec.ts (chưa khóa); giữ quyền, lịch sử và các lựa chọn vận hành UAV không liên quan.
2. **Q2 — Gộp log qua trang:** đề xuất chỉ gộp trong tập API đang trả về để giữ phân trang/filter và không tải thêm. Hai bản ghi nằm khác trang hoặc một dòng đã bị bộ lọc server loại ra không thể gộp ở FE. Gộp xuyên trang chính xác cần BE và ngoài slice.
3. **Q3 — Dữ liệu kỹ thuật hiện có:** đề xuất `Chi tiết thay đổi` và drawer dùng cùng bản tóm tắt an toàn; bỏ xem JSON thô và giữ nút CSV nhưng chỉ xuất cột đã lọc/Việt hóa (không xuất IP/user agent/payload/email thật trong artifact; email được phép trên UI quản trị). Không thêm gọi API tra mã bị thiếu. Human Owner đã duyệt thay đổi các chức năng này.
4. **Q4 — Test cũ:** `drone-detail.acceptance.spec.ts` thuộc vùng tự khóa `*.acceptance.spec.ts`, dù không có dòng riêng trong locked-tests.txt; giữ nguyên kịch bản nút bật/tắt hiện có và ưu tiên giữ seam `setDroneStatus(id, boolean)` để không phải sửa file này. `tower-list-region-query.spec.ts`, `drone-management-api.spec.ts`, `operations-dashboard-218.spec.ts`, test GIS/project/MF01 khóa giữ nguyên (không thấy assertion khóa phải supersede trong PLAN). `line-detail.spec.ts` (chưa khóa) đang đòi lỗi từ DELETE cũ: đề xuất thay đúng case cũ bằng ngừng PUT thất bại do RESOURCE_IN_ACTIVE_MISSION, giữ kiểm tra LINE_HAS_TOWERS ở luồng đổi vùng; `towers-api.spec.ts` (chưa khóa) đang expect DELETE, thay đúng case bằng PUT. Nếu phát hiện xung đột khóa khác, dừng xin duyệt riêng.

Không làm: thay nghiệp vụ Khu vực, hard delete, đổi quan hệ cột/tuyến/span tại FE, dashboard ngoài widget audit, thay schema BE/contract, chỉnh log lưu trữ hoặc tra cứu bổ sung liên dịch vụ.
