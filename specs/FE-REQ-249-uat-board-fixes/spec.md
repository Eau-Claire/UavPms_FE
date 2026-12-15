# [FE-REQ-249] Sửa lỗi UAT hội đồng: nghiệm thu bảo trì, nhãn mã BE, vị trí khoảng cột, tab Hoạt động, tiến trình AI, khoảng cột trên bản đồ nhiệm vụ

- **Req ID**: `FE-REQ-249` *(bất biến, không tái sử dụng)*
- **Status**: `DRAFT`
- **Risk Tier**: `Tier 2 (UI/Business — kèm kiểm soát chặt RBAC/GIS local-only C-01/C-02/C-03/C-07)`
- **Owner (BA/PO)**: Human Owner (Bu, 2026-12-14)
- **Named Approver (Judge / Tech-Security)**: Human Owner (Bu) + Independent Judge
- **Data Classification**: `Sensitive` *(tọa độ GIS, ảnh/video UAV, khiếm khuyết, phiếu bảo trì)*

---

## 1. Problem & Goal (What & Why)

Khắc phục đồng bộ 8 lỗi UAT hội đồng phát hiện ngày 2026-12-14 (`BUG-1..BUG-8`) cùng toàn bộ các lỗi tương tự đã rà soát ở nhóm `a)–e)` trên `src/app/` để khớp chặt hợp đồng Backend `origin/main` (`BE-REQ-229`, `BE-REQ-226/D-33`, `BE-REQ-228/D-34`, `InspectionMediaStates`, `MissionController`):
- Mở thông luồng chính bảo trì (`BUG-1`): cho phép Technician được giao gửi nghiệm thu ngay khi có `>= 1` ảnh `After` và bỏ chọn Trước/Sau khi tải minh chứng.
- Khử sạch mã nội bộ / enum BE in thô (`BUG-2`, `B-28`) và giá trị mặc định bịa (`BUG-8`, `D-34`) trên giao diện.
- Khôi phục danh sách Khoảng cột dùng chung nguồn `FE-REQ-243` cho form tạo khiếm khuyết thủ công và phân bổ tài sản (`BUG-3`), đồng bộ hiển thị & chọn tương tác khoảng cột trên bản đồ Tổng quan nhiệm vụ theo chuẩn GIS (`BUG-7`).
- Bỏ hoàn toàn tab `"Hoạt động"` khỏi Chi tiết nhiệm vụ (`BUG-5`) và sửa tiến trình xử lý dữ liệu AI / stepper chỉ tô xanh khi dữ liệu BE chứng minh bước đã xong (`BUG-6`).
- Sửa độ lệch guard `canOperateFlight` / `STARTABLE_STATUSES` / `canCheckInMission` so với `MissionController` & `MissionLifecycleService` trên BE `origin/main`.

---

## 2. Hard Constraints (`HC-01..HC-05` — Bất biến, Vi phạm = Fail)

- **HC-01 (`C-01`)**: Bản đồ nhiệm vụ và lớp khoảng cột chỉ dùng `MapLibre` + PMTiles nội bộ `/maps/evnspc-south-z12.pmtiles` + schematic fallback qua `src/app/shared/gis/local-gis.ts` và `src/app/shared/gis/gis-style.ts`; cấm tuyệt đối Google Maps, OSM, Mapbox, Carto, ArcGIS hoặc CDN ngoài.
- **HC-02 (`C-02`, `D-07`)**: Giữ nguyên phân quyền 5 role chuẩn (`SystemAdmin`, `Manager`, `Inspector`, `Analyst`, `Technician`); thao tác sửa chữa, tải minh chứng và gửi nghiệm thu phiếu bảo trì chỉ mở cho đúng `Technician` được giao phiếu (`SystemAdmin` nhận `403` theo `D-07`); nút `"Bắt đầu nhiệm vụ"` không hiển thị cho `Manager` thuần không giữ quyền `AdminInspector`.
- **HC-03 (`C-03`, `C-05`, AGENTS §4)**: Cấm nuốt lỗi HTTP `401/403/404/409/5xx` thành mảng rỗng hoặc UI thành công; cấm bịa giá trị mặc định khi thiếu trường BE (`'Chờ kiểm tra'`, `'Đang mở'`, `'Chờ duyệt'`, `'Bình thường'`, `new Date()`); cấm in thô mã enum/code ASCII của BE hay chữ `"N/A"` / `"AI Review"` lên giao diện.
- **HC-04 (`C-06`)**: Tái sử dụng một nguồn suy khoảng cột nhiệm vụ dùng chung (`LinesApi.getSpansForTowerLine` + `selectedSpans` từ `src/app/shared/gis/span-route.ts`) và một từ điển nhãn tiếng Việt dùng chung trong `src/app/shared/status/status.ts`; không nhân bản logic giữa `mission-detail`, `mission-media-review`, `detection-review`; code tuyến tính `if/return` tối đa 2 cấp lồng.
- **HC-05 (`C-07`)**: Không sửa file trong `.claude/locked-tests.txt`, `*.acceptance.spec.ts`, hoặc `e2e/**` ngoài đúng danh sách dòng supersede đã được Human Owner Bu duyệt tường minh.

