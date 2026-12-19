import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { Auth } from '../../auth/auth';
import { Sidebar } from './sidebar';

describe('Sidebar (FE-REQ-203 Option A 7-item navbar)', () => {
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

    const root = fixture.nativeElement as HTMLElement;
    const text = (el: Element | null | undefined) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
    const topLabels = () =>
      Array.from(
        root.querySelectorAll<HTMLElement>(
          '.app-sidebar-nav-primary > .app-nav-item, .app-sidebar-nav-primary > .app-nav-dropdown > .app-nav-dropdown-trigger',
        ),
      ).map((el) => text(el));
    const dropdownTrigger = (label: string) =>
      Array.from(root.querySelectorAll<HTMLButtonElement>('button.app-nav-dropdown-trigger')).find(
        (btn) => text(btn) === label,
      );
    const menuItems = () =>
      Array.from(root.querySelectorAll<HTMLAnchorElement>('[role="menu"] [role="menuitem"]')).map((a) => ({
        href: a.getAttribute('href'),
        label: text(a),
      }));

    return { fixture, root, text, topLabels, dropdownTrigger, menuItems };
  };

  it('SystemAdmin sees exact 7 Option A top-level items with flight items in Kiểm tra and post-flight items in Khiếm khuyết & Bảo trì', () => {
    const { fixture, topLabels, dropdownTrigger, menuItems } = setup('SystemAdmin');
    expect(topLabels()).toEqual([
      'Trang chủ',
      'Bản đồ GIS',
      'Tài sản',
      'Kiểm tra',
      'Khiếm khuyết & Bảo trì',
      'Báo cáo',
      'Quản trị',
    ]);

    dropdownTrigger('Tài sản')!.click();
    fixture.detectChanges();
    expect(menuItems()).toEqual([
      { href: '/admin/regions', label: 'Khu vực quản lý' },
      { href: '/lines', label: 'Đường dây' },
      { href: '/towers', label: 'Vị trí cột' },
      { href: '/spans', label: 'Khoảng cột' },
      { href: '/drones', label: 'Thiết bị UAV' },
    ]);

    dropdownTrigger('Kiểm tra')!.click();
    fixture.detectChanges();
    expect(menuItems()).toEqual([
      { href: '/projects', label: 'Đợt kiểm tra' },
      { href: '/pre-mission', label: 'Kiểm tra tiền bay' },
      { href: '/missions', label: 'Nhiệm vụ bay' },
    ]);

    dropdownTrigger('Khiếm khuyết & Bảo trì')!.click();
    fixture.detectChanges();
    expect(menuItems()).toEqual([
      { href: '/ai-review', label: 'Thẩm định khiếm khuyết' },
      { href: '/field-reports', label: 'Báo lỗi hiện trường' },
      { href: '/maintenance', label: 'Phiếu bảo trì' },
    ]);

    dropdownTrigger('Quản trị')!.click();
    fixture.detectChanges();
    expect(menuItems()).toEqual([{ href: '/admin/users', label: 'Người dùng & Phân quyền' }]);
  });

  it('Manager sees 6 top-level items (hides Quản trị and Khu vực quản lý)', () => {
    const { fixture, topLabels, dropdownTrigger, menuItems } = setup('Manager');
    expect(topLabels()).toEqual([
      'Trang chủ',
      'Bản đồ GIS',
      'Tài sản',
      'Kiểm tra',
      'Khiếm khuyết & Bảo trì',
      'Báo cáo',
    ]);
    expect(dropdownTrigger('Quản trị')).toBeUndefined();

    dropdownTrigger('Tài sản')!.click();
    fixture.detectChanges();
    expect(menuItems().map((item) => item.href)).toEqual(['/lines', '/towers', '/spans', '/drones']);

    dropdownTrigger('Khiếm khuyết & Bảo trì')!.click();
    fixture.detectChanges();
    expect(menuItems().map((item) => item.href)).toEqual(['/ai-review', '/field-reports', '/maintenance']);
  });

  it('Inspector hides Quản trị, Báo cáo, Khu vực quản lý, Đường dây, and Đợt kiểm tra while keeping Khiếm khuyết & Bảo trì', () => {
    const { fixture, topLabels, dropdownTrigger, menuItems } = setup('Inspector');
    expect(topLabels()).toEqual([
      'Trang chủ',
      'Bản đồ GIS',
      'Tài sản',
      'Kiểm tra',
      'Khiếm khuyết & Bảo trì',
    ]);

    dropdownTrigger('Tài sản')!.click();
    fixture.detectChanges();
    expect(menuItems().map((item) => item.href)).toEqual(['/towers', '/spans', '/drones']);

    dropdownTrigger('Kiểm tra')!.click();
    fixture.detectChanges();
    expect(menuItems().map((item) => item.href)).toEqual(['/pre-mission', '/missions']);

    dropdownTrigger('Khiếm khuyết & Bảo trì')!.click();
    fixture.detectChanges();
    expect(menuItems().map((item) => item.href)).toEqual(['/ai-review', '/field-reports', '/maintenance']);
  });

  it('Analyst hides Quản trị, Báo cáo, Kiểm tra tiền bay, Đường dây, and Đợt kiểm tra', () => {
    const { fixture, topLabels, dropdownTrigger, menuItems } = setup('Analyst');
    expect(topLabels()).toEqual([
      'Trang chủ',
      'Bản đồ GIS',
      'Tài sản',
      'Kiểm tra',
      'Khiếm khuyết & Bảo trì',
    ]);

    dropdownTrigger('Kiểm tra')!.click();
    fixture.detectChanges();
    expect(menuItems().map((item) => item.href)).toEqual(['/missions']);

    dropdownTrigger('Khiếm khuyết & Bảo trì')!.click();
    fixture.detectChanges();
    expect(menuItems().map((item) => item.href)).toEqual(['/ai-review', '/field-reports', '/maintenance']);
  });

  it('Technician hides Quản trị and Báo cáo while retaining Khiếm khuyết & Bảo trì and field links', () => {
    for (const role of ['Technician', 'MaintenanceTechnician']) {
      TestBed.resetTestingModule();
      const { fixture, topLabels, dropdownTrigger, menuItems } = setup(role);
      expect(topLabels()).toEqual([
        'Trang chủ',
        'Bản đồ GIS',
        'Tài sản',
        'Kiểm tra',
        'Khiếm khuyết & Bảo trì',
      ]);

      dropdownTrigger('Kiểm tra')!.click();
      fixture.detectChanges();
      expect(menuItems().map((item) => item.href)).toEqual(['/pre-mission', '/missions']);

      dropdownTrigger('Khiếm khuyết & Bảo trì')!.click();
      fixture.detectChanges();
      expect(menuItems().map((item) => item.href)).toEqual(['/ai-review', '/field-reports', '/maintenance']);
    }
  });

  it('hides parent dropdown groups whose child items are all inaccessible to the current role', () => {
    const { dropdownTrigger, topLabels } = setup('Guest');
    expect(dropdownTrigger('Khiếm khuyết & Bảo trì')).toBeUndefined();
    expect(dropdownTrigger('Quản trị')).toBeUndefined();
    expect(topLabels()).toEqual(['Trang chủ', 'Tài sản', 'Kiểm tra']);
  });

  it('supports keyboard and ARIA attributes on dropdown triggers and menus', () => {
    const { fixture, root, dropdownTrigger } = setup('SystemAdmin');
    const trigger = dropdownTrigger('Khiếm khuyết & Bảo trì')!;
    expect(trigger.getAttribute('aria-haspopup')).toBe('menu');
    expect(trigger.getAttribute('aria-expanded')).toBe('false');

    trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    fixture.detectChanges();
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    const menu = root.querySelector('[role="menu"]');
    expect(menu).not.toBeNull();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(root.querySelector('[role="menu"]')).toBeNull();
  });

  it('keeps mobile secondary links for Admin and Manager only when drawer is open', () => {
    const admin = setup('SystemAdmin', true);
    expect(admin.root.querySelectorAll('.app-sidebar-nav-secondary a')).toHaveLength(2);

    TestBed.resetTestingModule();
    const tech = setup('Technician', true);
    expect(tech.root.querySelector('.app-sidebar-nav-secondary')).toBeNull();
  });
});
