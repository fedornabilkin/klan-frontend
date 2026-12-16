<script setup lang="ts">
import type { TeamChallengeSummary } from '@shared/contracts';
import ChallengeMetric from '@/components/ui/ChallengeMetric.vue';

defineProps<{ challenge: TeamChallengeSummary }>();
const percent = new Intl.NumberFormat('ru-RU', { style:'percent', maximumFractionDigits:1 });
</script>

<template>
  <div class="progress-metrics">
    <ChallengeMetric v-if="challenge.personalTarget != null" icon="user" label="Цель на участника" :value="challenge.personalTarget" :unit="challenge.unit" />
    <ChallengeMetric v-if="challenge.members != null" icon="users" label="Участников в зачёте" :value="challenge.members" />
    <ChallengeMetric v-if="challenge.target != null" icon="bullseye" label="Цель команды" :value="challenge.target" :unit="challenge.unit" />
    <ChallengeMetric icon="trophy" label="Результат команды" :value="challenge.score" :unit="challenge.unit" />
    <ChallengeMetric v-if="challenge.target != null && challenge.target > 0" icon="chart-simple" label="Выполнение цели" :value="percent.format(challenge.score / challenge.target)" />
  </div>
</template>

<style scoped>
.progress-metrics { display:flex; flex-wrap:wrap; align-items:center; gap:.3rem 1rem; font-size:.87rem; font-variant-numeric:tabular-nums }
@media(max-width:40rem) { .progress-metrics { gap:.4rem .85rem } }
</style>
