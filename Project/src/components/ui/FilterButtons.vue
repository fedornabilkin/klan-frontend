<script setup lang="ts">
defineProps<{ value: string; options: { value: string; label: string }[] }>();
defineEmits<{ 'update:value': [value: string] }>();
</script>

<template>
  <div class="filter-buttons" role="group">
    <button v-for="option in options" :key="option.value" type="button" :aria-pressed="value === option.value"
      @click="$emit('update:value', option.value)">{{ option.label }}</button>
  </div>
</template>

<style scoped>
.filter-buttons { display: flex; flex-wrap: wrap; gap: .35rem; min-width: 0 }
button {
  background: var(--surface); color: var(--muted); font: inherit; font-size: .79rem; font-weight: 600;
  min-height: 2.75rem; padding: .45rem .75rem; border: 1px solid var(--border); border-radius: var(--control-radius);
}
button:hover, button[aria-pressed=true] { border-color: var(--accent) }
button[aria-pressed=true] { background: var(--accent-soft); color: var(--accent-hover) }
@media(max-width: 40rem) { button { font-size: .75rem; padding-inline: .4rem } }
</style>
