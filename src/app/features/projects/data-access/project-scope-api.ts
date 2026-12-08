import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable, of } from 'rxjs';
import { environment } from '../../../../environments/environment';

export interface ProjectScopeTower {
  readonly id: string;
  readonly towerCode: string;
  readonly transmissionLineId: string | null;
  readonly sequenceOrder: number | null;
  readonly towerType: string | null;
  readonly address: string | null;
  readonly latitude: number;
  readonly longitude: number;
}

export interface ProjectScopeSpan {
  readonly id: string;
  readonly transmissionLineId: string;
  readonly coordinates: readonly (readonly [number, number])[];
}

export interface ProjectScopeSnapshot {
  readonly towers: readonly ProjectScopeTower[];
  readonly spans: readonly ProjectScopeSpan[];
}

@Injectable({ providedIn: 'root' })
export class ProjectScopeApi {
  protected readonly http = inject(HttpClient);
  protected readonly url = `${environment.apiBaseUrl}/gis/infrastructure`;

  getRegionScope(regionId: string): Observable<ProjectScopeSnapshot> {
    if (!regionId) return of({ towers: [], spans: [] });
    return of({ towers: [], spans: [] });
  }
}
