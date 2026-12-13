<script setup lang="ts">
import { computed, ref } from 'vue';
import { NButton, NTooltip } from 'naive-ui';
import type { Entity } from '@shared/contracts';
import { challengePeriodLabel, type resultPeriod } from '@/domain/challengeResults';
import Icon from '@/components/ui/Icon.vue';

const props = defineProps<{
  entity: Entity;
  period: ReturnType<typeof resultPeriod>;
  participating: boolean;
  canEdit: boolean;
  ended: boolean;
  busy: boolean;
}>();
defineEmits<{ edit: []; record: []; join: []; leave: [] }>();
const hint = ref('');
function toggleHint(icon: string, show: boolean) {
  if (show) hint.value = icon;
  else if (hint.value === icon) hint.value = '';
}
const metrics = computed(() => {
  const { schedule, goal, participants, participantCount } = props.entity;
  return [
    ...(schedule ? [{ icon:'calendar', label:'Период проведения', value:challengePeriodLabel(schedule) }] : []),
    ...(goal ? [{ icon:'bullseye', label:'Цель на одного участника', value:goal.target.toLocaleString('ru-RU') + ' ' + goal.unit }] : []),
    { icon:'user', label:'Количество участников', value:(participantCount ?? participants.length).toLocaleString('ru-RU') },
  ];
});
</script>

<template lang="pug">
.challenge-info(@keydown.esc="hint = ''")
  .summary
    .metrics
      NTooltip(v-for="metric in metrics" :key="metric.icon" trigger="click" placement="top-start" :show="hint === metric.icon" @update:show="toggleHint(metric.icon, $event)")
        template(#trigger)
          button.metric(type="button" :aria-label="metric.label + ' — ' + metric.value" :aria-expanded="hint === metric.icon")
            Icon(:name="metric.icon")
            span {{ metric.value }}
        span(role="tooltip") {{ metric.label }}
    .actions(v-if="canEdit || (participating && !ended)")
      NButton.action(v-if="canEdit" secondary aria-label="Изменить запись" data-tooltip="Изменить запись" @click="$emit('edit')")
        template(#icon)
          Icon(name="pen")
      .participation-actions(v-if="participating && !ended")
        NButton.action(v-if="period.open" type="primary" aria-label="Записать результат" data-tooltip="Записать результат" @click="$emit('record')")
          template(#icon)
            Icon(name="plus")
        NButton.action(type="error" secondary :loading="busy" aria-label="Отменить участие" data-tooltip="Отменить участие" @click="$emit('leave')")
          template(#icon)
            Icon(name="right-from-bracket")
  p(v-if="ended") Участие завершено
  NButton.join(v-else-if="!participating" type="primary" :loading="busy" @click="$emit('join')") Принять вызов
  p(v-else-if="!period.started && entity.schedule") Запись результатов откроется {{ new Date(entity.schedule.start).toLocaleString('ru-RU', {day:'numeric', month:'long', hour:'2-digit', minute:'2-digit'}) }} по вашему времени.
</template>

<style scoped>
.challenge-info { container-type:inline-size; margin-top:1rem; padding-top:.85rem; border-top:1px solid var(--border); }
.summary,.metrics,.participation-actions { display:flex; align-items:center; }
.summary { gap:.6rem; justify-content:space-between; }
.metrics { flex-wrap:wrap; gap:.1rem 1.15rem; min-width:0; }
.metric { display:inline-flex; align-items:center; gap:.5rem; min-height:2.1rem; min-width:0; max-width:100%; padding:0; border:0; border-radius:var(--control-radius); background:none; color:var(--text); font:inherit; font-size:.82rem; font-weight:600; font-variant-numeric:tabular-nums; cursor:pointer; text-align:left; }
.metric :deep(svg) { flex:none; width:1rem; color:#da9f70; }
.metric:hover :deep(svg),.metric[aria-expanded=true] :deep(svg) { color:var(--accent); }
.metric:focus-visible { outline:2px solid var(--accent); outline-offset:3px; }
.actions { display:grid; justify-items:end; gap:.45rem; }
.participation-actions { gap:.45rem; }
.actions .action { width:2.75rem; height:2.75rem; padding:0; border-radius:var(--control-radius); }
.join { margin-top:.75rem; width:100%; }
p { margin:.6rem 0 0; font-size:.78rem; color:var(--muted); }
@container (max-width: 33rem) {
  .metrics { display:grid; gap:0; }
  .metric { font-size:.78rem; }
}
@container (max-width: 18rem) {
  .participation-actions { flex-direction:column; }
}
</style>
