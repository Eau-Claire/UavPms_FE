import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, OnInit, signal, ViewEncapsulation } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { Auth } from '../../../../core/auth/auth';
import { ToastService } from '../../../../core/toast/toast.service';
import { describeHttpError } from '../../../../shared/errors/business-error-messages';
import { hasAnyRoleFamily } from '../../../../shared/utils';
import {
  SYSTEM_SETTING_GROUP_LABELS,
  SystemSettingGroup,
  SystemSettingsApi,
  SystemSettingViewItem,
  validateSystemSettingValue,
} from '../../data-access/system-settings-api';

@Component({
  selector: 'app-system-settings',
  imports: [RouterLink],
  templateUrl: './system-settings.html',
  styleUrl: './system-settings.scss',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SystemSettingsPage implements OnInit {
  private readonly api = inject(SystemSettingsApi);
  private readonly auth = inject(Auth);
  private readonly destroyRef = inject(DestroyRef);
  private readonly toast = inject(ToastService);

  protected readonly canEdit = computed(() => hasAnyRoleFamily(this.auth.user(), ['admin']));

  protected readonly settings = signal<readonly SystemSettingViewItem[]>([]);
  protected readonly loading = signal(false);
  protected readonly loadError = signal('');
  protected readonly savingKey = signal<string | null>(null);
  protected readonly selectedCategory = signal<SystemSettingGroup>('ALL');
  protected readonly searchQuery = signal('');
  protected readonly editingItem = signal<SystemSettingViewItem | null>(null);
  protected readonly editValue = signal('');

  protected readonly categories: readonly { key: SystemSettingGroup; label: string }[] = [
    { key: 'ALL', label: 'Tất cả tham số' },
    { key: 'CheckIn', label: SYSTEM_SETTING_GROUP_LABELS.CheckIn },
    { key: 'PreMission', label: SYSTEM_SETTING_GROUP_LABELS.PreMission },
    { key: 'Hangfire', label: SYSTEM_SETTING_GROUP_LABELS.Hangfire },
    { key: 'UploadSession', label: SYSTEM_SETTING_GROUP_LABELS.UploadSession },
    { key: 'DroneAi', label: SYSTEM_SETTING_GROUP_LABELS.DroneAi },
  ];

  protected readonly filteredSettings = computed(() => {
    const group = this.selectedCategory();
    const query = this.searchQuery().trim().toLowerCase();
    return this.settings().filter((item) => {
      const matchGroup = group === 'ALL' || item.group === group;
      if (!matchGroup) return false;
      if (!query) return true;
      return (
        item.key.toLowerCase().includes(query) ||
        item.groupLabel.toLowerCase().includes(query) ||
        item.description.toLowerCase().includes(query) ||
        item.value.toLowerCase().includes(query)
      );
    });
  });

  ngOnInit(): void {
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.loadError.set('');
    this.api
      .getAll()
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.loading.set(false)),
      )
      .subscribe({
        next: (items) => this.settings.set(items),
        error: (err: unknown) => {
          const msg = describeHttpError(err, 'Không thể tải cấu hình hệ thống từ máy chủ.');
          this.settings.set([]);
          this.loadError.set(msg);
          this.toast.error(msg);
        },
      });
  }

  protected onSearchInput(event: Event): void {
    const target = event.target;
    if (target instanceof HTMLInputElement) {
      this.searchQuery.set(target.value);
    }
  }

  protected onEditInput(event: Event): void {
    const target = event.target;
    if (target instanceof HTMLInputElement) {
      this.editValue.set(target.value);
    }
  }

  protected startEdit(item: SystemSettingViewItem): void {
    if (!this.canEdit()) return;
    this.editingItem.set(item);
    this.editValue.set(item.value);
  }

  protected cancelEdit(): void {
    this.editingItem.set(null);
    this.editValue.set('');
  }

  protected saveEdit(): void {
    const item = this.editingItem();
    if (!item) return;
    if (!this.canEdit()) {
      this.toast.error('Chỉ Quản trị hệ thống mới có quyền thay đổi tham số.');
      return;
    }

    const nextVal = this.editValue().trim();
    if (nextVal === item.value) {
      this.cancelEdit();
      return;
    }

    const validationError = validateSystemSettingValue(item, nextVal);
    if (validationError) {
      this.toast.error(validationError);
      return;
    }

    this.savingKey.set(item.key);
    this.api
      .update(item.key, nextVal)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.savingKey.set(null)),
      )
      .subscribe({
        next: (updated) => {
          const savedValue = updated && updated.value !== '' ? updated.value : nextVal;
          this.settings.update((list) =>
            list.map((s) => (s.key === item.key ? { ...s, value: savedValue } : s)),
          );
          this.cancelEdit();
          this.toast.success(`Đã cập nhật tham số ${item.key}.`);
        },
        error: (err: unknown) => {
          const msg = describeHttpError(err, `Không thể cập nhật tham số ${item.key}.`);
          this.toast.error(msg);
        },
      });
  }
}
