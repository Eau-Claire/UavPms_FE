---
paths:
  - "src/app/core/auth/**"
  - "src/app/features/users/**"
  - "src/app/features/settings/**"
---

# Quy tắc Auth, Silent Refresh & RBAC (FE)

> Vùng cần Human duyệt kế hoạch trước khi sửa (`src/app/core/auth/**`). Quyền chuẩn: `docs/contracts/rbac-matrix.md`.

1. Chỉ đúng 5 role `SystemAdmin`, `Manager`, `Inspector`, `Analyst`, `Technician`; multi-role = hợp quyền; cấm tạo role mới (`C-02`).
2. `SystemAdmin` không bị lọc `UserGeographicScopes`, dùng được mọi chức năng quản trị và `SystemSettings` — **trừ** thao tác của Technician được giao phiếu (start/proof/materials/gửi nghiệm thu) BE trả `403` (HANDOFF D-07). Không ẩn/lách lỗi này ở FE.
3. Ẩn/hiện menu, nút theo `rbac-matrix.md` §4 + §2 (vùng, assignment); BE vẫn là nơi quyết định. Gặp `403` → hiện trạng thái từ chối truy cập, không hiện dữ liệu cũ.
4. Silent Refresh: refresh chủ động trước khi Access Token hết hạn; khi `401` chỉ 1 lần refresh (khóa `isRefreshing`) rồi retry; không văng đăng xuất user đang thao tác. Hiện loading gate khi đang xác minh phiên.
5. Cấm `console.log/debug/info` JWT, OTP, mật khẩu, email, payload thô (`check:policy` chặn). Cấm OTP bypass.
