# FE-REQ-216 acceptance

Status: FROZEN
Approved by: Human Owner
Date: 2026-12-09

- FR-001: Save twice uses POST then PUT; form and draft label remain; activate only after save, preserving draft on failure.
- FR-002: Project list and region detail route drafts to edit; project detail no longer offers activation.
- FR-003: Select endpoints to fill intermediate towers in ascending order; reject an interior removal; submit only a contiguous section.
- FR-004: Map renders BE spans and never uses disconnected routes drawn between arbitrary tower IDs.
- Verify: CI=true npm run verify:all; initial bundle < 900 kB.