---

## 3. Functional Requirements (`FR-001`..`FR-009` — Cú pháp EARS)

### `FR-001 [State/Event/Error]` — Minh chứng & Gửi nghiệm thu bảo trì `After`-only (`BUG-1`, `BE-REQ-229` / `D-36`)
- **Nguồn BE (`origin/main`)**:
  - `MaintenanceTicketController.cs:109-121`: `UploadProof` bỏ qua `[FromForm] string? proofType`.
  - `MaintenanceTicketService.cs:506-507, 606-607, 1051-1060`: mọi ảnh tải lên luôn lưu `ProofType = MaintenanceProof.ProofTypeAfter`; gửi nghiệm thu (`PendingVerification`) chỉ yêu cầu `>= 1` ảnh `After`, thiếu trả `400 REPAIR_PROOF_AFTER_REQUIRED`.
- **File FE tác động**:
  - `src/app/features/maintenance/components/proof-upload/proof-upload.ts:24,45,79-83,93,107`
  - `src/app/features/maintenance/components/proof-upload/proof-upload.html:2,11-22,36`
  - `src/app/features/maintenance/data-access/maintenance-api.ts:121-134,189-191,228-230`
  - `src/app/features/maintenance/pages/maintenance-detail/maintenance-detail.ts:190-196,203`
  - `src/app/features/maintenance/pages/maintenance-detail/maintenance-detail.html:208-241,319-329,348-352`
- **Hành vi EARS**:
  - **WHEN** `Technician` được giao mở form tải ảnh minh chứng trên phiếu `InProgress`, **THE** `ProofUpload` **SHALL** ẩn/bỏ hoàn toàn ô chọn loại ảnh Trước/Sau (`#proof-type`), hiển thị hướng dẫn `"JPG, PNG, WEBP hoặc TIFF. Cần ít nhất 1 ảnh sau sửa chữa."` và gửi `POST /api/v1/maintenance/tickets/{id}/proof` dạng `multipart/form-data` chỉ gồm `file` và `technicianNotes` (không gửi trường `proofType`).
  - **WHILE** phiếu ở trạng thái `InProgress` và người dùng là `Technician` được giao (`canWork() === true`), **WHEN** danh sách minh chứng có `>= 1` ảnh `proofType === 'After'` (không phân biệt hoa thường), **THE** `MaintenanceDetail` **SHALL** bật nút `"Gửi nghiệm thu"` (`canSubmit() === true`) và ẩn dòng nhắc thiếu minh chứng; ngược lại khi chưa có ảnh `After` nào (kể cả khi chỉ có ảnh `Before` lịch sử), hiển thị `"Cần ít nhất 1 ảnh sau sửa chữa để gửi nghiệm thu."`.
  - **WHERE** phiếu lịch sử có sẵn ảnh `proofType === 'Before'`, **THE** `MaintenanceDetail` **SHALL** tiếp tục hiển thị ảnh đó trong danh sách minh chứng kèm nhãn `"Trước sửa"`.
  - **IF** BE trả lỗi `400 REPAIR_PROOF_AFTER_REQUIRED` (hoặc mã cũ `REPAIR_PROOF_BEFORE_AFTER_REQUIRED` / `'without repair proof photo'`) hay `401/403/409/413/5xx`, **THEN THE** `MaintenanceApi` / `MaintenanceDetail` **SHALL** hiển thị thông báo tiếng Việt rõ ràng (`"Cần tải lên ít nhất 1 ảnh sau sửa chữa trước khi gửi nghiệm thu."`), không nuốt lỗi.
- **Test RED dự kiến**: `src/app/features/maintenance/pages/maintenance-detail/maintenance-after-only-249.spec.ts`.

### `FR-002 [State]` — Khử mã nội bộ / enum BE in thô trên giao diện (`BUG-2` & Rà mục b, `BACKLOG B-28`)
- **Nguồn BE (`origin/main`)**:
  - `InspectionReportDto.cs:57-58` (`CategoryName`, `DefectType`)
  - `InspectionMediaStates.cs:12-48` (`Queued|Processing|Completed|Failed|Skipped`, `Pending|Clean|HasAnomalies`, `SyncLegacyValidationStatus` sinh `PendingReview|Processing|Completed|Failed|Skipped|Clean|HasAnomalies`)
  - `Migrations/20261206182030_AddFieldReportsAndAnomalyMedia.cs:140-145` (`BIRD_NEST`, `BROKEN_INSULATOR`, `BROKEN_STRAND`, `FLASHOVER`, `FOREIGN_OBJECT`, `OTHER`)
