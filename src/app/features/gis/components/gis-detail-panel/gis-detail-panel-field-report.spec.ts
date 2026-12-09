import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { describe, expect, it, vi } from 'vitest';
import { Auth } from '../../../../core/auth/auth';
import type { GisDetailPanelView } from '../../data-access/gis-map-view';
import { GisDetailPanel } from './gis-detail-panel';

describe('GisDetailPanel quick Field Report action (FE-REQ-203)', () => {
  const towerView: GisDetailPanelView = {
    kind: 'tower',
    id: 't1',
    level: 'watch',
    code: 'VT01',
    lineId: 'l1',
    lineCode: 'DZ-110-HCM-182',
    placeId: 'w1',
    placeLabel: 'P. Bến Nghé',
    coordinatesLabel: '10.78123, 106.70051',
    towerType: 'Cột thép',
  };

  const spanView: GisDetailPanelView = {
    kind: 'span',
    id: 's1',
    level: 'emergency',
    codes: 'VT01–VT02',
    lineId: 'l1',
    lineCode: 'DZ-110-HCM-182',
    regionId: 'w1',
    fromTowerId: 't1',
    fromTowerCode: 'VT01',
    toTowerId: 't2',
    toTowerCode: 'VT02',
    length: '320 m',
  };

  const lineView: GisDetailPanelView = {
    kind: 'line',
    id: 'l1',
    code: 'DZ-110-HCM-182',
    name: 'Đường dây 182',
    voltageLabel: '110 kV',
    towerCount: 2,
    length: '320 m',
    level: null,
    towers: [],
    spans: [],
  };

  const setup = (role: string, view: GisDetailPanelView) => {
    TestBed.configureTestingModule({
      imports: [GisDetailPanel],
      providers: [
        provideRouter([]),
        { provide: Auth, useValue: { user: signal({ id: 'u1', role }) } },
      ],
    });
    const fixture: ComponentFixture<GisDetailPanel> = TestBed.createComponent(GisDetailPanel);
    fixture.componentRef.setInput('view', view);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const text = (el: Element | null | undefined) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
    const reportBtn = () =>
      Array.from(root.querySelectorAll<HTMLButtonElement>('.gis-detail-actions button')).find(
        (b) => text(b) === 'Báo lỗi hiện trường',
      );
    return { fixture, root, text, reportBtn };
  };

  it('shows secondary Báo lỗi hiện trường button on Tower for Inspector/Technician/SystemAdmin and navigates with prefill params', () => {
    for (const role of ['Inspector', 'Technician', 'SystemAdmin']) {
      TestBed.resetTestingModule();
      const { root, reportBtn } = setup(role, towerView);
      const navSpy = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

      const btn = reportBtn();
      expect(btn).toBeDefined();
      expect(btn!.classList.contains('app-btn-secondary')).toBe(true);
      expect(root.querySelectorAll('.gis-detail-actions button.app-btn-primary')).toHaveLength(1);

      btn!.click();
      expect(navSpy).toHaveBeenCalledWith(['/field-reports/new'], {
        queryParams: {
          assetType: 'Tower',
          towerId: 't1',
          regionId: 'w1',
          lineId: 'l1',
        },
      });
    }
  });

  it('shows Báo lỗi hiện trường button on Span for Inspector and navigates with span prefill params', () => {
    const { reportBtn } = setup('Inspector', spanView);
    const navSpy = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    const btn = reportBtn();
    expect(btn).toBeDefined();
    btn!.click();
    expect(navSpy).toHaveBeenCalledWith(['/field-reports/new'], {
      queryParams: {
        assetType: 'Span',
        spanId: 's1',
        regionId: 'w1',
        lineId: 'l1',
      },
    });
  });

  it('hides Báo lỗi hiện trường for Manager and Analyst and on Line views', () => {
    for (const role of ['Manager', 'Analyst']) {
      TestBed.resetTestingModule();
      expect(setup(role, towerView).reportBtn()).toBeUndefined();
      TestBed.resetTestingModule();
      expect(setup(role, spanView).reportBtn()).toBeUndefined();
    }

    TestBed.resetTestingModule();
    expect(setup('Inspector', lineView).reportBtn()).toBeUndefined();
  });
});
