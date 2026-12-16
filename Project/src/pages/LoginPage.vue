<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { NButton, NModal, NSpin } from 'naive-ui';
import { telegramProfiles, type ProfileChoice } from '@/services/telegramProfiles';
import type { ApiResponse } from '@shared/contracts';
import { ApiError, api, errorMessage } from '@/services/api';
import { useAuthStore } from '@/stores/auth';
import Icon from '@/components/ui/Icon.vue';

interface AuthConfig { demo: boolean; botUsername: string | null }
interface Challenge { id: string; botUrl: string; expiresAt: string; displayCode: string }
const storageKey = 'klan.telegram-login';
const route = useRoute();
const router = useRouter();
const auth = useAuthStore();
const config = ref<AuthConfig>();
const loading = ref(true);
const busy = ref(false);
const error = ref('');
const challenge = ref<Challenge>();
const showTelegram = ref(false);
const telegramError = ref('');
const outcome = ref<'expired' | 'rejected' | 'denied' | 'conflict' | 'declined' | 'error'>();
const choice = ref<ProfileChoice>();
const selected = ref<number | null>();
const reference = ref('');
const clock = ref(Date.now());
let timer: ReturnType<typeof setTimeout> | undefined;
let ticker: ReturnType<typeof setInterval> | undefined;
let currentPoll: AbortController | undefined;
let disposed = false;
const controller = new AbortController();
const canTelegram = computed(() => Boolean(config.value?.botUsername));
const countdown = computed(() => {
  const remaining = Math.max(0, Math.ceil((Date.parse(challenge.value?.expiresAt ?? '') - clock.value) / 1000));
  return `${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, '0')}`;
});
const outcomeMessage = computed(() => ({
  expired: reference.value ? 'Время входа истекло. После одобрения заявки войдите через Telegram ещё раз.' : 'Время подтверждения истекло.',
  conflict: 'Этот логин Telegram уже указан в Клане. Для проверки привязки обратитесь к администратору. Новый профиль не создан.',
  declined: 'Администратор отклонил привязку. Уточните у него, какой профиль выбрать.',
  rejected: 'Вы отклонили вход в Telegram.',
  denied: 'Не удалось подтвердить доступ к Клану.',
  error: 'Не удалось завершить вход.',
})[outcome.value ?? 'error']);
const destination = computed(() => {
  const redirect = route.query.redirect;
  return typeof redirect === 'string' && redirect.startsWith('/') && !redirect.startsWith('//') && !redirect.startsWith('/login') ? redirect : '/';
});
async function loadConfig(): Promise<void> {
  loading.value = true; error.value = '';
  try { config.value = (await api.get<ApiResponse<AuthConfig>>('/auth/config', undefined, controller.signal)).data; }
  catch (cause) { if (!disposed) error.value = errorMessage(cause); }
  finally { if (!disposed) loading.value = false; }
}
async function enterDemo(): Promise<void> {
  busy.value = true; error.value = '';
  try { await auth.demoLogin(); if (!disposed) await router.replace(destination.value); }
  catch (cause) { error.value = errorMessage(cause); }
  finally { busy.value = false; }
}
function validChallenge(value: unknown): value is Challenge {
  const candidate = value as Partial<Challenge> | null;
  if (!candidate || typeof candidate.id !== 'string' || !/^[a-f0-9]{48}$/.test(candidate.id)
    || typeof candidate.displayCode !== 'string' || !/^\d{6}$/.test(candidate.displayCode)
    || typeof candidate.expiresAt !== 'string' || !Number.isFinite(Date.parse(candidate.expiresAt))) return false;
  const link = typeof candidate.botUrl === 'string' ? /^https:\/\/t\.me\/[A-Za-z0-9_]{5,32}\?start=([a-f0-9]{48})$/.exec(candidate.botUrl) : null;
  return link?.[1] === candidate.id;
}
function saveChallenge(value?: Challenge): void {
  try {
    if (value) sessionStorage.setItem(storageKey, JSON.stringify(value));
    else sessionStorage.removeItem(storageKey);
  } catch { /* The current attempt still works when session storage is unavailable. */ }
}
function stopPolling(): void {
  currentPoll?.abort();
  if (timer) clearTimeout(timer);
  if (ticker) clearInterval(ticker);
}
function finish(status: typeof outcome.value): void {
  stopPolling();
  outcome.value = status;
  saveChallenge();
}
async function poll(request: Challenge, signal: AbortSignal): Promise<void> {
  if (signal.aborted) return;
  if (Date.now() >= Date.parse(request.expiresAt)) { finish('expired'); return; }
  try {
    const data = await telegramProfiles.status(request.id, signal);
    if (signal.aborted) return;
    telegramError.value = '';
    if (data.status === 'approved') {
      finish(undefined);
      showTelegram.value = false;
      auth.setUser(data.user);
      await router.replace(destination.value);
      return;
    }
    if (data.status === 'choose') {
      choice.value = data.choice;
      selected.value = undefined;
      return;
    }
    if (data.status === 'review') reference.value = data.reference;
    else if (data.status !== 'pending') {
      finish(data.status);
      return;
    }
  } catch (cause) {
    if (signal.aborted) return;
    if (cause instanceof ApiError && cause.status >= 400 && cause.status < 500 && cause.status !== 429) {
      telegramError.value = errorMessage(cause);
      finish('error');
      return;
    }
    telegramError.value = 'Проверяем подтверждение повторно…';
  }
  timer = setTimeout(() => { void poll(request, signal); }, reference.value ? 4000 : 1800);
}
async function submitProfile() {
  const request = challenge.value;
  const signal = currentPoll?.signal;
  if (!request || !signal || signal.aborted || busy.value || selected.value === undefined) return;
  busy.value = true;
  try {
    await telegramProfiles.select(request.id, selected.value);
    if (signal.aborted) return;
    choice.value = undefined;
    await poll(request, signal);
  } catch (cause) {
    if (signal.aborted) return;
    telegramError.value = errorMessage(cause);
    finish('error');
  } finally { busy.value = false; }
}
function waitForTelegram(request: Challenge): void {
  challenge.value = request;
  saveChallenge(request);
  clock.value = Date.now();
  ticker = setInterval(() => {
    clock.value = Date.now();
    if (choice.value && !busy.value && clock.value >= Date.parse(request.expiresAt)) finish('expired');
  }, 1000);
  currentPoll = new AbortController();
  void poll(request, currentPoll.signal);
}
async function startTelegram(): Promise<void> {
  stopPolling();
  saveChallenge();
  choice.value = undefined; selected.value = undefined; reference.value = '';
  busy.value = true;
  error.value = ''; telegramError.value = ''; outcome.value = undefined; challenge.value = undefined; showTelegram.value = true;
  try {
    const response = await api.post<ApiResponse<Challenge>>('/auth/telegram/start');
    if (disposed) return;
    if (!validChallenge(response.data)) throw new Error('Не удалось получить ссылку для подтверждения. Попробуйте ещё раз.');
    waitForTelegram(response.data);
  } catch (cause) {
    if (disposed) return;
    telegramError.value = errorMessage(cause);
    finish('error');
  }
  finally { busy.value = false; }
}
function closeTelegram(show: boolean): void {
  if (show || busy.value) return;
  const request = challenge.value;
  finish(undefined);
  showTelegram.value = false;
  challenge.value = undefined;
  if (request) void api.post(`/auth/telegram/cancel/${request.id}`).catch(() => undefined);
}
onMounted(() => {
  void loadConfig();
  try {
    const stored: unknown = JSON.parse(sessionStorage.getItem(storageKey) ?? 'null');
    if (validChallenge(stored) && Date.parse(stored.expiresAt) > Date.now()) {
      showTelegram.value = true;
      waitForTelegram(stored);
    } else saveChallenge();
  } catch { saveChallenge(); }
});
onUnmounted(() => { disposed = true; controller.abort(); stopPolling(); });
</script>