- **File FE tác động**:
  - `src/app/shared/status/status.ts:83-174` (bổ sung `CLEAN`, `HASANOMALIES`, `PENDINGREVIEW`, `SKIPPED` vào `VIETNAMESE_STATUS_MAP`; thêm helper `defectCategoryLabel` và `mediaValidationStatusLabel`)
  - `src/app/features/analyst-review/pages/detection-review/mission-media-review.ts` & `mission-media-review.html:280-288` (`B-28`: link kết quả hiển thị tên tiếng Việt `{{ detectionLabel(detection) }}`, chuyển `code` + `#id.slice(0, 8)` vào `[title]`)
  - `src/app/features/missions/pages/mission-detail/mission-detail.ts:4692-4706` & `mission-detail.html:1251-1253,1311-1324` (bỏ ``Trạng thái máy chủ: ${status}``, dịch đầy đủ trạng thái BE sang tiếng Việt, trạng thái lạ hiển thị `"Trạng thái khác"` kèm `[title]`; đổi `{{ media.kind }}` sang `savedMediaKindLabel(media.kind)`)
  - `src/app/features/ai-analysis/pages/standalone-upload/standalone-upload.html:586`
  - `src/app/features/field-reports/pages/field-report-list/field-report-list.html:188-190`
  - `src/app/features/maintenance/pages/maintenance-detail/maintenance-detail.html:177`
  - `src/app/features/towers/components/asset-history-tabs/asset-history-tabs.html:169-172`
  - `src/app/features/towers/pages/tower-detail/tower-detail.html:265-267`
- **Hành vi EARS**:
  - **WHEN** giao diện hiển thị loại khiếm khuyết, loại media hoặc trạng thái xử lý/thẩm định từ BE trên các màn hình trên, **THE** hệ thống **SHALL** hiển thị tên/nhãn tiếng Việt chuẩn từ `categoryName` hoặc từ điển thống nhất (mã lạ chưa có `categoryName` hiển thị `"Khiếm khuyết khác"` / `"Trạng thái khác"`), và chỉ đặt mã kỹ thuật / `#id` trong thuộc tính `title` (tooltip).
- **Test RED dự kiến**: `src/app/features/missions/pages/mission-detail/no-raw-be-codes-249.spec.ts`.

### `FR-003 [Event/State/Error]` — Suy khoảng cột nhiệm vụ dùng chung nguồn `FE-REQ-243` cho form khiếm khuyết thủ công & thẩm định (`BUG-3` & Rà mục c)
- **Nguồn BE (`origin/main`)**:
  - `GetMissionDetailsQueryHandler.cs:64-77` & `HANDOFF D-33`: `GET /api/v1/missions/{id}` không trả `spans[]`, chỉ trả `targets[]`.
  - `GET /api/v1/towers/{id}` (`transmissionLineId`) + `GET /api/v1/spans?transmissionLineId=...`.
- **File FE tác động**:
  - `src/app/shared/gis/span-route.ts` (bổ sung helper dùng chung suy khoảng cột thuộc phạm vi nhiệm vụ từ `targets[]` hoặc tái dùng `LinesApi.getSpansForTowerLine` + `selectedSpans`)
  - `src/app/features/analyst-review/data-access/anomaly-api.ts:452-481` (`getMissionSpans` suy qua `LinesApi.getSpansForTowerLine` + `selectedSpans` khi `mission.spans` rỗng và có `>= 2` `targets`)
  - `src/app/features/analyst-review/pages/detection-review/mission-media-review.ts:531-555,602-625` & `mission-media-review.html:325-338`
  - `src/app/features/analyst-review/pages/detection-review/detection-review.ts:382-395`
- **Hành vi EARS**:
  - **WHEN** `AnomalyApi.getMissionSpans(missionIdOrCode)` được gọi cho nhiệm vụ có `spans[]` rỗng và có `>= 2` cột mục tiêu trong `targets[]`, **THE** `AnomalyApi` **SHALL** dùng cùng hàm `LinesApi.getSpansForTowerLine` + `selectedSpans` với bản đồ nhiệm vụ (`FE-REQ-243`) để trả danh sách khoảng cột thuộc phạm vi nhiệm vụ cho cả `MissionMediaReview` và `DetectionReview`.
  - **WHILE** người dùng chọn `Loại vị trí = Khoảng cột` trong form tạo khiếm khuyết thủ công của `MissionMediaReview`:
    - đang tải khoảng cột → hiển thị `"Đang tải khoảng cột…"` và tạm khóa ô chọn;
    - **IF** tải khoảng cột thất bại (`401/403/404/5xx`) → hiển thị thông báo lỗi thật kèm nút `"Thử lại"` để nạp lại khoảng cột mà không đóng mất form đang nhập;
    - **WHEN** tải xong nhưng nhiệm vụ thực sự không có khoảng cột nào (`spans().length === 0`) → hiển thị `"Nhiệm vụ không có khoảng cột"` và vô hiệu ô chọn `Vị trí phát hiện` cùng nút gửi khi đang ở chế độ `Khoảng cột`.
- **Test RED dự kiến**: `src/app/features/analyst-review/pages/detection-review/mission-media-review-spans-249.spec.ts`.

