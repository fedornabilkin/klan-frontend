interface Phrase {
  readonly isFinal: boolean;
  readonly 0?: { readonly transcript: string };
}

function joinSpeech(before: string, after: string) {
  if (!before || !after) return before || after;
  return before + (/^[.,!?…;:]/u.test(after) ? '' : ' ') + after;
}

const sentenceEnd = /[.!?…]["'»”’)\]]*$/u;

export function finishSentence(value: string) {
  const phrase = value.replace(/[\s,;:]+$/u, '');
  return !phrase || sentenceEnd.test(phrase) ? phrase : phrase + '.';
}

export function appendDictation(before: string, after: string) {
  const phrase = !before || sentenceEnd.test(before)
    ? after.replace(/[\p{L}\p{N}]/u, first => first.toUpperCase())
    : after;
  return joinSpeech(before, phrase);
}

function clean(result: Phrase) {
  return result[0]?.transcript.trim().replace(/\s+/gu, ' ') ?? '';
}

function words(value: string) {
  return value.toLowerCase().replace(/[.,!?…;:]+(?=\s|$)/gu, '');
}

// A mobile recognizer may return the same phrase again with more words.
// Append only its extension. Never replace spelling in committed text.
function extension(previous: string, phrase: string): string | undefined {
  if (!previous || phrase.length < previous.length - 1) return;
  const start = words(previous);
  const next = words(phrase);
  if (!start) return;
  if (next === start) {
    return /[.,!?…;:]$/u.test(previous) ? '' : phrase.match(/[.,!?…;:]+$/u)?.[0] ?? '';
  }
  if (!/[.!?…]$/u.test(previous) && next.startsWith(start + ' ')) {
    return phrase.split(' ').slice(start.split(' ').length).join(' ');
  }
}

function append(text: string, last: string, phrase: string) {
  const extra = extension(text, phrase) ?? extension(last, phrase) ?? phrase;
  return joinSpeech(text, extra);
}

// One buffer per browser session. Only a contiguous run of final results
// advances the cursor. Interim alternatives are kept for interrupted stops.
export function createSpeechBuffer() {
  let cursor = 0;
  let confirmed = '';
  let last = '';
  let fallback = '';

  function update(results: ArrayLike<Phrase>, resultIndex = 0) {
    if (!results.length) return;
    // Some mobile implementations deliver one new utterance at index zero
    // instead of the full history. A shortened list must never erase history.
    if (resultIndex === results.length) return;
    if (results.length === 1 && cursor > 0) {
      const phrase = clean(results[0]);
      if (!phrase || phrase === last || confirmed === phrase || confirmed.startsWith(phrase + ' ')) return;
      cursor = 0;
    }
    let index = cursor;
    if (index >= results.length) return;
    for (; index < results.length && results[index].isFinal; index++) {
      const phrase = clean(results[index]);
      if (!phrase) continue;
      confirmed = append(confirmed, last, phrase);
      last = phrase;
      fallback = '';
    }
    cursor = index;

    if (index < results.length) {
      let preview = confirmed;
      let previous = last;
      let partial = '';
      for (; index < results.length; index++) {
        const phrase = clean(results[index]);
        if (!phrase) continue;
        if (partial && !phrase.toLowerCase().startsWith(partial.toLowerCase())) {
          preview = append(preview, previous, partial);
          previous = partial;
        }
        partial = phrase;
      }
      if (partial) preview = append(preview, previous, partial);
      if (preview !== confirmed) fallback = preview;
    }
  }

  return {
    update,
    get confirmed() { return confirmed; },
    get draft() { return fallback || confirmed; },
    get pending() { return !!fallback; },
  };
}
