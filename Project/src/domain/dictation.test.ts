import { describe, expect, it } from 'vitest';
import { appendDictation, createSpeechBuffer, finishSentence } from './dictation';

const part = (transcript: string, isFinal = true) => ({ 0: { transcript }, isFinal });
describe('dictation buffer', () => {
  it('only appends confirmed text, despite interim corrections, retractions and rewrites', () => {
    const b = createSpeechBuffer();
    b.update([part('Утром зарядка'), part('вечером приду', false)]);
    expect(b.confirmed).toBe('Утром зарядка');
    b.update([part('Утром зарядка'), part('приду вечером', false)], 1);
    expect(b.confirmed).toBe('Утром зарядка');
    b.update([part('Утром зарядка')], 1);
    expect(b.draft).toBe('Утром зарядка приду вечером');
    b.update([part('зарядка утром'), part('потом работа')], 1);
    expect(b.confirmed).toBe('Утром зарядка потом работа');
    b.update([part('потом работа'), part('зарядка утром')]);
    expect(b.confirmed).toBe('Утром зарядка потом работа');
    expect(b.pending).toBe(false);
  });

  it('handles progressively extended final results without repeated phrases', () => {
    const b = createSpeechBuffer();
    const results = ['Сегодня', 'сегодня бегал', 'Сегодня бегал в парке', 'Сегодня бегал в парке.'];
    for (let i = 0; i < results.length; i++) {
      b.update(results.slice(0, i+1).map(s => part(s)), i);
      expect(b.confirmed.toLowerCase()).toBe(results[i].toLowerCase());
    }
    b.update(results.map(s => part(s)));
    expect(b.confirmed).toBe('Сегодня бегал в парке.');
  });

  it('accepts a single new phrase without losing the previous one', () => {
    const b = createSpeechBuffer();
    b.update([part('Сначала тренировка')]);
    b.update([part('потом')]);
    b.update([part('потом отдых')]);
    b.update([part('потом отдых')]);
    expect(b.confirmed).toBe('Сначала тренировка потом отдых');
  });

  it('handles a fresh result list after several earlier confirmed phrases', () => {
    const b = createSpeechBuffer();
    b.update([part('Раз'), part('два')]);
    b.update([part('три')]);
    b.update([part('три'), part('четыре')], 1);
    expect(b.confirmed).toBe('Раз два три четыре');
  });

  it('keeps the most recent unfinished phrase as a fallback without exposing it live', () => {
    const b = createSpeechBuffer();
    b.update([part('Сего', false), part('Сегодня тренировка')]);
    expect(b.confirmed).toBe('');
    expect(b.draft).toBe('Сегодня тренировка');
    b.update([part('Сегодня бег', true)]);
    expect(b.draft).toBe('Сегодня бег');
    expect(b.pending).toBe(false);
  });

  it('keeps intentional repetition, separate sentences and punctuation', () => {
    const b = createSpeechBuffer();
    b.update(['Да да, это дом', 'домой пора.', 'Я бегу.', 'Я бегу быстро', '!'].map(s => part(s)));
    expect(b.confirmed).toBe('Да да, это дом домой пора. Я бегу. Я бегу быстро!');
  });

  it('does not expose a later result before an unresolved earlier one', () => {
    const b = createSpeechBuffer();
    b.update([part('Всё', false), part(' ,'), part('готово'), part('!')]);
    expect(b.confirmed).toBe('');
    expect(b.draft).toBe('Всё, готово!');
    b.update([part('Все'), part('пришли')]);
    expect(b.confirmed).toBe('Все пришли');
  });
});

describe('dictated sentences', () => {
  it.each(['', 'Готово.', 'Готово!', 'Готово?', 'Готово…', 'Готово...', '«Готово?»'])('preserves %s without an extra dot', value => {
    expect(finishSentence(value)).toBe(value);
  });

  it('handles a trailing comma, opening quotes and a numeric start', () => {
    expect(finishSentence('Я вернулся, ')).toBe('Я вернулся.');
    expect(appendDictation('Я вернулся.', '«ещё раз»')).toBe('Я вернулся. «Ещё раз»');
    expect(appendDictation('Сколько?', '5 минут')).toBe('Сколько? 5 минут');
  });
});
