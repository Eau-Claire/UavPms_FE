import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { Auth } from '../../../core/auth/auth';
import { EntityLink, EntityLinkType, entityLinkTarget } from './entity-link';

/** FE-REQ-207-gis-anchor bản chốt FR-024 — liên kết chéo dùng chung, route tập trung, ẩn link khi role không vào được. */

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [EntityLink],
  template: `<app-entity-link [type]="type()" [id]="id()" [label]="label()" [lineId]="lineId()" />`,
})
class Host {
  readonly type = signal<EntityLinkType>('tower');
  readonly id = signal<string | null>('x1');
  readonly label = signal<string | null>('Mã X1');
  readonly lineId = signal<string | null>(null);
}

const role = signal('Manager');

function render(
  type: EntityLinkType,
  options: { id?: string | null; label?: string | null; lineId?: string | null } = {},
): HTMLElement {
  const fixture = TestBed.createComponent(Host);
  fixture.componentInstance.type.set(type);
  if (options.id !== undefined) fixture.componentInstance.id.set(options.id);
  if (options.label !== undefined) fixture.componentInstance.label.set(options.label);
  if (options.lineId !== undefined) fixture.componentInstance.lineId.set(options.lineId);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('FE-REQ-207 FR-024 app-entity-link', () => {
  beforeEach(() => {
    role.set('Manager');
    TestBed.configureTestingModule({
      imports: [Host],
      providers: [
        provideRouter([]),
        { provide: Auth, useValue: { user: () => ({ id: 'u1', role: role() }) } },
      ],
    });
  });

  it.each([
    ['tower', '/towers/x1'],
    ['line', '/lines/x1'],
    ['anomaly', '/ai-review/x1'],
    ['ticket', '/maintenance/x1'],
    ['mission', '/missions/x1'],
    ['project', '/projects/x1'],
    ['drone', '/drones/x1'],
    ['region', '/admin/regions/x1'],
  ] as const)('%s → %s (Manager có quyền)', (type, href) => {
    const link = render(type).querySelector('a');
    expect(link).not.toBeNull();
    expect(link!.getAttribute('href')).toBe(href);
    expect(link!.textContent?.trim()).toBe('Mã X1');
  });

  it('span → /spans/:id', () => {
    const link = render('span', { id: 's9', lineId: 'l3' }).querySelector('a');
    expect(link!.getAttribute('href')).toBe('/spans/s9');
  });

  it('entityLinkTarget trả route tập trung (không nhân bản trong trang)', () => {
    expect(entityLinkTarget('tower', 't1')).toMatchObject({ commands: ['/towers', 't1'] });
    expect(entityLinkTarget('span', 's1')).toMatchObject({
      commands: ['/spans', 's1'],
      queryParams: null,
      access: null,
    });
    expect(entityLinkTarget('region', 'r1')).toMatchObject({
      commands: ['/admin/regions', 'r1'],
      queryParams: null,
    });
  });

  it('role không vào được route đích (Inspector + tuyến/dự án) → chữ thường; span mở cho cả 5 role', () => {
    role.set('Inspector');
    for (const type of ['line', 'project'] as const) {
      const root = render(type, { lineId: 'l1' });
      expect(root.querySelector('a'), type).toBeNull();
      expect(root.textContent?.trim()).toBe('Mã X1');
    }
    for (const r of ['SystemAdmin', 'Manager', 'Inspector', 'Analyst', 'Technician'] as const) {
      role.set(r);
      expect(render('span', { id: 'x1' }).querySelector('a')?.getAttribute('href')).toBe('/spans/x1');
    }
    role.set('Inspector');
    // Inspector vẫn mở được cột và lỗi.
    expect(render('tower').querySelector('a')).not.toBeNull();
    expect(render('anomaly').querySelector('a')).not.toBeNull();
  });

  it('thiếu id → chữ thường; thiếu nhãn → "—"', () => {
    const noId = render('tower', { id: null });
    expect(noId.querySelector('a')).toBeNull();
    expect(noId.textContent?.trim()).toBe('Mã X1');
    const noLabel = render('tower', { label: null });
    expect(noLabel.textContent?.trim()).toBe('—');
    const spanWithoutLine = render('span', { id: 's1', lineId: null });
    expect(spanWithoutLine.querySelector('a')?.getAttribute('href')).toBe('/spans/s1');
  });
});
