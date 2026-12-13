export const noteLimit = 5000;
const previewLimit = 500;

// Count Unicode code points consistently with the API, including emoji.
export function limitDraft(text: string) {
  return text.length <= noteLimit ? text : Array.from(text).slice(0, noteLimit).join('');
}

export function notePreview(text: string) {
  if (text.length <= previewLimit) return text;
  return Array.from(text).slice(0, previewLimit).join('');
}
