---
trigger: always_on
---

# Core Rule (Antigravity) — UAV-PMS Frontend

- Đọc `AGENTS.md` (gốc repo) trước mọi việc: lệnh kiểm chứng, bảng định tuyến tài liệu, luật Contract-First, skill on-demand.
- Bất biến bắt buộc: `.specify/memory/constitution.md` (`C-01..C-07`). Vi phạm = FAIL review.
- Trước khi gọi/sửa API: tra `docs/contracts/api-index.md`; quyền theo `docs/contracts/rbac-matrix.md`. Cấm nuốt lỗi `401/403/404/5xx` hoặc bịa giá trị mặc định.
- Bản đồ chỉ Local-only PMTiles; cấm Google/OSM/Mapbox/CDN ngoài.
- Telemetry = MQTT RAM-only (chỉ khi mission `InProgress`); SignalR chỉ `/hubs/notifications` (`docs/contracts/realtime-events.md`).
- Không sửa `specs/**`, constitution, test trong `.claude/locked-tests.txt` ngoài đúng pha SDD.
- Không đọc `.env*`, `secrets/**`, `../UavPms_Holdout/**`.
