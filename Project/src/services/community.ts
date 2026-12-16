import type { ApiResponse, Dashboard, Entity, LikeSummary, ListResponse, Resource, Statistics, Tag } from '@shared/contracts';
import { buildActivity, buildLikeSummary, buildResource, buildTag, CommunityEntity, EntityBuilder, object, UserModel } from '@/domain/builders';
import type { MemberDeletionPreview } from '@shared/member-deletion';
import { api, type Query } from './api';
import type { SavedChallengeDay } from '@/domain/challengeResults';

export const communityService = {
  async saveChallengeDay(id: string, day: SavedChallengeDay) {
    await api.put(`/challenges/${encodeURIComponent(id)}/results?view=day`, day);
    return day;
  },
  async list(resource: Resource | 'admin/users', query?: Query, signal?: AbortSignal): Promise<ListResponse<UserModel | CommunityEntity>> {
    const response = await api.get<ListResponse<unknown>>(`/${resource}`, query, signal);
    if (!Array.isArray(response.data)) throw new Error('Некорректный список в ответе сервера.');
    const meta = object(response.meta, 'meta');
    for (const key of ['page', 'limit', 'total', 'pages']) {
      if (typeof meta[key] !== 'number' || !Number.isFinite(meta[key]) || (meta[key] as number) < 0) throw new Error('Некорректная пагинация сервера.');
    }
    return { data: response.data.map(dto => buildResource(resource === 'admin/users' ? 'users' : resource, dto)), meta: response.meta };
  },
  async get(resource: Resource, id: string, signal?: AbortSignal): Promise<UserModel | CommunityEntity> {
    const response = await api.get<ApiResponse<unknown>>(`/${resource}/${encodeURIComponent(id)}`, {view: 'detail'}, signal);
    return buildResource(resource, response.data);
  },
  async deletionPreview(id: string, signal: AbortSignal) {
    const { data } = await api.get<ApiResponse<MemberDeletionPreview>>(`/admin/users/${encodeURIComponent(id)}/deletion-preview`, undefined, signal);
    if (!data?.revision || !data.removed || !data.retained) throw new Error('Не удалось проверить связанные записи.');
    return data;
  },
  remove(resource: Resource, id: string, revision?: string) {
    const query = revision ? '?revision=' + encodeURIComponent(revision) : '';
    return api.delete(`/${resource}/${encodeURIComponent(id)}${query}`);
  },
  async setFeedbackStatus(id: string, status: string): Promise<string> {
    const {data} = await api.patch<ApiResponse<{status: string}>>(`/feedback/${encodeURIComponent(id)}`, {status});
    return data.status;
  },
  async setEntityLike(entity: Pick<Entity, 'type' | 'id'>, liked: boolean): Promise<LikeSummary> {
    const {data} = await api.put<ApiResponse<LikeSummary>>(`/${entity.type}/${encodeURIComponent(entity.id)}/like`, {liked});
    return buildLikeSummary(data);
  },
  async tagUsage(signal?: AbortSignal) {
    const response = await api.get<ApiResponse<unknown[]>>('/tags', {usage:1}, signal);
    return response.data.map(row => {
      const count = object(row).count;
      return {...buildTag(row), count: typeof count === 'number' ? count : 0};
    });
  },
  async tags(signal?: AbortSignal): Promise<Tag[]> {
    const response = await api.get<ApiResponse<unknown[]>>('/tags', undefined, signal);
    return response.data.map(buildTag);
  },
  async dashboard(signal?: AbortSignal): Promise<Dashboard> {
    const response = await api.get<ApiResponse<Dashboard>>('/dashboard', {view:'cards'}, signal);
    const dto = response.data;
    return { ...dto, events: dto.events.map(v => new EntityBuilder().from(v).build()), challenges: dto.challenges.map(v => new EntityBuilder().from(v).build()), teams: dto.teams.map(v => new EntityBuilder().from(v).build()), activity: dto.activity.map(buildActivity) };
  },
  async stats(signal?: AbortSignal): Promise<Statistics> {
    const response = await api.get<ApiResponse<Statistics>>('/stats', undefined, signal);
    object(response.data, 'stats');
    return response.data;
  },
};
