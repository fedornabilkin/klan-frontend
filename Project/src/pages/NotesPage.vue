<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { NTooltip } from 'naive-ui'
import Icon from '@/components/ui/Icon.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { api, errorMessage } from '@/services/api'
import { noteLimit, notePreview } from '@/domain/notes'
import { useDictation } from '@/services/dictation'

const filters = { active: 'Активно', archive: 'Архив', all: 'Все' }
type Status = 'active' | 'archive'
interface Note { id: string; createdAt: string; status: Status; text: string }
const notes = ref<Note[]>([])
const status = ref<keyof typeof filters>('active')
const date = ref('')
const showHelp = ref(false)
const expanded = ref(new Set<string>())
function togglePreview(id: string) {
  if (expanded.value.has(id)) expanded.value.delete(id)
  else expanded.value.add(id)
}
watch([date, status], () => expanded.value.clear())
const busy = ref(false)
const loaded = ref(false)
const error = ref('')
const field = ref<HTMLTextAreaElement>()
const { supported, text, count, full, listening, stopping, pending, restarting, error: speechError, toggle } = useDictation()
const timestamp = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'medium', timeStyle: 'short' })
function localDate(iso: string) {
  const d = new Date(iso)
  return [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-')
}
const visible = computed(() => notes.value.filter(note =>
  (status.value === 'all' || status.value === note.status) && (!date.value || date.value === localDate(note.createdAt)))
  .map(note => ({ ...note, preview: notePreview(note.text) })))
const micStatus = computed(() => stopping.value ? 'Завершаем…' : restarting.value ? 'Пауза…' : pending.value ? 'Распознаю…' : 'Слушаю…')
watch(text, async value => {
  const el = field.value
  if (!el) return
  const top = el.scrollTop
  const follow = el.scrollHeight - el.clientHeight - top <= 4
  await nextTick()
  if (field.value === el) el.scrollTop = !value ? 0 : follow ? el.scrollHeight : top
})

async function perform(action: () => Promise<void>) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try { await action() }
  catch (e) { error.value = errorMessage(e) }
  finally { busy.value = false }
}
function load() {
  return perform(async () => {
    notes.value = (await api.get<{ data: Note[] }>('/notes')).data
    loaded.value = true
  })
}
function save() {
  if (!text.value || listening.value || count.value > noteLimit) return
  return perform(async () => {
    const { data } = await api.post<{ data: Note }>('/notes', { text: text.value })
    notes.value.unshift(data)
    text.value = speechError.value = date.value = ''
    status.value = 'active'
  })
}
function change(note: Note) {
  return perform(async () => {
    const next = note.status === 'active' ? 'archive' : 'active'
    await api.put('/notes/' + note.id + '/status', { status: next })
    note.status = next
  })
}
onMounted(load)
</script>

