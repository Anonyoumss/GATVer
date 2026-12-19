import quotes from './quotes.json';

export interface MotivationQuote {
  text: string;
  source: string;
  lang?: 'ar' | 'en';
  intensity?: number;
}

export const MOTIVATION_QUOTES: MotivationQuote[] = (quotes as MotivationQuote[]).slice();

let cursor = 0;

/** Returns the next quote in intensity order — successive pauses escalate. */
export function getRandomMotivation(): MotivationQuote {
  const q = MOTIVATION_QUOTES[cursor % MOTIVATION_QUOTES.length];
  cursor += 1 + Math.floor(Math.random() * 3);
  return q;
}
