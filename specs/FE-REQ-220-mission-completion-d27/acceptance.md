# FE-REQ-220 — Acceptance (FROZEN)

- **Approved by / date:** Human Owner, 2026-12-11, Q1–Q3.
- **Contract BE:** `880919f14b7a325558baf53122eadd7d9e21ca2b`, D-27.

| ID | Given / When / Then | Kiểm chứng |
|---|---|---|
| FR-001 / HC-01 | Manager đơn role: không có Complete và gọi handler cũng không POST; Admin ngoài scope vẫn được nếu đủ điều kiện; Inspector Active đúng vùng được; thiếu vùng, Pending/inactive hoặc chỉ có assignment Analyst không được. JWT có Manager + Inspector vẫn xét Inspector; chọn vùng hiển thị khác không thay đổi quyền. | Vitest cho selector JWT, helper quyền và mission UI. |
| FR-001 | Các ca Start hiện có, nút quản lý và cancel giữ nguyên. | Chạy hồi quy mission-detail/mission-access. |
| FR-002 | AI Completed hoặc review Clean/HasAnomalies đủ điều kiện, gồm AI Failed nhưng đã review; thiếu tư liệu hợp lệ không được coi là đủ; BE trả 409 thiếu media thì hiện đúng thông báo. | Vitest D-27 + hồi quy locked FE-205. |
| FR-003 | 403 body null/ProblemDetails, 401/404/5xx hoặc mất mạng: không success, không cập nhật trạng thái giả; 403 hiển thị lỗi quyền. POST 200 mới báo thành công, sau đó GET nhiệm vụ/cột từ BE; nếu refresh lỗi thì báo riêng. | Vitest mock HTTP và UAT có D-27. |
| FR-003 / FR-004 | Sau Complete, khi xem lại đợt kiểm tra, tiến độ và danh sách bay bù lấy từ BE; các bản ghi Skipped lịch sử còn hiển thị; không có request ghi từng cột. | Hồi quy project-detail và UAT luồng nhiệm vụ/dự án. |
| HC-02 / HC-03 | RED đúng lỗi hành vi; chỉ sửa fixture đã duyệt, khóa ca mới. Các diff WIP HTML/SCSS trước đó vẫn còn. | Diff khóa và `CI=true npm run verify:all`; `npm run verify:harness`; UAT nếu có BE D-27, ghi rõ nếu chưa chạy. |

## Supersede cần duyệt (C-07)

- Chỉ setup mock gate riêng trong `src/app/features/missions/pages/mission-detail/mission-detail-205.spec.ts`; giữ nguyên toàn bộ assertion. Viết ca hồi quy mới ở `mission-detail-d27.spec.ts`; không sửa cam kết UI/test đã khóa của project-detail.
