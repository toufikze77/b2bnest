import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { serve as stdServe } from "https://deno.land/std@0.168.0/http/server.ts";
import { guardedServe } from '../_shared/demo-guard.ts';
import { narrowServe } from '../_shared/cors.ts'; // Edge Functions CORS batch A (docs/hmrc-p7d/README.md): answers carry the narrowed CORS headers (corsFor), never '*'.
// Demo read-only: a demo person is refused (403) before the handler runs (docs/demo-readonly).
const serve = guardedServe(narrowServe(stdServe));
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.7.1';
import { checkAccess } from '../_shared/access.ts';
import { makeHandler } from './handler.ts';
import { ledgerRpcs } from '../_shared/ai-ledger.ts';

// Phase 20: request handling (JSON mode, shape checks, no made-up fallback, no raw logging) lives in handler.ts.
const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
const admin = createClient(supabaseUrl, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

serve(makeHandler({
  openAIKey: Deno.env.get('OPENAI_API_KEY'),
  getUserId: async (token) => {
    const { data: { user } } = await admin.auth.getUser(token);
    return user?.id ?? null;
  },
  // Phase 12: asked as the caller (their JWT), so the database decides.
  checkAccess: (authHeader) =>
    checkAccess(createClient(supabaseUrl, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: authHeader } } })),
  openai: (body, signal) => fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${Deno.env.get('OPENAI_API_KEY')}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  }),
  // docs/leads-ai-spend: the call's cost goes to the AI ledger (usage row only; no credits are taken).
  recordUsage: ledgerRpcs(admin).recordUsage,
  saveInsight: async (row) => {
    const { data, error } = await admin.from('business_insights').insert(row).select().single();
    if (error) throw new Error(error.code ?? 'insert_failed');
    return data;
  },
}));
