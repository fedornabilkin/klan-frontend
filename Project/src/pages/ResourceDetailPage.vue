<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { NButton, NSkeleton } from 'naive-ui';
import type { ApiResponse, Entity, Resource, User } from '@shared/contracts';
import { userPath } from '@shared/user-links';
import { hasActiveTeam, type IdentitySavedField } from '@/domain/profile-identity';
import { EntityBuilder } from '@/domain/builders';
import { communityService } from '@/services/community';
import { api } from '@/services/api';
import { useAuthStore } from '@/stores/auth';
import { useRealtime } from '@/composables/useRealtime';
import { detailBreadcrumb } from '@/composables/useDetailBreadcrumb';
import UserAvatar from '@/components/ui/UserAvatar.vue';
import Icon from '@/components/ui/Icon.vue';
import SectionMotto from '@/components/ui/SectionMotto.vue';
import DetailCard from '@/components/features/DetailCard.vue';
import EntityLikeButton from '@/components/features/EntityLikeButton.vue';
import FeedbackStatusActions from '@/components/features/FeedbackStatusActions.vue';
import TeamChallengeMetrics from '@/components/features/TeamChallengeMetrics.vue';
import ProfileTextEditor from '@/components/features/ProfileTextEditor.vue';
import ProfileIdentityEditor from '@/components/features/ProfileIdentityEditor.vue';
import ProfileLocationEditor from '@/components/features/ProfileLocationEditor.vue';
import ProfileTagsSection from '@/components/features/ProfileTagsSection.vue';
import ProfileEntriesSection from '@/components/features/ProfileEntriesSection.vue';
import ProfileSessions from '@/components/features/ProfileSessions.vue';
import EntityEditorModal from '@/components/features/EntityEditorModal.vue';
import EventItemsModal from '@/components/features/EventItemsModal.vue';
import ChallengeInfo from '@/components/features/ChallengeInfo.vue';
import ChallengeJoinModal from '@/components/features/ChallengeJoinModal.vue';
import ChallengeResultModal from '@/components/features/ChallengeResultModal.vue';
import { challengeStandings } from '@/domain/challengeStandings';
import { recentChallengeDays, type SavedChallengeDay } from '@/domain/challengeResults';
import { useChallengeResultPeriod } from '@/composables/useChallengeResultPeriod';
import TeamChallengeProgress from '@/components/features/TeamChallengeProgress.vue';
import TeamTags from '@/components/features/TeamTags.vue';
import TeamRoster from '@/components/features/TeamRoster.vue';
import ChallengeStandings from '@/components/features/ChallengeStandings.vue';
import ChallengeResultsSection from '@/components/features/ChallengeResultsSection.vue';
import ReadersModal from '@/components/features/ReadersModal.vue';
import { categoryLabels, dateLabel, resourceMeta } from '@/components/features/resourceMeta';

const route=useRoute();const router=useRouter();const auth=useAuthStore();
const resource=computed(()=>(route.meta.resource||route.path.split('/')[1]) as Resource);const id=computed(()=>String(route.params.id));
const record=shallowRef<User|Entity|null>(null);const loading=ref(true);const error=ref('');const refreshError=ref('');const actionError=ref('');const busy=ref(false);
const showEditor=ref(false);const showItems=ref(false);const showJoin=ref(false);const showResult=ref(false);const showReaders=ref(false);
const user=computed(()=>record.value as User);const entity=computed(()=>record.value as Entity);
const isOwn=computed(()=>resource.value==='users'&&record.value?.id===auth.user?.id);
const participant=computed(()=>resource.value==='users'?undefined:entity.value?.participants.find(p=>p.user.id===auth.user?.id));
const canJoinTeam = computed(() => resource.value === 'teams' && entity.value?.status === 'active'
  && !!auth.user && !hasActiveTeam(auth.user) && !participant.value);
const canEdit=computed(()=>auth.can('content.manage')||(resource.value==='feedback'&&entity.value?.author?.id===auth.user?.id));
const hasRead=computed(()=>entity.value?.readers?.some(u=>u.id===auth.user?.id)||false);
const readAction = computed(() => hasRead.value ? 'Снять отметку' : 'Прочитал');
const eventFull = computed(() => resource.value === 'events' && entity.value?.capacity != null && entity.value.participants.length >= entity.value.capacity);
const resultPeriod = useChallengeResultPeriod(() => resource.value === 'challenges' ? entity.value : undefined);
const ended = computed(() => ['archived', 'completed'].includes(entity.value?.status)
  || (resource.value === 'challenges' ? resultPeriod.value.finished
    : !!entity.value?.schedule && Date.parse(entity.value.schedule.end) < Date.now()));
