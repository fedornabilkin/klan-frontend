import { compareChallengePeople } from './challengeStandings';
import { challengeDay } from '@shared/challenge-dates';
import type { Entity, Participation, User } from '@shared/contracts';

const monthLabel = new Intl.DateTimeFormat('ru-RU', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const names = new Intl.Collator('ru', { numeric: true });
const dayMs = 86_400_000;

type ChallengeEntry = Pick<Participation, 'user' | 'team'>;

export function challengePeriodLabel(schedule: NonNullable<Entity['schedule']>, month: 'short' | 'long' = 'long') {
  const format = new Intl.DateTimeFormat('ru-RU', { day:'numeric', month, timeZone:'UTC' });
  return [schedule.start, schedule.end].map(value => {
    const day = challengeDay(value, schedule.timeZone);
    return day ? format.format(new Date(day)) : '';
  }).join(' — ');
}

export function resultPeriod(entity: Pick<Entity, 'schedule' | 'status'> | undefined, now: Date) {
  const schedule = entity?.schedule;
  const today = challengeDay(now, schedule?.timeZone);
  const first = schedule ? challengeDay(schedule.start, schedule.timeZone) : '';
  const end = schedule ? challengeDay(schedule.end, schedule.timeZone) : '';
  const started = !!schedule && Date.parse(schedule.start) <= now.getTime();
  const finished = !!schedule && !(Date.parse(schedule.end) > now.getTime());
  const open = !!entity && !!schedule && started && !finished
    && !['completed','archived','closed','draft'].includes(entity.status);
  return {first, last:end < today ? end : today, today, started, finished, open};
}

export function resultInputLimits(category: string) {
  return {min:0, max:category === 'attendance' ? 1 : 1e7, step:category === 'distance' ? 0.01 : 1};
}

export interface SavedChallengeDay { date: string; value: number }

// Older imports may split the same day between several scoring teams.
function addDay(values: Map<string, number>, result: SavedChallengeDay) {
  values.set(result.date, (values.get(result.date) ?? 0) + result.value);
}

export function recentChallengeDays(results: Entity['results'], userId: string) {
  const values = new Map<string, number>();
  for (const result of results ?? []) {
    if (result.user.id === userId) addDay(values, result);
  }
  return [...values].sort(([a],[b]) => b.localeCompare(a)).slice(0,7)
    .map(([date, value]) => ({date, value, label: date.slice(8,10) + '.' + date.slice(5,7)}));
}

export function challengeTeamOptions(entity: Pick<Entity, 'participants' | 'results' | 'pendingResults'>) {
  const teams = new Map<string, string>();
  let hasSolo = false;
  for (const entries of [entity.participants, entity.results ?? [], entity.pendingResults ?? []]) {
    for (const { team } of entries) {
      if (team) teams.set(team.id, team.title);
      else hasSolo = true;
    }
  }
  const options = [...teams].map(([value, label]) => ({ value, label })).sort((a, b) => names.compare(a.label, b.label));
  if (hasSolo) options.push({ value: '', label: 'Без команды' });
  return options;
}

function fold(text: string) {
  return text.normalize('NFKC').toLocaleLowerCase('ru').replace(/ё/g, 'е');
}

export function challengeResultMatcher(teamId: string | null, query: string) {
  const words = fold(query.trim()).split(/\s+/).filter(Boolean);
  const people = new WeakMap<User, boolean>();
  return ({ user, team }: ChallengeEntry) => {
    if (teamId !== null && (team?.id ?? '') !== teamId) return false;
    if (!words.length) return true;
    const cached = people.get(user);
    if (cached !== undefined) return cached;
    const text = fold([user.name, user.firstName, user.lastName, user.callsign,
      user.username && '@' + user.username.replace(/^@/, '')].filter(Boolean).join(' '));
    const matches = words.every(word => text.includes(word));
    people.set(user, matches);
    return matches;
  };
}

export function challengeCalendar(entity: Pick<Entity, 'schedule' | 'participants' | 'results'>, today: string,
  matches: (row: ChallengeEntry) => boolean = () => true) {
  const rows = new Map<string, { user: User; score: number; values: Map<string, number> }>();
  const results = entity.results ?? [];
  let first = '', last = '', total = 0, count = 0;
  function includeDate(value?: string) {
    const date = value?.slice(0, 10);
    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
    if (!first || date < first) first = date;
    if (date > last) last = date;
  }
  function rowFor(user: User) {
    let row = rows.get(user.id);
    if (!row) {
      row = { user, score: 0, values: new Map<string, number>() };
      rows.set(user.id, row);
    }
    return row;
  }
  if (entity.schedule) {
    includeDate(challengeDay(entity.schedule.start, entity.schedule.timeZone));
    includeDate(challengeDay(entity.schedule.end, entity.schedule.timeZone));
  }
  for (const participant of entity.participants) {
    if (matches(participant)) rowFor(participant.user);
  }
  for (const result of results) {
    includeDate(result.date);
    if (!matches(result)) continue;
    count++;
    const row = rowFor(result.user);
    row.score += result.value;
    addDay(row.values, result);
    total += result.value;
  }
  if (!first) includeDate(today);
  const start = Date.parse(first.slice(0, 7) + '-01T00:00:00Z');
  const end = new Date(last.slice(0, 7) + '-01T00:00:00Z');
  end.setUTCMonth(end.getUTCMonth() + 1);
  const days: string[] = [], months: { key: string; label: string; count: number }[] = [];
  for (let time = start; time < end.getTime(); time += dayMs) {
    const date = new Date(time), iso = date.toISOString().slice(0, 10);
    if (date.getUTCDate() === 1) months.push({ key: iso.slice(0, 7), label: monthLabel.format(date), count: 0 });
    months[months.length - 1]!.count++;
    days.push(iso);
  }
  return { days, months, total, count,
    rows: [...rows.values()].sort(compareChallengePeople).map((row, i) => ({...row, rank:i+1})) };
}

// Keep page boundaries stable. An extra personal row must never displace another participant.
export function challengeCalendarPage(rows: ReturnType<typeof challengeCalendar>['rows'], page: number,
  size: number, currentUser?: string) {
  const start = (page - 1) * size;
  const visible = rows.slice(start, start + size);
  const own = currentUser && rows.find(row => row.user.id === currentUser);
  if (!own || (page === 1 && own.rank <= size)) return visible;
  return [own, ...visible.filter(row => row !== own)];
}

/** Totals cover every row, even when only one page is rendered. */
export function paginateChallengeResults<T extends { value: number }>(results: readonly T[], requestedPage: number, size = 25) {
  const pageSize = Number.isSafeInteger(size) && size > 0 ? size : 25;
  const total = results.length;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(pages, Math.max(1, Number.isSafeInteger(requestedPage) ? requestedPage : 1));
  const offset = (page - 1) * pageSize;
  return {
    rows: results.slice(offset, offset + pageSize), page, pages, total,
    value: results.reduce((sum, result) => sum + result.value, 0),
    first: total ? offset + 1 : 0,
    last: Math.min(total, offset + pageSize),
  };
}
