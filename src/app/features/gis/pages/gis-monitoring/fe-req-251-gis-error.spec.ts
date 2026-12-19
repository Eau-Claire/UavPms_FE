import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Auth } from '../../../../core/auth/auth';
import { ToastService } from '../../../../core/toast/toast.service';
import { GisApi } from '../../data-access/gis-api';
import { GisMonitoring } from './gis-monitoring';

describe('FE-REQ-251 FR-005 GisMonitoring infrastructure error display', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('does not call toast.error on infrastructure load failure and renders inline alert with Thử lại', () => {
    const toast = { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() };
    const getAllGisData = vi
      .fn()
      .mockReturnValue(throwError(() => new HttpErrorResponse({ status: 500 })));

    TestBed.configureTestingModule({
      imports: [GisMonitoring],
      providers: [
        provideRouter([]),
        { provide: Auth, useValue: { user: signal({ id: 'u1', role: 'Manager' }) } },
        { provide: ToastService, useValue: toast },
        {
          provide: GisApi,
          useValue: {
            getAllGisData,
            getRegions: () => of([]),
            getDefectCategories: () => of([]),
          },
        },
      ],
    });

    const fixture = TestBed.createComponent(GisMonitoring);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;

    expect(toast.error).not.toHaveBeenCalled();
    const alert = host.querySelector('[role="alert"]');
    expect(alert?.textContent).toContain('Không thể tải dữ liệu GIS');
    const retryBtn = Array.from(
      host.querySelectorAll<HTMLButtonElement>('[role="alert"] button, .gis-map-status button'),
    ).find((btn) => btn.textContent?.trim() === 'Thử lại');
    expect(retryBtn).toBeDefined();
  });
});