function daySaved(challengeId: string, day: SavedChallengeDay) {
  const member = participant.value;
  if (resource.value !== 'challenges' || record.value?.id !== challengeId || !member) return;
  const results = entity.value.results ?? [];
  const sameDay = (row: NonNullable<Entity['results']>[number]) => row.user.id === member.user.id && row.date === day.date;
  const entries = results.filter(sameDay);
  if (entries.length > 1) { void load(); return; }
  const original = entries[0] ?? member;
  controller?.abort();
  record.value = {...entity.value, results:[...results.filter(row => !sameDay(row)), {user:original.user, team:original.team, ...day}]};
}
const standings=computed(()=>challengeStandings(entity.value));
function feedbackStatusChanged(itemId: string, status: string) {
  if (resource.value === 'feedback' && record.value?.id === itemId) {
    controller?.abort();
    record.value = {...entity.value, status};
  }
}
const recentDays = computed(() => auth.user ? recentChallengeDays(entity.value.results, auth.user.id) : []);
const ownTotal=computed(()=>standings.value.people.find(row=>row.user.id===auth.user?.id)?.score ?? 0);
let controller:AbortController|undefined;
async function load(){
  controller?.abort();controller=new AbortController();const signal=controller.signal;
  loading.value=!record.value;error.value='';refreshError.value='';
  try{
    const result=await communityService.get(resource.value,id.value,signal);if(signal.aborted)return;record.value=result;
    if(result.publicId && String(result.publicId)!==id.value) {
      await router.replace({path:`/${resource.value}/${result.publicId}`,query:route.query,hash:route.hash});
    }
  }catch(cause){
    if(!signal.aborted){const message=cause instanceof Error?cause.message:'Не удалось открыть страницу';if(record.value)refreshError.value=message;else error.value=message;}
  }finally{if(!signal.aborted)loading.value=false;}
}
function profileSaved(savedUser:User,field:'bio'|'location'|'tags'|'facts'|'achievements'){
  const changes={ [field]:savedUser[field] };
  if(resource.value==='users'&&record.value?.id===savedUser.id){controller?.abort();record.value={...record.value,...changes} as User;loading.value=false;error.value='';refreshError.value='';}
  if(auth.user?.id===savedUser.id)auth.setUser({...auth.user,...changes});
}
function profileIdentitySaved(savedUser:User,fields:IdentitySavedField[]){
  // Apply only submitted identity fields: another block or a realtime refresh may
  // already contain newer profile data. Keep session-only demo access and role.
  const changes=Object.fromEntries(fields.map(field=>[field,savedUser[field]]));
  if(resource.value==='users'&&record.value?.id===savedUser.id){controller?.abort();record.value={...record.value,...changes} as User;loading.value=false;error.value='';refreshError.value='';}
  if(auth.user?.id===savedUser.id)auth.setUser({...auth.user,...changes});
}
function participantLabel(count:number){
  const form=count%100>=11&&count%100<=14?2:count%10===1?0:count%10>=2&&count%10<=4?1:2;
  return `${count} ${['участник','участника','участников'][form]}`;
}
async function act(action:()=>Promise<unknown>){if(busy.value)return;busy.value=true;actionError.value='';try{await action();await load();}catch(e){actionError.value=e instanceof Error?e.message:'Не удалось выполнить действие';}finally{busy.value=false;}}
function changeParticipation(joining: boolean) {
  const kind = resource.value, path = `/${kind}/${id.value}/join`;
  const eventId = record.value?.id;
  void act(async () => {
    if (joining && kind === 'events') {
      const { data } = await api.post<ApiResponse<Entity>>(path, {});
      if (resource.value === kind && record.value?.id === eventId) {
        record.value = new EntityBuilder().from(data).build();
        showItems.value = true;
      }
    } else if (joining) await api.post(path, {});
    else await api.delete(path);
    if (kind === 'teams') await auth.restore(true);
  });
}
function rosterSaved(removedUserId?: string) {
  void load();
  if (removedUserId && removedUserId === auth.user?.id) void auth.restore(true);
}
function join(){if(resource.value==='challenges'){showJoin.value=true;return;}changeParticipation(true);}
function leave(){changeParticipation(false);}
function toggleRead(){void act(()=>api.put(`/books/${id.value}/read`,{read:!hasRead.value}));}
watch([resource,id],([kind,next],[previous])=>{if(kind===previous&&record.value?.publicId&&String(record.value.publicId)===next)return;
  for (const modal of [showEditor,showItems,showJoin,showResult,showReaders]) modal.value=false;
  record.value=null;actionError.value='';refreshError.value='';void load();},{immediate:true});
