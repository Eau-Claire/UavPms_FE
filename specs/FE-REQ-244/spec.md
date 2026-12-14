# [FE-REQ-244] Chuẩn hóa Dashboard theo 5 role dùng 100% nguồn dữ liệu thật từ BE

- **Req ID**: `FE-REQ-244`
- **Status**: `FROZEN` (Bu `DUYỆT FROZEN FE-REQ-244` ngày 2026-12-13 · Q-244 Phương án A: giữ `UnifiedDashboardShell` 4 tầng nhất quán cho 5 role)
- **Risk Tier**: `Tier 2 (UI/Business)` · **Priority**: `P1` *(thực hiện sau `FE-REQ-240`)*
- **Owner (BA/PO)**: Human Owner (Bu)
- **Named Approver (Judge / Tech-Security)**: Independent Judge + Human Owner
- **Data Classification**: `Internal`
- **Baseline**: FE `48bf8e6` · BE contract `6c19252` (`= 661d265`)

---

## 1. Problem & Goal (What & Why)

Dashboard (`src/app/features/monitor/pages/dashboard/dashboard.html:1-8`) dùng chung khung 4 tầng (`<app-unified-dashboard-shell>`: Context Header · 4 KPI · 2 Biểu đồ · 1 Card Tab hàng đợi công việc) cho 5 vai trò (`SystemAdmin`, `Manager`, `Inspector`, `Analyst`, `Technician`). Qua kiểm toán từng nguồn BE hiện hành:
1. **`OperationsDashboard` (`SystemAdmin`, `Manager`)**: Biểu đồ 1 đang dùng trường D-34 đã gỡ nên luôn `"—"` (được chuyển sang tiến độ nhiệm vụ theo đợt `Active` tại `FE-REQ-240`).
2. **`InspectorHome` (`Inspector`)**: KPI 4 (`UAV chính có tình trạng tốt`) và Biểu đồ 2 (`Tình trạng UAV chính được giao`) luôn hiển thị `"—"` khi đội UAV có máy khởi tạo mặc định `technicalHealth = "Unknown"` (`UavManagementService.cs:152`) vì `readyState()` (`inspector-home.ts:54-69`) chỉ xử lý `Healthy | Warning | Critical`, hoặc khi ca có nhiệm vụ chưa gán `droneId` (`inspector-home.ts:187`).
3. **`AnalystHome` (`Analyst`)**: `pendingMedia()` (`analyst-home.ts:120-122`) chỉ quét nhiệm vụ `Ready | InProgress`, bỏ sót tư liệu `reviewStatus === 'pending'` của nhiệm vụ đã `Completed` (luồng hậu kiểm `D-17`); biểu đồ mức độ đang giữ cột `Không xác định` dù `isEmergency` BE luôn xác định.
4. **`TechnicianHome` (`Technician`)**: `ticketItem()` (`technician-home.ts:45`) chỉ đọc `ticket.tower?.towerCode`, làm phiếu gắn khoảng cột (`ticket.span?.spanCode`, V3 `D-15`) hiện `"—"`.

---

## 2. Hard Constraints (`HC-xx` — Bất biến, Vi phạm = Fail)

- **HC-01**: Mọi KPI, thanh biểu đồ và hàng đợi phải bắt nguồn 100% từ response BE thật; lỗi HTTP (`401/403/404/5xx`) phải hiện `—` kèm banner `role="alert"` và nút `Thử lại`, không biến lỗi thành `0` (`C-03`).
- **HC-02**: Tuân thủ chặt ma trận quyền 5 role trong `docs/contracts/rbac-matrix.md` §4 (3 role thực thi không gọi `/projects`, `/reports`, `/audit-logs`; `Manager` không gọi `/audit-logs`).

---

## 3. Bảng Ma trận Widget × 5 Role (API · Trường · Rỗng · Lỗi)

