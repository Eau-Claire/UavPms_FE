# Acceptance: FE-REQ-205
Status: FROZEN
Approved By: Human Owner, 2026-12-09 (Q1–Q5).

| Rule | Given / When / Then |
|---|---|
| FR-001 | A mission contains a zero-defect image, video and captured frame: all are visible, AI/review states are separate. HTTP 401/403/404/500 never yield a success or a synthetic zero. |
| FR-002 | Analyst/Admin can mark a pending image clean and see refreshed data; non-reviewers see none of the three review mutations. |
| FR-003 | Capture the ready video at its current time; submit the JPEG and timestamp. Unready or denied canvas produces a clear error without a POST. Failed HTTP mutations are shown. |
| FR-004 | Manual anomaly sends selected category and either a tower or span, never both; missing inputs do not send. |
| FR-005 | A reviewed image qualifies even if AI failed; stale state and the BE 409 get a specific explanation, not success. |
| FR-006 | Manager/Admin see cancel in InProgress; blank reason is not sent; trimmed reason travels in the body and the backend's 400 is translated. |
| HC-01 | npm run verify:all and npm run verify:harness pass; no locked assertion or contract edit and the initial total is below 890 kB. |
