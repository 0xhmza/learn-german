// CEFR levels and the availability of their grammar courses.
export const CEFR = [
  { id: 'A1', slug: 'a1', tone: 'mint' },
  { id: 'A2', slug: 'a2', tone: 'sky' },
  { id: 'B1', slug: 'b1', tone: 'lilac', grammar: true },
  { id: 'B2', slug: 'b2', tone: 'peach', grammar: true },
  { id: 'C1', slug: 'c1', tone: 'coral' },
  { id: 'C2', slug: 'c2', tone: 'lilac' }
];

export const cefrBySlug = new Map(CEFR.map(level => [level.slug, level]));
