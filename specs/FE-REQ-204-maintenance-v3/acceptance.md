# [FE-REQ-204-maintenance-v3] Agreed Acceptance Test List

- **Status**: `FROZEN`
- **Approved By (QA/PO)**: `Control Tower`
- **Approved Date**: `2026-12-07`
- **Tier**: `2` — targeted Vitest + manual browser check.

---

## 1. Bảng ánh xạ `FR-xxx` / `HC-xx` ↔ test

| Mã Spec | Given / When / Then | Loại test & file đích dự kiến | Trạng thái |
|---|---|---|---|
| `FR-001`, `HC-01` | **Given** phiếu `Assigned`, **When** đúng Technician được giao bấm bắt đầu, **Then** gửi `{status: 'InProgress'}`; Manager/SystemAdmin/Technician khác không thấy nút và lỗi `403 TICKET_WORK_REQUIRES_TECHNICIAN` được hiện thật | Vitest: `maintenance-detail.spec.ts`, `maintenance-api.spec.ts` | `[ ] RED -> GREEN` |
| `FR-002` | **Given** phiếu `InProgress`, **When** chọn ảnh Trước hoặc Sau, **Then** multipart có đúng `proofType`; nút gửi chỉ mở khi ticket có ≥1 `Before` và ≥1 `After`; gallery có nhãn đúng loại | Vitest: `proof-upload.spec.ts`, `maintenance-detail.spec.ts`, `maintenance-api.spec.ts` | `[ ] RED -> GREEN` |
| `FR-003`, `HC-02` | **Given** đủ proof, **When** nhập 4 field hợp lệ theo giờ UTC+7 và gửi, **Then** request `PendingVerification` có text đã trim, enum đúng và `actualCompletedAt` UTC ISO `Z`; thiếu/ngắn, trước lúc bắt đầu hoặc tương lai bị chặn với lỗi truy cập được | Vitest: `maintenance-detail.spec.ts`, `maintenance-api.spec.ts`, date helper spec nếu cần | `[ ] RED -> GREEN` |
| `FR-004` | **Given** Manager/SystemAdmin và phiếu `PendingVerification`, **When** nhập `verificationNotes`, **Then** `/close` nhận body đúng; rỗng hoặc >2000 không gửi request | Vitest: `maintenance-detail.spec.ts`, `maintenance-api.spec.ts` | `[ ] RED -> GREEN` |
| `FR-005` | **Given** phiếu `PendingVerification`, **When** trả làm lại, **Then** status request có `reworkReason`; lịch sử `reworks[]` từ API hiển thị mới nhất trước và nullable là `—` | Vitest: `maintenance-detail.spec.ts`, `maintenance-api.spec.ts` | `[ ] RED -> GREEN` |
| `FR-006` | **Given** phiếu `Open/Assigned`, **When** hủy, **Then** body dùng `cancelReason` (không dùng `reason`), rỗng hoặc >500 không gửi request | Vitest: `maintenance-detail.spec.ts`, `maintenance-api.spec.ts` | `[ ] RED -> GREEN` |
| `FR-007`, `HC-05` | **Given** payload V3 không có vật tư/ảnh, **When** normalize ticket/tower history và render detail, **Then** không còn property/parser/call `/materials`, không còn fixture/material event và không hiện ảnh giả theo mã lỗi | Vitest + policy/rg: maintenance API, tower API/detail và fixture bị ảnh hưởng | `[ ] RED -> GREEN` |
| `FR-008`, `HC-03` | **Given** priority `Emergency`, `High`/`Medium`/`Low`/`Normal`, rỗng hoặc không nhận diện được, **When** render list/detail/filter, **Then** lần lượt là `Nghiêm trọng`, `Thông thường`, `—` (không `N/A`, `Khẩn cấp`, `Bình thường`); lọc `Nghiêm trọng` gửi `?priority=Emergency`, lọc `Thông thường` không gửi `?priority=Normal` mà lọc `priority !== 'Emergency'` ở FE | Vitest: `maintenance-labels.spec.ts`, `maintenance-list.spec.ts`, `maintenance-detail.spec.ts` | `[ ] RED -> GREEN` |
| `FR-009`, `HC-03` | **Given** API trả `400/401/403/404/409/500` hoặc status 0, **When** action/list/detail thất bại, **Then** busy kết thúc, state cũ còn nguyên, hiện toast/error state rõ ràng, không success/empty giả/màn trắng | Vitest: `maintenance-api.spec.ts`, `maintenance-list.spec.ts`, `maintenance-detail.spec.ts`, `proof-upload.spec.ts` | `[ ] RED -> GREEN` |
| `HC-04` | **Given** implementation hoàn tất, **When** chạy static gates, **Then** không vi phạm layer, policy, lint hoặc test/build | `npm run verify:all` | `[ ] PASS` |

