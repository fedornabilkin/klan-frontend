import { describe, expect, it } from 'vitest';
import { deletionRows } from './memberDeletion';
import type { MemberDeletionPreview } from '@shared/member-deletion';

const preview: MemberDeletionPreview = {
  revision: 'abc',
  removed: {
    sessions: 0, checklistMarks: 5, checklistMemberships: 2, checklistPriorities: 0, personalChecklistItems: 0,
    challengeEntries: 0, challengeResults: 4, pendingResults: 0, teamMemberships: 0,
    eventEntries: 0, eventItems: 0, eventComments: 0, booksRead: 0, likes: 0, notes: 0, dayLogs: 0,
    daySlots: 0, dayItems: 0, facts: 0, achievements: 0, interests: 0, profileTags: 0,
    telegramLinks: 0, authRequests: 0, permanentAccess: 0,
  },
  retained: { sharedChecklistItems: 1, authoredEntries: 0, organizedEvents: 0 },
};

describe('подтверждение удаления профиля', () => {
  it('показывает сессии первыми даже при нуле и отделяет общие позиции от личных данных', () => {
    const { removed, retained } = deletionRows(preview);
    expect(removed.map(row => [row.key, row.count])).toEqual([
      ['sessions', 0], ['checklistMarks', 5], ['checklistMemberships', 2], ['challengeResults', 4],
    ]);
    expect(retained.map(row => row.key)).toEqual(['sharedChecklistItems']);
  });
});
