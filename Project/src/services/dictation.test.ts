import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useDictation } from './dictation';

const unmount = vi.hoisted(() => ({ run: () => {} }));
vi.mock('vue', async importOriginal => ({
  ...await importOriginal<typeof import('vue')>(),
  onBeforeUnmount: (callback: () => void) => { unmount.run = callback; },
}));

let mic: FakeRecognition;
class FakeRecognition {
  onresult!: (event: { resultIndex: number; results: unknown[] }) => void;
  onerror!: (event: { error: string }) => void;
  onend!: () => void;
  start() { mic = this; }
  stop() {}
  abort = vi.fn();
  say(...phrases: [string, boolean][]) {
    this.onresult({ resultIndex: 0, results: phrases.map(([transcript, isFinal]) => ({ 0: { transcript }, isFinal })) });
  }
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('document', Object.assign(new EventTarget(), { hidden: false }));
  vi.stubGlobal('window', Object.assign(new EventTarget(), { webkitSpeechRecognition: FakeRecognition, setTimeout, clearTimeout }));
});
afterEach(() => {
  unmount.run();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('voice note draft', () => {
  it('punctuates a manual stop and capitalizes the next utterance as soon as it appears', () => {
    const d = useDictation();
    d.toggle();
    mic.say(['утром была тренировка', true]);
    d.toggle();
    mic.onend();
    expect(d.text.value).toBe('Утром была тренировка.');
    d.toggle();
    mic.say(['вечером', true]);
    expect(d.text.value).toBe('Утром была тренировка. Вечером');
    d.toggle();
    mic.say(['вечером', true], ['гулял', true]);
    mic.onend();
    expect(d.text.value).toBe('Утром была тренировка. Вечером гулял.');
  });

  it('ends a sentence when the user stops between automatic restarts', () => {
    const d = useDictation();
    d.toggle();
    mic.say(['отлично!', true]);
    mic.onend();
    d.toggle();
    expect(d.text.value).toBe('Отлично!');
    d.toggle();
    mic.say(['продолжим', false]);
    mic.onend();
    d.toggle();
    expect(d.text.value).toBe('Отлично! Продолжим.');
  });

  it('withholds interim words and accepts a correction during stop', () => {
    const d = useDictation();
    d.toggle();
    mic.say(['Утром', true], ['забег', false]);
    expect(d.text.value).toBe('Утром');
    expect(d.pending.value).toBe(true);
    d.toggle();
    mic.say(['Утром', true], ['зарядка', true]);
    mic.onend();
    expect(d.text.value).toBe('Утром зарядка.');
    expect(d.error.value).toBe('');
    expect(d.listening.value).toBe(false);
  });

  it('retains the last preview when the browser retracts it on stop without a final phrase', () => {
    const d = useDictation();
    d.toggle();
    mic.say(['Утром', true], ['зарядка', false]);
    d.toggle();
    mic.onresult({ resultIndex: 1, results: [{ 0: { transcript: 'Утром' }, isFinal: true }] });
    mic.onend();
    expect(d.text.value).toBe('Утром зарядка.');
    expect(d.error.value).toContain('Проверьте');
  });

  it('keeps unsaved speech on a network error and ignores late events across restarts', () => {
    const d = useDictation();
    d.toggle();
    const old = mic;
    old.say(['Бег', false]);
    old.onerror({ error: 'network' });
    expect(d.text.value).toBe('Бег');
    expect(d.error.value).toContain('интернет');
    d.toggle();
    mic.say(['Бег', true]);
    old.say(['устаревший ответ', true]);
    old.onend();
    expect(d.listening.value).toBe(true);
    d.toggle();
    mic.onend();
    expect(d.text.value).toBe('Бег Бег.');
    expect(d.error.value).toBe('');
  });

  it('recovers the draft even when stop never emits an end event', () => {
    const d = useDictation();
    d.toggle();
    mic.say(['Черновик', false]);
    d.toggle();
    vi.advanceTimersByTime(5100);
    expect(mic.abort).toHaveBeenCalledOnce();
    expect(d.listening.value).toBe(false);
    expect(d.text.value).toBe('Черновик.');
  });

  it('resumes on a browser pause and keeps the new phrase after the old one', () => {
    const d = useDictation();
    d.toggle();
    const first = mic;
    first.say(['Первый отрезок', true]);
    first.onend();
    expect(d.listening.value).toBe(true);
    vi.advanceTimersByTime(250);
    expect(mic).not.toBe(first);
    first.say(['Запоздалый результат', true]);
    mic.say(['второй отрезок', true]);
    d.toggle();
    mic.onend();
    expect(d.text.value).toBe('Первый отрезок второй отрезок.');
    expect(d.listening.value).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });

  it.each(['stop', 'hide', 'unmount'])('cancels a scheduled restart on %s', reason => {
    const d = useDictation();
    d.toggle();
    const original = mic;
    mic.onend();
    if (reason === 'stop') d.toggle();
    if (reason === 'unmount') unmount.run();
    if (reason === 'hide') {
      Object.assign(document, { hidden: true });
      document.dispatchEvent(new Event('visibilitychange'));
    }
    vi.advanceTimersByTime(6000);
    expect(mic).toBe(original);
    expect(d.listening.value).toBe(false);
  });

  it('does not repeatedly reopen the microphone after silence or permission denial', () => {
    const d = useDictation();
    d.toggle();
    for (let i = 0; i < 2; i++) {
      mic.onerror({ error: 'no-speech' });
      mic.onend();
      vi.advanceTimersByTime(500);
    }
    expect(d.listening.value).toBe(false);
    d.toggle();
    mic.onerror({ error: 'not-allowed' });
    mic.onend();
    expect(d.listening.value).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('note length limit', () => {
  it('stops dictation when full and ignores delayed recognition events', () => {
    const d = useDictation();
    d.toggle();
    const first = mic;
    first.say(['А'.repeat(5010), true]);
    expect(d.text.value).toBe('А'.repeat(5000));
    expect(d.count.value).toBe(5000);
    expect(d.listening.value).toBe(false);
    expect(first.abort).toHaveBeenCalledOnce();
    first.say(['ещё слова', true]);
    first.onend();
    d.toggle();
    expect(mic).toBe(first);
    expect(vi.getTimerCount()).toBe(0);
    d.text.value = '';
    d.toggle();
    expect(mic).not.toBe(first);
  });

  it('keeps final punctuation and stop fallbacks inside the limit', () => {
    const d = useDictation();
    d.toggle();
    mic.say(['Я'.repeat(4999), true]);
    d.toggle();
    mic.onend();
    expect(d.text.value).toBe('Я'.repeat(4999) + '.');
    d.text.value = '';
    d.toggle();
    mic.say(['А'.repeat(5001), false]);
    d.toggle();
    mic.onend();
    expect(d.count.value).toBe(5000);
    expect(d.text.value).toBe('А'.repeat(5000));
  });
});
