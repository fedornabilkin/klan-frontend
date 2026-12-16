<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue';
import type { Entity, Participation } from '@shared/contracts';
import { searchTerm, useDebouncedValue } from '@/composables/useFilterDelay';
import { challengeCalendar, challengeCalendarPage, challengeResultMatcher, challengeTeamOptions, paginateChallengeResults, resultInputLimits, type resultPeriod, type SavedChallengeDay } from '@/domain/challengeResults';
import { communityService } from '@/services/community';
import NumberField from '@/components/ui/NumberField.vue';
import UserAvatar from '@/components/ui/UserAvatar.vue';
import Pagination from '@/components/ui/Pagination.vue';
import Icon from '@/components/ui/Icon.vue';

const props = defineProps<{ entity: Entity; currentUser?: string; participant?: Participation; period: ReturnType<typeof resultPeriod> }>();
const emit = defineEmits<{saved:[id:string, day:SavedChallengeDay]}>();
const sectionId = useId();
const today = computed(() => props.period.today);
const search = ref('');
const teamId = ref<string | null>(null);
const teamOptions = computed(() => challengeTeamOptions(props.entity));
const filters = useDebouncedValue(() => ({ teamId: teamId.value, query: searchTerm(search.value) }));
const filtered = computed(() => filters.value.teamId !== null || !!filters.value.query);
const matches = computed(() => challengeResultMatcher(filters.value.teamId, filters.value.query));
const calendar = computed(() => challengeCalendar(props.entity, today.value, matches.value));
function clearFilters() { search.value = ''; teamId.value = null; }
const page = ref(1), pendingPage = ref(1);
const perPage = 25;
const pages = computed(() => Math.max(1, Math.ceil(calendar.value.rows.length / perPage)));
const visible = computed(() => challengeCalendarPage(calendar.value.rows, page.value, perPage, props.currentUser));
const unit = computed(() => props.entity.goal?.unit || 'ед.');
const shortUnit = computed(() => {
  if (unit.value === 'повторений') return 'повт.';
  if (unit.value === 'посещений') return 'посещ.';
  return unit.value;
});
const pending = computed(() => (props.entity.pendingResults ?? []).filter(matches.value).sort((a,b) =>
  a.user.name.localeCompare(b.user.name, 'ru') || a.user.id.localeCompare(b.user.id) || a.sourceCell.localeCompare(b.sourceCell, 'ru', { numeric:true })));
