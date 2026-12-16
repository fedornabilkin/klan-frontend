<script setup lang="ts">
import { computed, onMounted, onScopeDispose, ref } from 'vue'
import { RouterLink, RouterView, useRoute, useRouter } from 'vue-router'
import { userPath } from '@shared/user-links'
import { navigation, managementNavigation } from '@/domain/navigation'
import { useAuthStore } from '@/stores/auth'
import { subscribeRealtime } from '@/services/realtime'
import Icon from '@/components/ui/Icon.vue'
import UserAvatar from '@/components/ui/UserAvatar.vue'
import HeaderOnline from '@/components/features/HeaderOnline.vue'
import { detailBreadcrumb } from '@/composables/useDetailBreadcrumb'
import ErrorBoundary from '@/components/ui/ErrorBoundary.vue'

const auth = useAuthStore()
const route = useRoute()
const router = useRouter()
onScopeDispose(subscribeRealtime(async event => {
  if (event.type !== 'invalidate' || !['access-settings', 'teams'].includes(event.resource)) return
  await auth.restore(true)
  if (!auth.user) await router.replace({name:'login'})
  else if (route.meta.admin && !auth.isAdmin) await router.replace({name:'dashboard'})
}))
const compact = ref(false)
function updateHeader() {
  compact.value = window.scrollY >= 32
}
function scrollToTop() {
  window.scrollTo({ top: 0 })
}
onMounted(() => {
  updateHeader()
  window.addEventListener('scroll', updateHeader, { passive: true })
})
onScopeDispose(() => window.removeEventListener('scroll', updateHeader))

const menuOpen = ref(false)
const loggingOut = ref(false)
const logoutError = ref('')
const accountRole = computed(() => auth.isAdmin ? 'Администратор' : auth.user?.access?.level === 'moderator' ? 'Модератор' : 'Участник сообщества')
const managementLinks = computed(() => managementNavigation.filter(link => auth.can(link.capability)))
const currentTitle = computed(() => route.meta.title as string || navigation.flatMap(g => g.links).find(l => l.to !== '/' && route.path.startsWith(l.to))?.title || 'Обзор')
const sectionPath = computed(() => '/' + route.path.split('/')[1])
const parentTitle = computed(() => route.path.startsWith('/admin/') ? 'Управление' : route.params.id ? currentTitle.value : '')
async function logout() {
  if (loggingOut.value) return
  loggingOut.value = true
  logoutError.value = ''
  try { await auth.logout(); await router.push('/login') }
  catch { logoutError.value = 'Не удалось выйти. Повторите попытку.' }
  finally { loggingOut.value = false }
}
</script>

