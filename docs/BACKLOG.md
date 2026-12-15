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
| B-19 | JUDGE FE-REQ-242, Human Owner Bu 2026-12-14 | Còn 7 chỗ dùng font mono ngoài phạm vi 242 (không phải tọa độ GPS); chuyển sang `var(--font-sans)` + `tabular-nums`. |
| B-20 | JUDGE FE-REQ-242, Human Owner Bu 2026-12-14 | Khoảng 110 chỗ cỡ chữ dưới 12px ngoài phạm vi 242; rà và nâng theo `docs/UI_DESIGN_TOKENS.md`. |
| B-21 | JUDGE FE-REQ-244, Human Owner Bu 2026-12-14 | Dashboard Analyst chỉ đọc tối đa 25 nhiệm vụ; số liệu có thể thiếu khi nhiều hơn — cần BE trả tổng hợp hoặc phân trang. |
| B-22 | JUDGE FE-REQ-241, Human Owner Bu 2026-12-14 | Chi tiết nhiệm vụ: kiểm lại trường hợp tab quay về mặc định khi tải lại trang. |
| B-23 | JUDGE FE-REQ-244, Human Owner Bu 2026-12-14 | `normalizeSpan` không đọc `regionId` của span; bổ sung để lọc theo vùng đúng. |
| B-24 | JUDGE FE-REQ-226, Human Owner Bu 2026-12-14 | Lượt tải có tệp bị từ chối: thanh xử lý dừng ở "Một số tệp không được máy chủ chấp nhận", nút tải lên mở lại trong khi tệp được nhận vẫn đang phân tích. |
| B-25 | JUDGE FE-REQ-229, Human Owner Bu 2026-12-14 | Tab phiếu bảo trì: GET lỗi sau lần tải thành công vẫn giữ danh sách cũ dưới cảnh báo lỗi. |
| B-26 | JUDGE FE-REQ-229, Human Owner Bu 2026-12-14 | Phiếu chưa có kỹ thuật viên nhưng không ở trạng thái Open vẫn hiện tên vùng (BE fallback `assignedTeam`) ở mục kỹ thuật viên. |
| B-27 | JUDGE FE-REQ-229, Human Owner Bu 2026-12-14 | Phiếu gắn khoảng cột hiện "Vị trí: Chưa có thông tin" trong tab nhiệm vụ vì DTO nhiệm vụ chỉ có `towerCode`; làm cùng FE-REQ-246 chi tiết khoảng cột khi BE có API. |
| B-29 | JUDGE FE-REQ-229/231, Human Owner Bu 2026-12-14 | Dọn CSS chết (`.priority-pill`, `.task-status-pill`, `.maint-task-open`, `.media-workbench-editing`, `.media-form-actions`) và tham số `mediaId` thừa của `openMediaReview`. |
| B-30 | Control Tower FE-REQ-245, Human Owner Bu 2026-12-14 | gis-detail-panel.ts:58-59 và test khóa 245 dùng alias trạng thái BE không có (khuyết tật closed/dismissed; phiếu resolved/completed/canceled). Vô hại khi chạy; gọn theo enum BE (khuyết tật Resolved/Rejected, phiếu Closed/Cancelled) ở một pha RED sau. |
| B-37 | FE-REQ-246 Q-246-1, Human Owner Bu 2026-12-14 | Chuyển tower-detail sang AssetHistoryTabs để bỏ phần hiển thị trùng (FE-REQ-246 Q-246-1). |
| B-31 | JUDGE FE-REQ-245, Human Owner Bu 2026-12-14 | `mission-detail.ts` có 16 lời gọi tự thân dạng `this.xxx?.()` — bỏ optional call thừa, gọi trực tiếp. |
| B-32 | JUDGE FE-REQ-245, Human Owner Bu 2026-12-14 | Thẻ `<video>` xem trước trong lưới tư liệu thiếu `aria-hidden="true"` (chỉ là ảnh xem trước, nút mở đã có nhãn). |
| B-33 | JUDGE FE-REQ-245, Human Owner Bu 2026-12-14 | `<nav role="tablist">` làm mất landmark nav; tab thiếu `aria-controls` và vùng `role="tabpanel"` tương ứng. |
| B-34 | JUDGE FE-REQ-245, Human Owner Bu 2026-12-14 | Ô tìm kiếm tư liệu có placeholder nhắc trường BE chưa trả (`fileName`/`towerCode`) — chờ HANDOFF D-42, rồi chỉnh placeholder cho khớp. |
| B-35 | JUDGE FE-REQ-245, Human Owner Bu 2026-12-14 | Phiếu bảo trì `Cancelled` đang hiện `"✓ Đã hủy"` màu xanh như đã xử lý — đổi sang màu trung tính, không dùng `✓` xanh. |
| B-36 | JUDGE FE-REQ-245, Human Owner Bu 2026-12-14 | Ternary lồng trong `targetTab` (`mission-detail.ts` ~1542-1546) — chuyển sang `if/return` tuyến tính (`C-06`). |
| B-38 | JUDGE FE-REQ-246, Human Owner Bu 2026-12-14 | Input `lineId` trên `EntityLink` (`src/app/shared/components/entity-link/entity-link.ts`) thừa sau khi `type="span"` trỏ thẳng `/spans/:id` — dọn input và các binding `[lineId]` không còn dùng. |
| B-40 | JUDGE FE-REQ-246, Human Owner Bu 2026-12-14 | `SpanDetail` dùng chung 1 tham số `page` trên `GET /api/v1/spans/{id}/history` cho cả 2 danh sách khiếm khuyết và bảo trì; tách phân trang độc lập khi BE hỗ trợ. |
| B-41 | JUDGE FE-REQ-246, Human Owner Bu 2026-12-14 | `SpanDetail` inject `RegionsApi` với `{ optional: true }` thừa vì `RegionsApi` đã `providedIn: 'root'` — bỏ `{ optional: true }`. |
| B-42 | JUDGE FE-REQ-246, Human Owner Bu 2026-12-14 | Nút `"Chi tiết đường dây"` ở Header `SpanDetail` kiểm quyền bằng `canManageInfrastructure` (`isManagerRole`) thay vì dùng trực tiếp `canAccess(role, ROUTE_ROLES.lineManagement)`. |
| B-43 | JUDGE FE-REQ-246, Human Owner Bu 2026-12-14 | `SpanDetail` nhận HTTP `400` khi chưa có dữ liệu đang hiện lỗi toàn trang thay vì báo lỗi tại khối lọc. |
| B-44 | JUDGE FE-REQ-246, Human Owner Bu 2026-12-14 | Điều kiện tạo link `/spans/:id` ở `detection-list.html` và `field-report-list.html` (`(item.targetAssetType === 'Span' \|\| !item.towerId) && item.spanId`) rộng hơn phát biểu spec — rà soát cho khớp chặt với spec. |
| B-45 | FE-REQ-247/248, Human Owner Bu 2026-12-14 | `drone-management-api.ts:225-228` giữ route lịch sử `GET /drones/{id}/technical-inspections` (`W-01`), chờ BE bổ sung phân trang cho `GET /uavs/{droneId}/inspections` hoặc công nhận route lịch sử theo HANDOFF `D-44`. |
| B-46 | JUDGE FE-REQ-248, Human Owner Bu 2026-12-14 | Chữ 'Tối đa 2GB' ở `standalone-upload.html:79` và `mission-detail.html:1001` chưa đối chiếu `Media:MaxUploadSizeMb`. |
| B-47 | JUDGE FE-REQ-248, Human Owner Bu 2026-12-14 | `system-settings-api.ts:228-231` xếp `Media:MaxUploadSizeMb` vào nhóm AI. |
| B-48 | JUDGE FE-REQ-249, Human Owner Bu 2026-12-15 | Optional chaining thừa `this.aiStepStatesOverride?.set(...)` (`mission-detail.ts:3813-3893, 4097-4149`). |
| B-49 | JUDGE FE-REQ-249, Human Owner Bu 2026-12-15 | `MissionsApi.getMissionActivities` (`missions-api.ts:584`) không còn ai gọi + mock còn sót trong các spec. |
| B-50 | JUDGE FE-REQ-249, Human Owner Bu 2026-12-15 | Ternary lồng có từ trước (`mission-detail.ts:1423-1426`, `mission-detail.html:1130-1137`) — vi phạm C-06 cũ. |
