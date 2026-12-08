# [FE-REQ-207-gis-anchor] Bản đồ GIS lưới điện — bản chốt theo mockup Human Owner

- **Req ID**: `FE-REQ-207-gis-anchor`
- **Status**: `FROZEN — Human Owner Approved 2026-12-07 qua Control Tower` (FR-001..FR-033)
- **Amendment G17**: `FROZEN — Approved 2026-12-07 qua Control Tower` (FR-034..FR-039, base `de7d057`).
- **Risk Tier**: `Tier 1 (GIS)`
- **Owner (BA/PO)**: Human Owner
- **Named Approver (Judge)**: phiên JUDGE độc lập + Human Owner (GIS là vùng cần Human duyệt)
- **Data Classification**: `Sensitive` (tọa độ GIS, lỗi)
- **Nguồn**: prompt "BẢN CHỐT CUỐI" + "BỔ SUNG BẢN CHỐT" (mục A–L) Human Owner 2026-12-07; vòng G10–G16 sau khi Human Owner bấm thử 2026-12-07; mockup `C:\Users\ACER\control-tower\mockup-gis\index.html` (chỉ lấy bố cục + tương tác; nền bản đồ và mã màu trong mockup là tạm); contract BE `BE-REQ-207` @`37d18c2` (HANDOFF D-19, D-20).
- **Supersede**:
  - Bản FROZEN trước của REQ này: FR-008 (ngưỡng zoom), FR-009 (`shortRegionLabel`/`MAX_LABEL_CHARS`), FR-011..FR-014 (drawer thẻ chi tiết, breadcrumb, tab `Đang mở`/`Lịch sử`, `GET /towers/{id}/history` trên bản đồ), FR-015 (ô `Tuyến`, nhãn tách dòng), FR-016 (nút `Chỉ hiện tài sản có lỗi`), FR-017 (tìm kiếm), FR-018 (chú giải bật/tắt), HC-01 (cấm `addImage`), HC-04 (3 mức vàng/cam/đỏ), HC-06 (`Thấp`/`Trung bình`/`Cao`).
  - Góp ý lẻ G1–G9 cùng ngày (giữ phần đúng, sửa phần trái theo bản này; xem §8).
  - `FE-REQ-206-gis-ux`: FR-005 (bảng 8 màu theo tuyến), FR-007 (3 mức), FR-009 (chú giải), thanh công cụ `Cột điện`/`Chú giải`/`Căn giữa`. Giữ FR-001, FR-002 (badge ngoài vùng phủ), FR-006 (độ rộng nội suy), FR-010 (bản đồ nhỏ mission/assessment), FR-011 (lỗi tải khu vực).
  - Amendment G10–G16: FR-027/FR-028 thay nội dung + action của FR-014; FR-029 đổi thứ tự/mặc định của FR-017; FR-031 thay camera tức thời trong FR-011/FR-013/FR-016/FR-019/FR-021; FR-032 thay cột `Bấm đúp` của FR-013; FR-033 mở rộng FR-019 bằng history state.

---

## 1. Problem & Goal

- Bản đồ cũ: tiêu đề + card bao làm hẹp bản đồ, footer đè bản đồ, chú giải phải bật mới thấy, drawer chi tiết lớn che bản đồ, 3 mức lỗi trong khi dữ liệu thật chỉ có severity `3.0` và `4.5`, mỗi tuyến 1 màu khó đọc, mã thực thể là chữ chết.
- Mục tiêu: bản đồ chiếm toàn bộ vùng nội dung; nhìn **màu ký hiệu** biết chỗ có lỗi; đi xuống theo cấp **Tỉnh → Phường → Tuyến → Cột**; bảng trái liệt kê **điểm nóng trong khung nhìn**; bấm đối tượng → **popover gọn** có liên kết sang trang chi tiết; mọi mã thực thể là **liên kết theo quyền**.

---

## 2. Hard Constraints