<template lang="pug">
.app-shell
  button.mobile-backdrop(v-if="menuOpen" aria-label="Закрыть меню" @click="menuOpen = false")
  aside.sidebar(:class="{ 'is-open': menuOpen }")
    RouterLink.brand(to="/" @click="menuOpen = false" aria-label="Клан — главная")
      img.brand-mark(src="@/assets/klan-wordmark.jpg" width="144" height="36" alt="")
    .sidebar-inner
      nav.main-nav(aria-label="Основная навигация")
        .nav-group(v-for="group in navigation" :key="group.title")
          p.nav-caption {{ group.title }}
          RouterLink.nav-link(v-for="link in group.links" :key="link.to" :to="link.to" :class="{ active: link.to === '/' ? route.path === '/' : route.path.startsWith(link.to) }" @click="menuOpen = false")
            Icon(:name="link.icon")
            span {{ link.title }}
            span.nav-dot(v-if="link.to === '/challenges'")
        RouterLink.nav-link(v-for="link in managementLinks" :key="link.to" :to="link.to" :class="{ 'admin-link': link.to === '/admin' }" @click="menuOpen = false")
          Icon(:name="link.icon")
          span {{ link.title }}
      .sidebar-manifest
        Icon(name="mountain-sun")
        p Свои люди.
          br
          | Настоящие дела.
        span Закрытое сообщество
  .workspace
    header.topbar(:class="{ 'is-compact': compact }")
      .topbar-start
        button.icon-button.mobile-menu(aria-label="Открыть меню" :aria-expanded="menuOpen" @click="menuOpen = !menuOpen")
          Icon(name="bars")
        nav.compact-nav(v-if="compact" aria-label="Навигация по разделам")
          button.icon-button.compact-home(v-if="route.path === '/'" type="button" aria-label="Наверх" data-tooltip="Наверх" @click="scrollToTop")
            Icon(name="chevron-up")
          RouterLink.icon-button.compact-home(v-else to="/" aria-label="Главная" data-tooltip="Главная")
            Icon(name="house")
          RouterLink.icon-button(v-if="parentTitle" :to="sectionPath" :aria-label="parentTitle" :data-tooltip="parentTitle")
            Icon(name="arrow-left")
        RouterLink.mobile-brand(v-if="!compact" to="/" aria-label="Клан — главная")
          img(src="@/assets/klan-wordmark.jpg" width="96" height="24" alt="Клан")
        nav.breadcrumbs(v-if="!compact" aria-label="Хлебные крошки")
          RouterLink(to="/") Главная
          Icon(name="chevron-right")
          template(v-if="route.path.startsWith('/admin/')")
            RouterLink(to="/admin") Управление
            Icon(name="chevron-right")
          RouterLink(v-if="route.params.id" :to="sectionPath") {{ currentTitle }}
          span(v-else) {{ currentTitle }}
          template(v-if="route.params.id")
            Icon(name="chevron-right")
            span(aria-current="page") {{ detailBreadcrumb?.path === route.path ? detailBreadcrumb.title : 'Загрузка…' }}
      .topbar-actions
        HeaderOnline(v-if="auth.user" :compact="compact")
        span.private-badge
          Icon(name="lock" :title="compact ? 'Закрытое сообщество' : undefined")
          span(v-if="!compact") Закрытое сообщество
        RouterLink.icon-button.header-rules(to="/rules" data-tooltip="Правила сообщества" aria-label="Правила сообщества")
          Icon(name="circle-question")
        .topbar-account(v-if="auth.user" aria-label="Мой аккаунт")
          RouterLink.icon-button.compact-profile(v-if="compact" :to="userPath(auth.user)" :aria-label="`Мой профиль: ${auth.user.name}`" :data-tooltip="`${auth.user.name} · ${accountRole}`" @click="menuOpen = false")
            Icon(name="user")
          UserAvatar.account-profile(v-else :user="auth.user" :aria-label="`Мой профиль: ${auth.user.name}`" @click="menuOpen = false")
            small.account-role {{ accountRole }}
          button.icon-button.account-logout(:disabled="loggingOut" :aria-busy="loggingOut" :data-tooltip="loggingOut ? 'Выходим…' : 'Выйти'" :aria-label="loggingOut ? 'Выходим из аккаунта' : 'Выйти из аккаунта'" @click="logout")
            Icon(name="right-from-bracket")
    p.account-error(v-if="logoutError" role="alert") {{ logoutError }}
    main.main-content
      RouterView(v-slot="{ Component }")
        ErrorBoundary(:key="route.name" :reset-on="route.path")
          component(:is="Component")
    footer.app-footer
      span KLAN / СИЛА В ЛЮДЯХ
      RouterLink(to="/feedback") Сделаем сообщество лучше
    nav.mobile-nav(aria-label="Быстрый доступ")
      RouterLink(to="/")
        Icon(name="compass")
        | Главная
      RouterLink(to="/challenges" :class="{ active: route.meta.resource === 'challenges' }")
        Icon(name="fire")
        | Вызовы
      RouterLink(to="/checklist")
        Icon(name="check-circle")
        | Чек-лист
      RouterLink(to="/users" :class="{ active: route.meta.resource === 'users' }")
        Icon(name="users")
        | Люди
      button(type="button" :aria-expanded="menuOpen" @click="menuOpen = true")
        Icon(name="bars")
        | Ещё
</template>

