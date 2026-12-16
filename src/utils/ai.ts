import type { Question } from '../types/gat';

export async function callAi(
  provider: 'gemini' | 'openai',
  model: string,
  apiKey: string,
  prompt: string
): Promise<string> {
  if (!apiKey.trim()) {
    throw new Error('Add your API key in Settings first (stored locally only).');
  }

  if (provider === 'gemini') {
    const selectedModel = model || 'gemini-2.5-flash';
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        selectedModel
      )}:generateContent?key=${encodeURIComponent(apiKey.trim())}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
        }),
      }
    );
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Gemini API ${res.status}: ${errText.slice(0, 140)}`);
    }
    const data = await res.json();
    return data?.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
  }

  const selectedModel = model || 'gpt-4o-mini';
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey.trim()}`,
    },
    body: JSON.stringify({
      model: selectedModel,
      messages: [{ role: 'user', content: prompt }],
    }),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`OpenAI API ${res.status}: ${errText.slice(0, 140)}`);
  }
  const data = await res.json();
  return data?.choices?.[0]?.message?.content ?? '';
}

export async function getQuestionHint(
  provider: 'gemini' | 'openai',
  model: string,
  apiKey: string,
  question: Question
): Promise<string> {
  const prompt = `You are a helpful GAT Verbal tutor. Give a short 1-2 sentence hint for this ${question.type} question WITHOUT revealing the final answer letter.\n\nQuestion: ${question.promptText}\nChoices:\n${question.choices
    .map((c) => `${c.label}) ${c.text}`)
    .join('\n')}`;
  return callAi(provider, model, apiKey, prompt);
}
