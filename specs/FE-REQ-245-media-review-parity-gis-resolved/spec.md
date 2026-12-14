# [FE-REQ-245] Đồng bộ danh mục thẩm định tư liệu, khôi phục pipeline AI sau F5, đồng bộ 8 tab-URL, focus tab và phân biệt mục đã xử lý trên GIS

- **Req ID**: `FE-REQ-245`
- **Status**: `FROZEN (Bu DUYỆT FROZEN FE-REQ-245 — 2026-12-14)`
- **Risk Tier**: `Tier 2 (UI/Business — có phần GIS nên Human Owner Bu duyệt kế hoạch trước khi code)` · **Priority**: `P1`
- **Owner (BA/PO)**: Human Owner (Bu)
- **Named Approver**: Human Owner (Bu) + Independent Judge
- **Data Classification**: `Sensitive` *(Tọa độ GIS, ảnh/video UAV, khiếm khuyết, phiếu bảo trì — tuân thủ `C-01`, `C-03`, `docs/AI_SECURITY_AND_GOVERNANCE.md`)*
- **Baseline**: `FE feat/fe-v3-media-226-231 @ 1491a7f · BE contract 6c19252 (= 661d265)`

## Quyết định đã chốt của Human Owner Bu (2026-12-14)

- `Q-245-B0`: GHI backlog ngay đầu Bước 2, commit riêng "docs(backlog): record JUDGE minor items B-19..B-29", đúng 11 dòng B-19..B-29 vào cuối bảng `docs/BACKLOG.md`.
- `Q-245-A1`: Phương án 1 (tab theo trạng thái Tất cả/Chờ thẩm định/Có khiếm khuyết/Đạt + select loại tư liệu).
- `Q-245-A2`: Phương án 1. `duyệt supersede 231:47 — sửa đúng 1 dòng thành: expect(host.querySelector('[aria-label="Trình xem tư liệu"], video[controls]')).toBeNull();`
- `Q-245-A3`: Phương án 1 (poll 5 s, tối đa 24 lần, dừng khi xong/401/403/rời tab, chạm trần thì báo + nút làm mới).
- `Q-245-C1`: Phương án 1 (gom "Đã xử lý (m)" thu gọn mặc định khi có cả mục mở và mục đã xử lý).
- `Q-245-C2`: PA-C2.2 — KHÔNG đổi mã màu bản đồ, KHÔNG thêm `'closed'` vào `CLOSED_STATUSES`.

---

## 1. Problem & Goal (What & Why)

Trên nhánh `feat/fe-v3-media-226-231 @ 1491a7f`, sau khi port `FE-REQ-226, 227, 229, 231` và đồng bộ `FE-REQ-240..244`, kiểm tra thực tế cho thấy còn 3 nhóm vấn đề trải nghiệm và nhất quán kỹ thuật cần xử lý gọn trong 1 slice (`FE-REQ-245`):

- **Nhóm A — Thẩm định tư liệu & Khôi phục tiến trình AI sau F5**:
  - **A1 (Catalog parity)**: Danh mục tư liệu (`MissionMediaReview`, `mission-media-review.{html,scss,ts}`) hiện dùng các nút `.app-btn-secondary` rời rạc cho bộ lọc (`mission-media-review.html:26-31`), thiếu tab ngang có bộ đếm, thiếu thanh lọc `.app-filter-bar` (tìm kiếm + chọn loại/trạng thái + nút `Xóa lọc` + `Làm mới`), nút chuyển Lưới/Bảng chưa dùng `.app-segmented` (`src/styles.scss:556-592`), và bảng chưa áp chuẩn `.col-status`/`.col-num`/`.col-action` (`src/styles/_operations.scss:521-531`) như `DetectionList` (`detection-list.html:15-163`) và tab `Kết quả thẩm định` (`mission-detail.html:1364-1500`).
  - **A2 (Video card grid preview)**: Ở chế độ Lưới của danh mục tư liệu (`mission-media-review.html:47-53`), thẻ video chỉ hiện chữ tĩnh `"Video"` thay vì khung xem trước metadata (`<video preload="metadata" muted playsinline>`) và thời lượng `mm:ss`.
  - **A3 (F5 AI pipeline recovery + bounded poll)**: Khi tải lại trang (`F5`) hoặc mở mới màn Chi tiết nhiệm vụ ở tab `Xử lý dữ liệu` (`mission-detail.ts:966-998,3756-3807`, `mission-detail.html:1140-1213`), `processingQueue()` rỗng nên `aiPipelineStep()` giữ `0` và `aiPipelineStatusText()` trống dù `persistedMediaReview().files` đã có `aiProcessingStatus` từ BE (`GET /inspections/mission/{missionId}`), đồng thời thiếu cơ chế polling có giới hạn khi còn tệp `Queued`/`Processing`.

- **Nhóm B — Đồng bộ 8 Tab ↔ URL & Loại bỏ viền focus khi bấm chuột**:
  - **B1 (8-tab ↔ URL sync)**: Hệ thống 8 tab trong `MissionDetail` (`overview`, `upload`, `processing`, `media-review`, `results`, `towers`, `maintenance`, `activity`) có 6 đường gây lệch giữa tab đang hiện và URL (`?tab=` hoặc `/media-review`, cả khi click tab, F5, Back/Forward, và bị `canDeactivate` chặn) tại `mission-detail.ts:478-485,1393-1400,1501-1507,1625-1644,1660-1681` và `mission-detail.html:123-206`.
  - **B2 (Tab mouse focus ring)**: Bấm chuột vào `.mission-detail-tabs button` (`mission-detail.scss:110-132`), `.review-status-tabs button` (`detection-list.scss:13-39`, `mission-detail.scss:1160`) và `.gis-detail-tab` (`gis-detail-panel.scss:52-79`) làm trình duyệt hiện viền hộp focus hoặc thiếu `:focus:not(:focus-visible)` nhất quán, trong khi vẫn bắt buộc giữ `:focus-visible` (`outline: 2px solid var(--color-brand-primary)`) cho bàn phím (WCAG 2.2 AA).