- **HC-01** (`C-01`): Mọi bản đồ qua `src/app/shared/gis/local-gis.ts` (PMTiles local + glyph local). Không tile/glyph/sprite/URL ngoài. `addImage` **chỉ** cho ảnh nút Tỉnh/Phường và thẻ số lộ, sinh bằng code (mảng RGBA), không URL (Human Owner duyệt). Cấm icon lỗi, cluster, vòng nhấp nháy.
- **HC-02** (`C-03`): Không log tọa độ/payload GIS. Không bịa dữ liệu: thiếu tên/mã/ngày/chiều dài/trạng thái → `—`; không `N/A`; thiếu `anchor*` không tự tính; không bịa trạng thái phiếu bảo trì (chưa có ở BE, chờ `BE-REQ-210`).
- **HC-03** (`C-06`): Hàm thuần có test trong `src/app/shared/gis/gis-style.ts` (màu, mức, tầng zoom, viết tắt, số lộ, ảnh ký hiệu) và `src/app/features/gis/data-access/gis-hierarchy.ts` (gộp cấp, điểm giữa tuyến, điểm nóng, tìm kiếm, view ban đầu). Hằng số có tên (`GIS_ZOOM_BANDS`, `GIS_EMERGENCY_SEVERITY`, …). Tối đa 2 cấp lồng.
- **HC-04 — Màu**: Đỏ/cam **chỉ** cho lỗi mở. Không có lỗi mở → ký hiệu trung tính (tím/primary/trắng). Lỗi đã đóng không tô màu. Màu lấy từ token `src/styles.scss`, giá trị lặp trong `gis-style.ts` (MapLibre không đọc biến CSS); không định nghĩa màu cục bộ trong component.
- **HC-05** (`C-02`): Không lọc quyền ở FE ngoài việc ẩn liên kết theo `ROUTE_ROLES`/`canAccess` hiện có; dữ liệu = đúng `GET /gis/infrastructure` + `GET /regions` theo phạm vi user. Lỗi `401/403/5xx` hiện thông báo, không thành danh sách rỗng.
- **HC-06** (WCAG 2.2 AA): thanh công cụ, chip, bảng trái, tab, popover, nút zoom có nhãn/`aria-label`, dùng được bằng bàn phím, focus nhìn thấy; popover `role="dialog"` đóng được bằng `Esc`. Mức lỗi luôn kèm chữ (`Cần theo dõi`/`Khẩn cấp`). Không hiệu ứng nhấp nháy.
- **HC-07 — Icon hạn chế**: Không emoji, không icon trang trí (ô tìm kiếm không kính lúp; `Toàn bộ` không icon). Chỉ dùng ký hiệu khi không có chữ thay được: đóng popover, thu gọn/mở bảng trái, `+`/`−` zoom — bằng `nz-icon` đã đăng ký (`close`, `left`, `right`, `plus`, `minus`) như phần còn lại của app, có `aria-label`. Không thêm thư viện icon.
- **HC-08 — Trạng thái là chữ màu** (`UI_DESIGN_TOKENS.md` §7): mọi chữ trạng thái/mức lỗi ngoài bản đồ (đầu bảng trái, mức trong popover, dòng Điểm nóng, tooltip) là chữ màu ngữ nghĩa `font-weight: 600`, không nền/viền/padding. Ngoại lệ có nền màu duy nhất: ký hiệu **trên bản đồ** và ô màu trong thanh chú giải.
- **HC-09 — Trạng thái URL không lộ tọa độ** (`C-03`): URL, log và test artifact không chứa `lat`/`lng` hay tọa độ GIS thô. URL chỉ giữ trạng thái không nhạy cảm (`z`, `sel`, `tab` và deep-link hiện có); tâm camera chính xác của từng history entry nằm trong `history.state`, không thêm service và không gửi ra ngoài.

---

## 3. Functional Requirements

### 3.1 Trạng thái tài sản (giữ, đổi sang 2 mức)

- **FR-001 [State] Lỗi mở**: Lỗi **mở** khi trạng thái (sau ghi đè thẩm định cục bộ `AnomalyHistoryService`) khác `Resolved`, `Rejected`, `Dismissed`. Chỉ lỗi mở tô màu và được đếm.
- **FR-002 [State] 2 mức lỗi**: `severityLevel(severity)` trả `'none' | 'watch' | 'emergency'`: `severity ≥ GIS_EMERGENCY_SEVERITY (= 4, khớp BE DetectedAnomaly.IsEmergencySeverity)` → `emergency` (`Khẩn cấp`); `> 0` → `watch` (`Cần theo dõi`); thiếu/0 → `none`. Không còn `Thấp`/`Trung bình`/`Cao`, không còn màu vàng.
- **FR-003 [State] Mức tài sản**: Cột = mức cao nhất các lỗi mở `targetAssetType = Tower` của cột. Khoảng cột = `spans[].maxSeverity` khi `openAnomalyCount > 0`. Tuyến/Phường/Tỉnh = mức cao nhất của cột + khoảng cột bên trong. Không có → `null`. Quy tắc gộp cấp giữ Q2/Q3 (§7 cũ, chép ở §6).

### 3.2 Bố cục trang `/gis` (mục A)

- **FR-004 [State] Toàn màn hình**: Trang `/gis` không có tiêu đề lớn, breadcrumb lớn, card bao bản đồ và **không có footer ứng dụng** (shell ẩn footer trên route `/gis`). Bố cục flex cột: thanh công cụ → thân (bảng trái + bản đồ) chiếm toàn bộ chiều cao còn lại; không dùng `calc(100vh - Npx)`.
- **FR-005 [State] Thanh công cụ 1 hàng** (~52px, nền `--color-surface-panel`, viền dưới `--color-border-default`, xuống dòng khi hẹp), theo thứ tự: ô tìm kiếm · ô `Tỉnh: …` · `›` · ô `Phường: …` · nhóm chip mức lỗi · (đẩy phải) nút `Toàn bộ`.
  - Ô nhập/ô chọn: nền trắng, viền 1px `--color-border-default`, cao 38px, bo `--radius-md`; tên ô nằm trong giá trị (`Tỉnh: Tất cả`, `Tỉnh: TP. Hồ Chí Minh`), không có dòng nhãn riêng; có `aria-label` (`Tỉnh/Thành`, `Phường/Xã`).
  - Không còn ô `Tuyến` (Q-D) và nút `Chỉ hiện tài sản có lỗi`.
  - `Toàn bộ`: nút viền `--color-brand-primary`, chỉ chữ; xóa lọc Tỉnh/Phường/chip + tải lại toàn phạm vi + fitBounds mọi cột.
