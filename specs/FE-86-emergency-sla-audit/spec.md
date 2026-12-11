# FE #86 — Lịch sử SLA khẩn cấp trên Nhật ký

- Status: FROZEN
- Human Owner: duyệt 2026-12-11; Tier 2; phạm vi con của FE #86 / BE #200.
- FR-001: Chỉ trên màn Nhật ký, bảng và hộp chi tiết hiển thị giá trị audit cũ/mới cho bản ghi SystemSettings Modified có recordId khớp ID của Maintenance:EmergencySlaDays.
- FR-002: Khi có dòng cần đối chiếu, gọi GET /system-settings/{key} một lần mỗi lần mở màn. Chỉ lấy ID; không chặn tải bảng, không dùng giá trị hiện tại để diễn giải lịch sử.
- HC-01: Chỉ hiển thị số nguyên từ Value/value; một vế thiếu/sai dùng —; cả hai vế thiếu/sai, không khớp ID hoặc lookup lỗi thì dùng mô tả chung. Không hiển thị JSON thô.
- Không đổi BE, contract, quyền, Dashboard, CSV, Mission, công thức hạn hay dữ liệu. Sai lệch timestamp theo dõi riêng.