- **Nhóm C — GIS Detail Panel Tab 2 & Audit màu bản đồ `/gis`**:
  - **C1 (Phân biệt đã xử lý vs đang mở trên GIS Tab 2)**: Trong `GisDetailPanel` Tab 2 (`Khiếm khuyết & Bảo trì`, `gis-detail-panel.html:491-596`), các mục đã kết thúc (`Resolved`/`Closed`/`Rejected`/`Dismissed` hoặc phiếu `Closed`/`Resolved`/`Completed`/`Cancelled`) vẫn xếp lẫn với mục đang mở và vẫn giữ màu mức độ đỏ/cam (`.grade-emergency`/`.grade-watch`).
  - **C2 (Audit màu marker/dây trên `/gis`)**: Làm rõ lý do kỹ thuật khi một cột đã đóng phiếu bảo trì (`Closed`) đôi khi vẫn hiển thị cam/đỏ trên bản đồ (`gis-hierarchy.ts:19,108-109,188-201`, `gis-map-view.ts:92-144`) và đề xuất phương án không phá vỡ quy tắc màu hiện hành nếu chưa được Bu duyệt.

---

## 2. Hard Constraints (`HC-xx` — Bất biến, Vi phạm = Fail)

- **HC-01 (`C-01` Local-Only GIS & Không tự ý đổi màu bản đồ)**: Mọi bản đồ chỉ dùng nguồn PMTiles/GeoJSON cục bộ; giữ nguyên quy tắc tô màu 2 mức lỗi mở trên `/gis` (`Cần theo dõi` `#ea580c`, `Khẩn cấp` `#b91c1c`, cột/dây bình thường trắng/tím `#7c3aed` tại `gis-style.ts:19-45` và `styles.scss:73-78`), giữ nguyên `CLOSED_STATUSES` theo quyết định `PA-C2.2` của Human Owner Bu (2026-12-14).
- **HC-02 (`C-03` / `C-05` Zero Fake & Zero Error Swallowing)**:
  - Không bịa tên tệp, mã cột, ảnh thu nhỏ, thời lượng video, phần trăm tiến trình hay trạng thái AI.
  - Khi `aiProcessingStatus` thiếu hoặc không nhận diện được, chỉ hiển thị bước `0` + `"Chưa có trạng thái từ máy chủ"` — **không** suy từ `validationStatus` hoặc `PendingReview`.
  - Mọi lỗi HTTP `401/403/404/5xx` phải hiển thị thông báo lỗi rõ ràng, không nuốt thành mảng rỗng (`catchError(() => of([]))`), và dừng ngay polling khi gặp `401/403`.
- **HC-03 (`C-06` + `20-ux-ui-standards.md` + `UI_DESIGN_TOKENS.md`)**:
  - Tái sử dụng `.app-segmented` (`src/styles.scss:556-592`), `.app-filter-bar` (`src/styles/_operations.scss:332-421`), `.app-table-card` / `.app-data-table` / `.col-status` / `.col-num` / `.col-action` (`src/styles/_operations.scss:424-531`).
  - Toàn bộ nhãn, bảng, bộ đếm, ngày giờ dùng `font-family: var(--font-sans); font-variant-numeric: tabular-nums;` (không dùng `--font-mono` ngoài tọa độ GPS).
  - Trạng thái chỉ hiển thị bằng chữ màu ngữ nghĩa đậm (`background: transparent; border: none;`), tuyệt đối không dùng pill/viền hộp. Cỡ chữ `>= 12px` cho nhãn phụ, `>= 13px` cho nội dung/control.
- **HC-04 (`C-02` RBAC 5 vai trò)**: Tuân thủ phân quyền `SystemAdmin`, `Manager`, `Inspector`, `Analyst`, `Technician` theo `docs/contracts/rbac-matrix.md` (`ROUTE_ROLES`, `canOpenMediaReview`, `canUpload`, `canReview`); ẩn nút ghi khi không có quyền, không gọi endpoint ngoài quyền.
- **HC-05 (`C-07` Locked TDD)**:
  - Bảo toàn 100% các test khóa hiện hành của `FE-REQ-205, 210, 224, 226, 227, 229, 231, 241, 242, 243`, đặc biệt: **KHÔNG** xuất hiện `.gis-nav-trigger` trong GIS Tab 2 (`gis-monitoring-210.spec.ts:568`).
  - Test khóa `mission-media-review-231.spec.ts:47` đã được Human Owner Bu duyệt supersede đúng 1 dòng (`duyệt supersede 231:47`, 2026-12-14) thành: `expect(host.querySelector('[aria-label="Trình xem tư liệu"], video[controls]')).toBeNull();`.

---

## 3. Functional Requirements (Cú pháp EARS)

### FR-001 (Nhóm A1) — Đồng bộ giao diện danh mục tư liệu (`MissionMediaReview`)

- **Phát biểu EARS**:
  - **WHEN** `MissionMediaReview` hiển thị ở chế độ danh mục (`catalogMode() === true`, tức `/missions/:id/media-review` hoặc `/ai-review/mission/:missionId` không chọn `mediaId`), **THE** `MissionMediaReview` SHALL hiển thị thanh tab ngang `role="tablist"` kèm số đếm từng tab, hỗ trợ roving `tabindex` (`0` cho tab đang chọn, `-1` cho tab còn lại) và điều hướng bàn phím `ArrowLeft` / `ArrowRight` / `Home` / `End` (tự động chuyển vùng chọn `role="tab"`).
  - **WHEN** người dùng lọc hoặc chuyển chế độ xem trong danh mục, **THE** `MissionMediaReview` SHALL cung cấp thanh `.app-filter-bar` cao `36px` gồm ô tìm kiếm (`input[type="search"]`), bộ chọn `<select>` lọc phụ, nhóm nút chuyển `Lưới` / `Bảng` dùng chung class `.app-segmented` (`app-segmented-item`), nút `Xóa lọc` (vô hiệu hóa khi không có bộ lọc hoạt động) và nút `Làm mới` gọi lại `load()`.
  - **WHILE** chế độ hiển thị là `Bảng`, **THE** `MissionMediaReview` SHALL dùng chuẩn `.app-table-card` / `.app-data-table` với `<colgroup>` khóa cột, cột trạng thái `.col-status`, cột số lượng `.col-num` (`tabular-nums`, dùng `var(--font-sans)`), cột thao tác `.col-action` chứa link chữ `.app-btn-action` (`Mở tư liệu`), lọc phía client trên tập dữ liệu đã tải từ `GET /api/v1/inspections/mission/{missionId}` (hợp lệ vì endpoint trả toàn bộ danh sách tư liệu của 1 nhiệm vụ).
