import { describe, expect, it } from 'vitest';
import {
  isEmergencyPriority,
  maintenanceExecutionMethodLabel,
  maintenancePriorityColorClass,
  maintenancePriorityLabel,
  maintenanceProofTypeLabel,
} from './maintenance-labels';

describe('maintenance-labels (V3 FR-008 / FR-002 / FR-003)', () => {
  it('maps Emergency to Nghiêm trọng, High|Medium|Low|Normal to Thông thường, and empty/unknown to —', () => {
    expect(maintenancePriorityLabel('Emergency')).toBe('Nghiêm trọng');
    expect(maintenancePriorityLabel('emergency')).toBe('Nghiêm trọng');

    for (const value of ['High', 'Medium', 'Low', 'Normal', 'high', 'medium', 'low', 'normal']) {
      expect(maintenancePriorityLabel(value)).toBe('Thông thường');
    }

    for (const emptyOrUnknown of ['', '   ', 'Unknown', 'Other', null, undefined]) {
      expect(maintenancePriorityLabel(emptyOrUnknown as string)).toBe('—');
    }

    for (const sample of ['Emergency', 'High', 'Medium', 'Low', 'Normal', '', 'Unknown']) {
      const label = maintenancePriorityLabel(sample);
      expect(label).not.toBe('N/A');
      expect(label).not.toBe('Khẩn cấp');
      expect(label).not.toBe('Bình thường');
    }
  });

  it('returns plain semantic text classes without pill borders or background fills', () => {
    const emergencyClass = maintenancePriorityColorClass('Emergency');
    expect(emergencyClass).toContain('text-rose-600');
    expect(emergencyClass).not.toContain('border');
    expect(emergencyClass).not.toContain('bg-');

    const normalClass = maintenancePriorityColorClass('High');
    expect(normalClass).toContain('text-slate-');
    expect(normalClass).not.toContain('border');
    expect(normalClass).not.toContain('bg-');

    expect(maintenancePriorityColorClass('')).toContain('text-slate-');
  });

  it('identifies Emergency priority case-insensitively', () => {
    expect(isEmergencyPriority('Emergency')).toBe(true);
    expect(isEmergencyPriority('emergency')).toBe(true);
    expect(isEmergencyPriority('High')).toBe(false);
    expect(isEmergencyPriority('Medium')).toBe(false);
    expect(isEmergencyPriority('Low')).toBe(false);
    expect(isEmergencyPriority('Normal')).toBe(false);
    expect(isEmergencyPriority('')).toBe(false);
    expect(isEmergencyPriority(null)).toBe(false);
  });

  it('maps proof types Before/After to Trước sửa / Sau sửa', () => {
    expect(maintenanceProofTypeLabel('Before')).toBe('Trước sửa');
    expect(maintenanceProofTypeLabel('before')).toBe('Trước sửa');
    expect(maintenanceProofTypeLabel('After')).toBe('Sau sửa');
    expect(maintenanceProofTypeLabel('after')).toBe('Sau sửa');
    expect(maintenanceProofTypeLabel('')).toBe('—');
    expect(maintenanceProofTypeLabel(null)).toBe('—');
  });

  it('maps execution methods PowerCut/Hotline cleanly', () => {
    expect(maintenanceExecutionMethodLabel('PowerCut')).toBe('Cắt điện để thi công');
    expect(maintenanceExecutionMethodLabel('Hotline')).toBe('Thi công hotline (không cắt điện)');
    expect(maintenanceExecutionMethodLabel('')).toBe('—');
    expect(maintenanceExecutionMethodLabel(null)).toBe('—');
  });
});
