import type { Capability } from '@shared/access'

export const navigation = [
  { title: 'ТЕРРИТОРИЯ', links: [
    { to: '/', title: 'Обзор', icon: 'compass' },
    { to: '/users', title: 'Участники', icon: 'users' },
    { to: '/teams', title: 'Команды', icon: 'shield-halved' },
  ] },
  { title: 'ДЕЙСТВУЙ', links: [
    { to: '/events', title: 'Встречи', icon: 'calendar-days' },
    { to: '/challenges', title: 'Челленджи', icon: 'fire' },
    { to: '/checklist', title: 'Чек-лист дня', icon: 'calendar-days' },
    { to: '/snapshot', title: 'Слепок дня', icon: 'clock' },
    { to: '/notes', title: 'Заметки', icon: 'microphone' },
  ] },
  { title: 'СООБЩЕСТВО', links: [
    { to: '/news', title: 'Новости', icon: 'newspaper' },
    { to: '/books', title: 'Библиотека', icon: 'book-open' },
    { to: '/rules', title: 'Кодекс сообщества', icon: 'scroll' },
    { to: '/stats', title: 'Статистика', icon: 'chart-simple' },
    { to: '/feedback', title: 'Обратная связь', icon: 'comment' },
  ] },
]

export const managementNavigation = [
  { to: '/admin', title: 'Управление', icon: 'sliders', capability: 'content.manage' },
  { to: '/admin/catalogs', title: 'Справочники', icon: 'tags', capability: 'catalog.manage' },
  { to: '/admin/analytics', title: 'Аналитика', icon: 'chart-simple', capability: 'analytics.read' },
] as const

export const otherSection = 'Другое'

export function feedbackSections(can: (capability: Capability) => boolean, isAdmin: boolean) {
  const titles = [
    ...navigation.flatMap(group => group.links.map(link => link.title)),
    'Профиль', 'Мои данные',
    ...managementNavigation.filter(link => can(link.capability)).map(link => link.title),
    ...(isAdmin ? ['Постоянный доступ'] : []),
    otherSection,
  ]
  return titles.map(title => ({ label: title, value: title }))
}