- **Dẫn chiếu file:line đã xác minh**:
  - `src/app/features/analyst-review/pages/detection-review/mission-media-review.ts:38-45,80-95,211-218,278-286`
  - `src/app/features/analyst-review/pages/detection-review/mission-media-review.html:24-95`
  - `src/app/features/analyst-review/pages/detection-review/mission-media-review.scss:31-53,69-72,104`
  - `src/app/features/analyst-review/data-access/mission-media-review-api.ts:16-26,45-53,96-115`
  - Mẫu chuẩn đối chiếu: `detection-list.html:15-163`, `detection-list.scss:6-97`, `mission-detail.html:1364-1500`, `src/styles.scss:556-592`, `src/styles/_operations.scss:332-531`.
- **Nguồn dữ liệu BE (`GET /api/v1/inspections/mission/{missionId}` — `api-index.md:66`, `openapi.json:2034-2070`)**:
  - **ALWAYS**: `id` (UUID), mảng `detectedAnomalies` (có thể rỗng `[]`), `fileUrl` (chuỗi URL hoặc `null` khi lỗi/thiếu).
  - **SOMETIMES**: `mediaType` (`Image` | `Video`), `aiProcessingStatus` (`Queued` | `Processing` | `Completed` | `Failed` | `Skipped` | `null`), `reviewStatus` (`Pending` | `Clean` | `HasAnomalies` | `null`), `parentMediaId`, `timestampSeconds`, `createdAt`.
  - **NEVER**: `fileName`, `towerCode` chưa có trên `InspectionReportDto` (đề xuất bổ sung tùy chọn ở `D-42`, FE không tự bịa).
- **File test RED dự kiến**: `src/app/features/analyst-review/pages/detection-review/mission-media-review-245.spec.ts`.
- **Khuyến nghị (`Q-245-A1`)**: Chọn **Phương án 1 (Khuyến nghị)** — Tab ngang lọc theo `ReviewStatus` (`Tất cả`, `Chờ thẩm định`, `Có khiếm khuyết`, `Đạt`) kèm bộ đếm thực tế; `<select>` trong `.app-filter-bar` lọc theo `MediaType` (`Tất cả loại`, `Video`, `Ảnh`, `Khung hình`).

---

### FR-002 (Nhóm A2) — Xem trước video trên thẻ lưới danh mục (`MissionMediaReview`)

- **Phát biểu EARS**:
  - **WHEN** danh mục tư liệu hiển thị ở chế độ `Lưới` và một thẻ có `entry.file.kind === 'video'` kèm `entry.file.fileUrl` hợp lệ, **THE** `MissionMediaReview` SHALL render phần tử `<video preload="metadata" muted playsinline>` trỏ tới `entry.file.fileUrl` (tuyệt đối **không** gắn `controls`, **không** `autoplay`, **không** gắn `[aria-label="Trình xem tư liệu"]`).
  - **WHEN** phần tử `<video>` phát sự kiện `loadedmetadata` với `Number.isFinite(video.duration) && video.duration > 0`, **THE** thẻ lưới SHALL hiển thị thời lượng định dạng `mm:ss` (`tabular-nums`, dùng `--font-sans`); **IF** chưa có hoặc không xác định được thời lượng hợp lệ, **THEN** không hiển thị thời lượng giả.
  - **WHEN** phần tử `<video>` trên thẻ lưới phát sự kiện `error`, **THE** `MissionMediaReview` SHALL gọi lại cơ chế làm mới URL đã ký (`SignedMediaRefreshGuard` qua `onMediaError`), và **IF** không phục hồi được (hết lượt thử hoặc `401/403`), **THEN** gỡ `<video>` khỏi thẻ đó và hiển thị nhãn tĩnh `"Video"` mà không tạo thumbnail giả và không làm lỗi/chặn phần còn lại của danh mục.
- **Dẫn chiếu file:line đã xác minh**:
  - `src/app/features/analyst-review/pages/detection-review/mission-media-review.html:45-62` (khối `.media-catalog-preview` hiện tại chỉ render `<img>` hoặc `<span>Video</span>`)
  - `src/app/features/analyst-review/pages/detection-review/mission-media-review.ts:299-338` (`onMediaError`, `SignedMediaRefreshGuard`, `videoLoadFailed`)
  - `src/app/features/analyst-review/pages/detection-review/mission-media-review-231.spec.ts:44-54` (dòng `:47` đang assert `expect(host.querySelector('video, [aria-label="Trình xem tư liệu"]')).toBeNull()`).
- **Nguồn dữ liệu BE**: Dùng trực tiếp `fileUrl` từ `GET /api/v1/inspections/mission/{missionId}` (hỗ trợ presigned URL + HTTP Range `206` theo `HANDOFF.md` `D-31`).
  - **ALWAYS**: `id`, `mediaType`/`kind`.
  - **SOMETIMES**: `fileUrl` (có thể hết hạn presigned sau `600s` hoặc CORS/network error → `error` event).
  - **NEVER**: `durationSeconds` trên `InspectionReportDto` (chỉ đọc từ `HTMLVideoElement.duration` sau `loadedmetadata`, thiếu → ẩn).
- **File test RED dự kiến**: `src/app/features/analyst-review/pages/detection-review/mission-media-review-245.spec.ts` (+ đã duyệt supersede đúng 1 dòng `mission-media-review-231.spec.ts:47` thành `expect(host.querySelector('[aria-label="Trình xem tư liệu"], video[controls]')).toBeNull();`).

