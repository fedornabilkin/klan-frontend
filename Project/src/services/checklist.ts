import { api } from '@/services/api';
export const units = { minutes: 'Минуты', count: 'Штуки', fact: 'Факт' };
export type Unit = keyof typeof units;
export interface ChecklistItem { id: string; name: string; unit: Unit; count: number; mine: boolean; priority: boolean; editable: boolean }
interface Month { items: ChecklistItem[]; marks: { item: string; date: string; value: number | boolean }[] }
export const checklist = {
  month: (month: string) => api.get<{data: Month}>('/checklist', {month}),
  save: (id: string, name: string, unit: Unit) => id ? api.put('/checklist/' + id, {name, unit}) : api.post('/checklist', {name, unit}),
  membership: (id: string, join: boolean) => {
    const path = '/checklist/' + id + '/membership';
    return join ? api.put(path, {}) : api.delete(path);
  },
  priority: (id: string, month: string, priority: boolean) =>
    api.put('/checklist/' + id + '/priority/' + month, { priority }),
  mark: (id: string, date: string, value: number | boolean | null) => api.put('/checklist/' + id + '/marks/' + date, {value}),
};
