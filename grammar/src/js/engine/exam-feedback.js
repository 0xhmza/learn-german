// Several exams reuse a passage. Keep the question order tied to the
// published gap numbers so each edition can still have its own answer key.
export function examFeedback(data, modelId, sectionId, number) {
  const part = ['sprache-1', 'sprache-2'].indexOf(sectionId);
  if (part === -1) return null;
  const passage = data?.models?.[modelId]?.[part];
  const rule = data?.passages?.[passage]?.split(' ')[number - (part === 0 ? 21 : 31)];
  const entry = data?.rules?.[rule];
  return entry ? { lesson: entry[0], de: entry[1], ar: entry[2] } : null;
}
