import '@angular/compiler';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';
import { environment } from '../../../environments/environment';
import { Auth } from './auth';

describe('FE-REQ-220 current JWT roles', () => {
  afterEach(() => localStorage.clear());

  it.each([
    { role: ['Manager', 'Inspector'] },
    { 'http://schemas.microsoft.com/ws/2008/06/identity/claims/role': ['Manager', 'Inspector'] },
    { roles: ['Manager', 'Inspector'] },
  ])('HC-01 exposes the role array without changing the primary role: %j', (claims) => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const auth = TestBed.inject(Auth);
    const http = TestBed.inject(HttpTestingController);
    auth.login({ username: 'operator@example.test', password: 'fixture-password' }).subscribe();
    const claimsPayload = btoa(JSON.stringify({ ...claims, exp: Math.floor(Date.now() / 1000) + 3600 }))
      .replace(/=+$/, '');
    http.expectOne(`${environment.apiBaseUrl}/auth/login`).flush({
      data: { accessToken: `fixture.${claimsPayload}.fixture`, refreshToken: 'fixture-refresh',
        user: { id: 'u1', email: 'operator@example.test', role: 'Manager' } },
    });
    const roles: unknown = Reflect.get(auth, 'roles');
    expect(typeof roles).toBe('function');
    expect(Reflect.apply(roles as () => readonly string[], auth, [])).toEqual(['Manager', 'Inspector']);
    expect(auth.user()?.role).toBe('Manager');
    http.verify();
  });
});
