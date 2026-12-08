import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { Auth } from '../../auth/auth';
import { Sidebar } from './sidebar';

describe('Sidebar', () => {
  const setup = (role: string, open = false) => {
    const user = signal<{ id: string; role: string } | null>({ id: 'u1', role });
    TestBed.configureTestingModule({
      imports: [Sidebar],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: Auth, useValue: { user } },
      ],
    });
    const fixture: ComponentFixture<Sidebar> = TestBed.createComponent(Sidebar);
    fixture.componentRef.setInput('open', open);
    fixture.detectChanges();
    TestBed.tick();
    fixture.detectChanges();
    const links = () =>
      Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLAnchorElement>('a.app-nav-item')).map((a) => ({
        href: a.getAttribute('href'),
        label: a.querySelector('.app-nav-label')?.textContent?.trim(),
      }));
    return { fixture, links };
  };

  it('gives inspectors field missions, ai-review, maintenance, GIS and towers', () => {
    const { links } = setup('Inspector');
    expect(links().map((l) => l.href)).toEqual(['/dashboard', '/missions', '/ai-review', '/maintenance', '/gis', '/towers']);
    expect(links().find((l) => l.href === '/missions')?.label).toBe('Nhiệm vụ của tôi');
    expect(links().find((l) => l.href === '/inspections')).toBeUndefined();
  });

  it('gives analysts ai-review and maintenance links without alert badges', () => {
    const { fixture, links } = setup('Analyst');
    expect(links().map((l) => l.href)).toEqual([
      '/dashboard', '/ai-review', '/maintenance', '/missions', '/gis', '/towers',
    ]);
    expect((fixture.nativeElement as HTMLElement).querySelector('.app-nav-badge-danger')).toBeNull();
  });

  it('gives technicians maintenance, ai-review, drones, pre-mission and GIS', () => {
    for (const role of ['Technician', 'MaintenanceTechnician']) {
      TestBed.resetTestingModule();
      const { links } = setup(role);
      expect(links().map((l) => l.href)).toEqual(['/dashboard', '/maintenance', '/ai-review', '/drones', '/pre-mission', '/missions', '/gis', '/towers']);
      expect(links().find((l) => l.href === '/maintenance')?.label).toBe('Phiếu bảo trì của tôi');
    }
  });

  it('keeps the manager menu and drops dead secondary links', () => {
    const { links } = setup('Manager', true);
    const hrefs = links().map((l) => l.href);
    expect(hrefs).not.toContain('/admin/users');
    expect(hrefs).toContain('/system/audit-logs');
    expect(hrefs).not.toContain('/system');
    expect(hrefs).not.toContain('/ai-analysis/upload');
    expect(hrefs.filter((h) => h === '/inspections')).toHaveLength(0);
  });

  it('shows no secondary links to field roles', () => {
    const { fixture } = setup('Technician', true);
    expect((fixture.nativeElement as HTMLElement).querySelector('.app-sidebar-nav-secondary')).toBeNull();
  });

  it('does not render any icons in nav items', () => {
    const { fixture } = setup('Manager');
    const icons = (fixture.nativeElement as HTMLElement).querySelectorAll('a.app-nav-item .app-nav-icon');
    expect(icons.length).toBe(0);
  });

  it('FE-REQ-201: shows the transmission line menu only to SystemAdmin and Manager', () => {
    for (const role of ['SystemAdmin', 'Manager']) {
      TestBed.resetTestingModule();
      const { links } = setup(role);
      expect(links().map((l) => l.href)).toContain('/lines');
    }
    for (const role of ['Inspector', 'Analyst', 'Technician']) {
      TestBed.resetTestingModule();
      const { links } = setup(role);
      expect(links().map((l) => l.href)).not.toContain('/lines');
    }
  });

  it('FE-REQ-202: shows the inspection project menu only to SystemAdmin and Manager', () => {
    for (const role of ['SystemAdmin', 'Manager']) {
      TestBed.resetTestingModule();
      const { links } = setup(role);
      expect(links().map((l) => l.href)).toContain('/projects');
    }
    for (const role of ['Inspector', 'Analyst', 'Technician']) {
      TestBed.resetTestingModule();
      const { links } = setup(role);
      expect(links().map((l) => l.href)).not.toContain('/projects');
    }
  });
});
