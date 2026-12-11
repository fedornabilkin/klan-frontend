<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import type { Activity, ApiResponse, Dashboard, ListResponse } from '@shared/contracts'
import { api, errorMessage } from '@/services/api'
import { communityService } from '@/services/community'
import { subscribeRealtime } from '@/services/realtime'
import { useAuthStore } from '@/stores/auth'
import Icon from '@/components/ui/Icon.vue'
import UserAvatar from '@/components/ui/UserAvatar.vue'
import ErrorBoundary from '@/components/ui/ErrorBoundary.vue'
import WorldMap from '@/components/WorldMap.vue'
import type { MapPoint } from '@/domain/mapMarkers'
import { formatTagFilter, parseTagFilter } from '@shared/tag-names'
import { canonicalTagNames } from '@/domain/tagPopularity'
import CommunityTagFilter from '@/components/features/CommunityTagFilter.vue'
import { useCommunityTags } from '@/composables/useCommunityTags'

import { searchTerm, useFilterDelay } from '@/composables/useFilterDelay'
const filterDelay = useFilterDelay()
const auth = useAuthStore()
const route = useRoute()
const router = useRouter()
const dashboard = ref<Dashboard | null>(null)
const dashboardError = ref('')
const geographyError = ref('')
const points = ref<MapPoint[]>([])
const { ranked: rankedTags, loading: tagsLoading, error: tagsError, refresh: refreshTags } = useCommunityTags()
const mapLoading = ref(false)
const q = ref(String(route.query.q || ''))
const selectedTags = ref(parseTagFilter(String(route.query.tag || '')))
const activity = ref<Activity[]>([])
const activityPage = ref(1)
const activityPages = ref(1)
const activityError = ref('')
const activityLoading = ref(false)
let mapController: AbortController | undefined
let unsubscribe: (() => void) | undefined
let disposed = false
const plurals = new Intl.PluralRules('ru')
function quantity(count: number, one: string, few: string, many: string) {
  const form = plurals.select(count)
  return count + ' ' + (form === 'one' ? one : form === 'few' ? few : many)
}
function participants(count: number) {
  return quantity(count, 'участник', 'участника', 'участников')
}
const matchingCount = computed(() => points.value.reduce((sum, point) => sum + point.count, 0))
const today = new Intl.DateTimeFormat('ru', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date())
const metrics = computed(() => [
  { label: 'Участники', value: dashboard.value?.stats.users },
  { label: 'Города', value: dashboard.value?.stats.cities },
  { label: 'Встречи', value: dashboard.value?.stats.events },
  { label: 'Команды', value: dashboard.value?.stats.teams },
])
const nextEvent = computed(() => dashboard.value?.events[0])
const ownTeam = computed(() => auth.user?.activeTeams[0])
const ranking = computed(() => dashboard.value?.teamRanking)
function date(value?: string) { if (!value) return ''; const d = new Date(value); return Number.isNaN(d.getTime()) ? '' : new Intl.DateTimeFormat('ru', {day:'numeric',month:'short'}).format(d) }
function time(value: string) { return new Intl.DateTimeFormat('ru', {day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}).format(new Date(value)) }
function progress(start?: string, end?: string) { if (!start || !end) return 0; return Math.max(0, Math.min(100, ((Date.now() - Date.parse(start)) / (Date.parse(end) - Date.parse(start))) * 100)) }
async function loadDashboard() {
  try { const result = await communityService.dashboard(); if (!disposed) { dashboard.value = result; dashboardError.value = ''
    if (activityPage.value === 1) activity.value = result.activity.slice(0,5)
    activityPages.value = Math.max(1,Math.ceil((result.activityTotal ?? result.activity.length)/5)) } }
  catch (error) { if (!disposed) dashboardError.value = errorMessage(error) }
}
async function loadMap() {
  mapController?.abort()
  mapController = new AbortController()
  const controller = mapController
  mapLoading.value = true
  try {
    const result = await api.get<ApiResponse<MapPoint[]>>('/geography', {q:searchTerm(String(route.query.q || '')),tag:String(route.query.tag || '')}, controller.signal)
    if (!controller.signal.aborted && !disposed) { points.value = result.data; geographyError.value = '' }
  } catch (error) { if (!controller.signal.aborted && !disposed) geographyError.value = errorMessage(error) }
  finally { if (!controller.signal.aborted && !disposed) mapLoading.value = false }
}
async function loadActivity(more = false) {
  if (activityLoading.value) return
  activityLoading.value = true
  try {
    const page = more ? activityPage.value + 1 : 1
    const result = await api.get<ListResponse<Activity>>('/activity', {page,limit:5})
    if (disposed) return
    activity.value = more ? [...activity.value, ...result.data].filter((item,index,array)=>array.findIndex(a=>a.id===item.id)===index) : result.data
    activityPage.value = page; activityPages.value = result.meta.pages; activityError.value = ''
  } catch(error) { if (!disposed) activityError.value = errorMessage(error) }
  finally { if (!disposed) activityLoading.value = false }
}
watch([rankedTags, selectedTags], ([catalog, selected]) => {
  if (!catalog.length || !selected.length) return
  const names = canonicalTagNames(selected, catalog)
  if (formatTagFilter(names) !== formatTagFilter(selected)) selectedTags.value = names
})
watch([q,selectedTags], () => {
  filterDelay.cancel()
  const text = searchTerm(q.value), tags = formatTagFilter(selectedTags.value)
  if (text === searchTerm(String(route.query.q || '')) && tags === String(route.query.tag || '')) return
  filterDelay.schedule(() => { void router.replace({query:{...route.query, q:text || undefined, tag:tags || undefined}}) })
}, {deep:true})
watch([() => route.query.q, () => route.query.tag], () => {
  filterDelay.cancel()
  const nextQ = searchTerm(String(route.query.q || '')), nextTags = String(route.query.tag || '')
  if (searchTerm(q.value) !== nextQ) q.value = nextQ
  if (formatTagFilter(selectedTags.value) !== nextTags) selectedTags.value = parseTagFilter(nextTags)
  void loadMap()
})
onMounted(() => {
  void loadDashboard(); void loadMap()
  unsubscribe = subscribeRealtime(message => {
    if (message.type === 'activity') { activity.value = [message.data,...activity.value.filter(a=>a.id !== message.data.id)]; activity.value = activity.value.slice(0,Math.max(5,activityPage.value * 5)) }
    else { if (message.resource === 'dashboard' || message.resource === '*') void loadDashboard(); if (message.resource === 'users' || message.resource === '*') void loadMap() }
  })
})
onBeforeUnmount(() => { disposed = true; unsubscribe?.(); mapController?.abort() })
</script>