const pendingSelected = computed(() => paginateChallengeResults(pending.value, pendingPage.value));
const viewport = ref<HTMLElement>();
const editingDay = ref(''), draft = ref<number|null>(null);
const saving = ref(new Set<string>());
const failedDrafts = new Map<string, number>();
const saveError = ref(''), notice = ref('');
const limits = computed(() => resultInputLimits(props.entity.category));
const filteredOwnDays = computed(() => {
  const dates = new Map<string, boolean>();
  if (filtered.value && props.participant) {
    for (const row of props.entity.results ?? []) {
      if (row.user.id === props.participant.user.id) dates.set(row.date, dates.get(row.date) !== false && matches.value(row));
    }
  }
  return dates;
});
function editable(userId: string, day: string) {
  const member = props.participant;
  return !!member && member.user.id === userId && props.period.open && day >= props.period.first && day <= props.period.last
    && (!filtered.value || (filteredOwnDays.value.get(day) ?? matches.value(member)));
}
async function startEdit(day: string, value?: number) {
  if (saving.value.has(day)) return;
  editingDay.value = day;
  draft.value = failedDrafts.get(day) ?? value ?? null;
  saveError.value = notice.value = '';
  await nextTick();
  const input = viewport.value?.querySelector<HTMLInputElement>('.cell-editor input');
  input?.focus({preventScroll:true});
  input?.select();
}
async function finishEdit(day: string) {
  if (editingDay.value !== day) return;
  failedDrafts.delete(day);
  editingDay.value = '';
  saveError.value = '';
  await nextTick();
  if (!editingDay.value) viewport.value?.querySelector<HTMLButtonElement>(`button[data-edit-day="${day}"]`)?.focus({preventScroll:true});
}
async function saveDay() {
  const date = editingDay.value, id = props.entity.id, value = draft.value;
  if (saving.value.has(date) || value === null || !editable(props.participant?.user.id ?? '', date)) return;
  saving.value.add(date);
  saveError.value = '';
  const label = date.split('-').reverse().join('.');
  try {
    const saved = await communityService.saveChallengeDay(id, {date, value});
    failedDrafts.delete(date);
    emit('saved', id, saved);
    if (editingDay.value === date) {
      notice.value = `Сохранено за ${label}: ${format.format(saved.value)} ${unit.value}`;
      void finishEdit(date);
    }
  } catch (cause) {
    failedDrafts.set(date, value);
    saveError.value = label + ' — ' + (cause instanceof Error ? cause.message : 'Не удалось сохранить результат');
  } finally { saving.value.delete(date); }
}
// Watch primitives only. Including the shallow filters ref forces a reset on every
// background replacement of period, even when the editor is still allowed.
watch([() => filters.value.query, () => filters.value.teamId, page, () => props.period.open,
  () => props.participant?.user.id], () => {
  editingDay.value = '';
  saveError.value = notice.value = '';
});
// Moving a keyed row can blur the next day's input while a previous save finishes.
watch(() => visible.value.findIndex(row => row.user.id === props.currentUser), async (index, previous) => {
  if (index < 0 || previous < 0) return;
  const row = viewport.value?.querySelector('tr.own');
  const editor = row?.querySelector('.cell-editor');
  if (!row || !editor) return;
  const active = document.activeElement;
  const { top, bottom } = row.getBoundingClientRect();
  await nextTick();
  if (!row.isConnected) return;
  if (active instanceof HTMLElement && editor.contains(active) && document.activeElement === document.body) {
    active.focus({preventScroll:true});
  }
  if (bottom > 0 && top < window.innerHeight) window.scrollBy(0, row.getBoundingClientRect().top - top);
});
const todayIndex = computed(() => calendar.value.days.indexOf(today.value));
const geometry = computed(() => ({
  '--days': calendar.value.days.length,
  '--before': todayIndex.value,
  '--after': calendar.value.days.length - todayIndex.value - 1,
}));
const format = new Intl.NumberFormat('ru-RU');
const personHeader = ref<HTMLTableCellElement>();
const scoreHeader = ref<HTMLTableCellElement>();
function pinnedWidth() {
  return (personHeader.value?.getBoundingClientRect().width ?? 0) + (scoreHeader.value?.getBoundingClientRect().width ?? 0);
}
let observer: ResizeObserver | undefined;
let frame = 0;

function centerDay() {
  const box = viewport.value;
  if (!box) return;
  const day = box.querySelector<HTMLElement>('[aria-current="date"]');
  if (!day) { box.scrollLeft = 0; return; }
  const pinned = pinnedWidth();
  const cell = day.getBoundingClientRect();
  box.scrollLeft += cell.left + cell.width / 2 - box.getBoundingClientRect().left - box.clientLeft - (box.clientWidth + pinned) / 2;
}
watch(pages, value => { page.value = Math.min(page.value, value); });
watch(() => pendingSelected.value.page, value => { pendingPage.value = value; });
watch(filters, () => { page.value = pendingPage.value = 1; });
watch(() => props.entity.id, () => { clearFilters(); page.value = pendingPage.value = 1; });
watch([() => props.entity.id, todayIndex, () => calendar.value.days.length], centerDay, { flush: 'post' });
onMounted(() => {
  let width = -1, previousPinned = -1;
  observer = new ResizeObserver(() => {
    const nextWidth = viewport.value?.clientWidth ?? 0;
    const nextPinnedWidth = pinnedWidth();
    if (width === nextWidth && previousPinned === nextPinnedWidth) return;
    width = nextWidth;
    previousPinned = nextPinnedWidth;
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(centerDay);
  });
  if (viewport.value) observer.observe(viewport.value);
  if (personHeader.value) observer.observe(personHeader.value);
  if (scoreHeader.value) observer.observe(scoreHeader.value);
  centerDay();
});
onBeforeUnmount(() => { observer?.disconnect(); cancelAnimationFrame(frame); });
</script>