- **FR-006 [State] Bảng trái "Trong khung nhìn"**: rộng 320–340px; nút thu gọn (`nz-icon left`, `aria-label="Thu gọn bảng"`) và mở lại; trạng thái thu gọn lưu `localStorage` (khóa `uavpms.gis.panelCollapsed`) và khôi phục khi vào lại. Khi thu gọn, trên bản đồ có nút `Điểm nóng (N)` (N = số lỗi Khẩn cấp đang đếm ở FR-014) mở lại bảng.
- **FR-007 [State] Trong khung bản đồ**: góc trên-trái = thẻ thống kê `Cột N · Sự cố N · Cảnh báo N` (giữ chỉ số cũ; `Cảnh báo` là chữ màu nguy hiểm khi > 0); góc trên-phải = nút `+`/`−` (`aria-label` `Phóng to`/`Thu nhỏ`); giữa-dưới = dòng gợi ý theo tầng (FR-009); đáy = thanh chú giải cố định (FR-020). Popover và tooltip nằm trong khung bản đồ.
- **FR-008 [State] Bỏ**: nút `Chú giải`, `Cột điện`, `Căn giữa`; panel danh sách cột; drawer chi tiết bên phải; breadcrumb thẻ; tab `Lịch sử` và lời gọi `GET /towers/{id}/history` trên bản đồ (lịch sử lỗi chỉ ở trang chi tiết); popup MapLibre.

### 3.3 Tầng zoom & nền bản đồ (mục C)

- **FR-009 [State] 4 tầng** — hằng `GIS_ZOOM_BANDS = { provinceMax: 9, wardMax: 12, lineMax: 14 }`, khoảng nửa mở, layer `minzoom`/`maxzoom` + GeoJSON tính sẵn:

  | Tầng | Zoom | Vẽ | Gợi ý (giữa-dưới) |
  |---|---|---|---|
  | Tỉnh/Thành | `< 9` | 1 nút/tỉnh (viết tắt) tại tâm các cột của tỉnh; không dây, không cột | `Đang xem theo tỉnh/thành — bấm nút tỉnh để xem phường` |
  | Phường/Xã | `9 – < 12` | 1 nút/phường (viết tắt); dây mảnh mờ (1.5px, opacity 0.35) làm nền định hướng; không cột | `Đang xem theo phường — bấm nút phường để xem tuyến` |
  | Tuyến | `12 – < 14` | Dây rõ + chấm cột nhỏ (cột lỗi to hơn) + thẻ số lộ ở điểm giữa tuyến; không nhãn VT | `Đang xem tuyến — bấm thẻ số lộ để xem thông tin` |
  | Cột | `≥ 14` | Cột + dây rõ + nhãn `VT01…` (né chồng, cột lỗi ưu tiên giữ nhãn bằng `symbol-sort-key`) | `Đang xem cột — bấm cột hoặc dây để xem lỗi` |

  Không vẽ ranh giới hành chính. Nút Tỉnh/Phường và thẻ số lộ là `symbol` né chồng (`icon/text-allow-overlap: false`, `symbol-sort-key` ưu tiên lỗi nặng); phần tử bị ẩn vẫn có trong bảng trái (tab `Khu vực & tuyến`) và tìm kiếm.
- **FR-010 [State] Giới hạn & nền**: `maxBounds` = `EVNSPC_COVERAGE_BOUNDS` (vùng phủ PMTiles). Nền `/gis` dùng biến thể **nhạt** của style local (tông xám nhạt; giữ đường chính, sông, tên phường; ẩn POI/đường nhỏ) bằng tùy chọn trong `local-gis.ts`; bản đồ mission/assessment giữ style cũ. Nút đổi nền `Chi tiết / Đơn giản` → BACKLOG.
- **FR-011 [Event] View ban đầu**: WHEN vào `/gis` không có deep link (FR-019), THE FE SHALL `pickInitialProvince(provinces)` = tỉnh có **nhiều lỗi mở Khẩn cấp nhất**; hòa → nhiều cột hơn; hòa → theo tên (`localeCompare 'vi'`); rồi fitBounds các cột của tỉnh đó (rơi vào tầng Phường). Không có tỉnh có cột → giữ tâm/zoom mặc định. `Toàn bộ` mới về toàn vùng.

### 3.4 Ký hiệu & màu (mục D)

- **FR-012 [State] Bảng màu** (token mới `--color-gis-*` trong `src/styles.scss`, lặp trong `gis-style.ts`):

  | Thành phần | Quy cách |
  |---|---|
  | Dây bình thường (mọi tuyến) | `--color-gis-line` `#7c3aed`; tầng Tuyến/Cột rộng `z12:2 → z15:3.5`; tầng Phường 1.5px opacity 0.35 |
  | Dây có lỗi | Cần theo dõi: `--color-gis-watch` `#ea580c`, rộng ×1.6; Khẩn cấp: `--color-gis-emergency` `#b91c1c`, rộng ×2 |
  | Cột bình thường | nền trắng, viền `#7c3aed` |
  | Cột Cần theo dõi | nền `#ea580c`, viền tối `--color-gis-symbol-outline` `#1e293b` 1.5px, to hơn cột thường |
  | Cột Khẩn cấp | hình bia: nền `#b91c1c` + vòng trắng + viền ngoài tối `#1e293b`; to nhất |
  | Nút Tỉnh | đường kính ~42px, nền `--color-brand-primary` `#1d4f91`, chữ trắng đậm, viền trắng 2px; có lỗi → vòng ngoài 4px màu mức |
  | Nút Phường | đường kính ~34px, nền trắng, viền 2px `--color-brand-primary`, chữ `--color-brand-primary` đậm; có lỗi → viền màu mức |
  | Thẻ số lộ | chữ nhật bo 5px ~40×20, nền trắng, viền `#7c3aed`, chữ `--color-brand-primary-strong` đậm; có lỗi → viền màu mức; không xoay theo dây |
  | Hover / đang chọn | quầng sáng `--color-brand-primary` opacity ~0.35, nét rộng, **dưới** dây/cột (không dùng vàng) |
  | Chữ trạng thái ngoài bản đồ (HC-08) | Khẩn cấp `#b91c1c`, Cần theo dõi `#b45309` (`--color-gis-watch-text`), thẩm định theo §7 (`Pending` thông tin `#1d4ed8`, …) |

  Ảnh nút Tỉnh/Phường/thẻ số lộ: 3 loại × 3 trạng thái (`none`/`watch`/`emergency`) = 9 ảnh RGBA sinh bằng code (`buildGisSymbolImages()`), layer chọn ảnh theo thuộc tính `icon` của feature. Font: `var(--font-sans)` cho UI, glyph local cho chữ trên bản đồ.

