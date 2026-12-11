<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import { NButton } from 'naive-ui'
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
const mine = computed(() => items.value.filter(item => item.mine))
const marks = ref(new Map<string, number | boolean>())
const table = ref<HTMLElement>()
const busy = ref(false)
const error = ref('')
const loaded = ref(false)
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
async function save() {
  await perform(async () => { await checklist.save(editing.value, name.value.trim(), unit.value); edit() })
}
function change(item: ChecklistItem, date: string, event: Event) {
  const input = event.target as HTMLInputElement
  if (!input.reportValidity()) { revision.value++; return }
  const value = item.unit === 'fact' ? input.checked : input.value === '' ? null : input.valueAsNumber
  void perform(async () => { await checklist.mark(item.id, date, value) })
}
onMounted(() => showMonth(currentMonth))
</script>

<template lang="pug">
section.checklist
  PageHeader(title="Чек-лист дня")
  form.panel(@submit.prevent="save")
    label Название позиции
      input(ref="titleInput" v-model="name" required maxlength="100" :disabled="busy")
    label Тип
      select(aria-label="Тип" v-model="unit" :disabled="busy")
        option(v-for="(label, key) in units" :value="key" :key="key") {{ label }}
    NButton(type="primary" attr-type="submit" :disabled="busy || !name.trim()") {{ editing ? 'Сохранить' : 'Создать позицию' }}
    NButton(v-if="editing" @click="edit()") Отмена
  p(v-if="error" role="alert") {{ error }}
  h2 Мой чек-лист
  label Месяц
    input(type="month" :value="month" :disabled="busy" @change="selectMonth")
  p(v-if="loaded && !mine.length") Создайте позицию или добавьте её из таблицы сообщества.
  .scroll(ref="table" v-if="loaded && mine.length")
    table.calendar
      thead
        tr
          th(scope="col") Позиция
          th(v-for="day in days" :key="day" scope="col" :aria-current="day === today ? 'date' : undefined") {{ Number(day.slice(-2)) }}
      tbody
        tr(v-for="item in mine" :key="item.id")
          th(scope="row") {{ item.name }}
            small {{ units[item.unit] }}
          td(v-for="day in days" :key="day" :class="{today: day === today}")
            input(:key="revision" :type="item.unit === 'fact' ? 'checkbox' : 'number'" min="0" step="1" :aria-label="item.name + ' ' + day" :checked="marks.get(item.id + day) === true" :value="marks.get(item.id + day) ?? ''" :disabled="busy" @change="change(item, day, $event)")
  h2 Рейтинг позиций сообщества
  table.ranking(v-if="loaded && items.length")
    thead
      tr
        th(scope="col") Позиция
        th(scope="col") Участники
        th(scope="col") Действия
    tbody
      tr(v-for="item in items" :key="item.id")
        th(scope="row") {{ item.name }}
          small {{ units[item.unit] }}
        td
          span.badge(:aria-label="'Участников: ' + item.count") {{ item.count }}
        td
          NButton(v-if="!item.mine" :disabled="busy" @click="perform(async () => { await checklist.join(item.id) })") Добавить себе
          NButton(v-if="item.editable" :disabled="busy" @click="edit(item)") Изменить
          span(v-if="item.mine && !item.editable") В моём списке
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
  border-radius: .75rem;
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
.badge { display: inline-block; border-radius: 1rem; background: var(--accent-soft); color: var(--accent-hover); padding: .2rem .7rem }
.ranking { border-radius: var(--radius); overflow: hidden }
.ranking td:nth-child(2) { text-align: center }
.ranking td:last-child, .ranking th:last-child { text-align: right }
.ranking :deep(.n-button) { margin: .2rem 0 .2rem .4rem }
[role=alert] { color: #ffb39f }
@media (max-width: 40rem) {
  form { display: grid; grid-template-columns: minmax(0, 1fr) auto }
  form label:first-child { grid-column: 1 / -1 }
  .ranking thead { position: absolute; clip-path: inset(50%); width: 1px; overflow: hidden }
  .ranking, .ranking tbody { display: block }
  .ranking tbody tr { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; padding: .7rem; border-bottom: 1px solid var(--border) }
  .ranking td, .ranking th { border: 0; padding: .25rem }
  .ranking td:last-child { grid-column: 1 / -1; text-align: left; color: var(--muted) }
  .ranking :deep(.n-button) { margin: .25rem .4rem 0 0 }
}
</style>
