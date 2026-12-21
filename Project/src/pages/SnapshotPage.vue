<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { NModal } from 'naive-ui'
import Icon from '@/components/ui/Icon.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { api, errorMessage } from '@/services/api'

interface Item { id: string; name: string; killer: boolean }
interface Day { items: Item[]; slots: Record<number, string> }
const pad = (n: number) => String(n).padStart(2, '0')
const localDay = (d: Date) => [d.getFullYear(), pad(d.getMonth()+1), pad(d.getDate())].join('-')
const time = (slot: number) => pad(Math.floor(slot / 4)) + ':' + pad(slot % 4 * 15)
const interval = (slot: number) => time(slot) + '–' + time(slot+1)
const now = ref(new Date())
const today = computed(() => localDay(now.value))
const date = ref(today.value)
const current = computed(() => date.value === today.value)
const last = computed(() => current.value ? now.value.getHours()*4 + Math.floor(now.value.getMinutes()/15) : 95)
const rows = computed(() => Array.from({length: last.value + 1}, (_, i) => last.value - i))
const day = ref<Day>()
const byId = computed(() => new Map(day.value?.items.map(item => [item.id, item])))
function selected(slot: number) { return byId.value.get(day.value?.slots[slot] ?? '') }
const filled = computed(() => rows.value.filter(s => selected(s)).length)
const busy = ref(false)
const error = ref('')
const saved = ref('')
const adding = ref<number | null>(null)
const name = ref('')
const killer = ref(false)
let timer: number
let feedback: number

async function run(action: () => Promise<void>, message = '') {
  if (busy.value) return
  busy.value = true
  error.value = saved.value = ''
  window.clearTimeout(feedback)
  try {
    await action()
    saved.value = message
    feedback = window.setTimeout(() => { saved.value = '' }, 2200)
  } catch (e) { error.value = errorMessage(e) }
  finally { busy.value = false }
}
function load(value: string) {
  if (!value || value > today.value || busy.value) return
  date.value = value
  day.value = undefined
  return run(async () => {
    day.value = (await api.get<{data: Day}>('/snapshot/' + value)).data
  })
}
function changeDate(event: Event) {
  const input = event.target as HTMLInputElement
  if (input.validity.valid && input.value) void load(input.value)
  input.value = date.value
}
function shift(n: number) {
  const d = new Date(date.value + 'T12:00')
  d.setDate(d.getDate() + n)
  void load(localDay(d))
}
function save(slot: number, item: string | null | Omit<Item, 'id'>) {
  const offset = new Date(date.value + 'T' + time(slot)).getTimezoneOffset()
  return run(async () => {
    day.value = (await api.put<{data: Day}>('/snapshot/' + date.value, {slot, item, offset})).data
    adding.value = null
  }, item ? 'Сохранено' : 'Отметка снята')
}
function choose(slot: number, event: Event) {
  const select = event.target as HTMLSelectElement
  const value = select.value
  select.value = selected(slot)?.id ?? ''
  if (value !== 'new') return save(slot, value || null)
  error.value = name.value = ''
  killer.value = false
  adding.value = slot
}
function toggle(slot: number) {
  const item = selected(slot)
  if (!item) return
  const next = !item.killer
  return run(async () => {
    await api.put('/snapshot/items/' + item.id + '/killer', {killer: next})
    item.killer = next
  }, next ? 'Тайм-киллер отмечен' : 'Метка снята')
}
function tick() {
  const fresh = new Date()
  const follow = current.value && !busy.value && adding.value === null
  if (current.value && localDay(fresh) !== date.value && !follow) return
  now.value = fresh
  if (follow && !current.value) void load(today.value)
}
onMounted(() => {
  void load(date.value)
  timer = window.setInterval(tick, 1000)
  document.addEventListener('visibilitychange', tick)
})
onUnmounted(() => {
  window.clearInterval(timer)
  window.clearTimeout(feedback)
  document.removeEventListener('visibilitychange', tick)
})
</script>

