import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { EntityLink } from '../../../../shared/components/entity-link/entity-link';
import { statusTone } from '../../../../shared/status/status';
import type { GisSeverityLevel } from '../../../../shared/gis/gis-style';
import type { GisHotspot } from '../../data-access/gis-hotspots';
import type { GisAreaRow } from '../../data-access/gis-map-view';

/** FE-REQ-207-gis-anchor FR-006/015/016/017 — bảng trái "Trong khung nhìn". */

export type GisSideTab = 'hotspots' | 'areas';

@Component({
  selector: 'app-gis-side-panel',
  imports: [EntityLink, NzIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './gis-side-panel.html',
  styleUrl: './gis-side-panel.scss',
})
export class GisSidePanel {
  readonly hotspots = input.required<readonly GisHotspot[]>();
  readonly counts = input.required<Readonly<Record<GisSeverityLevel, number>>>();
  readonly areaRows = input.required<readonly GisAreaRow[]>();
  readonly tab = input.required<GisSideTab>();

  readonly tabChange = output<GisSideTab>();
  readonly collapse = output<void>();
  readonly hotspotSelect = output<GisHotspot>();
  readonly areaSelect = output<GisAreaRow>();

  protected toneClass(status: string): string {
    return `tone-${statusTone(status)}`;
  }
}
