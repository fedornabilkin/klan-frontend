<script setup lang="ts">
import { computed } from 'vue';
import { RouterLink } from 'vue-router';
import type { UserIdentity } from '@shared/contracts';
import { userPath } from '@shared/user-links';
import { displayProfileName } from '@/domain/profile-identity';
import { userPresence } from '@/services/realtime';
import Avatar from './Avatar.vue';
import Icon from './Icon.vue';

const props = withDefaults(defineProps<{
  user: UserIdentity & { activeTeams?: readonly unknown[] };
  size?: 'sm' | 'md' | 'lg';
  embedded?: boolean;
  compact?: boolean;
}>(), { size: 'sm' });
const inTeam = computed(() => props.user.hasActiveTeam ?? !!props.user.activeTeams?.length);
const presence = computed(() => userPresence(props.user.id));
const presenceLabels = { online: 'Онлайн', offline: 'Офлайн', unknown: 'Статус подключения неизвестен' };
const teamLabel = computed(() => props.user.isTeamLeader ? 'Капитан или заместитель в активной команде' : 'В активной команде');
const statusHint = computed(() => [inTeam.value && teamLabel.value, presenceLabels[presence.value]].filter(Boolean).join(' · '));
const name = computed(() => displayProfileName(props.user));
</script>

<template>
  <component :is="embedded ? 'span' : RouterLink" :data-tooltip="embedded ? undefined : statusHint" class="user-avatar" :class="{ compact }" :to="embedded ? undefined : userPath(user)">
    <span class="user-avatar-picture" :class="'picture-' + size">
      <Avatar :user="user" :size="size" />
      <span v-if="inTeam" class="user-avatar-team" :class="{ leader: user.isTeamLeader }" role="img" :aria-label="teamLabel"
        :data-tooltip="teamLabel" data-tooltip-detail><Icon name="users" /></span>
      <span class="user-avatar-presence" :class="presence" role="img"
        :aria-label="presenceLabels[presence]" :data-tooltip="presenceLabels[presence]" data-tooltip-detail />
    </span>
    <span class="user-avatar-copy">
      <span class="user-avatar-name">{{ name }}</span>
      <span v-if="user.callsign" class="user-avatar-callsign">{{ user.callsign }}</span>
      <slot />
    </span>
  </component>
</template>

<style scoped>
.user-avatar{display:inline-flex;align-items:center;gap:.65rem;min-width:0;max-width:100%;color:inherit;text-decoration:none;vertical-align:middle}
a.user-avatar:hover .user-avatar-name{color:var(--accent)}
.user-avatar-copy{display:flex;flex-direction:column;min-width:0;gap:.12rem;line-height:1.35;text-align:start}
.user-avatar-name{font-weight:700;overflow-wrap:anywhere}
.user-avatar-picture{position:relative;display:inline-flex;flex:none;--team-size:.83rem;--dot-size:.52rem}
.picture-md{--team-size:.98rem;--dot-size:.62rem}.picture-lg{--team-size:1.3rem;--dot-size:.82rem}
.user-avatar-team,.user-avatar-presence{position:absolute;box-sizing:border-box;border-radius:50%;box-shadow:0 0 0 1.5px var(--surface,#191b19)}
.user-avatar-team{top:9%;left:9%;transform:translate(-50%,-50%);width:var(--team-size);height:var(--team-size);display:grid;place-items:center;background:#3c2c20;color:#ffb575}
.user-avatar-team :deep(svg){width:65%;height:65%}
.user-avatar-team.leader{min-width:.88rem;min-height:.88rem}
.user-avatar-team.leader :deep(svg){transform:translateY(-13%)}
.user-avatar-team.leader::after{content:'';position:absolute;bottom:2%;left:50%;transform:translateX(-50%);width:clamp(4px,.24em,5px);height:clamp(4px,.24em,5px);border-radius:50%;background:var(--accent);box-shadow:0 0 0 1px #382b21}
.user-avatar-presence{right:10%;bottom:10%;transform:translate(50%,50%);width:var(--dot-size);height:var(--dot-size);background:#838784}
.user-avatar-presence.online{background:#77d79a}.user-avatar-presence.unknown{background:#242724;border:1.5px solid #939992}
.user-avatar-callsign{font-size:.78em;color:#b5ada5;font-weight:500;overflow-wrap:anywhere}
.user-avatar.compact{gap:.4rem;font-size:.74rem}
.compact .user-avatar-picture{--team-size:.68rem;--dot-size:.43rem}
.compact :deep(.avatar){width:1.75rem;height:1.75rem;font-size:.6rem}
.compact .user-avatar-copy{line-height:1.25}
.compact .user-avatar-name{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;overflow-wrap:normal}
.compact .user-avatar-copy:has(.user-avatar-callsign) .user-avatar-name,.compact .user-avatar-callsign{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
</style>
