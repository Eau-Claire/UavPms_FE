import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import {
  CloseCircleOutline,
  EditOutline,
  EyeOutline,
  FileExcelOutline,
  FilterOutline,
  HistoryOutline,
  PlusOutline,
  RedoOutline,
  ReloadOutline,
  SearchOutline,
} from '@ant-design/icons-angular/icons';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { Auth } from '../../../../core/auth/auth';
import { ToastService } from '../../../../core/toast/toast.service';
import { TowerPage } from '../../../../models/assets.models';
import { LinesApi } from '../../data-access/lines-api';
import { RegionsApi } from '../../data-access/regions-api';
import { TowersApi } from '../../data-access/towers-api';
import { TowerList } from './tower-list';

/**
 * FE-REQ-207-gis-anchor bản chốt FR-025 (Q-A, Human Owner duyệt 2026-12-07): link vùng `/towers?regionId=` từ bản đồ
 * mở danh sách đã lọc sẵn theo vùng (link tạm, FE-REQ-209 sẽ đổi sang /regions/:id).
 */

const emptyPage: TowerPage = {
  items: [],
  pagination: { page: 1, pageSize: 10, totalItems: 0, totalPages: 1 },
};

function setup(queryParams: Record<string, string>) {
  const api = {
    list: vi.fn().mockReturnValue(of(emptyPage)),
    create: vi.fn(),
    update: vi.fn(),
    import: vi.fn(),
  };
  TestBed.configureTestingModule({
    imports: [TowerList],
    providers: [
      provideRouter([]),
      provideNzIcons([
        CloseCircleOutline,
        EditOutline,
        EyeOutline,
        FileExcelOutline,
        FilterOutline,
        HistoryOutline,
        PlusOutline,
        RedoOutline,
        ReloadOutline,
        SearchOutline,
      ]),
      {
        provide: ActivatedRoute,
        useValue: {
          snapshot: { queryParams, queryParamMap: convertToParamMap(queryParams), params: {} },
          queryParamMap: of(convertToParamMap(queryParams)),
        },
      },
      { provide: TowersApi, useValue: api },
      {
        provide: RegionsApi,
        useValue: {
          getAll: () =>
            of([
              { id: 'r1', name: 'Phường Bình Thạnh' },
              { id: 'r2', name: 'Phường Thạnh Mỹ Tây' },
            ]),
        },
      },
      { provide: LinesApi, useValue: { listAll: vi.fn().mockReturnValue(of([])) } },
      { provide: Auth, useValue: { user: () => ({ id: 'u1', role: 'Inspector' }) } },
      { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn(), info: vi.fn() } },
    ],
  });
  const fixture: ComponentFixture<TowerList> = TestBed.createComponent(TowerList);
  fixture.detectChanges();
  return { api, root: fixture.nativeElement as HTMLElement };
}

describe('FE-REQ-207 FR-025 /towers?regionId= lọc sẵn theo vùng', () => {
  it('có ?regionId=r2 → lần tải đầu gửi regionId r2 và ô Khu vực chọn sẵn r2', () => {
    const { api, root } = setup({ regionId: 'r2' });
    expect(api.list).toHaveBeenCalledTimes(1);
    expect(api.list).toHaveBeenCalledWith(expect.objectContaining({ page: 1, regionId: 'r2' }));
    expect(root.querySelector<HTMLSelectElement>('#tower-region-filter')?.value).toBe('r2');
  });

  it('không có ?regionId → giữ hành vi cũ (không lọc vùng)', () => {
    const { api } = setup({});
    expect(api.list).toHaveBeenCalledWith(expect.objectContaining({ regionId: undefined }));
  });
});