### 3.5 Tương tác (mục E)

- **FR-013 [Event] Bảng tương tác chuẩn**:

  | Đối tượng | Rê chuột (tooltip 1 dòng, chỉ chữ) | Bấm | Bấm đúp |
  |---|---|---|---|
  | Nút Tỉnh | `<tên đầy đủ> · N khẩn cấp · M cần theo dõi` (không lỗi: `<tên> · Không có lỗi mở`) | fitBounds cột của tỉnh → tầng Phường; ô Tỉnh cập nhật | không zoom mặc định |
  | Nút Phường | như trên | fitBounds cột của phường → tầng Tuyến; ô Phường cập nhật | không zoom mặc định |
  | Tuyến / thẻ số lộ | quầng sáng cả tuyến + `<mã> · <tên> · N cột` | popover Tuyến | fitBounds tuyến |
  | Khoảng cột | quầng sáng đoạn + `VTxx–VTyy · <mức> · <tên lỗi>` | popover Khoảng cột | zoom gần (≥ 15) |
  | Cột | quầng sáng + `VTxx · <mã tuyến> · <mức>` | popover Cột | zoom gần (≥ 15) |

  `N`/`M` đếm **lỗi mở** theo mức. Tooltip không có nút/link. Bấm đúp mặc định của MapLibre tắt trên các đối tượng này.
- **FR-014 [State] Popover** (~300px, neo tại đối tượng, trong khung bản đồ, `role="dialog"`, nút đóng `nz-icon close` + `Esc`; tối đa 4 dòng nội dung + hàng nút; chỉ 1 popover tại một thời điểm):
  - **Cột**: tiêu đề `Cột VT04 · LN-110-HCM-171` (mã là entity-link); `<Phường> · <loại cột>`; mức (chữ màu) + tên lỗi nặng nhất; `Xử lý: <trạng thái thẩm định>`; `Chi tiết lỗi` cho tối đa 3 lỗi mở (→ `/ai-review/:id`), > 3 → `và N lỗi khác` (→ trang cột); nút `Xem chi tiết cột` → `/towers/:id`.
  - **Khoảng cột**: `Khoảng cột VT02–VT03`; `<mã tuyến> · dài <m> m`; mức + tên lỗi; `Xử lý: …`; `Chi tiết lỗi` như Cột; nút `Xem chi tiết tuyến` → `/lines/:lineId?span=:spanId`.
  - **Tuyến**: `<mã> · <tên>`; `N cột · <tổng chiều dài>`; `N khẩn cấp · M cần theo dõi` (hoặc `Không có lỗi đang mở`); phường đi qua; nút `Zoom vừa tuyến` + `Xem chi tiết tuyến` → `/lines/:id`.
  - `Xử lý` = trạng thái thẩm định của lỗi nặng nhất (`Chờ duyệt`/`Đã xác nhận`/…) bằng chữ màu §7 — tạm tới khi `BE-REQ-210` trả trạng thái phiếu; không bịa dữ liệu phiếu.
  - Nút/link chỉ hiện khi role vào được route đích (qua entity-link, FR-021); không vào được → chữ thường, không nút.

### 3.6 Bảng trái (mục F)

- **FR-015 [State] Đầu bảng**: `TRONG KHUNG NHÌN` + `N khẩn cấp · M cần theo dõi` (chữ màu, HC-08), đếm lỗi mở có anchor trong khung nhìn hiện tại và qua chip lọc.
- **FR-016 [State] Tab `Điểm nóng`**: lỗi **mở** có anchor (`anchorLatitude/Longitude`, thiếu → tọa độ cột) trong bbox khung nhìn, cập nhật khi `moveend` (debounce `GIS_VIEWPORT_DEBOUNCE_MS = 200`); sắp **Khẩn cấp trước → chưa thẩm định (`Pending`/`InReview`) trước → mới nhất**. Dòng: chấm màu mức · `VT04 · HCM-171` (cột) hoặc `VT02–VT03 · HCM-171` (khoảng cột; mã tuyến bỏ tiền tố `LN-<kV>-`) · tên lỗi · `P. <tên phường> · <trạng thái thẩm định>`. Bấm thân dòng → flyTo tài sản (zoom ≥ 15) + quầng sáng + mở popover; mã lỗi là entity-link `/ai-review/:id`. Rỗng → `Không có lỗi đang mở trong khung nhìn`.
- **FR-017 [State] Tab `Khu vực & tuyến`**: bảng `viết tắt ↔ tên đầy đủ` cho phần tử đang thấy theo tầng (Tỉnh: tỉnh; Phường: phường; Tuyến: tuyến `số lộ ↔ mã · tên`; Cột: tuyến trong khung), viền ô viết tắt theo mức lỗi; sắp theo mức rồi tên; bấm dòng = như bấm nút đó trên bản đồ (FR-013); tên là entity-link (phường → `/towers?regionId=`, tuyến → `/lines/:id`).
- **FR-018 [Event] Chip lọc mức lỗi**: `Tất cả` | `Khẩn cấp` | `Cần theo dõi` | `Chưa xử lý` — kiểu nút nhóm/segmented sẵn có của app (đang chọn = kiểu brand chuẩn, `aria-pressed`), không nền đỏ/cam. Chip áp cho ký hiệu trên bản đồ (cột, dây, nút, thẻ số lộ chỉ còn phần có lỗi khớp; `Tất cả` hiện cả tài sản bình thường), Điểm nóng và đầu bảng. `Chưa xử lý` (tạm tới `BE-REQ-210`) = lỗi mở có trạng thái thẩm định `Pending`/`InReview`.

