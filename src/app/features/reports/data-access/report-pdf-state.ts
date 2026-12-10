import { CLOSED_TICKET_TYPE, MISSION_AUDIT_TYPE, ReportItem } from '../../../models/reports.models';

export type PdfAction = 'generate' | 'download' | null;

export function reportPdfAction(report: ReportItem): PdfAction {
  if (!report.sourceId) {
    if (!report.type || report.type === MISSION_AUDIT_TYPE || report.type === CLOSED_TICKET_TYPE) return null;
    return report.hasSnapshot === true ? 'download' : null;
  }
  if (report.pdfReady === true) return 'download';
  if (report.pdfReady === false) return 'generate';
  return null;
}

export function pdfStatusLabel(report: ReportItem): string {
  const action = reportPdfAction(report);
  if (!report.sourceId && action === 'download') return 'Có bản chụp';
  if (!report.sourceId && report.hasSnapshot === false &&
      report.type !== MISSION_AUDIT_TYPE && report.type !== CLOSED_TICKET_TYPE) return 'Không có bản chụp';
  if (action === 'download') return 'Đã phát hành';
  if (action === 'generate') return 'Chưa phát hành';
  return '—';
}
