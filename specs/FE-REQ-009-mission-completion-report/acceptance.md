# [FE-REQ-009] Agreed Acceptance Test List (Gate 5)

> Test chứng minh hành vi từ `spec.md`; không sửa assertion theo bug của code.

- **Approved By (QA/PO)**: *(chờ Human Owner)*
- **Approved Date**: `YYYY-MM-DD`

---

## 0. Quy trình

Tier 2: test targeted viết trước khi code; không bắt buộc khóa vào `.claude/locked-tests.txt` trừ khi Human Owner nâng Tier.

---

## 1. Bảng Ánh xạ `FR-xxx` / `HC-xx` ↔ Test Case

| Mã Spec | Given / When / Then | Loại Test & File Đích | Trạng thái |
|---|---|---|---|
| `FR-001` | **Given** nhiệm vụ `InProgress` không có tệp, hoặc tệp đang xử lý, hoặc trạng thái tệp không đọc được **Then** nút Hoàn thành bị khóa và hiện đúng lý do | Vitest `mission-detail.spec.ts` | `[ ] RED -> GREEN` |
| `FR-002` | **Given** BE trả 1 tệp phân tích thành công, 0 bất thường **Then** nút Hoàn thành mở | Vitest `mission-detail.spec.ts` | `[ ] RED -> GREEN` |
| `FR-003` | **Given** nhiệm vụ `Completed`, kết quả thành công, 0 bất thường **Then** đủ tiến độ; **Given** phát hiện chờ thẩm định **Then** hiện đang chờ; **Given** phát hiện bị bác **Then** tính đã xử lý; phiếu bảo trì không đổi tiến độ | Vitest `mission-detail.spec.ts` | `[ ] RED -> GREEN` |
| `FR-004` | **When** mở danh sách báo cáo **Then** chỉ có lọc tìm kiếm/khu vực, không có trạng thái phê duyệt | Vitest `reports-page.spec.ts` | `[ ] RED -> GREEN` |
| `FR-005` | **When** bấm Báo cáo nhiệm vụ **Then** gọi `GET /reports/missions/{id}` đúng mission ID và hiển thị hồ sơ | Vitest `reports-api.spec.ts` + page spec | `[ ] RED -> GREEN` |
| `FR-006` | **Given** loại theo khuyết tật **Then** form giữ tiêu đề, ngày, khu vực, ghi chú | Vitest `reports-page.spec.ts` | `[ ] RED -> GREEN` |
| `FR-007` | **Given** loại theo nhiệm vụ **Then** chỉ có chọn nhiệm vụ, ngày trong giới hạn nhiệm vụ, ghi chú; payload không có `title`/`regionId` | Vitest `reports-page.spec.ts` | `[ ] RED -> GREEN` |
| `FR-008` | **Given** thiếu `plannedStart`/`plannedEnd`, ngày ngoài phạm vi, hoặc chưa chọn nhiệm vụ **When** gửi **Then** không có request HTTP | Vitest `reports-page.spec.ts` | `[ ] RED -> GREEN` |
| `FR-009` | **Given** BE trả `403`/`404`/`501` **Then** hiện lỗi rõ ràng, không báo "đã tạo"; **Given** `POST` thành công **Then** báo đã tạo và làm mới danh sách | Vitest `reports-api.spec.ts` + page spec | `[ ] RED -> GREEN` |
| `HC-01` | `GET /missions/{id}` trả `500` hoặc thiếu field **Then** hiện lỗi/`—`, không danh sách rỗng giả | Vitest | `[ ] RED -> GREEN` |
| `HC-02` | Không xuất hiện `N/A` hay trạng thái phê duyệt; ngày hiển thị `UTC+7` | Vitest | `[ ] RED -> GREEN` |

---

## 2. Auth, RBAC & Session

- [ ] `Inspector`/`Technician` mở báo cáo nhiệm vụ nhận `403` → hiện từ chối truy cập, không lộ dữ liệu.
- [ ] `Manager` ngoài vùng nhận `403` từ BE và FE hiển thị đúng.

---

## 3. Static Gates

- [ ] `npm run check:policy`, `npm run check:arch`, `npm run lint:changed`, targeted Vitest; `npm run verify:all` trước PR.
