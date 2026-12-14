# [FE-REQ-241] Chi tiết nhiệm vụ: đồng bộ URL tab, khối đội ngũ/hạn chót, check-in Confirmed, người duyệt và trạng thái header

- **Req ID**: `FE-REQ-241`
- **Status**: `FROZEN` (Bu `DUYỆT FROZEN FE-REQ-241` ngày 2026-12-13 · Q-241 Phương án 1: tra từ danh mục nhân sự nếu có, không lộ email, thiếu thì `—` và ghi `HANDOFF.md`)
- **Risk Tier**: `Tier 2 (UI/Business)` · **Priority**: `P0`
- **Owner (BA/PO)**: Human Owner (Bu)
- **Named Approver (Judge / Tech-Security)**: Independent Judge + Human Owner
- **Data Classification**: `Internal` (ẩn PII email `C-03`)
- **Baseline**: FE `48bf8e6` · BE contract `6c19252` (`= 661d265`)

---

## 1. Problem & Goal (What & Why)

Góp ý hội đồng 2026-12-13 chỉ ra 5 lỗi trải nghiệm và hợp đồng dữ liệu trên màn Chi tiết nhiệm vụ (`src/app/features/missions/pages/mission-detail/mission-detail.{ts,html}`, `src/app/features/missions/data-access/mission-access.ts`):
- **(A) Lệch URL `?tab=`**: `mission-detail.ts:1311-1313` chỉ đọc `route.snapshot.queryParamMap.get('tab')` một lần; `setTab()` (`:1537-1563`), khởi tạo `:1419`, `closedUploadTabEffect` (`:445`), `resetAndReupload()` (`:2131`) và `uploadSelectedMedia()` (`:2340,2351`) đều không ghi `?tab=` lên URL và không theo dõi `queryParamMap`.
- **(B) Khối Đội ngũ & Hạn chót dư thừa**: `mission-detail.html:249-355` luôn render thanh tiến độ xác nhận + 3 thẻ thành viên ở mọi trạng thái; `operations_MissionDto` (`openapi.json:19416-19607`) không có `allConfirmed` (chỉ endpoint `GET /missions/{id}/assignments` trả). `mission-detail.html:220-245` render nhãn `Hạn chót xác nhận:` cả khi không còn chờ xác nhận (`Confirmed`/`Ready`/`InProgress`/`Completed`) gây trống giá trị.
- **(C) Thiếu tiến độ check-in tại `Confirmed`**: BE không có cờ riêng; cần suy từ `status === 'Confirmed'` và `team[].checkedInAt` (`operations_MissionAssignmentDto`, `openapi.json:19408-19412`) của các `INSPECTOR` đang `Active`.
- **(D) Lộ email ở "Quản lý duyệt"**: `operations_MissionDto` (`openapi.json:19562-19570`) chỉ có `managerId` và `managerEmail`; `missions-api.ts:744-745` và `formatMissionApprover` (`mission-access.ts:581-589`) trả email ra UI khi thiếu họ tên.
- **(E) Kết quả tái hiện trình duyệt trạng thái ở header khi sang tab "Xử lý dữ liệu"** *(đối chiếu trực tiếp trên `http://localhost:5173` nhánh `spec/v3-scope@56b1152` và bản build worktree `origin/main@48bf8e6` trên Chromium `1440×900` / `1280×720`)*:
  1. **Nguyên nhân gốc tại `http://localhost:5173` (`spec/v3-scope@56b1152`)**: `mission-detail.html` bọc span trạng thái và dấu `·` bằng `@if (shownTab() !== 'processing')`, làm DOM xóa hẳn `"Đang thực hiện"` và `"·"` khỏi `.header-title-row` khi bấm sang tab `"Xử lý dữ liệu"` (nhãn độ ưu tiên dịch sang trái); đồng thời xác nhận trên `:5173` tab không ghi `?tab=`, khối `"Hạn chót xác nhận:"` trống giá trị, `"Đội ngũ thực hiện (3/3)"` vẫn hiện đủ 3 thẻ, ô `"Quản lý duyệt"` lộ `<redacted-manager-email>`, và bản đồ chỉ có 3 marker cột không có đường dây.
  2. **Hiện trạng trên `origin/main@48bf8e6` (`D:\UavPms_FEE-worktrees\fe-board-240-244`)**: `@if (shownTab() !== 'processing')` đã được gỡ khỏi `mission-detail.html:31-42`, **nhưng** chưa có regression test khóa chống tái phát, chưa đưa `.app-content.scrollTop` về `0` khi chuyển từ cuối tab `Tải dữ liệu` sang `Xử lý dữ liệu` (làm header cuộn khuất khỏi khung nhìn ở `top = -298px`), span trạng thái chưa có class token cố định `.mission-header-status`, và `src/app/features/missions/pages/_mission-page.scss` (2.071 dòng) là CSS chết 100%.

---

## 2. Hard Constraints (`HC-xx` — Bất biến, Vi phạm = Fail)

