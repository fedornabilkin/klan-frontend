import { expect, it } from 'vitest';
import { notePreview, limitDraft } from './notes';

it('keeps short notes intact and previews the first 500 characters of legacy notes', () => {
  const first = 'а'.repeat(499) + '🏆';
  expect(notePreview(first)).toBe(first);
  expect(notePreview(first + 'б'.repeat(19000))).toBe(first);
});

it('limits new drafts to 5000 whole Unicode characters', () => {
  const text = 'я'.repeat(4999) + '🏆';
  expect(limitDraft(text)).toBe(text);
  expect(limitDraft(text + 'а')).toBe(text);
});