### 3.7 Tìm kiếm, deep link, chú giải

- **FR-019 [Event] Deep link**: `/gis?tower=:id | ?line=:id | ?span=:id | ?anomaly=:id` → flyTo + quầng sáng + mở popover tài sản (anomaly → tài sản của lỗi). Không thấy trong dữ liệu (ngoài phạm vi/không quyền) → toast thông tin `Không tìm thấy … trong phạm vi bản đồ của bạn`, giữ view ban đầu (FR-011).
- **FR-020 [State] Chú giải cố định**: thanh đáy bản đồ 1 hàng, luôn hiện, không ẩn được: `Cột` · `Dây bình thường` · `Cần theo dõi` · `Khẩn cấp` · `Tỉnh/Thành` · `Phường/Xã` · `Số lộ tuyến` · (phải) `Tầng: <tên tầng>`. Không danh sách màu từng tuyến, không cluster/icon lỗi.
- **FR-021 [Event] Tìm kiếm** (placeholder `Tìm mã cột, tuyến, phường…`, không kính lúp): gợi ý thả xuống, dòng ghép để không nhầm: `VT04 · LN-110-HCM-171 · P. Thạnh Mỹ Tây` (cột), `VT01–VT02 · LN-110-HCM-171` (khoảng cột), `LN-110-HCM-171 · <tên tuyến>` (tuyến), `P. Thạnh Mỹ Tây` / `TP. Hồ Chí Minh` (vùng). Nhiều từ = AND trên chuỗi ghép không dấu (`VT04 171` khớp `VT04 · LN-110-HCM-171`). Chọn cột/khoảng cột/tuyến → flyTo + popover; vùng → fitBounds (như bấm nút).

### 3.8 Viết tắt, số lộ, điểm giữa (giữ G2/G3, thêm G9)

- **FR-022 [State] Viết tắt vùng** `regionAbbreviation(name)`: bỏ phần trong ngoặc, bỏ tiền tố `Thành phố`, `TP.`, `Tp.`, `TP`, `Tỉnh`, `Phường`, `Xã`; bỏ dấu (`đ` → `d`); chữ cái đầu mỗi từ, viết hoa; tên 1 từ → 3 chữ cái đầu; từ là số giữ nguyên. Trùng trong cùng cấp cha → thêm số theo tên (`TH`, `TH2`). (`TP. Hồ Chí Minh` → `HCM`.)
- **FR-023 [State] Số lộ & vị trí thẻ**: `lineBadgeLabel(lineCode)` = nhóm chữ số cuối (`LN-110-HCM-182` → `182`), sai mẫu → 4 ký tự cuối. Thẻ đặt tại `lineMidpoint(spans)` (điểm giữa theo `lengthMeters`, thiếu 1 span → độ dài hình học); tuyến chưa có span → cột giữa theo `sequenceOrder`.

### 3.9 Liên kết chéo (mục L)

- **FR-024 [State] `app-entity-link`** (`src/app/shared/components/entity-link/`, dùng chung, không nhân bản): `<app-entity-link type [id] [label] [lineId]>`; bảng route tập trung:

  | type | route | quyền (`ROUTE_ROLES`) |
  |---|---|---|
  | `tower` | `/towers/:id` | mọi role đăng nhập |
  | `line` | `/lines/:id` | `lineManagement` |
  | `span` | `/lines/:lineId?span=:id` | `lineManagement` |
  | `anomaly` | `/ai-review/:id` | `aiReview` |
  | `ticket` | `/maintenance/:id` | `maintenance` |
  | `mission` | `/missions/:id` | mọi role đăng nhập |
  | `project` | `/projects/:id` | `projects` |
  | `drone` | `/drones/:id` | mọi role đăng nhập |
  | `region` | `/towers?regionId=:id` | mọi role đăng nhập |

  Có quyền → `<a routerLink>`; không quyền hoặc thiếu `id` → chữ thường (không bấm rồi 403); thiếu `label` → `—`.
- **FR-025 [State] Dùng trong GIS**: mã cột/tuyến/khoảng cột/phường trong popover, Điểm nóng, tab Khu vực & tuyến dùng `app-entity-link`. (Q-A) Trang `/towers` đọc `?regionId=` lúc mở để lọc sẵn theo phường.

### 3.10 Dữ liệu (giữ)

