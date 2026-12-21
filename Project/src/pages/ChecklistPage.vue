<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { NButton } from 'naive-ui'
import Icon from '@/components/ui/Icon.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { checklist, units, type ChecklistItem, type Unit } from '@/services/checklist'
import { errorMessage } from '@/services/api'

const now = new Date()
const pad = (n: number) => String(n).padStart(2, '0')
const currentMonth = now.getFullYear() + '-' + pad(now.getMonth() + 1)
const today = currentMonth + '-' + pad(now.getDate())
const month = ref(currentMonth)
const days = computed(() => {
  const [year, m] = month.value.split('-').map(Number)
  return Array.from({length: new Date(year!, m!, 0).getDate()}, (_, i) => month.value + '-' + pad(i+1))
})
const items = ref<ChecklistItem[]>([])
const mine = computed(() => items.value.filter(item => item.mine)
  .sort((a, b) => Number(b.priority) - Number(a.priority)))
const normalize = (text: string) => text.trim().toLowerCase().replaceAll('ё', 'е').replace(/\s+/g, ' ')
const matches = computed(() => items.value.filter(item => normalize(item.name).includes(normalize(name.value))))
const duplicate = computed(() => matches.value.find(item =>
  item.unit === unit.value && item.id !== editing.value && normalize(item.name) === normalize(name.value)))
const progress = computed(() => mine.value.filter(item => marks.value.get(item.id + today)).length)
const saving = ref('')
const saved = ref('')
const notification = ref('')
const marks = ref(new Map<string, number | boolean>())
const table = ref<HTMLElement>()
const busy = ref(false)
const error = ref('')
const loaded = ref(false)
watch([notification, error], (_, __, onCleanup) => {
  if (!loaded.value || saving.value || (!notification.value && !error.value)) return
  const timer = window.setTimeout(() => {
    notification.value = ''
    error.value = ''
    saved.value = ''
  }, error.value ? 6000 : 2000)
  onCleanup(() => window.clearTimeout(timer))
})
const titleInput = ref<HTMLInputElement>()
const name = ref('')
const unit = ref<Unit>('count')
const editing = ref('')
const revision = ref(0)
function edit(item?: ChecklistItem) {
  if (item) titleInput.value?.focus()
  editing.value = item?.id ?? ''
  name.value = item?.name ?? ''
  unit.value = item?.unit ?? 'count'
}
async function refresh() {
  const {data} = await checklist.month(month.value)
  const enteringCalendar = !loaded.value || !mine.value.length
  items.value = data.items
  marks.value = new Map(data.marks.map(m => [m.item + m.date, m.value]))
  loaded.value = true
  if (enteringCalendar) await focusToday()
}
async function perform(operation: () => Promise<void>) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  saved.value = ''
  notification.value = ''
  try { await operation(); await refresh() }
  catch (e) { error.value = errorMessage(e); revision.value++ }
  finally { busy.value = false }
}
async function showMonth(value: string) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) return
  month.value = value
  loaded.value = false
  await perform(async () => {})
}
async function focusToday() {
  await nextTick()
  const container = table.value
  const cell = container?.querySelector<HTMLElement>('[aria-current="date"]')
  if (!container || !cell) return
  const pinned = container.querySelector('th')?.clientWidth ?? 0
  container.scrollLeft = cell.offsetLeft - (container.clientWidth + pinned - cell.clientWidth) / 2
}
function selectMonth(event: Event) {
  void showMonth((event.target as HTMLInputElement).value)
}
function toggleMembership(item: ChecklistItem) {
  void perform(async () => {
    await checklist.membership(item.id, !item.mine)
    notification.value = item.mine ? 'Убрано из списка. История сохранена.' : 'Добавлено в мой чек-лист'
    if (name.value && !editing.value) name.value = ''
  })
}
function togglePriority(item: ChecklistItem) {
  void perform(async () => {
    await checklist.priority(item.id, month.value, !item.priority)
    notification.value = item.priority ? 'Приоритет снят' : 'В приоритете на этот месяц'
  })
}
async function save() {
  if (duplicate.value || !name.value.trim()) return
  await perform(async () => { await checklist.save(editing.value, name.value.trim(), unit.value); edit() })
}
async function change(item: ChecklistItem, date: string, event: Event) {
  const input = event.target as HTMLInputElement
  if (!input.reportValidity()) { revision.value++; return }
  const value = item.unit === 'fact' ? input.checked : input.value === '' ? null : input.valueAsNumber
  const key = item.id + date
  busy.value = true
  saving.value = key
  saved.value = ''
  error.value = ''
  notification.value = 'Сохраняем…'
  try {
    await checklist.mark(item.id, date, value)
    if (value === null) marks.value.delete(key)
    else marks.value.set(key, value)
    saved.value = key
    notification.value = 'Сохранено'
  } catch (e) {
    notification.value = ''
    error.value = errorMessage(e)
    revision.value++
  } finally {
    busy.value = false
    saving.value = ''
  }
}
onMounted(() => showMonth(currentMonth))
</script>

