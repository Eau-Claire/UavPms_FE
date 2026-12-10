# FE-REQ-218 — Dashboard tác nghiệp theo vai trò

- **Status**: `FROZEN` (Human Owner duyệt phương án đề xuất, 2026-12-10)
- **Risk Tier**: Tier 2 (UI/nghiệp vụ; không mở hay thay đổi quyền)
- **Baseline khảo sát**: FE `spec/v3-scope@ae90186`; đối chiếu BE local `b4c7ed9` khi OpenAPI chỉ khai báo envelope hoặc không khai báo DTO. Không khẳng định dữ liệu production.
- **Điểm vào**: `/dashboard` và alias `/monitor` dùng cùng Dashboard; tái sử dụng các home hiện tại. Không mở route dashboard mới.

## 1. Hiện trạng và giới hạn

- `monitor/pages/dashboard` đã tách ba home hiện trường và khung điều phối; các KPI PMA/phiếu cũ lấy một trang 50 dòng, không thể dùng làm tổng khi còn trang sau. `MonitorStore` đang có polling; `field-dashboard`, `polled-resource` và các component hiện tại là điểm tái sử dụng, không tạo polling theo từng thẻ.
- `/monitor/mission-status` gộp Draft qua Postponed vào nhóm pending và gộp Suspended với InProgress. `/monitor/defects-statistics` chỉ trả số Confirmed theo nhóm loại trong tập nhiệm vụ thấy được; không đủ cho tỷ lệ duyệt, mức độ, vùng chọn hay khiếm khuyết hiện trường. `/monitor/alerts` là tối đa 50 thông báo của chính người gọi, không phải danh sách đầy đủ khiếm khuyết khẩn cấp.
- OpenAPI một số GET chỉ có `200 OK`/generic envelope. Các trường bên dưới phải đi qua adapter có kiểm tra runtime; không coi generic envelope là bằng chứng mọi field luôn có. Không chỉnh `docs/contracts/`, BE, auth, MQTT, GIS hay scope cấp quyền. Không thêm thư viện chart.

## 2. Ràng buộc và yêu cầu chức năng

