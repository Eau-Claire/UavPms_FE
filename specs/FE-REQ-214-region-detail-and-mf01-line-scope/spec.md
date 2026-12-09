# [FE-REQ-214-region-detail-and-mf01-line-scope] Chi tiết khu vực và phạm vi một đường dây cho MF01

- **Req ID**: `FE-REQ-214-region-detail-and-mf01-line-scope`
- **Status**: `FROZEN (Human Owner Approved 2026-12-09)`
- **Risk Tier**: `Tier 1 (GIS + RBAC)`, phần nghiệp vụ/UI là Tier 2
- **Owner**: Human Owner
- **Named Approver**: Independent Judge + Human Owner
- **Data Classification**: Sensitive (tọa độ GIS, tài sản lưới điện)
- **Liên quan**: Kế thừa FE-REQ-209, FE-REQ-211, FE-REQ-212 và FE-REQ-213; không đổi REST/DB contract.

## 1. Mục tiêu

Tách chỉnh sửa phạm vi Đợt kiểm tra khỏi trang chi tiết, buộc một hồ sơ Kiểm tra tiền bay chỉ chứa Vị trí cột của đúng một Đường dây, và bổ sung trang Chi tiết Khu vực làm điểm điều hướng thống nhất từ bảng quản trị và GIS. Luồng chính phải dùng dữ liệu thật, giữ local-only GIS, không nuốt lỗi HTTP và không phát sinh contract BE/DB mới.

## 2. Hard Constraints

- **HC-01**: Mọi bản đồ dùng `src/app/shared/gis/local-gis.ts`, PMTiles local hoặc schematic local; cấm tile/CDN/map service ngoài (`C-01`).
- **HC-02**: Chỉ gọi các route đã có trong `api-index.md`; riêng `PATCH /regions/{id}/status` là hành vi FE-REQ-209 hiện hữu trong `openapi.draft.yaml`, REQ này không thêm/sửa contract và phải hiện lỗi thật nếu BE chưa hỗ trợ.
- **HC-03**: Khi tạo MF01, `projectId` và `regionId` lấy từ Đợt kiểm tra, toàn bộ `towerIds` thuộc đúng một Đường dây trong phạm vi đợt. Khi re-evaluate, chỉ gửi lịch và định mức, đúng các trường BE áp dụng.
- **HC-04**: `GET /regions/{id}`, `/lines?regionId=`, `/towers?regionId=` và `/drones?regionId=` cho mọi role đã đăng nhập theo RBAC BE; chỉ SystemAdmin/Manager được xem `GET /projects?regionId=`, chỉ SystemAdmin/Manager được sửa khu vực, chỉ SystemAdmin được đổi trạng thái khu vực.
- **HC-05**: Loading/empty/error/403 hiển thị riêng; thiếu field hiển thị `—`/`Thiếu dữ liệu`, không tạo số liệu fallback và không biến lỗi HTTP thành mảng rỗng.
- **HC-06**: UI EVN Quiet Chrome, status là chữ màu ngữ nghĩa; nút chính/phụ dùng `.app-btn-primary` / `.app-btn-secondary`; form control có label, focus nhìn thấy, thao tác bàn phím và thông báo async truy cập được.

## 3. Functional Requirements