- **HC-01**: Tuyệt đối không hiển thị địa chỉ email (chuỗi chứa `@`) ở ô `Quản lý duyệt` hay suy diễn tên từ email (`C-03`, `20-ux-ui-standards.md` §7).
- **HC-02**: Trạng thái ở header chỉ dùng chữ màu ngữ nghĩa đậm (không pill/viền/nền hộp, `Completed` = `Hoàn thành`, thiếu = `—`).
- **HC-03**: Tương thích ngược với mock `ActivatedRoute` chỉ có `snapshot` trong các test khóa hiện hành (`mission-detail-218.spec.ts`, `mission-detail-219.spec.ts`).

---

## 3. Functional Requirements (Cú pháp EARS)

- **FR-001 [Event]**: WHEN tab của `MissionDetail` thay đổi qua thao tác người dùng (`setTab`), khởi tạo sau khi tải mission (`:1419`), `closedUploadTabEffect` (`:445`), `resetAndReupload()` (`:2131`) hoặc `uploadSelectedMedia()` (`:2340,2351`), THE `MissionDetail` SHALL đồng bộ query param `?tab=<activeTab>` bằng `Router.navigate([], { relativeTo: this.route, queryParams: { tab }, queryParamsHandling: 'merge', replaceUrl: true })`, đồng thời lắng nghe `this.route.queryParamMap?.pipe(...)` để cập nhật `activeTab` qua `allowedTab()`.
- **FR-002 [State]**:
  - WHILE `mission.status` là `PendingAcceptance` hoặc `Postponed`, THE `MissionDetail` SHALL hiển thị đầy đủ khối Đội ngũ thực hiện (tiến độ xác nhận, thanh tiến độ và thẻ thành viên).
  - WHILE `mission.status` là `Confirmed`, THE `MissionDetail` SHALL ẩn thanh tiến độ xác nhận và lưới thẻ thành viên, thay bằng 1 dòng gọn `Đội ngũ: <accepted>/<total> đã xác nhận` kèm dòng trạng thái `Chờ Inspector check-in (<checkedIn>/<inspectorTotal> đã check-in)` tính theo `checkedInAt` của phân công `INSPECTOR` `Active`.
  - WHILE `mission.status` thuộc các trạng thái còn lại (`Draft`, `Ready`, `InProgress`, `Suspended`, `Completed`, `Cancelled`), THE `MissionDetail` SHALL chỉ hiển thị 1 dòng gọn `Đội ngũ: <accepted>/<total> đã xác nhận` (hoặc `Đội ngũ: —` nếu chưa có danh sách phân công), không đọc/suy diễn `allConfirmed` từ `MissionDto`.
- **FR-003 [State]**: WHILE `mission.status` khác `PendingAcceptance`, THE `MissionDetail` SHALL không render mục `Hạn chót xác nhận:`.
- **FR-004 [State]**: WHEN tính tên `Quản lý duyệt` (`formatMissionApprover` tại `mission-access.ts:581-589`, `approverManagerDisplay` tại `mission-detail.ts:852-855`, `approverDisplay` tại `mission-inspector.ts:164-167`), THE FE SHALL chỉ trả họ tên thật không chứa `@` (từ `createdByFullName` hoặc đối chiếu `managerId` trong `availableUsers()` nếu có); IF chỉ có `managerEmail` hoặc rỗng, THEN trả `""` để UI hiển thị `—` (kèm ghi chú `HANDOFF.md` theo quyết định `Q-241` của Bu).
- **FR-005 [Event]**: WHEN chuyển tab trên `MissionDetail` (đặc biệt sang `Xử lý dữ liệu`), THE `MissionDetail` SHALL đưa container cuộn `.app-content` về đầu trang (`scrollTop = 0`) để `.mission-live-header` hiển thị ngay trong viewport, áp dụng class `.mission-header-status` (`font-size: 14px; font-weight: 600; white-space: nowrap;`) dùng token màu `--color-status-*` cho trạng thái ở `.header-title-row`, và xóa file CSS chết `src/app/features/missions/pages/_mission-page.scss`.

---

## 4. API / RBAC Contract

- **Endpoints (`docs/contracts/api-index.md` & `docs/contracts/openapi.json`)**:
  - `GET /api/v1/missions/{id}` (`api-index.md:88`, `openapi.json:6601`) → `operations_MissionDto` (`openapi.json:19416-19607`: `managerId` `:19562`, `managerEmail` `:19567`, `confirmationDeadline` `:19587`, `team` `:19547`), `operations_MissionAssignmentDto` (`openapi.json:19381-19415`: `checkedInAt` `:19408`).
  - `GET /api/v1/missions/{id}/assignments` (`api-index.md:92`).
- **RBAC (`docs/contracts/rbac-matrix.md:14, 165, 169`)**: `SystemAdmin`, `Manager` (vùng trực tiếp), `Inspector`/`Analyst`/`Technician` (vùng hoặc assignment Active).

---

## 5. Out of Scope (Cấm AI tự ý thêm)

- Không thay đổi schema BE `MissionDto` tại repo FE (nếu Bu chọn xin `managerFullName` thì chỉ ghi `HANDOFF.md`).
- Không đổi logic nhận nhiệm vụ / hoãn / check-in / complete đã khóa ở `FE-REQ-220..223, 238`.