<template lang="pug">
section.snapshot
  PageHeader(title="Слепок дня" motto="Если что-то неизбежно — ускоряй." description="Отмечайте, чем занимались каждые 15 минут. Пропущенные интервалы можно заполнить позже. Записи видны только вам.")
  .dates
    button(aria-label="Предыдущий день" :disabled="busy || date === '0001-01-01'" @click="shift(-1)")
      Icon(name="chevron-left")
    input(type="date" aria-label="Дата слепка" :value="date" min="0001-01-01" :max="today" :disabled="busy" @change="changeDate")
    button(aria-label="Следующий день" :disabled="busy || current" @click="shift(1)")
      Icon(name="chevron-right")
  .summary
    span(v-if="day") Заполнено {{ filled }} из {{ rows.length }}
    button(v-if="!current" :disabled="busy" @click="load(today)") Сегодня
    span(v-else) Сегодня
  p.help
    Icon(name="hourglass")
    |  Тайм-киллер. Нажмите на песочные часы, чтобы отметить занятие во всех записях или снять метку.
  .notice(role="status" v-if="adding === null && (busy || saved || error)" :class="{ failed: error }") {{ error || (busy ? 'Загрузка…' : saved) }}
  button(v-if="error && !day" @click="load(date)") Повторить загрузку
  .list(v-if="day")
    .slot(v-for="slot in rows" :key="slot" :class="{ current: current && slot === last }")
      label(:for="'slot-' + slot") {{ interval(slot) }}
      select(:id="'slot-' + slot" :value="selected(slot)?.id ?? ''" :disabled="busy" :class="{ empty: !selected(slot) }" @change="choose(slot, $event)")
        option(value="") {{ selected(slot) ? 'Снять отметку' : 'Занятие' }}
        option(value="new") ＋ Добавить занятие
        option(v-for="item in day.items" :key="item.id" :value="item.id") {{ item.name }}
      button(v-if="selected(slot)" :aria-pressed="selected(slot)?.killer" :aria-label="'Тайм-киллер · ' + selected(slot)?.name + ' · ' + time(slot)" :disabled="busy" @click="toggle(slot)")
        Icon(name="hourglass")
  NModal(:show="adding !== null" preset="card" title="Новое занятие" :style="{width:'26rem',maxWidth:'calc(100vw - 2rem)'}" :closable="!busy" :mask-closable="!busy" :close-on-esc="!busy" @update:show="adding = null; error = ''")
    form.create(v-if="adding !== null" @submit.prevent="save(adding, {name: name.trim(), killer})")
      label(for="activity") Занятие · {{ interval(adding) }}
      input#activity(v-model="name" required maxlength="80" placeholder="Например, тренировка" :disabled="busy")
      label.check
        input(type="checkbox" v-model="killer" :disabled="busy")
        | Тайм-киллер
      p.failed(v-if="error" role="alert") {{ error }}
      button.primary(:disabled="busy || !name.trim()") Добавить и выбрать
</template>

<style scoped>
.snapshot { max-width: 42rem; margin-inline: auto }
.dates, .slot, .create { display: grid; align-items: center; gap: .55rem }
.dates { grid-template-columns: 44px minmax(0,1fr) 44px }
button, select, input:not([type=checkbox]) {
  font: inherit; color: var(--text); background: var(--surface-raised);
  min-height: 44px; min-width: 0; border-radius: var(--control-radius);
  border: 1px solid var(--border); padding: .5rem; cursor: pointer
}
input[type=date] { text-align: center; width: 100% }
button:disabled { opacity: .5 }
.summary, .check { display: flex; align-items: center; gap: .55rem }
.summary { justify-content: space-between; margin-top: 1rem; font-size: .88rem }
.help { font-size: .8rem; line-height: 1.55; color: var(--muted) }
.list { border: 1px solid var(--border); border-radius: var(--radius); overflow: hidden }
.slot { grid-template-columns: auto minmax(0, 1fr) 44px; padding: .55rem; background: var(--surface); font-size: .88rem }
.slot + .slot { border-top: 1px solid var(--border) }
.slot label { font-size: .78rem; font-variant-numeric: tabular-nums }
.slot select:last-child { grid-column: 2 / -1 }
.slot select { text-overflow: ellipsis }
.slot button, .empty { color: var(--muted) }
.current { background: #ff780015 }
.current label, .help svg, .summary > :last-child { color: var(--accent) }
button[aria-pressed=true], button.primary { color: #141414; background: var(--accent); font-weight: 700 }
.create { gap: .85rem }
.check { min-height: 44px; cursor: pointer }
.check input { accent-color: var(--accent); width: 1.2rem; height: 1.2rem }
.notice { position: fixed; top: 5rem; left: 50%; transform: translateX(-50%); width: max-content; max-width: 90vw; background: var(--surface-raised); padding: .7rem 1rem; z-index: 20; border-radius: var(--control-radius); color: var(--accent); pointer-events: none }
.failed { color: #ffae99 }
</style>
