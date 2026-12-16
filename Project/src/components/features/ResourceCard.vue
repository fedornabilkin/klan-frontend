<script setup lang="ts">
import { computed } from 'vue';
import { RouterLink } from 'vue-router';
import { userPath } from '@shared/user-links';
import type { Entity, Resource, User } from '@shared/contracts';
import UserAvatar from '@/components/ui/UserAvatar.vue';
import Icon from '@/components/ui/Icon.vue';
import ChallengeMetric from '@/components/ui/ChallengeMetric.vue';
import EntityLikeButton from './EntityLikeButton.vue';
import TeamTags from './TeamTags.vue';
import StatusBadge from '@/components/ui/StatusBadge.vue';
import { categoryLabels, dateLabel, resourceMeta } from './resourceMeta';
import { challengePeriodLabel } from '@/domain/challengeResults';
import { rankMemberTags } from '@/domain/tagPopularity';
const props = defineProps<{ item: User | Entity; resource: Resource; tagCounts?: ReadonlyMap<string, number> }>();
const user = computed(() => props.item as User);
const entity = computed(() => props.item as Entity);
const path = computed(() => props.resource === 'users' ? userPath(user.value) : `/${props.resource}/${props.item.publicId ?? props.item.id}`);
const standalone = computed(() => props.resource === 'teams' || !!entity.value.likes);
const title = computed(() => props.resource === 'users' ? user.value.name : entity.value.title);
const memberTags = computed(() => rankMemberTags(user.value.tags, props.tagCounts ?? new Map()));
const remainingTags = computed(() => memberTags.value.slice(3));
</script>

<template lang="pug">
component.resource-card(:is="standalone ? 'article' : RouterLink" v-bind="standalone ? {} : {to: path}" :class="{ 'resource-card--person': resource === 'users', 'resource-card--book': resource === 'books' }")
  template(v-if="resource === 'users'")
    .person-heading
      h3
        UserAvatar(:user="user" size="md" embedded)
      span.person-role(v-if="user.role === 'admin'") Администратор
    p.card-location
      Icon(name="location-dot")
      | {{ [user.location.city, user.location.country].filter(value => value.trim()).join(', ') || 'Город не указан' }}
    p.card-description(v-if="user.bio.trim()") {{ user.bio }}
    .card-tags
      span(v-for="tag in memberTags.slice(0, 3)" :key="tag.id") {{ tag.name }}
      span.more-tags(v-if="remainingTags.length" tabindex="0" data-tooltip-detail :data-tooltip="remainingTags.map(tag => tag.name).join(', ')" :aria-label="`Ещё ${remainingTags.length} тегов: ${remainingTags.map(tag => tag.name).join(', ')}`") +{{ remainingTags.length }}
    .person-bottom
      span {{ user.stats.events }} мероприятий
      span.member-tag-count Тегов: {{ memberTags.length }}
      Icon(name="arrow-up-right-from-square")
  .card-body.team-card(v-else-if="resource === 'teams'")
    h3
      RouterLink.card-title-link(:to="path") {{ title }}
    p.card-description(v-if="entity.description") {{ entity.description }}
    TeamTags(v-if="entity.tags.length" :tags="entity.tags")
    span.team-card-count Участников: {{ entity.participantCount ?? entity.participants.length }}
  template(v-else)
    .card-body
      .card-topline(v-if="resource !== 'books'")
        span(v-if="['events', 'challenges'].includes(resource)")
          Icon(:name="resourceMeta[resource].icon")
          |  {{ categoryLabels[entity.category] || entity.category || resourceMeta[resource].singular }}
        span(v-else) {{ categoryLabels[entity.category] || entity.category || dateLabel(entity.createdAt) }}
        StatusBadge(:status="entity.status")
      .card-date(v-if="entity.schedule")
        Icon(name="calendar")
        span {{ resource === 'challenges' ? challengePeriodLabel(entity.schedule) : dateLabel(entity.schedule.start) }}
      h3(v-if="entity.likes")
        RouterLink.card-title-link(:to="path") {{ title }}
      h3(v-else) {{ title }}
      p.card-date(v-if="resource === 'books' && entity.bookAuthor") {{ entity.bookAuthor }}
      p.card-description {{ entity.description }}
      .card-tags(v-if="entity.tags.length")
        span(v-for="tag in entity.tags.slice(0, 3)" :key="tag.id") {{ tag.name }}
      .card-footer
        .card-challenge-metrics(v-if="resource === 'challenges'")
          ChallengeMetric(v-if="entity.goal" icon="bullseye" label="Цель на участника" :value="entity.goal.target" :unit="entity.goal.unit")
          ChallengeMetric(v-if="entity.teamCount != null" icon="people-group" label="Участвующих команд" :value="entity.teamCount")
          ChallengeMetric(icon="user" label="Участников" :value="entity.participantCount ?? entity.participants.length")
        span(v-else-if="entity.location")
          Icon(name="location-dot")
          | {{ entity.location.city }}
        span(v-else-if="resource === 'books'")
          Icon(name="book-open")
          | Прочитали {{ entity.readerCount ?? entity.readers?.length ?? 0 }}
        span(v-else-if="resource !== 'events'") {{ dateLabel(entity.createdAt) }}
        EntityLikeButton(v-if="entity.likes" :entity="entity" :summary="entity.likes")
        Icon(v-else name="arrow-right")
