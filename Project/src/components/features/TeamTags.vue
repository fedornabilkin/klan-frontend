<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { NModal } from 'naive-ui';
import type { Tag } from '@shared/contracts';
import { visibleTeamTags } from '@/domain/teamTags';

const props = defineProps<{ tags: Tag[] }>();
const row = ref<HTMLElement>();
const samples = ref<HTMLElement>();
const visible = ref(1);
const hidden = computed(() => props.tags.length - visible.value);
const open = ref(false);
function measure() {
  if (!row.value || !samples.value) return;
  const widths = Array.from(samples.value.children, el => el.getBoundingClientRect().width);
  const counters = widths.splice(props.tags.length);
  const gap = parseFloat(getComputedStyle(row.value).columnGap);
  visible.value = visibleTeamTags(widths, row.value.getBoundingClientRect().width, gap, counters);
}
let observer: ResizeObserver;
onMounted(() => {
  observer = new ResizeObserver(measure);
  observer.observe(row.value!);
  observer.observe(samples.value!);
  measure();
});
watch(() => props.tags, measure, { flush: 'post' });
onBeforeUnmount(() => observer.disconnect());
</script>

<template>
  <div ref="row" class="team-tags" role="group" aria-label="Интересы участников команды">
    <span v-for="tag in tags.slice(0, visible)" :key="tag.id" class="interest" :data-tooltip="tag.name">{{ tag.name }}</span>
    <button v-if="hidden > 0" class="more" type="button" aria-haspopup="dialog"
      :aria-label="'Все теги команды, ещё ' + hidden" @click="open = true">+{{ hidden }}</button>
    <div ref="samples" class="samples" aria-hidden="true">
      <span v-for="tag in tags" :key="tag.id" class="interest">{{ tag.name }}</span>
      <span v-for="digits in String(tags.length).length" :key="digits" class="more">+{{ '0'.repeat(digits) }}</span>
    </div>
    <NModal v-model:show="open" preset="card" title="Интересы команды" style="width:min(32rem, calc(100vw - 2rem))">
      <div class="all-interests">
        <span v-for="tag in tags" :key="tag.id" class="interest">{{ tag.name }}</span>
      </div>
    </NModal>
  </div>
</template>

<style scoped>
.team-tags, .all-interests, .samples { display: flex; gap: .35rem; min-width: 0 }
.team-tags { position: relative; overflow: hidden; margin-top: .8rem; white-space: nowrap }
.samples { visibility: hidden; pointer-events: none; position: absolute; width: max-content }
.interest, .more {
  display: block; padding: .4rem .6rem; border-radius: var(--control-radius); border: 1px solid var(--border);
  background: var(--surface-raised); color: var(--text); font: 600 .76rem/1.35 Manrope, sans-serif;
}
.team-tags > .interest { overflow: hidden; text-overflow: ellipsis }
.more { flex: none; color: var(--accent-hover); border-color: #764421; background: var(--accent-soft); font-variant-numeric: tabular-nums }
button.more { position: relative; z-index: 1; pointer-events: auto }
button.more:hover, button.more:focus-visible { border-color: var(--accent); outline-offset: -2px }
.all-interests { flex-wrap: wrap; max-height: 60vh; overflow: auto; overflow-wrap: anywhere }
</style>
