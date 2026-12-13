interface Phrase {
  readonly isFinal: boolean;
  readonly 0?: { readonly transcript: string };
}

export function joinSpeech(before: string, after: string) {
  if (!before || !after) return before || after;
  return before + (/^[.,!?…;:]/u.test(after) ? '' : ' ') + after;
}

// Recognizers may append a longer revision as another final result. Match
// whole words ("дом" and "домой" are different), retaining the latest spelling.
function words(value: string) {
  return value.toLowerCase().replace(/[.,!?…;:]+(?=\s|$)/gu, '');
}

function revises(next: string, start: string, complete: boolean) {
  return !!start && (next === start || (!complete && next.startsWith(start + ' ')));
}

// Process each snapshot independently, never comparing with earlier sessions.
// Keep the browser's order even if interim and final parts are interleaved.
export function readSpeech(results: ArrayLike<Phrase>) {
  let prefix = '';
  let last = '';
  let prefixKey = '';
  let lastKey = '';
  let interim = false;
  for (const result of Array.from(results)) {
    const phrase = result[0]?.transcript.trim().replace(/\s+/gu, ' ');
    if (!phrase) continue;
    const key = words(phrase);
    const complete = /[.!?…]$/u.test(last);
    if (prefixKey && key.length >= prefixKey.length + lastKey.length &&
        revises(key, joinSpeech(prefixKey, lastKey), complete)) {
      prefix = prefixKey = '';
    } else if (!(interim && key.startsWith(lastKey)) && !revises(key, lastKey, complete)) {
      prefix = joinSpeech(prefix, last);
      prefixKey = joinSpeech(prefixKey, lastKey);
    }
    lastKey = key;
    last = phrase;
    interim = !result.isFinal;
  }
  return { phrase: joinSpeech(prefix, last), interim };
}