- **FR-026 [Data] Parse contract** (giữ FR-020 cũ): `GisApi` đọc `targetAssetType, spanId, spanCode, transmissionLineId, anchorLatitude/Longitude`; `spans[].openAnomalyCount, maxSeverity, fromTowerId, toTowerId`; `lines[].voltageKv`; `RegionsApi` đọc `parentId` (thiếu → `null`), `type` (thiếu → `''`). Thiếu `targetAssetType` → `Tower` khi có `towerId`.

### 3.11 Vòng G10–G16 — Human Owner bấm thử 2026-12-07

- **FR-027 [State] G10 — Popover Cột tối giản**: popover Cột chỉ gồm: (1) tiêu đề chữ thường `Cột <mã cột> · <mã tuyến>` và nút đóng; mã cột/mã tuyến ở tiêu đề **không** là link; (2) tên phường qua `app-entity-link type="region"` · loại cột dạng chữ thường; (3) đúng một trạng thái bằng chữ màu `Khẩn cấp` hoặc `Cần theo dõi`; không có lỗi mở → chữ thường `Không có lỗi mở`. Popover không render tên loại lỗi, `Xử lý: …`, danh sách link lỗi hoặc `và N lỗi khác`. Cuối popover có đúng một nút `Xem chi tiết cột`, dùng `nz-button` mặc định của hệ thống, full-width, điều hướng `/towers/:id`; không dùng link chữ.
- **FR-028 [State] G11 — Popover Tuyến/Khoảng cột tối giản**: popover Tuyến và Khoảng cột dùng cùng khung gọn của FR-027: tiêu đề/mã thực thể là chữ thường, metadata cần nhận diện và đúng một dòng mức lỗi bằng chữ màu; không render tên lỗi, trạng thái xử lý hoặc danh sách lỗi. Bỏ nút `Zoom vừa tuyến`. Cuối popover có đúng một nút `Xem chi tiết tuyến`, dùng `nz-button` mặc định, full-width; Tuyến điều hướng `/lines/:id`, Khoảng cột điều hướng `/lines/:lineId?span=:spanId`. Khi `canAccess(ROUTE_ROLES.lineManagement)` là false thì không render nút và mã tuyến vẫn là chữ thường.
- **FR-029 [State] G12 — Thứ tự tab**: trong bảng trái, tab `Khu vực & tuyến` đứng trước và là tab mặc định khi vào `/gis`; tab `Điểm nóng` đứng sau. `aria-selected` và panel tương ứng phải khớp tab đang chọn.
- **FR-030 [State] G13 — Nhãn vùng không mũi tên**: trong bảng trái và nhãn phân cấp Tỉnh/Phường, không dùng ký tự mũi tên (`→`, `›`, `>`) giữa Tỉnh và Phường; dùng dấu ` · ` hoặc thụt dòng. Phạm vi này không thay separator `›` của thanh lọc đã chốt ở FR-005.
- **FR-031 [Event] G14 — Camera chuyển động mượt**: mọi thay đổi camera do FE phát sinh — view ban đầu/deep link, bấm Tỉnh/Phường, nút `+`/`−`, chọn bảng trái, Điểm nóng, tìm kiếm và khôi phục history — SHALL dùng `flyTo`, `easeTo` hoặc `fitBounds` với hằng duration trong khoảng 600–800 ms (mặc định 700 ms) và `essential: true`; không gọi `jumpTo`. Khi `prefers-reduced-motion: reduce`, duration SHALL bằng `0`. `fitLocalGisBounds` áp cùng quy tắc cho 0/1/nhiều điểm thay vì nhảy tức thời.
- **FR-032 [Event] G15 — Bấm đúp Tuyến/Khoảng cột**: MapLibre giữ `doubleClickZoom.disable()`. FE chỉ xử lý `dblclick` khi target là layer Tuyến hoặc Khoảng cột; cả hai đều `fitBounds` toàn bộ hình học/tập cột của tuyến liên quan với animation FR-031 và padding chừa bảng trái (padding trái lớn hơn khi bảng đang mở). Bấm đơn vẫn chỉ mở popover. `dblclick` Cột/vùng hoặc nền không kích hoạt hành vi camera riêng.
- **FR-033 [Event] G16 — History và khôi phục view**: trạng thái `/gis` gồm query không nhạy cảm `z`, `sel=<tower|line|span|region>:<id>`, `tab=<areas|hotspots>` và camera center chính xác trong `history.state` theo HC-09. Mỗi lần đi sâu Tỉnh → Phường → Tuyến/Khoảng cột → Cột SHALL dùng `router.navigate` tạo history entry mới (`replaceUrl: false`); kéo/zoom tay và đổi tab SHALL cập nhật entry hiện tại (`replaceUrl: true`). Các đầu vào deep-link `?tower=`, `?line=`, `?span=`, `?anomaly=`, `?region=` tiếp tục được hỗ trợ và chuẩn hóa vào state hiện tại. Khi mở trang chi tiết rồi bấm Back, `/gis` SHALL khôi phục camera, đối tượng/popup đang chọn và tab; Back tiếp lùi từng cấp bằng animation FR-031, không về view toàn vùng. Không thêm state service mới.

---

## 4. API / RBAC Contract

- `GET /gis/infrastructure?administrativeAreaId=` — DTO theo BE `GisInfrastructureQuery.cs` @`37d18c2`; `anomalies[]` gồm cả lỗi đã đóng.
- `GET /regions` — `RegionDto.parentId`, `type` (D-20).
- Không thêm route BE; không gọi `GET /towers/{id}/history` từ `/gis` nữa. RBAC `/gis` không đổi.
- Lưu ý quyền: `/lines/:id` chỉ `Admin/SystemAdmin/Manager` → Inspector/Analyst/Technician thấy mã tuyến/khoảng cột là chữ thường, popover Tuyến/Khoảng cột không có nút `Xem chi tiết tuyến`.