- **HC-01 (C-01/C-02/C-03):** Không map/CDN ngoài; dữ liệu thật từ endpoint hiện hành, không log PII/payload; dùng quyền/vùng do BE cấp, không kế thừa vùng con. Dùng role/scope phiên hiện có, dropdown chỉ thu hẹp tập dữ liệu BE cho phép. Admin không khóa số lượng vùng ở 15, đó là dữ liệu demo chứ không phải mã cứng. Không gọi audit ở role khác kể cả khi ẩn tab.
- **HC-02 (C-04/C-05/C-06):** Ngày/lịch theo `Asia/Ho_Chi_Minh`, so timestamp UTC; số vi-VN, mono/tabular. Không diễn giải trạng thái mission thành cảm biến bay; không thêm telemetry. Dùng adapter/helper dự án, chống request cũ ghi đè khi đổi vùng. Scan có giới hạn đã duyệt, dedupe IDs, không dùng mẫu số của trang đầu; khi thiếu trang/field bắt buộc, widget trả `—`/lỗi và Thử lại, không ngụy tạo số 0. Thành công thật và danh sách đầy đủ rỗng mới hiện 0; tỷ lệ 0/0 hiện `—`.
- **HC-03 (C-07):** Chỉ code sau khi spec được duyệt/FROZEN, tạo test targeted trước, giữ nguyên mọi test khóa. `CI=true npm run verify:all`, `npm run verify:harness`, Initial total production < 890 kB.
- **FR-001 [State]:** Desktop 12 cột gap 16 px, bốn tầng: ngữ cảnh/vùng + cảnh báo tĩnh 48–56 px; 4–5 nhóm KPI; 2–3 biểu đồ SVG/CSS; danh sách 5–7 tác vụ ưu tiên. Màn hẹp xuống hàng, không tràn ngang ngoài vùng bảng. Card trắng viền #CBD5E1 bo 4 px trên #F4F6F9, không shadow/blur/pill, không uppercase tiếng Việt. Chữ xanh lục chỉ đạt/đã đóng, đỏ khẩn/quá hạn, vàng cảnh báo/chờ duyệt, xám nháp/chờ, xanh EVN cho chính/đang thực hiện. Legend có nhãn/giá trị, không dùng riêng màu. Đưa người dùng tới đối tượng trong tối đa 3 thao tác. Không vẽ ngưỡng mục tiêu chưa được duyệt hoặc xu hướng khi thiếu dữ liệu theo thời gian.
- **FR-002 [Config]:** SystemAdmin và Manager dùng dashboard điều phối; Admin được xem tất cả vùng nghiệp vụ từ dữ liệu thật và có tab Nhật ký quản trị tải khi mở; Manager chỉ thấy vùng được giao trực tiếp. Audit không có query vùng, ghi rõ Nhật ký toàn hệ thống; không áp bộ lọc vùng giả.
- **FR-003 [Config]:** Inspector xem nhiệm vụ cá nhân, tập trung lịch/tiến độ cột và tình trạng UAV có dữ liệu thật; không có widget AI/bảo trì.
- **FR-004 [Config]:** Analyst xem danh sách thẩm định trong phạm vi BE trả, với hàng đợi Khẩn cấp trước rồi chờ lâu nhất trong mỗi nhóm, khóa phụ ID; không suy diễn thành số do chính Analyst hiện tại duyệt.
- **FR-005 [Config]:** Technician xem phiếu được giao cho chính mình; ưu tiên Khẩn cấp, rồi quá hạn, rồi sắp đến hạn, rồi hạn gần nhất/ID. Không tính Open chưa gán dù BE có trả cùng nhiệm vụ.
- **FR-006 [Error]:** HTTP 401/403/404/5xx/mất mạng hiện lỗi đúng và Thử lại khu vực bị lỗi, với 401 dùng cơ chế phiên hiện có; không giấu thành danh sách rỗng. Một widget lỗi không xóa widget độc lập đã tải được. Nếu dữ liệu vùng thiếu trên dòng liên quan, không tính vào một vùng đoán; thống kê vùng thiếu dữ liệu trả `—` hoặc nhãn rõ theo định nghĩa được duyệt.

## 3. Ánh xạ KPI và biểu đồ

Ký hiệu: **Có** = contract và dữ liệu đủ khi trả thành công; **Có điều kiện** = cần đủ trang/trường/cohort hoặc chi tiết trong giới hạn request; **Hoãn** = không đủ dữ liệu cho phát biểu chính xác, không làm endpoint mới trong batch này. Route rút gọn, tiền tố `/api/v1`.

### Admin / Manager