---

## 2. Kịch bản chấp nhận chính

```gherkin
Feature: Phiếu bảo trì V3 tối thiểu

  Scenario: Technician hoàn thành báo cáo kỹ thuật và gửi nghiệm thu
    Given Technician đăng nhập và được giao phiếu ở trạng thái InProgress
    And phiếu có ít nhất một ảnh Before và một ảnh After
    When Technician nhập Nguyên nhân, Biện pháp khắc phục, Hình thức thi công và thời điểm hoàn thành UTC+7 hợp lệ
    Then FE gửi PUT /api/v1/maintenance/tickets/{id}/status với status PendingVerification và đủ bốn field V3
    And actualCompletedAt là UTC ISO kết thúc bằng Z

  Scenario: Manager nghiệm thu hoặc yêu cầu làm lại
    Given Manager trong vùng mở phiếu PendingVerification
    When Manager nhập ghi chú nghiệm thu và đóng phiếu
    Then FE gửi verificationNotes tới route close và hiển thị Closed sau khi tải lại
    When Manager thay vào đó nhập lý do trả làm lại
    Then FE gửi reworkReason, phiếu trở lại InProgress và lịch sử rework từ API được hiển thị

  Scenario: Không còn vật tư và ảnh minh họa giả
    Given hợp đồng D-23 không có materials/materialLogs
    When người dùng mở danh sách, chi tiết phiếu hoặc lịch sử cột
    Then FE không gọi /materials và không render/model vật tư
    And thiếu ảnh thật không được thay bằng ảnh minh họa theo mã lỗi
```

---

## 3. Ma trận HTTP/RBAC bắt buộc

| Nhánh | Kỳ vọng |
|---|---|
| `401` | Interceptor/session xử lý theo cơ chế chung; màn maintenance không báo thành công và không lộ dữ liệu cũ như dữ liệu mới |
| `403` | Hiện từ chối quyền rõ ràng; đặc biệt `TICKET_WORK_REQUIRES_TECHNICIAN`; không retry bằng endpoint/role khác |
| `404` | Detail hiển thị không tìm thấy; list/action không biến thành success |
| `409` | Hiện conflict/state transition thật, giữ nguyên ticket hiện tại |
| `500` / network | Hiện lỗi server/kết nối, kết thúc busy state, cho phép thử lại an toàn |

Kiểm role thủ công trên browser: Technician được giao; Technician khác; Manager trong vùng; SystemAdmin. Inspector/Analyst không có entry/action maintenance mới.

---

## 4. Verification sau CODE

1. Targeted Vitest cho các file maintenance/tower bị đổi.
2. `npm run lint:changed`.
3. `npm run check:arch` và `npm run check:policy`.
4. `npm run verify:all` một lần trước JUDGE/PR.
5. Manual browser: Console không lỗi; Network không có `/materials`; payload proof/status/close đúng contract; UI không màn trắng và lỗi BE hiện rõ.

---

## 5. Điều kiện đạt

- Tất cả `FR-001..FR-009` và `HC-01..HC-05` có test/kiểm chứng xanh.
- Không còn reference vật tư bị D-23 gỡ trong `src/`/test fixture liên quan.
- Không có request legacy/fallback, `N/A`, ảnh lỗi giả hoặc lỗi console trong luồng demo.
- Control Tower/Human Owner duyệt spec trước khi chuyển sang TEST; Independent Judge thực hiện ở chat sạch sau BUILD.
