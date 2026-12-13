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
  vi.stubGlobal('window', { webkitSpeechRecognition: FakeRecognition, setTimeout, clearTimeout });
});
afterEach(() => {
  unmount.run();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('voice note draft', () => {
  it('updates the preview in place, accepting a correction during stop', () => {
    const d = useDictation();
    d.toggle();
    mic.say(['Утром', true], ['забег', false]);
    expect(d.text.value).toBe('Утром забег');
    d.toggle();
    mic.say(['Утром', true], ['зарядка', true]);
    mic.onend();
    expect(d.text.value).toBe('Утром зарядка');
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
    expect(d.text.value).toBe('Утром зарядка');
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
    mic.onend();
    expect(d.text.value).toBe('Бег Бег');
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
    expect(d.text.value).toBe('Черновик');
  });
});