| KPI / widget | Nguồn và công thức | Kết luận |
|---|---|---|
| Phạm vi khu vực | `GET /regions`: ID, tên, cấp/loại, active. Admin thấy danh sách Ward/Commune đang hoạt động. Các role khác dùng `GET /users/{currentUserId}/geographic-scopes` (`regions[].regionId/code/name/type`, tái sử dụng nguồn FacilityStore/UsersApi hiện có); giao cắt theo ID với Ward/Commune còn hoạt động từ `/regions`. Không suy scope chỉ từ vùng có bản ghi công việc và không chọn mặc định cấp cha. | Có điều kiện theo quyền vùng được chứng minh; thiếu scope thì không tự cho chọn. |
| Tiến độ Đợt kiểm tra đang triển khai; Bullet theo Phường/Xã | `GET /projects?status=Active&regionId=...`: `regionId,status,totalScopeTowerCount,inspectedTowerCount`; tổng đã kiểm tra / tổng phạm vi trên cohort đợt đang Active. Đây là tổng lượt vị trí trong các đợt, không phải số cột duy nhất trên toàn hệ thống. 0 phạm vi → —. | Có, khi đủ các trang hoặc dùng đúng trường server. Không lấy trung bình progressPercent. |
| Bullet theo Đường dây cho Manager | `GET /projects/{id}`: `towers[].transmissionLineId,transmissionLineCode,isInspected`. Chọn một đợt Active đã thấy rồi nhóm trực tiếp, tránh gọi chi tiết cho mọi đợt. | Có trong đợt chọn; không ghi là mọi đường dây của vùng. |
| Hồ sơ Tiền bay | `GET /pre-mission-assessments?status=...`: `status,regionId,validUntil,plannedEnd`. Không có Pending/chờ duyệt trong enum: `Evaluating` là đang đánh giá. Khuyến nghị KPI “Tiền bay sẵn sàng lập nhiệm vụ”: Ready chưa hết hiệu lực cửa sổ; nếu cần tải công việc đang chạy, dùng Evaluating với nhãn riêng. Không có regionId query trong contract. | Có nếu chốt nhãn đúng và đủ trang cho lọc vùng/hiệu lực. |
| Nhiệm vụ đang triển khai / Chờ nhận / Hoãn–Hủy | `GET /missions?status=...`: trạng thái thật `InProgress, PendingAcceptance, Postponed, Cancelled`; không gộp Suspended vào InProgress. Toàn scope dùng tổng phân trang theo status nếu trả đúng; vùng chọn phải có `regionId` cho toàn cohort. `plannedEnd` qua mà nhiệm vụ còn hoạt động là định nghĩa tồn quá kế hoạch khác với Postponed. | Có; nhãn “Đang triển khai” không khẳng định UAV đang bay vật lý. |
| Khiếm khuyết Khẩn chưa xử lý/chưa lập phiếu | `GET /anomalies` hoặc `/anomalies/pending`: `id,validationStatus,isEmergency,priority,createdAt`; Pending/InReview chưa duyệt, Confirmed còn mở, Rejected/Resolved loại khỏi mở. `GET /maintenance/tickets`: `anomalyId,status`; chỉ nói “chưa có phiếu” khi xác minh đủ tập phiếu liên quan và vùng được xác định. “Không có phiếu đang mở” là metric khác. | Đếm mở có điều kiện; thiếu vùng/quan hệ hoặc trang thì không báo 0; thiếu xác minh join thì hoãn KPI chưa lập phiếu. |
| Tỷ lệ đóng phiếu | `GET /maintenance/tickets`: canonical `Closed`, loại `Cancelled` khỏi mẫu số, dùng cùng scope/cohort ở cả tử/mẫu. Đề xuất cohort phiếu tạo trong 30 ngày gần nhất, cần `createdAt` và đủ trang vì GET không lọc ngày/vùng. Không gọi đây là tỷ lệ đúng SLA. | Có điều kiện, hoặc giản lược thành số phiếu đang mở/đã đóng có nhãn toàn scope. |
| Funnel / rủi ro / hàng đợi / audit | Đa giai đoạn cần cùng cohort và join riêng khiếm khuyết ↔ phiếu bằng anomalyId; không ráp số tổng của 4 API thành tỷ lệ chuyển đổi. Khuyến nghị bar tồn theo trạng thái, tách Khẩn/còn lại và nhóm theo loại nếu dữ liệu đầy đủ; hàng đợi PMA Ready còn hạn, khiếm khuyết Khẩn, đợt Active, liên kết tới chi tiết đã xác minh. `GET /audit-logs?page&pageSize` là Admin-only; dùng phân trang. | Bar/hàng đợi/audit có hoặc có điều kiện; funnel chuyển đổi hoãn nếu thiếu cohort. |

### Inspector