<template lang="pug">
section.checklist
  PageHeader(title="Чек-лист дня" motto="Самый лёгкий день был вчера.")
  form.panel(@submit.prevent="save")
    label {{ editing ? 'Название позиции' : 'Найти в Клане или создать' }}
      input(ref="titleInput" v-model="name" placeholder="Например, чтение" type="search" required maxlength="100" :disabled="busy")
    template(v-if="editing || name.trim()")
      label Тип
        select(aria-label="Тип" v-model="unit" :disabled="busy")
          option(v-for="(label, key) in units" :value="key" :key="key") {{ label }}
      NButton(v-if="!duplicate" type="primary" attr-type="submit" :disabled="busy || !name.trim()") {{ editing ? 'Сохранить' : 'Создать позицию' }}
      span(v-else-if="editing") Такая позиция уже есть
      NButton(v-if="editing" :disabled="busy" @click="edit()") Отмена
    .choices(v-if="!editing && name.trim() && matches.length")
      button.choice(v-for="item in matches" :key="item.id" type="button" :disabled="busy || item.mine" @click="toggleMembership(item)")
        Icon(:name="item.mine ? 'check' : 'plus'")
        span {{ item.name }} · {{ units[item.unit] }}
        small(v-if="item.mine") В списке
  .notice(role="status" v-if="notification || error" :class="{failed: error}") {{ error || notification }}
  h2 Мой чек-лист
  p.hint(v-if="mine.length") Звезда поднимает позицию наверх в выбранном месяце.
  p(v-if="month === currentMonth && mine.length") Сегодня выполнено {{ progress }} из {{ mine.length }}
  label Месяц
    input(type="month" :value="month" :disabled="busy" @change="selectMonth")
  NButton(v-if="error && !loaded" :disabled="busy" @click="showMonth(month)") Повторить загрузку
  p(v-if="loaded && !mine.length") Выберите позиции Клана ниже или найдите их через поиск.
  .scroll(ref="table" v-if="loaded && mine.length")
    table.calendar
      thead
        tr
          th(scope="col") Позиция
          th(v-for="day in days" :key="day" scope="col" :aria-current="day === today ? 'date' : undefined") {{ Number(day.slice(-2)) }}
      tbody
        tr(v-for="item in mine" :key="item.id")
          th(scope="row")
            button.priority(type="button" :aria-pressed="item.priority" :aria-label="'Приоритет месяца: ' + item.name" :disabled="busy" @click="togglePriority(item)")
              Icon(name="star")
              span {{ item.name }}
            small {{ units[item.unit] }}
          td(v-for="day in days" :key="day" :class="{ today: day === today, saved: saved === item.id + day, saving: saving === item.id + day }")
            input(:key="revision" :type="item.unit === 'fact' ? 'checkbox' : 'number'" min="0" step="1" :aria-label="item.name + ' ' + day" :checked="marks.get(item.id + day) === true" :value="marks.get(item.id + day) ?? ''" :disabled="busy" @change="change(item, day, $event)")
  h2 Позиции Клана
  p.hint Рейтинг по числу участников
  table.ranking(v-if="loaded && items.length" aria-label="Рейтинг позиций Клана")
    thead
      tr
        th(scope="col") Участники
        th(scope="col") Позиция
        th(scope="col") Действия
    tbody
      tr(v-for="item in items" :key="item.id")
        td
          span.badge(:aria-label="'Участников: ' + item.count") {{ item.count }}
        th(scope="row") {{ item.name }}
          small {{ units[item.unit] }}
        td
          .item-actions
            button(v-if="item.editable" type="button" :aria-label="'Изменить ' + item.name" data-tooltip="Изменить" :disabled="busy" @click="edit(item)")
              Icon(name="pen")
            button.membership(type="button" :disabled="busy" :aria-pressed="item.mine" :aria-label="(item.mine ? 'Убрать из списка: ' : 'Добавить себе: ') + item.name" :data-tooltip="item.mine ? 'Убрать из списка' : 'Добавить себе'" @click="toggleMembership(item)")
              Icon(:name="item.mine ? 'minus' : 'plus'")
  p(v-else-if="loaded") В сообществе пока нет позиций.
</template>

