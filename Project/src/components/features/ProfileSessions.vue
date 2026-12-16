<script setup lang="ts">
import { computed, onMounted, onScopeDispose, ref } from 'vue';
import { useRouter } from 'vue-router';
import { NAlert, NButton, NSkeleton, useDialog, useMessage } from 'naive-ui';
import { sessionsService, type ActiveSession, type SessionList } from '@/services/sessions';
import type { User } from '@shared/contracts';
import { displayProfileName } from '@/domain/profile-identity';
import { errorMessage } from '@/services/api';
import { useAuthStore } from '@/stores/auth';
import Icon from '@/components/ui/Icon.vue';

const props = defineProps<{ member?: User }>();
const auth = useAuthStore();
const router = useRouter();
const dialog = useDialog();
const messages = useMessage();
const list = ref<Pick<SessionList, 'items'>>();
const loading = ref(false);
const saving = ref(false);
const error = ref('');
const lockedUntil = ref<Date | null>(null);
const others = computed(() => list.value?.items.some(session => !session.current));
const dates = new Intl.DateTimeFormat('ru-RU', { dateStyle:'medium', timeStyle:'short' });
const unlockDate = new Intl.DateTimeFormat('ru-RU', { dateStyle:'medium', timeStyle:'medium' });
const dateLabel = (date: string | null) => date ? dates.format(new Date(date)) : 'Нет данных';
const device = (session: ActiveSession) => [session.browser || 'Браузер неизвестен', session.os || 'ОС неизвестна'].join(' · ');
let pending: AbortController | undefined;
let unlockTimer: ReturnType<typeof setTimeout> | undefined;
let disposed = false;

async function load() {
  if (disposed) return;
  pending?.abort();
  clearTimeout(unlockTimer);
  const request = new AbortController();
  pending = request;
  loading.value = true;
  error.value = '';
  try {
    if (props.member) {
      const result = await sessionsService.forMember(props.member.id, request.signal);
      if (!request.signal.aborted) list.value = result;
      return;
    }
    const result = await sessionsService.list(request.signal);
    if (request.signal.aborted) return;
    list.value = result;
    const remaining = Date.parse(result.revokeOthersAfter) - Date.parse(result.serverTime);
    lockedUntil.value = remaining > 0 ? new Date(result.revokeOthersAfter) : null;
    if (remaining > 0) unlockTimer = setTimeout(load, remaining + 100);
  } catch (cause) {
    if (!request.signal.aborted) error.value = errorMessage(cause);
  } finally {
    if (!request.signal.aborted) loading.value = false;
  }
}

function confirmation(member: User | undefined, session?: ActiveSession) {
  if (member) {
    const name = displayProfileName(member);
    if (!session) return {
      title: 'Завершить все сессии?',
      content: `Участнику «${name}» потребуется снова войти на всех устройствах. Профиль и записи сохранятся.`,
      positiveText: 'Завершить все',
    };
    return {
      title: 'Завершить сессию?',
      content: `${name} · ${device(session)} · ${dateLabel(session.createdAt)}. Повторный вход потребуется только в этом браузере.`,
      positiveText: 'Завершить',
    };
  }
  if (!session) return {
    title: 'Завершить все остальные сессии?', content: 'Вы останетесь в этом браузере. В остальных потребуется повторный вход.', positiveText: 'Завершить',
  };
  return {
    title: session.current ? 'Выйти на этом устройстве?' : 'Завершить сессию?',
    content: device(session) + '. Для доступа к Клану в этом браузере потребуется снова войти.',
    positiveText: session.current ? 'Выйти' : 'Завершить',
  };
}

function confirmEnd(session?: ActiveSession) {
  const member = props.member;
  if (saving.value || loading.value || (lockedUntil.value && !session?.current)) return;
  dialog.warning({ ...confirmation(member, session), negativeText:'Отмена',
    positiveButtonProps:{type:'error'}, onPositiveClick:async () => {
      if (disposed || saving.value || member?.id !== props.member?.id) return;
      saving.value = true;
      try {
        if (member) {
          await sessionsService.revokeForMember(member.id, session?.id ?? 'all');
          messages.success(session ? 'Сессия завершена' : 'Все сессии участника завершены');
        } else if (session?.current) {
          await auth.logout();
          await router.replace({name:'login'});
          return;
        } else {
          await sessionsService.revoke(session?.id ?? 'others');
          messages.success(session ? 'Сессия завершена' : 'Остальные сессии завершены');
        }
      } catch (cause) {
        messages.error(errorMessage(cause));
      } finally { saving.value = false; }
      await load();
    },
  });
}
function refreshVisible() {
  if (document.visibilityState === 'visible' && !saving.value) void load();
}
onMounted(() => { void load(); document.addEventListener('visibilitychange', refreshVisible); });
onScopeDispose(() => {
  disposed = true;
  pending?.abort();
  clearTimeout(unlockTimer);
  document.removeEventListener('visibilitychange', refreshVisible);
});
</script>

