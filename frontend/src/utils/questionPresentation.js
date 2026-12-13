// CMS image questions store a leading Markdown image followed by the prompt.
export function getQuestionPresentation(value) {
  const raw = String(value ?? '').trim();
  const image = raw.match(/^!\[([^\]]*)\]\((https?:\/\/[^\s)]+)\)[ \t]*\r?\n(?:[ \t]*\r?\n)?([\s\S]*)$/i);
  if (!image) return { imageUrl: '', caption: '', text: raw };
  return { imageUrl: image[2], caption: image[1].trim(), text: image[3].trim() };
}
