# [FE-REQ-215-ux-pilot-projects] Thử nghiệm quy chuẩn UX/UI kỹ thuật EVN / PMIS trên trang Chi tiết và Tạo/Sửa Đợt kiểm tra

- **Req ID**: `FE-REQ-215-ux-pilot-projects`
- **Status**: `FROZEN (Human Owner Approved 2026-12-09)`
- **Risk Tier**: `Tier 2 (UI / UX Pilot)`
- **Owner**: Human Owner
- **Named Approver**: Independent Judge + Human Owner
- **Data Classification**: Sensitive (thông tin đợt kiểm tra, tọa độ GIS phạm vi tuyến)
- **Liên quan**: Kế thừa FE-REQ-211 và FE-REQ-214; không đổi REST/DB contract.

## 1. Mục tiêu

Thử nghiệm bộ quy chuẩn UX/UI kỹ thuật EVN / PMIS trên đúng 2 trang mẫu (`/projects/:id` và `/projects/new` + `/projects/:id/edit`) để Human Owner duyệt trực quan trước khi chốt thành rule áp cho toàn hệ thống. Giữ nguyên 100% nghiệp vụ, thuật ngữ EVN, luồng xử lý lỗi và phạm vi sửa chỉ giới hạn trong `project-detail/` và `project-form/`.

## 2. Hard Constraints

- **HC-01 (Phạm vi chỉnh sửa)**: Chỉ sửa code trong `src/app/features/projects/pages/project-detail/` và `src/app/features/projects/pages/project-form/`. Không sửa global styles (`src/styles.scss`, `src/styles/_detail-page.scss`), `src/app/shared/gis/local-gis.ts`, `docs/UI_DESIGN_TOKENS.md`, hoặc `project-form.spec.ts`.
- **HC-02 (Bundle & Font local)**: Không thêm CDN font ngoài; không làm initial bundle vượt `900 kB`; dùng stack monospace nội bộ `ui-monospace, 'Cascadia Mono', 'SFMono-Regular', Consolas, monospace` kết hợp `font-variant-numeric: tabular-nums` cho mã kỹ thuật, ngày tháng, số liệu.
- **HC-03 (Thuật ngữ EVN & Zero Error Swallowing)**: Giữ 100% thuật ngữ (`Đợt kiểm tra`, `Đường dây`, `Vị trí cột`, `Nhiệm vụ bay`, `Cột chờ bay bù`, `Khiếm khuyết`); giữ nguyên xử lý lỗi 401/403/404/409/5xx, `—` khi thiếu field, không nuốt lỗi.
- **HC-04 (Local-only GIS & WCAG 2.2 AA)**: Bản đồ giữ `local-gis.ts` PMTiles + schematic fallback; keyboard navigation, focus visible (`outline: 2px solid #164397`), tương phản viền input ≥ 3:1 (`#788699`), label rõ ràng, thứ tự Tab khớp thứ tự hiển thị.

## 3. Functional Requirements