- **FR-001 [State]**: WHILE Đợt kiểm tra ở `Draft` hoặc `Active`, THE `ProjectDetail` SHALL chỉ hiện nút `Chỉnh sửa` điều hướng `/projects/:id/edit`; SHALL bỏ hoàn toàn khối “Thêm đường dây vào phạm vi (giữ nguyên cột đã có)”, lựa chọn Đường dây inline, nút `Lưu phạm vi` và các request tải/lưu phục vụ khối đó.
- **FR-002 [Event]**: WHEN người dùng chọn một Đợt kiểm tra `Active` trên `AssessmentCreate`, THE form SHALL liệt kê các Đường dây được suy ra từ `GET /projects/{id}.towers`; nếu chỉ có một Đường dây hợp lệ thì tự chọn Đường dây đó; chỉ sau khi chọn Đường dây mới hiện các Vị trí cột thuộc cả Đợt kiểm tra và Đường dây đã chọn.
- **FR-003 [Event]**: WHEN đổi Đường dây, THE form SHALL xóa toàn bộ lựa chọn cột cũ, reset tìm kiếm/thứ tự, chỉ render cột của Đường dây mới, và cho phép `Chọn tất cả cột của đường dây`, `Bỏ chọn` hoặc tick từng cột.
- **FR-004 [State]**: WHILE một Đường dây đang được chọn, THE local map SHALL chỉ hiển thị/tô nổi Đường dây và các Vị trí cột thuộc Đường dây đó; mọi thao tác cột/map không được đưa ID ngoài Đường dây vào selection hoặc payload.
- **FR-005 [Event/Error]**: WHEN mở re-evaluate, THE form SHALL tải phạm vi Đợt kiểm tra, suy ra Đường dây từ `towerIds` đã lưu và hiển thị Đường dây cùng các cột theo thứ tự ở chế độ chỉ đọc. IF không suy ra được đúng một Đường dây hoặc có `towerId` ngoài phạm vi THEN SHALL hiện lỗi cố định và chặn submit.
- **FR-006 [Event]**: WHEN tạo hồ sơ, THE form SHALL gửi `projectId`, `regionId` và các `towerIds` đã kiểm chứng. WHEN re-evaluate, SHALL giữ phạm vi đã lưu và chỉ cho sửa lịch, định mức. Chặn request khi phạm vi chưa hợp lệ hoặc chưa tải thành công.
- **FR-007 [Route/RBAC]**: WHEN mở `/admin/regions/:id`, THE router SHALL cho mọi role có quyền `GET /regions/{id}` xem trang; THE `RegionDetail` SHALL hiện breadcrumb `Tổng quan / Khu vực / <Tên khu vực>`, `Quay lại`, thông tin mã/tên/cấp quản lý/trạng thái/tâm/mô tả, và chỉ hiện `Chỉnh sửa`, `Ngừng hoạt động`/`Kích hoạt lại` đúng quyền HC-04.
- **FR-008 [Data]**: WHEN tải Chi tiết Khu vực, THE page SHALL tải độc lập Region, Đường dây, Vị trí cột và UAV theo `regionId`; chỉ tải Đợt kiểm tra khi role có quyền. Mỗi nguồn có loading/empty/error riêng; lỗi một nguồn không được làm nguồn khác thành thành công rỗng.
- **FR-009 [GIS]**: WHEN tài sản khu vực tải thành công, THE mini map local SHALL fit các tọa độ Vị trí cột hợp lệ, vẽ Đường dây từ thứ tự cột theo `transmissionLineId`, và đánh dấu tâm khu vực theo quyết định Q-01; không có tọa độ hợp lệ thì hiện empty state và `—`.
- **FR-010 [Navigation]**: WHEN xem danh sách tài sản, THE user SHALL mở được `/lines/:id`, `/towers/:id` và `/drones/:id` khi route đích cho phép; mã dự án chỉ link cho role có `ROUTE_ROLES.projects`. Bảng `/admin/regions` và nút `Chi tiết khu vực` ở GIS SHALL điều hướng thẳng `/admin/regions/:id`; `app-entity-link` type `region` SHALL dùng route mới.
- **FR-011 [Mutation/Error]**: WHEN role hợp lệ sửa hoặc đổi trạng thái khu vực, THE page SHALL dùng `RegionsApi.update` / hành vi `setStatus` hiện hữu, disable nút khi đang gửi, cập nhật dữ liệu sau thành công và giữ trạng thái cũ kèm lỗi tiếng Việt khi 400/401/403/404/409/5xx.
- **FR-012 [State]**: WHILE đợt kiểm tra ở trạng thái `Active`, THE `ProjectForm` tại `/projects/:id/edit` SHALL vô hiệu hóa Mã đợt kiểm tra, Khu vực, Ngày bắt đầu và các checkbox Đường dây đã thuộc phạm vi. Các tuyến cũ luôn giữ dấu tick. Người dùng chỉ có thể thêm hoặc bỏ tick các tuyến mới chưa lưu. Khi lưu, giữ nguyên giá trị BE đã trả cho ba trường bị khóa. Khi thêm tuyến, gửi ID các tuyến mới cùng toàn bộ `towerIds` hiện hữu qua API thay thế phạm vi để giữ nguyên mọi cột cũ, kể cả cột lẻ. Khi phạm vi không đổi, bỏ qua request cập nhật phạm vi. Giữ hành vi hiện hành của `Draft`.
- **FR-013 [State/Error]**: WHILE sửa đợt `Active`, THE `ProjectForm` SHALL dùng ngày kết thúc đã lưu theo UTC+7 làm ngày tối thiểu. Cho phép giữ nguyên hoặc gia hạn. IF người dùng nhập ngày sớm hơn thủ công THEN hiển thị lỗi tại trường và chặn lưu. Khi giữ nguyên ngày, dùng chính xác timestamp đã lưu.
- **FR-014 [State]**: WHILE hiển thị bảng `Cột chờ bay bù` tại `/projects/:id`, THE `ProjectDetail` SHALL hiển thị `Chưa kiểm tra` thay cho giá trị đang hiện là `Chờ duyệt` trong cột `Tình trạng`. Giữ nguyên tiêu đề cột, dữ liệu BE và cách hiển thị trạng thái ở các màn khác.

