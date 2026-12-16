import type { ApiResponse, User } from '@shared/contracts';
import { api } from './api';

interface ProfileOption { publicId: number; name: string; callsign?: string }
export interface ProfileChoice { allowNew: boolean; candidates: ProfileOption[] }
export interface TelegramClaim {
  id: string;
  reference: string;
  profile: ProfileOption & { username?: string };
  name: string;
  username?: string;
  until: string;
}
export type LoginStatus =
  | { status: 'pending' | 'expired' | 'rejected' | 'denied' | 'conflict' | 'declined' }
  | { status: 'approved'; user: User }
  | { status: 'choose'; choice: ProfileChoice }
  | { status: 'review'; reference: string };

export const telegramProfiles = {
  async status(id: string, signal: AbortSignal) {
    return (await api.get<ApiResponse<LoginStatus>>(`/auth/telegram/status/${encodeURIComponent(id)}`, undefined, signal)).data;
  },
  select(id: string, publicId: number | null) {
    return api.post(`/auth/telegram/profile/${encodeURIComponent(id)}`, { publicId });
  },
  async claims(signal: AbortSignal) {
    return (await api.get<ApiResponse<TelegramClaim[]>>('/admin/profile-claims', undefined, signal)).data;
  },
  decide(id: string, approve: boolean) {
    return api.post(`/admin/profile-claims/${encodeURIComponent(id)}`, { approve });
  },
};
