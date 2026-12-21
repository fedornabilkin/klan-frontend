<script setup lang="ts">
import SectionMotto from './SectionMotto.vue';

defineProps<{ title: string; description?: string; eyebrow?: string; motto?: string }>();
</script>

<template lang="pug">
header.page-header
  .page-header__copy
    p.page-header__eyebrow(v-if="eyebrow") {{ eyebrow }}
    h1 {{ title }}
    p.page-header__description(v-if="description") {{ description }}
    SectionMotto(v-if="motto") {{ motto }}
  .page-header__actions(v-if="$slots.default || $slots.actions")
    slot(name="actions")
    slot
</template>

<style scoped>
.page-header { display: flex; align-items: flex-end; justify-content: space-between; gap: 1.5rem; flex-wrap: wrap; margin-bottom: 1.75rem; }
.page-header__eyebrow { text-transform: uppercase; color: var(--accent); letter-spacing: .17em; font-size: .72rem; font-weight: 800; margin: 0 0 .6rem; }
h1 { font-size: clamp(1.8rem, 3vw, 2.5rem); font-weight: 800; line-height: 1.15; letter-spacing: -.045em; margin: 0; color: var(--text); }
.page-header__description { color: var(--muted); font-size: .86rem; margin: .7rem 0 0; max-width: 42rem; line-height: 1.65; }
.page-header__actions { display: flex; align-items: center; gap: .75rem; }
.page-header__copy { min-width: 0; overflow-wrap: anywhere }
.page-header__actions { flex-wrap: wrap; max-width: 100% }
@media (max-width: 40rem) {
  .page-header { gap: 1rem; margin-bottom: 1.25rem }
  .page-header__description { margin-top: .45rem }
}
</style>
