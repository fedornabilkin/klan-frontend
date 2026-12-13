import { computed, onBeforeUnmount, ref } from 'vue';
import { appendDictation, createSpeechBuffer, finishSentence } from '@/domain/dictation';
import { limitDraft, noteLimit } from '@/domain/notes';

interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: (event: { results: SpeechRecognitionResultList; resultIndex: number }) => void;
  onerror: (event: { error: string }) => void;
  onend: () => void;
  start(): void;
  stop(): void;
  abort(): void;
}
type Constructor = new () => Recognition;
const errors: Record<string, string> = {
  'not-allowed': 'Разрешите этому сайту доступ к микрофону и попробуйте снова.',
  'service-not-allowed': 'Браузер заблокировал распознавание речи. Откройте Клан в другом браузере.',
  'no-speech': 'Речь не распознана. Попробуйте ещё раз.',
  'audio-capture': 'Микрофон недоступен. Проверьте подключение и разрешения.',
  network: 'Распознавание недоступно. Проверьте подключение к интернету.',
};

export function useDictation() {
  const browser = window as Window & { SpeechRecognition?: Constructor; webkitSpeechRecognition?: Constructor };
  const Speech = browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
  const text = ref('');
  const count = computed(() => Array.from(text.value).length);
  const full = computed(() => count.value >= noteLimit);
  const error = ref('');
  const listening = ref(false);
  const stopping = ref(false);
  const pending = ref(false);
  const restarting = ref(false);
  let session: { mic: Recognition; complete: (message?: string) => void } | undefined;
  let timer: number | undefined;
  let emptyEnds = 0;
  let needsReview = false;
  let manualStop = false;

  function finish(message = '') {
    // Wait for the last recognition result, including a possible fallback.
    if (manualStop && !full.value) text.value = finishSentence(text.value);
    manualStop = false;
    window.clearTimeout(timer);
    session = undefined;
    listening.value = stopping.value = pending.value = restarting.value = false;
    error.value = needsReview ? (message + ' Проверьте последние слова перед сохранением.').trim() : message;
  }

  function start() {
    if (!Speech || !listening.value || document.hidden) return finish();
    restarting.value = false;
    const previous = text.value;
    const buffer = createSpeechBuffer();
    let recognition: Recognition;
    try {
      recognition = new Speech();
    } catch {
      return finish('Браузер не смог запустить диктовку.');
    }
    session = { mic: recognition, complete };
    recognition.lang = 'ru-RU';
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.onresult = ({ results, resultIndex }) => {
      if (session?.mic !== recognition) return;
      buffer.update(results, resultIndex);
      pending.value = buffer.pending;
      text.value = limitDraft(appendDictation(previous, buffer.confirmed));
      if (full.value) {
        // Detach first so a delayed result or end cannot restart the microphone.
        finish();
        recognition.abort();
      }
    };

    function complete(message = '') {
      if (session?.mic !== recognition) return;
      session = undefined;
      needsReview ||= buffer.pending;
      text.value = limitDraft(appendDictation(previous, buffer.draft));
      pending.value = false;
      if (full.value || message || stopping.value || document.hidden) {
        return finish(message || (text.value ? '' : errors['no-speech']));
      }

      // A pause can end recognition even in continuous mode. Only resume
      // while the user is still dictating, and bound retries in silence.
      emptyEnds = buffer.draft ? 0 : emptyEnds + 1;
      if (emptyEnds > 1) return finish(text.value ? 'Пауза. Нажмите «Продолжить», чтобы диктовать дальше.' : errors['no-speech']);
      restarting.value = true;
      timer = window.setTimeout(start, 200);
    }

    recognition.onend = () => complete();
    recognition.onerror = ({ error: code }) => {
      if (code === 'no-speech') complete();
      else complete(errors[code] ?? 'Диктовка прервалась. Проверьте доступ к микрофону.');
    };
    try {
      recognition.start();
    } catch {
      finish('Не удалось запустить диктовку. Проверьте доступ к микрофону.');
    }
  }

  function stop() {
    if (stopping.value || !listening.value) return;
    if (!session) return finish();
    stopping.value = true;
    const current = session;
    function timeout() {
      if (session !== current) return;
      current.complete('Браузер не завершил распознавание.');
      current.mic.abort();
    }
    timer = window.setTimeout(timeout, 5000);
    try { current.mic.stop(); } catch { timeout(); }
  }

  function toggle() {
    if (!Speech || full.value) return;
    if (listening.value) {
      manualStop = true;
      return stop();
    }
    emptyEnds = 0;
    needsReview = false;
    error.value = '';
    listening.value = true;
    start();
  }

  function onVisibilityChange() {
    if (document.hidden) stop();
  }
  document.addEventListener('visibilitychange', onVisibilityChange);
  window.addEventListener('pagehide', stop);
  onBeforeUnmount(() => {
    document.removeEventListener('visibilitychange', onVisibilityChange);
    window.removeEventListener('pagehide', stop);
    const current = session;
    finish();
    current?.mic.abort();
  });
  return { supported: !!Speech, text, count, full, listening, stopping, pending, restarting, error, toggle };
}
