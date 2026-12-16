import { challengeStandings } from './challengeStandings';
import { describe, expect, it } from 'vitest';
import type { ChallengeResult, Entity, User } from '@shared/contracts';
import { challengePeriodLabel, challengeCalendar, challengeCalendarPage, recentChallengeDays, challengeTeamOptions, challengeResultMatcher, paginateChallengeResults, resultPeriod } from './challengeResults';

const user = (id: string, name = 'Иван Петров'): User => ({
  id, name, publicId: Number(id.slice(1)), role: 'member', bio: '', initials: 'ИП', color: '#abc',
  location: { city: '', country: '', lat: null, lng: null }, tags: [], facts: [], interests: [], achievements: [],
  stats: { events: 0, challenges: 0, books: 0 }, joinedAt: '2026-01-01',
});
const first = user('u1'), namesake = user('u2'), third = user('u3', 'Алексей Соколов');
const north = { id: 'north', title: 'Север' }, south = { id: 'south', title: 'Юг' };
const rows: ChallengeResult[] = [
  { user: first, date: '2026-10-01', value: 0, team: north },
  { user: first, date: '2026-10-02', value: 18, team: north },
  { user: namesake, date: '2026-10-02', value: 12, team: north },
  { user: first, date: '2026-10-03', value: 20, team: south },
  { user: third, date: '2026-10-03', value: 7 },
];