<template lang="pug">
.dashboard
  .dashboard-intro
    div
      p.today {{ today }}
      h1 Клан сегодня
        span .
  p.inline-error(v-if="dashboardError") {{ dashboardError }}
    button.button.small(@click="loadDashboard") Повторить
  .summary-strip
    div(v-for="metric in metrics" :key="metric.label")
      strong {{ metric.value ?? '—' }}
      span {{ metric.label }}
  .dashboard-grid
    .dashboard-primary
      section.panel.map-panel
        .panel-heading
          div
            h2 Кто из Клана рядом?

        .map-tools
          CommunityTagFilter.map-tag-filter(placeholder="Поиск от 3 букв" v-model="selectedTags" v-model:query="q" :tags="rankedTags" :loading="tagsLoading" :error="tagsError" @retry="refreshTags")
        p.inline-error(v-if="geographyError") {{ geographyError }}
          button.button.small(@click="loadMap") Повторить
        ErrorBoundary
          WorldMap(:points="points" :loading="mapLoading")
        .map-footnote
          span
            i.legend-dot
            | {{ participants(matchingCount) }} · {{ quantity(points.length, 'город', 'города', 'городов') }}
          RouterLink.text-link(:to="{path:'/users',query:{q:q || undefined,tag:formatTagFilter(selectedTags) || undefined}}") К списку
            Icon(name="arrow-right")
      section.panel
        .panel-heading
          div
            h2 Челленджи
          RouterLink.text-link(to="/challenges") Все
            Icon(name="arrow-right")
        p.empty-message(v-if="dashboard && !dashboard.challenges.length") В этом месяце пока нет челленджей.
        RouterLink.challenge-preview(v-for="challenge in dashboard?.challenges.slice(0,2)" :key="challenge.id" :to="'/challenges/' + (challenge.publicId ?? challenge.id)")
          .time-ring(v-if="challenge.schedule?.start && challenge.schedule.end" :style="{'--elapsed': progress(challenge.schedule.start,challenge.schedule.end) + '%'}" title="Прошло времени")
            span {{ Math.round(progress(challenge.schedule.start,challenge.schedule.end)) }}%
            small срока
          .challenge-copy
            h3 {{ challenge.title }}
            p(v-if="challenge.schedule?.start") {{ date(challenge.schedule.start) }} — {{ date(challenge.schedule.end) }}
            p {{ participants(challenge.participantCount ?? challenge.participants.length) }}
            p(v-if="challenge.goal") {{ challenge.goal.target }} {{ challenge.goal.unit }} на человека
          Icon(name="chevron-right")
      section.panel
        .panel-heading
          div
            h2 Команды Клана
          RouterLink.text-link(to="/teams") Все
            Icon(name="arrow-right")
        .dashboard-teams
          RouterLink.own-team(v-if="ownTeam" :to="'/teams/' + (ownTeam.publicId ?? ownTeam.id)")
            .own-team-emblem
              Icon(name="shield-halved")
            div
              span Моя команда
              h3 {{ ownTeam.title }}
              p Участников: {{ ownTeam.memberCount }}
            Icon(name="chevron-right")
          template(v-if="ranking?.leaders.length")
            .ranking-heading
              h3 Командный зачёт
              RouterLink.text-link(:to="'/challenges/' + (ranking.challenge.publicId ?? ranking.challenge.id)") {{ ranking.challenge.title }}
                Icon(name="arrow-right")
            ol.team-leaders(aria-label="Лидеры командного зачёта")
              li(v-for="(team,index) in ranking.leaders" :key="team.id")
                RouterLink.leader-card(:class="{mine: team.id === ownTeam?.id}" :to="'/teams/' + (team.publicId ?? team.id)")
                  span.leader-place(:aria-label="(index + 1) + ' место'") {{ index + 1 }}
                  .leader-copy
                    span.leader-own(v-if="team.id === ownTeam?.id") Моя команда
                    strong {{ team.title }}
                    span.leader-score {{ team.score.toLocaleString('ru-RU') }} {{ ranking.unit }}
          p.empty-message(v-else-if="dashboard") Командного зачёта пока нет.
    .dashboard-aside
      section.panel
        .panel-heading
          h2 Ближайшая встреча
          RouterLink.text-link(to="/events") Все
            Icon(name="arrow-right")
        .event-preview(v-if="nextEvent")
          .event-meta
            span
              Icon(name="calendar-days")
              | {{ date(nextEvent.schedule?.start) }}
            span
              Icon(name="location-dot")
              | {{ nextEvent.location?.city || 'Онлайн' }}
          h3 {{ nextEvent.title }}
          .event-meta
            span
              Icon(name="users")
              | {{ nextEvent.participantCount ?? nextEvent.participants.length }} уже в деле
          RouterLink.button.primary(:to="'/events/' + (nextEvent.publicId ?? nextEvent.id)") Подробнее о встрече
            Icon(name="arrow-right")
        p.empty-message(v-else) Новые встречи появятся здесь.
      section.panel
        .panel-heading
          h2 Пульс сообщества

        p.inline-error(v-if="activityError") {{ activityError }}
          button.button.small(@click="loadActivity()") Повторить
        .activity-list(aria-label="Последние события" aria-live="polite")
          .activity-row(v-for="event in activity" :key="event.id")
            .activity-copy
              UserAvatar(:user="event.actor")
              span.admin-label(v-if="event.actor.role === 'admin'") АДМИН
              |  {{ event.action }}
              UserAvatar(v-if="event.target?.user && event.target.user.id !== event.actor.id" :user="event.target.user")
              RouterLink(v-else-if="event.target && !event.target.user" :to="event.target.path")  {{ event.target.title }}
              time(:datetime="event.createdAt") {{ time(event.createdAt) }}
          p.empty-message(v-if="!activity.length && !activityLoading") Здесь появятся события сообщества.
        .activity-footer(v-if="activityPage < activityPages")
          button(:disabled="activityLoading" @click="loadActivity(true)") {{ activityLoading ? 'Загрузка…' : 'Показать ещё' }}
      .aside-note
        Icon(name="quote-left")
        p Характер проявляется в действиях.
        span Каждый день — возможность стать сильнее.
