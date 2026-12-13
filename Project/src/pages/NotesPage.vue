<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import Icon from '@/components/ui/Icon.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { api, errorMessage } from '@/services/api'
import { useDictation } from '@/services/dictation'

const filters = { active: 'Активно', archive: 'Архив', all: 'Все' }
type Status = 'active' | 'archive'
interface Note { id: string; createdAt: string; status: Status; text: string }
const notes = ref<Note[]>([])
const status = ref<keyof typeof filters>('active')
const date = ref('')
const busy = ref(false)
const loaded = ref(false)
const error = ref('')
const field = ref<HTMLTextAreaElement>()
const { supported, text, listening, stopping, pending, restarting, error: speechError, toggle } = useDictation()
const timestamp = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'medium', timeStyle: 'short' })
function localDate(iso: string) {
  const d = new Date(iso)
  return [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-')
}
const visible = computed(() => notes.value.filter(note =>
  (status.value === 'all' || status.value === note.status) && (!date.value || date.value === localDate(note.createdAt))))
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
  if (!text.value || listening.value) return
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
  PageHeader(title="Заметки" description="Тренируйте разговорную речь. Расскажите вслух о своём дне, затем перечитайте текст и попробуйте выразить мысль точнее.")
  .panel
    .row.dictation-title
      label(for="dictation") Новая заметка
      small.live(role="status") {{ listening ? micStatus : '' }}
    textarea#dictation(ref="field" rows="5" readonly inputmode="none" :value="text" placeholder="Текст появится по фразам. Делайте короткие паузы." :class="{ listening }")
    .actions(v-if="supported")
      button.primary(type="button" :disabled="busy || stopping" @click="toggle")
        Icon(:name="listening ? 'stop' : 'microphone'")
        | {{ listening ? 'Остановить' : text ? 'Продолжить' : 'Диктовать' }}
      button(type="button" :disabled="!text || listening || busy || !loaded || text.length > 20000" @click="save") Сохранить
      button(v-if="text && !listening" type="button" aria-label="Очистить черновик" :disabled="busy" @click="text = speechError = ''")
        Icon(name="trash")
    small(v-if="supported") После паузы диктовка может продолжиться автоматически. Клан сохраняет только текст. Браузер может отправлять звук своему сервису распознавания речи.
    small(v-else) Здесь диктовка недоступна. Откройте Клан в браузере с поддержкой распознавания речи.
    p.warning(v-if="speechError" role="alert") {{ speechError }}
    p.warning(v-if="text.length > 20000" role="alert") Заметка длиннее 20 000 символов. Запишите её короче.
  p.warning(v-if="error" role="alert") {{ error }}
  button(v-if="!loaded && error" @click="load") Повторить загрузку
  .row.filters
    .actions(role="group" aria-label="Статус")
      button(v-for="(label, key) in filters" :key="key" :aria-pressed="status === key" @click="status = key") {{ label }}
    .actions
      label.date-label(for="note-date") Дата
      input#note-date(type="date" v-model="date" aria-label="Дата создания")
      button(v-if="date" aria-label="Сбросить дату" @click="date = ''")
        Icon(name="close")
  p.empty(v-if="loaded && !visible.length") {{ date ? 'За эту дату заметок нет.' : status === 'archive' ? 'В архиве пока пусто.' : 'Здесь появятся ваши заметки.' }}
  article.panel(v-for="note in visible" :key="note.id")
    .row
      time(:datetime="note.createdAt") {{ timestamp.format(new Date(note.createdAt)) }}
      span(:class="{ live: note.status === 'active' }") {{ filters[note.status] }}
    p {{ note.text }}
    button(:disabled="busy" @click="change(note)") {{ note.status === 'active' ? 'В архив' : 'В активные' }}
</template>

<style scoped>
.notes { max-width: 48rem; margin-inline: auto; line-height: 1.55 }
.panel { padding: clamp(.85rem, 3vw, 1.4rem); border: 1px solid var(--border); border-radius: var(--radius); background: var(--surface); margin-bottom: 1rem }
.row, .actions { display: flex; flex-wrap: wrap; align-items: center; gap: .5rem }
.row { justify-content: space-between }
.dictation-title { min-height: 1.65rem; flex-wrap: nowrap }
.dictation-title .live { margin: 0; white-space: nowrap }
label { font-weight: 700 }
textarea, button, input { font: inherit; color: var(--text); background: var(--surface-raised); border: 1px solid var(--border); border-radius: var(--control-radius) }
textarea { display: block; width: 100%; margin: .8rem 0; resize: vertical; font-size: 1rem; padding: .8rem; background: #111 }
button, input { min-height: 44px; min-width: 44px; padding: .55rem .8rem; font-size: .86rem; font-weight: 600 }
button { display: inline-flex; gap: .5rem; align-items: center; justify-content: center }
button:disabled { opacity: .48; cursor: default }
.live, button[aria-pressed=true] { color: var(--accent) }
button[aria-pressed=true], button:hover:enabled, .listening { border-color: var(--accent) }
.primary { background: var(--accent); color: #141414; border-color: transparent }
small { display: block; margin-top: .75rem; font-size: .78rem }
small, .empty, article .row { color: var(--muted) }
.date-label { color: var(--muted); font-size: .82rem; font-weight: 500 }
.filters { margin: 1.5rem 0 1rem }
article .row { font-size: .82rem }
article p { white-space: pre-wrap; overflow-wrap: anywhere }
.warning { color: #ffae99 }
@media(max-width: 26rem) { button { padding-inline: .55rem } }
</style>