---

### FR-003 (Nhóm A3) — Khôi phục pipeline AI 4 bước sau F5 và polling có giới hạn

- **Phát biểu EARS**:
  - **WHEN** `MissionDetail` tải dữ liệu từ BE (`loadMediaReviewStatuses` nhận `MissionMediaReviewSnapshot`) trong khi `processingQueue()` đang rỗng và `!uploadBusy()`, **THE** `MissionDetail` SHALL dựng lại trạng thái 4 bước pipeline (`Tải dữ liệu`, `Chuẩn bị dữ liệu`, `Phát hiện khuyết tật`, `Hoàn tất phân tích`) từ `persistedMediaReview().files[*].aiProcessingStatus`:
    - Có ít nhất 1 tệp `Processing` (hoặc `running`/`evaluating`/`extracting`/`extractingframes` theo `readAiPhase`) → bước `3` (`Phát hiện khuyết tật`) ở trạng thái `active`, `isAiProcessing = true`, `isAiProcessingComplete = false`.
    - Không có tệp đang chạy (`Processing`) nhưng có ít nhất 1 tệp `Queued` / `Pending` → bước `2` (`Chuẩn bị dữ liệu`) ở trạng thái `active`, `isAiProcessing = true`, `isAiProcessingComplete = false`.
    - Không còn tệp `Queued`/`Processing` và có ít nhất 1 tệp `Failed` → bước `3` ở trạng thái `error` (`aiPipelineFailedStep = 3`), `isAiProcessing = false`, `isAiProcessingComplete = false`.
    - Có tệp và mọi tệp (không tính trường hợp rỗng) đều `Completed` → bước `4` ở trạng thái `done` (`aiPipelineStep = 4`, `isAiProcessingComplete = true`, `isAiProcessing = false`).
    - Có tệp nhưng `aiProcessingStatus` thiếu hoặc `unknown` (không có tệp nào thuộc 4 nhóm trên) → giữ `aiPipelineStep = 0`, `aiPipelineStatusText = 'Chưa có trạng thái từ máy chủ'` (tuyệt đối **không** suy từ `validationStatus`/`PendingReview`, không bịa phần trăm).
  - **WHILE** người dùng đang ở tab `processing` (`shownTab() === 'processing'`) AND có ít nhất 1 tệp ở trạng thái `Queued`/`Processing` AND `!mediaStatusPollBlocked`, **THE** `MissionDetail` SHALL tự động polling `loadMediaReviewStatuses(missionId)` mỗi `5000 ms`, tối đa `24` lần (`2 phút`); **WHEN** rời tab `processing`, component bị hủy, mọi tệp đạt trạng thái cuối (`Completed`/`Failed`/`Skipped`), nhận HTTP `401`/`403`, hoặc đạt giới hạn `24` lần, **THE** `MissionDetail` SHALL dừng timer polling ngay lập tức (khi chạm ngưỡng `24` lần thì hiện thông báo rõ ràng kèm nút làm mới thủ công).
- **Dẫn chiếu file:line đã xác minh**:
  - `src/app/features/missions/pages/mission-detail/mission-detail.ts:183-200` (`readAiPhase`, `isFinalAiPhase`), `:289-307` (`resolveAiPipelineStepState`), `:621` (`mediaStatusPollBlocked`), `:966-1044` (`aiPipelineStep`, `aiPipelineSteps`, `persistedMediaReview`, `savedMediaFiles`), `:1511-1513` (tải `loadMediaReviewStatuses` khi `InProgress`/`Completed`), `:1689-1693` (mở tab `processing`), `:3756-3807` (`loadMediaReviewStatuses`), `:3992-4029` (`updateAiPipelineFromMedia`).
  - `src/app/features/missions/pages/mission-detail/mission-detail.html:1140-1349` (tab `processing`, 4 bước `.proc-pipeline-flow`, `savedMediaFiles()`).
  - `src/app/features/missions/data-access/missions-api.ts:501-526,885-909` (`getMissionMediaReviewStatuses`, `normalizeSavedMedia`).
- **Nguồn dữ liệu BE (`GET /inspections/mission/{missionId}` + SignalR `AiAnalysisStatusChanged` `realtime-events.md:32`)**:
  - **ALWAYS**: `id`, `validationStatus`, `detectedAnomalies` (mảng).
  - **SOMETIMES**: `aiProcessingStatus` (có thể `null` ở bản ghi cũ trước `BE-REQ-205` hoặc chưa có trạng thái AI).
  - **NEVER**: tiến độ `%` xử lý AI từng tệp từ BE (BE không trả `%`, cấm tự bịa `%`).
- **File test RED dự kiến**: `src/app/features/missions/pages/mission-detail/mission-detail-245-tabs-ai.spec.ts`.

---

### FR-004 (Nhóm B1) — Đồng bộ 2 chiều toàn bộ 8 tab `MissionDetail` ↔ URL

- **Phát biểu EARS**:
  - **WHILE** `MissionDetail` đang mở (kể cả qua đường dẫn `/missions/:id`, `/missions/:id?tab=<tab>`, `/missions/:id/media-review`, thao tác F5, nút Back/Forward của trình duyệt, hoặc chuyển hướng bị chặn bởi `canDeactivate`), **THE** `MissionDetail` SHALL bảo đảm 100% tab hiển thị (`shownTab()`) và URL trình duyệt khớp 1–1 theo bảng chuyển đổi sau:

