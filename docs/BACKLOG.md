# FE Backlog (nợ kỹ thuật — không chặn slice)

> Mục do Human Owner chốt đưa vào backlog. Mỗi mục: nguồn quyết định, việc cần làm. Làm xong thì xóa dòng (git giữ lịch sử).

| ID | Nguồn | Việc cần làm |
|---|---|---|
| B-01 | FE-REQ-207-gis-anchor, Human Owner 2026-12-07 | Chuyển `TowersApi` từ `features/towers/data-access/` sang `core/` để `gis-monitoring.ts` không import chéo feature; xóa dòng baseline arch tương ứng trong `scripts/harness-baseline.json`. |
| B-02 | FE-REQ-207-gis-anchor, Human Owner 2026-12-07 | Tách `gis-monitoring.ts` (~1866 dòng) thành component con (bộ lọc, thẻ chi tiết, chú giải, panel cột điện, vẽ vùng chọn). |
| B-03 | FE-REQ-207-gis-anchor, Human Owner 2026-12-07 | `toAnomalyItem` (GIS) bỏ giá trị mặc định bịa `new Date()` / `'Pending'` khi BE thiếu field; giữ `null` và hiển thị `—` (C-05). |