- **FR-001 [Layout/Detail]**: WHILE hiển thị `/projects/:id`, THE `ProjectDetail` SHALL áp dụng nền vùng làm việc `#F4F6F9`, `max-width: 1600px`, Card phẳng nền `#FFFFFF`, viền `1px solid #CBD5E1`, `border-radius: 4px`, `box-shadow: none`.
- **FR-002 [Header/Detail]**: WHILE hiển thị header `/projects/:id`, THE `ProjectDetail` SHALL hiển thị H1 `20px` Bold `#0F172A` kèm Status Tag `24px` (nền nhạt + viền `1px` + chấm tròn `6px` bên trái, `cursor: default`) cạnh tiêu đề; cụm nút bên phải tách `Hủy đợt kiểm tra` dạng Danger Outline (`#B91C1C`, viền `#DC2626`) bằng vạch ngăn dọc `1px solid #CBD5E1`, đặt tối đa 1 nút Primary (`#164397`) ngoài cùng bên phải (theo Q1).
- **FR-003 [Metadata/Detail]**: WHILE hiển thị Metadata Summary Card trên `/projects/:id`, THE `ProjectDetail` SHALL dùng lưới 4 cột (`repeat(4, minmax(0, 1fr))`, 2 cột dưới `1024px`) cho `Mã đợt kiểm tra`, `Tên đợt kiểm tra`, `Khu vực`, `Quản lý`, `Ngày bắt đầu`, `Ngày kết thúc dự kiến`, `Ngày kết thúc thực tế` (đọc từ `closedAt`, hiện `—` nếu `null`), `Tiến độ kiểm tra`, `Nhiệm vụ đang mở`; và tách `Mô tả` (cùng `Lý do đóng sớm` nếu có) xuống hàng full-width (`grid-column: 1 / -1`) cuối Card có `border-top: 1px solid #E2E8F0`, nội dung `max-width: 75ch`, `line-height: 1.5`.
- **FR-004 [Tables/Detail]**: WHILE hiển thị 3 bảng (`Phạm vi cột`, `Nhiệm vụ thuộc đợt kiểm tra`, `Cột chờ bay bù`), THE `ProjectDetail` SHALL dùng tiêu đề cột Sentence case `13px` SemiBold `#475569` nền `#F1F5F9` cao `40px`; dòng `td` cao `44px`, viền ngang `1px solid #D5DCE6`, zebra `#F8FAFC`, hover `#EDF2FA`, không kẻ dọc; căn trái văn bản/mã/ngày và căn phải `Thứ tự`/`Thao tác` (`th` trùng `td`); `Mã cột` và `Mã nhiệm vụ` dùng `<a [routerLink]>` màu `#164397` `hover:underline` monospace `13px`; khóa cột bằng `table-layout: fixed` + `<colgroup>` + `scrollbar-gutter: stable`; bảng `Cột chờ bay bù` có `min-height: 260px` và luôn hiển thị thanh phân trang `44px` ở đáy.
- **FR-005 [Layout/Form]**: WHILE hiển thị `/projects/new` hoặc `/projects/:id/edit`, THE `ProjectForm` SHALL dùng nền `#F4F6F9`, `max-width: 1600px`, Card phẳng `#FFFFFF` viền `1px solid #CBD5E1` `border-radius: 4px`, lưới 2 cột tỷ lệ `7 : 5` trên Desktop `1280px+`, bản đồ bên phải `position: sticky; top: 20px` và bật `cooperativeGestures` kèm thông báo tiếng Việt cục bộ trong `project-form` (theo Q3).
- **FR-006 [Controls/Form]**: WHILE hiển thị các trường nhập trên `ProjectForm`, THE controls SHALL cao `40px`, `border-radius: 4px`, viền `#788699`, focus `outline: 2px solid #164397`, lỗi viền `#DC2626` + chữ `#B91C1C`, nhãn `13px` Medium `#475569` Sentence case; danh sách checkbox Đường dây có viền `1px solid #CBD5E1`, `max-height: 240px; overflow-y: auto; scrollbar-gutter: stable`, mỗi dòng cao `36px`.
- **FR-007 [ActiveLock/Form]**: WHILE chỉnh sửa đợt `Active` (`Đang triển khai`), THE `ProjectForm` SHALL hiển thị banner thông tin 1 dòng đầu Form (nền `#EBF2FC`, viền `#9BB9E8`, chữ `#164397`) giải thích phạm vi được phép sửa (`Ngày kết thúc dự kiến`, bổ sung Đường dây mới, `Mô tả`); giữ `FormControl.disable()` (theo Q2) với style khóa sắc nét (nền `#F1F5F9`, viền `1px solid #CBD5E1`, chữ `#1E293B`, `opacity: 1`) kèm icon/nhãn ổ khóa cho `Mã đợt kiểm tra`, `Khu vực`, `Ngày bắt đầu` và nhãn `Đã chốt` cho các Đường dây đã lưu.
- **FR-008 [Footer/Form]**: WHILE hiển thị đáy Form trên `ProjectForm`, THE footer SHALL đặt nút `Hủy bỏ` (Secondary) bên trái và nút `Tạo đợt kiểm tra` / `Lưu thay đổi` (Primary `#164397`) ngoài cùng bên phải.

## 4. Quyết định đã duyệt (Human Owner 2026-12-09)

