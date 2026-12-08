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
