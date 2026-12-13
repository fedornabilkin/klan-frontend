import { describe, expect, it } from 'vitest'
import { levelCapabilities, type AccessLevel } from '@shared/access'
import { feedbackSections, navigation } from './navigation'

const sections = (role: AccessLevel) => feedbackSections(
  capability => levelCapabilities[role].includes(capability), role === 'admin',
).map(option => option.value)

describe('feedback sections', () => {
  it('includes the community menu and one fallback, without admin tools', () => {
    const titles = sections('member')
    for (const group of navigation) {
      for (const link of group.links) expect(titles).toContain(link.title)
    }
    expect(titles).toContain('Профиль')
    expect(titles).not.toContain('Управление')
    expect(titles.at(-1)).toBe('Другое')
    expect(new Set(titles).size).toBe(titles.length)
  })

  it('only offers the management sections available to the author', () => {
    expect(sections('moderator')).toContain('Справочники')
    expect(sections('moderator')).not.toContain('Аналитика')
    expect(sections('moderator')).not.toContain('Постоянный доступ')
    expect(sections('admin')).toContain('Постоянный доступ')
    expect(sections('admin')).toContain('Аналитика')
    expect(sections('admin').at(-1)).toBe('Другое')
  })
})
