<script setup lang="ts">
import { computed, ref } from 'vue';
import type { TeamChallengeSummary } from '@shared/contracts';
import ChallengeMetric from '@/components/ui/ChallengeMetric.vue';
import Icon from '@/components/ui/Icon.vue';

const props = defineProps<{ active?: TeamChallengeSummary[]; finished?: TeamChallengeSummary[] }>();
const choice = ref('');
const challenges = computed(() => [...(props.active ?? []), ...(props.finished ?? [])]);
const current = computed(() => challenges.value.find(row => row.id === choice.value) ?? challenges.value[0]);
const activeIds = computed(() => new Set(props.active?.map(row => row.id)));
const percent = new Intl.NumberFormat('ru-RU', { style:'percent', maximumFractionDigits:1 });
</script>

<template>
  <section v-if="current" class="team-progress" aria-label="Выполнение челленджа">
    <div class="progress-heading">
      <span>{{ activeIds.has(current.id) ? 'Текущий челлендж' : 'Завершённый челлендж' }}</span>
      <RouterLink :to="'/challenges/' + (current.publicId ?? current.id)" :aria-label="'Открыть челлендж «' + current.title + '»'" data-tooltip="Открыть челлендж">
        <Icon name="arrow-up-right-from-square" />
      </RouterLink>
    </div>
    <div class="challenge-tags" role="group" aria-label="Челленджи команды">
      <button v-for="row in challenges" :key="row.id" type="button" :aria-pressed="row.id === current.id"
        :data-tooltip="activeIds.has(row.id) ? 'Текущий челлендж' : 'Завершённый челлендж'"
        @click="choice = row.id">{{ row.title }}</button>
    </div>
    <div class="progress-metrics">
      <ChallengeMetric v-if="current.personalTarget != null" icon="user" label="Цель на участника" :value="current.personalTarget" :unit="current.unit" />
      <ChallengeMetric v-if="current.members != null" icon="users" label="Участников в зачёте" :value="current.members" />
      <ChallengeMetric v-if="current.target != null" icon="bullseye" label="Цель команды" :value="current.target" :unit="current.unit" />
      <ChallengeMetric icon="trophy" label="Результат команды" :value="current.score" :unit="current.unit" />
      <ChallengeMetric v-if="current.target != null && current.target > 0" icon="chart-simple" label="Выполнение цели" :value="percent.format(current.score / current.target)" />
    </div>
  </section>
</template>

<style scoped>
.team-progress{border-top:1px solid var(--border);margin-top:1rem;padding-top:.65rem}
.progress-heading,.challenge-tags{display:flex;align-items:center;gap:.4rem;flex-wrap:wrap}
.progress-heading{justify-content:space-between;font-size:.8rem;color:var(--muted)}
.progress-heading a{color:var(--accent);display:grid;place-items:center;min-width:2.5rem;min-height:2.5rem}
.challenge-tags button{font:inherit;font-size:.8rem;font-weight:600;max-width:100%;overflow-wrap:anywhere;min-height:2.5rem;padding:.4rem .7rem;border-radius:var(--control-radius);background:var(--surface-raised);border:1px solid var(--border);color:var(--muted)}
.challenge-tags button:hover,.challenge-tags button[aria-pressed=true]{color:var(--accent-hover);border-color:var(--accent);background:var(--accent-soft)}
.progress-metrics{display:flex;flex-wrap:wrap;gap:.25rem 1rem;font-size:.87rem;margin:.65rem 0 0}
@media(max-width:40rem){.team-progress{width:100%}.progress-metrics{gap:.6rem .85rem}}
</style>