### `FR-004 [State]` — Mô tả phiếu bảo trì tự sinh từ danh mục BE (`BUG-4`)
- **Nguồn BE (`origin/main`)**:
  - `Migrations/20261206182030_AddFieldReportsAndAnomalyMedia.cs:140-145`: seed `DefectCategories.Description` (ví dụ `"Vật lạ vướng trên dây dẫn hoặc cột do AI phát hiện (nhãn foreign_object)"`).
  - `MissionLifecycleService.cs:1364`: chép `Category.Description` vào `MaintenanceTicket.Description`; `ConfirmedAnomalySideEffects.cs:91`: chép `CategoryName`; `MaintenanceTicketService.cs:138`: `POST /maintenance/tickets` tạo tay cũng ghi vào `Description`.
  - `MaintenanceDtos.cs:49-83`: `MaintenanceTicketDto` hiện không có cờ `isAutoGenerated` / `source` phân biệt phiếu tự sinh với phiếu tạo tay.
- **File FE tác động**:
  - `src/app/features/maintenance/pages/maintenance-detail/maintenance-detail.ts:235-248` & `maintenance-detail.html:140-145`
  - `docs/contracts/HANDOFF.md` (`D-45`)
- **Hành vi EARS**:
  - **THE** `MaintenanceDetail` **SHALL** giữ nguyên dữ liệu `description` thật từ BE (sau khi lọc bỏ tiền tố kỹ thuật `[AI Review]` / `AI evaluation:` hiện hành, không tự sửa nội dung nghiệp vụ), và hiển thị nhãn mô tả nhất quán theo quyết định tại `Q-249-1` mà không đoán nguồn tự sinh từ nội dung chuỗi.
- **Test RED dự kiến**: `src/app/features/maintenance/pages/maintenance-detail/maintenance-after-only-249.spec.ts`.

### `FR-005 [Event/State]` — Bỏ hoàn toàn tab `"Hoạt động"` khỏi Chi tiết nhiệm vụ (`BUG-5`)
- **Nguồn BE (`origin/main`)**: Không đổi BE; FE ngừng gọi `GET/POST /api/v1/missions/{id}/activities` trên `MissionDetail`.
- **File FE tác động**:
  - `src/app/features/missions/data-access/mission-access.ts:26-34,305-362`
  - `src/app/features/missions/pages/mission-detail/mission-detail.html:195-202,2185-2285`
  - `src/app/features/missions/pages/mission-detail/mission-detail.ts:684-695,917-921,1230-1350,1557,1814-1816,3142,3181,3409-3515,3696-3706,4147-4190,4500-4565,4658-4668`
  - `src/app/features/missions/pages/mission-detail/mission-detail.scss:1857+,2043+`
  - `src/app/features/missions/pages/mission-inspector/mission-inspector.html:155`
- **Hành vi EARS**:
  - **THE** `MissionDetail` **SHALL** chỉ có tối đa 7 tab (`Tổng quan`, `Tải dữ liệu`, `Xử lý dữ liệu`, `Thẩm định tư liệu`, `Kết quả thẩm định`, `Cột điện`, `Bảo trì`), xóa hoàn toàn nút tab `"Hoạt động"`, panel `.mission-activity-layout`, helper/state chỉ phục vụ tab hoạt động và mọi lời gọi `loadActivities`/`sendChatMessage`.
  - **WHEN** người dùng mở URL cũ `/missions/:id?tab=activity`, **THE** `MissionDetail` **SHALL** chuyển về tab mặc định theo vai trò (`defaultMissionTab`) và đồng bộ lại query param `?tab=` hợp lệ mà không lỗi console hay màn trắng, đồng thời giữ nguyên 100% luồng đội ngũ/check-in (`loadAssignmentsOverview`) và thông báo SignalR vòng đời nhiệm vụ.
- **Test RED dự kiến**: `src/app/features/missions/pages/mission-detail/mission-detail-no-activity-ai-249.spec.ts`.

### `FR-006 [State]` — Tiến trình xử lý dữ liệu AI & stepper chỉ tô xanh theo bằng chứng BE (`BUG-6` & Rà mục e)
- **Nguồn BE (`origin/main`)**:
  - `InspectionMediaStates.cs:12-16` (`Queued`, `Processing`, `Completed`, `Failed`, `Skipped`) từ `GET /api/v1/inspections/mission/{missionId}`.
  - `GET /api/v1/ai-analysis/{id}` (`res.status`), `MaintenanceTicketDto.Status`.
- **File FE tác động**:
  - `src/app/features/missions/pages/mission-detail/mission-detail.ts:978-1011,3981-4047,4289-4327`
  - `src/app/features/ai-analysis/data-access/ai-analysis-session-store.ts:400-420`
  - `src/app/features/maintenance/components/ticket-timeline/ticket-timeline.ts:26-48`
