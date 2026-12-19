import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { DashboardTab, DashboardView, UnifiedDashboardShell } from './unified-dashboard-shell';

function render(tab: DashboardTab): HTMLElement {
  TestBed.configureTestingModule({ imports: [UnifiedDashboardShell], providers: [provideRouter([])] });
  const fixture = TestBed.createComponent(UnifiedDashboardShell);
  const view: DashboardView = { title: 'Tổng quan', context: '', updatedAt: null, kpis: [], charts: [], tabs: [tab] };
  fixture.componentRef.setInput('view', view);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('UnifiedDashboardShell empty text', () => {
  it('shows the tab-specific empty sentence when the tab defines one', () => {
    const host = render({ id: 'coordination', label: 'Nhiệm vụ cần điều phối', count: 0, rows: [], emptyText: 'Không có nhiệm vụ thiếu xác nhận.' });
    const panel = host.querySelector('[role="tabpanel"]')?.textContent ?? '';
    expect(panel).toContain('Không có nhiệm vụ thiếu xác nhận.');
    expect(panel).not.toContain('Không có đầu việc tồn đọng trong ca');
  });

  it('keeps the shared empty sentence for tabs without their own', () => {
    const host = render({ id: 'readiness', label: 'Hồ sơ', count: 0, rows: [] });
    expect(host.querySelector('[role="tabpanel"]')?.textContent).toContain('Không có đầu việc tồn đọng trong ca');
  });
});
