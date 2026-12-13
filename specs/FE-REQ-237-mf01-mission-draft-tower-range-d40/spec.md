# FE-REQ-237 — MF01 và Mission Draft chọn cột trên một tuyến (D-40)

- **Status** `FROZEN`
- **Risk Tier** Tier 1
- **Baseline** `D:/UavPms_FEE-worktrees/fe-d40-main @ c3d56bb` (FE-REQ-236 đã VERIFY, JUDGE và Browser UAT live 5/5 với BE `661d265` + migration `20261213052926_ProjectMultipleLines`)
- **Trace** HANDOFF D-40 / BE-REQ-230, BE `main @ 661d26539fa7193642d0c6cfde1d957c730b5bdf`. OpenAPI snapshot trong repo.
- **Owner** Human Owner (`DUYỆT FROZEN FE-REQ-237` + Q1/Q2/Q3, 2026-12-13). **Judge** Phiên độc lập sau `BUILD`.

## Bất biến

- **HC-01** Giữ GIS local (`C-01`), dữ liệu nghiệp vụ thật (`C-03`), RBAC vùng/vai trò trực tiếp (`C-02`), telemetry/realtime đúng ranh giới (`C-04`) và không nuốt lỗi HTTP (`C-05`).
- **HC-02** Tái sử dụng pure helper chọn dải cột liền nhau dùng chung cho MF01 và Mission Draft, tái sử dụng `BUSINESS_ERROR_MESSAGES` / `describeHttpError` (`C-06`).
- **HC-03** Duyệt `FROZEN` và phạm vi test khóa trước khi sang `RED → LOCK → CODE` (`C-07`); giữ nguyên toàn bộ test khóa hiện hành.

## Yêu cầu

- **FR-001 [Event/State] — MF01 chọn 1 tuyến thuộc đợt nhiều tuyến & đổi tuyến xóa lựa chọn cũ:**
  - Trên `/pre-mission/new` (`AssessmentCreate`), khi chọn một Đợt kiểm tra `Active` (`GET /projects/{id}`), danh sách tuyến tại `#assessment-line` đọc từ `project.transmissionLines[]` kết hợp `towers[]` của đợt (nhãn `lineCode — name` nếu có tên, fallback `lineCode`). Đợt 0 tuyến (`transmissionLines: []`) báo rõ thiếu đường dây và không cho gửi. Đợt có 1 tuyến tự chọn sẵn; đợt có nhiều tuyến bắt buộc chọn 1 tuyến thuộc đợt trước khi chọn cột.
  - Khi đổi `#assessment-line`, xóa ngay toàn bộ `selectedTowerIds`, xóa bộ lọc tìm cột và lỗi dải cột cũ; không bao giờ cho chọn hay gửi trộn cột giữa hai tuyến khác nhau.
  - Chế độ sửa/đánh giá lại (`?editId=`) giữ tuyến và danh sách cột đã lưu ở chế độ chỉ đọc (`POST /pre-mission-assessments/{id}/re-evaluate` giữ nguyên phạm vi).

- **FR-002 [Event/State] — MF01 chọn 1 cột hoặc dải cột hoạt động liền nhau trên tuyến đã chọn:**
  - Danh sách cột hiển thị chỉ gồm cột đang hoạt động thuộc đợt trên tuyến đã chọn (`project.towers` giao `GET /towers?regionId=`), sắp theo thứ tự `sequenceOrder` của tuyến.
  - Cho phép chọn đúng 1 cột hoặc 1 dải cột hoạt động liền nhau (cột ngừng hoạt động không có trong danh sách hoạt động nên không làm đứt dải); chọn 2 đầu mút tự lấp đầy các cột hoạt động ở giữa; cố bỏ cột ở giữa dải bị chặn ở UI kèm thông báo rõ và giữ nguyên dải đang chọn.
  - `POST /pre-mission-assessments` gửi `towerIds` theo đúng thứ tự tuyến (không chứa cột ngoài đợt, cột ngừng hoạt động hay cột trộn tuyến).