- **Hành vi EARS**:
  - **WHEN** nhiệm vụ chưa có tệp media nào trên máy chủ và không có lượt tải đang chạy, **THE** `MissionDetail` **SHALL** đặt cả 4 bước (`Tải dữ liệu`, `Chuẩn bị dữ liệu`, `Phát hiện khuyết tật`, `Hoàn tất phân tích`) ở trạng thái `'pending'` và hiển thị `"Chưa có dữ liệu"`.
  - **WHEN** nhiệm vụ chỉ có `N` tệp `aiProcessingStatus === 'Skipped'` (`0` tệp `Queued`/`Processing`/`Failed`/`Completed`), **THE** `MissionDetail` **SHALL** chỉ đánh dấu Bước 1 (`Tải dữ liệu`) là `'done'`, giữ Bước 2, 3, 4 ở `'pending'` (không tô xanh Bước 2 `"Chuẩn bị dữ liệu"`), và hiển thị `"N tệp không được AI phân tích."`.
  - **WHEN** nhiệm vụ có `M > 0` tệp `Completed` và `N > 0` tệp `Skipped` (không còn tệp chờ/lỗi), **THE** `MissionDetail` **SHALL** nêu rõ `"Đã hoàn tất phân tích M tệp; N tệp không được AI phân tích."` với trạng thái Bước 4 theo quyết định tại `Q-249-3`.
  - **WHILE** `AiAnalysisSessionStore` đang poll `GET /ai-analysis/{runId}`, **THE** store **SHALL** giữ `processingStep = 2` khi `res.status` là `Queued`/`Pending` và chỉ chuyển sang bước `3` khi BE trả `Processing`/`Running`.
  - **WHEN** `MaintenanceTicket` ở trạng thái `Cancelled`, **THE** `TicketTimeline` **SHALL** không đánh dấu bước kế tiếp chưa thực hiện là `'current'`.
- **Test RED dự kiến**: `src/app/features/missions/pages/mission-detail/mission-detail-no-activity-ai-249.spec.ts`.

### `FR-007 [Event/State]` — Hiển thị & tương tác Khoảng cột trên bản đồ Tổng quan nhiệm vụ đồng nhất trang GIS (`BUG-7`)
- **Nguồn BE (`origin/main`)**: `GET /api/v1/towers/{id}` + `GET /api/v1/spans?transmissionLineId=...` (`FE-REQ-243`), route `/spans/:id` (`FE-REQ-246`).
- **File FE tác động**:
  - `src/app/shared/gis/local-gis.ts:510-556`
  - `src/app/shared/gis/span-route.ts:26-67`
  - `src/app/features/missions/pages/mission-detail/mission-detail.ts:657-661,948-955,1849-1968`
  - `src/app/features/missions/pages/mission-detail/mission-detail.html:634-692,811-831`
  - `src/app/features/missions/pages/mission-detail/mission-detail.scss`
- **Hành vi EARS**:
  - **WHEN** nhiệm vụ có khoảng cột (từ `mission.spans` hoặc suy từ `>= 2` cột mục tiêu qua `LinesApi.getSpansForTowerLine` + `selectedSpans`), **THE** `MissionDetail` **SHALL** vẽ các khoảng cột thuộc nhiệm vụ trên bản đồ local bằng kiểu nét chuẩn của trang GIS (`GIS_LINE_COLOR = '#7c3aed'`, nét liền tròn đầu, kèm lớp vùng bấm trong suốt `12px` và feature `properties` chứa `spanId`, `spanCode`) và hiển thị nhóm `"Khoảng cột (N)"` (`aria-labelledby="mission-spans-title"`) ở bảng danh sách bên phải.
  - **WHEN** người dùng bấm vào một khoảng cột trên bản đồ hoặc trong danh sách `"Khoảng cột"` bên phải, **THE** `MissionDetail` **SHALL** cập nhật khối `"Tài sản đang chọn"` để hiển thị thông tin khoảng cột đó (mã khoảng cột, cột đầu – cột cuối / thứ tự) kèm liên kết `/spans/:id` (`[routerLink]="['/spans', span.spanId]"`), và làm nổi khoảng cột đang chọn trên bản đồ.
  - **WHEN** người dùng bấm vào một cột trên bản đồ hoặc trong `"Trình tự kiểm tra"`, **THE** `MissionDetail` **SHALL** chuyển khối `"Tài sản đang chọn"` về thông tin cột tương ứng.
- **Test RED dự kiến**: `src/app/features/missions/pages/mission-detail/mission-detail-map-spans-249.spec.ts`.

### `FR-008 [State]` — Xóa nhãn giả `"Chờ kiểm tra"` và mọi giá trị mặc định bịa khi thiếu dữ liệu BE (`BUG-8` & Rà mục d)
- **Nguồn BE (`origin/main`)**: `GetMissionDetailsQueryHandler.cs:64-77` & `HANDOFF D-34` (`BE-REQ-228` đã gỡ `targets[].inspectionStatus` khỏi `MissionTargetDto`).
- **File FE tác động**:
  - `src/app/features/missions/data-access/mission-access.ts:411-440`
  - `src/app/features/missions/pages/mission-detail/mission-detail.html:645,653-656,819,2064,2076-2080,2100`
  - `src/app/features/missions/pages/mission-detail/mission-detail.ts:3760-3770,3829-3832`
  - `src/app/features/missions/pages/mission-inspector/mission-inspector.html:256,272`
  - `src/app/shared/status/status.ts:276-293`