| Tab (`shownTab()`) | Điều kiện mở (`allowedTab`) | URL chuẩn | Click tab → URL | URL / F5 / Popstate → Tab |
|---|---|---|---|---|
| `overview` | Mọi role xem được mission | `/missions/:id?tab=overview` *(hoặc `/missions/:id` khi chưa có `?tab`)* | `navigate([], { queryParams: { tab: 'overview' }, replaceUrl: true })` | `?tab=overview` hoặc `?tab` rỗng/không hợp lệ → `overview` |
| `upload` | `canUpload() && InProgress` | `/missions/:id?tab=upload` | Như trên; không đủ quyền/trạng thái → hạ về `overview` + cập nhật URL `?tab=overview` | `?tab=upload` hợp lệ → `upload`; không hợp lệ → `overview` + ghi URL `?tab=overview` |
| `processing` | `canUpload() && InProgress` | `/missions/:id?tab=processing` | Như trên; không đủ quyền/trạng thái → hạ về `overview` + cập nhật URL `?tab=overview` | `?tab=processing` hợp lệ → `processing`; không hợp lệ → `overview` + ghi URL `?tab=overview` |
| `media-review` | `canOpenMediaReview(status)` | `/missions/:id/media-review` *(hoặc `.../media-review?mediaId=...`)* | `openMediaReview()` → `router.navigate(['/missions', id, 'media-review'])` | Child route kích hoạt `router-outlet` → `mediaReviewActive.set(true)` (`shownTab() === 'media-review'`), **không** ghi đè `?tab=` |
| `results` | Mọi role xem được mission | `/missions/:id?tab=results` | Từ tab thường → `?tab=results`; từ `media-review` → `router.navigate(['/missions', id], { queryParams: { tab: 'results' } })` chỉ đổi `activeTab` sau khi điều hướng thành công | `?tab=results` → `results` |
| `towers` | Mọi role xem được mission | `/missions/:id?tab=towers` | Như `results` | `?tab=towers` → `towers` |
| `maintenance` | Mọi role xem được mission | `/missions/:id?tab=maintenance` | Như `results` | `?tab=maintenance` → `maintenance` |
| `activity` | Mọi role xem được mission | `/missions/:id?tab=activity` | Như `results` | `?tab=activity` → `activity` |

  - **THE** `MissionDetail` SHALL khắc phục triệt để cả **6 đường gây lệch** đã xác định trong mã nguồn:
    1. `api.get` subscribe (`mission-detail.ts:1501-1507`): khi URL hiện tại là `/missions/:id/media-review` (hoặc `route.firstChild` / `mediaReviewActive()` tồn tại), **không** gọi `syncTabToUrl(targetTab)` để tránh ghi đè URL `/media-review` trước khi `router-outlet` kịp phát `activate`.
    2. `setTab(tab)` (`mission-detail.ts:1660-1681`): khi đang ở `mediaReviewActive()`, **không** gọi `this.activeTab.set(tab)` trước khi `this.router.navigate(...)` hoàn tất thành công (`await` / `.then((navigated) => { if (navigated) ... })`), để nếu guard `canLeaveMediaReview` trả `false` thì tab/trạng thái không bị lệch khỏi URL, và phải bắt `.catch(...)` thông báo lỗi điều hướng.
    3. `queryParamMap.subscribe` (`mission-detail.ts:1393-1400`): khi `params.get('tab')` là `null` (ví dụ bấm Back từ `?tab=results` về `/missions/:id`), hoặc không thuộc tập tab hợp lệ, hoặc bị `allowedTab()` chuyển về `'overview'`, phải đồng bộ lại `activeTab` (không bỏ qua `return` khi `null`) và dọn/cập nhật URL khi cần.
    4. `syncTabToUrl(tab)` (`mission-detail.ts:1625-1628`): kiểm tra cả `this.mediaReviewActive()`, `this.route?.firstChild`, và URL thực tế (`this.router.url` không chứa `/media-review`), đồng thời đồng bộ sau `NavigationEnd` nếu đang chuyển route dở.
    5. `closedUploadTabEffect` (`mission-detail.ts:478-485`): nếu đang ở `mediaReviewActive()` thì không gọi `syncTabToUrl('overview')` làm hỏng URL `/media-review`.
    6. Điều hướng qua lại từ `media-review` sang các tab khác và ngược lại qua `router-outlet` (`mission-detail.html:205-207`, `app.routes.ts:94-96`), bảo đảm `canDeactivate` (`canLeaveMediaReview`, `mission-media-review.ts:163-174`) giữ nguyên URL `/media-review` và tab active khi trả `false`.
- **Dẫn chiếu file:line đã xác minh**: `mission-detail.ts:478-485,1389-1400,1495-1518,1618-1701`, `mission-detail.html:123-207`, `app.routes.ts:82-100`, `mission-media-review.ts:163-174`.
- **Nguồn dữ liệu BE**: Chỉ phụ thuộc `GET /api/v1/missions/{id}` (`status`, `team`) để xác định `allowedTab` và `canOpenMediaReview` (`ALWAYS: id, status`; `SOMETIMES: team`).
- **File test RED dự kiến**: `src/app/features/missions/pages/mission-detail/mission-detail-245-tabs-ai.spec.ts`.

---

### FR-005 (Nhóm B2) — Gỡ viền focus chuột trên tab, giữ `:focus-visible` bàn phím (WCAG 2.2 AA)

- **Phát biểu EARS**:
  - **WHEN** người dùng bấm chuột vào các nút tab (`.mission-detail-tabs button`, `.review-status-tabs button`, `.gis-detail-tab`), **THE** stylesheet SHALL loại bỏ viền focus hình hộp bằng quy tắc `:focus:not(:focus-visible) { outline: none; box-shadow: none; }`.
  - **WHEN** người dùng di chuyển bàn phím tới các nút tab nêu trên, **THE** stylesheet SHALL giữ nguyên `:focus-visible { outline: 2px solid var(--color-brand-primary); outline-offset: -2px; }` đạt chuẩn WCAG 2.2 AA, và trạng thái tab đang chọn tiếp tục hiển thị bằng gạch chân (`border-bottom-color`) + màu chữ thương hiệu (`var(--color-brand-primary)`).
- **Dẫn chiếu file:line đã xác minh**:
  - `src/app/features/missions/pages/mission-detail/mission-detail.scss:110-132` (`.mission-detail-tabs button`), `:1160` (`.review-status-tabs`)
  - `src/app/features/analyst-review/pages/detection-list/detection-list.scss:13-39` (`.review-status-tabs button`)
  - `src/app/features/gis/components/gis-detail-panel/gis-detail-panel.scss:52-79` (`.gis-detail-tab`)