## 4. API / RBAC Contract

- `GET /regions/{id}` — mọi role; response generic `ApiResponse`, normalize bằng `RegionsApi`.
- `PUT /regions/{id}` — SystemAdmin, Manager.
- `PATCH /regions/{id}/status` — FE-first route hiện hữu của FE-REQ-209, chỉ SystemAdmin, vẫn `proposed`; không sửa draft trong REQ này.
- `GET /lines?regionId=`, `GET /towers?regionId=`, `GET /drones?regionId=` — mọi role.
- `GET /projects?regionId=` — SystemAdmin, Manager; không gọi cho role khác.
- `GET /projects/{id}` — SystemAdmin, Manager; dùng trong MF01 vì route tạo/re-evaluate cũng chỉ các role này.
- `PUT /projects/{id}`, `PUT /projects/{id}/towers`, `GET /projects/{id}/makeup-towers` — SystemAdmin, Manager theo phạm vi BE. Giữ các schema và endpoint hiện hành.
- `POST /pre-mission-assessments`, `POST /pre-mission-assessments/{id}/re-evaluate` — SystemAdmin, Manager; không đổi body hiện hành.

## 5. Quyết định tạm / Câu hỏi mở

- **Q-01 — Tọa độ tâm**: Hiển thị `Tâm tài sản (Lat, Lng)` từ trung bình tọa độ các Vị trí cột hợp lệ thuộc khu vực. Thiếu dữ liệu thì hiển thị `—`.
- **Q-02 — Status route**: Tái sử dụng `RegionsApi.setStatus` của FE-REQ-209, chỉ SystemAdmin thấy nút đổi trạng thái. Hiển thị lỗi HTTP nếu BE chưa hỗ trợ.
- **Q-03 — Deadline demo**: Demo ngày 12/12/2026. Ưu tiên luồng chính và `npm run verify:all` trong phạm vi đã duyệt.
- **Q-04 — Re-evaluate (Human Owner duyệt 2026-12-09)**: BE đánh giá theo các cột đã lưu. Đường dây và Vị trí cột chỉ đọc khi re-evaluate. Đổi phạm vi trên hồ sơ cũ nằm ngoài bản demo FE-only.

## 6. Out of Scope

- Không đổi BE, DB, OpenAPI copied contract, `HANDOFF.md` hoặc thêm endpoint/fallback endpoint.
- Không thêm polygon ranh giới hành chính, geocoding, online map, telemetry hoặc analytics.
- Không mở rộng quyền ghi của Đường dây/Khu vực; link không có quyền phải hiển thị text thường thay vì dẫn tới 403.
- Không refactor sâu line-detail/region-management ngoài phần điều hướng và assertion bị FR-010 thay thế.