<template lang="pug">
section.notes
  PageHeader(title="Заметки" description="Тренируйте разговорную речь. Сформулируйте мысль вслух, перечитайте текст и попробуйте выразиться точнее.")
  .panel
    .row.dictation-title
      label(for="dictation") Новая заметка
      span.live.mic-status(role="status") {{ listening ? micStatus : '' }}
      NTooltip(v-model:show="showHelp" trigger="click" placement="top-end")
        template(#trigger)
          button.info(type="button" aria-label="Как работает диктовка" :aria-expanded="showHelp" :aria-describedby="showHelp ? 'dictation-help' : undefined" @keydown.esc="showHelp = false")
            Icon(name="info")
        #dictation-help(role="tooltip") Делайте короткие паузы между фразами. После паузы диктовка может продолжиться автоматически. Клан сохраняет только текст. Браузер может отправлять звук своему сервису распознавания речи.
    textarea#dictation(ref="field" rows="5" readonly inputmode="none" :value="text" placeholder="Здесь появится текст заметки" :class="{ listening }")
    .actions.dictation-actions(v-if="supported")
      button.primary(type="button" :disabled="busy || stopping || full" @click="toggle")
        Icon(:name="listening ? 'stop' : 'microphone'")
        | {{ listening ? 'Остановить' : text ? 'Продолжить' : 'Диктовать' }}
      button.save(type="button" aria-label="Сохранить" :disabled="!text || listening || busy || !loaded" @click="save")
        Icon(name="save")
        span Сохранить
      button(v-if="text && !listening" type="button" aria-label="Очистить черновик" :disabled="busy" @click="text = speechError = ''")
        Icon(name="trash")
      span.counter(:class="{ live: full }" aria-label="Количество символов") {{ count }} / {{ noteLimit }}
    small(v-else) Здесь диктовка недоступна. Откройте Клан в браузере с поддержкой распознавания речи.
    p.warning(v-if="speechError" role="alert") {{ speechError }}
    small.live(v-if="full" role="status") Достигнут лимит в 5 000 символов. Сохраните заметку и продолжите в новой.
  p.warning(v-if="error" role="alert") {{ error }}
  button(v-if="!loaded && error" @click="load") Повторить загрузку
  .row.filters
    .statuses(role="group" aria-label="Статус")
      button(v-for="(label, key) in filters" :key="key" :aria-pressed="status === key" @click="status = key") {{ label }}
    .dates
      .picker(:class="{ selected: date }")
        span.compact-date(aria-hidden="true" v-if="date") {{ date.slice(8) }}.{{ date.slice(5, 7) }}
        Icon.compact-date(v-else name="calendar")
        input#note-date(type="date" v-model="date" aria-label="Дата создания")
      button(v-if="date" aria-label="Сбросить дату" @click="date = ''")
        Icon(name="close")
  p.empty(v-if="loaded && !visible.length") {{ date ? 'За эту дату заметок нет.' : status === 'archive' ? 'В архиве пока пусто.' : 'Здесь появятся ваши заметки.' }}
  article.panel(v-for="note in visible" :key="note.id")
    .row
      time(:datetime="note.createdAt") {{ timestamp.format(new Date(note.createdAt)) }}
      span(:class="{ live: note.status === 'active' }") {{ filters[note.status] }}
    p(:id="'text-' + note.id" :class="{ truncated: note.preview !== note.text && !expanded.has(note.id) }") {{ expanded.has(note.id) ? note.text : note.preview }}
    .row.note-actions
      button(:disabled="busy" @click="change(note)") {{ note.status === 'active' ? 'В архив' : 'В активные' }}
      button.expand(v-if="note.preview !== note.text" :aria-expanded="expanded.has(note.id)" :aria-controls="'text-' + note.id" @click="togglePreview(note.id)") {{ expanded.has(note.id) ? 'Свернуть' : 'Читать полностью' }}
</template>

<style scoped>
.notes { max-width: 48rem; margin-inline: auto; line-height: 1.55 }
.panel { padding: clamp(.85rem, 3vw, 1.4rem); border: 1px solid var(--border); border-radius: var(--radius); background: var(--surface); margin-bottom: 1rem }
.row, .actions { display: flex; flex-wrap: wrap; align-items: center; gap: .5rem }
.row { justify-content: space-between }
.dictation-title { min-height: 1.65rem; flex-wrap: nowrap }
.info, .expand { background: transparent; border-color: transparent; color: var(--accent) }
.info { font-size: 1.05rem }
#dictation-help { width: min(18rem, 100vw - 5.5rem); font-size: .85rem; line-height: 1.55; white-space: normal }
.mic-status { margin-left: auto; font-size: .78rem }
.dictation-actions { flex-wrap: nowrap; margin-top: .75rem; white-space: nowrap }
.counter { margin-left: auto; color: var(--muted); font-size: .78rem; font-variant-numeric: tabular-nums }
.save svg { display: none }
.truncated::after { content: '…' }
.expand { font-size: .8rem; padding-inline: .25rem }
label { font-weight: 700 }
textarea, button, input { font: inherit; color: var(--text); background: var(--surface-raised); border: 1px solid var(--border); border-radius: var(--control-radius) }
textarea { display: block; width: 100%; margin: .35rem 0; resize: vertical; font-size: 1rem; padding: .8rem; background: #111 }
button, input { min-height: 44px; min-width: 44px; padding: .55rem .8rem; font-size: .86rem; font-weight: 600 }
button { display: inline-flex; gap: .5rem; align-items: center; justify-content: center }
button:disabled { opacity: .48; cursor: default }
.live, button[aria-pressed=true] { color: var(--accent) }
button[aria-pressed=true], button:hover:enabled, .listening { border-color: var(--accent) }
.primary { background: var(--accent); color: #141414; border-color: transparent }
small { display: block; margin-top: .75rem; font-size: .78rem }
small, .empty, article .row { color: var(--muted) }
.filters { margin: 1.25rem 0 1rem; flex-wrap: nowrap; gap: .35rem }
.statuses, .dates { display: flex; align-items: center; gap: .35rem }
.compact-date { display: none }
@media(max-width: 32rem) {
  .picker { display: grid; place-items: center; position: relative; min-width: 44px; height: 44px; padding-inline: .25rem; background: var(--surface-raised); border: 1px solid var(--border); border-radius: var(--control-radius) }
  .picker.selected, .picker:focus-within { color: var(--accent); border-color: var(--accent) }
  .compact-date { display: block; font-size: .83rem; font-weight: 700 }
  .picker svg { font-size: 1rem }
  .picker input { opacity: 0; position: absolute; inset: 0; width: 100%; height: 100%; padding: 0 }
  .picker input::-webkit-calendar-picker-indicator { position: absolute; inset: 0; margin: 0; padding: 0; width: 100%; height: 100% }
}
@media(max-width: 28rem) {
  .dictation-actions { gap: .35rem }
  .dictation-actions button { padding-inline: .45rem; gap: .35rem }
  .save span { display: none }
  .save svg { display: inline-block }
}
@media(max-width: 23rem) {
  .dictation-actions { gap: .25rem }
  .dictation-actions button { padding-inline: .25rem; font-size: .78rem }
  .counter, .mic-status { font-size: .72rem }
  .primary svg { display: none }
  .statuses, .dates { gap: .2rem }
  .statuses button { padding-inline: .35rem; font-size: .78rem }
  .note-actions { gap: .2rem }
  .note-actions button { padding-inline: .35rem; font-size: .77rem }
}
article .row { font-size: .82rem }
article p { white-space: pre-wrap; overflow-wrap: anywhere }
.warning { color: #ffae99 }
@media(max-width: 26rem) { button { padding-inline: .55rem } }
</style>
