<script setup lang="ts">
import Icon from './Icon.vue'
</script>

<template lang="pug">
blockquote.section-motto
  Icon(name="quote-left")
  span
    slot
</template>

<style scoped>
.section-motto {
  display: flex;
  align-items: flex-start;
  gap: .55em;
  max-width: 40rem;
  margin: .65rem 0 0;
  color: #e4c4a8;
  font-size: .9rem;
  font-weight: 600;
  line-height: 1.5;
  text-wrap: balance;
  overflow-wrap: anywhere;
}
.section-motto > svg { margin-top: .18em; color: var(--accent); font-size: .92em }
@media (max-width: 40rem) {
  .section-motto { margin-top: .5rem; font-size: .85rem }
}
</style>
