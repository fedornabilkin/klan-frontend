<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { NModal, NButton, NAlert } from 'naive-ui'
import UserAvatar from '@/components/ui/UserAvatar.vue'
import type { Resource, User } from '@shared/contracts'
import type { MemberDeletionPreview } from '@shared/member-deletion'
import { communityService } from '@/services/community'
import { deletionRows } from '@/domain/memberDeletion'
import { errorMessage } from '@/services/api'

const props = defineProps<{ show: boolean; resource: Resource; id: string; title: string; user?: User }>()
const emit = defineEmits<{ 'update:show': [boolean]; deleted: [] }>()
const busy = ref(false)
const loading = ref(false)
const error = ref('')
const preview = ref<MemberDeletionPreview>()
const retry = ref(0)
const profile = computed(() => props.resource === 'users')
const rows = computed(() => preview.value && deletionRows(preview.value))
const disabled = computed(() => !props.show || busy.value || (profile.value && !preview.value))

watch([() => props.show, () => props.resource, () => props.id, retry], async ([show, resource, id], _, onCleanup) => {
  error.value = ''
  preview.value = undefined
  loading.value = show && resource === 'users'
  if (!loading.value) return
  const request = new AbortController()
  onCleanup(() => request.abort())
  try {
    const data = await communityService.deletionPreview(id, request.signal)
    if (!request.signal.aborted) preview.value = data
  } catch (e) {
    if (!request.signal.aborted) error.value = errorMessage(e)
  } finally {
    if (!request.signal.aborted) loading.value = false
  }
}, { immediate: true })

async function remove() {
  if (disabled.value) return
  busy.value = true
  try {
    await communityService.remove(props.resource, props.id, preview.value?.revision)
    emit('deleted')
    emit('update:show', false)
  } catch (e) {
    preview.value = undefined
    error.value = errorMessage(e)
  } finally { busy.value = false }
}
</script>
<template lang="pug">
NModal(:show="show" preset="card" :title="profile ? 'Удалить профиль?' : 'Удалить запись?'" :style="{ width: 'min(28rem, calc(100vw - 2rem))' }" :mask-closable="!busy" :closable="!busy" :close-on-esc="!busy" @update:show="emit('update:show', $event)")
  template(v-if="profile")
    UserAvatar(v-if="user" :user="user" embedded)
    strong(v-else) {{ title }}
    p(v-if="loading" role="status") Проверяем связанные записи…
    .deletion-details(v-if="rows" tabindex="0" role="region" aria-label="Последствия удаления профиля")
      h3 Вместе с профилем удалятся
      dl
        div(v-for="row in rows.removed" :key="row.key")
          dt {{ row.label }}
          dd {{ row.count }}
      h3 В Клане останутся
      dl(v-if="rows.retained.length")
        div(v-for="row in rows.retained" :key="row.key")
          dt {{ row.label }}
          dd {{ row.count }}
      p Записи других участников, история активности и служебные журналы сохранятся.
    p.warning(v-if="rows") Отменить удаление будет нельзя.
  p(v-else) Запись «{{ title }}» будет удалена. Это действие нельзя отменить.
  NAlert(v-if="error" type="error" role="alert")
    | {{ error }}
    NButton(v-if="profile" size="small" secondary @click="retry++") Проверить ещё раз
  .delete-actions
    NButton(:disabled="busy" @click="emit('update:show', false)") Отмена
    NButton(type="error" :loading="busy" :disabled="disabled" @click="remove") Удалить
</template>
<style scoped>
.deletion-details { margin-top: .9rem; max-height: min(28rem, 47dvh); overflow-y: auto; overscroll-behavior: contain; padding-right: .4rem; }
.deletion-details h3 { margin: 0 0 .4rem; font-size: .9rem; }
.deletion-details dl { margin: 0 0 .85rem; }
.deletion-details dl > div { display: flex; justify-content: space-between; gap: .75rem; padding: .3rem 0; border-bottom: 1px solid #ffffff15; font-size: .83rem; }
.deletion-details dd { margin: 0; font-weight: 700; font-variant-numeric: tabular-nums; }
.deletion-details p { color: var(--muted); margin: 0; font-size: .8rem; }
.warning { margin: 1rem 0 0; font-size: .85rem; font-weight: 600; }
.delete-actions { display: flex; justify-content: flex-end; gap: .75rem; margin-top: 1rem; }
</style>
