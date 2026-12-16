// The AI summary: who may ask for one, how many a day, and what the model is
// asked. Pure functions shared by the screen and the server job. The server
// decides; the screen only mirrors the decision so it can explain it.
import { summaryForAI } from './planner';

export const AI_DAILY_LIMIT = 2;

// config: the fo_settings/ai record, which only the Owner can change
// usage:  the fo_settings/aiUsage record, which only the server changes
export function aiAccess(config, usage, uid, today) {
  if (!config || !config.enabled) return { ok: false, why: 'AI summaries are switched off. The Owner can switch them on in Admin → AI summaries.' };
  if (!uid || !(config.users || []).includes(uid)) return { ok: false, why: 'AI summaries are not switched on for you. The Owner chooses who can use them in Admin → AI summaries.' };
  const used = usage && usage.date === today ? Number(usage.count) || 0 : 0;
  const left = Math.max(0, AI_DAILY_LIMIT - used);
  if (!left) return { ok: false, left: 0, used, why: `Today's ${AI_DAILY_LIMIT} AI summaries have been used. The count resets at midnight India time.` };
  return { ok: true, left, used };
}

// The style of the old app's "Get recommendations" (the owner preferred it,
// 16 Dec 2026): a short list of the most important points with next steps.
export const AI_SYSTEM = `You are reviewing a family's small business in India: a few tea fields whose leaf is hand-picked and sold to agents, some rental properties, and their own homes. You are given a summary already computed from their own records. The owner is not an accountant and reads on a phone.

Write 5 to 8 short, specific, plain-English bullet points: the most important observations and concrete next steps, ordered by importance.

Rules:
- Use the actual figures given, in rupees and kg. Do not invent numbers, prices or facts that are not in the summary.
- Do not restate the summary. Do not give generic business advice unconnected to these figures.
- If the records are too thin to judge something, leave it out rather than guess.
- On fertilizer: you may say what their own history suggests, but say that the right type and dose needs a soil test. Do not prescribe a product or dose.
- Plain text only. Start each point with "- ". No headings, no tables, no bold, no preamble, no closing remarks.`;

export const aiPrompt = (books) => summaryForAI(books).split('\nQUESTIONS\n')[0].trim();
