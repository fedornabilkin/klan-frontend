import { describe, expect, it } from 'vitest';
import { readSpeech } from './dictation';

const part = (transcript: string, isFinal = true) => ({ 0: { transcript }, isFinal });
describe('dictation snapshots', () => {
  it('collapses progressively extended hypotheses and duplicate final results', () => {
    const results = ['Сегодня', 'сегодня бегал', 'Сегодня бегал в парке', 'Сегодня бегал в парке.'];
    expect(readSpeech(results.map(s => part(s)))).toEqual({ phrase: 'Сегодня бегал в парке.', interim: false });
  });

  it('replaces an incomplete interim word when the browser appends its completion', () => {
    expect(readSpeech([part('Сего', false), part('Сегодня тренировка')]).phrase).toBe('Сегодня тренировка');
  });

  it('keeps earlier phrases when only the last one is revised', () => {
    const results = [part('Утром зарядка'), part('потом'), part(' потом  работа', false)];
    expect(readSpeech(results)).toEqual({ phrase: 'Утром зарядка потом работа', interim: true });
    expect(readSpeech([...results, part('Утром зарядка, потом работа.')]).phrase).toBe('Утром зарядка, потом работа.');
  });

  it('keeps intentional repetition inside speech and separate sentences', () => {
    expect(readSpeech([part('Да да, это дом'), part('домой пора')]).phrase).toBe('Да да, это дом домой пора');
    expect(readSpeech([part('Я бегу.'), part('Я бегу быстро.')]).phrase).toBe('Я бегу. Я бегу быстро.');
  });

  it('keeps the original order and does not add a space before punctuation', () => {
    const results = [part('Всё', false), part(' ,'), part('готово'), part('!')];
    expect(readSpeech(results).phrase).toBe('Всё, готово!');
  });
});