## 5. Kiến trúc (để giữ file nhỏ, thay BACKLOG B-02)

- `gis-monitoring` chỉ điều phối bản đồ MapLibre + state; tách component con trong `src/app/features/gis/components/`: `gis-toolbar`, `gis-side-panel` (2 tab), `gis-popover`, `gis-legend-bar`. Hàm thuần ở `shared/gis/gis-style.ts` + `features/gis/data-access/gis-hierarchy.ts` (+ file `gis-hotspots.ts`, `gis-search.ts` nếu `gis-hierarchy.ts` > ~400 dòng).
- Bỏ phụ thuộc `TowersApi` (không còn tab Lịch sử) → xóa dòng baseline arch `gis-monitoring.ts → towers-api` (đóng BACKLOG B-01).

## 6. Quy tắc giữ từ bản trước

- **Q2**: Cột có `regionId` là vùng cấp 1 → chỉ tính ở nút Tỉnh. Phường có `parentId` ngoài `GET /regions` của user → coi như cấp 1. Không gọi thêm API lấy cha.
- **Q3**: Tuyến thuộc mọi phường có ≥ 1 cột của tuyến; Tỉnh đếm tuyến **không trùng**.
- Lỗi mở/đóng theo FR-001; Tỉnh/Phường không có cột → không có nút.

## 7. Quyết định Human Owner (Approved 2026-12-07)

- **Q-A — `/towers?regionId=`**: sửa `tower-list` đọc query `regionId` lúc khởi tạo để link vùng mở danh sách cột đã lọc.
- **Q-B — Công cụ vẽ vùng chọn**: xóa code vẽ polygon/spatial-query/tạo nhiệm vụ khỏi `/gis`; giữ hạ tầng GIS dùng chung tại `shared/gis/local-gis`; tạo nhiệm vụ vẫn ở `/missions/new`.
- **Q-C — `?span=` ở trang tuyến**: giữ link `/lines/:lineId?span=`; làm nổi khoảng cột ở trang chi tiết tuyến chuyển sang `FE-REQ-210`.
- **Q-D — Bỏ ô `Tuyến`**: bỏ ô chọn `Tuyến`; link `/lines` chỉ hiển thị cho Admin/SystemAdmin/Manager. `FE-REQ-211` sẽ mở link cho đủ 5 role.

## 8. Out of Scope

- Sơ đồ tuyến kiểu metro ở trang chi tiết tuyến → `FE-REQ-210`. Trạng thái phiếu/người xử lý theo lỗi → chờ `BE-REQ-210`.
- Lớp lịch sử đã xử lý trên bản đồ, ảnh UAV trong popover, 3D.
- Link `Xem trên bản đồ` ở trang chi tiết cột/tuyến/lỗi và quét toàn app thay chữ chết bằng `app-entity-link` → `FE-REQ-211` (quy tắc đã ghi trong `docs/UI_DESIGN_TOKENS.md`).
- Nút đổi nền `Chi tiết / Đơn giản` → BACKLOG. Ranh giới hành chính dạng polygon; telemetry.
- Đối chiếu G1–G9: G1 (lọc ngoài bản đồ) → FR-005; G2 (viết tắt) → FR-022 (ảnh nút đổi theo FR-012); G3 (thẻ số lộ) → FR-023/FR-012 (40×20, nền trắng viền tím thay nền màu 28×14; ngưỡng tầng đổi 12–<14); G4 → FR-002 (màu ký hiệu `#ea580c`/`#b91c1c` thay token `#92400e`/`#991b1b`); G5 → FR-012; G6 → FR-004; G7 → FR-011; G8 → FR-012; G9 → FR-022 (bỏ dòng "Tên đầy đủ" không còn áp dụng vì bỏ drawer).

## 9. Quyết định vòng G10–G16

- **Q-G16 — Human Owner Approved 2026-12-07 qua Control Tower**: theo HC-09, URL giữ `z`, `sel`, `tab` và deep-link hiện có. Tâm chính xác chỉ lưu trong `history.state` của từng entry. Khi reload hoặc mở URL không có history state, fit theo `sel` hợp lệ hoặc dùng view mặc định.

## 10. Amendment G17 — Demo GIS TP.HCM

Phạm vi: `src/app/features/gis/` và helper GIS dùng chung bị tác động trực tiếp. Giữ nền local, phân quyền BE và điều hướng chi tiết đã chốt. Giữ cách hiển thị tự nhiên của bản đồ ở các màn mission/assessment. FE-204 và JUDGE nằm ngoài vòng SPEC này.