- **Nguồn dữ liệu BE**: Không dùng API BE (thuần CSS / tương tác DOM).
- **File test RED dự kiến**: `src/app/features/missions/pages/mission-detail/mission-detail-245-tabs-ai.spec.ts`, `src/app/features/analyst-review/pages/detection-review/mission-media-review-245.spec.ts`, `src/app/features/gis/components/gis-detail-panel/gis-detail-panel-245-resolved.spec.ts`.

---

### FR-006 (Nhóm C1) — GIS Detail Panel Tab 2: phân biệt mục đã xử lý vs đang mở

- **Phát biểu EARS**:
  - **WHEN** `GisDetailPanel` hiển thị Tab 2 (`Khiếm khuyết & Bảo trì`, `activeTab() === 'issues'`), **THE** `GisDetailPanel` SHALL phân loại mỗi mục theo trạng thái kết thúc chuẩn hóa (`trim().toLowerCase()`):
    - **Khiếm khuyết (`anomalies`)**: đã xử lý = `resolved`, `closed`, `rejected`, `dismissed`; các trạng thái còn lại (`pending`, `inreview`, `confirmed`, ...) = đang mở.
    - **Phiếu bảo trì (`tickets`)**: đã xử lý = `closed`, `resolved`, `completed`, `cancelled`, `canceled`; các trạng thái còn lại (`open`, `assigned`, `inprogress`, `pendingverification`, ...) = đang mở.
  - **THE** `GisDetailPanel` SHALL hiển thị tóm tắt đếm ở tiêu đề mỗi mục theo mẫu `"<n> đang mở · <m> đã xử lý"` (ví dụ `Khiếm khuyết (1 đang mở · 2 đã xử lý)` hoặc giữ rõ số lượng tổng/tách khi hiển thị).
  - **THE** `GisDetailPanel` SHALL sắp xếp mục **đang mở lên trước** (mức khẩn cấp `isEmergency` / `Emergency` / `Critical` trước, cùng mức xếp mới nhất `DESC`), và mục **đã xử lý xuống dưới** (xếp mới nhất `DESC`).
  - **WHILE** một mục là **đã xử lý**, **THE** `GisDetailPanel` SHALL:
    1. Gắn class `.is-resolved` làm dịu thẻ mục (nền/viền trung tính, chữ tiêu đề dịu hơn mục đang mở).
    2. Hiển thị mức độ bằng chữ trung tính dịu (tuyệt đối **không** gắn `.grade-emergency` đỏ hay `.grade-watch` cam).
    3. Hiển thị trạng thái kết thúc bằng chữ màu thành công `#15803d` (`var(--color-status-success)`) kèm tiền tố `"✓ "` (chỉ chữ màu đậm, không pill/viền hộp).
    4. Tuyệt đối **không** render nút mang class `.gis-nav-trigger` ở bất kỳ vị trí nào trong Tab 2 (`HC-05`, `gis-monitoring-210.spec.ts:568`).
- **Dẫn chiếu file:line đã xác minh**:
  - `src/app/features/gis/components/gis-detail-panel/gis-detail-panel.ts:39-56,216-230`
  - `src/app/features/gis/components/gis-detail-panel/gis-detail-panel.html:491-596`
  - `src/app/features/gis/components/gis-detail-panel/gis-detail-panel.scss:362-444`
  - `src/app/features/gis/pages/gis-monitoring/gis-monitoring.ts:1064-1179` (`loadTab2`, `scopedTabAnomalies`)
  - `src/app/features/gis/pages/gis-monitoring/gis-monitoring-210.spec.ts:568` (`expect(panel.querySelectorAll('.gis-nav-trigger')).toHaveLength(0)`).
- **Nguồn dữ liệu BE (`GET /api/v1/towers/{id}/history` `api-index.md:180`, `GET /api/v1/maintenance/tickets` `api-index.md:76`, `GET /api/v1/gis/infrastructure` `api-index.md:65`)**:
  - **ALWAYS**: `id`, `status` (hoặc `validationStatus` ở tower history), `categoryName` / `ticketCode` (fallback `—` / `id`).
  - **SOMETIMES**: `detectedAt`, `dueDate`, `createdAt`, `description`, `towerCode`, `spanCode`, `isEmergency`.
  - **NEVER**: cờ `isResolved` boolean riêng từ BE (FE tính trực tiếp từ `status`).
- **File test RED dự kiến**: `src/app/features/gis/components/gis-detail-panel/gis-detail-panel-245-resolved.spec.ts`.
- **Khuyến nghị (`Q-245-C1`)**: Khi cả hai nhóm đều có dữ liệu (`n > 0 && m > 0`), gom các mục đã xử lý vào nút bật/tắt thu gọn mặc định `"Đã xử lý (m)"` mang class riêng `.gis-resolved-toggle` (tuyệt đối không dùng `.gis-nav-trigger`). Khi `n === 0 && m > 0`, hiển thị thẳng danh sách đã xử lý kèm tiêu đề `"0 đang mở · m đã xử lý"`.

---

### FR-007 (Nhóm C2) — Audit tô màu marker/đường dây trên bản đồ `/gis` và đề xuất xử lý

