import { inject } from '@angular/core';
import { Router, Routes } from '@angular/router';
import { authGuard } from './core/auth/auth-guard';
import { guestGuard } from './core/auth/guest-guard';
import { roleGuard } from './core/auth/role-guard';
import { ROUTE_ROLES } from './core/auth/route-access';
import { MissionsApi } from './features/missions/data-access/missions-api';
import { FIELD_MISSIONS_API } from './features/monitor/data-access/field-dashboard';

const canLeaveMediaReview = (component: { canLeaveMediaReview: () => boolean }): boolean =>
  component.canLeaveMediaReview();

const missionMediaAccess = roleGuard(['Admin', 'SystemAdmin', 'Manager', 'Inspector', 'Analyst']);

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
  { path: 'login', canActivate: [guestGuard], loadComponent: () => import('./features/auth/pages/login/login').then((m) => m.Login), title: 'Đăng nhập | UAV-PMS' },
  { path: 'forgot-password', canActivate: [guestGuard], loadComponent: () => import('./features/auth/pages/forgot-password/forgot-password').then((m) => m.ForgotPassword), title: 'Quên mật khẩu | UAV-PMS' },
  { path: 'otp', canActivate: [guestGuard], loadComponent: () => import('./features/auth/pages/otp/otp').then((m) => m.Otp), title: 'Xác thực OTP | UAV-PMS' },
  { path: 'reset-password', canActivate: [guestGuard], loadComponent: () => import('./features/auth/pages/reset-password/reset-password').then((m) => m.ResetPassword), title: 'Đặt lại mật khẩu | UAV-PMS' },
  {
    path: '', canActivate: [authGuard], loadComponent: () => import('./core/layout/shell/shell').then((m) => m.Shell),
    children: [
      { path: 'dashboard', providers: [{ provide: FIELD_MISSIONS_API, useExisting: MissionsApi }], loadComponent: () => import('./features/monitor/pages/dashboard/dashboard').then((m) => m.Dashboard), title: 'Tổng quan giám sát | UAV-PMS' },
      { path: 'monitor', providers: [{ provide: FIELD_MISSIONS_API, useExisting: MissionsApi }], loadComponent: () => import('./features/monitor/pages/dashboard/dashboard').then((m) => m.Dashboard), title: 'Tổng quan giám sát | UAV-PMS' },
      { path: 'inspections', redirectTo: 'missions', pathMatch: 'full' },
      { path: 'account/settings', loadComponent: () => import('./features/auth/pages/change-password/change-password').then((m) => m.ChangePassword), title: 'Cài đặt tài khoản | UAV-PMS' },
      { path: 'change-password', redirectTo: 'account/settings', pathMatch: 'full' },
      { path: 'towers', loadComponent: () => import('./features/towers/pages/tower-list/tower-list').then((m) => m.TowerList), title: 'Quản lý vị trí cột | UAV-PMS' },
      { path: 'towers/:id', loadComponent: () => import('./features/towers/pages/tower-detail/tower-detail').then((m) => m.TowerDetail), title: 'Chi tiết vị trí cột | UAV-PMS' },
      { path: 'spans', loadComponent: () => import('./features/towers/pages/span-list/span-list').then((m) => m.SpanList), title: 'Quản lý khoảng cột | UAV-PMS' },
      { path: 'spans/:id', loadComponent: () => import('./features/towers/pages/span-detail/span-detail').then((m) => m.SpanDetail), title: 'Chi tiết khoảng cột | UAV-PMS' },
      { path: 'lines', canActivate: [roleGuard(ROUTE_ROLES.lineManagement)], loadComponent: () => import('./features/towers/pages/line-list/line-list').then((m) => m.LineList), title: 'Quản lý đường dây | UAV-PMS' },
      { path: 'lines/:id', canActivate: [roleGuard(ROUTE_ROLES.lineManagement)], loadComponent: () => import('./features/towers/pages/line-detail/line-detail').then((m) => m.LineDetail), title: 'Chi tiết đường dây | UAV-PMS' },
      { path: 'projects', canActivate: [roleGuard(ROUTE_ROLES.projects)], loadComponent: () => import('./features/projects/pages/project-list/project-list').then((m) => m.ProjectList), title: 'Đợt kiểm tra | UAV-PMS' },
      { path: 'projects/new', canActivate: [roleGuard(ROUTE_ROLES.projects)], loadComponent: () => import('./features/projects/pages/project-form/project-form').then((m) => m.ProjectForm), title: 'Tạo đợt kiểm tra | UAV-PMS' },
      { path: 'projects/:id/edit', canActivate: [roleGuard(ROUTE_ROLES.projects)], loadComponent: () => import('./features/projects/pages/project-form/project-form').then((m) => m.ProjectForm), title: 'Chỉnh sửa đợt kiểm tra | UAV-PMS' },
      { path: 'projects/:id', canActivate: [roleGuard(ROUTE_ROLES.projects)], loadComponent: () => import('./features/projects/pages/project-detail/project-detail').then((m) => m.ProjectDetail), title: 'Chi tiết đợt kiểm tra | UAV-PMS' },
      { path: 'assets', pathMatch: 'full', redirectTo: 'towers' },
      { path: 'assets/:id', redirectTo: 'towers/:id' },
      { path: 'ai-analysis/upload', redirectTo: 'missions', pathMatch: 'full' },
      { path: 'ai-analysis', redirectTo: 'missions', pathMatch: 'full' },
      { path: 'ai-review', canActivate: [roleGuard(ROUTE_ROLES.aiReview)], loadComponent: () => import('./features/analyst-review/pages/detection-list/detection-list').then((m) => m.DetectionList), title: 'Thẩm định khiếm khuyết | UAV-PMS' },
      { path: 'ai-review/mission/:missionId', canActivate: [missionMediaAccess], canDeactivate: [canLeaveMediaReview], loadComponent: () => import('./features/analyst-review/pages/detection-review/mission-media-review').then((m) => m.MissionMediaReview), title: 'Thẩm định tư liệu nhiệm vụ | UAV-PMS' },
      { path: 'ai-review/:id', canActivate: [roleGuard(ROUTE_ROLES.aiReview)], loadComponent: () => import('./features/analyst-review/pages/detection-review/detection-review').then((m) => m.DetectionReview), title: 'Chi tiết thẩm định khiếm khuyết | UAV-PMS' },
      { path: 'field-reports/new', canActivate: [roleGuard(ROUTE_ROLES.fieldReportCreate)], loadComponent: () => import('./features/field-reports/pages/field-report-create/field-report-create').then((m) => m.FieldReportCreate), title: 'Tạo báo lỗi hiện trường | UAV-PMS' },
      { path: 'field-reports', canActivate: [roleGuard(ROUTE_ROLES.fieldReports)], loadComponent: () => import('./features/field-reports/pages/field-report-list/field-report-list').then((m) => m.FieldReportList), title: 'Báo lỗi hiện trường | UAV-PMS' },
      { path: 'maintenance', canActivate: [roleGuard(ROUTE_ROLES.maintenance)], loadComponent: () => import('./features/maintenance/pages/maintenance-list/maintenance-list').then((m) => m.MaintenanceList), title: 'Phiếu bảo trì | UAV-PMS' },
      { path: 'maintenance/:id', canActivate: [roleGuard(ROUTE_ROLES.maintenance)], loadComponent: () => import('./features/maintenance/pages/maintenance-detail/maintenance-detail').then((m) => m.MaintenanceDetail), title: 'Chi tiết phiếu bảo trì | UAV-PMS' },
      { path: 'gis', canActivate: [roleGuard(ROUTE_ROLES.gis)], loadComponent: () => import('./features/gis/pages/gis-monitoring/gis-monitoring').then((m) => m.GisMonitoring), title: 'Bản đồ GIS Lưới điện | UAV-PMS' },
      // Every role may read the fleet (`GET /drones`); the page hides write actions by role.
      { path: 'drones', loadComponent: () => import('./features/drones/pages/drone-management/drone-management').then((m) => m.DroneManagement), title: 'Quản lý thiết bị UAV | UAV-PMS' },
      { path: 'drones/:id', loadComponent: () => import('./features/drones/pages/drone-detail/drone-detail').then((m) => m.DroneDetail), title: 'Chi tiết thiết bị UAV | UAV-PMS' },
      { path: 'admin/drones', redirectTo: 'drones' },
      { path: 'admin/users', canActivate: [roleGuard(ROUTE_ROLES.administration)], loadComponent: () => import('./features/users/pages/user-management/user-management').then((m) => m.UserManagement), title: 'Quản lý người dùng | UAV-PMS' },
      { path: 'system/users', redirectTo: 'admin/users' },
      { path: 'admin/regions', canActivate: [roleGuard(ROUTE_ROLES.systemSettings)], loadComponent: () => import('./features/regions/pages/region-management/region-management').then((m) => m.RegionManagement), title: 'Quản lý khu vực | UAV-PMS' },
      { path: 'admin/regions/:id', canActivate: [roleGuard(ROUTE_ROLES.regionDetail)], loadComponent: () => import('./features/admin/pages/region-detail/region-detail').then((m) => m.RegionDetail), title: 'Chi tiết khu vực | UAV-PMS' },
      { path: 'system/regions', redirectTo: 'admin/regions' },
      {
        path: 'system/audit-logs',
        canActivate: [roleGuard(ROUTE_ROLES.administration)],
        loadComponent: () => import('./features/audit/pages/audit-log-viewer/audit-log-viewer').then((m) => m.AuditLogViewer),
        title: 'Nhật ký hệ thống | UAV-PMS',
      },
      { path: 'admin/audit-logs', redirectTo: 'system/audit-logs' },
      { path: 'audit-logs', redirectTo: 'system/audit-logs' },
      {
        path: 'system/settings',
        canActivate: [roleGuard(ROUTE_ROLES.systemSettings)],
        loadComponent: () => import('./features/system-settings/pages/system-settings/system-settings').then((m) => m.SystemSettingsPage),
        title: 'Cấu hình hệ thống | UAV-PMS',
      },
      { path: 'admin/settings', redirectTo: 'system/settings' },
      { path: 'settings', redirectTo: 'system/settings' },
      { path: 'missions/create', pathMatch: 'full', redirectTo: 'missions/new' },
      { path: 'pre-mission', canActivate: [roleGuard(ROUTE_ROLES.preMission)], loadComponent: () => import('./features/pre-mission/pages/assessment-list/assessment-list').then((m) => m.AssessmentList), title: 'Kiểm tra tiền bay | UAV-PMS' },
      { path: 'pre-mission/create', pathMatch: 'full', redirectTo: 'pre-mission/new' },
      { path: 'pre-mission/new', canActivate: [roleGuard(ROUTE_ROLES.planning)], loadComponent: () => import('./features/pre-mission/pages/assessment-create/assessment-create').then((m) => m.AssessmentCreate), title: 'Tạo kiểm tra tiền bay | UAV-PMS' },
      { path: 'pre-mission/:id', canActivate: [roleGuard(ROUTE_ROLES.preMission)], loadComponent: () => import('./features/pre-mission/pages/assessment-workspace/assessment-workspace').then((m) => m.AssessmentWorkspace), title: 'Chi tiết kiểm tra tiền bay | UAV-PMS' },
      { path: 'missions/new', canActivate: [roleGuard(ROUTE_ROLES.planning)], loadComponent: () => import('./features/missions/pages/mission-create/mission-create').then((m) => m.MissionCreate), title: 'Tạo nhiệm vụ | UAV-PMS' },
      { path: 'missions/:id/inspector', canActivate: [roleGuard(ROUTE_ROLES.missionAssignee)], loadComponent: () => import('./features/missions/pages/mission-inspector/mission-inspector').then((m) => m.MissionInspector), title: 'Tiếp nhận nhiệm vụ | UAV-PMS' },
      {
        path: 'missions/:id/media-review/:mediaId',
        canActivate: [missionMediaAccess],
        canDeactivate: [canLeaveMediaReview],
        data: { mediaReviewFile: true },
        loadComponent: () => import('./features/analyst-review/pages/detection-review/mission-media-review').then((m) => m.MissionMediaReview),
        title: 'Chi tiết tư liệu khảo sát | UAV-PMS',
      },
      {
        path: 'missions/:id',
        loadComponent: () => import('./features/missions/pages/mission-detail/mission-detail').then((m) => m.MissionDetail),
        title: 'Chi tiết nhiệm vụ | UAV-PMS',
        children: [{
          path: 'media-review',
          canActivate: [missionMediaAccess],
          canDeactivate: [canLeaveMediaReview],
          data: { embeddedMediaReview: true, mediaCatalog: true },
          loadComponent: () => import('./features/analyst-review/pages/detection-review/mission-media-review').then((m) => m.MissionMediaReview),
          title: 'Thẩm định tư liệu nhiệm vụ | UAV-PMS',
        }],
      },
      { path: 'missions', loadComponent: () => import('./features/missions/pages/mission-list/mission-list').then((m) => m.MissionList), title: 'Quản lý nhiệm vụ | UAV-PMS' },
      // The redirect target reuses the Reports role guard before any report request.
      { path: 'reports/mission/:id', pathMatch: 'full', redirectTo: ({ params }) => inject(Router).createUrlTree(['/reports'], { queryParams: { sourceId: params['id'] } }) },
      { path: 'reports/:id', canActivate: [roleGuard(ROUTE_ROLES.reports)], loadComponent: () => import('./features/reports/pages/mission-report-page/mission-report-page').then((m) => m.ReportDetailPage), title: 'Chi tiết báo cáo | UAV-PMS' },
      { path: 'reports', canActivate: [roleGuard(ROUTE_ROLES.reports)], loadComponent: () => import('./features/reports/pages/reports-page/reports-page').then((m) => m.ReportsPage), title: 'Báo cáo & Phân tích | UAV-PMS' },
      { path: '403', loadComponent: () => import('./features/shared/pages/forbidden/forbidden').then((m) => m.Forbidden), title: '403 Quyền truy cập bị từ chối | UAV-PMS' },
    ],
  },
  { path: '**', redirectTo: 'dashboard' },
];
