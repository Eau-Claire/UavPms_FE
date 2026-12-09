import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Auth } from '../../../../core/auth/auth';
import { RegionDetail } from './region-detail';

const urls = (resource: string) => (request: { url: string }) =>
  request.url.endsWith('/' + resource);

function setup(role: string) {
  TestBed.configureTestingModule({
    imports: [RegionDetail],
    providers: [
      provideRouter([]), provideHttpClient(), provideHttpClientTesting(),
      { provide: Auth, useValue: { user: () => ({ role, roles: [role] }) } },
    ],
  });
  const fixture = TestBed.createComponent(RegionDetail);
  fixture.componentRef.setInput('id', 'region-test');
  fixture.detectChanges();
  return { fixture, root: fixture.nativeElement as HTMLElement, http: TestBed.inject(HttpTestingController) };
}

describe('FE-REQ-214 RegionDetail', () => {
  it('FR-007..010 HC-04 loads real regional assets for Inspector without requesting projects or offering edits', () => {
    const { http, fixture, root } = setup('Inspector');
    http.expectOne(urls('regions/region-test')).flush({
      data: { id: 'region-test', code: 'REG-1', name: 'Phường thử nghiệm', type: 'Ward', isActive: true, description: 'Phạm vi thử nghiệm' },
    });
    http.expectOne(urls('lines')).flush({ data: { items: [] } });
    http.expectOne(urls('towers')).flush({ data: { items: [] } });
    http.expectOne(urls('drones')).flush({ data: [] });
    http.expectNone(urls('projects'));
    fixture.detectChanges();
    expect(root.querySelector('h1')?.textContent).toContain('Phường thử nghiệm');
    expect(root.textContent).toContain('Phạm vi thử nghiệm');
    expect(root.textContent).toContain('Tâm tài sản');
    expect(root.textContent).not.toContain('Chỉnh sửa');
    expect(root.textContent).not.toContain('Ngừng hoạt động');
  });

  it.each([401, 403, 404, 500])('FR-008 HC-05 surfaces region HTTP %s', (status) => {
    const { http, fixture, root } = setup('SystemAdmin');
    http.expectOne(urls('regions/region-test')).flush({ message: 'Test' }, { status, statusText: 'Error' });
    fixture.detectChanges();
    expect(root.querySelector('[role="alert"]')?.textContent?.trim()).not.toBeFalsy();
    http.expectNone(urls('projects'));
  });
});
