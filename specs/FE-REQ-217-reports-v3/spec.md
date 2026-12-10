# [FE-REQ-217] Báo cáo V3

- **Req ID:** `FE-REQ-217-reports-v3`
- **Status:** FROZEN
- **Risk Tier:** Tier 1 (RBAC / phát hành tài liệu)
- **Owner:** Human Owner · **Judge:** phiên độc lập
- **Data classification:** Sensitive (biên bản, nhiệm vụ, bảo trì).
- **Baseline khảo sát:** FE `spec/v3-scope@ef4461d`, BE local `spec/v3-scope@b4c7ed9` có BE-REQ-206 (`b299747`); bốn file contract ở BE HEAD không đổi so với commit tính năng. Không gọi hay phát hành PDF trên VPS ở PLAN.

## Hiện trạng
- Guard và sidebar FE đã dùng `ROUTE_ROLES.reports` cho Admin (alias nội bộ của SystemAdmin) và Manager. Giữ nguyên auth, bổ sung kiểm tra menu, deep link và không gọi API với role bị chặn.
- Reports FE vẫn có Excel, xóa và form tạo tổng hợp hoặc nhập mốc ngày cho nhiệm vụ; mission widget dùng họ route FE-first `/reports/missions*` không có trong contract BE V3. Chưa có chi tiết theo report ID với `sourceId/version/pdfReady`.
- D-18 ở FE còn cũ. Bốn file FE/BE khác SHA-256. OpenAPI BE khai báo JSON qua `ApiResponse` chung; các field report được xác nhận bổ sung qua `ReportDto`/`ReportDetailDto` và controller BE.

## Hard constraints
- **HC-01 (C-02):** Role hợp quyền theo cơ chế hiện có, không thêm role hoặc nới guard. BE là nguồn quyết định phạm vi trực tiếp của Manager; không suy quyền từ vùng cha, không tái dùng cache khi đổi quyền/scope; SystemAdmin không bị lọc vùng.
- **HC-02 (C-01/C-03/C-05):** Không dựng PDF hoặc dữ liệu báo cáo giả, không tải phụ thuộc ngoài, không log blob/payload/PII. Không dùng route dự thảo hoặc fallback API. Ngày hiển thị UTC+7 qua helper hiện có; trang 1-based, mặc định mới nhất.
- **HC-03 (C-06):** Dùng lại helper, tokens và kiểu UI hiện tại; `data-access` chịu trách nhiệm HTTP/parse; không cross-import feature. Initial build production < 890 kB.
- **HC-04 (C-07):** Giữ DRAFT đến khi Human Owner duyệt; supersede test khóa chỉ trong TEST và đúng ca được chốt. RED đúng hành vi → LOCK → CODE → VERIFY; JUDGE độc lập.

