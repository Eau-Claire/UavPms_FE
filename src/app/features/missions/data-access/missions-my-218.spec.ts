import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { describe, expect, it } from 'vitest';
import { MissionsApi } from './missions-api';

describe('FE-REQ-218 personal missions payload integrity', () => {
  it.each([{ data: {} }, { data: { items: 0 } }, { data: [{ status: 'Draft' }] }])('rejects malformed payload %j', async (raw) => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const result = firstValueFrom(TestBed.inject(MissionsApi).my());
    const checking = expect(result).rejects.toThrow();
    TestBed.inject(HttpTestingController).expectOne((r) => r.url.endsWith('/missions/my')).flush(raw);
    await checking;
  });

  it('returns empty only for an actual empty collection', async () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const result = firstValueFrom(TestBed.inject(MissionsApi).my());
    TestBed.inject(HttpTestingController).expectOne((r) => r.url.endsWith('/missions/my')).flush({ data: [] });
    await expect(result).resolves.toEqual([]);
  });
});
