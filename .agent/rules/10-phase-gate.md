---
trigger: always_on
---

# Phase Gate (Antigravity) — Fast Lane: 1 REQ = 1 phiên BUILD + 1 phiên JUDGE

Antigravity không chạy hook `.claude/hooks/` và không đọc `SDD_PHASE`. Luật này giữ đúng `C-07` (spec `FROZEN` → test khóa trước → code) nhưng **gộp các pha vào 1 conversation**, chỉ dừng ở 1 điểm duyệt và 1 điểm kết thúc.

## 1. Mở đầu — in STATUS

```
STATUS | repo: <FE|BE> | branch: <git branch --show-current> | REQ: <ID> | Tier: <1|2|3> | Bước: <PLAN|TEST|CODE|VERIFY|JUDGE>
```

- Branch là `main` hoặc khác branch người dùng chỉ định → **dừng, hỏi**. Không tự tạo/chuyển branch.
- Tier 1 = Auth, GIS, RBAC, Upload, State machine, Schema/Migration; Tier 2 = nghiệp vụ/UI; Tier 3 = sửa chữ/style.
- In lại STATUS mỗi khi đổi Bước (1 dòng, không cần chờ người dùng).

## 2. Phiên BUILD (1 conversation cho 1 REQ)

| Bước | Làm gì | Được sửa | Dừng? |
|---|---|---|---|
| `PLAN` | Đọc contract + code liên quan, viết/cập nhật `specs/<REQ-ID>/` (spec ngắn: FR EARS, HC, contract, out-of-scope; `acceptance.md`), dòng `RTM.md`, `HANDOFF.md` nếu đổi contract. Liệt kê câu hỏi mở kèm khuyến nghị. | `specs/<REQ-ID>/`, `specs/RTM.md`, `docs/**` | **CÓ — điểm duyệt duy nhất** (khối `🟡 CHỜ DUYỆT`) |
| `TEST` | Sau khi được duyệt: đổi spec `FROZEN`, viết test map FR/HC, chạy cho thấy FAIL đúng lý do (không phải lỗi compile), append vào `.claude/locked-tests.txt`. | test, stub rỗng trong `src/`, `.claude/locked-tests.txt`, Status trong spec/acceptance/RTM | Không — in 1 dòng `✔ TEST LOCKED: <n> fail đúng lý do` rồi đi tiếp |
| `CODE` | Code tới khi test xanh. **Cấm sửa test đã khóa ở bước TEST và cấm sửa `specs/`.** Test sai thật → dừng, báo, chờ người dùng. | `src/**`, test chưa khóa | Không |
| `VERIFY` | Chạy lệnh verify của repo (build + test + lint/policy/arch), BE thì xuất lại `openapi.json`/`api-index.md` khi đổi contract. | `docs/contracts/` (BE), `specs/RTM.md` | **CÓ — kết thúc** (khối `⏸ XONG BUILD`) |

- **Điểm duyệt**: người dùng trả lời câu hỏi mở và/hoặc gõ `DUYỆT <REQ-ID>` (hoặc `DUYỆT FROZEN <REQ-ID>`). Chỉ khi tin nhắn hiện tại có cụm này agent mới được đổi `Status: FROZEN` (`spec.md`, `Approved By/Date` trong `acceptance.md`, Status trong `RTM.md`). Còn câu hỏi mở chưa trả lời → không đổi, hỏi lại.
- Người dùng có thể trả lời câu hỏi + `DUYỆT` trong cùng 1 tin: agent ghi quyết định vào spec rồi đổi `FROZEN` và chạy tiếp TEST → CODE → VERIFY.
- Tier 2: spec có thể chỉ gồm FR + acceptance ngắn; test targeted. Tier 3: bỏ spec, plan trong chat, code + test targeted, vẫn dừng 1 lần ở PLAN nếu đổi hành vi.
- Bước TEST xong → commit riêng file test + `locked-tests.txt` (`test(<REQ-ID>): lock red tests`) để có mốc chứng minh không sửa test trong CODE (được phép, coi như người dùng đã yêu cầu khi gõ `DUYỆT`).
- **Migration (C-03)**: chỉ tạo file migration EF trong `OperationsService` + chạy test trên DB test (Testcontainers/local test DB). **Cấm** `dotnet ef database update` hay SQL tay vào DB dùng chung/production; áp DB thật chỉ qua GitHub Actions (`ef-core-migrations.yml`) sau merge — ghi vào khối kết thúc.
- **Test PostgreSQL (BE)**: test dùng `PostgresFixture`/Testcontainers tự bỏ qua khi thiếu Docker → "PASS" giả. VERIFY BE phải chạy `dotnet test` với biến môi trường `CI=true` (thiếu Docker sẽ FAIL thật). Không có Docker → ghi rõ "chưa chạy test PostgreSQL", KHÔNG báo PASS toàn solution.
- **Swarm / nhiều agent song song**: được dùng cho việc độc lập, không sửa chung file: khảo sát code ở PLAN; chạy song song build/test/xuất openapi ở VERIFY; JUDGE tách `qa-contract-verifier` và `pr-review-judge`. Ở CODE chỉ chia khi file không giao nhau (vd. agent A: Domain+EF+migration, agent B: Controller+Ocelot sau khi A xong). **Không** để agent viết test và agent viết code chạy song song; chỉ 1 agent được tạo migration.
- Gặp mâu thuẫn `constitution.md` hoặc quyết định nghiệp vụ mới giữa chừng → **dừng, liệt kê (mã `C-xx`), đề xuất 1 phương án, chờ**.

Khối điểm duyệt:
```
🟡 CHỜ DUYỆT — <REQ-ID>
Plan: <3–6 gạch đầu dòng: bảng/route/DTO/file chính sẽ đổi>
Files spec: <đường dẫn>
Câu hỏi mở (kèm khuyến nghị): <Q1: ... → đề xuất ...> | "không"
👉 Trả lời câu hỏi (nếu có) + gõ: DUYỆT <REQ-ID>
```

Khối kết thúc:
```
⏸ XONG BUILD — <REQ-ID>
Files: <src / test / docs đã đổi>
Test khóa: <đường dẫn đã append locked-tests>
Lệnh đã chạy: <lệnh> → <PASS/FAIL + dòng lỗi chính>
Còn tồn / cần Human Owner: <danh sách hoặc "không">
👉 Commit (nếu người dùng yêu cầu) rồi mở conversation MỚI cho JUDGE:
"REPO … | BRANCH … | Bước: JUDGE | REQ-ID … | SKILL: pr-review-judge + qa-contract-verifier — review diff <base>..HEAD theo specs/<REQ-ID>/"
```

## 3. Phiên JUDGE (conversation mới, độc lập)

- Chỉ đọc + chạy lệnh kiểm tra; không sửa file. Kết luận `PASS` / `FIX` (tối đa 1 vòng sửa, sửa ở phiên BUILD mới hoặc tiếp phiên BUILD cũ).

## 4. Luôn cấm

- Tự review/tự duyệt việc của chính mình trong phiên BUILD.
- `git commit`/`push`/`merge`/`rebase`/`reset` khi người dùng chưa yêu cầu rõ trong tin nhắn hiện tại; không bao giờ commit lên `main`.
- Đổi hợp đồng REST/DB ở FE trước BE: BE sửa + xuất lại `openapi.json`/`api-index.md` trước; FE chỉ chép nguyên văn sau khi BE commit (ghi `HANDOFF.md`).
- Sửa assertion của test đã khóa để cho xanh; nới/xóa test cũ không được Human Owner duyệt.
