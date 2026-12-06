---
trigger: always_on
---

# Phase Gate (Antigravity) — dừng và nhắc tách phiên

Antigravity không chạy hook `.claude/hooks/` và không đọc `SDD_PHASE`. Luật này thay hook bằng kỷ luật: **mỗi conversation = 1 pha, hết pha phải dừng và nhắc người dùng.**

## 1. Mở đầu mỗi yêu cầu — in khối STATUS rồi mới làm

```
STATUS | repo: <FE|BE> | branch: <git branch --show-current> | REQ: <ID hoặc "chưa có"> | Tier: <1|2|3> | Pha: <SPEC|RED|CODE|JUDGE>
```

- Branch là `main`, hoặc khác branch người dùng chỉ định → **dừng, hỏi**. Không tự tạo/chuyển branch.
- Người dùng không nói pha → suy từ yêu cầu, in ra và hỏi xác nhận trước khi sửa file.
- Tier 1 = Auth, GIS, RBAC, Upload, State machine, Schema/Migration; Tier 2 = nghiệp vụ/UI; Tier 3 = sửa chữ/style.

## 2. Pha nào được sửa gì

| Pha | Được sửa | Cấm sửa | Skill |
|---|---|---|---|
| `SPEC` | `specs/<REQ-ID>/`, `specs/RTM.md`, `docs/**` (constitution chỉ khi người dùng duyệt rõ) | `src/**`, test | `spec-contract-architect` |
| `RED` | file test mới/sửa; append đường dẫn vào `.claude/locked-tests.txt` | `src/**` (trừ stub rỗng để compile), `specs/**` | `tdd-red-author` |
| `CODE` | `src/**`, file test **chưa** khóa | `specs/**`, constitution, test trong `.claude/locked-tests.txt` | skill feature của repo |
| `JUDGE` | không sửa gì (chỉ đọc + chạy lệnh kiểm tra) | mọi file | `pr-review-judge`, `qa-contract-verifier` |

- Chỉ sang `RED`/`CODE` khi `spec.md` có `Status: FROZEN`. **Agent không tự đổi sang `FROZEN`** — đó là việc của Human Owner.
- Tier 3 được gộp SPEC+CODE trong 1 phiên (1 chat + test targeted), nhưng vẫn in STATUS.

## 3. Hết pha — BẮT BUỘC dừng

Không tự chuyển sang pha sau trong cùng conversation. Kết thúc bằng đúng khối sau:

```
⏸ HẾT PHA <X> — <REQ-ID>
Files: <danh sách đường dẫn đã tạo/sửa>
Lệnh đã chạy: <lệnh> → <PASS/FAIL + dòng lỗi chính>
Câu hỏi mở / cần Human Owner: <danh sách hoặc "không">
Việc của người dùng: <ví dụ: duyệt spec và đổi Status=FROZEN; commit; mở conversation mới>
👉 Mở conversation MỚI và dán:
"<prompt ngắn cho pha kế: repo, branch, REQ-ID, pha, skill cần nạp, file cần đọc>"
```

## 4. Luôn cấm

- Tự review/tự duyệt việc của chính mình → luôn nhắc mở conversation mới với `pr-review-judge`.
- `git commit`/`push`/`merge`/`rebase`/`reset` khi người dùng chưa yêu cầu rõ trong tin nhắn hiện tại; không bao giờ commit lên `main`.
- Đổi hợp đồng REST/DB ở FE trước BE: BE sửa + xuất lại `openapi.json`/`api-index.md` trước; FE chỉ chép nguyên văn sau khi BE commit (ghi `HANDOFF.md`).
- Yêu cầu của người dùng mâu thuẫn `constitution.md` → **không tự chọn**: liệt kê mâu thuẫn (mã `C-xx`), đề xuất, dừng chờ Human Owner.
