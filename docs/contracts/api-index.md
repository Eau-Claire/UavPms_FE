# API Index (generated — KHÔNG sửa tay)

> Sinh bởi `node scripts/sync/generate-api-index.mjs` từ `docs/contracts/openapi.json` (OpenAPI 3.0.1, `UAV PMS API` 1.0.0). Path bỏ tiền tố `/api/v1`.
> **148 path / 189 operation.** Thiếu response schema 200: **116/189**; thiếu đủ `400/401/403/404` trong `[ProducesResponseType]`: **128/189**.
> Luật: tra bảng này **trước** khi thêm/sửa endpoint. Route trong mục Cảnh báo là legacy — cấm gọi thêm hoặc nhân bản.

## Cảnh báo Route Trùng Lặp / Legacy (Cấm gọi thêm hoặc nhân bản)

| Mã | Vấn đề | Route liên quan | Hướng xử lý |
|---|---|---|---|
| W-01 | Cụm chồng chéo — Kiểm định kỹ thuật UAV (BIST/FC/nhập tay) | `POST /drones/{id}/basic-technical-check`<br>`GET /drones/{id}/technical-inspections`<br>`POST /drone-technical-inspections`<br>`GET /drone-technical-inspections/drone/{droneId}/latest`<br>`GET /uavs/{droneId}/inspections`<br>`POST /uavs/{droneId}/inspections`<br>`GET /uavs/{droneId}/inspections/latest` | Chuẩn duy nhất: ghi `POST /uavs/{droneId}/inspections`, đọc `GET /uavs/{droneId}/inspections[/latest]` (BE-REQ-101 Contract Lock). Không thêm biến thể mới. |
| W-02 | Cụm chồng chéo — AI detections / anomalies | `GET /missions/{missionId}/ai-analysis/detections`<br>`PUT /missions/{missionId}/ai-analysis/detections/{detectionId}/review`<br>`GET /anomalies`<br>`GET /anomalies/{id}`<br>`PUT /anomalies/{id}/tower`<br>`GET /anomalies/{id}/tower-suggestions`<br>`PUT /anomalies/{id}/validate`<br>`GET /anomalies/pending`<br>`GET /missions/{id}/detections`<br>`POST /missions/{missionId}/detections/{detectionId}/review`<br>`PUT /missions/{missionId}/detections/{detectionId}/review` | Chuẩn duy nhất: đọc theo mission: `/missions/{missionId}/ai-analysis/detections`; duyệt từng lỗi: `/anomalies/{id}/*`. Không thêm biến thể mới. |
| W-03 | Cụm chồng chéo — Upload media nhiệm vụ | `POST /ai-analysis/upload`<br>`POST /inspections/upload`<br>`POST /missions/{id}/media` | Chuẩn duy nhất: `POST /missions/{id}/media`. Không thêm biến thể mới. |
| W-04 | Cụm chồng chéo — Danh sách thông báo | `GET /notifications`<br>`GET /notifications/history` | Chuẩn duy nhất: `GET /notifications`. Không thêm biến thể mới. |
| W-05 | Cụm chồng chéo — Đóng hồ sơ Pre-Mission | `POST /pre-mission-assessments/{id}/consume`<br>`POST /pre-mission-assessments/{id}/mark-completed` | Chuẩn duy nhất: `POST /pre-mission-assessments/{id}/create-mission` (tự tiêu thụ hồ sơ). Không thêm biến thể mới. |
| W-06 | Hành động thiếu `{id}` trên path — `/missions/{id}/assignments/reassign` | `POST /missions/{id}/assignments/reassign`<br>`POST /missions/{id}/assignments/{assignmentId}/reassign` | Dùng `/missions/{id}/assignments/{assignmentId}/reassign` (id phần tử nằm trên path, không trong body). |
| W-07 | Bí danh method — `/missions/{id}/drone` | `POST /missions/{id}/drone`<br>`PUT /missions/{id}/drone` | Giữ 1 method chuẩn (PUT cho cập nhật, POST cho hành động); method còn lại là legacy. |
| W-08 | Bí danh method — `/missions/{id}/priority` | `PATCH /missions/{id}/priority`<br>`PUT /missions/{id}/priority` | Giữ 1 method chuẩn (PUT cho cập nhật, POST cho hành động); method còn lại là legacy. |
| W-09 | Cùng request schema `identity_RefreshTokenRequest` trên nhiều route | `POST /auth/refresh-token`<br>`POST /auth/validate-session` | Kiểm tra có phải 2 tên cho 1 hành động; nếu đúng, giữ 1 route. |
| W-10 | Cùng request schema `operations_PostponeAssignmentRequest` trên nhiều route | `POST /missions/{id}/assignments/postpone`<br>`POST /missions/{id}/postpone` | Kiểm tra có phải 2 tên cho 1 hành động; nếu đúng, giữ 1 route. |
| W-11 | Schema `operations_DroneTelemetryDto` dùng snake_case (16 field: drone_id, flight_mode, alt_relative_m, alt_msl_m…) | `GET /drones/{droneCode}/telemetry/latest` | Vi phạm `C-05` camelCase. Không thêm field snake_case mới; đổi tên cần mục HANDOFF + FE cùng đợt. |
| W-12 | Phân trang lệch chuẩn: `pageIndex` (3 route) vs `page` (17 route) | `GET /anomalies`<br>`GET /anomalies/pending`<br>`GET /maintenance/tickets` | Chuẩn `page`/`pageSize` 1-based (`C-05`). Route mới cấm dùng `pageIndex`. |