- **FR-003 [Event/State] — Sửa dải cột liền nhau trong màn sửa Mission Draft hiện hành (`/missions/new?editMissionId=<id>`):**
  - Trong `MissionCreate`, khi mở `?editMissionId=<id>`: tải thêm `GET /missions/{id}` (`MissionsApi.get`) cùng `GET /missions/{id}/draft` và `GET /pre-mission-assessments/{draft.assessmentId}` để nạp đúng dải cột đang lưu của nháp (`mission.targets` sắp theo `sequence`) và `boundaryWkt` hiện có; giữ nguyên chế độ tạo mới (`?assessmentId=`) là chỉ đọc phạm vi cột từ hồ sơ MF01.
  - Danh sách cột cho phép chọn trong màn sửa Mission Draft là các cột hoạt động liền nhau trên cùng một tuyến thuộc phạm vi đã đánh giá của hồ sơ MF01 (`assessment.towers` sắp theo `sequence`, tuân thủ BE BR-08 `SCOPE_REASSESSMENT_REQUIRED` và `LineTowerSelection.OrderContiguousAsync`).
  - Áp dụng cùng helper thuần dải cột liền nhau với MF01 (tối thiểu 1 cột, tối đa toàn bộ dải MF01, chặn bỏ cột ở giữa dải, chặn lưu khi 0 cột).
  - Khi người dùng **có thay đổi** dải cột và bấm **"Lưu bản nháp"** hoặc **"Gửi xác nhận"**: gọi theo đúng thứ tự `PUT /missions/{id}/towers` (`MissionsApi.confirmTowers`, body `{ boundaryWkt, towerIds }`) → `PUT /missions/{id}/draft` → `POST /missions/{id}/dispatch` (chỉ khi bấm **Gửi xác nhận** và cả hai bước lưu đã thành công). Khi dải cột **không đổi**, bỏ qua `PUT /missions/{id}/towers`.
  - Sau khi lưu và khi tải lại `/missions/new?editMissionId=<id>`, hiển thị đúng dải cột đã lưu từ `GET /missions/{id}` (`targets[]`), không tự reset về toàn bộ `assessment.towers`.

- **FR-004 [Error/RBAC] — Xử lý lỗi nghiệp vụ BE, lỗi bán phần Q2, trạng thái khóa và quyền:**
  - Bổ sung vào `BUSINESS_ERROR_MESSAGES`:
    - `TOWER_OUTSIDE_PROJECT_LINE`: báo rõ khi có cột không hoạt động hoặc nằm ngoài tuyến của đợt kiểm tra.
    - `TOWERS_NOT_CONTIGUOUS`: báo rõ khi các cột chọn trộn tuyến hoặc không liền nhau trên cùng một tuyến.
  - Khi `PUT /missions/{id}/towers` lỗi: giữ nguyên form và dải cột, hiện thông báo lỗi rõ, dừng ngay trước `PUT /missions/{id}/draft` và `POST /missions/{id}/dispatch`.
  - Khi `PUT /missions/{id}/towers` thành công nhưng `PUT /missions/{id}/draft` lỗi: giữ nguyên metadata chưa lưu trên form, đồng bộ lại dải cột đã lưu từ BE khi cần, báo rõ dải cột đã lưu nhưng thông tin nháp chưa lưu (không báo thành công toàn bộ và không `Dispatch`); khi người dùng thử lại với dải cột đã khớp dữ liệu đã lưu trên BE, chỉ gửi bước `PUT /missions/{id}/draft` (và `POST /dispatch` nếu đang gửi xác nhận).
  - Khi `POST /pre-mission-assessments`, `GET /missions/{id}/draft`, `GET /missions/{id}`, `PUT /missions/{id}/towers`, `PUT /missions/{id}/draft` trả lỗi `400 TOWER_OUTSIDE_PROJECT_LINE`, `400 TOWERS_NOT_CONTIGUOUS`, `400 SCOPE_REASSESSMENT_REQUIRED`, `400 MISSION_TARGET_REQUIRED`, `403 TOWER_OUTSIDE_REGION_OR_SCOPE`, `409 PROJECT_LINE_REQUIRED`, `409 TOWER_LOCKED_IN_PROJECT`, `409 MISSION_LOCKED_AFTER_DISPATCH`, `409 INVALID_MISSION_STATE`, `401`, `403`, `404`, `500`: giữ nguyên dữ liệu chưa lưu, không báo thành công giả, hiển thị thông báo tiếng Việt rõ ràng.
  - Khi nhiệm vụ không còn ở trạng thái `Draft` (`GET /draft` trả `INVALID_MISSION_STATE`, `GET /missions/{id}` trả `status !== 'Draft'`, hoặc `PUT /towers` trả `409 MISSION_LOCKED_AFTER_DISPATCH` / `INVALID_MISSION_STATE`): khóa không cho sửa dải cột, báo rõ nhiệm vụ đã rời trạng thái bản nháp theo phản hồi BE (chuyển về `/missions/{id}` khi tải `GET /draft` bị `INVALID_MISSION_STATE`, hoặc giữ nguyên màn hình và khóa khi lỗi xảy ra lúc lưu).
  - Quyền: `/pre-mission/new` và `/missions/new` giữ `roleGuard(ROUTE_ROLES.planning)` (`SystemAdmin`, `Manager`); 3 role thực thi bị chặn `/403`; BE kiểm phạm vi vùng trực tiếp (`403`/`404`).