<style scoped>
.checklist { min-width: 0; max-width: 78rem; margin: auto }
h2 { margin: 1.65rem 0 .85rem; font-size: 1.2rem }
form { display: flex; align-items: end; gap: .75rem; flex-wrap: wrap; padding: 1rem }
label { display: grid; gap: .4rem; font-size: .82rem; color: var(--muted); min-width: 0 }
form label:first-child { flex: 1 1 12rem }
input, select {
  color: var(--text);
  background: var(--bg);
  border: 1px solid #494949;
  border-radius: var(--control-radius);
  padding: .5rem;
  min-height: 2.75rem;
  min-width: 0;
  font-size: 1rem;
  accent-color: var(--accent);
}
input[type=month] { width: min(100%, 15rem); background: var(--surface) }
input:focus-visible, select:focus-visible { outline: 2px solid var(--accent); outline-offset: 0 }
.scroll { position: relative; overflow-x: auto; margin-top: 1rem; border-radius: var(--radius) }
table { width: 100%; background: var(--surface); border-collapse: separate; border-spacing: 0; text-align: left; font-size: .85rem }
td, th { padding: .65rem; border-bottom: 1px solid var(--border); overflow-wrap: anywhere }
thead th { font-size: .76rem; color: var(--muted) }
.calendar th:first-child { position: sticky; left: 0; background: var(--surface); width: 8rem; min-width: 7rem; border-right: 1px solid var(--border) }
.calendar td, .calendar thead th:not(:first-child) { text-align: center; padding: .35rem }
.calendar input[type=number] { width: 4.3rem; text-align: center; appearance: textfield }
.calendar input[type=checkbox] { width: 1.6rem; margin: 0; vertical-align: middle }
.today { background: var(--accent-soft) }
[aria-current=date] { background: var(--accent); color: var(--bg) }
small { display: block; font-weight: 500; color: var(--muted); margin-top: .2rem }
.ranking { border-radius: var(--radius); overflow: hidden }
.ranking tr > :first-child { width: 1%; white-space: nowrap; text-align: center }
.ranking tr > :last-child { width: 1%; text-align: right }
.ranking tbody th { padding: .5rem 0; line-height: 1.25; vertical-align: top }
.ranking small { margin-top: .1rem }
.ranking td { vertical-align: top; padding: .125rem .5rem }
.ranking td:first-child { padding-top: .75rem }
.badge {
  display: inline-block;
  min-width: 2rem;
  padding: .2rem .4rem;
  border-radius: var(--control-radius);
  background: var(--accent-soft);
  color: var(--accent-hover);
  font-size: .78rem;
  font-variant-numeric: tabular-nums;
  line-height: 1.4;
}
.item-actions { display: flex; justify-content: flex-end; width: max-content; margin-left: auto }
.item-actions button {
  display: grid;
  place-items: center;
  width: 2.75rem;
  height: 2.75rem;
  padding: 0;
  border: 0;
  border-radius: var(--control-radius);
  background: transparent;
  color: var(--muted);
  cursor: pointer;
}
.item-actions .membership { color: var(--accent); font-size: 1.1rem }
.membership[aria-pressed=true] { color: var(--text) }
.item-actions button:hover:enabled { background: var(--surface-raised) }
.item-actions button:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px }
.item-actions button:disabled { opacity: .5; cursor: default }
.choices { flex-basis: 100%; display: flex; gap: .5rem; flex-wrap: wrap; min-width: 0 }
.choice, .priority {
  display: inline-flex;
  align-items: center;
  text-align: left;
  border-radius: var(--control-radius);
  gap: .4rem;
  min-height: 2.75rem;
  max-width: 100%;
  color: var(--text);
  background: none;
  border: 0;
  padding: 0;
}
.choice { background: var(--surface-raised); padding: .5rem .75rem; overflow-wrap: anywhere }
.choice svg, .priority[aria-pressed=true] svg { color: var(--accent) }
.priority svg { color: #888 }
.priority span, .choice span { min-width: 0; overflow-wrap: anywhere }
.hint { color: var(--muted); font-size: .85rem; margin-bottom: .7rem }
.notice {
  position: fixed;
  bottom: calc(5.25rem + env(safe-area-inset-bottom));
  left: 50%;
  transform: translateX(-50%);
  width: max-content;
  max-width: 90vw;
  background: #363330;
  color: var(--text);
  border-radius: var(--control-radius);
  padding: .5rem 1rem;
  pointer-events: none;
  z-index: 45;
}
.notice.failed { color: #ffb39f }
.saved input { outline: 2px solid #78bb8a }
.saving input { outline: 2px solid var(--accent) }
@media (max-width: 40rem) {
  form { display: grid; grid-template-columns: minmax(0, 1fr) auto }
  form label:first-child { grid-column: 1 / -1 }
  .ranking thead { position: absolute; clip-path: inset(50%); width: 1px; overflow: hidden }
  .ranking td:last-child { padding-inline: .2rem }
}
</style>
