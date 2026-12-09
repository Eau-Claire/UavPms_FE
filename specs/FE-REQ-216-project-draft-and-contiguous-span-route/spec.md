# FE-REQ-216: Draft inspection projects and contiguous spans

Status: FROZEN (Human Owner approved 2026-12-09)
Tier: 1

FR-001: Draft form saves in place, reuses the saved ID, and activates only on the primary create action. Activation errors preserve the draft and show the backend error. Active edits retain existing behavior.
FR-002: Draft detail links from the list and region detail lead to the edit form; project detail does not activate drafts.
FR-003: MF01 accepts one contiguous sequence-ordered section on the selected line. Extend the range at either end; reject deleting an interior tower or submitting a gap.
FR-004: MF01 and mission maps draw solid real span geometry, highlighting only spans with both endpoints selected. Fallback uses only the endpoints of the same returned span.

HC: Keep FE-only REST contract, local GIS, C-01 to C-07, EVN/PMIS UI, initial bundle < 900 kB. No BE/DB changes.
