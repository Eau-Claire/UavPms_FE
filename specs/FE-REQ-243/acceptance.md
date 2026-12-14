# [FE-REQ-243] Agreed Acceptance Test List (Gate 5 — Locked TDD)

- **Status**: `FROZEN`
- **Approved By (QA/PO)**: Human Owner (Bu) — `DUYỆT FROZEN FE-REQ-243` (Q-243 Phương án (a))
- **Approved Date**: `2026-12-13`

---

## 1. Bảng Ánh xạ `FR-xxx` / `HC-xx` ↔ Test Case (Given-When-Then)

| Mã Spec | Kịch bản Gherkin (Given / When / Then) | Loại Test & File Đích | Trạng thái |
|---|---|---|---|
| `FR-001` | **Given** mission có `spans: []` và `targets` gồm `t1, t2, t3` (thuộc cùng 1 tuyến `line-1`) **When** `drawMissionSpans` và `LinesApi.getSpansForTowerLine('t1')` chạy **Then** gọi `GET /towers/t1` lấy `transmissionLineId: 'line-1'`, gọi `GET /spans?transmissionLineId=line-1` đúng 1 lần, và không gọi lại khi vẽ lại cùng tập `targets` | `Vitest` (`src/app/features/missions/pages/mission-detail/mission-detail-243-spans.spec.ts`) | `[ ] RED -> GREEN` |
| `FR-002` | **Given** `listAllSpans('line-1')` trả về 4 khoảng cột (2 khoảng giữa `t1-t2-t3`, 1 khoảng ngoài phạm vi `t3-t4`, 1 khoảng `isActive: false`) **When** `drawMissionSpans` render **Then** `flight-span-context` vẽ khoảng active của tuyến (`#94a3b8`, `2px`) và `flight-span-selection` chỉ vẽ 2 khoảng giữa `t1-t2-t3` (`#164397`, `4px`) với nguyên `LineString` từ `SpanGeometryDto` | `Vitest` (`mission-detail-243-spans.spec.ts`) | `[ ] RED -> GREEN` |
| `FR-003` + `HC-02` | **Given** `GET /towers/{id}` hoặc `GET /spans` trả HTTP `403` / `500` **When** `drawMissionSpans` chạy **Then** không vẽ dây giả lên map và gọi `ToastService.error(...)` | `Vitest` (`mission-detail-243-spans.spec.ts`) | `[ ] RED -> GREEN` |
| `HC-01` + `HC-03` | **Given** nhiệm vụ có `< 2` cột mục tiêu hoặc component bị destroy **When** `drawMissionSpans` chạy hoặc hủy **Then** không gọi `/spans`, không phát request bản đồ ngoài, và unsubscribe sạch | `Vitest` (`mission-detail-243-spans.spec.ts`) | `[ ] RED -> GREEN` |

---

## 2. Test Khóa Cũ Cần Supersede

- Không (`assessment-span-route.spec.ts` giữ nguyên 100%).

---

## 3. Static Gates

- `npm run check:policy`, `npm run check:arch`, `npm run lint:changed`, targeted Vitest và `npm run verify:all` pass 100%.