<style scoped>
.account-profile{font-size:.78rem}.account-role{color:var(--muted);font-size:.66rem}
.workspace { --compact-header-height: 2.75rem }
.main-content :deep(:is(a, button, input, select, textarea, [tabindex], [id])), .app-footer a {
  scroll-margin-top: calc(var(--compact-header-height) + .5rem);
}
.topbar {
  --expanded-height: 4.4rem;
  position: sticky;
  top: 0;
  z-index: 30;
  height: var(--expanded-height);
  flex-shrink: 0;
}
.topbar.is-compact {
  height: var(--compact-header-height);
  /* Сохраняем положение контента и длину прокрутки при смене высоты. */
  margin-bottom: calc(var(--expanded-height) - var(--compact-header-height));
  border-bottom: 0;
  box-shadow: 0 1px var(--border), 0 .25rem .75rem #0003;
}
.compact-nav { display: flex }
.compact-home { color: var(--accent) }
.is-compact .topbar-start, .is-compact .topbar-actions { gap: .35rem }
.is-compact .topbar-account { gap: 0; padding-left: .25rem }
.is-compact .account-logout { margin-left: 0 }
.is-compact .private-badge { justify-content: center; width: 2rem }
.is-compact .private-badge svg { font-size: .82rem }
.account-profile :deep(.user-avatar-copy) { max-width: 20rem }
.account-profile :deep(.user-avatar-copy > *) { white-space: nowrap; overflow: hidden; text-overflow: ellipsis }
.is-compact + .account-error { position: sticky; top: var(--compact-header-height); z-index: 29 }
.topbar-start{min-width:0;flex:1 1 auto}.breadcrumbs{min-width:0;overflow:hidden;white-space:nowrap}.breadcrumbs>a,.breadcrumbs>span{overflow:hidden;text-overflow:ellipsis;min-width:0}.breadcrumbs>svg{flex-shrink:0}.topbar-actions{min-width:0;flex:0 1 auto}.topbar-account{display:flex;align-items:center;gap:.25rem;min-width:0;border-left:1px solid var(--border);padding-left:.8rem}.account-profile{display:flex;align-items:center;gap:.7rem;min-width:0;border-radius:.35rem}.account-profile :deep(.avatar){flex-shrink:0}.account-caption{display:flex;flex-direction:column;gap:.2rem;min-width:0;max-width:20rem;text-align:right}.account-caption strong{font-size:.73rem;font-weight:700;white-space:nowrap;text-overflow:ellipsis;overflow:hidden}.account-caption span{font-size:.59rem;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.account-profile:hover .account-caption strong{color:var(--accent)}.account-logout{margin-left:.25rem}.account-error{margin:0;padding:.7rem 1rem;color:#f2a19b;background:#42231e;border-bottom:1px solid #694138;font-size:.8rem;line-height:1.5;overflow-wrap:anywhere}
@media(max-width:75rem){.private-badge{display:none}.account-caption{max-width:15rem}}
@media(max-width:40rem){.topbar{gap:.4rem}.topbar-start{flex:0 0 auto}.breadcrumbs,.header-rules{display:none}.topbar-actions{flex:1 1 auto;justify-content:flex-end;gap:.35rem}.topbar-account{max-width:100%;padding-left:.5rem}.account-profile{gap:.45rem;min-width:0}.account-caption{max-width:calc(100vw - 11.5rem)}.account-caption strong{font-size:.68rem}.account-caption span{font-size:.55rem}.account-logout{margin-left:0}}
@media(max-width:40rem){
  .topbar{display:grid;grid-template-columns:auto minmax(0,1fr);align-items:center}
  .topbar-actions{grid-area:1/2}
}

@media (max-width: 40rem), (pointer: coarse) and (max-width: 64rem) and (max-height: 32rem) {
  .main-content, .topbar, .app-footer, .account-error {
    padding-inline: max(.625rem, env(safe-area-inset-left)) max(.625rem, env(safe-area-inset-right));
  }
}

.mobile-brand, .mobile-nav { display: none }
@media (max-width: 40rem) {
  .account-profile :deep(.user-avatar-copy),
  .breadcrumbs, .mobile-menu { display: none }
  .topbar-start { grid-area: 1/1 }
  .topbar { --expanded-height: 3.95rem; border: 0 }
  .mobile-brand { display: flex; align-items: center; min-height: 2.75rem }
  .mobile-brand img { width: clamp(4.5rem, 24vw, 6rem); height: auto; }
  .main-content { padding-top: .75rem }
  .workspace { padding-bottom: calc(4.5rem + env(safe-area-inset-bottom)) }
  .mobile-nav {
    position: fixed;
    inset: auto 0 0;
    z-index: 40;
    display: grid;
    grid-template-columns: repeat(5,1fr);
    padding: .35rem .3rem calc(.35rem + env(safe-area-inset-bottom));
    border-top: 1px solid var(--border);
    background: #161616;
  }
  .mobile-nav a, .mobile-nav button {
    display: grid;
    place-items: center;
    align-content: center;
    gap: .3rem;
    min-height: 3.25rem;
    color: var(--muted);
    font-size: .68rem;
    font-weight: 700;
    background: none;
    border: 0;
  }
  .mobile-nav svg { font-size: 1.15rem }
  .mobile-nav a.active, .mobile-nav a[aria-current], .mobile-nav button:hover { color: var(--accent) }
}
</style>