- **FR-034 [State] G17-1 — Bản đồ toàn chiều rộng**: Khi mở `/gis`, FE hiển thị thanh công cụ, tìm kiếm, bản đồ và popover. Gỡ toàn bộ bảng trái, hai tab, nút mở lại, component `gis-side-panel` và việc đọc/ghi `uavpms.gis.panelCollapsed`. Xóa logic thống kê trong khung nhìn, sắp xếp và hiển thị Điểm nóng chỉ phục vụ bảng. Giữ helper dữ liệu còn được map hoặc search dùng. Supersede FR-006/015/016/017/029/030 và phần bảng trái của FR-004/025/031.
- **FR-035 [State] G17-2 — Ba lựa chọn lọc**: Toolbar có đúng `Tất cả` · `Nghiêm trọng` · `Thông thường`, mặc định `Tất cả`, giữ `aria-pressed`. Hai chip mức lỗi chỉ hiện tài sản có mức gộp tương ứng theo FR-036. Bỏ chip và logic `isUnprocessedStatus` phục vụ GIS. Supersede FR-018.
- **FR-036 [Data] G17-3 — Phân loại lỗi theo danh mục**: Khi `GET /defect-categories` thành công, ghép `anomalies[].category` từ infrastructure (BE trả `CategoryName`) với `categoryName` của danh mục bằng tên đã trim và so không phân biệt hoa/thường. Lỗi mở chỉ là `Nghiêm trọng` nếu ghép được mục có `isEmergencyClass === true`. Mục false, tên thiếu hoặc không ghép được → `Thông thường`. Cột và khoảng cột lấy mức cao nhất của các lỗi mở gắn đúng tài sản; tuyến/phường gộp mức cao nhất của các tài sản trong phạm vi demo. Lỗi đóng giữ quy tắc FR-001; tài sản không có lỗi mở giữ màu trung tính và nhãn `Không có lỗi mở` trong popover. Tô đỏ `--color-gis-emergency` và cam `--color-gis-watch`; chú giải, tooltip và popover dùng hai nhãn mới, trạng thái chữ màu theo §7. Bỏ ngưỡng GIS 4 điểm. `severity`/`maxSeverity` không quyết định màu hay chip. Supersede FR-002/003, phần phân loại/nhãn của FR-012/014/020/027/028 và HC-04/06/08 ở phần tên mức.
- **FR-037 [Event] G17-4 — Phạm vi theo dữ liệu BE**: Script dữ liệu demo đảm nhiệm chuyển vùng ngoài TP.HCM sang Ngừng hoạt động. FE hiển thị tất cả tài sản BE trả về trong phạm vi người dùng. Tầng cao nhất là Phường, nhóm theo `regionId` của tuyến/cột; lấy nhãn theo `GET /regions`, thiếu nhãn hiển thị `—`. Role chỉ thấy phường vẫn dùng được bản đồ. Khi vào không deep link hoặc bấm `Toàn bộ`, fit tất cả cột BE trả về; nếu rỗng, hiện trạng thái trống và giữ nền local. Bỏ tầng, nút, nhãn và bộ chọn Tỉnh cùng `pickInitialProvince`; giữ Phường/Tuyến/Cột và bộ chọn Phường. Logic phạm vi không chứa ID, mã, tên hay tọa độ TP.HCM. Supersede FR-005/009/011 và phần thao tác Tỉnh của FR-013/019/021/022.
- **FR-038 [Event] G17-5 — Tương tác sau khi bỏ bảng trái**: Popover gọn và quyền nút chi tiết giữ theo FR-027/028. Giữ FR-031 về chuyển động và reduced motion, FR-032 về bấm đúp Tuyến/Khoảng cột để fit toàn tuyến trong phạm vi TP.HCM và bấm đúp Cột không đổi camera; dùng padding đều theo khung bản đồ mới. Giữ push khi đi sâu Phường → Tuyến/Khoảng cột → Cột và replace khi kéo/zoom. Back khôi phục camera chính xác từ `history.state`, cùng selection/popover. Giữ deep link hiện có trong phạm vi TP.HCM. Bỏ `tab` khỏi query do đã bỏ UI tương ứng, chấp nhận URL cũ có `tab` và bỏ qua giá trị đó. HC-09 tiếp tục cấm tọa độ thô trong URL, log và artifact. Supersede phần tab và bước Tỉnh của FR-033, phần padding trái của FR-032.
- **FR-039 [Error] Danh mục lỗi không tải được**: Giữ luồng phiên khi `401`, báo không có quyền khi `403`, báo không tải được danh mục khi `404/5xx`. Khi chưa có danh mục đã tải thành công, FE hiển thị lỗi và chưa phân loại/màu lỗi hay áp chip mức. Trường hợp này khác với tên không khớp sau khi tải thành công. Bổ sung HC-05 cho nguồn dữ liệu thứ ba.

### Contract dùng cho G17

- `GET /defect-categories` có sẵn trong `api-index.md` dòng 46. OpenAPI mô tả envelope `aiinspection_ApiResponse`. BE `DefectCategoriesController` cho `AllAuthenticatedRoles` và `DefectCategoryDto` xác nhận `categoryName`, `isEmergencyClass`. RBAC matrix hiện chưa liệt kê riêng route danh mục.
- Giữ `GET /gis/infrastructure` và `GET /regions` theo `api-index.md` dòng 72, 167 và `rbac-matrix.md` dòng 137, 229. Phạm vi TP.HCM là phạm vi hiển thị trong tập BE đã cấp, không mở rộng quyền. Không cần delta OpenAPI hay endpoint mới.

### Quyết định Control Tower

- **Q-G17-TP.HCM** (Approved 2026-12-07 qua Control Tower): phạm vi demo do dữ liệu BE quyết định theo FR-037. Khi FR-038 nhắc phạm vi TP.HCM, đó là tập dữ liệu demo BE trả về.
- **FR-036 — Ghép tạm thời**: chuẩn hóa `categoryName` bằng trim và không phân biệt hoa thường. Khi BE-REQ-210 bổ sung `isEmergency` vào `GisAnomalyDto`, ưu tiên trường đó trong lát sau.
