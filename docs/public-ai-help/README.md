# Public AI help (homepage Help assistant, signed-out visitors)

The homepage Help assistant answers from its fixed answers first (`src/lib/helpAssistant.ts`: plans, trial, getting
started, top-ups, free tier and more), with no AI call and no cost. Only a question it doesn't recognise goes to the
Edge Function `public-help-ai`, and only when:

* the secret `PUBLIC_HELP_AI_ENABLED` is `"true"` (kill switch; anything else, or a missing `OPENAI_API_KEY` or
  `PUBLIC_HELP_AI_HASH_SECRET`, means off), and
* nobody is signed in (signed-in people have the AI Advisor).

When the widget opens it asks the function `{ "mode": "status" }` (no cost). Until a clear "on" comes back, and
whenever the function says off or fails, the widget behaves exactly as before ("Not an AI", the "I don't know" answer).

## Limits (named constants in `supabase/functions/public-help-ai/handler.ts`, `LIMITS`)

| What | Value |
|---|---|
| AI questions per visitor per UTC day | 5 |
| AI questions per IP per UTC day | 20 |
| AI questions per UTC day in total | 500 |
| Question length | 300 characters |
| Answer length | 250 tokens (`max_tokens`), trimmed to 1,200 characters |
| Model timeout | 12 seconds |
| Questions in flight per visitor | 1 (released when answered, or after 20 s) |
| Minimum time between a visitor's questions | 8 seconds |

Over a limit the visitor gets a friendly message with Help, Contact and Start free trial links (HTTP 200, never an
error page).

## Bot protection

* Requests must come from the app's own origins (`allowedOrigin` in `_shared/cors.ts`: the production domains plus
  `CORS_ALLOWED_ORIGINS`); no Origin, or another site's, is refused with 403. CORS answers are narrowed the same way.
* A hidden honeypot field (`website`): when filled, nothing is spent.
* The minimum gap and the one-in-flight rule above, plus the per-IP and daily caps. The daily total caps the cost
  whatever a bot does.
* Questions that try to see or change the instructions ("ignore previous instructions", "system prompt", "you are
  now…", "act as…") get a fixed reply without a model call.

Cloudflare Turnstile would add a real human check. It isn't added now (no third party): worth adding if the daily
total is regularly reached, or the counters show many visitor ids per IP, because a script can reset its visitor id
and rotate addresses. The daily cap already bounds the cost.

## What is stored (`proposal.sql`, NOT APPLIED)

`public.public_help_ai_counters`: per UTC day, a count per HMAC-SHA256 (secret `PUBLIC_HELP_AI_HASH_SECRET`) of the
visitor id and of the IP, and a daily total with the model's token counts. Never a raw IP, visitor id, question or
answer. RLS on, no policies, no grants to `anon` or `authenticated`; only the service role, through
`public_help_ai_take` and `public_help_ai_done`. Rows older than yesterday (UTC) are deleted on every write (no
pg_cron job needed; at most two days of rows can sit there until the next question). The table has the demo
read-only trigger and is listed in `docs/demo-readonly/tables.json`. It has no `user_id`, `organization_id` or
`company_id`, so it is not part of "Download my data" (the data-rights guard does not require it, and the hashes can't
be linked to a person).

Local test: `PG_RUN_USER=postgres bash docs/public-ai-help/run-test.sh`.

## What OpenAI receives

The system prompt (the neutral platform knowledge from `ai-assistant/knowledge.ts`, short UK and US paragraphs, plan
prices and limits from `_shared/plans.ts`) and the visitor's question, fenced as data. Never the visitor id, the IP or
the hash secret. Model `gpt-4o-mini` (the same as `ai-assistant`), `OPENAI_API_KEY`, no Lovable gateway.

## Cost at the daily caps

The system prompt is about 17,700 characters, roughly 4,400 tokens; with the question, about 4,500 input tokens. The
answer is at most 250 tokens. At gpt-4o-mini's prices in `ai_model_prices` ($0.15 per million input tokens, $0.60 per
million output tokens): about $0.0008 per question, so at most about $0.41 a day at 500 questions, about $12–13 for a
30-day month. Actual token totals are in the daily `total` row (`model_input_units`, `model_output_units`).