| Role | Widget / Vùng | Endpoint nguồn (`api-index.md`) | Trường BE sử dụng | Trạng thái rỗng | Trạng thái lỗi |
|---|---|---|---|---|---|
| `SystemAdmin` / `Manager` | KPI 1: `MF01 sẵn sàng lập nhiệm vụ` | `GET /pre-mission-assessments?status=Ready` (`:142`) | `validUntil`, `plannedEnd`, `plannedStart`, `consumedByMissionId`, `regionId` | `0` | `—` + `Thử lại` |
| `SystemAdmin` / `Manager` | KPI 2: `Nhiệm vụ hôm nay` | `GET /missions` (`:86`), `GET /missions/{id}/assignments` (`:92`) | `status`, `plannedStart`, `plannedEnd`, `allConfirmed`, `assignments` | `0` | `—` + `Thử lại` |
| `SystemAdmin` / `Manager` | KPI 3: `Khiếm khuyết khẩn chưa lập phiếu` | `GET /anomalies/pending` (`:33`), `GET /anomalies?status=Confirmed` (`:28`), `GET /maintenance/tickets` (`:76`) | `isEmergency`, `validationStatus`, `supersededById`, `anomalyId` | `0` | `—` + `Thử lại` |
| `SystemAdmin` / `Manager` | KPI 4: `Phiếu bảo trì quá hạn` | `GET /maintenance/tickets` (`:76`) | `status`, `dueDate` | `0` | `—` + `Thử lại` |
| `SystemAdmin` / `Manager` | Biểu đồ 1: `Tiến độ nhiệm vụ theo đợt đang mở` *(FE-REQ-240)* | `GET /projects?status=Active` (`:69`) | `completedMissionCount`, `eligibleMissionCount`, `missionProgressPercent` | Trống có thông báo | `—` + `Thử lại` |
| `SystemAdmin` / `Manager` | Biểu đồ 2: `Tồn đọng khiếm khuyết và phiếu theo phường / xã` | `/anomalies*`, `/maintenance/tickets`, `/regions` (`:152`), `/users/{id}/geographic-scopes` (`:201`) | `regionId`, `isEmergency`, `dueDate`, `status` | Trống có thông báo | `—` + `Thử lại` |
| `SystemAdmin` / `Manager` | Card Tab 1..3 (+ Tab 4 `Nhật ký quản trị` chỉ `SystemAdmin`) | `/pre-mission-assessments`, `/anomalies*`, `/maintenance/tickets`, `/missions/{id}`, lazy `GET /audit-logs?page=1` (`:34`) | `assessmentCode`, `categoryName`, `ticketCode`, `missionCode`, `checkedInAt`, `actionType` | Thông báo trống theo tab | Banner lỗi tab + `Thử lại` |
| `Inspector` | KPI 1: `Chờ tôi xác nhận` | `GET /missions/my` (`:127`) | `status`, `team[].assignmentRole/status/responseStatus` | `0` | `—` + `Thử lại` |
| `Inspector` | KPI 2: `Nhiệm vụ hôm nay cần bay` | `GET /missions/my` (`:127`), `GET /missions/{id}` (`:88`) | `plannedStart`, `plannedEnd`, `team[].checkedInAt` | `0` | `—` + `Thử lại` |
| `Inspector` | KPI 3: `Đang thực hiện, chưa có tư liệu` | `GET /inspections/mission/{missionId}` (`:66`) | `files.length` trên nhiệm vụ `InProgress` | `0` | `—` + `Thử lại` |
| `Inspector` | KPI 4 & Biểu đồ 2: `UAV chính sẵn sàng bay` / `Tình trạng UAV chính được giao` | `GET /drones/{id}` (`:49`, lọc nhiệm vụ có `droneId`) | `code`, `operationalStatus`, `technicalHealth` (`Healthy\|Warning\|Critical\|Unknown`), `lastTechnicalInspection.validUntil` | `0` (`Trong 0 UAV được giao`) | `—` + `Thử lại` |
| `Inspector` | Biểu đồ 1 & Card Tab 1..3 | `GET /missions/my`, `GET /missions/{id}`, `GET /inspections/mission/{missionId}` | Nhiệm vụ 7 ngày UTC+7, chờ xác nhận, check-in/bay, chưa tư liệu | Thông báo trống | `—` + `Thử lại` |
| `Analyst` | KPI 1..4, Biểu đồ 1..2, Card Tab 1..3 | `GET /missions/my` (`:127`), `GET /anomalies/pending` (`:33`), `GET /anomalies` (`:28`), `GET /inspections/mission/{missionId}` (`:66`, gồm `Ready\|InProgress\|Completed`), `GET /field-reports` (`:62`) | `isEmergency`, `validationStatus`, `reviewStatus`, `categoryName`, `analysisRunId`, `aiSource` | `0` (tỷ lệ AI khi 0 bản ghi → `—`) | `—` + `Thử lại` |
| `Technician` | KPI 1..4, Biểu đồ 1..2, Card Tab 1..3 | `GET /maintenance/tickets/my` (`:84`), `GET /missions/my` (`:127`) | `status`, `priority`, `dueDate`, `reworkCount`, `tower.towerCode`, `span.spanCode` | `0` | `—` + `Thử lại` |