useRealtime(message => {
  if (message.type !== 'invalidate') return;
  if ([resource.value, 'teams', '*'].includes(message.resource)
    || (resource.value === 'teams' && ['challenges', 'users', 'tags'].includes(message.resource))) void load();
});
watch([() => route.path, record, error], ([path, item, problem]) => {
  detailBreadcrumb.value = { path, title: item ? ('name' in item ? item.name : item.title) : problem ? 'Страница недоступна' : 'Загрузка…' };
}, { immediate: true });
onBeforeUnmount(() => { controller?.abort(); detailBreadcrumb.value = null; });
</script>

<template lang="pug">
.detail-page
  .detail-refresh-error(v-if="refreshError" role="status")
    span Не удалось обновить страницу: {{ refreshError }}
    NButton(size="small" @click="load") Повторить
  template(v-if="loading")
    NSkeleton(height="3rem" style="border-radius:1rem;margin-bottom:1rem")
    NSkeleton(text :repeat="5")
  .detail-error(v-else-if="error" role="alert")
    h2 Не удалось загрузить страницу
    p {{ error }}
    NButton(@click="load") Повторить
  template(v-else-if="record && resource === 'users'")
    .detail-columns
      .detail-main
        DetailCard
          template(#title)
            .profile-title
              ProfileIdentityEditor(:key="`identity-${user.id}`" :user="user" :editable="isOwn" @saved="profileIdentitySaved")
              .profile-eyebrow
                span.admin-mark(v-if="user.role === 'admin'") АДМИН
                RouterLink.profile-id(v-if="user.publicId" :to="userPath(user)" data-tooltip="Ссылка на профиль") ID {{ user.publicId }}
          ProfileLocationEditor(:key="`location-${user.id}`" :user="user" :editable="isOwn" @saved="profileSaved($event, 'location')")
          ProfileTextEditor(:key="`bio-${user.id}`" :user="user" field="bio" :editable="isOwn" @saved="profileSaved($event, 'bio')")
        ProfileTagsSection(:key="`tags-${user.id}`" :user="user" :editable="isOwn" @saved="profileSaved($event, 'tags')")
        ProfileEntriesSection.detail-panel(v-if="isOwn || user.facts.length" :key="`facts-${user.id}`" :user="user" field="facts" title="Несколько фактов" icon="check" :editable="isOwn" @saved="profileSaved($event, 'facts')")
        ProfileEntriesSection.detail-panel(v-if="isOwn || user.achievements.length" :key="`achievements-${user.id}`" :user="user" field="achievements" title="Достижения" icon="trophy" :editable="isOwn" @saved="profileSaved($event, 'achievements')")
        section.detail-panel.profile-teams
          h2
            Icon(name="shield-halved")
            | {{ (user.activeTeams?.length || 0) > 1 ? 'Команды' : 'Команда' }}
          .profile-team-list(v-if="user.activeTeams?.length")
            article.profile-team-card(v-for="team in user.activeTeams" :key="team.id")
              .profile-team-heading
                RouterLink(:to="`/teams/${team.publicId ?? team.id}`") {{ team.title }}
                span {{ participantLabel(team.memberCount) }}
              p(v-if="team.description") {{ team.description }}
              p.profile-team-empty(v-else) У команды пока нет описания.
          p.profile-team-empty(v-else) {{ isOwn ? 'Вы пока не состоите в активной команде.' : 'Пока не состоит в активной команде.' }}
      aside.detail-side
        section.detail-panel
          h2 В движении
          .profile-numbers
            div
              strong {{ user.stats.events }}
              span мероприятий
            div
              strong {{ user.stats.challenges }}
              span челленджей
            div
              strong {{ user.stats.books }}
              span книг
        section.detail-panel.profile-import(v-if="isOwn")
          Icon(name="file-import")
          h3 Ваши данные — с вами
          p Сохраните профиль или перенесите информацию из JSON.
          RouterLink(to="/profile/import") Импорт и экспорт
        ProfileSessions(v-if="isOwn || auth.isAdmin" :key="user.id" :member="isOwn ? undefined : user")
  template(v-else-if="record")
    .action-error(v-if="actionError" role="alert") {{ actionError }}
    .detail-columns
      .detail-main
        DetailCard(:key="entity.id" :entity="entity" :status="entity.status === 'active' && ended ? 'completed' : entity.status")
          template(v-if="entity.likes" #leading)
            EntityLikeButton(:entity="entity" :summary="entity.likes")
          template(v-if="resource === 'teams'" #kind)
            span.profile-eyebrow {{ resourceMeta.teams.singular }}
          template(v-if="resource === 'teams'" #participation)
            span.challenge-participation(v-if="participant")
              Icon(name="circle-check")
              | Участвую
            NButton(v-else-if="canJoinTeam && !ended" type="primary" size="small" aria-label="Вступить в команду" :loading="busy" @click="join") Вступить
          .details-heading(v-if="resource !== 'teams'")
            span.profile-eyebrow {{ resource === 'books' ? resourceMeta[resource].singular : [resourceMeta[resource].singular, categoryLabels[entity.category] || entity.category].filter(Boolean).join(' · ') }}
            span.challenge-participation(v-if="resource === 'events' && participant")
              Icon(name="circle-check")
              | Вы участвуете
            span.challenge-participation(v-else-if="resource === 'challenges' && participant" tabindex="0" :data-tooltip="participant.team ? 'Вы участвуете за ' + participant.team.title : 'Вы участвуете лично'")
              Icon(name="circle-check")
              | Участвую
          p.entity-motto(v-if="entity.motto") «{{ entity.motto }}»
          p.prose(v-if="resource === 'books' && entity.bookAuthor") Автор книги — {{ entity.bookAuthor }}
          p.prose(v-if="entity.description") {{ entity.description }}
          p.prose(v-if="entity.content") {{ entity.content }}
          .team-interests(v-if="resource === 'teams' && (entity.tags.length || canEdit)")
            TeamTags(v-if="entity.tags.length" :tags="entity.tags")
            NButton.team-edit(v-if="canEdit" secondary size="small" aria-label="Изменить запись" data-tooltip="Изменить запись" @click="showEditor = true")
              template(#icon)
                Icon(name="pen")
          .profile-tags(v-else-if="entity.tags.length")
            span(v-for="tag in entity.tags" :key="tag.id") {{ tag.name }}
          TeamChallengeProgress(v-if="resource === 'teams'" :key="entity.id" :active="entity.activeTeamChallenges" :finished="entity.teamChallenges")
          ChallengeInfo(v-if="resource === 'challenges'" :entity="entity" :period="resultPeriod" :participating="!!participant" :can-edit="canEdit" :ended="ended" :busy="busy" @edit="showEditor = true" @record="showResult = true" @join="join" @leave="leave")
          template(v-if="canEdit && resource !== 'challenges' && resource !== 'teams'" #actions)
            NButton(secondary size="small" aria-label="Изменить запись" data-tooltip="Изменить запись" @click="showEditor = true")
              template(#icon)
                Icon(name="pen")
            FeedbackStatusActions(v-if="resource === 'feedback' && auth.isAdmin" :entity="entity" @status-changed="feedbackStatusChanged")
        template(v-if="resource === 'challenges'")
          section.detail-panel
            .section-heading
              h2 Общий результат
            dl.challenge-totals
              div
                dt Цель челленджа
                dd {{ entity.goal ? standings.target.toLocaleString('ru-RU') + ' ' + entity.goal.unit : 'Не задана' }}
              div
                dt Выполнено
                dd {{ standings.score.toLocaleString('ru-RU') }} {{ entity.goal?.unit || 'ед.' }}
            .goal-completion(v-if="standings.target > 0")
              progress(:max="standings.target" :value="Math.min(standings.score, standings.target)" aria-label="Выполнение цели челленджа")
              span {{ Math.round(standings.score / standings.target * 100) }}%
            p.progress-caption(v-if="entity.goal") {{ entity.goal.target.toLocaleString('ru-RU') }} {{ entity.goal.unit }} на человека × {{ participantLabel(standings.members) }}
            SectionMotto Каждый шаг — это пытка, каждый шаг — это победа.
          ChallengeStandings(:standings="standings" :challenge-id="entity.id" :unit="entity.goal?.unit || 'ед.'" :personal-goal="entity.goal?.target ?? 0" :current-user="auth.user?.id")
          ChallengeResultsSection(:key="`results-${entity.id}`" :entity="entity" :current-user="auth.user?.id" :participant="participant" :period="resultPeriod" @saved="daySaved")
        TeamRoster(v-if="resource === 'teams'" :key="entity.id" :team="entity" :manage="auth.can('members.manage')" @saved="rosterSaved")
        section.detail-panel.team-challenges(v-if="resource === 'teams'")
          h2 Пройденные челленджи
          article(v-for="challenge in entity.teamChallenges" :key="challenge.id")
            RouterLink(:to="`/challenges/${challenge.publicId ?? challenge.id}`") {{ challenge.title }}
            TeamChallengeMetrics(:challenge="challenge")
          p.empty-inline(v-if="!entity.teamChallenges?.length") У команды пока нет завершённых челленджей.
        section.detail-panel(v-if="resource === 'events'")
          .section-heading
            h2 Участники
            span {{ entity.participants.length }}{{ entity.capacity ? ` / ${entity.capacity}` : '' }}
          .participant-list
            .participant-row(v-for="part in entity.participants" :key="part.user.id")
              .participant-person
                UserAvatar(:user="part.user")
                small(v-if="part.user.location.city") {{ part.user.location.city }}
              p.attendance-comment(v-if="part.comment") {{ part.comment }}
              .participant-items(v-if="part.items?.length")
                span(v-for="item in part.items" :key="item.id") {{ item.name }} × {{ item.quantity || 1 }}
            p.empty-inline(v-if="!entity.participants.length") Здесь пока никого. Присоединяйтесь первым.
      aside.detail-side(:class="{ 'team-side': resource === 'teams' }")
        section.detail-panel.action-panel(v-if="resource === 'events'")
          .info-row(v-if="entity.schedule")
            Icon(name="calendar")
            div
              small Когда встречаемся
              strong {{ dateLabel(entity.schedule.start) }}
              span {{ new Date(entity.schedule.start).toLocaleTimeString('ru-RU', {hour:'2-digit',minute:'2-digit'}) }} · ваше время
          .info-row(v-if="entity.location")
            Icon(name="location-dot")
            div
              small Где
              strong {{ [entity.location.city, entity.location.country].filter(value => value.trim()).join(', ') || 'Место не указано' }}
          .info-row(v-if="entity.goal")
            Icon(name="bullseye")
            div
              small Цель
              strong {{ entity.goal.target.toLocaleString('ru-RU') }} {{ entity.goal.unit }}
          .info-row
            Icon(name="users")
            div
              small Запись на мероприятие
              strong {{ participantLabel(entity.participants.length) }}
              span {{ entity.capacity == null ? 'Без ограничения мест' : 'Всего мест: ' + entity.capacity }}
          .info-row
            Icon(name="user")
            div
              small Организатор
              UserAvatar(v-if="entity.organizerUser" :user="entity.organizerUser")
              strong(v-else) {{ entity.organizer && 'name' in entity.organizer ? entity.organizer.name : 'Не указан' }}
          NButton(v-if="!participant && !ended" type="primary" block :disabled="eventFull" :loading="busy" @click="join") {{ eventFull ? 'Свободных мест нет' : 'Я пойду' }}
          NButton(v-if="participant && !ended" type="primary" block @click="showItems = true")
            template(#icon)
              Icon(name="backpack")
            | Вещи и комментарий
          p.closed-notice(v-if="ended") Участие завершено
          NButton.leave-button(v-if="participant && !ended" quaternary block :loading="busy" @click="leave") Отменить участие
        section.detail-panel.personal-score(v-if="resource === 'challenges' && participant")
          .personal-heading
            h2 Мой результат
            strong {{ ownTotal.toLocaleString('ru-RU') }}
              small {{ entity.goal?.unit || 'ед.' }}
          ol.recent-days(v-if="recentDays.length" aria-label="Последние результаты по дням")
            li.own-result(v-for="result in recentDays" :key="result.date")
              time(:datetime="result.date") {{ result.label }}
              b {{ result.value.toLocaleString('ru-RU') }}
        section.detail-panel(v-if="resource === 'books'")
          h2 Книга объединяет
          .book-actions
            button.readers-button(type="button" @click="showReaders = true")
              Icon(name="book-open")
              strong {{ entity.readers?.length || 0 }}
              span уже прочитали
            NButton.read-toggle(:type="hasRead ? 'primary' : 'default'" :aria-label="readAction" :data-tooltip="readAction" :aria-pressed="hasRead" :loading="busy" @click="toggleRead")
              template(#icon)
                Icon(:name="hasRead ? 'minus' : 'check'")
        section.detail-panel.detail-note
          Icon(name="shield-halved")
          p Только для участников KLAN. Берегите доверие и личную информацию друг друга.
          RouterLink(to="/rules") Правила сообщества
    EntityEditorModal(v-model:show="showEditor" :resource="resource" :entity="entity" @saved="load")
    EventItemsModal(v-if="resource === 'events'" v-model:show="showItems" :entity="entity" @saved="load")
    ChallengeJoinModal(v-if="resource === 'challenges'" v-model:show="showJoin" :entity="entity" @saved="load")
    ChallengeResultModal(v-if="resource === 'challenges'" v-model:show="showResult" :entity="entity" :period="resultPeriod" @saved="daySaved")
    ReadersModal(v-if="resource === 'books'" v-model:show="showReaders" :readers="entity.readers || []")
</template>

<style scoped>
.challenge-totals { display: flex; flex-wrap: wrap; gap: .75rem 2.5rem; margin: 0; }
.challenge-totals dt { color: var(--muted); font-size: .8rem; }
.challenge-totals dd { margin: .2rem 0 0; font-weight: 650; font-size: 1.25rem; font-variant-numeric: tabular-nums; }
.goal-completion { display: flex; align-items: center; gap: .65rem; margin-top: .9rem; color: var(--muted); font-size: .8rem; }
.goal-completion progress { flex: 1; min-width: 0; height: .5rem; border: 0; border-radius: 1rem; overflow: hidden; appearance: none; background: #392c22; }
.goal-completion progress::-webkit-progress-bar { background: #392c22; }
.goal-completion progress::-webkit-progress-value { background: var(--accent); }
.goal-completion progress::-moz-progress-bar { background: var(--accent); }
@media(max-width:45rem){.detail-columns .team-side{display:none}}
.team-interests{display:flex;align-items:center;gap:.5rem;margin-top:.75rem}
.team-interests .team-tags{flex:1;margin-top:0}
.detail-panel .team-interests .team-edit{flex:none;margin-left:auto;min-height:2.25rem;width:2.25rem;padding:0}

.team-challenges article{display:grid;gap:.4rem;overflow-wrap:anywhere;font-size:.9rem;color:var(--muted);padding:.6rem 0}.team-challenges article+article{border-top:1px solid var(--border)}.team-challenges article a{font-weight:650;color:#edb38a;text-decoration:none}.team-challenges article a:hover{text-decoration:underline}
.details-heading{display:flex;gap:.6rem;justify-content:space-between;align-items:flex-start;margin-bottom:1rem}

.challenge-participation{display:inline-flex;align-items:center;gap:.3rem;padding:.2rem .5rem;border-radius:1rem;background:#233328;color:#b4d8b8;font-size:.69rem;white-space:nowrap}

.profile-team-list{display:flex;flex-direction:column;gap:1rem}.profile-team-card+.profile-team-card{border-top:1px solid #ffffff0a;padding-top:1rem}.profile-team-heading{display:flex;align-items:baseline;justify-content:space-between;gap:.5rem 1rem;flex-wrap:wrap}.profile-team-heading>a{color:#e7b78f;text-decoration:none;font-weight:600;font-size:.95rem;overflow-wrap:anywhere}.profile-team-heading>a:hover{color:#ffd0ab;text-decoration:underline}.profile-team-heading>a:focus-visible{outline:2px solid var(--accent);outline-offset:.2rem;border-radius:.2rem}.profile-team-heading>span{font-size:.72rem;color:#aa998b;white-space:nowrap}.profile-team-card>p{font-size:.82rem;color:#b4aca6;line-height:1.8;margin:.6rem 0 0;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3;overflow:hidden;overflow-wrap:anywhere;white-space:pre-line}.profile-teams .profile-team-empty{color:#93877e;font-size:.8rem;line-height:1.7;margin:0}.profile-team-card>.profile-team-empty{margin-top:.5rem}
.detail-refresh-error{display:flex;justify-content:space-between;align-items:center;gap:.7rem;flex-wrap:wrap;border:1px solid #755d33;background:#2b251b;border-radius:.6rem;padding:.8rem;margin-bottom:1rem;color:#dcc391;font-size:.78rem}.detail-refresh-error>span{min-width:0;overflow-wrap:anywhere}
.profile-title{min-width:0;width:100%}.profile-eyebrow{flex-wrap:wrap}.profile-id{font-variant-numeric:tabular-nums;color:var(--muted);white-space:nowrap}
.detail-page{max-width:78rem;margin:0 auto}.detail-error,.action-error{padding:1.4rem;border:1px solid #753c33;background:#291a17;border-radius:.8rem;color:#e2a89b}.action-error{margin-bottom:1rem;font-size:.85rem}.profile-title h1{font-size:clamp(1.7rem,3.5vw,2.4rem);line-height:1.15;margin:.45rem 0 .6rem;letter-spacing:-.05em;color:#f2efeb}.profile-title p{display:flex;align-items:center;gap:.5rem;margin:0;color:var(--muted);font-size:.8rem}.profile-eyebrow{display:flex;align-items:center;gap:.5rem;font-size:.57rem;letter-spacing:.14em;color:#ae8d72}.admin-mark{border:1px solid #705035;border-radius:.2rem;padding:.15rem .3rem;color:#eaa16a}.detail-columns{display:grid;grid-template-columns:minmax(0,1fr) 19rem;gap:1.2rem;align-items:start}.detail-main,.detail-side{display:flex;flex-direction:column;gap:1.2rem;min-width:0}.detail-panel{border:1px solid var(--border);border-radius: var(--radius);padding:1.5rem;background:var(--surface)}.detail-panel h2{font-size:1rem;font-weight:650;margin:0 0 1rem;letter-spacing:-.02em;display:flex;align-items:center;gap:.6rem}.detail-panel h2>:deep(svg){font-size:.9rem;color:#d88d52}.prose{white-space:pre-line;color:#b4aca6;line-height:1.9;font-size:.86rem;margin:0 0 1rem;overflow-wrap:anywhere}.prose:last-child{margin-bottom:0}.profile-tags,.interest-list{display:flex;gap:.5rem;flex-wrap:wrap;margin-top:1.4rem}.profile-tags>*{font-size:.7rem;background:#36271d;border:1px solid #5c3c25;padding:.4rem .7rem;color:#e8a571;border-radius:var(--control-radius);text-decoration:none}.interest-list{margin-top:0}.interest-list>span{font-size:.78rem;border:1px solid #3e3831;padding:.55rem .75rem;border-radius:.5rem;color:#b8aaa0;background:#24211e}.fact-list{padding:0;margin:0;list-style:none;display:flex;flex-direction:column;gap:.85rem}.fact-list>li{display:flex;align-items:baseline;gap:.7rem;font-size:.84rem;color:#bcb1a8;line-height:1.6}.fact-list>li>:deep(svg){color:#dd9259;font-size:.75rem;flex-shrink:0}.profile-numbers{display:grid;grid-template-columns:repeat(3,1fr);gap:.6rem;margin-top:1.3rem}.profile-numbers>div{display:flex;flex-direction:column;gap:.25rem}.profile-numbers strong{font-size:1.55rem;color:#f5dbc7;font-weight:600}.profile-numbers span{font-size:.59rem;color:#96877b}.team-history{display:flex;align-items:center;gap:.6rem;text-decoration:none;color:#c4b7ac;font-size:.75rem;padding:.6rem 0}.team-history>span{flex:1}.team-history>:deep(svg){color:#cf8b57}.profile-import>:deep(svg){color:#e49960}.profile-import h3{font-size:.9rem;margin:.8rem 0 .5rem}.profile-import p,.detail-note p{font-size:.73rem;color:#958b83;line-height:1.7}.profile-import>a,.detail-note>a{font-size:.72rem;color:#d08b58;text-decoration:none}.entity-motto{margin:.5rem 0 0;color:#bc8c66;font-size:.9rem;font-style:italic}.info-row{display:flex;gap:.85rem;margin-bottom:1.4rem}.info-row>:deep(svg){color:#b98962;font-size:.95rem;margin-top:.2rem}.info-row>div{min-width:0;overflow-wrap:anywhere;display:flex;flex-direction:column;gap:.25rem}.info-row small{font-size:.65rem;color:#8b7e74}.info-row strong{font-size:.8rem;font-weight:500;color:#d4c6ba;line-height:1.5}.info-row span{font-size:.7rem;color:#9b8a7b}.participation-notice{display:flex;gap:.5rem;align-items:center;padding:.7rem;border:1px solid #3e5944;background:#233328;color:#a8c6a9;border-radius:.5rem;font-size:.72rem;line-height:1.5;margin-bottom:1rem}.leave-button{margin-top:.4rem;font-size:.7rem}.closed-notice{font-size:.7rem;color:#94877b;line-height:1.7;margin:1rem 0 0}.closed-notice{padding:.7rem;text-align:center;border:1px solid #443b32;border-radius:.4rem}.participant-list{display:flex;flex-direction:column;gap:.8rem}.participant-row{border-top:1px solid #ffffff09;padding-top:.8rem}.participant-person{display:flex;align-items:center;gap:.7rem;text-decoration:none;color:#d1c7be}.participant-person strong{font-size:.8rem;font-weight:500;display:block}.participant-person small{font-size:.65rem;color:#8f8277;display:block;margin-top:.2rem}.participant-items{display:flex;flex-wrap:wrap;gap:.35rem;margin:.6rem 0 0 2.7rem}.participant-items>span{font-size:.65rem;color:#b8a18d;background:#29231f;padding:.25rem .45rem;border-radius:.3rem}.section-heading{display:flex;align-items:center;justify-content:space-between;gap:1rem;margin-bottom:1rem}.section-heading>h2{margin:0}.section-heading>span{color:#98897d;font-size:.7rem}.progress-caption{font-size:.7rem;color:#978578;margin-bottom:0}.personal-score{background:linear-gradient(140deg,#34251b,#211c18);border-color:#614026}.empty-inline{color:#8f8177;font-size:.8rem}.readers-button{display:flex;align-items:center;gap:.65rem;font:inherit;width:100%;color:#d3bcaa;background:#29211c;border:1px solid #44342a;border-radius:var(--control-radius);padding:.8rem;margin-bottom:1rem;cursor:pointer}.readers-button:hover{border-color:#98714f}.readers-button strong{font-size:1.35rem;color:#f5b888}.readers-button span{font-size:.72rem}.detail-note>:deep(svg){color:#8b715b}.detail-note p{margin:.7rem 0}.detail-panel .n-button{min-height:2.75rem}@media(max-width:58rem){.detail-columns{grid-template-columns:minmax(0,1fr) 16rem}.detail-panel{padding:1.15rem}}@media(max-width:45rem){.detail-columns{display:flex;flex-direction:column;align-items:stretch}.detail-main{display:contents}.detail-main>:first-child{order:-2}.detail-side{order:-1}.profile-title h1{font-size:1.6rem}.detail-note{display:none}.info-row{margin-bottom:1rem}.detail-side{gap:.8rem}.detail-main,.detail-columns{gap:.8rem}}
.attendance-comment{margin:.35rem 0;color:var(--text);font-size:.85rem;white-space:pre-wrap;overflow-wrap:anywhere}
.book-actions { display: flex; align-items: stretch; gap: .6rem }
.book-actions .readers-button { flex: 1; min-width: 0; margin: 0; gap: .45rem; padding: .65rem }
.book-actions .read-toggle { width: 3rem; height: auto; min-height: 3rem }
.detail-panel.personal-score{container-type:inline-size;padding:1rem;font-variant-numeric:tabular-nums}
.personal-heading{display:flex;align-items:baseline;justify-content:space-between;gap:.45rem}
.personal-heading h2{margin:0;flex:none;max-width:52%;font-size:.9rem;line-height:1.25}
.personal-heading strong{min-width:0;display:flex;flex-wrap:wrap;justify-content:flex-end;align-items:baseline;gap:.12rem .3rem;color:#ffb67e;font-size:1.4rem;line-height:1.2;text-align:right;overflow-wrap:anywhere}
.personal-heading small{font-size:.72rem;color:#dbaf8d;font-weight:500}
.recent-days{list-style:none;display:flex;gap:.25rem;overflow-x:auto;margin:.85rem 0 0;padding:.75rem 0 0;border-top:1px solid #ffffff14;scrollbar-width:thin}
.own-result{display:grid;flex:1 0 auto;gap:.25rem;text-align:center;white-space:nowrap}
.own-result time{font-size:clamp(.62rem,3.9cqi,.76rem);color:#c8ab95}
.own-result b{font-size:.84rem;color:#ffe1c9}
</style>