## Bảng tra cứu

| Method | Path | Tag | Request Schema | Response Schema | Notes |
|---|---|---|---|---|---|
| GET | `/ai-analysis/{id}` | AIAnalysis | — | — |  |
| POST | `/ai-analysis/upload` | AIAnalysis | multipart(files, file, missionId, towerId, analysisType, preferredModel, notes) | — | W-03 |
| GET | `/missions/{missionId}/ai-analysis/detections` | AIAnalysis | — | — | W-02 |
| PUT | `/missions/{missionId}/ai-analysis/detections/{detectionId}/review` | AIAnalysis | aiinspection_ReviewMissionAiDetectionRequest | — | W-02 |
| POST | `/missions/{missionId}/ai-analysis/from-media/{mediaId}` | AIAnalysis | — | — | q: analysisType,preferredModel,notes |
| GET | `/anomalies` | Anomalies | — | aiinspection_ApiResponse | W-02; W-12; q: pageIndex,pageSize,status,search |
| GET | `/anomalies/{id}` | Anomalies | — | aiinspection_ApiResponse | W-02 |
| PUT | `/anomalies/{id}/tower` | Anomalies | aiinspection_AssignAnomalyTowerRequest | aiinspection_ApiResponse | W-02 |
| GET | `/anomalies/{id}/tower-suggestions` | Anomalies | — | aiinspection_ApiResponse | W-02; q: radiusMeters,limit |
| PUT | `/anomalies/{id}/validate` | Anomalies | aiinspection_AnomalyValidateRequestDto | aiinspection_ApiResponse | W-02 |
| GET | `/anomalies/pending` | Anomalies | — | aiinspection_ApiResponse | W-02; W-12; q: pageIndex,pageSize,search |
| GET | `/audit-logs` | Audit | — | — | q: page,pageSize,search,tableName,actionType |
| POST | `/auth/login` | Auth | identity_LoginRequest | — |  |
| POST | `/auth/otp/send` | Auth | identity_SendOtpRequest | — |  |
| POST | `/auth/otp/verify` | Auth | identity_VerifyOtpRequest | — |  |
| POST | `/auth/refresh-token` | Auth | identity_RefreshTokenRequest | — | W-09 |
| POST | `/auth/reset-password` | Auth | identity_ResetPasswordRequest | — |  |
| POST | `/auth/validate-session` | Auth | identity_RefreshTokenRequest | — | W-09 |
| GET | `/defect-categories` | DefectCategories | — | aiinspection_ApiResponse |  |
| GET | `/drones` | Drones | — | — | q: search,operationalStatus,status,technicalHealth,regionId,availableOnly,detailed,includeInactive |
| POST | `/drones` | Drones | operations_CreateUavRequest | operations_UavDetailsDto |  |
| GET | `/drones/{droneCode}/telemetry/latest` | Drones | — | operations_DroneTelemetryDto | W-11 |
| DELETE | `/drones/{droneId}/flight-controller` | Drones | — | — |  |
| GET | `/drones/{droneId}/flight-controller` | Drones | — | operations_FlightControllerBindingDto |  |
| POST | `/drones/{droneId}/flight-controller` | Drones | operations_PairFlightControllerRequest | operations_FlightControllerBindingDto |  |
| GET | `/drones/{droneId}/flight-controller/history` | Drones | — | — |  |
| DELETE | `/drones/{id}` | Drones | — | — |  |
| GET | `/drones/{id}` | Drones | — | — | q: live |
| PUT | `/drones/{id}` | Drones | operations_UpdateUavRequest | operations_UavDetailsDto |  |
| POST | `/drones/{id}/basic-technical-check` | Drones | operations_BasicTechnicalCheckRequest | operations_DroneTechnicalInspectionSummaryDto | W-01 |
| GET | `/drones/{id}/status` | Drones | — | — |  |
| GET | `/drones/{id}/technical-inspections` | Drones | — | — | W-01; q: page,pageSize |
| GET | `/drones/available` | Drones | — | — |  |
| GET | `/drones/eligible` | Drones | — | — | q: assessmentId |
| GET | `/drones/estimate-gis-scope` | Drones | — | operations_GisDroneEstimationResult | q: assessmentId,corridorLengthKm,assetCount,regionId |
| POST | `/drones/estimate-gis-scope` | Drones | operations_GisDroneEstimationRequest | operations_GisDroneEstimationResult |  |
| POST | `/drone-technical-inspections` | DroneTechnicalInspection | operations_DroneInspectionSubmitRequest | — | W-01 |
| GET | `/drone-technical-inspections/drone/{droneId}/latest` | DroneTechnicalInspection | — | — | W-01 |
| GET | `/uavs/{droneId}/inspections` | DroneTechnicalInspection | — | — | W-01 |
| POST | `/uavs/{droneId}/inspections` | DroneTechnicalInspection | operations_DroneInspectionSubmitRequest | — | W-01 |
| GET | `/uavs/{droneId}/inspections/latest` | DroneTechnicalInspection | — | — | W-01 |
| GET | `/field-reports` | FieldReports | — | aiinspection_ApiResponse | q: page,pageSize,status,severity,targetAssetType,regionId,search |
| POST | `/field-reports` | FieldReports | multipart(targetAssetType, towerId, spanId, categoryCode, severity, description, sourceTicketId, files) | aiinspection_ApiResponse |  |
| GET | `/flight-controllers/{uid}/drone` | FlightControllers | — | operations_FlightControllerResolveResponseDto |  |
| GET | `/gis/infrastructure` | Gis | — | operations_ApiResponse | q: administrativeAreaId |
| GET | `/inspections/mission/{missionId}` | Inspection | — | operations_ApiResponse |  |
| GET | `/inspections/report/{id}` | Inspection | — | — |  |
| POST | `/inspections/upload` | Inspection | multipart(missionId, capturedAt, latitude, longitude, file) | — | W-03 |
| GET | `/projects` | InspectionProject | — | operations_ApiResponse | q: page,pageSize,regionId,status,search |
| POST | `/projects` | InspectionProject | operations_CreateInspectionProjectRequest | operations_ApiResponse |  |
| GET | `/projects/{id}` | InspectionProject | — | operations_ApiResponse |  |
| PUT | `/projects/{id}` | InspectionProject | operations_UpdateInspectionProjectRequest | operations_ApiResponse |  |
| POST | `/projects/{id}/activate` | InspectionProject | — | operations_ApiResponse |  |
| POST | `/projects/{id}/cancel` | InspectionProject | operations_CancelInspectionProjectRequest | operations_ApiResponse |  |
| POST | `/projects/{id}/complete` | InspectionProject | operations_CompleteInspectionProjectRequest | operations_ApiResponse |  |
| GET | `/projects/{id}/makeup-towers` | InspectionProject | — | operations_ApiResponse | q: page,pageSize |
| PUT | `/projects/{id}/towers` | InspectionProject | operations_UpdateProjectTowersRequest | operations_ApiResponse |  |
| GET | `/maintenance/tickets` | MaintenanceTicket | — | operations_ApiResponse | W-12; q: page,pageIndex,pageSize,status,priority,search |
| POST | `/maintenance/tickets` | MaintenanceTicket | operations_CreateMaintenanceTicketRequest | operations_ApiResponse |  |
| GET | `/maintenance/tickets/{id}` | MaintenanceTicket | — | operations_ApiResponse |  |
| PUT | `/maintenance/tickets/{id}/assign` | MaintenanceTicket | operations_AssignTechnicianRequest | operations_ApiResponse |  |
| PUT | `/maintenance/tickets/{id}/close` | MaintenanceTicket | operations_CloseMaintenanceTicketRequest | operations_ApiResponse |  |
| PUT | `/maintenance/tickets/{id}/due-date` | MaintenanceTicket | operations_ExtendTicketDueDateRequest | operations_ApiResponse |  |
| POST | `/maintenance/tickets/{id}/proof` | MaintenanceTicket | multipart(file, technicianNotes, proofType) | operations_ApiResponse |  |
| PUT | `/maintenance/tickets/{id}/status` | MaintenanceTicket | operations_UpdateTicketStatusRequest | operations_ApiResponse |  |
| GET | `/maintenance/tickets/my` | MaintenanceTicket | — | operations_ApiResponse |  |
| GET | `/maintenance/tickets/technicians` | MaintenanceTicket | — | operations_ApiResponse | q: ticketId |
| GET | `/missions` | Mission | — | — | q: page,pageSize,search,status,priority,sortBy,sortDescending |
| DELETE | `/missions/{id}` | Mission | — | — |  |
| GET | `/missions/{id}` | Mission | — | — |  |
| PUT | `/missions/{id}` | Mission | operations_UpdateMissionRequest | — |  |
| GET | `/missions/{id}/activities` | Mission | — | — |  |
| POST | `/missions/{id}/activities` | Mission | operations_CreateMissionActivityRequest | — |  |
| GET | `/missions/{id}/assignments` | Mission | — | — |  |
| POST | `/missions/{id}/assignments` | Mission | operations_MissionAssignmentRequest | — |  |
| DELETE | `/missions/{id}/assignments/{assignmentId}` | Mission | — | — |  |
| POST | `/missions/{id}/assignments/{assignmentId}/reassign` | Mission | operations_ReassignAssignmentRequest | — | W-06 |
| POST | `/missions/{id}/assignments/accept` | Mission | — | — |  |
| POST | `/missions/{id}/assignments/postpone` | Mission | operations_PostponeAssignmentRequest | — | W-10 |
| POST | `/missions/{id}/assignments/reassign` | Mission | operations_ReassignAssignmentRequest | — | W-06 |
| POST | `/missions/{id}/cancel` | Mission | operations_CancelMissionRequest | operations_ApiResponse |  |
| POST | `/missions/{id}/check-in` | Mission | operations_MissionCheckInRequest | — |  |
| GET | `/missions/{id}/communications` | Mission | — | — |  |
| POST | `/missions/{id}/communications` | Mission | operations_SendCommunicationRequest | — |  |
| POST | `/missions/{id}/complete` | Mission | — | operations_ApiResponse |  |
| POST | `/missions/{id}/confirm` | Mission | operations_ConfirmMissionRequest | — |  |
| GET | `/missions/{id}/detections` | Mission | — | — | W-02; q: status,mediaType,isEmergency |
| POST | `/missions/{id}/dispatch` | Mission | operations_DispatchDraftMissionRequest | — |  |
| GET | `/missions/{id}/draft` | Mission | — | — |  |
| PUT | `/missions/{id}/draft` | Mission | operations_UpdateDraftMissionRequest | — |  |
| POST | `/missions/{id}/drone` | Mission | operations_MissionDroneRequest | — | W-07 |
| PUT | `/missions/{id}/drone` | Mission | operations_MissionDroneRequest | — | W-07 |
| POST | `/missions/{id}/flight-log` | Mission | operations_UploadFlightLogRequest | — |  |
| GET | `/missions/{id}/flight-logs` | Mission | — | — |  |
| GET | `/missions/{id}/incidents` | Mission | — | — |  |
| POST | `/missions/{id}/incidents` | Mission | operations_SubmitIncidentReportRequest | — |  |
| GET | `/missions/{id}/maintenance-tasks` | Mission | — | — |  |
| POST | `/missions/{id}/media` | Mission | multipart(capturedAt, latitude, longitude, file) | — | W-03 |
| POST | `/missions/{id}/postpone` | Mission | operations_PostponeAssignmentRequest | — | W-10 |
| PATCH | `/missions/{id}/priority` | Mission | operations_UpdateMissionPriorityRequest | — | W-08 |
| PUT | `/missions/{id}/priority` | Mission | operations_UpdateMissionPriorityRequest | — | W-08 |
| POST | `/missions/{id}/remind` | Mission | operations_RemindMissionRequest | — |  |
| POST | `/missions/{id}/resume` | Mission | operations_ResumeMissionRequest | — |  |
| POST | `/missions/{id}/scope/resolve` | Mission | operations_MissionScopeRequest | — |  |
| POST | `/missions/{id}/start` | Mission | — | — |  |
| POST | `/missions/{id}/suspend` | Mission | operations_SuspendMissionRequest | — |  |
| PUT | `/missions/{id}/targets/{towerId}/inspection` | Mission | operations_RecordTargetProgressRequest | — |  |
| PUT | `/missions/{id}/towers` | Mission | operations_MissionAssetsRequest | — |  |
| POST | `/missions/{missionId}/detections/{detectionId}/review` | Mission | operations_ReviewDetectionRequest | — | W-02 |
| PUT | `/missions/{missionId}/detections/{detectionId}/review` | Mission | operations_ReviewDetectionRequest | — | W-02 |
| POST | `/missions/check-resource-conflicts` | Mission | operations_CheckResourceConflictsRequest | — |  |
| GET | `/missions/my` | Mission | — | — |  |
| POST | `/missions/{missionId}/media/{mediaId}/captured-frames` | MissionMediaReview | multipart(file, timestampSeconds) | aiinspection_ApiResponse |  |
| POST | `/missions/{missionId}/media/{mediaId}/manual-anomalies` | MissionMediaReview | aiinspection_CreateManualAnomalyRequest | aiinspection_ApiResponse |  |
| POST | `/missions/{missionId}/media/{mediaId}/mark-clean` | MissionMediaReview | — | aiinspection_ApiResponse |  |
| GET | `/monitor/alerts` | Monitor | — | — |  |
| GET | `/monitor/defects-statistics` | Monitor | — | — |  |
| GET | `/monitor/inspections` | Monitor | — | — | q: missionId,isDefect,fromDate,toDate,page,pageSize |
| GET | `/monitor/mission-status` | Monitor | — | — |  |
| GET | `/monitor/recent-defects` | Monitor | — | — | q: page,pageSize |
| GET | `/monitor/summary` | Monitor | — | — |  |
| GET | `/notifications` | Notification | — | — | W-04; q: userId,limit |
| DELETE | `/notifications/{id}` | Notification | — | — |  |
| GET | `/notifications/{id}` | Notification | — | — |  |
| PUT | `/notifications/{id}/read` | Notification | — | — |  |
| GET | `/notifications/history` | Notification | — | — | W-04; q: userId,limit |
| GET | `/notifications/unread-count` | Notification | — | — | q: userId |
| GET | `/pre-mission-assessments` | PreMissionAssessmentV | — | — | q: status,page,pageSize,search |
| POST | `/pre-mission-assessments` | PreMissionAssessmentV | operations_CreateAssessmentRequest | operations_PreMissionAssessmentDto |  |
| GET | `/pre-mission-assessments/{id}` | PreMissionAssessmentV | — | — |  |
| POST | `/pre-mission-assessments/{id}/cancel` | PreMissionAssessmentV | operations_CancelAssessmentRequest | — |  |
| POST | `/pre-mission-assessments/{id}/confirm` | PreMissionAssessmentV | — | — |  |
| POST | `/pre-mission-assessments/{id}/consume` | PreMissionAssessmentV | operations_MarkAssessmentCompletedRequest | — | W-05 |
| POST | `/pre-mission-assessments/{id}/create-mission` | PreMissionAssessmentV | operations_CreateMissionFromAssessmentRequest | — |  |
| POST | `/pre-mission-assessments/{id}/evaluate` | PreMissionAssessmentV | — | — |  |
| POST | `/pre-mission-assessments/{id}/mark-completed` | PreMissionAssessmentV | operations_MarkAssessmentCompletedRequest | — | W-05 |
| POST | `/pre-mission-assessments/{id}/re-evaluate` | PreMissionAssessmentV | operations_ReEvaluateAssessmentRequest | — |  |
| GET | `/pre-mission-assessments/{id}/resource-readiness` | PreMissionAssessmentV | — | — |  |
| GET | `/regions` | Region | — | operations_ApiResponse | q: page,pageSize,search,includeInactive,type,parentId |
| POST | `/regions` | Region | operations_CreateRegionRequest | operations_ApiResponse |  |
| DELETE | `/regions/{id}` | Region | — | operations_ApiResponse |  |
| GET | `/regions/{id}` | Region | — | operations_ApiResponse |  |
| PUT | `/regions/{id}` | Region | operations_UpdateRegionRequest | operations_ApiResponse |  |
| PATCH | `/regions/{id}/status` | Region | operations_SetRegionStatusRequest | operations_ApiResponse |  |
| GET | `/reports` | Report | — | operations_ApiResponse | q: page,pageSize,type,status,regionId,search,sortBy,sortOrder,sourceId |
| POST | `/reports` | Report | operations_CreateReportRequest | operations_ApiResponse |  |
| DELETE | `/reports/{id}` | Report | — | — |  |
| GET | `/reports/{id}` | Report | — | operations_ApiResponse |  |
| PUT | `/reports/{id}` | Report | operations_UpdateReportRequest | — |  |
| PUT | `/reports/{id}/approve` | Report | — | — |  |
| GET | `/reports/{id}/download` | Report | — | string | q: format |
| POST | `/reports/{id}/generate` | Report | — | string | q: format |
| PUT | `/reports/{id}/reject` | Report | operations_RejectReportRequest | — |  |
| PUT | `/reports/{id}/submit` | Report | — | — |  |
| GET | `/reports/statistics` | Report | — | operations_ApiResponse | q: from,to,period |
| GET | `/spans` | Span | — | operations_ApiResponse | q: page,pageSize,regionId,transmissionLineId,includeInactive,search,sortBy,sortOrder |
| GET | `/spans/{id}` | Span | — | operations_ApiResponse |  |
| GET | `/system-settings` | SystemSettings | — | — | q: category |
| GET | `/system-settings/{key}` | SystemSettings | — | — |  |
| PUT | `/system-settings/{key}` | SystemSettings | operations_UpdateSystemSettingRequest | — |  |
| POST | `/system-settings/reload` | SystemSettings | — | — |  |
| GET | `/towers` | Tower | — | operations_ApiResponse | q: page,pageSize,regionId,search,transmissionLineId,isActive,sortBy,sortOrder,includeInactive |
| POST | `/towers` | Tower | operations_CreateTowerRequest | operations_ApiResponse |  |
| DELETE | `/towers/{id}` | Tower | — | operations_ApiResponse |  |
| GET | `/towers/{id}` | Tower | — | operations_ApiResponse |  |
| PUT | `/towers/{id}` | Tower | operations_UpdateTowerRequest | operations_ApiResponse |  |
| GET | `/towers/{id}/history` | Tower | — | operations_ApiResponse | q: page,pageSize,validationStatus,from,to |
| POST | `/towers/import` | Tower | multipart(file) | operations_ApiResponse |  |
| POST | `/towers/spatial-query` | Tower | operations_SpatialQueryRequest | operations_ApiResponse |  |
| GET | `/lines` | TransmissionLine | — | operations_ApiResponse | q: page,pageSize,regionId,isActive,search,sortBy,sortOrder,includeInactive |
| POST | `/lines` | TransmissionLine | operations_CreateTransmissionLineRequest | operations_ApiResponse |  |
| DELETE | `/lines/{id}` | TransmissionLine | — | operations_ApiResponse |  |
| GET | `/lines/{id}` | TransmissionLine | — | operations_ApiResponse | q: includeInactive |
| PUT | `/lines/{id}` | TransmissionLine | operations_UpdateTransmissionLineRequest | operations_ApiResponse |  |
| PUT | `/lines/{id}/towers/reorder` | TransmissionLine | operations_ReorderLineTowersRequest | operations_ApiResponse |  |
| GET | `/health` | UavPms.NotificationService.API | — | — |  |
| GET | `/users` | User | — | — | q: page,pageSize,search |
| POST | `/users` | User | identity_CreateUserCommand | — |  |
| DELETE | `/users/{id}` | User | — | — |  |
| GET | `/users/{id}` | User | — | — |  |
| PATCH | `/users/{id}` | User | identity_PatchUserRequestDto | — |  |
| PUT | `/users/{id}` | User | identity_UpdateUserRequestDto | — |  |
| POST | `/users/{id}/reset-password` | User | — | — |  |
| POST | `/users/{id}/suspend` | User | — | — |  |
| GET | `/users/assignable` | User | — | — |  |
| POST | `/users/change-password` | User | identity_ChangePasswordRequest | — |  |
| GET | `/users/me` | User | — | — |  |
| GET | `/users/{userId}/geographic-scopes` | UserGeographicScope | — | — |  |
| PUT | `/users/{userId}/geographic-scopes` | UserGeographicScope | operations_SetUserGeographicScopesRequest | — |  |