---

## 4. Functional Requirements (Cú pháp EARS)

- **FR-001 [State]**: WHEN `InspectorHome` đọc `UavDetailsDto` từ `GET /drones/{id}`, THE `readyState()` và `readDrones()` SHALL:
  1. Bỏ qua các nhiệm vụ trong ca chưa được gán `droneId` (chỉ kiểm tra những nhiệm vụ có `droneId`; nếu không có nhiệm vụ nào có `droneId` thì trả danh sách rỗng `[]`, hiển thị `0` thay vì `"—"`).
  2. Phân loại tường minh `technicalHealth === 'Unknown'` thành `{ label: 'Chưa kiểm định', tone: 'warning', ready: false }`, không rơi về `'—'` / `null`.
- **FR-002 [State]**: WHEN `AnalystHome` tải danh sách tư liệu chờ thẩm định (`pendingMedia`), THE `AnalystHome` SHALL quét các nhiệm vụ mà Analyst đang được phân công Active ở các trạng thái `Ready`, `InProgress` và `Completed` để không bỏ sót tư liệu `reviewStatus === 'pending'`; đồng thời biểu đồ `Khiếm khuyết chờ thẩm định theo mức độ` chỉ hiển thị nhánh `Không xác định` khi thực sự có bản ghi thiếu dữ liệu phân loại mức độ (`> 0`), bỏ các thanh giả `0` không có nguồn.
- **FR-003 [State]**: WHEN `TechnicianHome` tạo dòng hàng đợi từ phiếu bảo trì (`ticketItem`), THE `TechnicianHome` SHALL đọc ngữ cảnh tài sản theo thứ tự `ticket.tower?.towerCode || ticket.span?.spanCode || '—'`.
- **FR-004 [Error]**: IF bất kỳ nguồn API nào của một widget thất bại (`401/403/404/5xx`), THEN widget phụ thuộc SHALL hiển thị `—` cùng thông báo lỗi và nút `Thử lại`, trong khi các widget dùng nguồn độc lập vẫn hiển thị số liệu thật.

---

## 5. API / RBAC Contract

- Các endpoint ở bảng §3 đều đối chiếu khớp `docs/contracts/api-index.md` và `docs/contracts/rbac-matrix.md` §4 (`Admin`, `Manager`, `Inspector`, `Analyst`, `Technician`).

---

## 6. Out of Scope (Cấm AI tự ý thêm)

- Không thêm endpoint BE mới; không phá vỡ khung `UnifiedDashboardShell` 4 tầng đã chốt ở `FE-REQ-219`.
