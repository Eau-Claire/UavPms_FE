---
paths:
  - "src/app/features/gis/**"
  - "src/app/shared/gis/**"
  - "src/app/features/missions/**"
  - "src/app/features/pre-mission/**"
---

# Quy tắc Local-Only GIS, Check-in 50m & Telemetry MQTT (FE)

> `src/app/features/gis/**` là vùng cần Human duyệt kế hoạch. Nguồn: `C-01`, `C-04`, `docs/contracts/realtime-events.md` §2, `rbac-matrix.md` R5.

1. Mọi bản đồ dùng `src/app/shared/gis/local-gis.ts` (`/maps/evnspc-south-z12.pmtiles` + schematic local fallback). Cấm tile/URL ngoài (`google`, `osm`, `mapbox`, `carto`, `arcgis`, CDN).
2. URL ảnh/tile/tài nguyên bản đồ đi qua URL firewall same-origin; từ chối `//` và `blob:` cross-origin.
3. Check-in: chỉ `Inspector` được giao (và `SystemAdmin`) thấy nút; GPS ≤ 50m quanh cột `sequence = 1`; kết quả cập nhật qua SignalR `/hubs/notifications` (`MissionLifecycleEvent`).
4. Telemetry MQTT qua WSS, **chỉ kết nối** trên màn tổng quan khi mission có trạng thái thật `InProgress` từ BE. Chưa bắt đầu, `Completed`, `Cancelled`, `Suspended` hoặc rời màn → **ngắt kết nối + xóa cache bộ nhớ** + ẩn marker/số liệu.
5. Sau thao tác Bắt đầu/Hoàn thành, đọc lại trạng thái và thời điểm thật từ BE; không tự gán giờ, không timer/script giả lập đường bay, không lưu telemetry.
6. Bỏ qua gói có `drone_id` không thuộc UAV của nhiệm vụ. Không thêm nút `Ngắt MQTT`.
7. Không đưa credential MQTT dài hạn dùng chung vào `src/environments/*` hay code; dùng token ngắn hạn theo user, broker ACL theo topic (HANDOFF D-02). Không log payload telemetry/tọa độ.
8. Pre-Mission MF01 không có màn BIST Drone; chỉ chọn số lượng nhân sự theo role.
