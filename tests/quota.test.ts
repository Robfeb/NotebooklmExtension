import { describe, expect, it } from 'vitest';
import { formatBytes, quotaStatus, STORAGE_QUOTA_BYTES } from '../src/domain/quota';

describe('quotaStatus', () => {
  it('is ok below 80%', () => {
    expect(quotaStatus(0).level).toBe('ok');
    expect(quotaStatus(STORAGE_QUOTA_BYTES * 0.5).level).toBe('ok');
    expect(quotaStatus(STORAGE_QUOTA_BYTES * 0.79).level).toBe('ok');
  });

  it('warns between 80% and 95%', () => {
    expect(quotaStatus(STORAGE_QUOTA_BYTES * 0.8).level).toBe('warn');
    expect(quotaStatus(STORAGE_QUOTA_BYTES * 0.94).level).toBe('warn');
  });

  it('is critical at 95% and above', () => {
    expect(quotaStatus(STORAGE_QUOTA_BYTES * 0.95).level).toBe('critical');
    expect(quotaStatus(STORAGE_QUOTA_BYTES).level).toBe('critical');
  });

  it('computes the percentage', () => {
    expect(quotaStatus(STORAGE_QUOTA_BYTES / 2).percent).toBe(50);
    expect(quotaStatus(0, 0).percent).toBe(0);
  });
});

describe('formatBytes', () => {
  it('formats B, KB and MB', () => {
    expect(formatBytes(500)).toBe('500 B');
    expect(formatBytes(2048)).toBe('2.0 KB');
    expect(formatBytes(5 * 1024 * 1024)).toBe('5.00 MB');
  });
});
