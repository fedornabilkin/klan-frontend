import { onBeforeUnmount, ref } from 'vue';
import { joinSpeech, readSpeech } from '@/domain/dictation';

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
  let session: Recognition | undefined;
  const text = ref('');
  let stopTimer: number | undefined;
  const error = ref('');
  const listening = ref(false);
  const stopping = ref(false);

  function finish() {
    session = undefined;
    listening.value = stopping.value = false;
    window.clearTimeout(stopTimer);
  }
  function toggle() {
    if (!Speech || stopping.value) return;
    try {
      if (session) {
        stopping.value = true;
        const current = session;
        stopTimer = window.setTimeout(() => {
          if (session !== current) return;
          finish();
          error.value = 'Браузер не завершил распознавание. Проверьте последние слова.';
          current.abort();
        }, 5000);
        current.stop();
        return;
      }
      error.value = '';
      const previous = text.value;
      const recognition = session = new Speech();
      recognition.lang = 'ru-RU';
      recognition.continuous = true;
      recognition.interimResults = true;
      let interim = false;
      recognition.onresult = ({ results, resultIndex }) => {
        if (session !== recognition) return;
        // Some engines retract the outstanding preview while stop() is pending.
        // Leave it visible until we receive an actual replacement.
        if (stopping.value && interim && resultIndex === results.length) return;
        const update = readSpeech(results);
        // Keep the last visible draft if the browser ends with an empty result.
        if (!update.phrase) return;
        interim = update.interim;
        text.value = joinSpeech(previous, update.phrase);
      };
      function complete(message = '') {
        if (session !== recognition) return;
        if (interim) message = (message + ' Проверьте последние слова перед сохранением.').trim();
        error.value = message || (previous === text.value ? errors['no-speech']! : '');
        finish();
      }
      recognition.onend = () => complete();
      recognition.onerror = event => {
        if (event.error === 'no-speech') complete();
        else complete(errors[event.error] ?? 'Не удалось распознать речь. Попробуйте ещё раз.');
      };
      listening.value = true;
      recognition.start();
    } catch {
      const current = session;
      finish();
      current?.abort();
      error.value = 'Не удалось запустить диктовку. Проверьте доступ к микрофону.';
    }
  }
  onBeforeUnmount(() => {
    const current = session;
    finish();
    current?.abort();
  });
  return { supported: !!Speech, text, listening, stopping, error, toggle };
}
