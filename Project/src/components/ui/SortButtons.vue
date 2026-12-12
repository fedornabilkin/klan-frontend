<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import Icon from '@/components/ui/Icon.vue';

const props = defineProps<{ value: string; options: { value: string; label: string }[] }>();
defineEmits<{ 'update:value': [value: string] }>();
const alphabetical = (sort: string) => sort === 'name' || sort === '-name';
const previous = ref('');
watch(() => props.value, value => {
  if (!alphabetical(value)) previous.value = value;
}, { immediate: true });

const buttons = computed(() => {
  const ordinary = props.options.filter(option => !alphabetical(option.value));
  const fallback = ordinary.find(option => option.value === previous.value) ?? ordinary[0];
  return props.options.filter(option => option.value !== '-name').map(option => {
    if (option.value !== 'name') return { ...option, active: props.value === option.value, next: option.value };
    const next = props.value === 'name' ? '-name' : props.value === '-name' ? (fallback?.value ?? '') : 'name';
    const label = next === 'name' ? 'По алфавиту · А–Я' : next === '-name' ? 'В обратном порядке · Я–А' : 'Отключить сортировку по алфавиту';
    return { value: option.value, active: alphabetical(props.value), next, label };
  });
});
const icons: Record<string, string> = {
  '-createdAt': 'calendar-days', '-joinedAt': 'user-plus', '-actions': 'bolt',
  '-lastActivity': 'clock', '-completeness': 'check-circle',
  '-usage': 'descending', usage: 'ascending',
};
</script>

<template>
  <div class="sort-buttons" role="group" aria-label="Сортировка">
    <button v-for="option in buttons" :key="option.value" type="button"
      :aria-label="option.label" :aria-pressed="option.active" :data-tooltip="option.label"
      @click="$emit('update:value', option.next)">
      <template v-if="option.value === 'name'">
        <span aria-hidden="true">{{ value === '-name' ? 'ЯА' : 'АЯ' }}</span>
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
