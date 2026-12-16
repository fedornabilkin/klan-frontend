<script setup lang="ts">
import { onMounted, onScopeDispose, ref } from 'vue';
import { NAlert, NButton, useDialog, useMessage } from 'naive-ui';
import Icon from '@/components/ui/Icon.vue';
import { telegramProfiles, type TelegramClaim } from '@/services/telegramProfiles';
import { errorMessage } from '@/services/api';

const claims = ref<TelegramClaim[]>([]);
const busy = ref(false);
const error = ref('');
const dialog = useDialog();
const message = useMessage();
const controller = new AbortController();
async function load() {
  if (busy.value || controller.signal.aborted) return;
  busy.value = true;
  error.value = '';
  try { claims.value = await telegramProfiles.claims(controller.signal); }
  catch (cause) { if (!controller.signal.aborted) error.value = errorMessage(cause); }
  finally { busy.value = false; }
}

function decide(claim: TelegramClaim, approve: boolean) {
  const account = claim.username ? '@' + claim.username : claim.name;
  dialog.warning({
    title: approve ? 'Привязать Telegram?' : 'Отклонить заявку?',
    content: approve
      ? `Аккаунт ${account} получит доступ к профилю «${claim.profile.name}» и его личным записям. Убедитесь через знакомый канал связи, что участник подал заявку № ${claim.reference}.`
      : `Отклонить заявку № ${claim.reference} для профиля «${claim.profile.name}»?`,
    positiveText: approve ? 'Привязать' : 'Отклонить', negativeText:'Отмена',
    onPositiveClick:async () => {
      if (busy.value || controller.signal.aborted) return;
      busy.value = true;
      try {
        await telegramProfiles.decide(claim.id, approve);
        message.success(approve ? 'Telegram привязан' : 'Заявка отклонена');
      } catch (cause) { message.error(errorMessage(cause)); }
      finally { busy.value = false; }
      await load();
    },
  });
}
function refresh() { if (!document.hidden) void load(); }
onMounted(() => { void load(); document.addEventListener('visibilitychange',refresh); });
onScopeDispose(() => { controller.abort(); document.removeEventListener('visibilitychange',refresh); });
</script>

<template lang="pug">
section.profile-claims(aria-label="Заявки на привязку Telegram")
  .claims-heading
    h2 Привязки Telegram · {{ claims.length }}
    NButton(secondary size="small" :loading="busy" aria-label="Обновить заявки на привязку" @click="load")
      Icon(name="refresh")
  NAlert(v-if="error" type="error") {{ error }}
  article(v-for="claim in claims" :key="claim.id")
    strong Заявка № {{ claim.reference }}
    p Telegram · {{ claim.name }} {{ claim.username ? '@' + claim.username : 'без username' }}
    RouterLink(:to="'/users/' + claim.profile.publicId") {{ claim.profile.name }} · ID {{ claim.profile.publicId }}
    p(v-if="claim.profile.username") В профиле · @{{ claim.profile.username }}
    .claim-actions
      NButton(secondary :disabled="busy" @click="decide(claim, false)") Отклонить
      NButton(type="primary" :disabled="busy" @click="decide(claim, true)") Подтвердить
</template>

<style scoped>
.profile-claims { margin:0 0 1rem; font-size:.85rem; overflow-wrap:anywhere }
.claims-heading,.claim-actions { display:flex; align-items:center; flex-wrap:wrap; gap:.6rem }
h2 { margin:0; font-size:.9rem }
article { background:var(--surface-raised); border:1px solid var(--border); border-radius:var(--control-radius); padding:1rem; margin-top:.6rem }
p { margin:.4rem 0 }
a { color:var(--accent); text-decoration:underline }
.claim-actions { margin-top:.8rem }
</style>