- **Q1**: Cho phép cập nhật duy nhất assertion thứ tự nút ở `project-detail.spec.ts:94` sang `['Hủy đợt kiểm tra', 'Chỉnh sửa', 'Kích hoạt']` để Primary nằm ngoài cùng bên phải và khớp Tab order WCAG 2.2 AA; ghi chú supersede vào `.claude/locked-tests.txt`.
- **Q2**: Giữ `FormControl.disable()` (không sửa `project-form.spec.ts:386`), áp style khóa nghiệp vụ sắc nét (`#F1F5F9`, viền `#CBD5E1`, chữ `#1E293B`, `opacity: 1`) + icon ổ khóa + nhãn `Đã chốt`.
- **Q3**: Bật `cooperativeGestures` + thông báo tiếng Việt cục bộ ngay trong `project-form`, không sửa `src/app/shared/gis/local-gis.ts`.
- **Q4**: Áp Status Tag `24px` cục bộ trong `project-detail.scss` cho bản pilot, chưa sửa `docs/UI_DESIGN_TOKENS.md`.

## 5. Out of Scope

- Không sửa bất kỳ trang, component dùng chung, global SCSS, BE contract, hay tài liệu `UI_DESIGN_TOKENS.md` nào ngoài `project-detail/`, `project-form/`, `specs/`, và `.claude/locked-tests.txt`.

## 6. Tinh chỉnh trực quan vòng 2 (Human Owner Approved 2026-12-09)

- **V2-01 (`/projects/:id/edit`)**: Bỏ hẳn nhãn/icon `"Đã khóa"` và nhãn `"Đã chốt"` trên các trường/đường dây khóa khi `Active`; chỉ giữ style ô khóa sạch (`#F1F5F9`, chữ `#1E293B`). Giữ nguyên toàn bộ phần còn lại của `/projects/new`.
- **V2-02 (`/projects/:id` Header & Status)**: Đổi H1 hiển thị `Tên đợt kiểm tra` (`data.project.name || data.project.projectCode`); Breadcrumb giữ `projectCode`; trạng thái cạnh H1 bỏ khung viền, nền hộp và chấm tròn, chỉ dùng chữ màu ngữ nghĩa đậm theo `UI_DESIGN_TOKENS.md §7`; bỏ vạch ngăn dọc giữa `Hủy đợt kiểm tra` và `Chỉnh sửa`.
- **V2-03 (`/projects/:id` Metadata Card)**: Bỏ ô `Tên đợt kiểm tra`, còn đúng 8 ô (2 hàng × 4 cột: Hàng 1 `Mã đợt kiểm tra`, `Khu vực`, `Quản lý`, `Tiến độ kiểm tra`; Hàng 2 `Ngày bắt đầu`, `Ngày kết thúc dự kiến`, `Ngày kết thúc thực tế`, `Nhiệm vụ đang mở`). Khối `Mô tả` (và `Lý do đóng sớm` nếu có) đi 100% chiều rộng Card, bỏ `border-top` và `max-width: 75ch`, dùng `gap` đồng đều với lưới trên.
- **V2-04 (`/projects/:id` 3-Tab Table + Toolbar + Pagination)**: Gom 3 bảng thành 1 khối 3 Tab ngang (`Phạm vi cột (N)` | `Nhiệm vụ thuộc đợt kiểm tra (M)` | `Cột chờ bay bù (K)`), mặc định mở Tab 1, chỉ render bảng của tab đang chọn; `pageSize = 10` cho cả 3 tab (Tab 1 & Tab 2 phân trang client-side; Tab 3 `makeupPageSize = 10` server-side), giữ `min-height` ổn định và thanh phân trang `44px`; Tab 1 có thanh công cụ 1 hàng (tìm mã cột/đường dây, lọc `Tất cả / Chưa kiểm tra / Đã kiểm tra`, sắp xếp Đường dây / Thứ tự); Tab 2 có ô tìm theo mã/tiêu đề nhiệm vụ; Tab 3 có ô tìm mã cột/đường dây/nhiệm vụ và sắp xếp Đường dây / Thứ tự trên trang dữ liệu đang tải.