| KPI / widget | Nguồn và công thức | Kết luận |
|---|---|---|
| Nhiệm vụ hôm nay/Chờ nhận; lịch 7 ngày; hàng đợi | `GET /missions/my`: `plannedStart,plannedEnd,status,team[].userId/role/responseStatus` theo normalizer hiện có. Chờ nhận là phần giao việc của chính Inspector còn Pending trên mission chờ nhận, không tính đã nhận khi đồng đội còn thiếu. “Hôm nay” theo khoảng giao ngày VN, lịch đề xuất hôm nay + 6 ngày tiếp, xếp theo ngày bắt đầu. | Có; bỏ nhiệm vụ đã hủy khỏi lịch vận hành; không dùng `GET /missions` cho Inspector. |
| Khối lượng cột / Daily Dispatch Bar | Các nhiệm vụ được chọn từ “của tôi” → `GET /missions/{id}`: `targets[].towerId,inspectionStatus`. Đếm vị trí theo nhiệm vụ; giữ riêng đã kiểm tra/bỏ qua/còn lại, không suy từ số ảnh. | Có điều kiện; giới hạn chi tiết vào ngày/nhóm hiện thấy, không quét toàn bộ lịch sử. |
| Tình trạng UAV được gán | `GET /missions/{id}` có UAV chính; `GET /drones/{id}` (không live) hoặc `/drones/{id}/status` nếu đúng trường `operationalStatus,technicalHealth`. Hiển thị tách bạch Available/Maintenance/Unavailable… và technical health; Reserved không tự suy là lỗi, Healthy không phải giấy phép bay. | Có theo UAV chính được xác minh; hoãn KPI toàn bộ UAV/năng lực pin nếu chưa có DTO đầy đủ. |
| Đã bay chờ tải tư liệu | `GET /inspections/mission/{missionId}` xác minh có/không có tư liệu nhưng không cho biết đã bay. Completed đã có điều kiện về bằng chứng; InProgress không chứng minh đã bay xong. | Hoãn mệnh đề “đã bay”; ứng viên thay thế “Nhiệm vụ đang triển khai chưa có tư liệu” sau kiểm đủ danh sách media theo các nhiệm vụ trong nhóm hiển thị, không ngoại suy thành tổng. |

### Analyst

| KPI / widget | Nguồn và công thức | Kết luận |
|---|---|---|
| Tổng chờ và Khẩn chờ; hàng đợi | `GET /anomalies/pending?pageIndex&pageSize` gồm Pending/InReview không bị thay thế, phạm vi BE. Dùng totalCount thật cho tổng; Khẩn và thứ tự toàn hàng đợi dùng `isEmergency`/priority thật, `createdAt`, cần đủ trang, không sort riêng trang 1. | Có; Khẩn/xếp ưu tiên toàn tập có điều kiện. |
| Xác nhận / Bác bỏ | `GET /anomalies?status=Confirmed|Resolved|Rejected` (gọi từng trạng thái); loại pending, dedupe theo ID, `(Confirmed + Resolved đã từng Confirmed)/(Confirmed + Resolved đã từng Confirmed + Rejected)`; tỷ lệ bác bỏ là phần còn lại nếu đủ cohort. Dùng tập thấy được, không gọi “tôi đã duyệt”, không gọi FPR hoặc precision của model khi còn trộn nguồn hay khi mẫu số không phải bộ dự đoán AI có ground truth. | Có tỷ lệ kết quả thẩm định; hoãn FPR, Recall, AI workload reduction, precision nghiên cứu và trend theo ngày duyệt. |
| Pareto / 100% stacked | Dùng cùng cohort đã chốt từ `/anomalies`: `categoryCode/categoryName,isEmergency,validationStatus`; Pareto đếm theo loại, thứ tự số giảm, % tích lũy trên tổng, tách Khẩn/thường; 100% stacked dùng tỷ lệ xác nhận/bác bỏ của từng loại có mẫu số dương. Nhóm thiếu loại “Không xác định”, thiếu độ khẩn giữ riêng. Không dùng `/monitor/defects-statistics` thay thế outcome. | Có điều kiện, không dùng `ALL_REVIEWED` FE đang lấy số trang cắt ngọn. |

### Technician

