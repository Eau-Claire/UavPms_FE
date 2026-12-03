import { ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { Pagination } from './pagination';

describe('Pagination', () => {
  const create = (inputs: {
    page: number;
    totalPages: number;
    totalCount: number;
    pageSize?: number;
    totalKnown?: boolean;
    itemCount?: number | null;
  }): { fixture: ComponentFixture<Pagination>; el: HTMLElement } => {
    TestBed.configureTestingModule({
      imports: [Pagination],
    });
    const fixture = TestBed.createComponent(Pagination);
    fixture.componentRef.setInput('page', inputs.page);
    fixture.componentRef.setInput('totalPages', inputs.totalPages);
    fixture.componentRef.setInput('totalCount', inputs.totalCount);
    if (inputs.pageSize !== undefined) fixture.componentRef.setInput('pageSize', inputs.pageSize);
    if (inputs.totalKnown !== undefined) fixture.componentRef.setInput('totalKnown', inputs.totalKnown);
    if (inputs.itemCount !== undefined) fixture.componentRef.setInput('itemCount', inputs.itemCount);
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  };

  it('renders nothing when there are zero records', () => {
    const { el } = create({ page: 1, totalPages: 1, totalCount: 0 });
    expect(el.querySelector('.pagination-controls')).toBeNull();
    expect(el.querySelector('.pagination-info')).toBeNull();
  });

  it('renders Trang 1, total count and disabled Prev/Next when there is only 1 page', () => {
    const { el } = create({ page: 1, totalPages: 1, totalCount: 4, pageSize: 10 });
    const prev = el.querySelector<HTMLButtonElement>('button[aria-label="Trang trước"]');
    const next = el.querySelector<HTMLButtonElement>('button[aria-label="Trang sau"]');
    const pageOne = el.querySelector<HTMLButtonElement>('button[aria-label="Trang 1"]');
    expect(el.querySelector('.pagination-info')?.textContent).toContain('1–4');
    expect(el.querySelector('.pagination-info')?.textContent).toContain('4');
    expect(pageOne).not.toBeNull();
    expect(pageOne?.classList.contains('active')).toBe(true);
    expect(prev?.disabled).toBe(true);
    expect(next?.disabled).toBe(true);
  });

  it('emits pageChanged when navigating across multiple pages', () => {
    const { fixture, el } = create({ page: 1, totalPages: 3, totalCount: 25, pageSize: 10 });
    const spy = vi.fn();
    fixture.componentInstance.pageChanged.subscribe(spy);
    el.querySelector<HTMLButtonElement>('button[aria-label="Trang sau"]')?.click();
    el.querySelector<HTMLButtonElement>('button[aria-label="Trang 3"]')?.click();
    expect(spy).toHaveBeenNthCalledWith(1, 2);
    expect(spy).toHaveBeenNthCalledWith(2, 3);
  });
});
