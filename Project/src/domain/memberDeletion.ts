import type { MemberDeletionPreview } from '@shared/member-deletion';

const removedLabels: Record<keyof MemberDeletionPreview['removed'], string> = {
  sessions: 'Сессии, включая истёкшие',
  checklistMarks: 'Отметки чек-листа',
  checklistMemberships: 'Подписки на позиции чек-листа',
  checklistPriorities: 'Приоритеты месяца',
  personalChecklistItems: 'Личные позиции чек-листа',
  challengeEntries: 'Записи на челленджи',
  challengeResults: 'Результаты челленджей',
  pendingResults: 'Результаты без даты',
  teamMemberships: 'Членство в командах',
  eventEntries: 'Записи на мероприятия',
  eventItems: 'Вещи на мероприятия',
  eventComments: 'Комментарии к участию',
  booksRead: 'Отметки о прочтении книг',
  likes: 'Отметки «Нравится»',
  notes: 'Заметки, включая архив',
  dayLogs: 'Слепки дня',
  daySlots: 'Интервалы в слепках',
  dayItems: 'Занятия в слепках',
  facts: 'Факты профиля',
  achievements: 'Достижения',
  interests: 'Интересы',
  profileTags: 'Привязки тегов',
  telegramLinks: 'Привязки Telegram',
  authRequests: 'Запросы на вход',
  permanentAccess: 'Постоянный доступ администратора',
};

const retainedLabels: Record<keyof MemberDeletionPreview['retained'], string> = {
  sharedChecklistItems: 'Общие позиции чек-листа',
  authoredEntries: 'Публикации без ссылки на автора',
  organizedEvents: 'Мероприятия без ссылки на организатора',
};

function rows<K extends string>(labels: Record<K, string>, counts: Record<K, number>) {
  return (Object.keys(labels) as K[])
    .filter(key => key === 'sessions' || counts[key] > 0)
    .map(key => ({ key, label: labels[key], count: counts[key] }));
}

export function deletionRows(preview: MemberDeletionPreview) {
  return {
    removed: rows(removedLabels, preview.removed),
    retained: rows(retainedLabels, preview.retained),
  };
}
