# FE Backlog (nợ kỹ thuật — không chặn slice)

> Mục do Human Owner chốt đưa vào backlog. Mỗi mục: nguồn quyết định, việc cần làm. Làm xong thì xóa dòng (git giữ lịch sử).

| ID | Nguồn | Việc cần làm |
|---|---|---|
| B-04 | FE-REQ-207-gis-anchor G4, Human Owner 2026-12-07 | Field report loại OTHER người báo chọn Emergency vẫn hiện "Cần theo dõi" trên GIS, vì GIS tính mức theo `severity` của loại lỗi (≥ `GIS_EMERGENCY_SEVERITY` = 4), không theo lựa chọn của người báo. |
| B-05 | FE-REQ-207 bản chốt, Human Owner 2026-12-07 | Nút đổi nền bản đồ `/gis` `Chi tiết / Đơn giản` (biến thể style local). |
| B-06 | FE-REQ-207 bản chốt (mục L) | FE-REQ-211: link `Xem trên bản đồ` (`/gis?tower=|line=|span=|anomaly=`) ở trang chi tiết cột/tuyến/lỗi; quét toàn app thay mã chữ chết bằng `app-entity-link`. |
| B-07 | FE-REQ-207 bản chốt (mục L) | `/lines/:id` đọc `?span=` để làm nổi khoảng cột (cùng FE-REQ-210 sơ đồ metro). |
| B-08 | FE-REQ-207 bản chốt (mục E/F) | Khi BE-REQ-210 trả trạng thái phiếu bảo trì theo lỗi: dòng `Xử lý` trong popover và chip `Chưa xử lý` đổi sang trạng thái phiếu thay trạng thái thẩm định. |
| B-09 | FE-REQ-207 bản chốt (mục K) | Gom kiểu nút nhóm `.review-view-toggle` (detection-list) về style segmented chung dùng cho chip `/gis`. |
| B-10 | FE-REQ-207 bản chốt, Control Tower 2026-12-07 | Dọn helper thẻ chi tiết cũ trong `gis-hierarchy.ts` (`summarizeScope`, `pageItems`, `HISTORY_PAGE_SIZE`, `GisScopeSummary`, `GisLineSummary`, `GisPage`): drawer đã bỏ, chỉ còn test khóa cũ dùng — xóa cùng các assertion đó ở một pha RED sau. |
| B-11 | Control Tower PR #2, Human Owner Bu 2026-12-13 | Toast `MissionCreated` hiện ở tab/màn khác gây hiểu lầm cho người dùng: xem lại điều kiện hiện toast theo ngữ cảnh màn đang mở. |
| B-12 | Control Tower PR #2, Human Owner Bu 2026-12-13 | Luồng OTP (đăng nhập thiết bị mới) chưa Browser UAT live trên stack cô lập; UAT D-40 dùng trusted device seed sẵn. |
| B-13 | JUDGE FE-REQ-238, Human Owner Bu 2026-12-13 | Ghi chú không chặn của JUDGE 238 không được lưu lại: khôi phục hoặc soát lại `reloadMission()` trong `mission-detail.ts`, ghi kết quả vào đây. |
| B-14 | Control Tower PR #2, Human Owner Bu 2026-12-13 | Thiếu test cho luồng SignalR (`/hubs/notifications`) và luồng AI xử lý ảnh; bổ sung test đơn vị/E2E đúng phạm vi. |
| B-15 | CI PR #2 `npm audit`, Human Owner Bu 2026-12-13 | Nâng `@angular/*` (≤ 21.2.19, high) và `maplibre-gl` (< 5.24.1, critical XSS sanitizer); kiểm `ip-address`, `ws`. Chạy lại `verify:all` + kiểm GIS local (C-01). |
| B-16 | Review PR #2 mục #2, Human Owner Bu 2026-12-13 | `mission-create.ts` (`mission.boundaryWkt ?? ''`) tự đặt chuỗi rỗng khi BE trả `null` rồi gửi lại ở `PUT /missions/{id}/towers` (C-03); giữ `null` và sửa kiểu `MissionTowersRequest.boundaryWkt` thành `string \| null` theo contract. |
| B-17 | Control Tower FE-REQ-239, Human Owner Bu 2026-12-13 | Hook `.claude/hooks/protect-sdd-and-tests.mjs` so đường dẫn với gốc `D:/UavPms_FEE`: Edit/Write test đã khóa trong worktree (`D:/UavPms_FEE-worktrees/...`) không bị chặn; ghi file qua python heredoc lọt kiểm tra Bash; lệnh Bash chỉ đọc có `specs` + `>` bị chặn nhầm. Sửa hook nhận diện gốc worktree (`git rev-parse --show-toplevel`). |
| B-18 | Kiểm tra trình duyệt FE-REQ-239, Human Owner Bu 2026-12-13 | Khi `GET /notifications` lỗi, toast báo lỗi đúng nhưng thân bảng chuông vẫn hiện "Không có thông báo phù hợp với bộ lọc." như trạng thái rỗng (gần vi phạm AGENTS §4). Bảng chuông cần trạng thái lỗi riêng + nút thử lại. |
