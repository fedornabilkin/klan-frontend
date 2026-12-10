<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import { NButton } from 'naive-ui'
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
const name = ref('')
const unit = ref<Unit>('count')
const editing = ref('')
const revision = ref(0)
function edit(item?: ChecklistItem) {
  editing.value = item?.id ?? ''
  name.value = item?.name ?? ''
  unit.value = item?.unit ?? 'count'
}
async function refresh() {
  const {data} = await checklist.month(month.value)
  items.value = data.items
  marks.value = new Map(data.marks.map(m => [m.item + m.date, m.value]))
  loaded.value = true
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
  await nextTick()
  table.value?.querySelector('[aria-current="date"]')?.scrollIntoView({ inline: 'center', block: 'nearest' })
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
  h1 Чек-лист дня
  form(@submit.prevent="save")
    label Название позиции
      input(v-model="name" required maxlength="100" :disabled="busy")
    label Тип
      select(aria-label="Тип" v-model="unit" :disabled="busy")
        option(v-for="(label, key) in units" :value="key" :key="key") {{ label }}
    NButton(attr-type="submit" :disabled="busy || !name.trim()") {{ editing ? 'Сохранить' : 'Создать позицию' }}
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
  table(v-if="loaded && items.length")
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
          span.badge {{ item.count }}
        td
          NButton(v-if="!item.mine" :disabled="busy" @click="perform(async () => { await checklist.join(item.id) })") Добавить себе
          NButton(v-if="item.editable" :disabled="busy" @click="edit(item)") Изменить
          span(v-if="item.mine && !item.editable") В моём списке
  p(v-else-if="loaded") В сообществе пока нет позиций.
</template>

<style scoped>
.checklist{min-width:0;max-width:100%;padding:1rem}
form{display:flex;align-items:end;gap:.75rem;flex-wrap:wrap}
label,small{display:block}label input,label select{display:block;margin-top:.3rem}
input,select{background:#20251f;color:inherit;border:1px solid #65705e;border-radius:.35rem;padding:.45rem}
.scroll{overflow-x:auto;max-width:100%;margin-top:1rem}
table{border-collapse:separate;border-spacing:0;text-align:left}
td,th{padding:.45rem;border-bottom:1px solid #52594d}
.calendar th:first-child{position:sticky;left:0;background:#20251f;max-width:11rem;min-width:6rem;overflow-wrap:anywhere}
.calendar td,.calendar thead th:not(:first-child){text-align:center}
.calendar input[type=number]{width:4rem}
.today,[aria-current=date]{background:#654328}
small{font-weight:400;color:#b5bda9}
.badge{display:inline-block;border-radius:1rem;background:#364532;padding:.15rem .65rem}
[role=alert]{color:#ffb39f}
</style>