## Functional requirements
- **FR-001 [Config]:** Khi mở `/reports*` hoặc sidebar, chỉ SystemAdmin/Manager truy cập và thấy “Báo cáo”; người dùng sai role sang `/403` trước khi cấu hình màn hình gọi API, chưa đăng nhập dùng luồng login sẵn có. Không đổi quyền đối với `/field-reports`.
- **FR-002 [Event]:** Khi mở danh sách/chi tiết, dùng `GET /reports` và `GET /reports/{id}`; hiển thị loại biên bản, nguồn, phiên bản và trạng thái PDF thực. Chuẩn hóa `missionaudit` / `closedticket`; loại cũ theo enum thật (defect/periodic/thermal/corridor), giữ khả năng xem. Dùng filter server-side `sourceId` từ URL nếu có, giữ khi phân trang, xóa được; search/loại/khu vực nếu giữ đều dùng tham số hợp đồng. Dữ liệu thiếu hiển thị `—` hoặc báo phản hồi không hợp lệ; không suy v1, kết quả giả hoặc nháp giả. Chi tiết dự kiến `/reports/:id` dùng guard chung.
- **FR-003 [State]:** Với biên bản V3 chưa phát hành (`pdfReady === false`), “Xuất & tải PDF” dùng `POST /reports/{id}/generate?format=pdf`. Khi thành công và nhận tệp PDF hợp lệ, tải chính response (không GET lần hai), đồng bộ trạng thái list/detail. Lần sau “Tải PDF” dùng `GET /reports/{id}/download?format=pdf`. Chặn bấm trùng khi request đang chạy, dùng tên từ Content-Disposition nếu có. Với lịch sử (`sourceId=null`), chỉ GET khi `hasSnapshot=true`, dù `pdfReady=false`; không gắn nhãn “đã phát hành” hay POST generate cho bản cũ. Không snapshot thì đọc metadata, không có nút tải.
- **FR-004 [Event]:** Khi Manager/SystemAdmin muốn lập phiên bản mới, hiển thị CTA ở biên bản MissionAudit có nguồn hợp lệ, dùng đúng `POST /reports` body `{ type: "MissionAudit", missionId }`. BE kiểm nguồn đã hoàn thành, thuộc phạm vi trực tiếp và đã có v1. Giữ nguyên phiên bản cũ, điều hướng bản mới bằng ID thật từ 201; không tự đoán version hoặc tạo ClosedTicket. BE tự tạo v1 khi mission hoàn thành/ticket đóng; FE không POST v1.
- **FR-005 [Config]:** Bỏ Excel, form tạo báo cáo tổng hợp/nhập ngày, Sửa/Xóa/Gửi duyệt/Phê duyệt/Từ chối và các call tương ứng; không bỏ các tính năng báo lỗi hiện trường. Link “Xem biên bản” của nhiệm vụ Completed và phiếu Closed chỉ hiện với role có quyền Reports; sang `/reports?sourceId=...` (BE lọc). Link FE cũ `/reports/mission/:id` giữ tương thích bằng chuyển hướng có guard, không gọi API FE-first.
- **FR-006 [Error]:** Khi gặp 401/403/404/5xx, lỗi mạng hoặc payload sai, hiện lỗi thật, không đổi thành danh sách rỗng thành công; 401 đi qua interceptor có sẵn, 403/404 không để lộ lại dữ liệu từ bộ nhớ. Việt hóa `REPORT_READ_ONLY`, `REPORT_PDF_NOT_GENERATED`, `REPORT_FORMAT_UNSUPPORTED`, `REPORT_SOURCE_REQUIRED`, `REPORT_SOURCE_UNAVAILABLE`, `REPORT_TYPE_UNSUPPORTED`, `REPORT_STATUS_UNSUPPORTED` qua mapper chung. Với request PDF, giải mã JSON error trả dưới dạng Blob trước khi ánh xạ, không log raw body. Lỗi không đổi pdfReady và không tải tệp.
- **FR-007 [Config]:** Áp EVN/PMIS: desktop filter 1 hàng cao 36px, bảng fixed/colgroup, header 40px, dòng 44px, trạng thái chữ màu không pill/uppercase, mã/ngày dùng mono, rail scroll phù hợp trên màn nhỏ. Một CTA chính theo ngữ cảnh; hỗ trợ bàn phím, lỗi/thành công đọc được, phân trang ổn định 10 dòng mặc định.

## Contract / CHECK_CONTRACT
- BE `api-index.md` dòng 172–179 và `HANDOFF.md` D-18. Các route tương thích PUT/DELETE/submit/approve/reject ở BE còn tồn tại nhưng không gọi trong FE; không thêm route BE hoặc sửa docs tay.
- PDF response `application/pdf`; JSON lỗi do backend trả. Manager ngoài scope: detail handler ở baseline ném Forbidden (403) trong khi matrix §Report ghi 404 chung khi truy ID; đường PDF trả 404. FE hiển thị an toàn cả 403 và 404; không đoán/tiết lộ có bản ghi, không yêu cầu sửa BE trong slice. Không chứng nhận runtime ở PLAN.
- Chờ duyệt thời điểm đồng bộ, nguồn file committed và phạm vi bốn file. Nếu sync, copy byte-identical rồi kiểm SHA-256; không ghi đè cả thư mục, không sửa `openapi.draft.yaml` trong slice. Bản `HANDOFF.md` FE có ghi chú riêng (ví dụ F-01..F-04); không chép đè trước khi xác nhận cách giữ ngữ cảnh này.

## Ngoài phạm vi
- Không thay BE/RBAC server/generator/PDF rendering, không đổi schema, auth, GIS, telemetry, SignalR/MQTT. Không backfill báo cáo lịch sử, không tự động tạo version mới hoặc phát hành khi chỉ xem. Không deploy, push, gọi POST trên production hoặc dọn feature khác.

## Quyết định Human Owner (2026-12-10)

- CHECK_CONTRACT: sync cả bốn file cùng slice nguyên byte từ BE b4c7ed9; không sửa tay.
- C-07: duyệt đúng các ca trong acceptance.
- UX: lịch sử chỉ đọc, revision từ detail MissionAudit, link nguồn Completed/Closed và redirect cũ.
