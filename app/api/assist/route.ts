import Anthropic from '@anthropic-ai/sdk';
import { NextResponse } from 'next/server';
import { ASSIST_SCHEMA, ASSIST_SYSTEM, checkReply, contextText, type AssistContext } from '@/lib/assist';
import { INSTRUMENTS } from '@/lib/instruments';
import { PASSCODE_HEADER, RateLimiter, clientIp, passcodeOk, readBodyLimited } from '@/lib/omrGuard';

/** The model that reads the request. A short job: low effort keeps it quick and cheap. Override with ASSIST_MODEL. */
const MODEL = process.env.ASSIST_MODEL || 'claude-opus-5-5';
const MAX_TEXT = 300;

// per connection: 30 requests / 10 minutes; everyone together: 2000 a day (per server instance)
const limiter = new RateLimiter(Number(process.env.ASSIST_RATE_LIMIT) || 30, 10 * 60_000);
const daily = new RateLimiter(Number(process.env.ASSIST_DAILY_LIMIT) || 2000, 24 * 60 * 60_000);

export const runtime = 'nodejs';
export const maxDuration = 60;

const fail = (status: number, error: string) => NextResponse.json({ error }, { status });

function readContext(c: unknown): AssistContext | null {
  const o = c as Partial<AssistContext> | null;
  if (!o || typeof o !== 'object') return null;
  const n = (v: unknown, lo: number, hi: number) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
  const str = (v: unknown) => typeof v === 'string' && v.length <= 120;
  if (!str(o.title) || !str(o.writtenKey) || !str(o.concertKey) || !(typeof o.instrument === 'string' && o.instrument in INSTRUMENTS)) return null;
  if (!n(o.bars, 1, 2000) || !n(o.bpm, 10, 400) || !n(o.parts, 1, 50)) return null;
  if (o.view !== 'full' && o.view !== 'twobar' && o.view !== 'scroll') return null;
  const loop = o.loop && n(o.loop.from, 1, 2000) && n(o.loop.to, 1, 2000) ? { from: o.loop.from, to: o.loop.to } : null;
  return { title: o.title!, writtenKey: o.writtenKey!, concertKey: o.concertKey!, instrument: o.instrument!, bars: o.bars!, bpm: o.bpm!, parts: o.parts!, view: o.view, metronome: o.metronome === true, loop };
}

export async function POST(req: Request) {
  const rl = limiter.check(clientIp(req.headers));
  if (!rl.ok) return fail(429, 'That was a lot of requests. Wait a few minutes and try again.');
  if (!passcodeOk(req.headers.get(PASSCODE_HEADER))) return fail(401, 'A passcode is needed to use the assistant.');
  if (!process.env.ANTHROPIC_API_KEY) return fail(503, 'The assistant is not set up on this server.');
  const raw = await readBodyLimited(req, 8_000);
  if (!raw.ok) return fail(413, 'That request is too long.');
  let body: { text?: unknown; context?: unknown };
  try { body = JSON.parse(raw.text); } catch { return fail(400, 'Invalid request.'); }
  const text = typeof body.text === 'string' ? body.text.trim() : '';
  if (!text) return fail(400, 'Type what you would like to do.');
  if (text.length > MAX_TEXT) return fail(400, `Keep it under ${MAX_TEXT} characters.`);
  const context = readContext(body.context);
  if (!context) return fail(400, 'The score details were not sent correctly. Reload the page and try again.');
  if (!daily.check('all').ok) return fail(429, 'The assistant has been used a lot today. Try again later.');

  const client = new Anthropic(); // reads ANTHROPIC_API_KEY
  let msg: Anthropic.Beta.BetaMessage;
  try {
    msg = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 4000,
      // the instructions never change: cached; the score facts and the request change every time, so they go last
      system: [{ type: 'text', text: ASSIST_SYSTEM, cache_control: { type: 'ephemeral' } }],
      messages: [{ role: 'user', content: `${contextText(context)}\n\nThe player asks: ${text}` }],
      output_config: { effort: 'low', format: { type: 'json_schema', schema: ASSIST_SCHEMA as unknown as Record<string, unknown> } },
      // if the model declines by mistake, the API answers with a fallback model instead of failing
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
    });
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError || (e instanceof Anthropic.APIError && e.status === 529)) return fail(503, 'The assistant is busy. Try again in a minute.');
    if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) {
      console.error('[assist] the API key was rejected:', e.status);
      return fail(503, 'The assistant is not set up correctly. Tell the person who runs this app.');
    }
    if (e instanceof Anthropic.APIConnectionError) return fail(503, 'The assistant could not be reached. Check the connection and try again.');
    console.error('[assist] failed:', (e as Error).message);
    return fail(500, 'Something went wrong. Try again.');
  }
  const u = msg.usage;
  console.info(`[assist] in ${u.input_tokens}, cached ${u.cache_read_input_tokens ?? 0}, out ${u.output_tokens}, stop ${msg.stop_reason}`);
  if (msg.stop_reason === 'refusal') return NextResponse.json({ reply: 'I can’t help with that one. Try asking about the key, octave, tempo or a loop.', actions: [] });
  if (msg.stop_reason === 'max_tokens') return fail(500, 'That took too long to work out. Try a shorter request.');
  const out = msg.content.map((b) => (b.type === 'text' ? b.text : '')).join('');
  let parsed: unknown;
  try { parsed = JSON.parse(out); } catch { return fail(500, 'The answer came back garbled. Try again.'); }
  return NextResponse.json(checkReply(parsed, context.bars));
}