- **Phát biểu EARS / Kết quả Audit kỹ thuật**:
  - **Audit hiện trạng mã nguồn đã xác minh**:
    1. `gis-hierarchy.ts:19` khai báo `CLOSED_STATUSES = new Set(['resolved', 'rejected', 'dismissed'])` và `isOpenAnomalyStatus` (`:108-109`).
    2. `indexOpenCounts` (`gis-hierarchy.ts:188-201`) chỉ đếm vào `towers` / `spans` các anomaly thỏa `input.isOpen(anomaly)` (`gis-monitoring.ts:280`: `this.categoryReady() && isOpenAnomalyStatus(anomaly.status)`).
    3. `buildTowerFeatures` (`gis-map-view.ts:92-115`) và `buildSpanFeatures` (`gis-map-view.ts:118-144`) lấy `grade` từ `towerLevels`/`spanLevels`; khi cột/khoảng cột không còn lỗi mở, `grade === 'none'`, cột hiển thị nền trắng `#ffffff` viền tím `#7c3aed` và dây hiển thị tím `#7c3aed`.
    4. **Kết luận audit**:
       - Các khiếm khuyết có `status` là `Resolved`, `Rejected`, `Dismissed` **đã** trả cột/dây về màu bình thường (trắng/tím) trên `/gis`.
       - **Nguyên nhân thực tế** khiến một cột đã đóng phiếu bảo trì (`MaintenanceTicket.Status = Closed`) vẫn hiện màu cam/đỏ trên bản đồ là do phía BE khi đóng phiếu chưa tự cập nhật `DetectedAnomaly.ValidationStatus` từ `Confirmed` sang `Resolved` (liên quan backlog BE `B-08`), nên `GET /gis/infrastructure` vẫn trả `anomalies[].status = "Confirmed"`. Ngoài ra, tập `CLOSED_STATUSES` tại `gis-hierarchy.ts:19` chưa có alias `'closed'` phòng trường hợp dữ liệu trả `'Closed'`.
  - **Yêu cầu EARS (theo quyết định đã chốt `PA-C2.2`)**:
    - **THE** `/gis` SHALL giữ nguyên quy tắc tô màu 2 mức lỗi mở hiện hành (`Cần theo dõi` `#ea580c`, `Khẩn cấp` `#b91c1c`, không có lỗi mở = trắng/tím `#7c3aed`) theo `HC-01`, KHÔNG đổi mã màu bản đồ.
    - **THE** `gis-hierarchy.ts:19` SHALL giữ nguyên `CLOSED_STATUSES = new Set(['resolved', 'rejected', 'dismissed'])` (KHÔNG thêm `'closed'` vào `CLOSED_STATUSES`), và KHÔNG sửa `docs/contracts/HANDOFF.md` trong slice này (chỉ xử lý hiển thị mục đã xử lý tại Tab 2 ở `FR-006`).
- **Dẫn chiếu file:line đã xác minh**: `gis-hierarchy.ts:19,108-109,188-201`, `gis-map-view.ts:92-144`, `gis-monitoring.ts:273-281,356-361`, `src/app/shared/gis/gis-style.ts:19-45`.
- **File test RED dự kiến**: `src/app/features/gis/components/gis-detail-panel/gis-detail-panel-245-resolved.spec.ts` (kèm ca kiểm thử đơn vị xác nhận `isOpenAnomalyStatus('Closed') === true`, trong khi `Resolved`/`Rejected`/`Dismissed` là `false`, và `CLOSED_STATUSES` trong `gis-hierarchy.ts` giữ nguyên không đổi).

---

## 4. API / SignalR / RBAC Contract & Đề xuất `HANDOFF.md`

### 4.1 Endpoints sử dụng (không thay đổi contract trong slice này)

| Route (`docs/contracts/api-index.md`) | Schema (`openapi.json`) | RBAC (`docs/contracts/rbac-matrix.md`) | Mục đích trong `FE-REQ-245` |
|---|---|---|---|
| `GET /api/v1/inspections/mission/{missionId}` (`api-index.md:66`) | `operations_ApiResponse` (`openapi.json:2034-2070`) | 5 roles theo scope nhiệm vụ (`rbac-matrix.md:144`) | Danh mục tư liệu (FR-001, FR-002) & khôi phục/poll `aiProcessingStatus` (FR-003) |
| `GET /api/v1/missions/{id}` (`api-index.md:88`) | `operations_MissionDtoApiResponse` (`openapi.json:6601`) | 5 roles theo scope (`rbac-matrix.md:165`) | Đồng bộ tab/quyền upload & review (FR-003, FR-004) |
| `GET /api/v1/missions/{id}/detections` (`api-index.md:104`, W-02) | `operations_ApiResponse` | 5 roles theo scope (`rbac-matrix.md:182`) | Làm mới kết quả khi AI hoàn tất |
| `GET /api/v1/towers/{id}/history` (`api-index.md:180`) | `operations_ApiResponse` (`openapi.json:12077`) | 5 roles theo scope (`rbac-matrix.md:259`) | Tab 2 GIS cho cột (`anomalies`, `maintenanceHistory`) (FR-006) |
| `GET /api/v1/maintenance/tickets` (`api-index.md:76`, W-07) | `operations_ApiResponse` (`openapi.json:3556`) | `SystemAdmin`, `Manager`, `Technician` trong Tab 2 GIS tuyến/phường (`rbac-matrix.md:153`) | Tab 2 GIS cho tuyến/khoảng/phường (FR-006) |
| `GET /api/v1/gis/infrastructure` (`api-index.md:65`) | `operations_ApiResponse` (`openapi.json:1568`) | 5 roles theo vùng (`rbac-matrix.md:143`) | Audit màu marker/dây trên `/gis` (FR-007) |

### 4.2 SignalR Event (`docs/contracts/realtime-events.md:32`)

- `AiAnalysisStatusChanged` trên `/hubs/notifications` (`requestId, batchId, missionId, mediaId, mediaType, status, savedDetections, errorCode, errorMessage, createdAt, completedAt`) tiếp tục cập nhật tức thời; bounded polling ở FR-003 là lớp dự phòng có trần (`5000 ms × 24`) khi người dùng mở lại sau F5 hoặc lỡ event.

### 4.3 Ghi chú `docs/contracts/HANDOFF.md` *(KHÔNG sửa `HANDOFF.md` trong slice `FE-REQ-245`)*

> Theo quyết định `PA-C2.2` của Human Owner Bu (2026-12-14): **KHÔNG** sửa `docs/contracts/HANDOFF.md` trong slice `FE-REQ-245`. Hai đề xuất ghi nhận tham khảo ở bước DRAFT (`D-42`, `D-43`) được giữ ở đây làm bối cảnh, không ghi vào `HANDOFF.md`.