<template lang="pug">
section.detail-panel.profile-sessions(:class="{ managed: member }" aria-labelledby="sessions-heading")
  .sessions-head
    h2#sessions-heading
      Icon(name="shield-halved")
      | Активные сессии
      span.session-count(v-if="member && list && !error") {{ list.items.length }}
    NButton(v-if="member" size="small" secondary :loading="loading" :disabled="saving" aria-label="Обновить список сессий" @click="load")
      Icon(name="refresh")
    NButton(v-else-if="others" size="small" secondary type="error" :disabled="!!lockedUntil || saving || loading" @click="confirmEnd()") Завершить все остальные
  NAlert(v-if="error" type="error" role="alert")
    | {{ error }}
    NButton(size="small" text @click="load") Повторить
  NSkeleton(v-if="loading && !list" height="5rem" :sharp="false")
  template(v-if="list && !error")
    NButton.end-all(v-if="member && list.items.length" block secondary type="error" :disabled="saving || loading" @click="confirmEnd()")
      template(#icon)
        Icon(name="logout")
      | Завершить все сессии
    p.cooldown(v-if="lockedUntil")
      Icon(name="lock")
      span Другие сессии можно завершить с {{ unlockDate.format(lockedUntil) }}. {{ list.items.find(item => item.current)?.createdAt ? 'Первые 24 часа после входа действует защита аккаунта.' : 'Для ранее открытой сессии защита действует сутки с первого обращения после обновления.' }}
    p.session-empty(v-if="!list.items.length") Нет активных сессий.
    ul.sessions-list(v-else)
      li(v-for="session in list.items" :key="session.id")
        .session-head
          strong {{ device(session) }}
          NButton(v-if="member" secondary size="small" type="error" :disabled="saving || loading" :aria-label="`Завершить сессию ${device(session)}, ${dateLabel(session.createdAt)}`" data-tooltip="Завершить сессию" @click="confirmEnd(session)")
            Icon(name="logout")
          span.current(v-else-if="session.current") Текущая сессия
        dl
          div
            dt IP при входе
            dd {{ session.ip || 'Нет данных' }}
          div
            dt Время входа
            dd {{ dateLabel(session.createdAt) }}
          div
            dt Последняя активность
            dd {{ dateLabel(session.lastActiveAt) }}
        NButton(v-if="!member" size="small" secondary :disabled="saving || loading || (!session.current && !!lockedUntil)" @click="confirmEnd(session)") {{ session.current ? 'Выйти здесь' : 'Завершить сессию' }}
</template>

<style scoped>
.sessions-head,.session-head { display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:.65rem }
.sessions-head h2 { margin:0; display:flex; align-items:center; gap:.55rem; font-size:1rem }
.sessions-head h2 svg { color:#d88d52 }
.cooldown { display:flex; gap:.6rem; align-items:baseline; margin:.85rem 0 0; color:#c9b59d; font-size:.8rem; line-height:1.55 }
.session-count { color:var(--muted); font-size:.85rem; font-variant-numeric:tabular-nums }
.end-all { margin-top:.85rem }
.managed .session-head { justify-content:space-between }
.managed dd { margin-left:auto }
.managed dl { grid-template-columns:1fr; gap:.3rem; margin-bottom:0 }
.managed dl > div { display:flex; flex-wrap:wrap; gap:.2rem .5rem; justify-content:space-between }
.managed dt { margin:0 }
.session-empty { font-size:.85rem; color:var(--muted); margin:.75rem 0 0 }
.sessions-list { list-style:none; margin:.8rem 0 0; padding:0 }
.sessions-list li { border-top:1px solid #ffffff15; padding:1rem 0 }
.sessions-list li:last-child { padding-bottom:0 }
.session-head { justify-content:flex-start; font-size:.9rem }
.current { font-size:.72rem; border-radius:.4rem; background:#24362a; color:#b8d9bc; padding:.2rem .5rem }
dl { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,9rem),1fr)); gap:.6rem 1rem; margin:.75rem 0; font-size:.8rem }
dt { color:var(--muted,#a49a90); margin-bottom:.2rem }
dd { margin:0; overflow-wrap:anywhere; font-variant-numeric:tabular-nums }
</style>
