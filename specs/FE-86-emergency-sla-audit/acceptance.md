# FE #86 — Acceptance
- Status: FROZEN; Human Owner đã duyệt 2026-12-11.
- FR-001: Bảng và chi tiết có 1 ngày → 3 ngày; lượt khôi phục 3 ngày → 1 ngày; người thực hiện giữ nguyên.
- FR-002: Không lookup nếu chưa có dòng phù hợp; không gọi lại khi tải lại bảng/lọc; audit vẫn hiện khi lookup đang chờ hoặc lỗi.
- HC-01: Kiểm Value/value, số nguyên, dữ liệu thiếu/sai, ID khác, action khác và lookup lỗi. Giữ nguyên audit-presentation-208.spec.ts; không commit trong lượt BUILD.
