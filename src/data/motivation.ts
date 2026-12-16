export interface MotivationQuote {
  text: string;
  source: string;
}

export const MOTIVATION_QUOTES: MotivationQuote[] = [
  {
    text: 'Whoever treads a path in search of knowledge, Allah will make easy for him the path to Paradise.',
    source: 'Prophet Muhammad (PBUH) — Sahih Muslim',
  },
  {
    text: 'The most beloved of deeds to Allah are those that are most consistent, even if they are small.',
    source: 'Prophet Muhammad (PBUH) — Sahih al-Bukhari',
  },
  {
    text: 'Seek knowledge from the cradle to the grave. Do not stop now.',
    source: 'Classic Arabic Wisdom',
  },
  {
    text: 'Knowledge is not what is memorized; knowledge is what benefits.',
    source: 'Imam al-Shafi‘i',
  },
  {
    text: 'Patience is the key to relief, and persistence turns difficulty into mastery.',
    source: 'Arabic Proverb',
  },
  {
    text: 'Whoever fears climbing the mountains will live forever among the valleys.',
    source: 'Abu al-Qasim al-Shabbi',
  },
];

export function getRandomMotivation(): MotivationQuote {
  return MOTIVATION_QUOTES[Math.floor(Math.random() * MOTIVATION_QUOTES.length)];
}
