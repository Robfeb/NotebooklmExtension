import { describe, expect, it } from 'vitest';
import {
  extractNotebookIdFromHref,
  hashString,
  isSafeNotebookUrl,
  normalizeTitle,
  resolveNotebookRef,
  titleBasedId,
} from '../src/adapter/notebookId';

describe('extractNotebookIdFromHref', () => {
  it('extracts the id from notebook URLs', () => {
    expect(extractNotebookIdFromHref('https://notebooklm.google.com/notebook/abc123def')).toBe(
      'abc123def',
    );
    expect(
      extractNotebookIdFromHref('https://notebooklm.google.com/notebook/ab-c_123?pli=1'),
    ).toBe('ab-c_123');
    expect(extractNotebookIdFromHref('/notebook/xyz789')).toBe('xyz789');
  });

  it('returns null for non-notebook URLs', () => {
    expect(extractNotebookIdFromHref('https://notebooklm.google.com/')).toBeNull();
    expect(extractNotebookIdFromHref('https://notebooklm.google.com/notebook/')).toBeNull();
    expect(extractNotebookIdFromHref('https://notebooklm.google.com/notebook/ab')).toBeNull();
    expect(extractNotebookIdFromHref('')).toBeNull();
  });
});

describe('normalizeTitle', () => {
  it('trims, collapses whitespace and lowercases', () => {
    expect(normalizeTitle('  My   Notebook\n  ')).toBe('my notebook');
  });
});

describe('hashString / titleBasedId', () => {
  it('is deterministic', () => {
    expect(hashString('hello')).toBe(hashString('hello'));
    expect(titleBasedId('My Notebook')).toBe(titleBasedId('my   notebook'));
  });

  it('produces different ids for different titles', () => {
    expect(titleBasedId('Alpha')).not.toBe(titleBasedId('Beta'));
  });
});

describe('resolveNotebookRef', () => {
  it('prefers the id embedded in the URL', () => {
    const ref = resolveNotebookRef(
      'https://notebooklm.google.com/notebook/abc123',
      'Some title',
    );
    expect(ref).toEqual({
      id: 'abc123',
      title: 'Some title',
      url: 'https://notebooklm.google.com/notebook/abc123',
    });
  });

  it('falls back to a deterministic title hash when the URL has no id', () => {
    const a = resolveNotebookRef('https://notebooklm.google.com/', 'My Notebook');
    const b = resolveNotebookRef('https://notebooklm.google.com/', '  my   notebook ');
    expect(a).not.toBeNull();
    expect(a?.id.startsWith('t-')).toBe(true);
    expect(a?.id).toBe(b?.id);
  });

  it('returns null when neither URL id nor title is available', () => {
    expect(resolveNotebookRef('https://notebooklm.google.com/', '')).toBeNull();
    expect(resolveNotebookRef('', '   ')).toBeNull();
  });

  it('normalizes whitespace in the title', () => {
    const ref = resolveNotebookRef('https://notebooklm.google.com/notebook/abc123', '  A  B ');
    expect(ref?.title).toBe('A B');
  });

  it('rejects unsafe or external URLs', () => {
    expect(resolveNotebookRef('javascript:alert(1)', 'Title')).toBeNull();
    expect(resolveNotebookRef('file:///etc/passwd', 'Title')).toBeNull();
    expect(resolveNotebookRef('https://evil.example/notebook/abc123', 'Title')).toBeNull();
  });
});

describe('isSafeNotebookUrl', () => {
  it('allows only HTTPS URLs on supported NotebookLM origins without credentials', () => {
    expect(isSafeNotebookUrl('https://notebooklm.google.com/notebook/abc123')).toBe(true);
    expect(isSafeNotebookUrl('https://notebook.google.com/notebook/abc123')).toBe(true);
    expect(isSafeNotebookUrl('http://notebooklm.google.com/notebook/abc123')).toBe(false);
    expect(isSafeNotebookUrl('https://user:pass@notebooklm.google.com/notebook/abc123')).toBe(
      false,
    );
    expect(isSafeNotebookUrl('https://notebooklm.google.com.evil.test/notebook/abc123')).toBe(
      false,
    );
    expect(isSafeNotebookUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeNotebookUrl('file:///tmp/test.html')).toBe(false);
    expect(isSafeNotebookUrl('not-a-url')).toBe(false);
  });
});