describe('challenge calendar', () => {
  it('allows editing only between the start and finish instants and through today in the challenge calendar', () => {
    const challenge = {status:'active', schedule:{start:'2026-11-01T09:00:00Z',end:'2026-11-30T18:00:00Z'}};
    expect(resultPeriod(challenge,new Date('2026-11-01T08:59:59Z')).open).toBe(false);
    expect(resultPeriod(challenge,new Date('2026-11-02T00:30:00+03:00'))).toMatchObject({open:true,first:'2026-11-01',last:'2026-11-02'});
    expect(resultPeriod(challenge,new Date(challenge.schedule.end)).open).toBe(false);
    expect(resultPeriod({...challenge,status:'archived'},new Date(challenge.schedule.start)).open).toBe(false);
  });
  it('does not open December 2 for a legacy challenge beginning at midnight on December 3 in Moscow', () => {
    const schedule = { start:'2026-12-02T21:00:00.000Z', end:'2026-12-30T20:59:00Z' };
    expect(resultPeriod({status:'active',schedule}, new Date(schedule.start))).toMatchObject({
      open:true, first:'2026-12-03', last:'2026-12-03', today:'2026-12-03'
    });
    expect(challengePeriodLabel(schedule)).toBe('3 декабря — 30 декабря');
  });
  it('uses the organizer’s calendar at month boundaries and across daylight saving changes', () => {
    const schedule = {start:'2026-02-28T15:00:00Z',end:'2026-03-31T14:59:00Z',timeZone:'Asia/Tokyo'};
    const calendar = challengeCalendar({participants:[],schedule},'2026-03-01');
    expect(calendar.days[0]).toBe('2026-03-01');
    expect(calendar.days.at(-1)).toBe('2026-03-31');
    const berlin = {status:'active',schedule:{...schedule,timeZone:'Europe/Berlin'}};
    expect(resultPeriod(berlin,new Date('2026-03-28T22:30:00Z')).today).toBe('2026-03-28');
    expect(resultPeriod(berlin,new Date('2026-03-29T22:30:00Z')).today).toBe('2026-03-30');
  });
  it('retains zeros, missing days, former participants and distinct people with the same name', () => {
    const entity = { participants: [{ user: first }, { user: namesake }, { user: user('u4') }], results: [...rows, { ...rows[1]!, value: 3 }] };
    const matrix = challengeCalendar(entity, '2026-11-20');
    expect(matrix.months.map(month => [month.key, month.count])).toEqual([['2026-10', 31]]);
    expect(matrix.rows.map(r => [r.user.id,r.score])).toEqual([['u1',41], ['u2',12], ['u3',7], ['u4',0]]);
    expect(matrix.rows[0]!.values.get('2026-10-01')).toBe(0);
    expect(matrix.rows[0]!.values.get('2026-10-02')).toBe(21);
    expect(matrix.rows[1]!.values.has('2026-10-01')).toBe(false);
    expect(matrix.rows[3]!.values.size).toBe(0);
    expect(matrix.total).toBe(60);
  });
  it('sums completed attendance marks and distances, keeping zeros and excluding pending entries', () => {
    const entity = {participants:[{user:first},{user:third}], results:[1, 0, 1].map((value,i) =>
      ({user:first, date:'2026-12-0'+(i+1), value})), pendingResults:[{user:third, value:1}]};
    const matrix = challengeCalendar(entity,'2026-12-03');
    expect(matrix.rows.map(r => r.score)).toEqual([2,0]);
    expect(matrix.count).toBe(3);
    const distance = challengeCalendar({participants:[], results:[{...rows[0]!,value:1.75},{...rows[1]!,value:3.5}]},'2026-10-01');
    expect(distance.rows[0]!.score).toBe(5.25);
  });
  it('keeps the first page in score order and pins my row elsewhere without dropping anyone', () => {
    const results = Array.from({length:52}, (_,i) => ({user:user('u'+(i+1)),date:'2026-10-01',value:52-i}));
    const ranked = challengeCalendar({participants:[], results:results.reverse()},'2026-10-01').rows;
    const ranks = (page:number, id?:string) => challengeCalendarPage(ranked,page,25,id).map(r => r.rank);
    const top = Array.from({length:25},(_,i) => i+1);
    expect(ranks(1,'u25')).toEqual(top);
    expect(ranks(1,'u26')).toEqual([26,...top]);
    expect(ranks(2,'u30')).toEqual([30,26,27,28,29,...top.slice(5).map(n => n+25)]);
    expect(ranks(3,'u52')).toEqual([52,51]);
    expect(ranks(3,'u8')).toEqual([8,51,52]);
    expect(ranks(3,'filtered-out')).toEqual([51,52]);
    expect(ranks(3)).toEqual([51,52]);
    expect(ranked.map(r => r.score)).toEqual(results.map(r => r.value).reverse());
  });
  it('shows seven distinct recent days, including zeros, with month numbers across a year boundary', () => {
    const results = ['2025-12-25','2025-12-26','2026-01-01','2025-12-27','2025-12-28','2025-12-29','2025-12-30','2025-12-31']
      .map(date => ({user:first,date,value:date === '2026-01-01' ? 0 : 4}));
    results.push({user:first,date:'2025-12-31',value:3},{user:third,date:'2026-01-02',value:100});
    const recent = recentChallengeDays(results,first.id);
    expect(recent.map(r => r.label)).toEqual(['01.01','31.12','30.12','29.12','28.12','27.12','26.12']);
    expect(recent.slice(0,2).map(r => r.value)).toEqual([0,7]);
    expect(recentChallengeDays(undefined,first.id)).toEqual([]);
  });
  it('combines plain text and historical scoring team before counting and grouping by day', () => {
    const person = { ...first, name: 'Фёдор Петров', callsign: 'Маяк', username: 'petrov_f' };
    const participants = [{ user: person, team: south }, { user: third, team: south }];
    const results = [{ user: person, team: north, date: '2026-01-30', value: 0 },
      { user: person, team: south, date: '2026-02-01', value: 5 },
      { user: person, date: '2026-02-02', value: 12 }];
    const pending = { user: third, team: { id: 'old', title: 'Архив' }, value: 7, reason: '', sourceCell: 'A1' };
    expect(challengeTeamOptions({ participants, results, pendingResults: [pending] }).map(t => t.value)).toEqual(['old','north','south','']);
    for (const query of ['маяк','ФЕДОР','Петров Фёдор','@petrov']) {
      const selection = challengeCalendar({ participants, results }, '2026-02-10', challengeResultMatcher('north', query));
      expect(selection.count).toBe(1);
      expect(selection.rows[0]?.score).toBe(0);
      expect(selection.total).toBe(0);
      expect(selection.rows.map(r => r.user.id)).toEqual([person.id]);
      expect([...selection.rows[0]!.values]).toEqual([['2026-01-30', 0]]);
      expect(selection.months.map(m => m.key)).toEqual(['2026-01','2026-02']);
    }
    expect(challengeCalendar({ participants, results }, '2026-02-10', challengeResultMatcher('', 'маяк')).total).toBe(12);
    expect(challengeResultMatcher('old','Соколов')(pending)).toBe(true);
    expect(challengeResultMatcher('south','Соколов')(pending)).toBe(false);
    expect(challengeCalendar({ participants, results }, '2026-02-10', challengeResultMatcher('south','нет такого')).rows).toEqual([]);
  });
  it('includes full consecutive calendar months, including empty months and leap day', () => {
    const schedule = { start: '2023-12-28T10:00:00Z', end: '2024-03-03T10:00:00Z' };
    const matrix = challengeCalendar({ participants: [], schedule }, '2026-11-20');
    expect(matrix.months.map(month => month.count)).toEqual([31,31,29,31]);
    expect(matrix.days).toContain('2024-02-29');
    expect(matrix.days.at(0)).toBe('2023-12-01');
    expect(matrix.days.at(-1)).toBe('2024-03-31');
    expect(challengeCalendar({ participants: [] }, '2026-02-12').days).toHaveLength(28);
  });
  it('paginates undated results separately and keeps their full total', () => {
    const rows = Array.from({ length: 50 }, () => ({ value: 3 }));
    expect(paginateChallengeResults(rows, 9)).toMatchObject({page:2, value:150, first:26, last:50});
  });
});

it('ranks every team including zero scores and bases goals only on distinct enrolled members', () => {
  const empty = {id:'empty',title:'Команда без участников'};
  const entity: Entity = {id:'c',type:'challenges',title:'C',description:'',category:'count',status:'active',tags:[],createdAt:'',
    challengeTeams:[empty,south,north],goal:{target:1000,unit:'раз',scope:'participant'},
    participants:[{user:first,team:north},{user:namesake,team:north},{user:third},{user:first,team:north}],results:rows,
    pendingResults:[{user:first,team:north,value:999,sourceCell:'K1',reason:'Нет даты'}]};
  const s = challengeStandings(entity);
  expect(s.target).toBe(3000);
  expect(s.score).toBe(57);
  expect(s.teams.map(r=>[r.team.id,r.score,r.target])).toEqual([['north',30,2000],['south',20,0],['empty',0,0]]);
  expect(s.people.map(r=>[r.user.id,r.score])).toEqual([['u1',38],['u2',12],['u3',7]]);
  expect(challengeStandings({...entity,participants:[],results:[]}).target).toBe(0);
});