## Contract và quyền (BE `661d265`)

- Route sử dụng (`docs/contracts/api-index.md` & `rbac-matrix.md`):
  - `GET /projects?status=Active`, `GET /projects/{id}`, `GET /towers?regionId=`
  - `POST /pre-mission-assessments`, `GET /pre-mission-assessments/{id}`, `POST /pre-mission-assessments/{id}/re-evaluate`
  - `GET /missions/{id}/draft`, `GET /missions/{id}`, `PUT /missions/{id}/draft`, `PUT /missions/{id}/towers`, `POST /missions/{id}/dispatch`
- Không thêm route BE, không sửa `openapi.json`, không mở lại route đã gỡ ở Slice 1.
- Quyền ghi: chỉ `SystemAdmin` và `Manager` có phạm vi vùng trực tiếp (`rbac-matrix.md`).

## Ngoài phạm vi

- Slice 1 (`FE-REQ-236`, `src/app/features/projects/**`) — giữ nguyên đã duyệt & UAT 5/5.
- `/gis`, BE code, Dispatch/Check-in/AI/Maintenance, refactor ngoài phạm vi.

## Quyết định đã chốt (Human Owner `DUYỆT FROZEN FE-REQ-237`, 2026-12-13)

- **Q1 (Vị trí chỉnh dải cột Mission Draft):** Đặt bộ chọn dải cột liền nhau trực tiếp trong màn sửa Mission Draft hiện hành (`/missions/new?editMissionId=<id>`, `MissionCreate`), đọc dải hiện tại từ `targets[]` của `GET /missions/{id}`, chỉ cho chọn cột hoạt động liền nhau trên một tuyến trong phạm vi MF01, dùng helper thuần chung cho cả MF01 và Mission Draft.
- **Q2 (Thứ tự lưu & xử lý lỗi bán phần):** Khi dải cột thay đổi: `PUT /missions/{id}/towers` → `PUT /missions/{id}/draft` → `POST /missions/{id}/dispatch` (chỉ khi bấm Gửi xác nhận và cả hai bước lưu đã thành công); không đổi dải thì bỏ qua `PUT /towers`. Lỗi `PUT /towers` dừng trước `PUT /draft` và Dispatch; lỗi `PUT /draft` sau khi `PUT /towers` thành công giữ metadata chưa lưu, báo rõ dải cột đã lưu nhưng thông tin nháp chưa lưu, không Dispatch và retry chỉ gửi bước còn thiếu.
- **Q3 (Phạm vi test khóa):** `0` thay đổi với test đã khóa trong `.claude/locked-tests.txt`; chỉ thêm stub `get` (`GET /missions/{id}`) và `confirmTowers` (`PUT /missions/{id}/towers`) trong `setup()` của file chưa khóa `mission-create.spec.ts`, giữ nguyên toàn bộ assertions. Ca mới viết trong các file `*-d40.spec.ts`.
