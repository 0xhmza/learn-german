// Arabic translations for anything the learner saves. The data holds every
// German sentence of the platform (`texts`) and every word form (`words`).
// A saved piece of text is looked up as a whole, then as a run of known
// sentences, then as a part of one; single words come from the word list.

// Letters and digits only, so quotes, gaps and line breaks do not matter.
export const textKey = text => String(text ?? '').normalize('NFC').toLocaleLowerCase('de')
  .replace(/[’']/g, '').replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();

export const wordTokens = text => String(text ?? '').normalize('NFC').match(/\p{L}[\p{L}\p{M}\p{N}'’-]*/gu) || [];

const MAX_RUN = 90;

export function buildTranslator(raw = {}, extraWords = new Map()) {
  const texts = new Map();
  let longest = 1;
  for (const [de, ar] of Object.entries(raw.texts || {})) {
    const key = textKey(de);
    if (!key || texts.has(key)) continue;
    texts.set(key, { de, ar });
    longest = Math.max(longest, key.split(' ').length);
  }
  longest = Math.min(longest, MAX_RUN);
  const words = raw.words || {};
  const own = key => (Object.hasOwn(words, key) ? words[key] : extraWords.get(key));
  const capital = word => word.charAt(0).toLocaleUpperCase('de') + word.slice(1);
  const word = text => {
    const lower = text.toLocaleLowerCase('de');
    return own(text) || own(lower) || own(capital(lower)) || null;
  };
  const glosses = text => {
    const seen = new Set();
    return wordTokens(text).flatMap(token => {
      const ar = word(token);
      if (!ar || seen.has(token)) return [];
      seen.add(token);
      return [[token, ar]];
    });
  };

  // Splits the key into known sentences; null when some words are left over.
  function sentences(tokens) {
    const found = [];
    for (let i = 0; i < tokens.length;) {
      let size = Math.min(longest, tokens.length - i);
      while (size && !texts.has(tokens.slice(i, i + size).join(' '))) size--;
      if (!size) return null;
      found.push(texts.get(tokens.slice(i, i + size).join(' ')));
      i += size;
    }
    return found;
  }

  // The sentence a piece was taken from: one that contains it, or the one
  // sharing most of its words (a gap that was still empty, for example).
  function source(key, tokens) {
    const needle = ` ${key} `;
    const wanted = new Set(tokens);
    let best = null;
    let score = 0.75;
    for (const [candidate, entry] of texts) {
      if (candidate.length >= key.length && ` ${candidate} `.includes(needle)) return entry;
      if (wanted.size < 4) continue;
      const parts = new Set(candidate.split(' '));
      if (parts.size < 4) continue;
      let shared = 0;
      for (const token of wanted) if (parts.has(token)) shared++;
      const ratio = shared / Math.max(wanted.size, Math.min(parts.size, wanted.size * 2));
      if (ratio > score) {
        score = ratio;
        best = entry;
      }
    }
    return best;
  }

  const cache = new Map();
  // → { ar, exact } for a full translation; a piece of a sentence has
  // `context` and `words` instead. null when nothing is known.
  function translate(text) {
    if (cache.has(text)) return cache.get(text);
    const key = textKey(text);
    const tokens = key.split(' ');
    let result = null;
    const single = wordTokens(text).length === 1 && !/\s/.test(String(text).trim());
    if (single && word(String(text).trim())) result = { ar: word(String(text).trim()), exact: true };
    else if (texts.has(key)) result = { ar: texts.get(key).ar, exact: true };
    else if (key && !single) {
      const whole = sentences(tokens);
      if (whole && whole.every(entry => textKey(entry.de).includes(' '))) result = { ar: whole.map(entry => entry.ar).join(' '), exact: true };
      else {
        const list = glosses(text);
        const context = source(key, tokens);
        if (list.length || context) result = { ar: list.map(([, ar]) => ar).join(' · ') || context.ar, exact: false, context, words: list };
      }
    }
    cache.set(text, result);
    return result;
  }
  return { translate, word, size: texts.size };
}