<template>
  <section class="daily-results" :aria-labelledby="sectionId">
    <h2 :id="sectionId"><Icon name="calendar-days" />Результаты по дням</h2>
    <div class="daily-filters">
      <label>Участник
        <input v-model="search" type="search" placeholder="Имя, позывной или @username (от 3 символов)" />
      </label>
      <label>Команда
        <select v-model="teamId">
          <option :value="null">Все команды</option>
          <option v-for="team in teamOptions" :key="team.value" :value="team.value">{{ team.label }}</option>
        </select>
      </label>
      <button v-if="search || teamId !== null" type="button" class="reset-filters" @click="clearFilters">Сбросить</button>
    </div>
    <div v-if="pending.length" class="pending-notice" role="note">
      <strong>Есть результаты с неуточнённой датой</strong>
      <p>Записей: {{ pending.length.toLocaleString('ru-RU') }}. Их сумма — {{ pendingSelected.value.toLocaleString('ru-RU') }} {{ unit }} — пока не включена в общий результат и рейтинги.</p>
    </div>
    <div class="daily-summary">
      <span>Записей: <strong>{{ format.format(calendar.count) }}</strong></span>
      <span>Сумма: <strong>{{ format.format(calendar.total) }}</strong> {{ unit }}</span>
    </div>
    <p v-if="saveError" class="day-error" role="alert">{{ saveError }}</p>
    <p v-else-if="notice" class="day-notice" role="status">{{ notice }}</p>
    <div ref="viewport" class="daily-table-wrap calendar" role="region" aria-label="Результаты участников по дням" tabindex="0" :style="geometry">
      <table :class="{ 'has-today': todayIndex >= 0 }">
        <colgroup><col class="person-col" /><col class="score-col" /></colgroup>
        <colgroup v-if="todayIndex >= 0"><col class="leading" /></colgroup>
        <colgroup v-for="month in calendar.months" :key="month.key" :span="month.count" class="day-cols" />
        <colgroup v-if="todayIndex >= 0"><col class="trailing" /></colgroup>
        <thead>
          <tr>
            <th ref="personHeader" rowspan="2" scope="col" class="person">Участник</th>
            <th ref="scoreHeader" rowspan="2" scope="col" class="daily-score" :data-tooltip="'Итого за челлендж, ' + unit">
              Итого<small>{{ shortUnit }}</small>
            </th>
            <td v-if="todayIndex >= 0" class="spacer" rowspan="2" aria-hidden="true" />
            <th v-for="month in calendar.months" :key="month.key" scope="colgroup" :colspan="month.count" class="month"><span>{{ month.label }}</span></th>
            <td v-if="todayIndex >= 0" class="spacer" rowspan="2" aria-hidden="true" />
          </tr>
          <tr>
            <th v-for="day in calendar.days" :key="day" scope="col" :aria-current="day === today ? 'date' : undefined" :class="{ current: day === today }">
              <time :datetime="day">{{ Number(day.slice(-2)) }}</time>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in visible" :key="row.user.id" :class="{ own: row.user.id === currentUser }">
            <th scope="row" class="person"><UserAvatar :user="row.user" compact /></th>
            <td class="daily-score" :data-tooltip="row.rank + '-е место · ' + format.format(row.score) + ' ' + unit">
              <strong>{{ format.format(row.score) }}</strong>
              <small v-if="row.user.id === currentUser" :aria-label="row.rank + '-е место'">№ {{ row.rank }}</small>
            </td>
            <td v-if="todayIndex >= 0" class="spacer" aria-hidden="true" />
            <td v-for="day in calendar.days" :key="day" :class="{ current: day === today, missing: !row.values.has(day), 'own-day': row.user.id === participant?.user.id }">
              <template v-if="editable(row.user.id, day)">
                <form v-if="editingDay === day" class="cell-editor" @submit.prevent="saveDay" @keydown.esc.prevent="!saving.has(day) && finishEdit(day)">
                  <NumberField v-model="draft" v-bind="limits" :aria-label="`Результат за ${day}, ${unit}`" :disabled="saving.has(day)" required />
                  <div>
                    <button type="submit" aria-label="Сохранить результат" data-tooltip="Сохранить" :disabled="saving.has(day)"><Icon name="check" /></button>
                    <button type="button" aria-label="Отменить ввод" data-tooltip="Отменить" :disabled="saving.has(day)" @click="finishEdit(day)"><Icon name="xmark" /></button>
                  </div>
                </form>
                <button v-else type="button" class="day-edit" :data-edit-day="day" :aria-label="`Изменить результат за ${day}: ${row.values.get(day) ?? 'нет записи'}`" :data-tooltip="saving.has(day) ? 'Сохраняем…' : 'Ввести результат'" :aria-busy="saving.has(day)" :disabled="saving.has(day)" @click="startEdit(day, row.values.get(day))">
                  {{ saving.has(day) ? '…' : row.values.has(day) ? format.format(row.values.get(day)!) : '+' }}
                </button>
              </template>
              <template v-else>{{ row.values.has(day) ? format.format(row.values.get(day)!) : '—' }}</template>
            </td>
            <td v-if="todayIndex >= 0" class="spacer" aria-hidden="true" />
          </tr>
        </tbody>
      </table>
    </div>
    <p v-if="!calendar.rows.length && filtered" class="daily-empty" role="status">По этим условиям в таблице нет участников.</p>
    <p v-else-if="!calendar.count" class="daily-empty">Результаты пока не добавлены.</p>
    <div v-if="pages > 1" class="daily-pagination">
      <span>Места {{ (page - 1) * perPage + 1 }}–{{ Math.min(page * perPage, calendar.rows.length) }} из {{ calendar.rows.length }}</span>
      <Pagination v-model:page="page" :pages="pages" />
    </div>
    <details v-if="pending.length" class="pending-results">
      <summary>Требуют уточнения даты</summary>
      <p class="pending-hint">Ячейка указывает место записи в исходном файле.</p>
      <div class="daily-summary" role="status" aria-live="polite">
        <span>Записей: <strong>{{ pendingSelected.total.toLocaleString('ru-RU') }}</strong></span>
        <span>Сумма без даты: <strong>{{ pendingSelected.value.toLocaleString('ru-RU') }}</strong> {{ unit }}</span>
      </div>
      <div v-if="pendingSelected.rows.length" class="daily-table-wrap" role="region" aria-label="Результаты с неуточнённой датой" tabindex="0">
        <table>
          <thead><tr><th scope="col">Ячейка и причина</th><th scope="col">Участник</th><th scope="col">Команда</th><th scope="col" class="daily-value">{{ unit }}</th></tr></thead>
          <tbody>
            <tr v-for="(result, index) in pendingSelected.rows" :key="`${result.user.id}:${result.sourceCell}:${pendingSelected.first + index}`">
              <td class="pending-source"><strong>{{ result.sourceCell }}</strong><small>{{ result.reason }}</small></td>
              <td><UserAvatar :user="result.user" /></td>
              <td><RouterLink v-if="result.team" :to="`/teams/${encodeURIComponent(result.team.publicId ?? result.team.id)}`">{{ result.team.title }}</RouterLink><span v-else>Соло</span></td>
              <td class="daily-value">{{ result.value.toLocaleString('ru-RU') }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div v-if="pendingSelected.total" class="daily-pagination">
        <span>Показаны {{ pendingSelected.first }}–{{ pendingSelected.last }} из {{ pendingSelected.total.toLocaleString('ru-RU') }}</span>
        <Pagination v-model:page="pendingPage" :pages="pendingSelected.pages" />
      </div>
    </details>
  </section>
</template>

<style scoped>
.calendar td.own-day { padding-inline: .12rem; }
.day-edit,.cell-editor button { border: 1px solid var(--border); border-radius:var(--control-radius); background: var(--surface); color: var(--accent); font: inherit; cursor: pointer; }
.day-edit { width: 100%; min-height: 2rem; padding: 0; }
.cell-editor :deep(input) { box-sizing: border-box; padding: .25rem .1rem; height: 2rem; text-align: center; appearance: textfield; }
.cell-editor :deep(input::-webkit-inner-spin-button) { appearance: none; }
.cell-editor div { display: flex; gap: 1px; margin-top: .15rem; }
.cell-editor button { flex: 1; min-width: 0; min-height: 1.65rem; padding: 0; }
.day-edit:focus-visible,.cell-editor button:focus-visible { outline: 2px solid var(--accent); }
.day-notice,.day-error { font-size: .8rem; color: var(--muted); }
.day-error { color: #f2a19b; }
.daily-results{min-width:0;border:1px solid #302d29;border-radius:.9rem;padding:clamp(.8rem,2vw,1.5rem);background:#1a1919}
.daily-results h2{display:flex;align-items:center;gap:.6rem;margin:0 0 1rem;font-size:1rem;font-weight:650}.daily-results h2 :deep(svg){color:#d88d52}
.daily-filters{display:flex;flex-wrap:wrap;align-items:flex-end;gap:.6rem .8rem;margin-bottom:.9rem}
.daily-filters label{display:grid;gap:.3rem;flex:1 1 11rem;min-width:0;color:#c0afa0;font-size:.76rem}
.daily-filters label:first-child{flex:0 0 100%}
.daily-filters input,.daily-filters select{box-sizing:border-box;width:100%;min-width:0;min-height:2.65rem;padding:.45rem .65rem;border:1px solid var(--border);border-radius:.45rem;background:var(--surface-raised);color:var(--text);font:inherit;font-size:.83rem;color-scheme:dark}
.reset-filters{min-height:2.65rem;background:none;border:0;color:var(--accent);font:inherit;font-size:.78rem;cursor:pointer}
.daily-filters :focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.daily-summary,.daily-pagination{display:flex;align-items:center;gap:.5rem 1.2rem;flex-wrap:wrap;color:#b9ada0;font-size:.76rem;margin:.75rem 0}
.daily-summary strong{color:#e8c3a3}.daily-pagination{justify-content:center;margin-top:1rem}.daily-pagination :deep(.pagination){margin:0}
.daily-table-wrap{overflow-x:auto;max-width:100%;border:1px solid #3a3028;border-radius:.5rem;scrollbar-color:#655447 #24201d}
.daily-table-wrap:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.daily-table-wrap table{width:100%;border-spacing:0;text-align:left;font-size:.78rem;font-variant-numeric:tabular-nums}
.daily-table-wrap th,.daily-table-wrap td{padding:.45rem .55rem;border-bottom:1px solid #37312d}.daily-table-wrap th{background:#25211e;color:#c0afa0}
.calendar{container-type:inline-size;overflow-anchor:none;--person:clamp(7.15rem,32cqi,13rem);--score:clamp(3.35rem,12cqi,5rem);--pinned:calc(var(--person) + var(--score));--day:clamp(2.85rem,15cqi,3.4rem)}
.calendar table{--leading:0px;--trailing:0px;table-layout:fixed;width:calc(var(--pinned) + var(--days) * var(--day) + var(--leading) + var(--trailing))}
.calendar table.has-today{--half:calc((100cqi - var(--pinned) - var(--day)) / 2);--leading:max(0px,calc(var(--half) - var(--before) * var(--day)));--trailing:max(0px,calc(var(--half) - var(--after) * var(--day)))}
.person-col{width:var(--person)}.score-col{width:var(--score)}.day-cols{width:var(--day)}.leading{width:var(--leading)}.trailing{width:var(--trailing)}
.calendar th,.calendar td{text-align:center;border-right:1px solid #34302c;white-space:nowrap}.calendar .spacer{padding:0;border:0}
.calendar .person{position:sticky;left:0;z-index:1;background:#211f1d;text-align:left;white-space:normal;box-shadow:1px 0 #584d42}
.calendar tbody .person{padding:.28rem .4rem;font-weight:500}.calendar thead .person{z-index:2}
.calendar .daily-score{position:sticky;left:var(--person);z-index:1;padding:.2rem .15rem;background:#27221e;box-shadow:1px 0 #584d42;color:#efc09b;white-space:normal;overflow-wrap:anywhere}
.calendar .daily-score small{display:block;color:#b9ada0;font-size:.66rem;font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.calendar .own .person,.calendar .own .daily-score{background:#38291f;color:#ffad70}
.calendar .own .person{box-shadow:inset 2px 0 var(--accent)}
.calendar .month{text-align:left;font-weight:600}.month span{position:sticky;left:calc(var(--pinned) + .55rem);text-transform:capitalize}
@container (max-width:18rem){.calendar .month{font-size:.68rem}.month span{left:calc(var(--pinned) + .25rem)}}
.calendar .current{background:#362a20;color:#ffc495}.calendar thead .current{box-shadow:inset 0 -2px #ef984f}
.calendar td.missing{color:#81796f}.daily-empty,.pending-hint{font-size:.78rem;color:#aa9c90}
.pending-notice{padding:.75rem 1rem;border:1px solid #73582f;border-radius:.5rem;background:#30271a;color:#e4c38c;font-size:.78rem}.pending-notice p{margin:.35rem 0 0}
.pending-results{margin-top:1.3rem;border-top:1px solid #4c3a27;padding-top:.7rem}.pending-results summary{cursor:pointer;color:#e6bb81;font-size:.85rem;font-weight:600}
.pending-source small{display:block;min-width:9rem;color:#ae9e91}.daily-value{text-align:right;white-space:nowrap}
</style>
