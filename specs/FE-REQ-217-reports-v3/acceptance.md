# [FE-REQ-217] Gate 5 — Reports V3

- **Status:** FROZEN
- **Approved By / Date:** Human Owner / 2026-12-10
- **Baseline:** FE ef4461d, BE b4c7ed9 (D-18).

## Acceptance

| Spec | Given / When / Then | Kiểm chứng dự kiến |
|---|---|---|
| FR-001 / HC-01 | SystemAdmin/Manager thấy menu và mở list/detail; từng Inspector/Analyst/Technician vào URL trực tiếp bị 403 và 0 request /reports; guest vào login; /field-reports không đổi. | Test RBAC/sidebar mới, giữ suite role hiện tại |
| FR-002 | Có 2 loại V3 + lịch sử thì map đúng sourceId/version/pdfReady/hasSnapshot từ envelope; list có filter sourceId, paginate không mất filter, lọc lại về trang 1; detail GET theo id; thiếu field không bịa; list rỗng thật khác lỗi. | ReportsApi và ReportsPage/detail |
| FR-003 | V3 false → POST generate PDF đúng query; thành công chỉ tải một lần, chuyển nút Tải PDF; lần sau đúng GET; chặn bấm trùng, validate PDF không rỗng và header tên file. Legacy hasSnapshot true/pdfReady false → GET, không POST; legacy không snapshot → không có CTA. V3 pdfReady thiếu → không giả false. | Adapter + UI với HttpTestingController |
| FR-004 | Detail MissionAudit có nguồn → gửi đúng hai trường, nhận bản mới theo ID backend và giữ bản cũ; ClosedTicket/lịch sử không có CTA. Không thành công nếu thiếu ID hoặc BE từ chối. | Adapter + UI |
| FR-005 | Không còn Excel, sửa/xóa/gửi duyệt/duyệt/từ chối/form tổng hợp. Completed mission/Closed ticket cho role hợp lệ đi đúng URL sourceId; không hiện ở trạng thái/role khác. URL FE cũ redirect tới danh sách đã lọc và không chạm /reports/missions*. | Route + component tests mới |
| FR-006 | List/detail/generate/download/create lỗi 401/403/404/500 hoặc mạng có phản hồi an toàn; retry list khả dụng; lỗi PDF JSON dưới Blob hiện đúng mã 400/409, không save tệp hoặc bật pdfReady. 403 không phục hồi cache cũ sau reset; 404 không tiết lộ phạm vi. | HTTP/unit và UI; giữ kiểm thử chống lỗi bị nuốt |
| FR-007 / HC-02/03 | Bàn phím chọn/đi tới chi tiết, tiêu đề/CTA rõ, filter 36px và 1 hàng desktop, bảng fixed 40/44px, UI UTC+7, chữ màu không pill, render trạng thái thiếu đúng. | Browser desktop/mobile + static checks; INITIAL < 890 kB |
| HC-04 | RED đúng hành vi, không compile error; lock và ghi lý do supersede; sau CODE chạy `CI=true npm run verify:all` và `npm run verify:harness`. | RTM / JUDGE độc lập; không test ghi production |

## Supersede cần duyệt chính xác (C-07)

Chỉ `src/app/features/reports/data-access/reports-api.spec.ts` (dòng 88 trong lock list) có assertion nghiệp vụ mâu thuẫn trực tiếp D-18. Cho phép thay các ca sau trong TEST, không bỏ bảo vệ:

| Dòng FE baseline | Ca cũ → ca V3 |
|---|---|
| 41 | Tạo periodic theo vùng/ngày → POST MissionAudit, chỉ hai field, parse 201. |
| 48–61 | GET mission-options theo ngày và POST /reports/missions → bỏ phần picker/date đã loại; thay bằng POST chuẩn và xác nhận không gửi vùng/ngày/tiêu đề. |
| 63–69 | Tạo mission thiếu ID phải fail → cùng assertion fail, chuyển sang POST /reports. |
| 71–77 | Picker GET /missions từ form cũ không nhận hàng thiếu ID → bảo vệ tương đương: report detail/list thiếu ID báo payload không hợp lệ, không tạo mục giả. |
| 79–87 | Download Excel → download PDF blob cùng kiểm Content-Disposition. |
| 89–105 | GET /reports/missions/:id (trình xem sections cũ) → GET /reports/:id và metadata thật, giữ phủ dữ liệu thiếu/response sai. |
| 107–112 | Propagate 401/403/501 của route draft → giữ 401/403, đổi sang GET chi tiết chuẩn và kèm 404/500. |

Giữ nguyên các ca dòng 23 (lọc vùng/trạng thái, metadata/snapshot), 114 (filename RFC 5987) và 119/126 (vùng phân trang, Ward, loại cấp cha). Nếu cần thêm ca sourceId/new fields, thêm test mới, không nới ca cũ. Không supersede `sidebar.spec.ts`, `business-error-messages.v3.spec.ts`, `mission-detail-205.spec.ts`, `maintenance-detail.spec.ts`; thêm case riêng. `route-access.spec.ts:32–35` đã đúng D-18 và không cần sửa.

`reports-page.spec.ts` không khóa: thay ca modal tạo tổng hợp/mission date, Excel và xóa bằng luồng V3; giữ bảo vệ keyboard, empty state, 403 xóa cache, 5xx Retry và lỗi tải thật. `mission-report-page.spec.ts` không khóa: thay ca màn sections cũ bằng kiểm redirect có guard và không gọi họ route draft. Ghi phạm vi thay đổi vào RTM ở VERIFY.