- **D-42 (Proposed — BE, FE-REQ-245)**: `GET /api/v1/inspections/mission/{missionId}` (`InspectionReportDto`) hiện chưa trả `fileName` và `towerCode`; đề xuất BE bổ sung tùy chọn 2 trường này (nullable) để danh mục tư liệu và bảng xử lý hiển thị tên tệp/cột thực tế. Trong lúc chờ BE, FE giữ nguyên nhãn loại + thứ tự (`Ảnh khảo sát #1` / `Video khảo sát #2`) và không tự bịa tên tệp/mã cột.
- **D-43 (Proposed — BE, FE-REQ-245 / B-08)**: Khi `PUT /api/v1/maintenance/tickets/{id}/close` đóng phiếu bảo trì thành công, đề xuất BE đồng bộ chuyển `DetectedAnomaly.ValidationStatus` tương ứng sang `Resolved` để `GET /api/v1/gis/infrastructure` trả cột/khoảng cột về màu bình thường trên bản đồ `/gis`.

---

## 5. Out of Scope (Cấm AI tự ý thêm)

- Không thay đổi contract BE, schema DB hay file trong `docs/contracts/` khi chưa được Bu duyệt và BE cập nhật trước.
- Không thêm `D-42`/`D-43` vào `docs/contracts/HANDOFF.md` (đã chốt theo `PA-C2.2`); `docs/BACKLOG.md` chỉ ghi 11 dòng `B-19..B-29` ở commit riêng đầu Bước 2 (`Q-245-B0`).
- Không thay đổi luồng chụp khung hình (`api.capture`), tạo khiếm khuyết thủ công (`api.createManual`), làm mới signed URL (`FE-REQ-224`), hoặc logic `Complete` (`FE-REQ-220/238`).
- Không tải player video đầy đủ (`controls`) trong thẻ lưới danh mục tư liệu; không thêm thư viện thumbnail/canvas server-side hay dịch vụ ngoài.
- Không thêm `.gis-nav-trigger` vào GIS Tab 2 và không đổi quy tắc màu bản đồ `/gis` ngoài phạm vi được duyệt tại `Q-245-C2`.

---

## 6. Open Questions (Kèm khuyến nghị để Bu duyệt)

1. **`Q-245-B0` (Bước 0 — Backlog F3 `B-19..B-29`)**:
   - Hiện trạng: Prompt trước chỉ có F1 và F2, chưa có danh sách `B-19..B-29` trong `docs/BACKLOG.md`.
   - **Đề xuất (Recommended)**: Giữ `docs/BACKLOG.md` nguyên vẹn trong slice `FE-REQ-245` (`C-03` Zero Fake); nếu Bu có danh sách F3 cụ thể thì gửi kèm để mở slice ghi backlog riêng.
2. **`Q-245-A1` (Cấu trúc lọc ở danh mục tư liệu — FR-001)**:
   - **Phương án 1 (Recommended)**: Tab ngang (`role="tablist"`) lọc theo `ReviewStatus` (`Tất cả`, `Chờ thẩm định`, `Có khiếm khuyết`, `Đạt`) kèm bộ đếm; `<select>` trong `.app-filter-bar` lọc theo `MediaType` (`Tất cả loại`, `Video`, `Ảnh`, `Khung hình`).
   - **Phương án 2**: Tab ngang theo `MediaType` (`Tất cả`, `Video`, `Ảnh`, `Khung hình`) và `<select>` theo `ReviewStatus`.
3. **`Q-245-A2` (Video preview trên thẻ lưới & supersede `231:47` — FR-002)**:
   - **Phương án 1 (Recommended)**: Render `<video preload="metadata" muted playsinline>` trên thẻ lưới khi có `fileUrl`, hiện thời lượng `mm:ss` nếu hợp lệ, fallback chữ `"Video"` khi lỗi; và **duyệt supersede dòng 47 của `mission-media-review-231.spec.ts`** (chỉ đổi kiểm tra không mount trình xem chính `[aria-label="Trình xem tư liệu"]` ở chế độ danh mục). *(Bu vui lòng ghi rõ `duyệt supersede 231:47` nếu chọn phương án này).*
   - **Phương án 2**: Giữ nguyên thẻ lưới video là chữ `"Video"` (không cần supersede `231:47`).
4. **`Q-245-A3` (Tần suất & trần polling sau F5 — FR-003)**:
   - **Phương án 1 (Recommended)**: Polling mỗi `5000 ms`, tối đa `24` lần (`2 phút`) khi đang ở tab `processing` và còn tệp `Queued`/`Processing`, dừng ngay khi hoàn tất/`401`/`403`/rời tab + có nút làm mới thủ công.
   - **Phương án 2**: Chỉ tải 1 lần khi mở tab `processing` + dựa vào SignalR và nút làm mới thủ công.
5. **`Q-245-C1` (Thu gọn mục đã xử lý trong GIS Tab 2 — FR-006)**:
   - **Phương án 1 (Recommended)**: Khi `n > 0 && m > 0`, gom `m` mục đã xử lý vào nhóm thu gọn mặc định `"Đã xử lý (m)"` dùng class `.gis-resolved-toggle` (không dùng `.gis-nav-trigger`). Khi `n === 0 && m > 0`, hiện trực tiếp danh sách đã xử lý.
   - **Phương án 2**: Luôn hiện phẳng cả `n` mục đang mở ở trên và `m` mục đã xử lý ở dưới (không có nút thu gọn).
6. **`Q-245-C2` (Tô màu marker bản đồ `/gis` cho cột có lỗi/phiếu đã đóng — FR-007)**:
   - **PA-C2.1 (Recommended)**: Giữ nguyên quy tắc tô màu 2 mức lỗi mở trên bản đồ `/gis`, bổ sung alias `'closed'` vào `CLOSED_STATUSES` (`gis-hierarchy.ts:19`), và ghi đề xuất `D-43` vào `HANDOFF.md` để BE cập nhật `DetectedAnomaly = Resolved` khi đóng phiếu bảo trì.
   - **PA-C2.2**: Giữ nguyên hoàn toàn mã nguồn màu bản đồ (không thêm `'closed'`, chỉ xử lý hiển thị Tab 2 ở `FR-006`).