- **Hành vi EARS**:
  - **THE** `MissionDetail` và `MissionInspector` **SHALL** bỏ hoàn toàn dòng/cột `"Trạng thái"` / `"Trạng thái kiểm tra"` của từng cột mục tiêu đã ngừng tồn tại trên BE, và `towerInspectionStatusLabel` **SHALL** trả `'—'` khi thiếu dữ liệu (xóa hẳn fallback `'Chờ kiểm tra'`).
  - **WHEN** `maintenanceStatusLabel`, `detectionStatusLabel`, `priorityLabel` nhận giá trị rỗng/`null`/`undefined`, **THE** hệ thống **SHALL** trả `'—'` thay vì tự bịa `'Đang mở'`, `'Chờ duyệt'`, `'Bình thường'`; đồng thời `loadAssignmentsOverview` **SHALL** không tự gán `new Date().toISOString()` cho `confirmedAt` khi BE chưa trả.
- **Test RED dự kiến**: `src/app/features/missions/pages/mission-detail/no-raw-be-codes-249.spec.ts`.

### `FR-009 [State]` — Đồng bộ điều kiện bật nút `"Bắt đầu nhiệm vụ"` & `"Check-in"` với RBAC/State Machine BE (Rà mục a)
- **Nguồn BE (`origin/main`)**:
  - `MissionController.cs:155-158, 173-176`: cả `CheckIn` và `Start` đều gắn `[Authorize(Roles = UserRoles.AdminInspector)]` (`Manager` thuần nhận `403 Forbidden`).
  - `MissionLifecycleService.cs:496-506`: `StartAsync` chỉ chấp nhận `m.Status == MissionStatus.Ready && m.StartedAt == null` và `EnsureCheckedInInspectorOrAdmin`.
- **File FE tác động**:
  - `src/app/features/missions/data-access/mission-access.ts:47-48,123-138,174,208-230`
  - `src/app/features/missions/pages/mission-detail/mission-detail.ts:555-561`
  - `src/app/features/missions/pages/mission-detail/mission-detail.html:420-442`
- **Hành vi EARS**:
  - **THE** `canOperateFlight` **SHALL** chỉ trả `true` cho `SystemAdmin` hoặc `Inspector` thuộc đội bay của nhiệm vụ (ẩn nút `"Bắt đầu nhiệm vụ"` với `Manager` thuần không kiêm `Admin`/`Inspector`).
  - **THE** `missionStartBlocker` **SHALL** yêu cầu nhiệm vụ đạt trạng thái `'Ready'` trước khi mở nút `"Bắt đầu nhiệm vụ"` (khi đang `'Confirmed'`/`'Preparing'`/`'Assigned'` thì khóa nút kèm lý do chờ Phi công hoàn tất Check-in), và `canCheckInMission` **SHALL** hỗ trợ đầy đủ multi-role `Inspector`/`SystemAdmin` được giao vai trò `INSPECTOR` khi nhiệm vụ chưa bắt đầu/kết thúc/hủy.
- **Test RED dự kiến**: `src/app/features/missions/pages/mission-detail/mission-detail-no-activity-ai-249.spec.ts`.

---

## 4. Bảng Kết quả Rà Lỗi Tương tự `a)–e)` trên Toàn `src/app/`