</template>

<style scoped>
article.resource-card{position:relative}
.card-title-link{color:inherit;text-decoration:none}
.card-title-link::after{content:'';position:absolute;inset:0}
.card-footer :deep(.entity-like){z-index:1}
.card-challenge-metrics{display:flex;align-items:center;flex-wrap:wrap;gap:.4rem .95rem}
.team-card.card-body{padding:1rem 1.15rem}.team-card .card-description{margin-bottom:.6rem}.team-card .team-tags{margin:0 0 .75rem;pointer-events:none}.team-card-count{margin-top:auto;color:#aaa4a1;font-size:.76rem}
.person-heading{gap:.6rem;flex-wrap:wrap}.person-heading h3{margin:0;min-width:0}
.resource-card{display:flex;flex-direction:column;min-width:0;overflow:hidden;border:1px solid var(--border,#2b2b2c);border-radius:var(--radius);background:var(--surface);color:inherit;text-decoration:none;transition:transform .2s,border-color .2s,box-shadow .2s}.resource-card:hover{transform:translateY(-.2rem);border-color:#80613f;box-shadow:0 .75rem 2rem #0003}.resource-card--person{padding:1.4rem}.person-heading{display:flex;align-items:center;justify-content:space-between;margin-bottom:1.15rem}.person-role{font-size:.65rem;text-transform:uppercase;letter-spacing:.06em;color:#ff964d;padding:.25rem .45rem;border:1px solid #664328;border-radius:.3rem}.resource-card h3{font-size:1.1rem;line-height:1.4;letter-spacing:-.02em;margin:0 0 .55rem;font-weight:700}.card-location,.card-date{display:flex;align-items:center;gap:.5rem;font-size:.75rem;color:var(--muted);margin:0 0 1rem}.card-description{font-size:.84rem;color:var(--muted);line-height:1.65;margin:0 0 1rem;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}.card-tags{display:flex;gap:.35rem;flex-wrap:wrap;margin-top:auto;margin-bottom:1.2rem}.card-tags span{padding:.22rem .5rem;border-radius:var(--control-radius);background:#282626;color:#c2b9b4;font-size:.66rem}.person-bottom,.card-footer{display:flex;justify-content:space-between;align-items:center;gap:.5rem;border-top:1px solid #ffffff0c;padding-top:.9rem;color:#aaa4a1;font-size:.72rem}.person-bottom>:last-child,.card-footer>:last-child{color:#f28538}.card-body{padding:1.2rem;display:flex;flex-direction:column;flex:1}.card-footer{margin-top:auto}.card-footer>span{display:flex;align-items:center;gap:.4rem}.card-topline{display:flex;align-items:center;justify-content:space-between;gap:.5rem;margin-bottom:1rem;font-size:.77rem;color:#b5aaa2}.card-date{font-size:.77rem;margin-bottom:.6rem;color:#cf9a70}
.card-topline { flex-wrap: wrap; color: var(--accent) }
.card-body, .resource-card--person { overflow-wrap: anywhere }
.card-tags span { border-radius:var(--control-radius); background: var(--surface-raised); color: var(--muted); font-size: .74rem }
@media (max-width: 40rem) {
  .card-body, .resource-card--person { padding: 1rem }
}
</style>
