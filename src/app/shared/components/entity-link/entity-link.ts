import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Auth } from '../../../core/auth/auth';
import { canAccess, ROUTE_ROLES } from '../../../core/auth/route-access';

/**
 * FE-REQ-207-gis-anchor FR-024 — mã thực thể là liên kết chéo theo quyền (UI_DESIGN_TOKENS §7a).
 * Route tập trung ở đây; role không vào được trang đích → chữ thường (không để người dùng bấm rồi gặp 403).
 */

export type EntityLinkType =
  | 'tower'
  | 'line'
  | 'span'
  | 'anomaly'
  | 'ticket'
  | 'mission'
  | 'project'
  | 'drone'
  | 'region';

export interface EntityLinkTarget {
  readonly commands: readonly string[];
  readonly queryParams: Readonly<Record<string, string>> | null;
  /** Danh sách role được vào; `null` = mọi người dùng đã đăng nhập (route không gắn roleGuard). */
  readonly access: readonly string[] | null;
}

const MISSING_LABEL = '—';

/** Route + quyền theo loại thực thể (khớp `app.routes.ts` / `ROUTE_ROLES`). */
export function entityLinkTarget(
  type: EntityLinkType,
  id: string | null | undefined,
  lineId?: string | null,
): EntityLinkTarget | null {
  if (!id) return null;
  switch (type) {
    case 'tower':
      return { commands: ['/towers', id], queryParams: null, access: null };
    case 'line':
      return { commands: ['/lines', id], queryParams: null, access: ROUTE_ROLES.lineManagement };
    case 'span':
      // Trang tuyến chưa làm nổi khoảng cột (BACKLOG B-07) nhưng vẫn mở đúng tuyến.
      if (!lineId) return null;
      return {
        commands: ['/lines', lineId],
        queryParams: { span: id },
        access: ROUTE_ROLES.lineManagement,
      };
    case 'anomaly':
      return { commands: ['/ai-review', id], queryParams: null, access: ROUTE_ROLES.aiReview };
    case 'ticket':
      return { commands: ['/maintenance', id], queryParams: null, access: ROUTE_ROLES.maintenance };
    case 'mission':
      return { commands: ['/missions', id], queryParams: null, access: null };
    case 'project':
      return { commands: ['/projects', id], queryParams: null, access: ROUTE_ROLES.projects };
    case 'drone':
      return { commands: ['/drones', id], queryParams: null, access: null };
    case 'region':
      // Link tạm tới danh sách cột lọc theo vùng; FE-REQ-209 đổi sang /regions/:id.
      return { commands: ['/towers'], queryParams: { regionId: id }, access: null };
  }
}

@Component({
  selector: 'app-entity-link',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (target(); as link) {
      <a class="entity-link" [routerLink]="link.commands" [queryParams]="link.queryParams">{{
        text()
      }}</a>
    } @else {
      <span class="entity-text">{{ text() }}</span>
    }
  `,
  styles: `
    :host {
      display: inline;
    }
    .entity-link {
      color: var(--color-brand-primary);
      font-weight: 600;
      text-decoration: none;
    }
    .entity-link:hover,
    .entity-link:focus-visible {
      text-decoration: underline;
    }
  `,
})
export class EntityLink {
  private readonly auth = inject(Auth);

  readonly type = input.required<EntityLinkType>();
  readonly id = input<string | null | undefined>(null);
  readonly label = input<string | null | undefined>(null);
  /** Chỉ cho `type="span"`: tuyến chứa khoảng cột. */
  readonly lineId = input<string | null | undefined>(null);

  protected readonly text = computed(() => this.label() || MISSING_LABEL);

  /** `null` khi thiếu id hoặc role không vào được trang đích → hiện chữ thường. */
  protected readonly target = computed(() => {
    const target = entityLinkTarget(this.type(), this.id(), this.lineId());
    if (!target) return null;
    if (target.access && !canAccess(this.auth.user()?.role, target.access)) return null;
    return target;
  });
}