| Nhóm rà | File & dòng FE | Hiện trạng sai lệch | Chân lý BE (`origin/main`) | Map |
|---|---|---|---|---|
| **a) Luật `canXxx`** | `maintenance-detail.ts:196,203` + `proof-upload.{ts:79-83,html:11-22}` | Đòi `Before + After`, bắt chọn `#proof-type` | `MaintenanceTicketService.cs:506,607`: chỉ cần `>= 1` ảnh `After`, BE bỏ qua `proofType` | `FR-001` |
| **a) Luật `canXxx`** | `mission-access.ts:47` + `mission-detail.ts:555-561` | `canOperateFlight` trả `true` cho `Manager` | `MissionController.cs:174`: `[Authorize(Roles = UserRoles.AdminInspector)]` (Manager bị `403`) | `FR-009` |
| **a) Luật `canXxx`** | `mission-access.ts:174,213` + `mission-detail.html:421-425` | `STARTABLE_STATUSES` gồm `Assigned\|Preparing\|Confirmed` | `MissionLifecycleService.cs:501`: chỉ `MissionStatus.Ready && StartedAt == null` | `FR-009` |
| **a) Luật `canXxx`** | `mission-access.ts:128` | `canCheckInMission` so cứng `role === 'Inspector'`, bỏ sót multi-role & `SystemAdmin` | `MissionController.cs:157`: `[Authorize(Roles = UserRoles.AdminInspector)]` | `FR-009` |
| **a) Đã khớp BE** | `canCompleteMission` (`mission-access.ts:50`), `canRescheduleMission` (`mission-reschedule.ts:5`), `canReview` (`mission-detail.ts:492`), `canProceedToMf02` (`assessment-workspace.ts:307`), `canCreate` (`field-report-list.ts:51`) | Khớp RBAC + state BE hiện hành | `MissionController`, `PreMissionAssessmentV2Controller`, `FieldReportsController` | Giữ nguyên |
| **b) Mã BE thô** | `mission-media-review.html:284` (`B-28`) | Hiển thị `{{ detection.code }} #{{ detection.id.slice(0, 8) }}` | `InspectionReportDto.cs:57` có `CategoryName` | `FR-002` |
| **b) Mã BE thô** | `mission-detail.ts:4698` | In thô ``Trạng thái máy chủ: ${status}`` (`skipped/completed/hasanomalies/clean`) | `InspectionMediaStates.cs:12-48` | `FR-002` |
| **b) Mã BE thô** | `mission-detail.html:1252` | In thô `{{ media.kind }}` (`image`/`video`) | `InspectionReportDto.cs:14` | `FR-002` |
| **b) Mã BE thô** | `standalone-upload.html:586` | In thô `{{ selected.categoryCode \|\| '—' }}` | `20261206182030_AddFieldReportsAndAnomalyMedia.cs:140-145` | `FR-002` |
| **b) Mã BE thô** | `field-report-list.html:189`, `maintenance-detail.html:177`, `asset-history-tabs.html:171`, `tower-detail.html:266` | Fallback `categoryName \|\| categoryCode` in thô mã khi thiếu `categoryName` | Danh mục chuẩn 6 mã `BIRD_NEST`..`OTHER` | `FR-002` |
| **b) Mã BE thô** | `status.ts:83-174` | `VIETNAMESE_STATUS_MAP` thiếu `CLEAN`, `HASANOMALIES`, `PENDINGREVIEW`, `SKIPPED` | `InspectionMediaStates.cs` | `FR-002` |
| **c) Dropdown rỗng** | `mission-media-review.ts:543` | Gọi `getMissionSpans` đọc `mission.spans` nên rỗng | `GetMissionDetailsQueryHandler.cs` / `D-33` đã bỏ `spans[]` | `FR-003` |
| **c) Dropdown rỗng** | `detection-review.ts:385` + `anomaly-tower-assignment.ts:329` | Cùng gọi `AnomalyApi.getMissionSpans` nên thiếu khoảng cột nhiệm vụ | Sửa tập trung tại `AnomalyApi.getMissionSpans` | `FR-003` |
| **c) Đã đúng nguồn** | `field-report-create.ts:360`, `assessment-create.ts:899`, `assessment-workspace.ts:864` | Đã gọi `LinesApi.listAllSpans(lineId)` trực tiếp | `GET /api/v1/spans?transmissionLineId=...` | Giữ nguyên |
| **d) Giá trị bịa** | `mission-access.ts:425` + `mission-detail.html:645,655,819,2064,2078` + `mission-inspector.html:256,272` | Tự gán `'Chờ kiểm tra'` và render cột trạng thái cột không tồn tại | `D-34`: BE đã xóa `targets[].inspectionStatus` | `FR-008` |
| **d) Giá trị bịa** | `mission-access.ts:438` | `maintenanceStatusLabel('')` trả `statusLabel('Open')` = `'Đang mở'` | C-03: thiếu → `'—'` | `FR-008` |
| **d) Giá trị bịa** | `mission-detail.ts:3769` | `detectionStatusLabel('')` trả `'Chờ duyệt'` | C-03: thiếu → `'—'` | `FR-008` |
| **d) Giá trị bịa** | `mission-detail.ts:3831` | Tự đặt `confirmedAt: new Date().toISOString()` | C-03: không bịa timestamp | `FR-008` |
| **d) Giá trị bịa** | `status.ts:277,287` | `priorityLabel(null)` tự ép `'NORMAL'` → `'Bình thường'` | C-03: thiếu → `'—'` | `FR-008` |
| **e) Stepper xanh giả** | `mission-detail.ts:3982,4036,4320` | 0 tệp giữ state cũ; `Skipped` đặt `step = 2` (`done`) làm xanh Bước 1–2 | `InspectionMediaStates.cs`: `Skipped` là không phân tích AI | `FR-006` |
| **e) Stepper xanh giả** | `ai-analysis-session-store.ts:404` | `runPoll()` đặt `processingStep.set(3)` trước khi nhận trạng thái `Processing` từ BE | Chỉ chuyển bước `3` khi `res.status` là `Processing`/`Running` | `FR-006` |
| **e) Stepper xanh giả** | `ticket-timeline.ts:30-47` | Phiếu `Cancelled` vẫn đánh dấu bước chưa tới là `'current'` | `MaintenanceTicketDto.Status === 'Cancelled'` | `FR-006` |
| **e) Đã bỏ** | `mission-detail.ts:1230` (`milestones()`) | Sidebar tab Hoạt động | Gỡ cùng tab Hoạt động | `FR-005` |

---

## 5. API / SignalR / RBAC Contract & Đề xuất `HANDOFF.md`

