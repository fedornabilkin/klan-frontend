import { computed, onBeforeUnmount, ref } from 'vue';

interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: (event: { results: SpeechRecognitionResultList }) => void;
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
  const interim = ref('');
  const error = ref('');
  const listening = ref(false);
  const stopping = ref(false);
  const transcript = computed(() => [text.value, interim.value].filter(Boolean).join(' '));

  function finish() {
    session = undefined;
    listening.value = stopping.value = false;
    interim.value = '';
  }
  function toggle() {
    if (!Speech || stopping.value) return;
    try {
      if (session) {
        stopping.value = true;
        session.stop();
        return;
      }
      error.value = '';
      const previous = text.value;
      const recognition = session = new Speech();
      recognition.lang = 'ru-RU';
      recognition.continuous = true;
      recognition.interimResults = true;
      // Results contain earlier final phrases too. Rebuild only this session's contribution.
      recognition.onresult = ({ results }) => {
        if (session !== recognition) return;
        const final = [previous], partial: string[] = [];
        for (const result of Array.from(results)) {
          const phrase = result[0]?.transcript.trim();
          if (phrase) (result.isFinal ? final : partial).push(phrase);
        }
        text.value = final.filter(Boolean).join(' ');
        interim.value = partial.join(' ');
      };
      recognition.onerror = event => {
        if (session !== recognition) return;
        error.value = errors[event.error] ?? 'Не удалось распознать речь. Попробуйте ещё раз.';
        finish();
      };
      recognition.onend = () => {
        if (session !== recognition) return;
        if (previous === text.value) error.value = errors['no-speech']!;
        finish();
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
  return { supported: !!Speech, text, transcript, listening, stopping, error, toggle };
}