</template>

<style scoped>
.map-panel .panel-heading{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:start}

.map-tag-filter{margin:0 0 1rem}
.dashboard-teams{padding:0 1.2rem 1.2rem;display:grid;gap:.85rem}
.own-team,.leader-card{border:1px solid var(--border);border-radius:.55rem;min-width:0;overflow-wrap:anywhere}
.own-team{display:flex;align-items:center;gap:.8rem;padding:1rem;background:var(--surface-raised);border-color:#695644}
.own-team-emblem{display:grid;place-items:center;flex:none;width:2.8rem;height:2.8rem;border-radius:.55rem;background:#382b21;color:var(--accent)}
.own-team>svg{margin-left:auto;color:var(--muted);flex:none}
.own-team span,.leader-own{font-size:.68rem;color:var(--accent)}
.own-team h3{font-size:1rem}.own-team p,.leader-score{font-size:.75rem;color:var(--muted)}
.ranking-heading{display:flex;align-items:baseline;justify-content:space-between;flex-wrap:wrap;gap:.35rem .8rem}
.ranking-heading h3{font-size:.9rem}
.team-leaders{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.55rem;list-style:none;margin:0;padding:0}
.leader-card{display:flex;align-items:flex-start;gap:.55rem;height:100%;padding:clamp(.5rem,1vw,.85rem)}
.leader-card.mine{border-color:#695644}
.leader-card:hover,.own-team:hover{border-color:var(--accent)}
.leader-copy{display:grid;gap:.2rem;min-width:0;font-size:.85rem}
.leader-place{font-size:.85rem;font-weight:800;color:var(--muted);font-variant-numeric:tabular-nums}
.team-leaders li:first-child .leader-place{color:var(--accent)}
.dashboard-teams .empty-message{margin:0;padding:0}
.aside-note{padding:1.3rem .8rem;color:#7d886e}.aside-note>svg{color:#695238;font-size:1.3rem}.aside-note p{font-family:'Oswald',sans-serif;color:#b8bda9;font-size:1.25rem;margin:.6rem 0 .4rem}.aside-note span{font-size:.67rem;line-height:1.8}.challenge-preview>svg{font-size:.7rem}.inline-error .button{margin-left:.8rem}

.today {
  font-weight: 800;
  font-size: .72rem;
  text-transform: uppercase;
  letter-spacing: .12em;
  color: var(--accent);
  margin-bottom: .35rem;
}
.dashboard-intro { margin-bottom: 1.2rem }
.dashboard-intro h1 { font-size: clamp(2rem, 6vw, 2.8rem); letter-spacing: -.05em }
.dashboard-intro h1 span, .text-link, .activity-footer button { color: var(--accent) }
.summary-strip {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  background: var(--surface);
  padding: 1.05rem 0;
  border-radius: var(--radius);
  margin-bottom: 1.25rem;
}
.summary-strip div { text-align: center }
.summary-strip div + div { border-left: 1px solid #3b3937 }
.summary-strip strong { display: block; font-size: clamp(1.35rem, 5vw, 2rem); line-height: 1.2 }
.summary-strip span { font-size: clamp(.63rem, 2.8vw, .85rem); color: var(--muted) }
.panel { border: 0 }
.panel-heading { padding: 1rem; flex-wrap: wrap; gap: .4rem }
.panel-heading h2 { font-size: 1.2rem; letter-spacing: -.035em }
.map-tools, .map-footnote, .dashboard-teams, .event-preview, .activity-list { padding-inline: 1rem }
.map-footnote, .event-meta, .challenge-copy p, .activity-copy time, .aside-note { color: var(--muted); font-size: .78rem }
.map-footnote { flex-wrap: wrap }
.text-link, .activity-footer button { font-size: .8rem; min-height: 2.75rem }
.map-footnote { padding-block: .3rem }
.map-tools :deep(.map-search input) { background: #151515; border-color: #444; border-radius: .8rem; font-size: 1rem; min-height: 2.8rem }
.map-tools :deep(.popular-tag) { color: var(--text); background: #303030; border-color: transparent; border-radius: 2rem; min-height: 2.3rem; font-size: .78rem }
.map-tools :deep(.popular-tag.selected) { background: var(--accent-soft); border-color: var(--accent) }
.map-tools :deep(.tag-count) { color: var(--accent); background: none }
.challenge-preview { display: flex; gap: .9rem; align-items: center; padding: 1rem }
.challenge-preview h3 { font-size: 1rem }
.challenge-preview > svg { margin-left: auto; color: var(--accent) }
.challenge-copy { overflow-wrap: anywhere }
.time-ring {
  flex: none;
  width: 4.6rem;
  aspect-ratio: 1;
  border-radius: 50%;
  display: grid;
  place-content: center;
  text-align: center;
  font-weight: 800;
  background: radial-gradient(closest-side,var(--surface) 83%,transparent 86%),conic-gradient(var(--accent) var(--elapsed), #423c39 0);
}
.time-ring small { font-size: .62rem; color: var(--muted) }
.activity-copy { color: var(--text); font-size: .85rem }
.activity-copy a { color: #ffad7b }
.event-preview .button { background: var(--accent); color: #18100b; font-size: .88rem; border-radius: .9rem; min-height: 3rem }
.aside-note p { color: var(--text); font: 800 1.1rem Manrope,sans-serif }
.aside-note > svg { color: var(--accent) }
@media (max-width: 40rem) {
  .map-tools :deep(.tag-filter-controls), .team-leaders { grid-template-columns: minmax(0,1fr) }
  .map-tools :deep(.popular-tag) { min-height: 2.75rem }
  .activity-list { overflow: visible; max-height: none }
  .dashboard-grid, .dashboard-primary, .dashboard-aside { gap: 1rem }
  .panel-heading { padding-block: .8rem }
}
</style>
