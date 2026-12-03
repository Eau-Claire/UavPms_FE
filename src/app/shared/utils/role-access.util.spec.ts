import { describe, expect, it } from 'vitest';
import {
  canEditDroneFleet,
  canManageDroneFleet,
  canManagePreMission,
  canPerformDroneBist,
  extractRoleFamilies,
} from './role-access.util';

describe('role-access utility', () => {
  it.each(['Admin', 'ADMIN', 'SystemAdmin', 'SYSTEM_ADMIN', 'systemadmin'])(
    'maps the single runtime role %s to the admin family',
    (role) => {
      expect(extractRoleFamilies({ role })).toEqual(new Set(['admin']));
      expect(canManagePreMission({ role })).toBe(true);
      expect(canPerformDroneBist({ role })).toBe(true);
    },
  );

  it.each(['Admin', 'ADMIN', 'SystemAdmin', 'SYSTEM_ADMIN', 'systemadmin'])(
    'maps the multi-role runtime shape containing %s to the admin family',
    (role) => {
      const principal = { role, roles: ['Inspector', 'Analyst'] };

      expect(extractRoleFamilies(principal)).toContain('admin');
      expect(canManagePreMission(principal)).toBe(true);
      expect(canPerformDroneBist(principal)).toBe(true);
    },
  );

  it('does not grant admin permissions to an unknown role', () => {
    const principal = { role: 'Administrator' };

    expect(extractRoleFamilies(principal).size).toBe(0);
    expect(canManagePreMission(principal)).toBe(false);
    expect(canPerformDroneBist(principal)).toBe(false);
  });

  it('grants edit and region-transfer access to Technician through a multi-role union', () => {
    const principal = { role: 'Inspector', roles: ['Inspector', 'Technician'] };

    expect(canEditDroneFleet(principal)).toBe(true);
    expect(canManageDroneFleet(principal)).toBe(false);
  });

  it('keeps Inspector and Analyst read-only for fleet changes', () => {
    expect(canEditDroneFleet({ role: 'Inspector', roles: ['Analyst'] })).toBe(false);
  });
});