| KPI / widget | Nguồn và công thức | Kết luận |
|---|---|---|
| Phiếu Khẩn đang mở; đang thi công/chờ nghiệm thu | `GET /maintenance/tickets/my`: chỉ `technicianId === currentUser.id`; `priority=Emergency`; active gồm Open/Assigned/InProgress/PendingVerification sau lọc chính chủ; metric thi công/tình trạng hiển thị tách InProgress/PendingVerification. | Có. |
| Sắp hạn/quá hạn; Aging; hàng đợi | Cùng `/my`, `dueDate,createdAt,status`: đề xuất deadline chỉ Assigned/InProgress (đã gửi nghiệm thu ghi riêng); sắp hạn `0 ≤ dueDate − now < 24h`; quá hạn `dueDate < now`. Tuổi phiếu đang mở `now − createdAt` theo nhóm [0,24h], (24h,72h], (72h,168h], >168h; không dùng dueDate làm tuổi. Không có mốc hợp lệ hiển thị —/nhóm không rõ. | Có, chờ chốt SLA status. |
| Thời gian xử lý TB | `status=Closed`, trung bình `resolvedAt − createdAt` của phiếu cá nhân có hai mốc hợp lệ. BE ghi `resolvedAt`, không có `closedAt` trong payload này. Đây là thời gian từ tạo tới đóng, không phải thời lượng thi công thuần; hiển thị cỡ mẫu và — nếu không có. | Có; nhãn “Thời gian từ tạo đến đóng”, không gắn claim MTTR thi công. |
| Stacked theo tuyến hoặc loại | Phiếu có `towerId/spanId`, tra cứu `GET /towers` /`GET /spans` theo phạm vi được phép; span raw có `transmissionLineId`, tower cần lookup. Lỗi join phải cho thấy “Không xác định”, không bỏ phiếu. Category không có trong list: chỉ detail có, tránh N+1 và không gọi anomaly list bằng Technician. | Tuyến có điều kiện; mặc định ưu tiên bar theo status nếu thiếu join. Loại hoãn nếu chưa có projection BE, không đổi API ở batch này. |

## 4. Tổ chức triển khai sau duyệt

- Một shell/lưới chung, bốn biến thể giao diện cho năm vai trò. Tải song song độc lập có giới hạn; dùng total theo bộ lọc được server hỗ trợ, dùng detail theo đợt/nhiệm vụ đang chọn. Không tăng fan-out ở mỗi lần polling; không tải audit khi tab chưa mở. Đề xuất tối đa 10 trang mỗi tập lọc cần tổng hợp và tối đa 7 chi tiết mission cùng lúc hiển thị (concurrency 3); số trang thực dùng theo pagination của BE. Nếu vượt giới hạn thì công bố “Chưa đủ dữ liệu”, không hiển thị thống kê dở dang.
- Ưu tiên bullet, thanh ngang/stacked và Pareto nhẹ; từ hoãn không tạo placeholder số. Tái sử dụng các view/API hiện hành qua biên architecture của repo, không thêm violations. Không tạo endpoint / thêm một nhóm API hay sử dụng log sản xuất.
- Tham khảo [Stephen Few: Dashboard Design for Rich and Rapid Monitoring](https://www.perceptualedge.com/articles/visual_business_intelligence/dd_for_rapid_monitoring.pdf), [ISA-101](https://www.isa.org/standards/isa-101-series-of-standards) và [EEMUA 191](https://www.eemua.org/getattachment/9d3f8071-55c3-49bf-a74a-3bf6ad4a2e0f/Contents-EEMUA-Publication-191-Edition4-November-2024.pdf); đây là tham chiếu thiết kế, không tuyên bố chứng nhận tuân thủ.

## 5. Quyết định đã duyệt

1. **PMA và mục tiêu:** chọn “Sẵn sàng lập nhiệm vụ” (Ready còn hiệu lực) thay “Chờ duyệt”; chỉ vẽ mốc mục tiêu có quy định cụ thể, không tự đặt ngưỡng %.
2. **Số liệu Admin/Manager:** ưu tiên bar trạng thái thay funnel chuyển đổi; tỷ lệ đóng trên cohort tạo 30 ngày, loại hủy; hoãn “chưa lập phiếu” nếu không chứng minh đủ join và phạm vi.
3. **Analyst:** khuyến nghị xác nhận/bác bỏ trên tất cả hồ sơ đã duyệt mà vai trò thấy được, không gọi FPR/precision. Nếu muốn AI-only thì cần chốt tiêu chí nguồn riêng và mẫu số trước, không dùng số chung.
4. **Field:** Inspector bản đầu dùng UAV chính và thay “đã bay chờ upload” bằng “Đang triển khai chưa có tư liệu” có giới hạn rõ. Technician tính SLA Assigned/InProgress và dùng Aging + thanh theo trạng thái trước; hoãn nhóm loại và chỉ bật nhóm tuyến nếu đủ dữ liệu.
