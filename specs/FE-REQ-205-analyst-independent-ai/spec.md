# FE-REQ-205 — Analyst independent AI review
Status: FROZEN
Risk Tier: 1
Approved By: Human Owner (2026-12-09; pre-approved Q1–Q5 in the build request).

- FR-001: From mission detail, open the media review workspace; GET /inspections/mission/{missionId} displays pictures, videos, and stored frames (including media without anomalies), separately showing AI and review state. A failed request is an error, not empty data.
- FR-002: Analyst and SystemAdmin may mark media clean; refresh from the server after a successful write. Other roles do not see write actions. BE owns mission access and eligibility.
- FR-003: For a ready video, capture the current frame as JPEG 0.92 and send multipart fields file and timestampSeconds. Video loading, cross-origin canvas restrictions, encoding failures and HTTP failures must be shown. Render the resulting child frame from refreshed data.
- FR-004: Analyst and SystemAdmin may file a manual anomaly against media/frame using exactly one mission Tower or Span plus a defect-category code, explicit Normal/Emergency severity and description of 10–500 trimmed characters per BE validation. Keep BE validation and server-generated status authoritative.
- FR-005: Completion accepts an AI-completed or reviewed media item. Translate the server's mission completion 409 into an actionable Vietnamese message; do not infer that every item has to be processed.
- FR-006: Manager and SystemAdmin can cancel an InProgress mission only with a trimmed nonblank reason; handle the server's 400 CANCEL_REASON_REQUIRED explicitly.
- HC-01: Follow C-01..C-07 and EVN/PMIS v3; only render real state; no client-side alteration of permissions, no confidential logging, initial bundle under 890 kB.

Contract resolution (Q2): Route and multipart names follow the committed API index and OpenAPI, corroborated by BE MissionMediaReviewController: /missions/{missionId}/media/{mediaId}/{mark-clean|captured-frames|manual-anomalies}, timestampSeconds. No alternate /inspections write routes or frameTimeSeconds field. Existing GET /missions/{id} and /defect-categories supply picker data. Do not edit docs/contracts/.

Out of scope: deployments, new REST contracts, AI reruns, telemetry changes, global UI redesign, existing locked-test changes.
