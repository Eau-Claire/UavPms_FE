# [FE-REQ-215-ux-pilot-projects] Acceptance

- **Status**: `FROZEN`
- **Approved By / Date**: Human Owner / 2026-12-09

## 1. Test khóa mới & cập nhật được duyệt

| Mã | Given / When / Then | Test đích | Trạng thái |
|---|---|---|---|
| FR-001, FR-002 | `/projects/:id` render Status Tag `24px` cạnh H1 (`cursor: default`, không phải link/button), tách nút `Hủy đợt kiểm tra` (Danger Outline) khỏi cụm chính bằng `.head-actions-divider`, tối đa 1 nút Primary ngoài cùng bên phải (thứ tự `['Hủy đợt kiểm tra', 'Chỉnh sửa', 'Kích hoạt']` khi `Draft`). | `project-detail.spec.ts`, `project-detail-ux.spec.ts` | `[x] GREEN (LOCKED)` |
| FR-003 | Metadata Card tách riêng `Ngày bắt đầu`, `Ngày kết thúc dự kiến`, `Ngày kết thúc thực tế` (`—` khi `closedAt === null`, ngày UTC+7 khi có `closedAt`); `Mô tả` và `Lý do đóng sớm` (nếu có) nằm trong hàng full-width cuối Card. | `project-detail-ux.spec.ts` | `[x] GREEN (LOCKED)` |
| FR-004 | Cả 3 bảng có `<colgroup>`, `Mã cột` (Phạm vi cột & Cột chờ bay bù) và `Mã nhiệm vụ` dùng `<a class="code-link">` tới `/towers/:id` và `/missions/:id`; bảng `Cột chờ bay bù` luôn render `<footer class="app-pagination-footer">` kể cả khi `totalItems === 0`. | `project-detail-ux.spec.ts` | `[x] GREEN (LOCKED)` |
| FR-005..FR-008 | `/projects/new` & `/projects/:id/edit`: khi `Active`, hiện 1-line banner `.active-edit-banner`, nhãn/icon khóa trên `Mã đợt kiểm tra`/`Khu vực`/`Ngày bắt đầu`, nhãn `Đã chốt` chỉ trên tuyến đã lưu, giữ `disabled` (`Q2`); footer đặt `Hủy bỏ` bên trái và nút Primary bên phải; `cooperativeGestures` hiện thông báo tiếng Việt khi chặn cuộn chuột (`Q3`). | `project-form.spec.ts`, `project-form-ux.spec.ts` | `[x] GREEN (LOCKED)` |
| HC-01..HC-04 | Phạm vi file chỉ trong `project-detail/` & `project-form/`, không URL/font CDN ngoài, initial bundle `< 900 kB`, `verify:all` PASS. | `npm run verify:all` | `[x] PASS (897.33 kB)` |

## 2. Assertion cũ cập nhật theo quyết định đã duyệt

- `src/app/features/projects/pages/project-detail/project-detail.spec.ts:94` (Q1): đổi `['Chỉnh sửa', 'Kích hoạt', 'Hủy đợt kiểm tra']` → `['Hủy đợt kiểm tra', 'Chỉnh sửa', 'Kích hoạt']`. Không sửa bất kỳ assertion nào khác trong `project-detail.spec.ts` và không sửa `project-form.spec.ts`.

## 3. Lệnh xác nhận RED / GREEN

```text
npx ng test --watch=false --include=src/app/features/projects/pages/project-detail/project-detail.spec.ts --include=src/app/features/projects/pages/project-detail/project-detail-ux.spec.ts --include=src/app/features/projects/pages/project-form/project-form-ux.spec.ts
CI=true npm run verify:all
```

## 4. Tinh chỉnh vòng 2 (Human Owner Approved 2026-12-09)

- `project-form-ux.spec.ts`: bỏ kiểm `.field-lock-badge` / `.line-locked-badge`, khẳng định count = 0 khi `Active` (`V2-01`).
- `project-detail.spec.ts`: bổ sung click Tab 2 trước kiểm `MS-1` và click Tab 3 trước kiểm bảng `Cột chờ bay bù` (`V2-04`).
- `project-detail-ux.spec.ts`: cập nhật theo `V2-02..V2-04` (H1 = Tên đợt, status chữ màu ngữ nghĩa không pill/box, không divider, 8 ô 2×4, 3 tab `pageSize = 10`, toolbar Tab 1, Tab 2, và search/sort Tab 3).
