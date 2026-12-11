<script setup lang="ts">
import Icon from '@/components/ui/Icon.vue';

defineProps<{ value: string; options: { value: string; label: string }[] }>();
defineEmits<{ 'update:value': [value: string] }>();
const icons: Record<string, string> = {
  '-createdAt': 'calendar-days', '-joinedAt': 'user-plus', '-actions': 'bolt',
  '-lastActivity': 'clock', '-completeness': 'check-circle',
  '-usage': 'descending', usage: 'ascending',
};
</script>

<template>
  <div class="sort-buttons" role="group" aria-label="Сортировка">
    <button v-for="option in options" :key="option.value" type="button"
      :aria-label="option.label" :aria-pressed="option.value === value" :data-tooltip="option.label"
      @click="$emit('update:value', option.value)">
      <template v-if="option.value === 'name' || option.value === '-name'">
        <span aria-hidden="true">{{ option.value === 'name' ? 'АЯ' : 'ЯА' }}</span>
        <Icon name="down" />
      </template>
      <Icon v-else :name="icons[option.value] ?? 'list'" />
    </button>
  </div>
</template>

<style scoped>
.sort-buttons { display: flex; gap: .3rem; flex-wrap: wrap; align-items: center }
button {
  background: var(--surface);
  color: var(--muted);
  border: 1px solid var(--border);
  border-radius: var(--control-radius);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 2.75rem;
  height: 2.75rem;
  padding: 0;
  font-weight: 800;
}
button:hover { border-color: var(--accent) }
button[aria-pressed=true] { color: #141414; background: var(--accent); border-color: var(--accent) }
span, span + svg { font-size: .75rem }
</style>