- **Endpoints sử dụng (100% route chuẩn hiện có trong `docs/contracts/api-index.md`)**:
  - `POST /api/v1/maintenance/tickets/{id}/proof` (`Technician` được giao, `multipart/form-data` không gửi `proofType`)
  - `PUT /api/v1/maintenance/tickets/{id}/status` (`PendingVerification`, chỉ cần `>= 1` ảnh `After`)
  - `GET /api/v1/inspections/mission/{missionId}` & `GET /api/v1/defect-categories`
  - `GET /api/v1/towers/{id}`, `GET /api/v1/spans`, `GET /api/v1/spans/{id}`
- **Đề xuất ghi `docs/contracts/HANDOFF.md` (`D-45` — không chặn FE)**:
  - `BE` | `MissionLifecycleService.cs:1364` vẫn chép `DefectCategories.Description` (`"Vật lạ vướng trên dây dẫn hoặc cột do AI phát hiện (nhãn foreign_object)"`) vào `MaintenanceTicket.Description` thay vì `MaintenanceTicketDescription.FromDefectName(a.Category?.CategoryName)` như `ConfirmedAnomalySideEffects.cs:91`; đồng thời `MaintenanceTicketDto` chưa có cờ `isAutoGenerated`. | Cân nhắc đồng bộ `MissionLifecycleService.cs:1364` sang `FromDefectName(...)` hoặc bổ sung `isAutoGenerated: bool` để FE phân biệt phiếu tự sinh với phiếu tạo tay.

---

## 6. Out of Scope (Cấm AI tự ý thêm)

- Không sửa code Backend (`D:\UavPms_BEE`).
- Không sửa tay `docs/contracts/openapi.json`, `api-index.md`, `rbac-matrix.md`, `realtime-events.md`.
- Không thêm nguồn bản đồ/tile ngoài (`C-01`).

---

## 7. Câu hỏi mở kèm Khuyến nghị (`Q-249-1`..`Q-249-3`)

1. **`Q-249-1` (BUG-4 — Nhãn `"Mô tả"` ở Chi tiết phiếu bảo trì)**:
   - Qua kiểm tra BE `origin/main`: chuỗi `"Vật lạ vướng trên dây dẫn hoặc cột do AI phát hiện (nhãn foreign_object)"` là `DefectCategories.Description` (`20261206182030_AddFieldReportsAndAnomalyMedia.cs:144`) được `MissionLifecycleService.cs:1364` gán vào `MaintenanceTicket.Description`, trong khi phiếu tạo tay (`POST /maintenance/tickets`) cũng dùng đúng trường `Description` và `MaintenanceTicketDto` không có cờ phân biệt nguồn tự sinh.
   - **Đề xuất (PA1 — khuyến nghị)**: Giữ nguyên nhãn `"Mô tả"` và dữ liệu BE trả (không đoán nguồn tự sinh theo nội dung chuỗi), đồng thời ghi `HANDOFF.md` (`D-45`) để BE thống nhất `MissionLifecycleService.cs:1364` hoặc thêm `isAutoGenerated`. *(PA2: Đổi nhãn chung sang `"Mô tả / Ghi chú sự cố"` cho mọi phiếu).*
2. **`Q-249-2` (BUG-7 — Đường nối trên bản đồ Tổng quan nhiệm vụ)**:
   - Hiện `MissionDetail` vẽ `flight-span-context` (toàn tuyến `#94a3b8` mảnh `2px`) và `flight-span-selection` (khoảng cột nhiệm vụ `#164397` dày `4px` — khác màu tím `#7c3aed` của trang GIS và chưa bấm được).
   - **Đề xuất (PA1 — khuyến nghị)**: Không vẽ đường nối thứ tự bay giả `1→2→3` (thứ tự cột đã hiển thị bằng số trên marker cột và danh sách bên phải); đồng bộ `flight-span-selection` sang đúng màu & kiểu nét khoảng cột của trang GIS (`GIS_LINE_COLOR = '#7c3aed'`, kèm lớp bấm `12px` và highlight khi chọn), giữ `flight-span-context` (`#94a3b8` mảnh mờ) làm ngữ cảnh tuyến. *(PA2: Bỏ luôn `flight-span-context`, chỉ vẽ đúng khoảng cột thuộc nhiệm vụ).*
3. **`Q-249-3` (BUG-6 — Nhiệm vụ hỗn hợp có cả ảnh `Completed` và video/frame `Skipped`)**:
   - **Đề xuất (PA1 — khuyến nghị)**: Khi chỉ có tệp `Skipped` (`0` tệp `Completed`) → chỉ Bước 1 `'done'`, Bước 2–4 `'pending'`, hiện `"N tệp không được AI phân tích."`. Khi có `M > 0` tệp `Completed` và `N > 0` tệp `Skipped` (không còn tệp đang chờ/lỗi) → hoàn tất 4 bước cho nhóm `M` tệp AI đã phân tích xong và hiển thị rõ `"Đã hoàn tất phân tích M tệp; N tệp không được AI phân tích."`. *(PA2: Hễ có `>= 1` tệp `Skipped` thì giữ Bước 4 `'pending'`).*
