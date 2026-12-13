export const normalizeAnswerKey = (answer, options = {}) => {
  const raw = String(answer ?? '').trim().toLowerCase().replace(/[ _-]+/g, '');
  const named = raw.match(/^(?:option|opt)([1-4])$/);
  if (named) return 'option' + named[1];
  const letter = raw.match(/^([a-d])(?:option)?$/);
  if (letter) return 'option' + (letter[1].charCodeAt(0) - 96);
  const matchedKey = Object.keys(options).find((key) => String(options[key] ?? '').trim().toLowerCase() === String(answer ?? '').trim().toLowerCase());
  return matchedKey ? 'option' + (String(matchedKey).match(/[1-4]/)?.[0] ?? '') : '';
};

export const answerLabel = (answer, options) => {
  const answerKey = normalizeAnswerKey(answer, options);
  const matchedKey = Object.keys(options ?? {}).find((key) => normalizeAnswerKey(key) === answerKey);
  return (matchedKey ? options[matchedKey] : '') || answer || 'উত্তর দেওয়া হয়নি';
};

export const reviewOptions = (options) => Array.from({ length: 4 }, (_, index) => {
  const key = `option${index + 1}`;
  const matchedKey = Object.keys(options ?? {}).find((candidate) => candidate.toLowerCase() === key);
  return {
    key,
    label: String.fromCharCode(65 + index),
    text: (matchedKey ? options[matchedKey] : '') || '—',
  };
});

export const reviewCounts = (questions = []) => ({
  correct: questions.filter((item) => item.isCorrect).length,
  wrong: questions.filter((item) => !item.isCorrect).length,
});
