# FE Backlog (nợ kỹ thuật — không chặn slice)

> Mục do Human Owner chốt đưa vào backlog. Mỗi mục: nguồn quyết định, việc cần làm. Làm xong thì xóa dòng (git giữ lịch sử).

| ID | Nguồn | Việc cần làm |
|---|---|---|
| B-01 | FE-REQ-207-gis-anchor, Human Owner 2026-12-07 | Chuyển `TowersApi` từ `features/towers/data-access/` sang `core/` để `gis-monitoring.ts` không import chéo feature. **Dự kiến đóng trong FE-REQ-207 bản chốt** (bỏ tab Lịch sử → `/gis` hết phụ thuộc `TowersApi`; xóa dòng baseline arch). |
| B-02 | FE-REQ-207-gis-anchor, Human Owner 2026-12-07 | Tách `gis-monitoring.ts` thành component con. **Gộp vào FE-REQ-207 bản chốt** (`spec.md` §5); xóa dòng khi slice xong. |
| B-03 | FE-REQ-207-gis-anchor, Human Owner 2026-12-07 | `toAnomalyItem` (GIS) bỏ giá trị mặc định bịa `new Date()` / `'Pending'` khi BE thiếu field; giữ `null` và hiển thị `—` (C-05). |
| B-04 | FE-REQ-207-gis-anchor G4, Human Owner 2026-12-07 | Field report loại OTHER người báo chọn Emergency vẫn hiện "Cần theo dõi" trên GIS, vì GIS tính mức theo `severity` của loại lỗi (≥ `GIS_EMERGENCY_SEVERITY` = 4), không theo lựa chọn của người báo. |
| B-05 | FE-REQ-207 bản chốt, Human Owner 2026-12-07 | Nút đổi nền bản đồ `/gis` `Chi tiết / Đơn giản` (biến thể style local). |
| B-06 | FE-REQ-207 bản chốt (mục L) | FE-REQ-211: link `Xem trên bản đồ` (`/gis?tower=|line=|span=|anomaly=`) ở trang chi tiết cột/tuyến/lỗi; quét toàn app thay mã chữ chết bằng `app-entity-link`. |
| B-07 | FE-REQ-207 bản chốt (mục L) | `/lines/:id` đọc `?span=` để làm nổi khoảng cột (cùng FE-REQ-210 sơ đồ metro). |
| B-08 | FE-REQ-207 bản chốt (mục E/F) | Khi BE-REQ-210 trả trạng thái phiếu bảo trì theo lỗi: dòng `Xử lý` trong popover và chip `Chưa xử lý` đổi sang trạng thái phiếu thay trạng thái thẩm định. |
| B-09 | FE-REQ-207 bản chốt (mục K) | Gom kiểu nút nhóm `.review-view-toggle` (detection-list) về style segmented chung dùng cho chip `/gis`. |