<template lang="pug">
.login-page
  header.login-topbar
    a.login-brand(href="/" aria-label="Клан — главная")
      img.brand-mark(src="@/assets/klan-wordmark.jpg" width="144" height="36" alt="")
    span.login-topbar__label Закрытое сообщество
  main.login-main
    section.login-story
      p.login-kicker
        span.login-kicker__line
        | СИЛА В ОКРУЖЕНИИ
      h1 СВОИ.
        br
        span РЯДОМ.
      p.login-intro Здесь можно найти клановцев в своём городе, собраться на встречу и присоединиться к челленджу.
      .login-values
        .login-value
          Icon(name="mountain-sun")
          span Встречаемся вне сети
        .login-value
          Icon(name="flag")
          span Становимся сильнее вместе
        .login-value
          Icon(name="shield-halved")
          span Поддерживаем своих
    section.login-panel(aria-labelledby="login-title")
      .login-panel__content
        .login-emblem
          Icon(name="compass")
        h2#login-title Добро пожаловать
          br
          | в свой круг.
        p.login-panel__description Подтвердите вход в Telegram, чтобы открыть Клан.
        .login-loading(v-if="loading")
          n-spin(size="small")
          span Подключаемся к сообществу…
        template(v-else)
          n-button.login-telegram-button(type="primary" block size="large" :disabled="!canTelegram || busy" @click="startTelegram")
            template(#icon)
              Icon(name="telegram")
            | Войти через Telegram
          p.login-config-note(v-if="!canTelegram && !config?.demo && !error") Бот Telegram пока недоступен. Попробуйте обновить страницу.
          .login-demo(v-if="config?.demo")
            .login-divider
              span ЛОКАЛЬНАЯ ДЕМОВЕРСИЯ
            n-button(block size="large" :loading="busy" :disabled="busy" @click="enterDemo")
              template(#icon)
                Icon(name="arrow-right")
              | Войти в локальный аккаунт
            p Вход без Telegram доступен только в локальном режиме.
        .login-error(v-if="error || auth.error" role="alert")
          Icon(name="circle-info")
          span {{ error || auth.error }}
          button(v-if="!config" type="button" @click="loadConfig") Повторить
        .login-private
          Icon(name="shield-halved")
          p Только участники сообщества.
            br
            | Ваш профиль виден только своим.
  n-modal(:show="showTelegram" preset="card" title="Вход через Telegram" role="dialog" aria-label="Вход через Telegram" class="login-modal" :style="{ width: 'min(35rem, calc(100vw - 1.5rem))' }" :closable="!busy" :mask-closable="!busy" :close-on-esc="!busy" @update:show="closeTelegram")
    .login-wait(v-if="busy" role="status")
      n-spin(size="small")
      span Готовим вход…
    template(v-else-if="outcome")
      p(role="status") {{ outcomeMessage }}
      n-button(type="primary" @click="startTelegram") Начать заново
    .login-match(v-else-if="choice")
      h3 Выберите свой профиль
      p {{ choice.allowNew ? 'Мы нашли совпадения по имени и фамилии. Если вы уже в Клане, выберите свою карточку.' : 'Этот логин Telegram уже указан в профиле. Если профиль ваш, выберите его для привязки.' }}
      .login-options(role="radiogroup" aria-label="Ваш профиль")
        label(v-for="item in choice.candidates" :key="item.publicId")
          input(type="radio" name="profile" v-model="selected" :value="item.publicId")
          span
            strong {{ item.name }}
            small {{ [item.callsign, 'ID ' + item.publicId].filter(Boolean).join(' · ') }}
        label(v-if="choice.allowNew")
          input(type="radio" name="profile" v-model="selected" :value="null")
          span Моего профиля нет, создать новый
      p(v-if="selected !== null") Привязку подтвердит администратор. Если возникла ошибка, свяжитесь с ним.
      n-button(type="primary" block :disabled="selected === undefined" @click="submitProfile") {{ selected === null ? 'Создать профиль' : 'Запросить привязку' }}
      small До конца входа · {{ countdown }}
    .login-match(v-else-if="reference" role="status")
      h3 Ждём подтверждения администратора
      strong Заявка № {{ reference }}
      p Свяжитесь с администратором Клана привычным способом и назовите номер заявки. Код входа сообщать не нужно.
      p Если администратор подтвердит привязку до конца отсчёта, вход завершится автоматически. Можно закрыть окно и войти после одобрения.
      small До конца входа · {{ countdown }}. Заявка действует сутки.
    .login-modal-layout(v-else-if="challenge")
      .login-modal-actions
        .login-code
          span Код подтверждения
          strong {{ challenge.displayCode }}
        a.login-telegram(:href="challenge.botUrl" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer")
          Icon(name="telegram")
          span Перейти в Telegram
          Icon(name="arrow-up-right-from-square")
        .login-wait
          n-spin(size="small")
          span Ждём подтверждения · {{ countdown }}
      .login-instructions
        p При первом обращении к боту нажмите «Старт».
        p Сверьте код с сообщением бота и нажмите «Авторизоваться». Затем вернитесь сюда. Если найдём похожие профили, предложим выбрать свой.
    p.login-modal-error(v-if="telegramError" role="status") {{ telegramError }}
</template>

<style scoped>
.login-page { min-height: 100dvh; background: var(--bg); color: var(--text); padding: 0 1.25rem; overflow: hidden; position: relative; }
.login-topbar { position: relative; max-width: 75rem; margin: 0 auto; display: flex; align-items: center; justify-content: space-between; }
.login-topbar { height: 4.5rem; border-bottom: 1px solid #ffffff0b; }
.login-brand { display: inline-flex; align-items: center; }
.login-topbar__label { font-size: .63rem; color: var(--muted); letter-spacing: .06em; text-transform: uppercase; }
.login-main { position: relative; max-width: 67rem; margin: 0 auto; padding: 2rem 0 3rem; display: grid; gap: 2rem; }
.login-story { position: relative; padding: 1rem 0 0; }
.login-kicker { display: flex; align-items: center; gap: .75rem; color: #b8a17a; letter-spacing: .18em; font-size: .6rem; font-weight: 800; }
.login-kicker__line { width: 1.75rem; height: 1px; background: #cb7a35; }
.login-story h1 { font-size: clamp(4rem, 8vw, 7rem); font-weight: 900; letter-spacing: -.07em; line-height: .95; margin: 1.8rem 0 1.3rem; }
.login-story h1 span { color: var(--accent); }
.login-intro { color: var(--muted); font-size: .96rem; line-height: 1.9; }
.login-values { display: none; gap: .85rem; margin: 2rem 0 0; }
.login-value { display: flex; align-items: center; gap: .75rem; color: var(--muted); font-size: .75rem; }
.login-value .ui-icon { color: #d38b48; width: 1.25rem; }
.login-panel { background: var(--surface); border: 1px solid #ffffff13; border-radius: 1.15rem; overflow: hidden; box-shadow: 0 1.5rem 4rem #0000001a; align-self: center; }
.login-panel__content { padding: 1.75rem 1.5rem; }
.login-emblem { width: 3rem; height: 3rem; display: grid; place-items: center; border: 1px solid #c3853a30; background: #bb6c1510; color: #d9954e; border-radius: .85rem; font-size: 1.3rem; margin-bottom: 1.3rem; }
.login-panel h2 { font-weight: 750; font-size: 1.85rem; letter-spacing: -.035em; line-height: 1.2; margin: 0; }
.login-panel__description { color: var(--muted); font-size: .78rem; line-height: 1.8; margin: 1rem 0 1.7rem; }
.login-loading, .login-wait { display: flex; gap: .7rem; align-items: center; justify-content: center; padding: .75rem 0; color: var(--muted); font-size: .7rem; }
.login-telegram { min-height: 3rem; display: flex; align-items: center; justify-content: center; gap: .65rem; border-radius:var(--control-radius); background: var(--accent); text-decoration: none; color: #151b12; font-size: .85rem; font-weight: 800; }
.login-telegram-button { font-weight: 800; }
.login-config-note { color: #af9d78; font-size: .73rem; line-height: 1.7; }
.login-match { display:grid; gap:.9rem; font-size:.88rem; line-height:1.55; overflow-wrap:anywhere }
.login-match h3, .login-match p { margin:0 }
.login-match p, .login-match small { color:var(--muted) }
.login-options { display:grid; gap:.5rem; max-height:36dvh; overflow:auto }
.login-options label { display:flex; gap:.75rem; align-items:center; padding:.75rem; border:1px solid var(--border); border-radius:var(--control-radius); cursor:pointer }
.login-options label:has(:checked) { border-color:var(--accent); background:#ff7f1910 }
.login-options input { accent-color:var(--accent); width:1.1rem; height:1.1rem; flex-shrink:0; margin:0 }
.login-options small { display:block }
.login-modal-layout { display: grid; gap: 1rem; }
.login-modal-actions { display: grid; gap: .5rem; }
.login-code { display: grid; gap: .25rem; text-align: center; padding: .6rem; background: #87867519; border-radius: .6rem; }
.login-code strong { font-size: 1.5rem; font-variant-numeric: tabular-nums; letter-spacing: .18em; }
.login-instructions { font-size: .85rem; line-height: 1.55; }
.login-instructions p { margin: 0 0 .6rem; }
.login-modal-error { color: #d59c7b; }
@media (min-width: 36rem) { .login-modal-layout { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); } }
.login-divider { display: flex; align-items: center; gap: .65rem; color: var(--muted); font-size: .45rem; letter-spacing: .13em; margin: 1.4rem 0 1rem; }
.login-divider::before, .login-divider::after { content: ''; flex: 1; height: 1px; background: #ffffff0c; }
.login-demo p { color: var(--muted); text-align: center; font-size: .61rem; line-height: 1.7; margin: .8rem 0 0; }
.login-private { display: flex; gap: .7rem; justify-content: center; margin-top: 1.8rem; align-items: center; color: var(--muted); }
.login-private p { margin: 0; font-size: .65rem; line-height: 1.65; }
.login-private .ui-icon { color: var(--muted); }
.login-error { display: flex; gap: .6rem; align-items: center; padding: .8rem; border-radius: .5rem; background: #983b231d; color: #d59c7b; font-size: .72rem; margin-top: 1rem; }
.login-error button { background: transparent; color: inherit; border: 1px solid currentColor; border-radius:var(--control-radius); padding: .3rem; cursor: pointer; }
@media (min-width: 48rem) { .login-page { padding: 0 3rem; } .login-main { grid-template-columns: 1.2fr 1fr; gap: 4rem; min-height: calc(100dvh - 4.5rem); align-items: center; padding: 3rem 0; } .login-values { display: grid; }  .login-story { padding-top: 2rem; } .login-panel__content { padding: 2rem; } }
@media (min-width: 70rem) { .login-main { gap: 7rem; } .login-topbar { height: 7rem; } .login-main { min-height: calc(100dvh - 7rem); } }
@media (prefers-reduced-motion: reduce) { *, *::before, *::after { transition: none !important; animation: none !important; } }
@media (max-width: 47.99rem) {
  .login-brand img { width: 6rem; height: auto }
  .login-topbar__label { font-size: .58rem }
  .login-main { padding-top: 1rem; gap: 1.25rem }
  .login-story, .login-panel__content { min-width: 0 }
  .login-story h1 { font-size: clamp(2rem, 9vw, 3rem); margin: .75rem 0 }
  .login-story h1 br { display: none }
  .login-story h1 span { margin-left: .2em }
  .login-intro { font-size: .875rem; line-height: 1.55 }
  .login-panel__content { padding: 1.25rem 1rem }
  .login-emblem { display: none }
  .login-panel h2 { font-size: 1.5rem }
  .login-panel__description { margin: .75rem 0 1rem }
}
</style>
